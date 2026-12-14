// ============================================================
// 统一 AI 服务层：聊天(LLM) / 语音识别(ASR) / 语音播报(TTS)
// 对齐 H5 的 postAI / callAI / asrFromWav / speakReply
// 设计原则：在线可用就调云端，不可用或失败一律 reject，由页面回退本地规则兜底。
// ============================================================

var cfg = require('./ai.config.js');

// 是否配置了在线后端（地址 + 密钥）；未配置时不发起任何网络请求。
function available() {
  return !!cfg.getBase() && !!cfg.getKey();
}

// 鉴权头：H5 网关同时带 apikey 与 Authorization: Bearer
function headers(extra) {
  var h = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
  var key = cfg.getKey();
  if (key) {
    h.apikey = key;
    h.Authorization = 'Bearer ' + key;
  }
  return h;
}

// 单个模型发起一次 OpenAI 兼容对话。
// messages: [{role:'system'|'user'|'assistant', content:'...'}]
// 返回 Promise<{ content: string, model: string, raw: object }>
function requestChat(provider, messages, opts) {
  opts = opts || {};
  var p = cfg.PRESETS[provider] || cfg.PRESETS.primary;
  var url = cfg.joinUrl(cfg.getBase(), p.path);
  var payload = {
    model: p.model,
    messages: messages,
    temperature: opts.temperature != null ? opts.temperature : p.temperature,
    max_tokens: opts.maxTokens || p.maxTokens
  };
  // MiniMax 个别字段用 max_completion_tokens，这里兼容两种命名
  payload.max_completion_tokens = payload.max_tokens;

  return new Promise(function (resolve, reject) {
    wx.request({
      url: url,
      method: 'POST',
      header: headers(),
      data: payload,
      timeout: opts.timeout || 15000,
      success: function (res) {
        var data = res && res.data;
        if (res.statusCode < 200 || res.statusCode >= 300) {
          var err = new Error('AI ' + res.statusCode);
          err.data = data;
          err.status = res.statusCode;
          reject(err);
          return;
        }
        var msg = data && data.choices && data.choices[0] && data.choices[0].message;
        var content = String((msg && msg.content) || '').trim();
        if (!content) {
          reject(new Error('AI 空响应'));
          return;
        }
        resolve({ content: content, model: p.label, raw: data });
      },
      fail: function (err) {
        reject(err || new Error('网络请求失败'));
      }
    });
  });
}

// 多模型降级对话：先 primary，失败再 fallback；全部失败才 reject。
// messages 需自行拼好 system / history。
function chat(messages, opts) {
  var order = (opts && opts.order) || ['primary', 'fallback'];
  var lastErr = null;
  var chain = Promise.reject(new Error('init'));

  order.forEach(function (provider) {
    chain = chain.catch(function () {
      return requestChat(provider, messages, opts).catch(function (e) {
        lastErr = e;
        throw e;
      });
    });
  });

  return chain.catch(function () {
    throw lastErr || new Error('所有模型均不可用');
  });
}

// 老人端本地情绪分级（对齐 H5 localLevel），云端结果缺失时兜底用。
function localLevel(text) {
  var t = String(text || '');
  if (/(胸口|胸闷|胸痛|喘不上|呼吸困难|晕|昏|摔倒|跌倒|出血|动不了|麻|120|救命)/.test(t)) return 'red';
  if (/(害怕|慌|紧张|不行了|难受|疼|不舒服|心慌|撑不住|发抖|睡不着|失眠)/.test(t)) return 'yellow';
  return 'blue';
}

function rankLevel(l) {
  return l === 'red' ? 3 : l === 'yellow' ? 2 : 1;
}

