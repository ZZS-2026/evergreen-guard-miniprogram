var cfg = require('../../../utils/ai.config.js');

Page({
  data: {
    base: '',
    key: '',
    ttsUrl: '',
    online: false
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    this.setData({
      base: cfg.getBase(),
      key: cfg.getKey(),
      ttsUrl: cfg.getTtsUrl(),
      online: !!cfg.getBase() && !!cfg.getKey()
    });
  },

  onInput: function (e) {
    var key = e.currentTarget.dataset.key;
    this.setData({ [key]: e.detail.value });
  },

  save: function () {
    var base = String(this.data.base || '').trim().replace(/\/+$/, '');
    var key = String(this.data.key || '').trim();
    var ttsUrl = String(this.data.ttsUrl || '').trim();
    try {
      if (base) wx.setStorageSync('cg_gw', base); else wx.removeStorageSync('cg_gw');
      if (key) wx.setStorageSync('cg_key', key); else wx.removeStorageSync('cg_key');
      if (ttsUrl) wx.setStorageSync('cg_tts', ttsUrl); else wx.removeStorageSync('cg_tts');
    } catch (e) {}
    this.refresh();
    wx.showToast({ title: '已保存', icon: 'none' });
  },

  clear: function () {
    try {
      wx.removeStorageSync('cg_gw');
      wx.removeStorageSync('cg_key');
      wx.removeStorageSync('cg_tts');
    } catch (e) {}
    this.refresh();
    wx.showToast({ title: '已清空，恢复本地兜底', icon: 'none' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });