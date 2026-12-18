var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

// 老人端「我的提醒」：把首页那张提醒卡点开后看的完整列表。
// 大字、能听、能点「我做到了」，不用老人自己找地方。
Page({
  data: {
    s: null,
    list: [],
    done: []
  },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'senior') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.buildData();
  },

  onHide: function () { ai.stopSpeak(); },
  onUnload: function () { ai.stopSpeak(); },

  buildData: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    if (!s) { this.setData({ s: null, list: [], done: [] }); return; }

    var all = store.remindersOf(db, s.id);
    var list = all.filter(function (x) { return x.status !== '已完成'; });
    var done = all.filter(function (x) { return x.status === '已完成'; }).reverse();

    this.setData({ s: s, list: list, done: done });
  },

  // 听一遍：把这条提醒念给老人听
  speak: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    var it = this.data.list[i];
    if (!it) return;
    ai.speakText(it.content).catch(function () {
      wx.showToast({ title: '语音播报需在联网时使用', icon: 'none' });
    });
  },

  // 我做到了：标记这条提醒已完成
  finish: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    var it = this.data.list[i];
    if (!it) return;
    var db = app.getDB();
    db.reminders.forEach(function (x) { if (x.id === it.id) x.status = '已完成'; });
    store.saveDB(db);
    wx.showToast({ title: '记下了，真棒', icon: 'success' });
    this.buildData();
  }
});
