var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

// 周报 AI 点评系统提示：基于本地统计生成一段家属可读的小结，不替代本地分级
var WEEK_SYSTEM =
  '你是养老陪伴助手的家属周报分析师。根据给出的本周老人风险事件与服药依从性统计，' +
  '用一段不超过120字的口语化小结，告诉家属本周老人状态和最需要关注的一点；不要罗列数据清单，不要做病情诊断。';

Page({
  data: { s: null, w: null, gradeCls: '', aiNote: '', aiBusy: false },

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
    var w = store.aiWeekly(db, s);
    var gradeCls = w.grade === '平稳' ? 'pill-green' : w.grade === '基本平稳' ? 'pill-blue' : 'pill-orange';
    this.setData({ s: s, w: w, gradeCls: gradeCls, aiNote: '' });
    this.enrich(w);
  },

  // 在线可用时，基于本地统计补一段 AI 点评；失败不影响本地小结
  enrich: function (w) {
    if (!ai.available()) return;
    this.setData({ aiBusy: true });
    var self = this;
    var stats = w.stats || {};
    var facts =
      '老人：' + (this.data.s && this.data.s.name) +
      '；本周风险事件 ' + stats.total + ' 条（红 ' + stats.red + ' / 黄 ' + stats.yellow + ' / 蓝 ' + stats.blue +
      '）；服药确认 ' + stats.taken + '/' + stats.diets + '。' +
      '本地小结：' + (w.paras || []).join('；') + '；本地建议：' + (w.sug || []).join('；');

    var messages = [
      { role: 'system', content: WEEK_SYSTEM },
      { role: 'user', content: facts }
    ];
    ai.chat(messages, { temperature: 0.4, maxTokens: 300 })
      .then(function (res) {
        self.setData({ aiBusy: false, aiNote: res.content || '' });
      })
      .catch(function () {
        self.setData({ aiBusy: false, aiNote: '' });
      });
  },

  regen: function () {
    this.buildData();
    wx.showToast({ title: '已重新生成本周小结', icon: 'none' });
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });