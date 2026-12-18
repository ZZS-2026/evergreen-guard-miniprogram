var app = getApp();
var store = require('../../utils/store.js');
var seed = require('../../utils/seed.js');
var api = require('../../utils/api.js');

var CAP_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function genCap() {
  var s = '';
  for (var i = 0; i < 4; i++) s += CAP_CHARS.charAt(Math.floor(Math.random() * CAP_CHARS.length));
  return s;
}

Page({
  data: {
    loginEnd: 'family',
    famPhone: '',
    famPwd: '',
    famCap: '',
    comCode: '',
    comPwd: '',
    comCap: '',
    capCode: '',
    errMsg: '',
    seniorName: ''
  },

  onLoad: function () {
    var db = app.getDB();
    var name = db.seniors.length ? db.seniors[0].name : '';
    this.setData({ capCode: genCap(), seniorName: name });
  },

  pickEnd: function (e) {
    this.setData({ loginEnd: e.currentTarget.dataset.end, errMsg: '' });
  },

  refreshCap: function () {
    this.setData({ capCode: genCap(), errMsg: '' });
  },

  onInput: function (e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value });
  },

  doLogin: function () {
    var end = this.data.loginEnd;
    var db = app.getDB();

    // 老人端：免密一键进入
    if (end === 'senior') {
      var target = db.seniors[0];
      if (!target) {
        wx.showToast({ title: '设备尚未绑定老人，请让家属先绑定', icon: 'none' });
        return;
      }
      store.setSession({ end: 'senior', phone: null, seniorId: null, device: target.device, code: null, staffName: null });
      wx.redirectTo({ url: '/pages/senior/home/home' });
      return;
    }

    // 图形验证码校验
    var capField = end === 'community' ? 'comCap' : 'famCap';
    var capTyped = String(this.data[capField] || '').trim().toUpperCase();
    if (capTyped !== this.data.capCode) {
      this.setData({ errMsg: capTyped ? '验证码不正确' : '请输入图形验证码' });
      return;
    }

    var body = end === 'community'
      ? { role: 'community', code: this.data.comCode.trim(), password: this.data.comPwd }
      : { role: 'family', phone: this.data.famPhone.trim(), password: this.data.famPwd };

    var self = this;
    api.request('/api/login', 'POST', body).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.message) || '登录失败');
      store.setSession(res.session);
      if (end === 'family') {
        wx.switchTab({ url: '/pages/family/home/home' });
      } else {
        wx.redirectTo({ url: '/pages/community/board/board' });
      }
    }).catch(function (e) {
      self.setData({ errMsg: (e && e.message) || '登录失败' });
    });
  },

  goRegister: function () {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});
