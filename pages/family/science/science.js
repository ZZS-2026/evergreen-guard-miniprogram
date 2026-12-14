var app = getApp();
var ai = require('../../../utils/ai.js');

var TOPICS = ['怎么防保健品推销', '老人睡不好怎么办', '饭菜怎么搭配更有营养', '接到陌生转账电话怎么办'];

// 科普系统提示（对齐 H5 sciAsk）：大白话、2-3 句、不诊断、不荐药、不荐产品。
var SCI_SYSTEM =
  '你是「常青·乐龄陪伴助手」的养老科普助手，只讲老年健康常识和防诈骗知识。' +
  '要求：用大白话，2到3句短句，总字数不超过180字；不诊断疾病、不判断病情、不推荐具体药名和剂量、不推荐任何产品；' +
  '如果问题像急症，先说一句马上打120并联系家属。只输出科普内容，不要客套话。';

// 本地规则兜底
function replyOf(q) {
  var t = String(q || '');
  if (/推销|保健品|义诊|产品/.test(t)) {
    return '不轻信上门推销和免费义诊，不贪小便宜；涉及掏钱、汇款一定先和子女核实。遇到纠缠可直接挂断并告诉家属，必要时拨打反诈热线。';
  }
  if (/睡眠|睡不好|失眠|睡不着|休息/.test(t)) {
    return '白天适当活动、晒太阳，下午以后少喝茶和咖啡，作息尽量规律；睡前少看手机。如果长期睡不好、白天精神差，建议到医院就诊。';
  }
  if (/营养|饭菜|饮食|搭配|吃|饭|菜/.test(t)) {
    return '主食粗细搭配，蔬菜足量、适量水果，优先鱼、蛋、豆制品等优质蛋白；少油少盐，口味清淡。具体忌口和饭量请遵医嘱。';
  }
  if (/转账|汇款|诈骗|陌生|电话|借钱|要钱/.test(t)) {
    return '陌生来电只要提到汇款、转账、借钱，先挂掉，再通过家属核实；不要按对方指引操作手机。疑似诈骗可拨打反诈热线，紧急情况先联系家属。';
  }
  return '这个问题请联系管理员。';
}

Page({
  data: { q: '', a: '', busy: false, topics: TOPICS },

  onInput: function (e) { this.setData({ q: e.detail.value }); },

  ask: function () {
    var t = String(this.data.q || '').trim();
    if (!t) { wx.showToast({ title: '想了解什么，可以说一句', icon: 'none' }); return; }
    this.setData({ busy: true, a: '' });
    var self = this;

    if (!ai.available()) {
      setTimeout(function () { self.setData({ busy: false, a: replyOf(t) }); }, 260);
      return;
    }

    var messages = [
      { role: 'system', content: SCI_SYSTEM },
      { role: 'user', content: t }
    ];
    ai.chat(messages, { temperature: 0.4, maxTokens: 700 })
      .then(function (res) {
        self.setData({ busy: false, a: res.content || '这个问题请联系管理员。' });
      })
      .catch(function () {
        self.setData({ busy: false, a: replyOf(t) });
      });
  },

  pickTopic: function (e) {
    this.setData({ q: e.currentTarget.dataset.q });
    this.ask();
  },

  goService: function () { this.setData({ svcShow: true }); },

  onSvcClose: function () { this.setData({ svcShow: false }); }

  });