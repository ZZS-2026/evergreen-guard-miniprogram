var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: {
    acc: null,
    seniorCount: 0,
    devCount: 0,
    authOn: 0,
    anyAuth: false,
    mode: 'message'
  },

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
    var acc = store.curAccount(db, session.phone);
    if (!acc) { this.setData({ acc: null }); return; }
    var seniors = db.seniors.filter(function (s) { return acc.seniorIds.indexOf(s.id) >= 0; });
    var s = seniors[0] || null;
    var devCount = s ? store.devicesOf(db, s.id).length + db.wearables.filter(function (w) { return w.seniorId === s.id; }).length : 0;
    var authOn = seniors.filter(function (x) { return x.authorized; }).length;
    this.setData({
      acc: acc,
      seniorCount: seniors.length,
      devCount: devCount,
      authOn: authOn,
      anyAuth: authOn > 0,
      mode: store.notifyMode(db)
    });
  },

  go: function (e) {
    var url = e.currentTarget.dataset.url;
    if (url) wx.navigateTo({ url: url });
  },

  edit: function () {
    wx.showToast({ title: '编辑资料入口（示例）', icon: 'none' });
  },

  logout: function () {
    store.clearSession();
    wx.redirectTo({ url: '/pages/login/login' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });