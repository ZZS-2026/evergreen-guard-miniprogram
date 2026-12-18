// ============================================================
// 后端入口：Node 内置 http，零第三方依赖。
// 接口：
//   GET  /api/health   探活
//   POST /api/login    登录校验（family / community / senior）
//   GET  /api/db       拉取全量业务数据
//   POST /api/db       保存全量业务数据
//   POST /api/chat     聊天中转（后端持有大模型 Key）
//   POST /api/asr      语音识别中转（后端连星火 WS，前端只发 PCM）
//   GET  /api/tts      语音播报中转（后端合成 mp3）
// ============================================================
var http = require('http');
var fs = require('fs');
var cfg = require('./config.js');
var dbStore = require('./db.js');
var chatRoute = require('./routes/chat.js');
var dataRoute = require('./routes/data.js');
var ttsRoute = require('./routes/tts.js');
var asrRoute = require('./routes/asr.js');

function send(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    var chunks = [];
    req.on('data', function (c) { chunks.push(c); });
    req.on('end', function () {
      try {
        var raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject({ status: 400, message: '请求体不是合法 JSON' });
      }
    });
    req.on('error', reject);
  });
}

var server = http.createServer(async function (req, res) {
  var qIndex = req.url.indexOf('?');
  var pathname = qIndex >= 0 ? req.url.slice(0, qIndex) : req.url;
  var query = {};
  if (qIndex >= 0) {
    req.url.slice(qIndex + 1).split('&').forEach(function (kv) {
      if (!kv) return;
      var eq = kv.indexOf('=');
      var k = eq >= 0 ? kv.slice(0, eq) : kv;
      var v = eq >= 0 ? kv.slice(eq + 1) : '';
      try { query[decodeURIComponent(k)] = decodeURIComponent(v); } catch (e) { query[k] = v; }
    });
  }
  if (req.method === 'OPTIONS') { send(res, 200, { ok: true }); return; }

  // 访问日志：真机连不上时用来判断"请求到底有没有到服务器"，失败也不影响主流程。
  try {
    var logIp = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').replace('::ffff:', '');
    var logUa = String(req.headers['user-agent'] || '').slice(0, 60);
    var logLine = new Date().toISOString() + ' ' + logIp + ' ' + req.method + ' ' + pathname + ' ' + logUa + '\n';
    res.on('finish', function () {
      fs.appendFile('/var/log/everguard-access.log', logLine.replace('\n', ' ' + res.statusCode + '\n'), function () {});
    });
  } catch (e) {}

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      send(res, 200, { ok: true, uptime: Math.round(process.uptime()), storage: dbStore.status() });
      return;
    }
    if (pathname === '/api/chat' && req.method === 'POST') {
      var body = await readBody(req);
      send(res, 200, await chatRoute.chat(body));
      return;
    }
    if (pathname === '/api/tts' && req.method === 'GET') {
      var audio = await ttsRoute.speech(query.text);
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': audio.length,
        'Access-Control-Allow-Origin': '*'
      });
      res.end(audio);
      return;
    }
    if (pathname === '/api/asr' && req.method === 'POST') {
      var bodyAsr = await readBody(req);
      var asrText = await asrRoute.recognize(bodyAsr.audio);
      send(res, 200, { ok: true, text: asrText });
      return;
    }
    if (pathname === '/api/login' && req.method === 'POST') {
      var b = await readBody(req);
      send(res, 200, await dataRoute.login(b));
      return;
    }
    if (pathname === '/api/db' && req.method === 'GET') {
      send(res, 200, await dataRoute.getDb());
      return;
    }
    if (pathname === '/api/db' && req.method === 'POST') {
      var b2 = await readBody(req);
      send(res, 200, await dataRoute.saveDb(b2));
      return;
    }
    send(res, 404, { ok: false, message: '接口不存在' });
  } catch (e) {
    var status = e.status || 500;
    send(res, status, { ok: false, message: e.message || '服务器错误' });
  }
});

dbStore.init().then(function (dbMode) {
  console.log('[server] 存储模式：' + dbMode);
  server.listen(cfg.PORT, function () {
    console.log('[server] 乐龄助手后端已启动: http://127.0.0.1:' + cfg.PORT);
  });
});
