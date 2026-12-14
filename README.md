# 常青·乐龄陪伴助手（微信小程序原生版）

由同名 H5 页面重写为微信小程序原生代码（WXML / WXSS / JS），数据存本地缓存 storage。

## 一、目录结构

```
evergreen-guard-miniprogram/
├── app.js                  # 全局逻辑：读取本地数据、登录态
├── app.json                # 页面路由、窗口配置与家属端底部 tabBar（首页/预警/我的）
├── app.wxss                # 全局主题色与通用样式
├── images/                 # 底部 tabBar 图标（选中橙 / 未选中灰）
├── project.config.json     # 工程配置（AppID 在里面修改）
├── sitemap.json
├── utils/
│   ├── seed.js             # 种子数据（与 H5 初始数据一致）
│   ├── store.js            # 数据读写、会话、查询辅助、费用/周报计算
│   ├── ai.config.js        # 在线模型配置：网关地址、密钥、模型名、ASR/TTS 路径
│   └── ai.js               # 统一 AI 服务层：聊天 LLM / 语音识别 ASR / 语音播报 TTS / 预警摘要
└── pages/
    ├── login/              # 登录页（家属 / 老人 / 社区三端切换）
    ├── register/           # 注册家属账号（绑定老人 + 设备编号 + 关系）
    ├── family/
    │   ├── home/           # 家属端 · 守护概览首页
    │   ├── alerts/         # 家属端 · 预警中心（筛选 + 详情）
    │   ├── me/             # 家属端 · 我的（绑定/授权/提醒/隐私入口）
    │   ├── reminder/       # 家属端 · 提醒与任务（新建/删除/改写老人版）
    │   ├── fraud/         # 家属端 · 反诈记录（三态处置）
    │   ├── week/           # 家属端 · AI 状态周报（本地汇总）
    │   ├── dispatch/      # 家属端 · 上门派单（预约/结账/历史记录）
    │   ├── dishistory/    # 家属端 · 派单历史记录
    │   ├── health/         # 家属端 · 健康监测（手环指标 + 心率曲线）
    │   ├── devices/       # 家属端 · 设备接入（雷达/摄像头/呼叫器）
    │   ├── science/       # 家属端 · 养老科普（本地规则问答）
    │   ├── bind/          # 家属端 · 绑定管理（多老人新增）
    │   ├── auth/          # 家属端 · 授权管理（开关留痕）
    │   ├── compliance/     # 家属端 · 合规检查（6 项自检）
    │   ├── ledger/        # 家属端 · 事件台账（十列审计表）
    │   ├── notify/         # 家属端 · 老人端提醒（语音/信息推送）
    │   ├── privacy/        # 家属端 · 隐私说明
    │   ├── help/          # 家属端 · 帮助与反馈（FAQ + 提交）
    │   └── ai-config/     # 家属端 · 在线模型网关配置（地址 / 密钥 / TTS）
    ├── senior/
    │   ├── home/           # 老人端 · 大字版首页
    │   ├── meds/           # 老人端 · 用药清单（大字展示）
    │   ├── guard/          # 老人端 · 安全守护（语音监测开关 + 联系人）
    │   ├── service/        # 老人端 · 上门服务（选类型/时间/跑腿备注）
    │   └── ai/             # 老人端 · AI 小助手（快捷问答 + 告知家人/记提醒）
    └── community/
        ├── board/          # 社区端 · 守护看板与工单处置
        ├── ledger/         # 社区端 · 社区台账（仅黄/红事件）
        └── service/       # 社区端 · 客服问答（本地 FAQ）
```

## 二、初始登录账号（与 H5 一致）

| 端 | 账号 | 密码 |
|---|---|---|
| 家属端 | 手机号 `138****6688` | `123456` |
| 老人端 | 免密一键进入 | — |
| 社区端 | 工号 `C-01`（另有 C-02 / C-03） | `123456` |

## 三、在微信开发者工具中打开

1. 打开微信开发者工具，选择「导入项目」。
2. 项目目录选择本文件夹 `evergreen-guard-miniprogram`。
3. AppID：填入你自己小程序的 AppID；本地演示也可使用测试号。
   - 若 `project.config.json` 里的 AppID 不是你本人的，真机预览 / 上传时会提示「登录用户不是该小程序的开发者」，在工具右上角「详情 → AppID」替换即可。

## 四、功能实现说明

- 三端登录与角色校验、退出登录、注册新家属账号。
- 家属端：首页概览、预警筛选与详情、提醒任务、反诈处置、AI 周报、上门派单与历史、手环健康监测、设备接入、养老科普问答、绑定管理、授权留痕、合规自检、事件台账、提醒方式设置、隐私说明、帮助反馈。
- 老人端：大字首页、用药清单、安全守护（语音监测开关 + 紧急联系人勾选）、上门服务下单、AI 小助手（快捷问答 + 告知家人 / 记提醒）。
- 社区端：工单看板与处置批注、社区台账（不含蓝色私人提示）、客服问答。

### 在线模型接入说明

