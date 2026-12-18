// ============================================================
// 统一 AI 服务层：聊天(LLM) / 语音识别(ASR) / 语音播报(TTS)
// 对齐 H5 的 postAI / callAI / asrFromWav / speakReply
// 设计原则：在线可用就调云端，不可用或失败一律 reject，由页面回退本地规则兜底。
// ============================================================

var cfg = require('./ai.config.js');
var api = require('./api.js');

// 聊天统一走后端中转：后端持有大模型 Key 并做主备降级，前端不再直连第三方、不携带密钥。
// messages: [{role:'system'|'user'|'assistant', content:'...'}]
// 返回 Promise<{ content: string, model: string, raw: object }>
function chat(messages, opts) {
  opts = opts || {};
  return api.request('/api/chat', 'POST', {
    messages: messages,
    temperature: opts.temperature,
    maxTokens: opts.maxTokens
  }).then(function (r) {
    return { content: r.content, model: r.model, raw: r };
  });
}

// 是否有在线能力：聊天走后端；语音识别本轮仍直连星火（后端中转留待下一轮）。
function available() {
  return true;
}

// 通用请求头（TTS 下载等不带鉴权的场景使用）
function headers(extra) {
  return Object.assign({ 'Content-Type': 'application/json' }, extra || {});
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

// 录音若是 WAV，剥掉 RIFF 头只留裸 PCM（星火 raw 格式不能带文件头）；不是 WAV 原样返回。
function stripWavHeader(buf) {
  if (!buf || buf.byteLength < 48) return buf;
  try {
    var head = new Uint8Array(buf, 0, Math.min(buf.byteLength, 1024));
    var isRiff = head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46;
    if (!isRiff) return buf;
    var view = new DataView(buf);
    var off = 12;
    while (off + 8 <= buf.byteLength) {
      var id = String.fromCharCode(head[off], head[off + 1], head[off + 2], head[off + 3]);
      var size = view.getUint32(off + 4, true);
      if (id === 'data') {
        var start = off + 8;
        var end = Math.min(start + size, buf.byteLength);
        return buf.slice(start, end);
      }
      off += 8 + size + (size % 2);
    }
    return buf;
  } catch (e) {
    return buf;
  }
}

// 语音识别统一走后端中转（POST /api/asr）：前端只发 16k/16bit/单声道裸 PCM 的 base64。
// 这样做的好处：手机端不用把 tokens.xf-yun.com 加进 socket 合法域名（原来的失败点），
// 且星火密钥只留在服务端；通道与聊天一致，能通就是能通。
// 入参：ArrayBuffer（裸 PCM 或 WAV）或录音临时文件路径；返回 Promise<string>。
function recognize(bufOrPath, cuid) {
  var readBuf = (typeof bufOrPath === 'string') ? readArrayBuffer(bufOrPath) : Promise.resolve(bufOrPath);

  return readBuf.then(function (buf) {
    if (!buf || !buf.byteLength) return Promise.reject(new Error('没录到声音，请按住绿色按钮再说一次'));
    var pcm = stripWavHeader(buf);
    if (!pcm || pcm.byteLength < 1600) return Promise.reject(new Error('录音太短，请靠近再说一次'));

    var secs = (pcm.byteLength / 32000).toFixed(2);
    console.log('[asr] 上传后端识别 | PCM 字节:', pcm.byteLength, '| 约', secs + 's');

    return new Promise(function (resolve, reject) {
      wx.request({
        url: api.API_BASE + '/api/asr',
        method: 'POST',
        timeout: 30000,
        header: { 'Content-Type': 'application/json' },
        data: { audio: wx.arrayBufferToBase64(pcm), cuid: cuid || '' },
        success: function (res) {
          var d = res.data || {};
          if (res.statusCode >= 200 && res.statusCode < 300 && d.ok) {
            var text = String(d.text || '').trim();
            console.log('[asr] 后端转写结果:', text);
            if (text) resolve(text);
            else reject(new Error('没听清，请靠近再说一次'));
            return;
          }
          var msg = d.message || ('语音识别失败 HTTP ' + res.statusCode);
          console.log('[asr] 后端返回错误:', res.statusCode, msg);
          var err = new Error(msg);
          err.code = 'asr';
          reject(err);
        },
        fail: function (err) {
          var raw = (err && err.errMsg) || String(err || '');
          console.log('[asr] 识别请求失败:', raw);
          // 真机上最常见的是"域名不在白名单"（预览时没勾"不校验合法域名"），
          // 把原始原因带出来，用户能一眼看出是网络还是白名单问题。
          var e = new Error('语音服务连不上（' + raw + '）');
          e.code = 'network';
          reject(e);
        }
      });
    });
  });
}

// ---------------- 语音播报 TTS ----------------
// H5 用浏览器本机 speechSynthesis，小程序没有该能力。
// 音频由自家后端 /api/tts 中转（Edge 朗读合成 mp3），前端下载后用 InnerAudioContext 播放；
// 后端合成失败则 reject，页面据此给用户提示，不伪造声音。
var _player = null;

function stopSpeak() {
  try {
    if (_player) { _player.stop(); _player.destroy(); _player = null; }
  } catch (e) {}
}

// 返回 Promise<player>；后端合成失败时 reject。
// 音频由自家后端 /api/tts 中转，前端不接触第三方密钥。
function speakText(text) {
  var t = String(text || '').trim();
  if (!t) return Promise.reject(new Error('empty'));

  // 数字口语化：对齐 H5 speechText，避免念成字母
  t = t.replace(/120/g, '幺二零').replace(/110/g, '幺幺零');
  var url = api.API_BASE + '/api/tts?text=' + encodeURIComponent(t);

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
  parseCompanion: parseCompanion,
  localLevel: localLevel,
  summarizeAlert: summarizeAlert,
  recognize: recognize,
  speakText: speakText,
  stopSpeak: stopSpeak
};
