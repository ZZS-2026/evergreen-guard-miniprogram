var ai = require('../../utils/ai.js');

var HELP_FIXED_MED = '本系统仅为守护提醒工具，紧急情况请直接拨打120。';
var HELP_FIXED_UNKNOWN = '这个问题请联系管理员。';

var HELP_MEDICAL = /(疼|痛|头晕|头昏|昏倒|晕倒|血压|血糖|发烧|发热|喘不上|呼吸困难|胸闷|胸痛|心口|心慌|中风|脑梗|心梗|摔倒|跌|骨折|抽搐|吐血|便血|住院|急诊|急救|抢救|120|吃什么药|药量|剂量|副作用|不舒服|难受|病了|生病)/;
var HELP_SYS_WORDS = /(怎么设置|如何设置|在哪|哪里|功能|权限|隐私|绑定|按钮|界面|导出|导入|播放|看不到|看不见|怎么用|怎么发|怎么回|能不能改|提醒|设置)/;

// 各角色系统提示
function systemOf(role) {
  var base = [
    '你是「常青·乐龄陪伴助手」的使用引导客服。',
    '你只解答：这个系统的操作、功能、权限、隐私相关问题。',
    '回答要通俗易懂，用短句，口语化，不要用专业术语，不要分点编号，不要用Markdown符号，总长度不超过120字。',
    '禁止做医疗诊断、禁止判断病情、禁止给用药建议。',
    '只要对方在描述身体不适、病情或急救需求，你只回这一句：' + HELP_FIXED_MED,
    '超出系统操作/功能/权限/隐私范围的问题，或者你不确定答案，只回这一句：' + HELP_FIXED_UNKNOWN
  ];
  if (role === 'community') {
    base.push('服务对象是社区专员。系统功能：社区端打开是「社区看板」，只能看本社区且经家属授权的黄色、红色事件，蓝色私人提示社区看不到；点卡片看详情，跟进中可标记已电话核实/已联系家属/已上门，再关闭工单；社区只能写批注，不能改老人原始资料。');
    base.push('设备接入：可接毫米波跌倒雷达、智能摄像头、一键呼叫器；雷达和摄像头只上报跌倒、久未活动事件，不保存画面和录音。');
  } else {
    base.push('服务对象是家属。家属端：底部导航是首页、预警、我的。首页有提醒与任务、反诈记录、AI 状态周报、上门派单、健康监测几个入口；我的里有绑定老人、绑定设备、授权管理、隐私说明、帮助与反馈。可以看红黄蓝三级预警并点「标记已关心」、设置吃药和起床提醒、记录反诈、预约上门服务。');
    base.push('设备接入：可接毫米波跌倒雷达、智能摄像头、一键呼叫器；手环数据在健康监测里查看。雷达和摄像头只上报跌倒、久未活动事件，不保存画面和录音。');
  }
  return base.join('\n');
}

// 本地规则兜底
function replyOf(role, q) {
  var t = String(q || '');
  if (role === 'community') {
    if (/绑定|老人|家属|账号/.test(t)) return '在「绑定管理」新增老人，填写称呼与设备编号即可；一位家属可绑定多位老人，也可添加协同家属。';
    if (/预警|看板|工单|处置|跟进|红色|黄色|蓝色/.test(t)) return '待处理先电话核实；黄色需要持续关注，红色需立即上门并同步社区负责人；蓝色私人提示不进入社区看板与台账。';
    if (/设备|雷达|摄像头|呼叫|离线|在线/.test(t)) return '可接入跌倒雷达、智能摄像头、一键呼叫器三类；设备离线先按接入方式重新上电，仍未恢复再发起上门派单。';
    if (/语音|提醒|推送|播报|通知/.test(t)) return '提醒方式由家属在「老人端提醒」里设置，可选语音推送或信息推送；语音风险监测只能由老人本人在安全守护中开启。';
    if (/不接电话|联系不上|没人接|找不到|敲门|不愿开门/.test(t)) return '先联系同户登记的其他家属；必要时上门查看。若疑似人身安全风险，先拨打 110 或 120，并在工单中记录处置过程。';
  } else {
    if (/绑定|老人|家属|账号/.test(t)) return '在「绑定管理」新增老人，填写称呼与设备编号即可；一位家属可绑定多位老人，也可添加协同家属。';
    if (/预警|告警|提醒|关注|红色|黄色|蓝色/.test(t)) return '红黄蓝三级预警在「预警」里查看，点卡片可标记已关心；红色需要尽快联系老人或社区确认情况。';
    if (/设备|雷达|摄像头|手环|接入|离线|在线/.test(t)) return '在「设备接入」搜索附近设备，或按机身 CY- 开头的编号接入；手环数据在「健康监测」里查看。';
    if (/上门|派单|服务|做饭|陪诊|打扫|跑腿/.test(t)) return '在「上门派单」选类型、上门时间和时长后提交，确认安排后由服务人员上门。';
    if (/健康|心率|血氧|步数|曲线/.test(t)) return '在「健康监测」查看最近心率、血氧、步数和变化曲线。';
  }
  return HELP_FIXED_UNKNOWN;
}

var CONFIG = {
  family: {
    title: '家属客服',
    sub: '绑定、预警、语音与提醒都能问',
    welcome: '有事就问我，比如怎么绑定老人、预警怎么处理、语音怎么发。只答系统使用，不做病情判断。',
    note: '客服不会读取老人隐私数据；涉及身体不适只提示就医或拨打 120。',
    canHear: false,
    quick: ['怎么绑定老人', '预警怎么看', '设备能接哪些', '语音怎么发', '提醒怎么设置', '老人不接电话怎么办']
  },
  community: {
    title: '社区客服',
    sub: '平台操作与工单流程',
    welcome: '直接输入问题，或点下面的常见问题。平台上的事能问，上门探访、跟老人沟通、防诈骗这些也能问。',
    note: '客服不会读取任何老人隐私数据；回答可以点「听一遍」用语音念出来。',
    canHear: true,
    quick: ['工单怎么处理', '哪些信息看不到', '红色预警先做什么', '上门该看什么', '今天有多少单', '老人不愿开门怎么办']
  }
};

Component({
  properties: {
    show: { type: Boolean, value: false },
    role: { type: String, value: 'family' }
  },

  data: {
    msgs: [],
    quick: [],
    input: '',
    busy: false,
    cfg: CONFIG.family,
    fabLeft: -999,
    fabTop: -999
  },

  observers: {
    role: function (r) {
      var role = CONFIG[r] ? r : 'family';
      this.setData({ cfg: CONFIG[role], quick: CONFIG[role].quick });
    }
  },

  attached: function () {
    var role = CONFIG[this.properties.role] ? this.properties.role : 'family';
    this.setData({ cfg: CONFIG[role], quick: CONFIG[role].quick });
    this.initFabPosition();
  },

  methods: {
    initFabPosition: function () {
      var info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      var ww = info.windowWidth || 375;
      var wh = info.windowHeight || 667;
      var ball = 96 * ww / 750;
      var rightPad = 28 * ww / 750;
      var bottomPad = 120 * ww / 750;
      this._ww = ww;
      this._wh = wh;
      this._ball = ball;
      this.setData({ fabLeft: ww - rightPad - ball, fabTop: wh - bottomPad - ball });
    },

    _clamp: function (v, min, max) { return v < min ? min : (v > max ? max : v); },

    onFabStart: function (e) {
      var t = e.touches[0];
      this._sx = t.clientX;
      this._sy = t.clientY;
      this._ox = this.data.fabLeft;
      this._oy = this.data.fabTop;
      this._moved = false;
    },

    onFabMove: function (e) {
      var t = e.touches[0];
      var dx = t.clientX - this._sx;
      var dy = t.clientY - this._sy;
      if (Math.abs(dx) + Math.abs(dy) > 10) this._moved = true;
      var ball = this._ball || 96;
      var left = this._clamp(this._ox + dx, 8, this._ww - ball - 8);
      var top = this._clamp(this._oy + dy, 8, this._wh - ball - 8);
      this.setData({ fabLeft: left, fabTop: top });
    },

    onFabEnd: function () {
      // 拖动结束，保留 _moved 供随后的 tap 判断
    },

    onFabTap: function () {
      // 刚发生过拖动，忽略本次点击，避免松手后误开面板
      if (this._moved) { this._moved = false; return; }
      this.triggerEvent('open');
    },

    onInput: function (e) { this.setData({ input: e.detail.value }); },

    ask: function (q) {
      var role = CONFIG[this.properties.role] ? this.properties.role : 'family';
      var t = String(q || this.data.input || '').trim();
      if (!t) return;
      var item = { q: t, a: '' };
      var msgs = this.data.msgs.concat([item]);
      this.setData({ msgs: msgs, input: '', busy: true });
      var self = this;

      if (HELP_MEDICAL.test(t) && !HELP_SYS_WORDS.test(t)) {
        item.a = HELP_FIXED_MED;
        this.setData({ busy: false, msgs: msgs });
        return;
      }

      if (!ai.available()) {
        item.a = replyOf(role, t);
        this.setData({ busy: false, msgs: msgs });
        return;
      }

      var history = [];
      msgs.slice(-4).forEach(function (m) {
        if (m.q) history.push({ role: 'user', content: m.q });
        if (m.a) history.push({ role: 'assistant', content: m.a });
      });
      var messages = [{ role: 'system', content: systemOf(role) }].concat(history);

      ai.chat(messages, { temperature: 0.3, maxTokens: 800 })
        .then(function (res) {
          var reply = String(res.content || '').trim();
          if (reply.indexOf('120') >= 0) reply = HELP_FIXED_MED;
          if (!reply) reply = HELP_FIXED_UNKNOWN;
          item.a = reply;
          self.setData({ busy: false, msgs: msgs });
        })
        .catch(function () {
          item.a = replyOf(role, t);
          self.setData({ busy: false, msgs: msgs });
        });
    },

    pickQuick: function (e) { this.ask(e.currentTarget.dataset.q); },

    hearReply: function (e) {
      var text = e.currentTarget.dataset.a || '';
      if (!text) return;
      ai.speakText(text).catch(function () {
        wx.showToast({ title: '语音播报需在在线环境使用', icon: 'none' });
      });
    },

    close: function () { this.triggerEvent('close'); },

    noop: function () {}
  }
});
