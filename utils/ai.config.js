// ============================================================
// 在线模型配置
// 说明：
// 1) 聊天大模型主备：智谱 GLM-4.7-Flash 主用，硅基流动 Qwen2.5-7B 备用，均为免费、OpenAI 兼容接口。
// 2) 语音识别（ASR）走星火 Spark-Audio-1.0 WebSocket，凭证与聊天分开。
// 3) 平台凭证可在配置页覆盖（本地缓存）；未填则用下面开发者内置默认值。
// 4) 真机/预览前，在小程序后台「开发管理 - 开发设置 - 服务器域名」加入对应域名。
// 注意：仓库公开时 Key 会随代码可见，竞赛演示可临时使用；正式上线务必改为后端中转。
// ============================================================

function saved(key) {
  try {
    return String(wx.getStorageSync(key) || '');
  } catch (e) {
    return '';
  }
}

// ---------------- 聊天大模型（主备，OpenAI 兼容，均为免费模型） ----------------
// key：开发者内置 APIKey；留空则该平台不参与在线聊天。
// 主用智谱 GLM-4.7-Flash（永久免费，国内直连）；备用硅基流动 Qwen2.5-7B-Instruct（免费开源模型）。
var CHAT_PLATFORMS = {
  zhipu: {
    label: '智谱 GLM',
    base: 'https://open.bigmodel.cn/api/paas/v4',
    path: '/chat/completions',
    model: 'glm-4.7-flash',
    temperature: 0.7,
    maxTokens: 1000,
    thinkOff: true,
    key: '546ebad2bcd946ccbbafa07d7060bc35.gAKiNvOMkY397h7Y'
  },
  silicon: {
    label: '硅基流动',
    base: 'https://api.siliconflow.cn/v1',
    path: '/chat/completions',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    temperature: 0.7,
    maxTokens: 1000,
    key: 'pk-tzikimefcviysptwkdmlmuksdkeykfvkryirlxxfarolrmeu'
  }
};

// 主用 -> 备用 的降级顺序
var CHAT_ORDER = ['zhipu', 'silicon'];

function getPlatform(name) {
  return CHAT_PLATFORMS[name] || CHAT_PLATFORMS[CHAT_ORDER[0]];
}

// 某平台密钥：本地缓存优先，未填回退内置默认
function getChatKey(name) {
  var p = getPlatform(name);
  return saved('cg_key_' + name) || p.key;
}

// 是否有任一聊天平台可用
function hasChat() {
  return CHAT_ORDER.some(function (n) { return !!getChatKey(n); });
}

// ---------------- 语音识别（星火 Spark-Audio-1.0 WebSocket） ----------------
var ASR_WS = 'wss://tokens.xf-yun.com/omni/v1/realtime';
// 星火 ASR 凭证（与聊天大模型分开）
var ASR_DEFAULT_KEY = 'ak-oycuisvzrCCoMEx1A7jhwqI7HI06Zy69';
function getAsrKey() {
  return saved('cg_key_asr') || ASR_DEFAULT_KEY;
}

// TTS 音频接口（返回音频文件）；为空则不做云端播报
function getTtsUrl() {
  return saved('cg_tts');
}

function joinUrl(base, path) {
  if (/^https?:\/\//i.test(path)) return path;
  return base + path;
}

module.exports = {
  CHAT_PLATFORMS: CHAT_PLATFORMS,
  CHAT_ORDER: CHAT_ORDER,
  getPlatform: getPlatform,
  getChatKey: getChatKey,
  hasChat: hasChat,
  getAsrKey: getAsrKey,
  getTtsUrl: getTtsUrl,
  ASR_WS: ASR_WS,
  joinUrl: joinUrl
};