小程序通过 `utils/ai.config.js` + `utils/ai.js` 统一对接在线模型，对齐 H5 的 `postAI / callAI / asrFromWav / summarizeAlert`。

**已接入的能力（覆盖家属端 / 老人端 / 社区端）**

| 能力 | 对应页面 | 在线接口 | 离线兜底 |
|---|---|---|---|
| 养老科普问答 | `family/science` | 智谱 GLM-4.7-Flash / 硅基流动 Qwen2.5-7B（免费，主备降级） | 本地关键词规则文案 |
| 老人 AI 小助手 | `senior/ai` | 聊天大模型；返回 `reply/level/emotion/auto`，回复再过方言纠错 | 本地规则 + 本地情绪分级 |
| 社区/家属客服 | `community/service` | 聊天大模型，带最近 4 轮上下文；医疗类问题固定回复 | 本地 FAQ 规则 |
| AI 周报点评 | `family/week` | 基于本地统计生成一段家属可读小结 | 本地分级与建议 |
| 提醒改写老人版 | `family/reminder` | 把提醒浓缩成老人一听就懂的短句（≤30 字） | 保留原文 |
| 预警摘要 | `senior/ai` 告知家人时 | 把老人方言长口语浓缩成一句家属看得懂的话（≤40 字） | 回退原话 |
| 语音识别 ASR | `senior/ai`、`community/service` | 星火 Spark-Audio-1.0 实时 WebSocket（`wss://tokens.xf-yun.com/omni/v1/realtime`）：分片上传音频 → commit → 收文本，结果再过模型方言纠错 | 提示没听清，可打字 |
| 语音播报 TTS | `senior/ai` 回复后 | 配置 `TTS_URL` 后把文本经 `text=` 查询参数上送，下载音频用 `InnerAudioContext` 播放 | 提示需在线环境，不伪造声音 |

**如何配置在线模型**

聊天大模型与语音识别的密钥由开发者在 `utils/ai.config.js` 内置默认值，终端用户无需填写；配置页仅用于调试或覆盖（本地缓存 `cg_key_zhipu` / `cg_key_silicon` / `cg_key_asr` / `cg_tts`，留空即回退默认）。

1. 聊天大模型（OpenAI 兼容，免费，主备降级）：
   - 主用智谱 GLM-4.7-Flash：`https://open.bigmodel.cn/api/paas/v4`，模型 `glm-4.7-flash`，鉴权 `Authorization: Bearer <API Key>`。
   - 备用硅基流动 Qwen2.5-7B：`https://api.siliconflow.cn/v1`，模型 `Qwen/Qwen2.5-7B-Instruct`，鉴权 `Authorization: Bearer <API Key>`。
   - 预设在 `utils/ai.config.js` 的 `CHAT_PLATFORMS`，降级顺序 `CHAT_ORDER`；某平台无 Key 时自动跳过，主用失败再试备用。
2. 语音识别 ASR：星火 Spark-Audio-1.0 实时 WebSocket，地址常量 `ASR_WS`，凭证 `cg_key_asr`（`ak-...`），与聊天密钥分开。
3. TTS 接口 `cg_tts`（可选）：返回音频文件的播报地址；不填则只展示文字。
4. 真机 / 预览前，到小程序后台「开发管理 → 开发设置 → 服务器域名」，把用到的域名加入：
   - `request 合法域名`：`open.bigmodel.cn`、`api.siliconflow.cn`
   - `wss 合法域名`：语音识别 `tokens.xf-yun.com`
   - `downloadFile 合法域名`（仅配置了 TTS 时需要）
5. 本地模拟器调试可在工具「详情 → 本地设置」勾选「不校验合法域名」（工程 `project.config.json` 已设 `urlCheck: false`）。

**已知限制（与 H5 的环境差异）**

- H5 播报用浏览器本机 `speechSynthesis`，没有云端合成端点；小程序无此 API，TTS 必须由后端返回音频文件，否则只保留调用位与文字提示。
- `RecorderManager` 以 16kHz / 16bit / 单声道 PCM 帧录制（`onFrameRecorded` 累积裸 PCM，不带 WAV 头），匹配 Spark-Audio-1.0 的 `raw` 输入要求；识别结果会再经模型做一次方言纠错。
- 密钥目前写在小程序包内，仅适合竞赛演示；正式上线应改为云函数 / 自有后端中转，Key 不放客户端。
- 免费模型在高峰期可能返回限流（429 / 访问量过大），此时问答自动回退本地规则兜底，不会白屏或报错；稍后重试即可。
- 派单费用、周报分级、提醒/服药/饮食统计均在本地按 H5 相同规则计算。

## 五、本地验证状态

- 所有 JS（34 个）/ JSON（32 个）已通过语法检查；29 个页面四件套齐全，路由与文件一一对应。
- 工程已通过 CLI 在开发者工具中加载编译（`√ open`），未报代码错误。
- 在线模型接口在未配置网关地址 / 密钥时自动走本地兜底，页面不报错；真机联通需按上一节配置域名与密钥。
- 真机预览 / 上传需有效登录态 + 本人 AppID，尚未在真机验证。
