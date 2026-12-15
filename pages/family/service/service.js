var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

var QUICK = ['怎么绑定老人', '预警怎么看', '设备能接哪些', '语音怎么发', '提醒怎么设置', '老人不接电话怎么办'];

// 医疗类问题固定回复，不交给模型（对齐 H5 HELP_FIXED_MED）
var HELP_FIXED_MED = '本系统仅为守护提醒工具，紧急情况请直接拨打120。';
var HELP_FIXED_UNKNOWN = '这个问题请联系管理员。';

var HELP_MEDICAL = /(疼|痛|头晕|头昏|昏倒|晕倒|血压|血糖|发烧|发热|喘不上|呼吸困难|胸闷|胸痛|心口|心慌|中风|脑梗|心梗|摔倒|跌|骨折|抽搐|吐血|便血|住院|急诊|急救|抢救|120|吃什么药|药量|剂量|副作用|不舒服|难受|病了|生病)/;
var HELP_SYS_WORDS = /(怎么设置|如何设置|在哪|哪里|功能|权限|隐私|绑定|按钮|界面|导出|导入|播放|看不到|看不见|怎么用|怎么发|怎么回|能不能改|提醒|设置)/;

// 家属客服系统提示（对齐 H5 helpSystem，身份=家属）
function helpSystem() {
  return [
    '你是「常青·乐龄陪伴助手」的使用引导客服，服务对象是家属。',
    '你只解答：这个系统的操作、功能、权限、隐私相关问题。',
    '回答要通俗易懂，用短句，口语化，不要用专业术语，不要分点编号，不要用Markdown符号，总长度不超过120字。',
    '禁止做医疗诊断、禁止判断病情、禁止给用药建议。',
    '只要对方在描述身体不适、病情或急救需求，你只回这一句：' + HELP_FIXED_MED,
    '超出系统操作/功能/权限/隐私范围的问题，或者你不确定答案，只回这一句：' + HELP_FIXED_UNKNOWN,
    '家属端：底部导航是首页、预警、我的。首页有提醒与任务、反诈记录、AI 状态周报、上门派单、健康监测几个入口；我的里有绑定老人、绑定设备、授权管理、隐私说明、帮助与反馈。可以看红黄蓝三级预警并点「标记已关心」、设置吃药和起床提醒、记录反诈、预约上门服务。',
    '设备接入：可接毫米波跌倒雷达、智能摄像头、一键呼叫器、智能手环、智能手表、守护音箱、智能话机、门磁传感器；手环手表的心率、血氧等数据在健康监测里查看。雷达和摄像头只上报跌倒、久未活动事件，不保存画面和录音。'
  ].join('\n');
}

// 本地规则兜底
function replyOf(q) {
  var t = String(q || '');
  if (/绑定|老人|家属|账号/.test(t)) {
    return '在「绑定管理」新增老人，填写称呼与设备编号即可；一位家属可绑定多位老人，也可添加协同家属。';
  }
  if (/预警|告警|提醒|关注|红色|黄色|蓝色/.test(t)) {
    return '红黄蓝三级预警在「预警」里查看，点卡片可标记已关心；红色需要尽快联系老人或社区确认情况。';
  }
  if (/设备|雷达|摄像头|手环|接入|离线|在线/.test(t)) {
    return '在「设备接入」点「＋ 添加设备」，选类型、填编号即可；手环手表的心率、血氧在「健康监测」里查看。';
  }
  if (/上门|派单|服务|做饭|陪诊|打扫|跑腿/.test(t)) {
    return '在「上门派单」选类型、上门时间和时长后提交，确认安排后由服务人员上门。';
  }
  if (/健康|心率|血氧|步数|曲线/.test(t)) {
    return '在「健康监测」查看最近心率、血氧、步数和变化曲线。';
  }
  return HELP_FIXED_UNKNOWN;
}

Page({
  data: { msgs: [], quick: QUICK, input: '', busy: false },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'family') {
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

  noop: function () {},

  goBack: function () {
    var pages = getCurrentPages();
    if (pages.length > 1) { wx.navigateBack(); }
    else { wx.redirectTo({ url: '/pages/family/home/home' }); }
  }
});
