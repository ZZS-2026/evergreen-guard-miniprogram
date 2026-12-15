// ============================================================
// 统一 AI 服务层：聊天(LLM) / 语音识别(ASR) / 语音播报(TTS)
// 对齐 H5 的 postAI / callAI / asrFromWav / speakReply
// 设计原则：在线可用就调云端，不可用或失败一律 reject，由页面回退本地规则兜底。
// ============================================================

var cfg = require('./ai.config.js');

// 是否有任一在线能力可用：聊天大模型或星火语音识别。
function available() {
  return cfg.hasChat() || !!cfg.getAsrKey();
}

// 通用头（不带鉴权）；鉴权在各平台请求里按平台 Key 单独加。
function headers(extra) {
  return Object.assign({ 'Content-Type': 'application/json' }, extra || {});
}

// 单个平台发起一次 OpenAI 兼容对话。
// provider: cfg.CHAT_PLATFORMS 的 key（zhipu / silicon）
// messages: [{role:'system'|'user'|'assistant', content:'...'}]
// 返回 Promise<{ content: string, model: string, raw: object }>
function requestChat(provider, messages, opts) {
  opts = opts || {};
  var p = cfg.getPlatform(provider);
  var key = cfg.getChatKey(provider);
  if (!key) return Promise.reject(new Error('未配置 ' + p.label + ' 密钥'));
  var url = cfg.joinUrl(p.base, p.path);
  var payload = {
    model: p.model,
    messages: messages,
    temperature: opts.temperature != null ? opts.temperature : p.temperature,
    max_tokens: opts.maxTokens || p.maxTokens
  };
  // 智谱思考模型：请求关闭思维链，避免 token 被思考过程耗尽、正文为空；其他平台不带该字段。
  if (p.thinkOff) payload.thinking = { type: 'disabled' };

  return new Promise(function (resolve, reject) {
    wx.request({
      url: url,
      method: 'POST',
      header: headers({ Authorization: 'Bearer ' + key }),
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

// 多平台降级对话：按 CHAT_ORDER 主用 -> 备用；全部失败才 reject。
// messages 需自行拼好 system / history。
function chat(messages, opts) {
  var order = (opts && opts.order) || cfg.CHAT_ORDER;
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
  '你是语音识别纠错助手。只把识别结果里明确的同音错字、近音字改回正确汉字；必须保留原句的句式和意思，' +
  '不得整句替换、不得根据语境猜测情绪或意图、不得增删主语或称呼。若原句已经通顺，原样输出。' +
  '只输出还原后的这一句（不超过20个字），不要解释、不要引号、不要加“老人说”之类的字样。';

// 统计两个中文句子共有的不同汉字数（用于判断纠错是否跑偏）
function commonHan(a, b) {
  var setA = {};
  var listA = String(a || '').match(/[\u4e00-\u9fa5]/g) || [];
  var listB = String(b || '').match(/[\u4e00-\u9fa5]/g) || [];
  listA.forEach(function (ch) { setA[ch] = true; });
  var n = 0;
  var seen = {};
  listB.forEach(function (ch) { if (setA[ch] && !seen[ch]) { seen[ch] = true; n += 1; } });
  return n;
}

function repairDialectSpeech(raw, candidates) {
  var t = String(raw || '').trim();
  if (!t) return Promise.resolve(t);
  // 短句日常口语（≤8 个汉字/字母数字）不再走模型纠错，避免模型脑补成另一句；直接保留原始转写
  var tLen = t.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '').length;
  if (tLen <= 8) return Promise.resolve(t);
  if (!available()) return Promise.resolve(t);
  var cand = Array.isArray(candidates) ? candidates.filter(Boolean) : [];
  var prompt = '通用识别结果：' + t + (cand.length ? '\n候选：' + cand.join('\n') : '');
  var messages = [
    { role: 'system', content: DIALECT_SYSTEM },
    { role: 'user', content: prompt }
  ];
  return chat(messages, { temperature: 0.2, maxTokens: 300 })
    .then(function (res) {
      var fixed = String(res.content || '').trim()
        .replace(/^["'“”「」]|["'“”「」]$/g, '')
        .replace(/\s+/g, '');
      if (!fixed || fixed.length > 40) return t;
      if (!/[\u4e00-\u9fa5]/.test(fixed)) return t;
      // 护栏：纠错结果与原句长度差过大，或没有一个共有汉字，说明模型跑偏，回退原文
      if (Math.abs(fixed.length - t.length) >= 3) return t;
      if (commonHan(t, fixed) === 0) return t;
      return fixed;
    })
    .catch(function () { return t; });
}

// ---------------- 语音识别 ASR ----------------
// 星火 Spark-Audio-1.0 实时 WebSocket 事件流：
// 建连 -> session.update 设定转写指令 -> 分片 append 音频(裸 PCM, 每片 32000 字节) -> commit -> 收 response.text.done。
// 音频要求 16kHz / 16bit / 单声道 pcm/wav；鉴权 Bearer 与聊天同一把 APIKey。

// 转写指令：保留普通话 / 方言原话，不翻译、不输出英文、不总结解释。
var ASR_INSTRUCTIONS =
  '你是语音转写助手。请把听到的音频原样转写成文字：说普通话就写普通话，说方言就保留方言原话，' +
  '不要翻译、不要改成英文、不要总结、不要解释、不要添加称呼或问候语，只输出转写出的那一句口语原文。';

function readArrayBuffer(fp) {
  return new Promise(function (resolve, reject) {
    wx.getFileSystemManager().readFile({
      filePath: fp,
      success: function (r) { resolve(r.data); },
      fail: reject
    });
  });
}

function recognize(bufOrPath, cuid) {
  var key = cfg.getAsrKey();
  if (!key) return Promise.reject(new Error('offline'));

  // 入参可以是裸 PCM ArrayBuffer（帧累积），也兼容旧的录音文件路径
  var readBuf = (typeof bufOrPath === 'string') ? readArrayBuffer(bufOrPath) : Promise.resolve(bufOrPath);

  return readBuf.then(function (buf) {
    if (!buf || buf.byteLength < 1600) return Promise.reject(new Error('录音太短，请靠近再说一次'));

    // 裸 PCM：16kHz / 16bit / 单声道，服务端 input_audio_format=raw，不能带 WAV 头
    var audioBuf = buf;

    return new Promise(function (resolve, reject) {
      var socket = null;
      var done = false;
      var ready = false;
      var sent = false;
      var fullText = '';
      var timer = null;

      var fail = function (err, code) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        try { if (socket) socket.close(); } catch (e) {}
        if (err && code) err.code = code;
        console.log('[asr] 失败:', code, '|', (err && (err.errMsg || err.message)));
        reject(err || new Error('识别失败'));
      };
      var succeed = function (text) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        try { if (socket) socket.close(); } catch (e) {}
        resolve(text);
      };

      // 16kHz/16bit/单声道：每秒 32000 字节。按实时速率分片发送，每片 100ms（3200 字节），
      // 间隔 100ms 发一片；过快灌入会让实时流引擎缓冲溢出、丢帧，导致识别不全或跑偏。
      var CHUNK = 3200;
      var total = audioBuf.byteLength;
      var slices = [];
      var off = 0;
      while (off < total) {
        var end = Math.min(off + CHUNK, total);
        slices.push(wx.arrayBufferToBase64(audioBuf.slice(off, end)));
        off = end;
      }
      console.log('[asr] 音频分片数:', slices.length, '| 总字节:', total);

      var sendAudio = function () {
        if (sent || done) return;
        sent = true;
        var i = 0;
        var next = function () {
          if (done) return;
          if (i >= slices.length) {
            console.log('[asr] 音频发完，发送 commit');
            socket.send({ data: JSON.stringify({ type: 'input_audio_buffer.commit' }) });
            return;
          }
          socket.send({ data: JSON.stringify({ type: 'input_audio_buffer.append', audio: slices[i] }) });
          i += 1;
          if (i < slices.length) setTimeout(next, 100);
          else next();
        };
        next();
      };

      socket = wx.connectSocket({
        url: cfg.ASR_WS,
        header: { Authorization: 'Bearer ' + key },
        fail: function (e) { console.log('[asr] connectSocket fail:', e && (e.errMsg || e)); fail(e || new Error('语音连接失败'), 'network'); }
      });

      socket.onOpen(function () {
        console.log('[asr] ws onOpen 已连上');
        // 兜底：若 session 事件迟迟不下发，也在短暂延迟后发送音频；正常路径由 session.updated 触发。
        setTimeout(function () { if (!ready) sendAudio(); }, 800);
      });

      socket.onMessage(function (msg) {
        var ev;
        try { ev = JSON.parse(msg.data); } catch (e) { return; }
        console.log('[asr] 收到事件:', ev && ev.type, (ev && ev.error) ? JSON.stringify(ev.error) : '');
        if (ev.type === 'session.created') {
          // 下发转写指令（普通话 / 方言原样保留，不翻译、不输出英文）；并显式声明音频格式 16k/16bit/单声道
          socket.send({
            data: JSON.stringify({
              type: 'session.update',
              session: {
                model: 'spark-audio',
                instructions: ASR_INSTRUCTIONS,
                input_audio_format: 'raw',
                sample_rate: 16000,
                channels: 1,
                bit_depth: 16
              }
            })
          });
        } else if (ev.type === 'session.updated') {
          ready = true;
          sendAudio();
        } else if (ev.type === 'response.text.delta') {
          fullText += ev.delta || '';
        } else if (ev.type === 'response.text.done') {
          succeed(String(ev.text || fullText || '').trim());
        } else if (ev.type === 'response.done') {
          if (fullText) succeed(fullText.trim());
        } else if (ev.type === 'error') {
          fail(new Error((ev.error && ev.error.message) || '识别失败'), 'asr');
        }
      });

      socket.onError(function (e) { console.log('[asr] ws onError:', e && (e.errMsg || e)); fail(e || new Error('语音识别失败'), 'network'); });
      socket.onClose(function (e) {
        console.log('[asr] ws onClose:', e && (e.code || e.reason), 'wasClean=', e && e.wasClean);
        if (fullText) succeed(fullText.trim());
        else if (!done) fail(new Error('语音连接已断开'), 'network');
      });

      timer = setTimeout(function () {
        if (fullText) succeed(fullText.trim());
        else fail(new Error('识别超时，请靠近再说一次'), 'timeout');
      }, 15000);
    });
  }).then(function (raw) {
    // 原始 ASR 转写先落日志，便于区分是音频/引擎听岔，还是后续纠错改坏
    var rawText = String(raw || '').trim();
    var secs = (audioBuf.byteLength / 32000).toFixed(2);
    console.log('[asr] 原始转写:', rawText, '| 音频字节:', audioBuf.byteLength, '| 约', secs + 's');
    // 实测发现：多模态对话模型直出转写已较准，二次模型纠错反而可能把正确句子脑补成另一句。
    // 默认直接返回引擎原始转写；repairDialectSpeech 保留备用，确有方言同音错字时再按需开启。
    return rawText;
  });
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
