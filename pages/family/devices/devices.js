var app = getApp();
var store = require('../../../utils/store.js');

// 可佩戴类设备：写入 wearables（与健康监测页共用手环数据）
var WEARABLE_TYPES = ['band', 'watch'];

// 设备类型字典（顺序即表单下拉顺序）
var TYPE_KEYS = Object.keys(store.DEVICE_TYPES);
var TYPE_NAMES = TYPE_KEYS.map(function (k) { return store.DEVICE_TYPES[k].name; });

// 这些家居感知设备本身不带电池
var NO_BATTERY_TYPES = ['radar', 'camera', 'door'];

Page({
  data: {
    s: null,
    devices: [],
    showForm: false,
    typeKeys: TYPE_KEYS,
    typeNames: TYPE_NAMES,
    typeIdx: 0,
    fSn: '',
    fName: ''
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

    var types = store.DEVICE_TYPES;
    var list = [];

    // 1) 家居感知设备（雷达 / 摄像头 / 呼叫器 / 音箱 / 话机 / 门磁）
    store.devicesOf(db, s.id).forEach(function (d) {
      var t = types[d.type] || types.radar;
      list.push({
        _kind: 'device',
        id: d.id,
        name: d.name,
        sn: d.sn,
        online: !!d.online,
        battery: d.battery,
        lastReport: d.lastReport,
        lastText: d.lastText,
        desc: t.desc,
        type: d.type
      });
    });

    // 2) 可佩戴设备（手环 / 手表）
    db.wearables.forEach(function (w) {
      if (w.seniorId !== s.id) return;
      var t = types[w.type] || types.band;
      list.push({
        _kind: 'wearable',
        id: w.id || ('W-' + w.seniorId + '-' + w.sn),
        name: w.model || t.name,
        sn: w.sn,
        online: !!w.connected,
        battery: w.battery,
        lastReport: w.lastSync,
        lastText: w.wearing ? ('佩戴中 · 心率 ' + w.hr + ' · 血氧 ' + w.spo2) : '当前未佩戴',
        desc: t.desc,
        type: w.type || 'band'
      });
    });

    this.setData({ s: s, devices: list });
  },

  openForm: function () {
    this.setData({ showForm: true, typeIdx: 0, fSn: '', fName: '' });
  },

  closeForm: function () {
    this.setData({ showForm: false });
  },

  onType: function (e) {
    this.setData({ typeIdx: Number(e.detail.value) });
  },

  onSn: function (e) { this.setData({ fSn: e.detail.value }); },
  onName: function (e) { this.setData({ fName: e.detail.value }); },

  // 扫码添加：扫设备二维码/条形码，把编号回填到编号框
  onScan: function () {
    var self = this;
    if (!wx.scanCode) {
      wx.showToast({ title: '当前微信版本不支持扫码', icon: 'none' });
      return;
    }
    wx.scanCode({
      onlyFromCamera: true,
      scanType: ['qrCode', 'barCode'],
      success: function (res) {
        var code = String((res && res.result) || '').trim();
        if (!code) { wx.showToast({ title: '未识别到编号', icon: 'none' }); return; }
        self.setData({ fSn: code });
      },
      fail: function () { /* 用户取消扫码，不提示 */ }
    });
  },

  addDevice: function () {
    var db = app.getDB();
    var s = this.data.s;
    if (!s) return;

    var key = TYPE_KEYS[this.data.typeIdx];
    var t = store.DEVICE_TYPES[key];
    var sn = String(this.data.fSn || '').trim();
    var name = String(this.data.fName || '').trim();

    if (!sn) {
      // 自动生成编号：CY-<类型>-<序号>，序号在现有全部设备编号基础上顺延
      var prefix = 'CY-' + key.toUpperCase() + '-';
      var maxSeq = 3000;
      db.devices.concat(db.wearables).forEach(function (d) {
        if (d.sn && d.sn.indexOf(prefix) === 0) {
          var n = parseInt(String(d.sn).slice(prefix.length), 10);
          if (!isNaN(n) && n > maxSeq) maxSeq = n;
        }
      });
      sn = prefix + (maxSeq + 1);
    }

    var all = db.devices.concat(db.wearables);
    var dup = all.some(function (d) { return d.sn === sn; });
    if (dup) { wx.showToast({ title: '该编号已存在', icon: 'none' }); return; }

    var battery = NO_BATTERY_TYPES.indexOf(key) >= 0 ? null : 80;

    if (WEARABLE_TYPES.indexOf(key) >= 0) {
      db.wearables.push({
        id: 'W-' + s.id + '-' + Date.now(),
        seniorId: s.id,
        type: key,
        model: name || t.name,
        sn: sn,
        connected: true,
        wearing: true,
        battery: battery,
        hr: 72,
        spo2: 97,
        steps: 0,
        sleep: 0,
        lastSync: store.nowStr()
      });
    } else {
      db.devices.push({
        id: 'DEV-' + s.id + '-' + key + '-' + Date.now(),
        seniorId: s.id,
        type: key,
        name: name || t.name,
        sn: sn,
        online: true,
        battery: battery,
        lastReport: store.nowStr(),
        lastText: '设备在线，未上报异常',
        createdAt: store.nowStr()
      });
    }

    store.saveDB(db);
    wx.showToast({ title: '已添加设备', icon: 'success' });
    this.setData({ showForm: false, fSn: '', fName: '', typeIdx: 0 });
    this.buildData();
  },

  report: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    var item = this.data.devices.filter(function (d) { return d.id === id; })[0];
    if (!item) return;

    if (item._kind === 'wearable') {
      db.wearables.forEach(function (w) {
        if ((w.id || ('W-' + w.seniorId + '-' + w.sn)) === id) { w.lastSync = store.nowStr(); }
      });
    } else {
      db.devices.forEach(function (d) {
        if (d.id === id) { d.lastReport = store.nowStr(); d.lastText = '设备在线，未上报异常'; }
      });
    }
    store.saveDB(db);
    wx.showToast({ title: '已同步设备状态', icon: 'success' });
    this.buildData();
  },

  toggleOnline: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    var item = this.data.devices.filter(function (d) { return d.id === id; })[0];
    if (!item) return;

    if (item._kind === 'wearable') {
      db.wearables.forEach(function (w) {
        if ((w.id || ('W-' + w.seniorId + '-' + w.sn)) === id) { w.connected = !w.connected; }
      });
    } else {
      db.devices.forEach(function (d) {
        if (d.id === id) d.online = !d.online;
      });
    }
    store.saveDB(db);
    this.buildData();
  },

  removeDevice: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    var item = this.data.devices.filter(function (d) { return d.id === id; })[0];
    if (!item) return;

    wx.showModal({
      title: '删除设备',
      content: '确定解绑「' + item.name + '」吗？删除后将不再接收它的状态。',
      confirmText: '删除',
      confirmColor: '#dc2626',
      success: function (res) {
        if (!res.confirm) return;
        if (item._kind === 'wearable') {
          db.wearables = db.wearables.filter(function (w) {
            return (w.id || ('W-' + w.seniorId + '-' + w.sn)) !== id;
          });
        } else {
          db.devices = db.devices.filter(function (d) { return d.id !== id; });
        }
        store.saveDB(db);
        wx.showToast({ title: '已删除', icon: 'success' });
        this.buildData();
      }.bind(this)
    });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });
