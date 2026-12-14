var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: { s: null, active: [], hist: [] },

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
    var all = store.disOf(db, s.id).map(function (x) {
      return Object.assign({}, x, {
        feeText: store.disYuan(store.disFeeOf(x)),
        paid: store.disPaid(x),
        seniorName: store.seniorName(db, x.seniorId)
      });
    });
    var active = all.filter(function (x) { return x.status !== '已完成' && x.status !== '已取消'; }).reverse();
    var hist = all.filter(function (x) { return x.status === '已完成' || x.status === '已取消'; }).reverse();
    this.setData({ s: s, active: active, hist: hist });
  },

  pay: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.dispatches.forEach(function (x) {
      if (x.id === id) { x.payStatus = '已结账'; x.status = '待接单'; x.paidAt = store.nowStr(); }
    });
    store.saveDB(db);
    wx.showToast({ title: '已结账', icon: 'success' });
    this.buildData();
  },

  cancel: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.dispatches.forEach(function (x) { if (x.id === id) x.status = '已取消'; });
    store.saveDB(db);
    this.buildData();
  },

  done: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.dispatches.forEach(function (x) { if (x.id === id) x.status = '已完成'; });
    store.saveDB(db);
    wx.showToast({ title: '已确认完成', icon: 'success' });
    this.buildData();
  },

  urgent: function () {
    wx.showToast({ title: '已催单，派单员将尽快联系', icon: 'none' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });