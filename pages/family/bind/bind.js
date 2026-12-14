var app = getApp();
var store = require('../../../utils/store.js');

var RELS = ['主家属', '协同家属', '只读家属'];

Page({
  data: {
    list: [],
    rels: RELS,
    rel: RELS[0],
    fName: '',
    fDevice: ''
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
    var list = db.seniors.filter(function (s) { return acc.seniorIds.indexOf(s.id) >= 0; }).map(function (s) {
      return Object.assign({}, s);
    });
    this.setData({ list: list });
  },

  onName: function (e) { this.setData({ fName: e.detail.value }); },
  onDevice: function (e) { this.setData({ fDevice: e.detail.value }); },
  onRel: function (e) { this.setData({ rel: RELS[e.detail.value] }); },

  addBinding: function () {
    var db = app.getDB();
    var session = app.getSession();
    var acc = store.curAccount(db, session.phone);
    var name = String(this.data.fName || '').trim();
    var device = String(this.data.fDevice || '').trim();
    if (!name || !device) { wx.showToast({ title: '请填写称呼和设备编号', icon: 'none' }); return; }

    var seq = db.seniors.length + 1;
    var id = 'E-' + String(seq).padStart(4, '0');
    db.seniors.push({
      id: id, name: name, device: device,
      address: '常青里 ' + seq + ' 栋', community: 'C-01',
      wake: '已起床', authorized: true, seq: seq
    });
    acc.seniorIds.push(id);
    store.saveDB(db);
    wx.showToast({ title: '已新增绑定', icon: 'success' });
    this.setData({ fName: '', fDevice: '', rel: RELS[0] });
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });