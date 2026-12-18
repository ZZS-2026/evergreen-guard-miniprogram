// ============================================================
// 语音听写大模型 V2.0（spark_asr_v2）中转：方言免切换，老人带口音也稳。
// 协议：wss://iat.cn-huabei-1.xf-yun.com/v1
//   URL 上带 host / date / authorization（HMAC-SHA256 签名）
//   帧：header.status 0 首帧（含 parameter.iat）、1 中间帧、2 末帧
//   回包：payload.result.text 是 base64 的 JSON，里面 ws 是分词结果
// 入参：16k / 16bit / 单声道 裸 PCM 的 base64；出参：纯文本字符串。
// ============================================================
var crypto = require('crypto');
var cfg = require('../config.js');

var WebSocket = null;
try {
  WebSocket = require('ws');
} catch (e) {
  WebSocket = null;
}

var HOST = 'iat.cn-huabei-1.xf-yun.com';
var PATH = '/v1';

// 按讯飞文档生成带签名的 wss 地址
function buildAuthUrl(c) {
  // date 必须是 GMT/RFC1123，服务端允许 300 秒时钟偏差
  var date = new Date().toUTCString();
  var origin = 'host: ' + HOST + '\ndate: ' + date + '\nGET ' + PATH + ' HTTP/1.1';
  var signature = crypto.createHmac('sha256', c.apiSecret).update(origin).digest('base64');
  var authOrigin =
    'api_key="' + c.apiKey + '", algorithm="hmac-sha256", ' +
    'headers="host date request-line", signature="' + signature + '"';
  var authorization = Buffer.from(authOrigin, 'utf8').toString('base64');
  return 'wss://' + HOST + PATH +
    '?host=' + encodeURIComponent(HOST) +
    '&date=' + encodeURIComponent(date) +
    '&authorization=' + encodeURIComponent(authorization);
}

// 解析一帧回包里的文本；返回 { words, last }
function parseResult(textB64) {
  var raw = Buffer.from(String(textB64 || ''), 'base64').toString('utf8');
  var d = {};
  try { d = JSON.parse(raw); } catch (e) { return { words: '', last: false }; }
  var words = '';
  (d.ws || []).forEach(function (item) {
    (item.cw || []).forEach(function (cw) {
      if (cw && typeof cw.w === 'string') words += cw.w;
    });
  });
  return { words: words, last: !!d.ls };
}

// 本地术语纠错表：控制台热词（res_id）已能纠正"乐龄"，但"肇庆"这类本地地名仍会听成
// "邵江/韶江"。对竞赛/本地场景做一次确定性替换，避免下游大模型把地名理解错。
// 第二段是粤语字 -> 普通话：语音听写会把粤语原字直接吐出来（喺/睇/唔係/瞓），
// 老人看屏幕、听播报都要普通话，所以在服务端统一转一遍。
// 注意顺序：先长词短词，例如"唔係"必须在"係"之前替换。
var FIX = [
  // 1. 本地专有名词
  ['邵江', '肇庆'], ['韶江', '肇庆'], ['绍江', '肇庆'], ['少江', '肇庆'],
  ['乐陵', '乐龄'], ['樂陵', '乐龄'], ['乐灵', '乐龄'],
  // 2. 粤语短语（长词优先）
  ['唔係', '不是'], ['唔系', '不是'], ['唔好', '不好'], ['唔使', '不用'],
  ['唔知', '不知道'], ['唔想', '不想'], ['唔该', '谢谢'], ['唔舒服', '不舒服'],
  ['系咪', '是不是'], ['嘅嘢', '的东西'], ['嗰个', '那个'], ['呢个', '这个'],
  ['头先', '刚才'], ['頭先', '刚才'], ['而家', '现在'], ['琴日', '昨天'],
  ['尋日', '昨天'], ['听日', '明天'], ['聽日', '明天'], ['朝早', '早上'],
  ['一阵', '一会儿'], ['一陣', '一会儿'], ['仲有', '还有'], ['点去', '怎么去'],
  ['點去', '怎么去'], ['点样', '怎么样'], ['點樣', '怎么样'], ['点算', '怎么办'],
  ['點算', '怎么办'], ['食饭', '吃饭'], ['食藥', '吃药'], ['食药', '吃药'],
  // 3. 粤语单字
  ['係', '是'], ['喺', '在'], ['冇', '没有'], ['嘅', '的'], ['啲', '些'],
  ['咁', '这么'], ['佢', '他'], ['哋', '们'], ['睇', '看'], ['瞓', '睡'],
  ['饮', '喝'], ['飲', '喝'], ['點', '点'], ['幫', '帮'], ['仲', '还'],
  ['攞', '拿'], ['執', '收拾']
];

function fixTerms(text) {
  var s = String(text || '');
  FIX.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
  return s;
}

function recognize(pcmBase64) {
  var a = cfg.ASR || {};
  var c = a.iat || {};
  if (!WebSocket) {
    return Promise.reject({ status: 503, message: '语音识别依赖缺失：服务端未安装 ws 模块' });
  }
  if (!c.appId || !c.apiKey || !c.apiSecret) {
    return Promise.reject({ status: 503, message: '语音识别未配置：缺少 appId / apiKey / apiSecret' });
  }

  // 应用级热词：讯飞控制台「个性化热词」通过 res_id 关联，首帧/中间帧/末帧都要带
  var mkHeader = function (status) {
    var h = { app_id: c.appId, status: status };
    if (c.resId) h.res_id = c.resId;
    return h;
  };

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
    var fullText = '';
    var lastSn = 0;
    var timer = null;

    var finish = function (err, text) {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try { if (ws) ws.close(); } catch (e) {}
      if (err) reject(err); else resolve(fixTerms(String(text || '').trim()));
    };

    timer = setTimeout(function () {
      if (fullText) finish(null, fullText);
      else finish({ status: 504, message: '语音识别超时，请再说一次' });
    }, a.timeoutMs || 30000);

    var url;
    try {
      url = buildAuthUrl({ apiKey: c.apiKey, apiSecret: c.apiSecret });
    } catch (e) {
      finish({ status: 500, message: '语音识别签名失败: ' + (e.message || e) });
      return;
    }

    try {
      ws = new WebSocket(url, { handshakeTimeout: 12000 });
    } catch (e) {
      finish({ status: 502, message: '语音识别连接失败: ' + (e.message || e) });
      return;
    }

    // 每 1024 字节一包、间隔 40ms —— 讯飞文档给的推荐节奏，过快会拖慢出字
    var sendAudio = function () {
      var step = a.chunkBytes || 1024;
      var gap = a.chunkIntervalMs || 40;
      var seq = 0;
      var i = 0;
      var next = function () {
        if (done) return;
        if (i >= buf.length) {
          try {
            ws.send(JSON.stringify({
              header: mkHeader(2),
              payload: { audio: { encoding: 'raw', sample_rate: 16000, channels: 1, bit_depth: 16, seq: seq + 1, status: 2, audio: '' } }
            }));
          } catch (e) {}
          return;
        }
        var chunk = buf.slice(i, Math.min(i + step, buf.length));
        seq += 1;
        var isFirst = (seq === 1);
        var frame = {
          header: mkHeader(isFirst ? 0 : 1),
          payload: {
            audio: {
              encoding: 'raw', sample_rate: 16000, channels: 1, bit_depth: 16,
              seq: seq, status: isFirst ? 0 : 1, audio: chunk.toString('base64')
            }
          }
        };
        if (isFirst) {
          frame.parameter = {
            iat: {
              domain: 'spark_asr_v2',
              language: 'zh_cn',
              accent: 'mandarin',      // V2 支持方言免切换，这里固定 mandarin
              rlang: 'zh-cn',          // 结果用简体中文（默认简体，显式声明避免出繁体）
              result: { encoding: 'utf8', compress: 'raw', format: 'json' }
            }
          };
        }
        try { ws.send(JSON.stringify(frame)); } catch (e) {
          finish({ status: 502, message: '语音数据发送失败' });
          return;
        }
        i += step;
        setTimeout(next, gap);
      };
      next();
    };

    ws.on('open', function () { sendAudio(); });

    ws.on('message', function (raw) {
      var ev;
      try { ev = JSON.parse(raw.toString()); } catch (e) { return; }

      var h = ev.header || {};
      if (h.code !== undefined && h.code !== 0) {
        finish({ status: 502, message: '语音识别失败(' + h.code + '): ' + (h.message || '未知错误') });
        return;
      }

      var r = (ev.payload && ev.payload.result) || null;
      if (r && r.text) {
        var seqNo = r.seq || 0;
        if (seqNo > lastSn) {                 // 防止同一帧重复累加
          lastSn = seqNo;
          var parsed = parseResult(r.text);
          fullText += parsed.words;
        }
      }

      // header.status === 2 表示整段结束
      if (h.status === 2) {
        if (fullText) finish(null, fullText);
        else finish({ status: 422, message: '没听清，请靠近再说一次' });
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

module.exports = { recognize: recognize, buildAuthUrl: buildAuthUrl };
