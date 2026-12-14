var app = getApp();
var store = require('../../utils/store.js');
var seed = require('../../utils/seed.js');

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

    var ok = false;
    var phone = null;
    var code = null;
    var staffName = null;

    if (end === 'family') {
      var v1 = this.data.famPhone.trim();
      var v2 = this.data.famPwd;
      db.accounts.forEach(function (a) {
        if (a.phone === v1 && a.password === v2) { ok = true; phone = a.phone; }
      });
    } else {
      var c1 = this.data.comCode.trim();
      var c2 = this.data.comPwd;
      seed.STAFF.forEach(function (x) {
        if (x.code.toUpperCase() === c1.toUpperCase() && x.pwd === c2) {
          ok = true; code = x.code; staffName = x.name;
        }
      });
    }

    if (!ok) {
      this.setData({ errMsg: end === 'community' ? '工号或密码不正确' : '手机号或密码不正确' });
      return;
    }

    if (end === 'family') {
      var acc = store.curAccount(db, phone);
      store.setSession({
        end: 'family',
        phone: phone,
        seniorId: acc.seniorIds[0] || null,
        device: null,
        code: null,
        staffName: null
      });
      wx.switchTab({ url: '/pages/family/home/home' });
    } else {
      store.setSession({ end: 'community', phone: null, seniorId: null, device: null, code: code, staffName: staffName });
      wx.redirectTo({ url: '/pages/community/board/board' });
    }
  },

  goRegister: function () {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});