// 解析陪伴助手返回的 JSON：{reply, level}（对齐 H5 parseAIResponse）。
// 兜底：解析不出 reply 就用原文；level 取本地分级与云端分级中更严重的一档。
function parseCompanion(raw, userText) {
  var rawText = String(raw || '').trim();
  var reply = '';
  var level = localLevel(userText);
  var m = rawText.match(/\{[\s\S]*\}/);

  if (m) {
    try {
      var obj = JSON.parse(m[0]);
      if (obj && typeof obj.reply === 'string') reply = obj.reply.trim();
      if (obj && (obj.level === 'red' || obj.level === 'yellow' || obj.level === 'blue')) {
        if (rankLevel(obj.level) > rankLevel(level)) level = obj.level;
      }
    } catch (e) {}
  }
  if (!reply) reply = rawText.replace(/^```[a-z]*\s*|```$/g, '').trim();
  if (!reply) reply = '我在呢，您慢慢说，我听着。';

  return {
    text: reply,
    level: level,
    emotion: level === 'red' ? '明显不适' : level === 'yellow' ? '有些慌张' : '平静',
    auto: level !== 'blue'
  };
}

// ---------------- 预警摘要 ----------------
// 把老人方言长口语浓缩成一句家属看得懂的话（对齐 H5 summarizeAlert）。
// 返回 Promise<string>，失败 resolve 空串，由调用方回退原话。
var ALERT_SUMMARY_SYSTEM =
  '你是养老守护系统的「预警摘要」助手。把老人说的方言口语，浓缩成一句家属一眼就能看懂的话。' +
  '要求：不超过40个字；写清发生了什么、需要注意什么；只陈述原话里的内容，不猜病因、不做诊断、不建议用药、不吓人；' +
  '不要引号、不要解释、不要分点。只输出这一句摘要。';

function summarizeAlert(text) {
  var t = String(text || '').slice(0, 120);
  if (!available()) return Promise.resolve('');
  var messages = [
    { role: 'system', content: ALERT_SUMMARY_SYSTEM },
    { role: 'user', content: '老人原话：' + t }
  ];
  return chat(messages, { temperature: 0.2, maxTokens: 500 })
    .then(function (res) {
      var out = String(res.content || '').trim()
        .replace(/^[“"「]/, '').replace(/[”"」]$/, '')
        .replace(/\s+/g, '');
      return out.slice(0, 40);
    })
    .catch(function () { return ''; });
}

// ---------------- 方言纠错 ----------------
// 通用语音识别可能把方言听成同音错字，再用模型结合候选还原原话（对齐 H5 repairDialectSpeech）。
var DIALECT_SYSTEM =
  '你是方言语音识别的纠错助手。说话的是讲方言的老人，通用识别结果可能有同音错字甚至完全听错。' +
  '请结合候选句子，还原老人真正说的那句话。只输出还原后的这一句（不超过20个字），不要解释、不要引号、不要加“老人说”之类的字样；如果候选已经通顺，就原样输出最快那条。';

