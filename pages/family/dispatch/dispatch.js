var app = getApp();
var store = require('../../../utils/store.js');

var DUR_OPTIONS = ['1 小时', '2 小时', '3 小时', '半天'];

function todayPlus(offset) {
  var d = new Date(Date.now() + offset * 86400000);
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

Page({
  data: {
    s: null,
    types: store.DIS_TYPES,
    type: store.DIS_TYPES[0].k,
    date: todayPlus(1),
    time: '09:00',
    durOptions: DUR_OPTIONS,
    dur: DUR_OPTIONS[0],
    note: '',
    waitPay: []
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
    var s = store.curSenior(db, session);
    if (!s) { this.setData({ s: null }); return; }
    var all = store.disOf(db, s.id).map(function (x) {
      return Object.assign({}, x, {
        feeText: store.disYuan(store.disFeeOf(x)),
        paid: store.disPaid(x),
        seniorName: store.seniorName(db, x.seniorId)
      });
    });
    var active = all.filter(function (x) { return x.status !== '已完成' && x.status !== '已取消'; });
    var waitPay = active.filter(function (x) { return !x.paid; });
    this.setData({ s: s, waitPay: waitPay });
  },

  pickType: function (e) { this.setData({ type: e.currentTarget.dataset.type }); },
  onDate: function (e) { this.setData({ date: e.detail.value }); },
  onTime: function (e) { this.setData({ time: e.detail.value }); },
  onDur: function (e) { this.setData({ dur: DUR_OPTIONS[e.detail.value] }); },
  onNote: function (e) { this.setData({ note: e.detail.value }); },

  submit: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.curSenior(db, session);
    if (!s) return;
    if (!this.data.date || !this.data.time) {
      wx.showToast({ title: '请选择日期和时间', icon: 'none' });
      return;
    }
    var fee = store.disFee(this.data.type, this.data.dur);
    db.dispatches.unshift({
      id: 'SV-' + Date.now(),
      seniorId: s.id,
      type: this.data.type,
      date: this.data.date,
      time: this.data.time,
      dur: this.data.dur,
      note: this.data.note,
      status: '待家属确认',
      worker: '',
      source: 'family',
      payStatus: '待结账',
      fee: fee,
      createdAt: store.nowStr()
    });
    store.saveDB(db);
    wx.showToast({ title: '已提交派单，待结账', icon: 'success' });
    this.setData({ note: '' });
    this.buildData();
  },

  pay: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.dispatches.forEach(function (x) {
      if (x.id === id) {
        x.payStatus = '已结账';
        x.status = '待接单';
        x.paidAt = store.nowStr();
      }
    });
    store.saveDB(db);
    wx.showToast({ title: '已结账，等待派单员接单', icon: 'success' });
    this.buildData();
  },

  goHistory: function () {
    wx.navigateTo({ url: '/pages/family/dishistory/dishistory' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });