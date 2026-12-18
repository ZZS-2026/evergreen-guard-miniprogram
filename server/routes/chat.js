// ============================================================
// 聊天中转：后端持有第三方大模型 Key，前端只调自家后端，不再直连第三方。
// 主用智谱 GLM，失败自动切备用硅基流动；OpenAI 兼容 /chat/completions。
// ============================================================
var cfg = require('../config.js');

function joinUrl(base, path) {
  return /^https?:\/\//i.test(path) ? path : base + path;
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

async function callPlatform(name, body) {
  var p = cfg.CHAT[name];
  if (!p || !p.key) throw new Error('平台未配置 ' + name);

  var payload = {
    model: p.model,
    messages: body.messages,
    temperature: body.temperature != null ? body.temperature : p.temperature,
    max_tokens: body.maxTokens || p.maxTokens
  };
  // 智谱思考模型：关闭思维链，避免 token 被思考过程耗尽、正文为空
  if (p.thinkOff) payload.thinking = { type: 'disabled' };

  // 免费额度的模型经常瞬时限流（智谱 1305/429），同一平台内部先重试几次，
  // 避免老人端直接看到"AI 402/429"这种报错。
  // 重试时顺带换模型：4.7-flash 限流就换 4-flash，实测 4-flash 基本一直可用。
  var models = (p.models && p.models.length) ? p.models : [p.model];
  var tries = p.retry || Math.max(3, models.length);
  var lastErr = null;
  for (var attempt = 1; attempt <= tries; attempt++) {
    payload.model = models[(attempt - 1) % models.length];
    try {
      var res = await fetch(joinUrl(p.base, p.path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + p.key },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        var err = new Error('AI ' + res.status);
        // 429 / 5xx 属于瞬时故障，值得重试；其他 4xx（如 402 余额不足）重试无用
        if (res.status !== 429 && res.status < 500) throw err;
        lastErr = err;
      } else {
        var data = await res.json();
        var msg = data && data.choices && data.choices[0] && data.choices[0].message;
        var content = String((msg && msg.content) || '').trim();
        if (!content) throw new Error('AI 空响应');
        return { content: content, model: p.label };
      }
    } catch (e) {
      // 非瞬时错误（余额不足、鉴权失败、空响应）直接抛，交给下一家平台
      if (!/^AI (429|5\d\d)$/.test(e.message)) throw e;
      lastErr = e;
    }
    if (attempt < tries) await sleep(600 * attempt);
  }
  throw lastErr || new Error('AI 调用失败');
}

// 主用 -> 备用 降级；全部失败抛最后一个错误
async function chat(body) {
  var lastErr = null;
  for (var i = 0; i < cfg.CHAT_ORDER.length; i++) {
    var name = cfg.CHAT_ORDER[i];
    try {
      return await callPlatform(name, body);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('所有模型均不可用');
}

module.exports = { chat: chat };
