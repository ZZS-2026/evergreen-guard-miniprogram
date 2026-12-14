var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: { list: [], trail: [] },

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
    var list = db.seniors.filter(function (s) { return acc.seniorIds.indexOf(s.id) >= 0; }).map(function (s) {
      return Object.assign({}, s);
    });
    var trail = (db.authTrail || []).slice().reverse();
    this.setData({ list: list, trail: trail });
  },

  toggleAuth: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    var session = app.getSession();
    var acc = store.curAccount(db, session.phone);
    var self = this;
    db.seniors.forEach(function (s) {
      if (s.id === id) {
        s.authorized = !s.authorized;
        db.authTrail.unshift({
          id: 'AU-' + Date.now(),
          time: store.nowStr(),
          actor: '家属 ' + acc.phone,
          target: s.name + ' ' + s.id,
          action: s.authorized ? '开启「允许社区接收风险工单」' : '关闭向社区授权'
        });
      }
    });
    store.saveDB(db);
    wx.showToast({ title: '授权状态已更新', icon: 'success' });
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });