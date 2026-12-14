var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: { s: null, list: [] },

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
    var list = store.medsOf(db, s.id).slice().sort(function (a, b) {
      return String(a.at || '').localeCompare(String(b.at || ''));
    });
    this.setData({ s: s, list: list });
  },

  back: function () { wx.navigateBack({ delta: 1 }); }
});
