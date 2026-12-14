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
  data: { rows: [] },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'community') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.buildData();
  },

  buildData: function () {
    var db = app.getDB();
    var rows = store.communityAlerts(db).map(function (a) {
      var lv = LEVEL[a.level] || LEVEL.yellow;
      return Object.assign({}, a, {
        lvLabel: lv.label, lvCls: lv.cls,
        seniorName: store.seniorName(db, a.seniorId),
        stCls: ST_CLS[a.status] || 'st-gray'
      });
    });
    this.setData({ rows: rows });
  },

  goBoard: function () {
    wx.redirectTo({ url: '/pages/community/board/board' });
  },

  goLedger: function () {
    wx.redirectTo({ url: '/pages/community/ledger/ledger' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }
});
