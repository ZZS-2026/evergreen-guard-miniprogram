// ============================================================
// 后端配置：端口、数据文件位置、第三方大模型凭证（仅服务端持有）
// 说明：聊天大模型主用智谱 GLM-4.7-Flash，备用硅基流动 Qwen2.5-7B，均为免费 OpenAI 兼容接口。
// 正式上线请把 Key 放到环境变量，不要随仓库公开。
// ============================================================
var path = require('path');
var seed = require('./seed.js');

var PORT = process.env.PORT || 3000;
// JSON 文件兜底位置（MySQL 不可用时用它，演示不中断）
var DB_FILE = path.join(__dirname, 'data', 'db.json');

// 业务数据库：服务器上已有的 MySQL 8.0（新建独立库 everguard，不动旧若依库）
// 连不上时后端自动回退 JSON 文件模式，前端接口 /api/db 不受影响。
var DB = {
  enabled: process.env.DB_ENABLED !== '0',
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'everguard',
  password: process.env.DB_PASS || 'EvgGuard2026_db',
  database: process.env.DB_NAME || 'everguard',
  connectionLimit: Number(process.env.DB_POOL || 4)
};

var CHAT = {
  zhipu: {
    label: '智谱 GLM',
    base: 'https://open.bigmodel.cn/api/paas/v4',
    path: '/chat/completions',
    model: 'glm-4.7-flash',
    // 同平台内模型兜底：4.7-flash 常被限流（1305/429），自动换 4-flash 顶上
    models: ['glm-4.7-flash', 'glm-4-flash', 'glm-4-flash-250414'],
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

// 主用 -> 备用 降级顺序
var CHAT_ORDER = ['zhipu', 'silicon'];

// 语音播报（TTS）：微软 Edge 朗读（edge-tts），免密钥、免费中文女声；
// 后端以子进程调用 edge-tts CLI 生成 mp3，前端只下载自家后端音频。
// 面向老人：温暖女声（晓晓）+ 语速放慢 10%，吐字更清楚。
var TTS = {
  provider: 'edge',
  interpreter: process.env.EDGE_TTS_PY || 'python3',
  script: process.env.EDGE_TTS_BIN || '/usr/local/bin/edge-tts',
  voice: 'zh-CN-XiaoxiaoNeural',
  rate: '-10%',
  maxChars: 200
};

// 语音识别（ASR）：讯飞星火 Spark-Audio Realtime（WebSocket）。
// 前端不再直连星火，改为把 PCM 交给后端中转——这样手机端不需要把 tokens.xf-yun.com
// 加进 socket 合法域名，且密钥只在服务端。协议：session.created -> session.update ->
// input_audio_buffer.append(分片) -> commit -> response.text.done。
var ASR = {
  // 'iat'  = 语音听写大模型 V2.0（spark_asr_v2，方言免切换，粤语/口音更稳）
  // 'omni' = 星火实时语音（spark-audio，通用，靠 instructions 引导转普通话）
  // 凭据齐全并实测通过后再把默认值切成 'iat'。
  provider: process.env.ASR_PROVIDER || 'iat',
  ws: process.env.ASR_WS || 'wss://tokens.xf-yun.com/omni/v1/realtime',
  key: process.env.ASR_KEY || 'ak-oycuisvzrCCoMEx1A7jhwqI7HI06Zy69',
  // 语音听写大模型 V2.0 的三件套（控制台-应用-语音听写大模型处获取）
  // 服务名「方言识别大模型」/ 语音听写大模型 V2.0，wss://iat.cn-huabei-1.xf-yun.com/v1
  iat: {
    appId: process.env.ASR_IAT_APPID || '1427c079',
    apiKey: process.env.ASR_IAT_APIKEY || '25bf05cb16220f807a7d3cd8e50c6a8e',
    apiSecret: process.env.ASR_IAT_APISECRET || 'YmE3NDljMGM3M2UzMzBlNTUzNjk1MjU4',
    // 应用级热词 ID（控制台「个性化热词」页的 res_id），带上才会启用热词
    resId: process.env.ASR_IAT_RESID || 'MTQyN2MwNzkyMjEyODM3NjkzMmlhdHNsbQ=='
  },
  model: 'spark-audio',
  sampleRate: 16000,
  channels: 1,
  bitDepth: 16,
  chunkBytes: 3200,          // 100ms @16k/16bit/单声道
  chunkIntervalMs: 100,      // 按实时速率喂，过快会丢帧
  timeoutMs: 30000,
  maxBytes: 32000 * 12,      // 最多 12 秒，防止超大请求
  instructions:
    // 关键：说话人是广东的老人，可能讲粤语、口音重、语速慢、会反复说。
    // 不要"保留方言用词"——那样会输出"唔係/啲/瞓"这类粤语字，老人和下游大模型都难读。
    // 改为要求直接给通顺普通话，听不清的字按最接近的日常说法补全。
    '你是语音转写助手。说话人可能是一位讲粤语、带广东口音、语速较慢的老人。' +
    '请把听到的内容转成通顺的普通话，用普通话常用词表达，不要输出粤语字词，也不要译成英文。' +
    '个别字听不清时按最接近的日常说法补全，不要臆造新内容。不要解释、不要总结、不要加多余的话，' +
    '只输出这一句转写好的普通话。'
};

module.exports = {
  PORT: PORT,
  DB_FILE: DB_FILE,
  DB: DB,
  SEED: seed,
  CHAT: CHAT,
  CHAT_ORDER: CHAT_ORDER,
  TTS: TTS,
  ASR: ASR
};
