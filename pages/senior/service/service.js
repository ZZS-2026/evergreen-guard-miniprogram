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
    types: store.DIS_TYPES,
    type: store.DIS_TYPES[0].k,
    date: todayPlus(1),
    time: '09:00',
    durOptions: DUR_OPTIONS,
    dur: DUR_OPTIONS[0],
    note: ''
  },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'senior') {
      wx.redirectTo({ url: '/pages/login/login' });
    }
  },

  pickType: function (e) { this.setData({ type: e.currentTarget.dataset.type }); },
  onDate: function (e) { this.setData({ date: e.detail.value }); },
  onTime: function (e) { this.setData({ time: e.detail.value }); },
  onDur: function (e) { this.setData({ dur: DUR_OPTIONS[e.detail.value] }); },
  onNote: function (e) { this.setData({ note: e.detail.value }); },

  submit: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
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
      source: 'senior',
      payStatus: '待结账',
      fee: fee,
      createdAt: store.nowStr()
    });
    store.saveDB(db);
    wx.showToast({ title: '已经叫好了，等家人结账', icon: 'success' });
    this.setData({ note: '' });
  },

  goHistory: function () {
    wx.navigateTo({ url: '/pages/senior/history/history' });
  }
});
