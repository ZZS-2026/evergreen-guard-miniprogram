var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

var QUICK = ['工单怎么处理', '哪些信息看不到', '红色预警先做什么', '上门该看什么', '今天有多少单', '老人不愿开门怎么办'];

// 医疗类问题固定回复，不交给模型（对齐 H5 HELP_FIXED_MED）
var HELP_FIXED_MED = '本系统仅为守护提醒工具，紧急情况请直接拨打120。';
var HELP_FIXED_UNKNOWN = '这个问题请联系管理员。';

var HELP_MEDICAL = /(疼|痛|头晕|头昏|昏倒|晕倒|血压|血糖|发烧|发热|喘不上|呼吸困难|胸闷|胸痛|心口|心慌|中风|脑梗|心梗|摔倒|跌|骨折|抽搐|吐血|便血|住院|急诊|急救|抢救|120|吃什么药|药量|剂量|副作用|不舒服|难受|病了|生病)/;
var HELP_SYS_WORDS = /(怎么设置|如何设置|在哪|哪里|功能|权限|隐私|绑定|按钮|界面|导出|导入|播放|看不到|看不见|怎么用|怎么发|怎么回|能不能改|提醒|设置)/;

// 社区客服系统提示（对齐 H5 helpSystem，身份=社区专员）
function helpSystem() {
  return [
    '你是「常青·乐龄陪伴助手」的使用引导客服，服务对象是社区专员。',
    '你只解答：这个系统的操作、功能、权限、隐私相关问题。',
    '回答要通俗易懂，用短句，口语化，不要用专业术语，不要分点编号，不要用Markdown符号，总长度不超过120字。',
    '禁止做医疗诊断、禁止判断病情、禁止给用药建议。',
    '只要对方在描述身体不适、病情或急救需求，你只回这一句：' + HELP_FIXED_MED,
    '超出系统操作/功能/权限/隐私范围的问题，或者你不确定答案，只回这一句：' + HELP_FIXED_UNKNOWN,
    '系统功能：社区端打开是「社区看板」，只能看本社区且经家属授权的黄色、红色事件，蓝色私人提示社区看不到；点卡片看详情，跟进中可标记已电话核实/已联系家属/已上门，再关闭工单；社区只能写批注，不能改老人原始资料。',
    '设备接入：可接毫米波跌倒雷达、智能摄像头、一键呼叫器；雷达和摄像头只上报跌倒、久未活动事件，不保存画面和录音。'
  ].join('\n');
}

// 本地规则兜底
function replyOf(q) {
  var t = String(q || '');
  if (/绑定|老人|家属|账号/.test(t)) {
    return '在「绑定管理」新增老人，填写称呼与设备编号即可；一位家属可绑定多位老人，也可添加协同家属。';
  }
  if (/预警|看板|工单|处置|跟进|红色|黄色|蓝色/.test(t)) {
    return '待处理先电话核实；黄色需要持续关注，红色需立即上门并同步社区负责人；蓝色私人提示不进入社区看板与台账。';
  }
  if (/设备|雷达|摄像头|呼叫|离线|在线/.test(t)) {
    return '可接入跌倒雷达、智能摄像头、一键呼叫器三类；设备离线先按接入方式重新上电，仍未恢复再发起上门派单。';
  }
  if (/语音|提醒|推送|播报|通知/.test(t)) {
    return '提醒方式由家属在「老人端提醒」里设置，可选语音推送或信息推送；语音风险监测只能由老人本人在安全守护中开启。';
  }
  if (/不接电话|联系不上|没人接|找不到|敲门|不愿开门/.test(t)) {
    return '先联系同户登记的其他家属；必要时上门查看。若疑似人身安全风险，先拨打 110 或 120，并在工单中记录处置过程。';
  }
  return HELP_FIXED_UNKNOWN;
}

Page({
  data: { msgs: [], quick: QUICK, input: '', busy: false },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'community') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
  },

  onInput: function (e) { this.setData({ input: e.detail.value }); },

  ask: function (q) {
    var t = String(q || this.data.input || '').trim();
    if (!t) return;
    var item = { q: t, a: '' };
    var msgs = this.data.msgs.concat([item]);
    this.setData({ msgs: msgs, input: '', busy: true });
    var self = this;

    // 医疗类问题直接固定回复，不走模型
    if (HELP_MEDICAL.test(t) && !HELP_SYS_WORDS.test(t)) {
      item.a = HELP_FIXED_MED;
      this.setData({ busy: false, msgs: msgs });
      return;
    }

    if (!ai.available()) {
      item.a = replyOf(t);
      this.setData({ busy: false, msgs: msgs });
      return;
    }

    // 取最近 4 轮历史拼上下文
    var history = [];
    msgs.slice(-4).forEach(function (m) {
      if (m.q) history.push({ role: 'user', content: m.q });
      if (m.a) history.push({ role: 'assistant', content: m.a });
    });
    var messages = [{ role: 'system', content: helpSystem() }].concat(history);

    ai.chat(messages, { temperature: 0.3, maxTokens: 800 })
      .then(function (res) {
        var reply = String(res.content || '').trim();
        if (reply.indexOf('120') >= 0) reply = HELP_FIXED_MED;
        if (!reply) reply = HELP_FIXED_UNKNOWN;
        item.a = reply;
        self.setData({ busy: false, msgs: msgs });
      })
      .catch(function () {
        item.a = replyOf(t);
        self.setData({ busy: false, msgs: msgs });
      });
  },

  pickQuick: function (e) { this.ask(e.currentTarget.dataset.q); },

  // 听一遍：播报某条客服回复
  hearReply: function (e) {
    var text = e.currentTarget.dataset.a || '';
    if (!text) return;
    ai.speakText(text).catch(function () {
      wx.showToast({ title: '语音播报需在在线环境使用', icon: 'none' });
    });
  },

  noop: function () {},

  goBoard: function () {
    var pages = getCurrentPages();
    if (pages.length > 1) { wx.navigateBack(); }
    else { wx.redirectTo({ url: '/pages/community/board/board' }); }
  }
});