function repairDialectSpeech(raw, candidates) {
  var t = String(raw || '').trim();
  if (!t || !available()) return Promise.resolve(t);
  var cand = Array.isArray(candidates) ? candidates.filter(Boolean) : [];
  var prompt = '通用识别结果：' + t + (cand.length ? '\n候选：' + cand.join('\n') : '');
  var messages = [
    { role: 'system', content: DIALECT_SYSTEM },
    { role: 'user', content: prompt }
  ];
  return chat(messages, { temperature: 0.2, maxTokens: 120 })
    .then(function (res) {
      var fixed = String(res.content || '').trim()
        .replace(/^["'“”「」]|["'“”「」]$/g, '')
        .replace(/\s+/g, '');
      if (!fixed || fixed.length > 40) return t;
      if (!/[\u4e00-\u9fa5]/.test(fixed)) return t;
      return fixed;
    })
    .catch(function () { return t; });
}

// ---------------- 语音识别 ASR ----------------
// 先星火二进制 /api/spark-asr，失败退回通用 /api/asr（base64 JSON），通用结果再过方言纠错。
// 注意：小程序 RecorderManager 默认输出 mp3/aac；若后端只收 16kHz PCM WAV，需要后端做格式适配。
function parseAsrData(d) {
  try { return typeof d === 'string' ? JSON.parse(d) : d; } catch (e) { return null; }
}
function asrErrOf(d) {
  var e = new Error((d && d.err_msg) || '识别失败');
  e.data = d;
  return e;
}
function readBase64(fp) {
  return new Promise(function (resolve, reject) {
    var fs = wx.getFileSystemManager();
    fs.readFile({
      filePath: fp,
      encoding: 'base64',
      success: function (r) {
        fs.stat({
          filePath: fp,
          success: function (st) { resolve({ base64: r.data, size: st.stats.size }); },
          fail: function () { resolve({ base64: r.data, size: 0 }); }
        });
      },
      fail: reject
    });
  });
}

function recognize(filePath, cuid) {
  if (!available()) return Promise.reject(new Error('offline'));
  var device = cuid || 'senior-app';

  // 路径一：星火二进制上传
  function viaSpark() {
    return new Promise(function (resolve, reject) {
      wx.uploadFile({
        url: cfg.getBase() + cfg.ASR_PATHS.spark,
        filePath: filePath,
        name: 'file',
        header: headers(),
        formData: { cuid: device },
        timeout: 15000,
        success: function (res) {
          var data = parseAsrData(res.data);
          if (data && data.err_no === 0 && data.result && String(data.result[0] || '').trim()) {
            resolve(String(data.result[0]).trim());
          } else {
            reject(asrErrOf(data));
          }
        },
        fail: function (err) { reject(err || new Error('语音上传失败')); }
      });
    });
  }

  // 路径二：通用识别（base64 JSON），结果再过方言纠错
  function viaGeneric() {
    return readBase64(filePath).then(function (b64) {
      return new Promise(function (resolve, reject) {
        wx.request({
          url: cfg.getBase() + cfg.ASR_PATHS.generic,
          method: 'POST',
          header: headers(),
          data: { speech: b64.base64, len: b64.size, format: 'wav', rate: 16000, cuid: device },
          timeout: 15000,
          success: function (res) {
            var data = res && res.data;
            if (data && data.err_no === 0 && data.result && String(data.result[0] || '').trim()) {
              var raw = String(data.result[0] || '');
              var cands = data.candidates || [];
              repairDialectSpeech(raw, cands).then(resolve);
            } else {
              reject(asrErrOf(data));
            }
          },
          fail: function (err) { reject(err || new Error('语音识别失败')); }
        });
      });
    });
  }

  return viaSpark().catch(function () { return viaGeneric(); });
}

// ---------------- 语音播报 TTS ----------------
// H5 用浏览器本机 speechSynthesis，小程序没有该能力。
// 若后端配置了 TTS_URL（返回音频文件），这里下载后用 InnerAudioContext 播放；
// 未配置则 reject('no-tts')，页面据此给用户提示，不伪造声音。
var _player = null;

function stopSpeak() {
  try {
    if (_player) { _player.stop(); _player.destroy(); _player = null; }
  } catch (e) {}
}

// 返回 Promise<player>；无 TTS 端点时 reject。
function speakText(text) {
  var t = String(text || '').trim();
  if (!t) return Promise.reject(new Error('empty'));
  var ttsUrl = cfg.getTtsUrl();
  if (!ttsUrl) return Promise.reject(new Error('no-tts'));

  // 数字口语化：对齐 H5 speechText，避免念成字母
  t = t.replace(/120/g, '幺二零').replace(/110/g, '幺幺零');
  // 把要念的文本作为查询参数传给后端（地址已含 ? 则用 & 拼接）
  var sep = ttsUrl.indexOf('?') >= 0 ? '&' : '?';
  var url = ttsUrl + sep + 'text=' + encodeURIComponent(t);

  stopSpeak();
  return new Promise(function (resolve, reject) {
    wx.downloadFile({
      url: url,
      header: headers(),
      success: function (res) {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error('TTS ' + res.statusCode));
          return;
        }
        var player = wx.createInnerAudioContext();
        _player = player;
        player.src = res.tempFilePath;
        player.onEnded(function () { stopSpeak(); });
        player.onError(function () { stopSpeak(); reject(new Error('音频播放失败')); });
        player.play();
        resolve(player);
      },
      fail: function (err) { reject(err || new Error('TTS 下载失败')); }
    });
  });
}

module.exports = {
  available: available,
  headers: headers,
  chat: chat,
  requestChat: requestChat,
  parseCompanion: parseCompanion,
  localLevel: localLevel,
  summarizeAlert: summarizeAlert,
  recognize: recognize,
  speakText: speakText,
  stopSpeak: stopSpeak
};
