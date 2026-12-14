var cfg = require('../../../utils/ai.config.js');

Page({
  data: {
    zhipuKey: '',
    siliconKey: '',
    asrKey: '',
    ttsUrl: '',
    online: false
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    this.setData({
      zhipuKey: cfg.getChatKey('zhipu'),
      siliconKey: cfg.getChatKey('silicon'),
      asrKey: cfg.getAsrKey(),
      ttsUrl: cfg.getTtsUrl(),
      online: cfg.hasChat()
    });
  },

  onInput: function (e) {
    var key = e.currentTarget.dataset.key;
    this.setData({ [key]: e.detail.value });
  },

  save: function () {
    var zhipuKey = String(this.data.zhipuKey || '').trim();
    var siliconKey = String(this.data.siliconKey || '').trim();
    var asrKey = String(this.data.asrKey || '').trim();
    var ttsUrl = String(this.data.ttsUrl || '').trim();
    try {
      if (zhipuKey) wx.setStorageSync('cg_key_zhipu', zhipuKey); else wx.removeStorageSync('cg_key_zhipu');
      if (siliconKey) wx.setStorageSync('cg_key_silicon', siliconKey); else wx.removeStorageSync('cg_key_silicon');
      if (asrKey) wx.setStorageSync('cg_key_asr', asrKey); else wx.removeStorageSync('cg_key_asr');
      if (ttsUrl) wx.setStorageSync('cg_tts', ttsUrl); else wx.removeStorageSync('cg_tts');
    } catch (e) {}
    this.refresh();
    wx.showToast({ title: '已保存', icon: 'none' });
  },

  clear: function () {
    try {
      wx.removeStorageSync('cg_key_zhipu');
      wx.removeStorageSync('cg_key_silicon');
      wx.removeStorageSync('cg_key_asr');
      wx.removeStorageSync('cg_tts');
    } catch (e) {}
    this.refresh();
    wx.showToast({ title: '已清空，恢复内置默认', icon: 'none' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }
});
