// ============================================================
// 语音播报中转（TTS）：后端子进程调用 edge-tts（微软 Edge 朗读）生成 mp3。
// 免密钥、免费中文女声；文本经 argv 传递（execFile 不走 shell，无命令注入）。
// 失败抛错由入口统一转 JSON；临时音频用完即删。
// ============================================================
var cfg = require('../config.js');
var os = require('os');
var fs = require('fs');
var path = require('path');
var execFile = require('child_process').execFile;

function runCli(cmd, args, timeout) {
  return new Promise(function (resolve, reject) {
    execFile(cmd, args, { timeout: timeout, maxBuffer: 1024 * 1024 }, function (err, stdout, stderr) {
      if (err) {
        var detail = (stderr || err.message || '').toString().trim();
        reject({ status: 502, message: '语音合成失败: ' + detail.slice(0, 200) });
        return;
      }
      resolve();
    });
  });
}

// 待合成文本 -> 音频 Buffer(mp3)
async function speech(text) {
  var t = String(text || '').trim();
  if (!t) throw { status: 400, message: '播报内容为空' };

  var p = cfg.TTS;
  if (!p || !p.script) throw { status: 503, message: '语音播报未配置' };

  // 长度上限，避免长文本合成超时
  if (p.maxChars && t.length > p.maxChars) t = t.slice(0, p.maxChars);

  var tmp = path.join(os.tmpdir(), 'tts_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.mp3');
  // 显式解释器 + 绝对脚本路径，避免 systemd 环境 PATH 找不到 edge-tts
  var args = [p.script, '--voice=' + p.voice, '--rate=' + p.rate, '--text=' + t, '--write-media=' + tmp];

  try {
    await runCli(p.interpreter, args, 15000);
    var buf = fs.readFileSync(tmp);
    if (!buf || buf.length === 0) throw { status: 502, message: '语音合成返回空音频' };
    return buf;
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) {}
  }
}

module.exports = { speech: speech };
