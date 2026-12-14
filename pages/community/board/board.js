var app = getApp();
var store = require('../../../utils/store.js');

var LEVEL = {
  red: { label: '红色预警', cls: 'red' },
  yellow: { label: '黄色预警', cls: 'yellow' },
  blue: { label: '蓝色提示', cls: 'blue' }
};

Page({
  data: {
    staffName: '',
    code: '',
    pending: 0,
    prog: 0,
    closed: 0,
    rows: [],
    expandedId: ''
  },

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
    var session = app.getSession();
    var rows = store.communityAlerts(db);

    var pending = rows.filter(function (a) { return a.status === '待处理'; }).length;
    var prog = rows.filter(function (a) { return a.status === '跟进中'; }).length;
    var closed = rows.filter(function (a) { return store.isClosed(a); }).length;

    var rowsView = rows.map(function (a) {
      var lv = LEVEL[a.level] || LEVEL.yellow;
      return Object.assign({}, a, {
        lvLabel: lv.label,
        lvCls: lv.cls,
        seniorName: store.seniorName(db, a.seniorId),
        notes: a.notes || []
      });
    });

    this.setData({
      staffName: session.staffName || '',
      code: session.code || '',
      pending: pending,
      prog: prog,
      closed: closed,
      rows: rowsView,
      expandedId: ''
    });
  },

  toggleOrder: function (e) {
    var id = e.currentTarget.dataset.id;
    this.setData({ expandedId: this.data.expandedId === id ? '' : id });
  },

  callTarget: function () {
    wx.showToast({ title: '仅记录沟通动作，不拨出电话', icon: 'none' });
  },

  saveNote: function () {
    wx.showToast({ title: '批注保存待接入', icon: 'none' });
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
