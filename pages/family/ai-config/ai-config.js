var cfg = require('../../../utils/ai.config.js');

Page({
  data: {
    online: false,
    chatMain: false,
    chatBackup: false,
    asr: false,
    tts: false
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    this.setData({
      online: cfg.hasChat(),
      chatMain: !!cfg.getChatKey('zhipu'),
      chatBackup: !!cfg.getChatKey('silicon'),
      asr: !!cfg.getAsrKey(),
      tts: !!cfg.getTtsUrl()
    });
  },

  // 清掉本地手动覆盖的密钥，回到开发者内置默认
  clear: function () {
    try {
      wx.removeStorageSync('cg_key_zhipu');
      wx.removeStorageSync('cg_key_silicon');
      wx.removeStorageSync('cg_key_asr');
      wx.removeStorageSync('cg_tts');
    } catch (e) {}
    this.refresh();
    wx.showToast({ title: '已恢复内置默认', icon: 'none' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }
});
