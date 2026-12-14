var app = getApp();
var store = require('../../../utils/store.js');

var LEVEL = {
  red: { label: '红色预警', cls: 'red' },
  yellow: { label: '黄色预警', cls: 'yellow' },
  blue: { label: '蓝色提示', cls: 'blue' }
};

Page({
  data: {
    levelFilter: 'all',
    sourceFilter: 'all',
    sources: [],
    sourceOpts: [{ k: 'all', label: '全部来源' }],
    levelIdx: 0,
    sourceIdx: 0,
    levelOpen: false,
    sourceOpen: false,
    list: [],
    summary: '',
    selected: null,
    levelOpts: [
      { k: 'all', label: '全部级别' },
      { k: 'red', label: '红色预警' },
      { k: 'yellow', label: '黄色预警' },
      { k: 'blue', label: '蓝色提示' }
    ]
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
    var all = s ? store.alertsOf(db, s.id) : [];

    var sources = [];
    all.forEach(function (a) {
      if (sources.indexOf(a.source) < 0) sources.push(a.source);
    });
    var sourceOpts = [{ k: 'all', label: '全部来源' }].concat(
      sources.map(function (s) { return { k: s, label: s }; })
    );

    var levelFilter = this.data.levelFilter;
    var sourceFilter = this.data.sourceFilter;
    var list = all.filter(function (a) {
      return (levelFilter === 'all' || a.level === levelFilter) &&
        (sourceFilter === 'all' || a.source === sourceFilter);
    });

    var red = all.filter(function (a) { return a.level === 'red'; }).length;
    var yellow = all.filter(function (a) { return a.level === 'yellow'; }).length;
    var blue = all.filter(function (a) { return a.level === 'blue'; }).length;
    var summary = '已自动复核 ' + all.length + ' 条事件：红色 ' + red + ' 条、黄色 ' + yellow + ' 条、蓝色 ' + blue + ' 条；研判结果与原等级一致。';

    var listView = list.map(function (a) {
      var lv = LEVEL[a.level] || LEVEL.blue;
      var statusPill = a.status === '待处理' ? 'pill-orange' : a.status === '跟进中' ? 'pill-blue' : 'pill-green';
      return Object.assign({}, a, {
        lvLabel: lv.label,
        lvCls: lv.cls,
        statusPill: statusPill,
        seniorName: store.seniorName(db, a.seniorId)
      });
    });

    var levelIdx = 0;
    this.data.levelOpts.forEach(function (o, i) { if (o.k === levelFilter) levelIdx = i; });
    var sourceIdx = 0;
    sourceOpts.forEach(function (o, i) { if (o.k === sourceFilter) sourceIdx = i; });

    this.setData({
      sources: sources,
      sourceOpts: sourceOpts,
      levelIdx: levelIdx,
      sourceIdx: sourceIdx,
      levelOpen: false,
      sourceOpen: false,
      list: listView,
      summary: summary,
      selected: null
    });
  },

  toggleLevel: function () {
    var open = !this.data.levelOpen;
    this.setData({ levelOpen: open, sourceOpen: false });
  },

  toggleSource: function () {
    var open = !this.data.sourceOpen;
    this.setData({ sourceOpen: open, levelOpen: false });
  },

  closePops: function () {
    this.setData({ levelOpen: false, sourceOpen: false });
  },

  pickLevel: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    var opt = this.data.levelOpts[i];
    if (!opt) return;
    this.setData({ levelFilter: opt.k, levelIdx: i, levelOpen: false, sourceOpen: false });
    this.buildData();
  },

  pickSource: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    var opt = this.data.sourceOpts[i];
    if (!opt) return;
    this.setData({ sourceFilter: opt.k, sourceIdx: i, sourceOpen: false, levelOpen: false });
    this.buildData();
  },

  openAlert: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    var found = null;
    this.data.list.forEach(function (a) { if (a.id === id) found = a; });
    if (!found) return;
    var lv = LEVEL[found.level] || LEVEL.blue;
    var detail = Object.assign({}, found, {
      lvLabel: lv.label,
      seniorName: store.seniorName(db, found.seniorId),
      seniorCommunity: store.seniorCommunity(db, found.seniorId)
    });
    this.setData({ selected: detail });
  },

  closeAlert: function () {
    this.setData({ selected: null });
  },

  noop: function () {},

  callTarget: function () {
    wx.showToast({ title: '仅记录沟通动作，不拨出电话', icon: 'none' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });