var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

function pad(n) { return n < 10 ? '0' + n : '' + n; }
function today() {
  var d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

Page({
  data: {
    s: null,
    first: null,
    remindCount: 0,
    notifyMode: 'message',
    guardOn: false,
    today: ''
  },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'senior') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.buildData();
  },

  buildData: function () {
    var db = app.getDB();
    var session = app.getSession();
    var target = store.seniorSelf(db, session);
    if (!target) {
      this.setData({ s: null });
      return;
    }

    var rems = store.remindersOf(db, target.id).filter(function (r) { return r.status !== '已完成'; });
    var first = rems[0] || null;
    var notifyMode = db.settings && db.settings.seniorNotify === 'voice' ? 'voice' : 'message';
    var g = store.guardOf(db, target.id);
    var guardOn = !!(g && g.voiceOn);

    this.setData({
      s: target,
      first: first,
      remindCount: rems.length,
      notifyMode: notifyMode,
      guardOn: guardOn,
      today: today()
    });
  },

  goNav: function (e) {
    var view = e.currentTarget.dataset.view || '';
    var routeMap = {
      s_guard: '/pages/senior/guard/guard',
      s_meds: '/pages/senior/meds/meds',
      s_service: '/pages/senior/service/service',
      ai_companion: '/pages/senior/ai/ai'
    };
    var url = routeMap[view];
    if (url) wx.navigateTo({ url: url });
  },

  goPlaceholder: function (e) {
    this.goNav(e);
  },

  // 点提醒卡：进「我的提醒」看今天全部提醒（大字 + 能听 + 能标记完成）
  openRemind: function () {
    wx.navigateTo({ url: '/pages/senior/remind/remind' });
  },

  replay: function () {
    var text = '';
    if (this.data.first && this.data.first.content) text = this.data.first.content;
    else if (this.data.s) text = '您好，' + this.data.s.name + '，今天也要平安顺心。';
    if (!text) return;
    ai.speakText(text).catch(function () {
      wx.showToast({ title: '语音播报需在在线环境使用', icon: 'none' });
    });
  }
});
