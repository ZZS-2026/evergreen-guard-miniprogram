var app = getApp();
var store = require('../../utils/store.js');

var RELS = ['主家属', '协同家属', '只读家属'];

function nextId(db) {
  var max = 0;
  db.seniors.forEach(function (s) {
    var n = parseInt(String(s.id).replace('E-', ''), 10);
    if (!isNaN(n) && n > max) max = n;
  });
  return 'E-' + String(max + 1).padStart(4, '0');
}

Page({
  data: {
    phone: '', pwd: '', pwd2: '', fname: '', sname: '', dev: '',
    rels: RELS, rel: RELS[0],
    err: ''
  },

  onPhone: function (e) { this.setData({ phone: e.detail.value }); },
  onPwd: function (e) { this.setData({ pwd: e.detail.value }); },
  onPwd2: function (e) { this.setData({ pwd2: e.detail.value }); },
  onFname: function (e) { this.setData({ fname: e.detail.value }); },
  onSname: function (e) { this.setData({ sname: e.detail.value }); },
  onDev: function (e) { this.setData({ dev: e.detail.value }); },
  onRel: function (e) { this.setData({ rel: RELS[e.detail.value] }); },

  submit: function () {
    var db = app.getDB();
    var phone = String(this.data.phone || '').trim();
    var pwd = this.data.pwd;
    var pwd2 = this.data.pwd2;
    var fname = String(this.data.fname || '').trim();
    var sname = String(this.data.sname || '').trim();
    var dev = String(this.data.dev || '').trim();

    if (!/^1\d{10}$/.test(phone)) { this.setData({ err: '请输入 11 位手机号' }); return; }
    if (db.accounts.some(function (a) { return a.phone === phone; })) { this.setData({ err: '该手机号已注册，请直接登录' }); return; }
    if (pwd.length < 6) { this.setData({ err: '密码至少 6 位' }); return; }
    if (pwd !== pwd2) { this.setData({ err: '两次输入的密码不一致' }); return; }
    if (!fname) { this.setData({ err: '请填写家属称呼' }); return; }
    if (!sname) { this.setData({ err: '请填写老人称呼' }); return; }
    if (!dev) { this.setData({ err: '请填写老人设备编号' }); return; }

    var id = nextId(db);
    db.seniors.push({
      id: id, name: sname, device: dev.toUpperCase(),
      address: '常青里（注册自动生成）', community: 'C-01',
      wake: '未起床', authorized: false, seq: parseInt(id.replace('E-', ''), 10)
    });
    db.accounts.push({
      phone: phone, password: pwd, familyName: fname, relation: this.data.rel, seniorIds: [id]
    });
    db.authTrail.unshift({
      id: 'AU-' + Date.now(),
      time: store.nowStr(),
      actor: '家属 ' + phone,
      target: sname + ' ' + id,
      action: '注册并绑定老人（默认关闭向社区授权）'
    });
    store.saveDB(db);

    wx.showToast({ title: '注册成功，请登录', icon: 'success' });
    setTimeout(function () { wx.redirectTo({ url: '/pages/login/login' }); }, 600);
  },

  back: function () { wx.navigateBack({ delta: 1 }); }
});
