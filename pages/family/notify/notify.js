var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: { s: null, mode: 'message', voiceOn: false },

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
    var s = store.curSenior(db, session);
    if (!s) { this.setData({ s: null }); return; }
    var g = store.guardOf(db, s.id);
    this.setData({ s: s, mode: store.notifyMode(db), voiceOn: g.voiceOn === true });
  },

  setMode: function (e) {
    var db = app.getDB();
    store.setNotifyMode(db, e.currentTarget.dataset.mode);
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });