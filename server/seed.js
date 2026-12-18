// ============================================================
// 后端种子数据：首次启动写入 data/db.json（与前端 seed 保持一致）。
// 自包含在 server 目录内，部署时不依赖前端 utils/。
// ============================================================
function getSeed() {
  return {
    accounts: [
      {
        phone: '138****6688',
        password: '123456',
        familyName: '王女士',
        relation: '主家属',
        seniorIds: ['E-0001', 'E-0002']
      }
    ],
    seniors: [
      {
        id: 'E-0001',
        name: '张阿姨',
        device: 'MOCK-A01',
        address: '常青里 3 栋 2 单元 501',
        community: 'C-01',
        wake: '已起床',
        authorized: true,
        seq: 1
      },
      {
        id: 'E-0002',
        name: '李叔叔',
        device: 'MOCK-A02',
        address: '常青里 5 栋 1 单元 302',
        community: 'C-01',
        wake: '未起床',
        authorized: true,
        seq: 2
      }
    ],
    alerts: [
      {
        id: 'EV-20261207-01',
        time: '2026-12-07 08:42',
        source: '守护音箱',
        level: 'red',
        seniorId: 'E-0001',
        type: '语音识别',
        summary: '连续两次呼叫未应答，疑似跌倒风险',
        action: '立即电话核实并联系家属',
        status: '待处理',
        handler: '—',
        createdAt: '2026-12-07 08:42:16',
        notes: []
      },
      {
        id: 'EV-20261207-02',
        time: '2026-12-07 09:15',
        source: '手环监测',
        level: 'yellow',
        seniorId: 'E-0001',
        type: '活动监测',
        summary: '晨起超时未起床 42 分钟',
        action: '电话提醒并确认起床状态',
        status: '跟进中',
        handler: '社区专员 C-01',
        createdAt: '2026-12-07 09:15:03',
        notes: [
          { time: '2026-12-07 09:22', author: '社区专员 C-01', text: '已电话联系，老人表示正在起床' }
        ]
      },
      {
        id: 'EV-20261206-03',
        time: '2026-12-06 23:40',
        source: '守护音箱',
        level: 'blue',
        seniorId: 'E-0001',
        type: '语音识别',
        summary: '夜间独语反复提及汇款',
        action: '家属留意沟通，蓝色私人提示不流转社区',
        status: '待处理',
        handler: '—',
        createdAt: '2026-12-06 23:40:51',
        notes: []
      },
      {
        id: 'EV-20261205-04',
        time: '2026-12-05 15:20',
        source: '智能话机',
        level: 'yellow',
        seniorId: 'E-0001',
        type: '语音识别',
        summary: '疑似保健品推销电话，涉及转账话术',
        action: '电话核实并提醒老人勿转账',
        status: '已闭合',
        handler: '家属 138****6688',
        createdAt: '2026-12-05 15:20:09',
        notes: []
      },
      {
        id: 'EV-20261206-05',
        time: '2026-12-06 07:55',
        source: '门磁传感器',
        level: 'yellow',
        seniorId: 'E-0002',
        type: '活动监测',
        summary: '上午未检测到房门开启',
        action: '电话确认是否居家',
        status: '待处理',
        handler: '—',
        createdAt: '2026-12-06 07:55:00',
        notes: []
      }
    ],
    settings: { seniorNotify: 'message' },
    guard: {},
    meds: [
      { id: 'MD-01', seniorId: 'E-0001', at: '08:00', time: '早上 08:00', name: '苯磺酸氨氯地平片', dose: '每次 1 片', when: '早饭后吃', use: '降血压' },
      { id: 'MD-02', seniorId: 'E-0001', at: '12:30', time: '中午 12:30', name: '盐酸二甲双胍缓释片', dose: '每次 1 片', when: '随午饭吃', use: '降血糖' },
      { id: 'MD-03', seniorId: 'E-0001', at: '20:00', time: '晚上 20:00', name: '阿托伐他汀钙片', dose: '每次 1 片', when: '晚饭后睡前吃', use: '调血脂' },
      { id: 'MD-04', seniorId: 'E-0001', at: '08:00', time: '早上 08:00', name: '碳酸钙 D3 片', dose: '每次 1 片', when: '早饭时一起吃', use: '补钙' },
      { id: 'MD-05', seniorId: 'E-0002', at: '08:00', time: '早上 08:00', name: '奥美沙坦酯片', dose: '每次 1 片', when: '早饭后吃', use: '降血压' }
    ],
    reminders: [
      { id: 'RM-01', seniorId: 'E-0001', time: '每天 08:00', content: '服用降压药，服药后按【吃了】确认', status: '待确认' },
      { id: 'RM-02', seniorId: 'E-0001', time: '每天 09:30', content: '晨间散步 20 分钟，注意保暖', status: '待确认' }
    ],
    diets: [
      {
        id: 'DT-01',
        seniorId: 'E-0001',
        meal: '早餐',
        food: '小米粥、水煮蛋、青菜',
        medicine: '已按时服药',
        appetite: '良好',
        source: '老人语音自述',
        time: '2026-12-07 08:10'
      },
      {
        id: 'DT-02',
        seniorId: 'E-0001',
        meal: '午餐',
        food: '杂粮饭、清蒸鱼、菠菜',
        medicine: '尚未服药',
        appetite: '一般',
        source: '家属手动补录',
        time: '2026-12-07 12:30'
      },
      {
        id: 'DT-03',
        seniorId: 'E-0001',
        meal: '晚餐',
        food: '—',
        medicine: '—',
        appetite: '—',
        source: '尚未录入',
        time: '2026-12-07 18:00'
      }
    ],
    frauds: [
      {
        id: 'FR-01',
        seniorId: 'E-0001',
        time: '2026-12-05 15:20',
        level: 'yellow',
        title: '疑似保健品推销电话',
        detail: '来电自称社区义诊，反复推销保健品并要求转账',
        status: '已提醒老人',
        channel: '智能话机'
      },
      {
        id: 'FR-02',
        seniorId: 'E-0001',
        time: '2026-12-03 10:05',
        level: 'red',
        title: '冒充亲属索要转账',
        detail: '来电自称外甥，称急需 2 万元周转，要求当日汇款',
        status: '已电话核实',
        channel: '智能话机'
      }
    ],
    dispatches: [
      {
        id: 'SV-20261210-02',
        seniorId: 'E-0001',
        type: '上门陪诊',
        date: '2026-12-12',
        time: '08:30',
        dur: '2 小时',
        note: '周五市一院心内科复诊，需要轮椅',
        status: '已接单',
        worker: '周师傅',
        source: 'family',
        payStatus: '已结账',
        fee: 89,
        createdAt: '2026-12-10 16:20'
      },
      {
        id: 'SV-20261209-01',
        seniorId: 'E-0001',
        type: '上门做饭',
        date: '2026-12-10',
        time: '11:00',
        dur: '1 小时',
        note: '午饭两菜一汤，少油少盐',
        status: '已完成',
        worker: '李阿姨',
        source: 'family',
        payStatus: '已结账',
        fee: 98,
        createdAt: '2026-12-09 09:05'
      },
      {
        id: 'SV-20261211-03',
        seniorId: 'E-0002',
        type: '家政保洁',
        date: '2026-12-13',
        time: '14:00',
        dur: '3 小时',
        note: '厨房与卫生间重点清理',
        status: '待接单',
        worker: '',
        source: 'family',
        payStatus: '已结账',
        fee: 135,
        createdAt: '2026-12-11 08:40'
      },
      {
        id: 'SV-20261211-04',
        seniorId: 'E-0001',
        type: '上门陪诊',
        date: '2026-12-13',
        time: '09:00',
        dur: '2 小时',
        note: '去医院拿药，需要有人陪',
        status: '待家属确认',
        worker: '',
        source: 'senior',
        payStatus: '待结账',
        fee: 89,
        createdAt: '2026-12-11 15:10'
      }
    ],
    authTrail: [
      {
        id: 'AU-01',
        time: '2026-12-05 10:12',
        actor: '家属 138****6688',
        target: '张阿姨 E-0001',
        action: '开启「允许社区接收风险工单」'
      },
      {
        id: 'AU-02',
        time: '2026-12-02 16:40',
        actor: '家属 138****6688',
        target: '李叔叔 E-0002',
        action: '开启「允许社区接收风险工单」'
      }
    ]
  };
}

// 社区端专员账号（与前端 STAFF 一致）
var STAFF = [
  { code: 'C-01', name: '社区专员 王芳', pwd: '123456' },
  { code: 'C-02', name: '社区专员 李强', pwd: '123456' },
  { code: 'C-03', name: '网格员 赵敏', pwd: '123456' }
];

module.exports = { getSeed: getSeed, STAFF: STAFF };
