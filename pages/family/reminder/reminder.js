var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

// 提醒文案改写系统提示：把家属写的话改成老人一听就懂的短句
var REWRITE_SYSTEM =
  '你是面向独居老人的提醒文案改写助手。把家属写的提醒改成老人一听就懂的大白话短句，' +
  '语速慢、用词简单、不超过30字；只输出改写后的这一句，不要解释、不要引号、不要加“老人说”。';

Page({
  data: {
    s: null,
    list: [],
    pending: 0,
    showForm: false,
    fTime: '',
    fContent: '',
    rewriting: ''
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
    var list = store.remindersOf(db, s.id).map(function (r) {
      return Object.assign({}, r);
    });
    var pending = list.filter(function (r) { return r.status !== '已完成'; }).length;
    this.setData({ s: s, list: list, pending: pending, showForm: false, fTime: '', fContent: '' });
  },

  toggleForm: function () {
    this.setData({ showForm: !this.data.showForm });
  },

  onInput: function (e) {
    var key = e.currentTarget.dataset.key;
    this.setData({ [key]: e.detail.value });
  },

  addReminder: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.curSenior(db, session);
    var time = String(this.data.fTime || '').trim();
    var content = String(this.data.fContent || '').trim();
    if (!time || !content) {
      wx.showToast({ title: '请填写时间和内容', icon: 'none' });
      return;
    }
    db.reminders.unshift({
      id: 'RM-' + Date.now(),
      seniorId: s.id,
      time: time,
      content: content,
      status: '待确认'
    });
    store.saveDB(db);
    wx.showToast({ title: '已新建提醒', icon: 'success' });
    this.buildData();
  },

  delReminder: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    db.reminders = db.reminders.filter(function (r) { return r.id !== id; });
    store.saveDB(db);
    this.buildData();
  },

  // 改写老人版：在线模型优先，失败保留原文
  rewrite: function (e) {
    var id = e.currentTarget.dataset.id;
    var db = app.getDB();
    var target = null;
    db.reminders.forEach(function (r) { if (r.id === id) target = r; });
    if (!target) return;

    var original = String(target.content || '').trim();
    if (!original) return;

    if (!ai.available()) {
      wx.showToast({ title: '在线改写暂不可用，保留原文', icon: 'none' });
      return;
    }

    this.setData({ rewriting: id });
    var self = this;
    var messages = [
      { role: 'system', content: REWRITE_SYSTEM },
      { role: 'user', content: original }
    ];
    ai.chat(messages, { temperature: 0.2, maxTokens: 120 })
      .then(function (res) {
        var out = String(res.content || '').trim()
          .replace(/^["'“”「」]|["'“”「」]$/g, '')
          .replace(/\s+/g, '');
        if (out && out.length <= 40 && /[\u4e00-\u9fa5]/.test(out)) {
          target.content = out;
          target.rewritten = true;
          store.saveDB(db);
          wx.showToast({ title: '已改成老人版短句', icon: 'success' });
        } else {
          wx.showToast({ title: '改写效果不佳，保留原文', icon: 'none' });
        }
      })
      .catch(function () {
        wx.showToast({ title: '在线改写失败，保留原文', icon: 'none' });
      })
      .then(function () {
        self.setData({ rewriting: '' });
        self.buildData();
      });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });