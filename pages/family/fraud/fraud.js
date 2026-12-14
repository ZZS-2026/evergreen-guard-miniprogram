var app = getApp();
var store = require('../../../utils/store.js');

var LEVEL = {
  red: { label: '红色预警', cls: 'red' },
  yellow: { label: '黄色预警', cls: 'yellow' },
  blue: { label: '蓝色提示', cls: 'blue' }
};

var ACTIONS = ['已电话核实', '已提醒老人', '已上门'];

Page({
  data: { s: null, list: [], actions: ACTIONS },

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
    var list = store.fraudsOf(db, s.id).map(function (f) {
      var lv = LEVEL[f.level] || LEVEL.yellow;
      return Object.assign({}, f, { lvLabel: lv.label, lvCls: lv.cls });
    });
    this.setData({ s: s, list: list });
  },

  setAction: function (e) {
    var id = e.currentTarget.dataset.id;
    var kind = e.currentTarget.dataset.kind;
    var db = app.getDB();
    db.frauds.forEach(function (f) { if (f.id === id) f.status = kind; });
    store.saveDB(db);
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });