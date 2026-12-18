// ============================================================
// 语音识别中转（ASR）：后端连讯飞星火 Realtime WS，前端只发 PCM。
// 好处：手机端不用配 wss 合法域名；密钥只在服务端；协议细节集中在一处。
// 入参：16kHz / 16bit / 单声道 裸 PCM（不带 WAV 头）的 base64。
// 出参：{ ok: true, text: '...' }；失败抛 { status, message }。
// ============================================================
var cfg = require('../config.js');
var iat = require('./iat.js');

var WebSocket = null;
try {
  WebSocket = require('ws');
} catch (e) {
  WebSocket = null;
}

// 从 response 结构里兜底取文本
function extractOutput(resp) {
  var out = (resp && resp.output) || [];
  var parts = [];
  out.forEach(function (item) {
    (item.content || []).forEach(function (c) {
      if (c && typeof c.text === 'string') parts.push(c.text);
    });
  });
  return parts.join('');
}

function recognize(pcmBase64) {
  var a = cfg.ASR;
  // 走哪个引擎由 config.ASR.provider 决定；iat 凭据不全会在上面直接报错，便于定位
  if (a && a.provider === 'iat') {
    return iat.recognize(pcmBase64);
  }
  if (!WebSocket) {
    return Promise.reject({ status: 503, message: '语音识别依赖缺失：服务端未安装 ws 模块' });
  }
  if (!a || !a.key) {
    return Promise.reject({ status: 503, message: '语音识别未配置' });
  }

  var buf;
  try {
    buf = Buffer.from(String(pcmBase64 || ''), 'base64');
  } catch (e) {
    buf = Buffer.alloc(0);
  }
  if (!buf.length) return Promise.reject({ status: 400, message: '没有收到语音数据' });
  if (buf.length < 1600) return Promise.reject({ status: 400, message: '录音太短，请靠近再说一次' });
  if (a.maxBytes && buf.length > a.maxBytes) buf = buf.slice(0, a.maxBytes);

  return new Promise(function (resolve, reject) {
    var ws = null;
    var done = false;
    var updated = false;
    var fullText = '';
    var timer = null;

    var finish = function (err, text) {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try { if (ws) ws.close(); } catch (e) {}
      if (err) reject(err); else resolve(String(text || '').trim());
    };

    timer = setTimeout(function () {
      if (fullText) finish(null, fullText);
      else finish({ status: 504, message: '语音识别超时，请再说一次' });
    }, a.timeoutMs || 30000);

    try {
      ws = new WebSocket(a.ws, { headers: { Authorization: 'Bearer ' + a.key }, handshakeTimeout: 12000 });
    } catch (e) {
      finish({ status: 502, message: '语音识别连接失败: ' + (e.message || e) });
      return;
    }

    var sendAudio = function () {
      var step = a.chunkBytes || 3200;
      var i = 0;
      var next = function () {
        if (done) return;
        if (i >= buf.length) {
          try { ws.send(JSON.stringify({ type: 'input_audio_buffer.commit' })); } catch (e) {}
          return;
        }
        var chunk = buf.slice(i, Math.min(i + step, buf.length));
        try {
          ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: chunk.toString('base64') }));
        } catch (e) {
          finish({ status: 502, message: '语音数据发送失败' });
          return;
        }
        i += step;
        setTimeout(next, a.chunkIntervalMs || 100);
      };
      next();
    };

    ws.on('open', function () {
      // 兜底：session.created 迟迟不来也发音频
      setTimeout(function () { if (!updated && !done) sendAudio(); }, 1200);
    });

    ws.on('message', function (raw) {
      var ev;
      try { ev = JSON.parse(raw.toString()); } catch (e) { return; }
      var t = ev.type;
      if (t === 'session.created') {
        try {
          ws.send(JSON.stringify({
            type: 'session.update',
            session: {
              model: a.model,
              instructions: a.instructions,
              input_audio_format: 'raw',
              sample_rate: a.sampleRate,
              channels: a.channels,
              bit_depth: a.bitDepth
            }
          }));
        } catch (e) {}
      } else if (t === 'session.updated') {
        updated = true;
        sendAudio();
      } else if (t === 'response.text.delta') {
        fullText += ev.delta || ev.content || '';
      } else if (t === 'response.text.done') {
        var one = ev.text || ev.delta || fullText || extractOutput(ev.response);
        finish(null, one);
      } else if (t === 'response.done') {
        var all = fullText || extractOutput(ev.response);
        if (all) finish(null, all);
        else finish({ status: 422, message: '没听清，请靠近再说一次' });
      } else if (t === 'error' || t === 'session.error') {
        var em = (ev.error && (ev.error.message || ev.error.code)) || ev.message || '识别失败';
        finish({ status: 502, message: '语音识别失败: ' + String(em).slice(0, 160) });
      }
    });

    ws.on('error', function (e) {
      finish({ status: 502, message: '语音识别连接异常: ' + ((e && e.message) || '网络不可达') });
    });

    ws.on('close', function () {
      if (done) return;
      if (fullText) finish(null, fullText);
      else finish({ status: 502, message: '语音识别连接被断开' });
    });
  });
}

module.exports = { recognize: recognize };
