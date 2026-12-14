var app = getApp();
var store = require('../../../utils/store.js');

function statusText(x) {
  if (x.status === '待家属确认') return '等家里人结账';
  if (x.status === '待接单') return '已结账 · 等接单';
  if (x.status === '已接单' || x.status === '服务中') return x.status;
  if (x.status === '已完成') return '已完成';
  return x.status;
}

Page({
  data: { s: null, active: [], hist: [] },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'senior') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.buildData();
  },

  buildData: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    if (!s) { this.setData({ s: null, active: [], hist: [] }); return; }
    var all = store.disOf(db, s.id).map(function (x) {
      return Object.assign({}, x, {
        feeText: store.disYuan(store.disFeeOf(x)),
        paid: store.disPaid(x),
        st: statusText(x)
      });
    });
    var active = all.filter(function (x) { return x.status !== '已完成' && x.status !== '已取消'; }).reverse();
    var hist = all.filter(function (x) { return x.status === '已完成' || x.status === '已取消'; }).reverse();
    this.setData({ s: s, active: active, hist: hist });
  }
});
