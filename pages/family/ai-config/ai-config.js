var cfg = require('../../../utils/ai.config.js');
var api = require('../../../utils/api.js');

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
    var self = this;
    // 聊天主备由后端持有密钥，以后端探活结果为准；ASR 读本地配置；TTS 由后端中转固定提供
    this.setData({ asr: !!cfg.getAsrKey(), tts: true });
    api.request('/api/health', 'GET').then(function () {
      self.setData({ online: true, chatMain: true, chatBackup: true });
    }).catch(function () {
      self.setData({ online: false, chatMain: false, chatBackup: false });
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
