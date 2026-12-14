// ============================================================
// 在线模型配置（对应 H5 的 cg_gw / cg_key / postAI）
// 说明：
// 1) 网关地址存本地缓存 cg_gw，密钥存 cg_key；可在「我的 → 语音增强网关设置」里填写。
// 2) 留空时 available() 为 false，全部自动走本地规则兜底，页面不会报错。
// 3) 真机/预览前，必须在小程序后台「开发管理 - 开发设置 - 服务器域名」里
//    把用到的 https 域名加进 request / uploadFile / downloadFile 合法域名。
// 4) 接通义千问时，把下面 preset 的 path / model 换成 DashScope 兼容模式对应值即可。
// ============================================================

function saved(key) {
  try {
    return String(wx.getStorageSync(key) || '');
  } catch (e) {
    return '';
  }
}

// 网关域名（去掉结尾斜杠）
function getBase() {
  return saved('cg_gw').replace(/\/+$/, '');
}

// 密钥
function getKey() {
  return saved('cg_key');
}

// TTS 音频接口（返回音频文件）；为空则不做云端播报
function getTtsUrl() {
  return saved('cg_tts');
}

// 两套聊天模型预设：主用 MiniMax，失败降级星火（对齐 H5 callAI 降级顺序）。
// path 为网关相对路径；若直连开放平台，可在 preset 里直接写完整 endpoint。
var PRESETS = {
  primary: {
    label: 'MiniMax',
    path: '/minimax-m3',
    model: 'MiniMax-M3.1-Flash',
    temperature: 0.7,
    maxTokens: 1000
  },
  fallback: {
    label: '星火',
    path: '/spark-chat',
    model: 'spark-x2.6-1.7b',
    temperature: 0.7,
    maxTokens: 1000
  }
};

// 语音识别（ASR）：H5 优先星火二进制 /api/spark-asr，失败退回 /api/asr（base64 JSON）。
var ASR_PATHS = {
  spark: '/api/spark-asr',
  generic: '/api/asr'
};

function joinUrl(base, path) {
  if (/^https?:\/\//i.test(path)) return path;
  return base + path;
}

module.exports = {
  getBase: getBase,
  getKey: getKey,
  getTtsUrl: getTtsUrl,
  PRESETS: PRESETS,
  ASR_PATHS: ASR_PATHS,
  joinUrl: joinUrl
};
