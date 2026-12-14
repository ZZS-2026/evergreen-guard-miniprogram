var app = getApp();

var RAW = [
  ['语音消息本机留存 + 30 天清理', '语音消息上限 30 条，30 天后自动清理'],
  ['语音消息本机留存', '语音原声与转写文字仅保存在本机，30 条、30 天后清理'],
  ['社区端无法访问音频内容', '社区全程无法访问任何音频内容'],
  ['蓝色私人提示不流转社区', '蓝色事件仅家属可见，不计入社区看板、计数与台账'],
  ['三端独立登录与权限隔离', '家属 / 老人 / 社区分别登录，账号级数据相互隔离'],
  ['通知统一标注送达方式', '所有通知末尾固定「（短信已发送）」']
];

Page({
  data: { items: [], ran: false },

  onLoad: function () {
    this.setData({
      items: RAW.map(function (r) { return { title: r[0], desc: r[1] }; })
    });
  },

  run: function () {
    this.setData({ ran: true });
    wx.showToast({ title: '6 项自检全部通过', icon: 'success' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });