var app = getApp();
var store = require('../../../utils/store.js');
var ai = require('../../../utils/ai.js');

var QUICK = ['我不舒服', '我忘记吃药了', '我有点害怕', '我睡不着', '我想家人了'];

// 陪伴助手系统提示（对齐 H5 AI_SYSTEM）：短、口语、温柔，不诊断，不轻易提 120。
var AI_SYSTEM =
  '你是一位面向独居老人的中文陪伴助手，说话短、口语、温柔，最多 60 个字，不用专业术语。' +
  '你只做安抚和陪伴，绝不做看病诊断，也不替老人下结论。' +
  '【非常重要】不要动不动就让老人打 120。绝大多数情况（害怕、孤单、睡不着、想家人、忘了吃药、有点不舒服、聊天）都【不要】提 120，' +
  '只要温柔安抚、陪老人说说话、或建议“需要的话联系一下家人/儿女”即可。' +
  '只有当老人明确说出危及生命的急症（剧烈胸痛、完全喘不上气、摔倒受伤、大量出血、意识模糊、全身动不了）时，才在话里提醒打 120。' +
  '必须只输出 JSON：{"reply":"给老人听的话","level":"blue|yellow|red"}。' +
  'level 规则：只有危及生命的急症才是 red（此时才提 120）；害怕、难受、睡不着、想家人、忘吃药等是 yellow（不提 120）；聊天、打招呼、日常是 blue（不提 120）。' +
  '老人问这个系统怎么用、按钮在哪、听不到声音怎么办时，用一两句大白话直接告诉他点哪里，不要说功能找不到。';

// 本地规则兜底（在线不可用或调用失败时使用）
function replyOf(q) {
  var t = String(q || '');
  if (/不舒服|难受|痛|晕|胸闷|喘|疼/.test(t)) {
    return '您先坐下或躺下休息，慢慢呼吸。如果情况比较急、一直不缓解，先拨打 120，同时让家属尽快过来。我会帮您把情况告诉家里人。';
  }
  if (/忘|忘记|吃药|药/.test(t)) {
    return '对照药盒上的用量和家里人跟您说的时间再确认一下。记不准的时候先给家属打个电话，不要凭感觉多吃，也不要补吃漏下的那份。';
  }
  if (/害怕|担心|紧张|孤单|怕/.test(t)) {
    return '别紧张，家人很快会联系您。您可以先打开电视、听听收音机，身边放一杯温水；要是一直觉得不安，就给家里人打个电话，我在这儿陪着您说说话。';
  }
  if (/睡不着|失眠|睡不好|失眠/.test(t)) {
    return '先把灯调暗、安静躺着，别一直看手机。白天适当走动、晒太阳；如果很长时间都睡不好、白天精神差，让家属陪您到医院看看。';
  }
  if (/想家人|想念|想孩子|想家/.test(t)) {
    return '您马上可以给家里人打个电话，听听声音也会安心一些。我陪着您，您慢慢说，想说什么都可以。';
  }
  return '这个问题请联系家属或管理员。';
}

Page({
  data: {
    asked: '',
    reply: '',
    level: 'blue',
    busy: false,
    input: '',
    quick: QUICK,
    recording: false
  },

  onLoad: function () {
    var self = this;
    var rm = wx.getRecorderManager();
    this.recorder = rm;
    this.pcmFrames = [];
    this.stopPath = '';
    rm.onFrameRecorded(function (res) {
      if (res && res.frameBuffer) {
        self.pcmFrames.push(res.frameBuffer);
        console.log('[rec] frame bytes=', res.frameBuffer.byteLength);
      }
    });
    rm.onStop(function (res) {
      // 记录停止回调里的临时文件，供帧回退使用；稍等最后一帧回调到齐再拼接识别
      if (res && res.tempFilePath) self.stopPath = res.tempFilePath;
      console.log('[rec] onStop, tempFilePath=', self.stopPath, 'frames=', self.pcmFrames.length);
      setTimeout(function () { self.onRecorded(); }, 280);
    });
    rm.onError(function (err) {
      self.setData({ recording: false });
      var msg = (err && (err.errMsg || err.message)) || '录音失败，请重试';
      wx.showToast({ title: msg, icon: 'none' });
    });
  },

  onShow: function () {
    var session = app.getSession();
    if (!session || session.end !== 'senior') {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
  },

  onHide: function () { ai.stopSpeak(); },
  onUnload: function () { ai.stopSpeak(); },

  onInput: function (e) { this.setData({ input: e.detail.value }); },

  ask: function (q) {
    var t = String(q || this.data.input || '').trim();
    if (!t) { wx.showToast({ title: '说一句您的情况', icon: 'none' }); return; }
    this.setData({ busy: true, reply: '', asked: t });
    var self = this;

    // 未配置在线后端：直接走本地兜底
    if (!ai.available()) {
      setTimeout(function () {
        self.setData({ busy: false, reply: replyOf(t), level: ai.localLevel(t), input: '' });
      }, 260);
      return;
    }

    var messages = [
      { role: 'system', content: AI_SYSTEM },
      { role: 'user', content: t }
    ];
    ai.chat(messages, { temperature: 0.7, maxTokens: 1000 })
      .then(function (res) {
        var r = ai.parseCompanion(res.content, t);
        self.setData({ busy: false, reply: r.text, level: r.level, input: '' });
        self.speakReply(r.text);
      })
      .catch(function () {
        self.setData({ busy: false, reply: replyOf(t), level: ai.localLevel(t), input: '' });
      });
  },

  pickQuick: function (e) { this.ask(e.currentTarget.dataset.text); },

  // 语音播报：在线 TTS 不可用时仅提示，不伪造声音
  speakReply: function (text) {
    ai.speakText(text).catch(function () {
      wx.showToast({ title: '语音播报需在在线环境使用', icon: 'none' });
    });
  },

  // 按住说话：先查/申请录音权限，再录音 -> ASR 识别 -> 回填到输入框
  startRecord: function () {
    if (!ai.available()) { wx.showToast({ title: '在线语音暂不可用，请打字', icon: 'none' }); return; }
    var self = this;
    wx.getSetting({
      success: function (res) {
        var auth = res.authSetting['scope.record'];
        if (auth === false) {
          wx.showModal({
            title: '需要录音权限',
            content: '请在设置里允许使用麦克风后再按住说话',
            confirmText: '去设置',
            success: function (r) { if (r.confirm) wx.openSetting(); }
          });
          return;
        }
        var begin = function () { self.beginRecord(); };
        if (auth === undefined) {
          wx.authorize({
            scope: 'scope.record',
            success: begin,
            fail: function () { wx.showToast({ title: '录音权限未开启', icon: 'none' }); }
          });
        } else {
          begin();
        }
      },
      fail: function () { self.beginRecord(); }
    });
  },

  beginRecord: function () {
    this.pcmFrames = [];
    this.stopPath = '';
    this.setData({ recording: true });
    this.recorder.start({
      duration: 10000,
      format: 'PCM',
      sampleRate: 16000,
      numberOfChannels: 1,
      encodeBitRate: 24000,
      frameSize: 1,
      audioMode: 'voiceRecognition'
    });
  },

  stopRecord: function () {
    this.setData({ recording: false });
    if (this.recorder) this.recorder.stop();
  },

  onRecorded: function () {
    var self = this;
    var frames = this.pcmFrames || [];
    var total = 0;
    frames.forEach(function (f) { total += f.byteLength; });

    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    var cuid = s ? String(s.device || '').slice(0, 60) : 'senior-app';

    // 优先用累积的 PCM 帧；机型不回传帧时，回退停止回调里的临时文件路径
    var audioInput;
    if (frames.length > 0 && total >= 1600) {
      var buf = new ArrayBuffer(total);
      var view = new Uint8Array(buf);
      var off = 0;
      frames.forEach(function (f) { view.set(new Uint8Array(f), off); off += f.byteLength; });
      audioInput = buf;
      console.log('[rec] 拼接帧：', frames.length, '帧，', total, '字节');
    } else if (this.stopPath) {
      audioInput = this.stopPath;
      console.log('[rec] 帧回退到临时文件:', this.stopPath);
    } else {
      wx.showToast({ title: frames.length === 0 ? '没录到声音，检查麦克风权限' : '录音太短，请靠近再说一次', icon: 'none' });
      return;
    }

    ai.recognize(audioInput, cuid)
      .then(function (text) {
        text = String(text || '').trim();
        if (!text) {
          wx.showToast({ title: '没听清，请再说一次', icon: 'none' });
          return;
        }
        // 识别成功后自动发问，无需再点发送
        self.ask(text);
      })
      .catch(function (err) {
        var msg = (err && err.message) ? err.message : '没听清，请再说一次';
        if (msg === 'offline') {
          msg = '未配置在线密钥，请先在设置填写';
        } else if (err && (err.code === 'network' || /domain|fail|socket|断开|连接失败/i.test(msg))) {
          msg = '语音连不上：请检查网络，并在小程序后台把 tokens.xf-yun.com 加入 wss 合法域名';
        } else if (err && err.code === 'timeout') {
          msg = '识别超时，靠近手机再说一次';
        }
        wx.showToast({ title: msg, icon: 'none', duration: 2600 });
      });
  },

  notify: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    if (!s || !this.data.asked) return;
    var level = this.data.level === 'red' ? 'red' : 'yellow';
    var asked = this.data.asked;
    var self = this;

    var pushAlert = function (summary) {
      db.alerts.unshift({
        id: 'EV-' + Date.now(),
        time: store.nowStr(),
        source: 'AI 小助手',
        level: level,
        seniorId: s.id,
        type: '语音求助',
        summary: summary || ('老人有一条语音求助：' + asked),
        summaryBy: summary ? 'AI 摘要' : '原话',
        action: level === 'red' ? '立即电话回电并上门确认' : '尽快电话回电确认',
        status: '待处理',
        handler: '—',
        createdAt: store.nowStr(),
        notes: []
      });
      store.saveDB(db);
      wx.showToast({ title: '已经告诉家人了', icon: 'success' });
    };

    // 在线可用时用模型浓缩成一句家属看得懂的摘要；失败回退原话
    ai.summarizeAlert(asked).then(function (sum) {
      pushAlert(sum);
    }).catch(function () {
      pushAlert('');
    });
  },

  remind: function () {
    var db = app.getDB();
    var session = app.getSession();
    var s = store.seniorSelf(db, session);
    if (!s || !this.data.asked) return;
    var d = new Date(Date.now() + 30 * 60000);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    db.reminders.unshift({
      id: 'RM-' + Date.now(),
      seniorId: s.id,
      time: '今天 ' + pad(d.getHours()) + ':' + pad(d.getMinutes()),
      content: '小助手记下：' + this.data.asked,
      status: '待提醒'
    });
    store.saveDB(db);
    wx.showToast({ title: '记下了，到点提醒您', icon: 'success' });
  },

  goBack: function () {
    var pages = getCurrentPages();
    if (pages.length > 1) { wx.navigateBack(); }
    else { wx.redirectTo({ url: '/pages/senior/home/home' }); }
  }
});
