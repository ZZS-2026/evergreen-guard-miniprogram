var app = getApp();
var store = require('../../../utils/store.js');

var LEVEL = {
  red: { label: '红色预警', cls: 'red' },
  yellow: { label: '黄色预警', cls: 'yellow' },
  blue: { label: '蓝色提示', cls: 'blue' }
};

var ST_CLS = {
  '待处理': 'st-red',
  '跟进中': 'st-blue',
  '已闭合': 'st-green'
};

Page({
  data: { rows: [], trail: [] },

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
    var rows = s ? store.alertsOf(db, s.id).map(function (a) {
      var lv = LEVEL[a.level] || LEVEL.yellow;
      return Object.assign({}, a, {
        lvLabel: lv.label, lvCls: lv.cls,
        seniorName: store.seniorName(db, a.seniorId),
        stCls: ST_CLS[a.status] || 'st-gray'
      });
    }) : [];
    var trail = (db.authTrail || []).slice().reverse();
    this.setData({ rows: rows, trail: trail });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });