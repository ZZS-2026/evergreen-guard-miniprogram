// ============================================================
// 在线模型配置（对应 H5 的 cg_gw / cg_key / postAI）
// 说明：
// 1) 网关地址 / 密钥可存本地缓存 cg_gw / cg_key；未填则回退下面的开发者内置默认值，终端用户无需操作。
// 2) 内置默认 Key 存在时 available() 为 true；只有默认值也缺失时才走本地规则兜底。
// 3) 真机/预览前，必须在小程序后台「开发管理 - 开发设置 - 服务器域名」里
//    把 https 域名加入 request，语音识别 wss 域名加入 wss 合法域名。
// 4) 聊天为星火 MASS（OpenAI 兼容），语音识别为 Spark-Audio-1.0 WebSocket，Bearer 同一把 APIKey。
// ============================================================

function saved(key) {
  try {
    return String(wx.getStorageSync(key) || '');
  } catch (e) {
    return '';
  }
}

// 网关域名（去掉结尾斜杠）；留空时默认走讯飞星辰 MASS 公开端点
var DEFAULT_BASE = 'https://maas-api.cn-huabei-1.xf-yun.com';
function getBase() {
  var b = saved('cg_gw').replace(/\/+$/, '');
  return b || DEFAULT_BASE;
}

// 开发者在此填一次 APIKey；终端用户无需填写。
// 注意：仓库公开时 Key 会随代码可见，竞赛演示可临时使用；正式上线务必改为云函数 / 后端中转，不要把 Key 留在客户端。
var DEFAULT_KEY = 'ak-oycuisvzrCCoMEx1A7jhwqI7HI06Zy69';

// 密钥：本地缓存优先，未填则回退开发者内置默认 Key
function getKey() {
  return saved('cg_key') || DEFAULT_KEY;
}

// TTS 音频接口（返回音频文件）；为空则不做云端播报
function getTtsUrl() {
  return saved('cg_tts');
}

// 两套聊天模型预设：主用讯飞星辰 MASS（OpenAI 兼容）；失败降级备用端点。
// path 为网关相对路径；若直连开放平台，可在 preset 里直接写完整 endpoint。
var PRESETS = {
  primary: {
    label: '星火',
    path: '/v2/chat/completions',
    model: 'spark-x2.6-1.7b',
    temperature: 0.7,
    maxTokens: 1000
  },
  fallback: {
    label: '星火备用',
    path: '/v2/chat/completions',
    model: 'spark-x2.6-1.7b',
    temperature: 0.7,
    maxTokens: 1000
  }
};

// 语音识别（ASR）：星火 Spark-Audio-1.0 实时 WebSocket 事件流（轻量鉴权，Bearer 同一把 APIKey）。
var ASR_WS = 'wss://tokens.xf-yun.com/omni/v1/realtime';

function joinUrl(base, path) {
  if (/^https?:\/\//i.test(path)) return path;
  return base + path;
}

module.exports = {
  getBase: getBase,
  getKey: getKey,
  getTtsUrl: getTtsUrl,
  PRESETS: PRESETS,
  ASR_WS: ASR_WS,
  joinUrl: joinUrl
};
