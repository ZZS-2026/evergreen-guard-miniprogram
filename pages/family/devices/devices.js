var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: { s: null, devices: [] },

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
    var types = store.DEVICE_TYPES;
    var devices = store.devicesOf(db, s.id).map(function (d) {
      var t = types[d.type] || types.radar;
      return Object.assign({}, d, { desc: t.desc });
    });
    this.setData({ s: s, devices: devices });
  },

  report: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.devices.forEach(function (d) {
      if (d.id === id) { d.lastReport = store.nowStr(); d.lastText = '设备在线，未上报异常'; }
    });
    store.saveDB(db);
    wx.showToast({ title: '已同步设备状态', icon: 'success' });
    this.buildData();
  },

  toggleOnline: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.devices.forEach(function (d) {
      if (d.id === id) d.online = !d.online;
    });
    store.saveDB(db);
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });