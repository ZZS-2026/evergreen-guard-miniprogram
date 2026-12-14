var app = getApp();
var store = require('../../../utils/store.js');

function lastDays(n) {
  var arr = [];
  var now = new Date();
  for (var i = n - 1; i >= 0; i--) {
    var t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    var y = t.getFullYear();
    var m = String(t.getMonth() + 1).padStart(2, '0');
    var dd = String(t.getDate()).padStart(2, '0');
    arr.push(y + '-' + m + '-' + dd);
  }
  return arr;
}

Page({
  data: {
    s: null,
    svcShow: false,
    seniors: [],
    risky: 0,
    pct: 0,
    taken: 0,
    dietCount: 0,
    fraudCount: 0,
    remindPending: 0,
    remindTotal: 0,
    disTodo: 0,
    hrLast: 77,
    hrConnected: false,
    menuOpen: false,
    remTimes: [],
    fraudCells: [],
    weekCells: [],
    stepCur: -1,
    hrPts: []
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
    if (!s) {
      this.setData({ s: null });
      return;
    }

    var list = store.alertsOf(db, s.id);
    var risky = list.filter(function (a) { return a.level !== 'blue'; }).length;

    var diets = store.dietsOf(db, s.id);
    var taken = diets.filter(function (d) { return d.medicine === '已按时服药'; }).length;
    var pct = diets.length ? Math.round((taken / diets.length) * 100) : 0;

    var fraudList = store.fraudsOf(db, s.id);
    var fraudCount = fraudList.length;

    var remsAll = store.remindersOf(db, s.id);
    var remindPending = remsAll.filter(function (r) { return r.status !== '已完成'; }).length;

    var disList = store.disOf(db, s.id);
    var disTodo = disList.filter(function (x) {
      return x.status === '待接单' || x.payStatus === '待结账';
    }).length;
    var disOpen = disList.filter(function (x) {
      return x.status !== '已完成' && x.status !== '已取消';
    })[0];
    var stepCur = -1;
    if (disOpen) {
      if (disOpen.status === '已接单') stepCur = 1;
      else if (disOpen.status === '服务中') stepCur = 2;
      else stepCur = 0;
    }

    var wr = store.wearableOf(db, s.id);
    var hrLast = wr ? wr.hr : 77;

    var acc = store.curAccount(db, session.phone);
    var seniors = db.seniors.filter(function (x) {
      return acc.seniorIds.indexOf(x.id) >= 0;
    });

    // 提醒时间胶囊（最多 3 个）
    var remTimes = remsAll.slice(0, 3).map(function (r) {
      var m = String(r.at || r.time || '').match(/(\d{1,2}):(\d{2})/);
      var h = m ? Math.min(23, parseInt(m[1], 10)) : 8;
      var mi = m ? parseInt(m[2], 10) : 0;
      return (h < 10 ? '0' + h : h) + ':' + (mi < 10 ? '0' + mi : mi);
    });

    // 反诈格子：按真实记录条数点亮前 N 格，r 红 / y 橙 / 空 无
    var fraudCells = [];
    for (var ci = 0; ci < 10; ci++) {
      if (ci < fraudList.length) {
        fraudCells.push(fraudList[ci].level === 'red' ? 'r' : 'y');
      } else {
        fraudCells.push('');
      }
    }

    // 最近 7 天平安对勾：! 有风险 / ✓ 平安
    var days7 = lastDays(7);
    var weekCells = days7.map(function (d) {
      var riskyDay = list.some(function (a) {
        return String(a.time).slice(0, 10) === d && a.level !== 'blue';
      }) || fraudList.some(function (f) { return String(f.time).slice(0, 10) === d; });
      return riskyDay ? '!' : '✓';
    });

    // 心率 7 点折线：取最近历史采样，不足用当前心率兜底
    var vitals = store.vitalsOf(db, s.id);
    var hrPts = vitals.map(function (v) { return v.hr; }).slice(-7);
    if (hrPts.length === 0) {
      hrPts = [hrLast, hrLast - 4, hrLast - 2, hrLast - 6, hrLast + 2, hrLast - 3, hrLast];
    }
    while (hrPts.length < 7) hrPts.unshift(hrPts[0] - 2);

    this.setData({
      s: s,
      seniors: seniors,
      risky: risky,
      pct: pct,
      taken: taken,
      dietCount: diets.length,
      fraudCount: fraudCount,
      remindPending: remindPending,
      remindTotal: remsAll.length,
      disTodo: disTodo,
      hrLast: hrLast,
      hrConnected: !!(wr && wr.connected),
      menuOpen: false,
      remTimes: remTimes,
      fraudCells: fraudCells,
      weekCells: weekCells,
      stepCur: stepCur,
      hrPts: hrPts
    });
    this.drawHomeLine(hrPts);
  },

  toggleMenu: function () {
    this.setData({ menuOpen: !this.data.menuOpen });
  },

  drawHomeLine: function (pts) {
    if (!pts || !pts.length) return;
    var self = this;
    var attempt = 0;

    function query() {
      wx.createSelectorQuery().in(self)
        .select('#homeHr')
        .fields({ node: true, size: true })
        .exec(function (res) {
          if (!res || !res[0] || !res[0].node) {
            if (attempt < 3) { attempt++; setTimeout(query, 180); }
            return;
          }
          var canvas = res[0].node;
          var ctx = canvas.getContext('2d');
          var dpr = (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : (wx.getSystemInfoSync().pixelRatio || 1)) || 1;
          var W = res[0].width;
          var H = res[0].height;
          if (!W || !H) {
            if (attempt < 3) { attempt++; setTimeout(query, 180); }
            return;
          }
          canvas.width = Math.round(W * dpr);
          canvas.height = Math.round(H * dpr);
          ctx.scale(dpr, dpr);

          var n = pts.length;
          var lo = Math.min.apply(null, pts);
          var hi = Math.max.apply(null, pts);
          var span = hi - lo || 1;
          var xs = function (i) { return n <= 1 ? W / 2 : (W * i) / (n - 1); };
          var ys = function (v) { return H - 5 - ((v - lo) / span) * (H - 12); };

          // 面积填充
          ctx.beginPath();
          ctx.moveTo(0, H);
          for (var i = 0; i < n; i++) { ctx.lineTo(xs(i), ys(pts[i])); }
          ctx.lineTo(W, H);
          ctx.closePath();
          ctx.fillStyle = 'rgba(220,38,38,0.16)';
          ctx.fill();

          if (n > 1) {
            ctx.beginPath();
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 1.6;
            for (i = 0; i < n; i++) {
              var px = xs(i), py = ys(pts[i]);
              if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
        });
    }
    query();
  },

  switchSenior: function (e) {
    var id = e.currentTarget.dataset.id;
    var session = app.getSession();
    session.seniorId = id;
    store.setSession(session);
    this.buildData();
  },

  goAlerts: function () {
    wx.switchTab({ url: '/pages/family/alerts/alerts' });
  },

  goNav: function (e) {
    var view = e.currentTarget.dataset.view || '';
    var routeMap = {
      f_reminder: '/pages/family/reminder/reminder',
      f_fraud: '/pages/family/fraud/fraud',
      f_week: '/pages/family/week/week',
      f_dispatch: '/pages/family/dispatch/dispatch',
      f_health: '/pages/family/health/health',
      f_me: '/pages/family/me/me'
    };
    var url = routeMap[view];
    if (!url) return;
    if (view === 'f_me') {
      wx.switchTab({ url: url });
    } else {
      wx.navigateTo({ url: url });
    }
  },

  goPlaceholder: function (e) {
    this.goNav(e);
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () {
    this.setData({ svcShow: false });
    // 画布此前被隐藏，关闭弹窗后重新绘制折线
    this.drawHomeLine(this.data.hrPts);
  }
  });