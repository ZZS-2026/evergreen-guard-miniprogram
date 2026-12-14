var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: { s: null, on: false, fams: [], alerts: [] },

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
    var s = store.seniorSelf(db, session);
    if (!s) { this.setData({ s: null }); return; }
    var g = store.guardOf(db, s.id);
    var fams = store.guardFamsOf(db, s.id).map(function (a) {
      return Object.assign({}, a, { picked: g.receivers.indexOf(a.phone) >= 0 });
    });
    var alerts = store.alertsOf(db, s.id).map(function (a) {
      var cls = a.level === 'red' ? 'pill-red' : a.level === 'yellow' ? 'pill-amber' : 'pill-blue';
      var label = a.level === 'red' ? '红色警报' : a.level === 'yellow' ? '需要关注' : '日常提示';
      return Object.assign({}, a, { cls: cls, label: label });
    });
    this.setData({ s: s, on: g.voiceOn === true, agreedAt: g.agreedAt || '', fams: fams, alerts: alerts });
  },

  toggle: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    var g = store.guardOf(db, s.id);
    g.voiceOn = !g.voiceOn;
    g.agreedAt = g.voiceOn ? store.nowStr() : '';
    store.saveDB(db);
    this.buildData();
  },

  toggleRecv: function (e) {
    var phone = e.currentTarget.dataset.phone;
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    var g = store.guardOf(db, s.id);
    var idx = g.receivers.indexOf(phone);
    if (idx >= 0) g.receivers.splice(idx, 1); else g.receivers.push(phone);
    store.saveDB(db);
    this.buildData();
  }
});
