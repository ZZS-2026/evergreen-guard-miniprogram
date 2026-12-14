var app = getApp();
var store = require('../../../utils/store.js');

var FAQS = [
  ['怎么绑定第二位老人？', '进入「我的」→ 绑定老人 → 新增绑定，填称呼与设备编号；绑定后可在首页切换当前关注的老人。'],
  ['多久能收到预警？', '事件产生后立即推送到家属端；红色预警同时通知社区，蓝色提示只有家属可见。'],
  ['蓝色、黄色、红色分别代表什么？', '蓝色为日常提示，黄色需要关注，红色需要立即处理并会同步社区专员。'],
  ['设备显示离线怎么办？', '先到「我的 → 绑定设备」查看在线状态；确认离线后按接入方式重新上电，仍未恢复可发起上门派单。'],
  ['换手机后数据还在吗？', '数据保存在本机，换设备需重新登录并绑定；建议不要清理小程序数据。'],
  ['AI 小助手的麦克风和语音风险监测是同一个吗？', '不是。AI 小助手的麦克风只在按住说话时用一次，把话转成文字后就不再收音；语音风险监测是长期识别风险，只能在「安全守护」里由老人本人开启。两者互不影响。'],
  ['语音监测是默认开着的吗？', '不是。默认关闭，只有老人本人在「安全守护」里读完告知并勾选同意后才能打开；家属端只显示开关状态，没有开关，无法替老人打开或关闭。'],
  ['用药清单能自己改吗？', '不能改。清单由家属按医嘱录入与核对，老人端只做大字展示，不给剂量调整或用药建议；药名、用量有变化时在家属端更新后老人端同步显示。'],
  ['老人自己叫了上门服务，钱怎么付？', '老人端只能选服务和时间，提交后单子直接进家属端「上门派单」，由家属核对金额并结账；结账后才转社区派单员接单，老人端没有任何收款或支付入口。'],
  ['从哪里联系客服？', '在社区端可通过客服气泡直接提问，工作时间内 24 小时内回复。']
];

Page({
  data: { faqs: FAQS.map(function (r) { return { q: r[0], a: r[1] }; }), fbText: '', mine: 0 },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'family') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.buildData();
  },

  buildData: function () {
    var db = app.getDB();
    var session = app.getSession();
    var mine = (db.feedbacks || []).filter(function (f) { return f.account === session.phone; }).length;
    this.setData({ mine: mine });
  },

  onInput: function (e) { this.setData({ fbText: e.detail.value }); },

  submit: function () {
    var db = app.getDB();
    var session = app.getSession();
    var text = String(this.data.fbText || '').trim();
    if (!text) { wx.showToast({ title: '先写一句反馈', icon: 'none' }); return; }
    db.feedbacks.push({ account: session.phone, text: text, time: store.nowStr() });
    store.saveDB(db);
    wx.showToast({ title: '反馈已提交', icon: 'success' });
    this.setData({ fbText: '' });
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });