var app = getApp();
var store = require('../../../utils/store.js');

Page({
  data: {
    s: null,
    w: null,
    vs: [],
    maxHr: 110,
    hrBad: false,
    spo2Bad: false,
    bad: [],
    hrRange: '',
    hrLast: 0,
    hrRest: 0,
    xLabels: []
  },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'family') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.buildData();
  },

  // 页面首次渲染完成后兜底再画一次，避免画布尺寸未就绪导致空白/窜位
  onReady: function () {
    if (this.data.vs && this.data.vs.length) this.drawChart(this.data.vs);
  },

  buildData: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.curSenior(db, session);
    if (!s) { this.setData({ s: null }); return; }
    var w = store.wearableOf(db, s.id);
    if (!w) { this.setData({ s: s, w: null }); return; }
    var vs = store.vitalsOf(db, s.id).map(function (v) {
      return Object.assign({}, v, { h: Math.max(18, Math.round((v.hr / 120) * 100)) });
    });
    var bad = store.alertsOf(db, s.id).filter(function (a) { return a.type === '健康异常'; }).slice(0, 4);
    var hrBad = w.hr >= 100 || w.hr <= 55;
    var spo2Bad = w.spo2 < 94;

    var hrs = vs.map(function (v) { return v.hr; });
    var hLo = hrs.length ? Math.min.apply(null, hrs) : 0;
    var hHi = hrs.length ? Math.max.apply(null, hrs) : 0;
    var lastH = hrs.length ? hrs[hrs.length - 1] : 0;
    var night = vs.filter(function (v) {
      var h = parseInt(v.time.slice(-5, -3), 10);
      return h < 6 || h >= 22;
    });
    var restArr = night.length ? night : vs.slice(0, Math.max(1, Math.floor(vs.length * 0.25)));
    var sum = 0;
    restArr.forEach(function (v) { sum += v.hr; });
    var rest = restArr.length ? Math.round(sum / restArr.length) : 0;
    var xLabels = [0, Math.floor(vs.length / 3), Math.floor(2 * vs.length / 3), vs.length - 1]
      .filter(function (k) { return k >= 0 && k < vs.length; })
      .map(function (k) { return vs[k].time.slice(-5); });

    this.setData({
      s: s, w: w, vs: vs, bad: bad,
      hrBad: hrBad, spo2Bad: spo2Bad,
      hrRange: hLo + '-' + hHi,
      hrLast: lastH,
      hrRest: rest,
      xLabels: xLabels
    });
    // 等布局完成后再查询画布尺寸，避免首次 setData 后节点尺寸未布局好导致画布错位
    var self = this;
    wx.nextTick(function () { self.drawChart(vs); });
  },

  drawChart: function (vs) {
    if (!vs || !vs.length) return;
    var sys = wx.getSystemInfoSync();
    var ratio = sys.windowWidth / 750; // rpx → px
    var n = vs.length;

    // 画布 CSS 尺寸（rpx 换算 px）：高 296rpx；宽扣除页面/卡片左右内边距与右侧纵轴 60rpx
    var H = 296 * ratio;
    var W = (750 - 24 * 2 - 24 * 2 - 60) * ratio;

    // 旧版 canvas 接口：不依赖节点尺寸查询，画布随 CSS 盒定位，老基础库更稳
    var ctx = wx.createCanvasContext('hrChart', this);

    var lo = 35, hi = 160;
    var padX = 8 * ratio, padTop = 10 * ratio, padBottom = 12 * ratio;
    var innerW = W - padX * 2;
    var innerH = H - padTop - padBottom;
    var xs = function (i) { return n <= 1 ? padX + innerW / 2 : padX + innerW * i / (n - 1); };
    var ys = function (hr) {
      var r = (hr - lo) / (hi - lo);
      if (r < 0) r = 0;
      if (r > 1) r = 1;
      return padTop + (1 - r) * innerH;
    };

    // 横向网格线
    ctx.strokeStyle = '#eef2f8';
    ctx.lineWidth = 1;
    [40, 80, 120, 160].forEach(function (g) {
      ctx.beginPath();
      ctx.moveTo(padX, ys(g));
      ctx.lineTo(W - padX, ys(g));
      ctx.stroke();
    });

    // 面积填充（纯色半透明）
    ctx.beginPath();
    ctx.moveTo(padX, H - padBottom);
    for (var i = 0; i < n; i++) { ctx.lineTo(xs(i), ys(vs[i].hr)); }
    ctx.lineTo(W - padX, H - padBottom);
    ctx.closePath();
    ctx.fillStyle = 'rgba(225,29,72,0.16)';
    ctx.fill();

    // 红色折线
    if (n > 1) {
      ctx.beginPath();
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 2;
      for (i = 0; i < n; i++) {
        var px = xs(i), py = ys(vs[i].hr);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // 偏离正常范围的红点
    for (i = 0; i < n; i++) {
      if (vs[i].hr >= 100 || vs[i].hr <= 55) {
        ctx.beginPath();
        ctx.fillStyle = '#e11d48';
        ctx.arc(xs(i), ys(vs[i].hr), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.draw();
  },

  sync: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.curSenior(db, session);
    var w = store.wearableOf(db, s.id);
    if (w) {
      w.lastSync = store.nowStr();
      db.vitals.push({ seniorId: s.id, time: store.nowStr(), hr: w.hr, spo2: w.spo2 });
      store.saveDB(db);
    }
    wx.showToast({ title: '已同步手环数据', icon: 'success' });
    this.buildData();
  },

  toggleWearing: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.curSenior(db, session);
    var w = store.wearableOf(db, s.id);
    if (w) { w.wearing = !w.wearing; store.saveDB(db); }
    this.buildData();
  },

  toggleConnected: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.curSenior(db, session);
    var w = store.wearableOf(db, s.id);
    if (w) { w.connected = !w.connected; store.saveDB(db); }
    this.buildData();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () {
    this.setData({ svcShow: false });
    // 画布此前被隐藏，关闭弹窗后重新绘制折线
    this.drawChart(this.data.vs);
  }

  });