// 本地数据与会话管理：对应 H5 的 DB / S / localStorage
var seed = require('./seed.js');
var api = require('./api.js');

var DB_KEY = 'cy_guard_v06';
var SESSION_KEY = 'cg_session';

var ARRAYS = [
  'accounts', 'seniors', 'alerts', 'reminders', 'diets', 'frauds',
  'authTrail', 'wearables', 'vitals', 'devices', 'deviceEvents',
  'dispatches', 'feedbacks', 'meds'
];

/* 派单服务类型与价格（对应 H5 DIS_TYPES / DIS_PRICE） */
var DIS_TYPES = [
  { k: '上门陪诊', icon: '🚑', desc: '复诊取药', base: 89, hourly: true },
  { k: '上门做饭', icon: '🍱', desc: '两菜一汤', base: 98, hourly: true },
  { k: '家政保洁', icon: '🧹', desc: '厨房卫浴', base: 135, hourly: true },
  { k: '助浴理发', icon: '🛁', desc: '助浴理发', base: 120, hourly: true },
  { k: '代办跑腿', icon: '🏃', desc: '代买代取', base: 30, hourly: false }
];

var DEVICE_TYPES = {
  radar: { name: '毫米波跌倒雷达', source: '跌倒雷达', desc: '不拍画面，靠无线电波识别跌倒、久未活动' },
  camera: { name: '智能摄像头', source: '智能摄像头', desc: '只上报跌倒、久未活动事件，不保存画面' },
  sos: { name: '一键呼叫器', source: '一键呼叫', desc: '按下按钮或拉绳，立即呼叫家属' },
  band: { name: '智能手环', source: '智能手环', desc: '佩戴监测心率、血氧、步数与睡眠，异常及时提醒' },
  watch: { name: '智能手表', source: '智能手表', desc: '佩戴监测心率、血氧、定位与紧急呼叫' },
  speaker: { name: '守护音箱', source: '守护音箱', desc: '语音呼叫与日常陪伴，识别跌倒、久呼不应' },
  phone: { name: '智能话机', source: '智能话机', desc: '拦截疑似诈骗推销来电，记录通话风险' },
  door: { name: '门磁传感器', source: '门磁传感器', desc: '监测房门开关，长时间未开门及时提醒' }
};

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function nowStr() {
  var d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function ensureWearables(db) {
  if (!Array.isArray(db.wearables)) db.wearables = [];
  if (!Array.isArray(db.vitals)) db.vitals = [];
  db.seniors.forEach(function (s, i) {
    var hit = db.wearables.some(function (x) { return x.seniorId === s.id; });
    if (hit) return;
    var w = {
      seniorId: s.id,
      model: '常青手环 W2',
      sn: 'CY-W2-' + (1001 + i),
      connected: true,
      wearing: true,
      battery: 58 + ((i * 9) % 32),
      hr: 74 + i * 4,
      spo2: 97,
      steps: 2200 + i * 700,
      sleep: 6.8,
      lastSync: nowStr()
    };
    db.wearables.push(w);
    db.vitals.push({ seniorId: s.id, time: nowStr(), hr: w.hr, spo2: w.spo2 });
  });
}

// 生成当天每 30 分钟一条的心率历史（正弦波动 + 几个异常点），对应 H5 ensureVitalsHistory
function ensureVitalsHistory(db) {
  if (!Array.isArray(db.vitals)) db.vitals = [];
  db.seniors.forEach(function (s) {
    var mine = db.vitals.filter(function (v) { return v.seniorId === s.id; });
    if (mine.length >= 20) return;
    db.vitals = db.vitals.filter(function (v) { return v.seniorId !== s.id; });
    var w = wearableOf(db, s.id);
    var base = w && w.hr ? w.hr : 74;
    var now = new Date();
    var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0).getTime();
    var out = [];
    var slot = 0;
    while (slot < 48) {
      var t = new Date(dayStart + slot * 30 * 60000);
      if (t.getTime() > now.getTime()) break;
      var hour = t.getHours() + t.getMinutes() / 60;
      var wave = Math.sin(((hour - 4) / 24) * Math.PI * 2) * 7;
      var jitter = (slot * 7) % 5 - 2;
      var hr = Math.round(base + wave + jitter);
      if (hour < 6) hr -= 5;
      if (hour >= 22) hr -= 3;
      if (slot === 15) hr = 122;
      if (slot === 22) hr = 148;
      if (slot === 29) hr = 57;
      if (slot === 6) hr = 53;
      out.push({
        seniorId: s.id,
        time: t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()) + ' ' + pad(t.getHours()) + ':' + pad(t.getMinutes()),
        hr: hr,
        spo2: hr >= 100 ? 94 : 96 + (slot % 3)
      });
      slot++;
    }
    db.vitals = db.vitals.concat(out);
  });
  db.vitals.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
}

function ensureDevices(db) {
  if (!Array.isArray(db.devices)) db.devices = [];
  if (!Array.isArray(db.deviceEvents)) db.deviceEvents = [];
  db.seniors.forEach(function (s, i) {
    ['radar', 'camera', 'sos'].forEach(function (type, k) {
      var has = db.devices.some(function (d) { return d.seniorId === s.id && d.type === type; });
      if (has) return;
      db.devices.push({
        id: 'DEV-' + s.id + '-' + type,
        seniorId: s.id,
        type: type,
        name: DEVICE_TYPES[type].name,
        sn: 'CY-' + type.toUpperCase() + '-' + (3001 + i * 3 + k),
        online: true,
        battery: type === 'sos' ? 88 : null,
        lastReport: nowStr(),
        lastText: '设备在线，未上报异常',
        createdAt: nowStr()
      });
    });
  });
}

function loadDB() {
  var db = null;
  try { db = wx.getStorageSync(DB_KEY) || null; } catch (e) { db = null; }
  if (!db || !db.accounts || !db.seniors || !db.alerts) {
    db = seed.getSeed();
  }
  ARRAYS.forEach(function (k) {
    if (!Array.isArray(db[k])) db[k] = [];
  });
  if (!db.settings || typeof db.settings !== 'object') db.settings = { seniorNotify: 'message' };
  if (!db.guard || typeof db.guard !== 'object') db.guard = {};
  if (!db.meds.length) db.meds = seed.getSeed().meds;
  ensureWearables(db);
  ensureVitalsHistory(db);
  ensureDevices(db);
  saveDB(db);
  return db;
}

function saveDB(db) {
  try { wx.setStorageSync(DB_KEY, db); } catch (e) {}
  // 异步回存后端；后端不可用时不阻断本地使用
  api.request('/api/db', 'POST', db).catch(function () {});
}

// 从后端拉取全量数据：成功则覆盖本地缓存并回调 db；失败回调 null（保留本地离线数据）
function pullFromServer(cb) {
  api.request('/api/db', 'GET').then(function (db) {
    if (db && Array.isArray(db.seniors)) {
      try { wx.setStorageSync(DB_KEY, db); } catch (e) {}
      cb && cb(db);
    } else {
      cb && cb(null);
    }
  }).catch(function () { cb && cb(null); });
}

/* ---------- 会话 ---------- */
function getSession() {
  try { return wx.getStorageSync(SESSION_KEY) || null; } catch (e) { return null; }
}

function setSession(s) {
  try { wx.setStorageSync(SESSION_KEY, s); } catch (e) {}
}

function clearSession() {
  try { wx.removeStorageSync(SESSION_KEY); } catch (e) {}
}

/* ---------- 查询辅助 ---------- */
function curAccount(db, phone) {
  for (var i = 0; i < db.accounts.length; i++) {
    if (db.accounts[i].phone === phone) return db.accounts[i];
  }
  return null;
}

function seniorById(db, id) {
  for (var i = 0; i < db.seniors.length; i++) {
    if (db.seniors[i].id === id) return db.seniors[i];
  }
  return null;
}

function curSenior(db, session) {
  var acc = curAccount(db, session.phone);
  if (!acc) return null;
  var i;
  for (i = 0; i < db.seniors.length; i++) {
    if (db.seniors[i].id === session.seniorId && acc.seniorIds.indexOf(db.seniors[i].id) >= 0) {
      return db.seniors[i];
    }
  }
  for (i = 0; i < db.seniors.length; i++) {
    if (acc.seniorIds.indexOf(db.seniors[i].id) >= 0) return db.seniors[i];
  }
  return null;
}

function seniorName(db, id) { var s = seniorById(db, id); return s ? s.name : '—'; }

// 老人端当前登录老人：默认第一位，或按会话设备号匹配
function seniorSelf(db, session) {
  var target = db.seniors[0] || null;
  db.seniors.forEach(function (x) {
    if (session.device && String(x.device).toUpperCase() === session.device.toUpperCase()) target = x;
  });
  return target;
}
function seniorDevice(db, id) { var s = seniorById(db, id); return s ? s.device : 'MOCK-A01'; }
function seniorCommunity(db, id) { var s = seniorById(db, id); return s ? s.community : 'C-01'; }

function alertsOf(db, id) { return db.alerts.filter(function (a) { return a.seniorId === id; }); }

function isClosed(a) {
  return a.status === '已闭合' || a.status === '已关心' || a.status === '已关闭';
}

// 社区可见：蓝色私人提示不流转社区
function communityAlerts(db) { return db.alerts.filter(function (a) { return a.level !== 'blue'; }); }

function wearableOf(db, id) {
  var w = null;
  db.wearables.forEach(function (x) { if (x.seniorId === id) w = x; });
  return w;
}

function vitalsOf(db, id) { return db.vitals.filter(function (v) { return v.seniorId === id; }).slice(-60); }

function devicesOf(db, sid) { return db.devices.filter(function (d) { return d.seniorId === sid; }); }

function guardFamsOf(db, sid) {
  return db.accounts.filter(function (a) { return a.seniorIds && a.seniorIds.indexOf(sid) >= 0; });
}

function guardOf(db, sid) {
  if (!db.guard || typeof db.guard !== 'object') db.guard = {};
  var g = db.guard[sid];
  if (!g || typeof g !== 'object') {
    g = { voiceOn: false, agreedAt: '', receivers: guardFamsOf(db, sid).map(function (a) { return a.phone; }) };
    db.guard[sid] = g;
  }
  if (!Array.isArray(g.receivers)) g.receivers = [];
  if (g.voiceOn !== true) g.voiceOn = false;
  return g;
}

function disOf(db, id) { return db.dispatches.filter(function (x) { return x.seniorId === id; }); }
function medsOf(db, id) { return db.meds.filter(function (x) { return x.seniorId === id; }); }
function remindersOf(db, id) { return db.reminders.filter(function (x) { return x.seniorId === id; }); }
function dietsOf(db, id) { return db.diets.filter(function (x) { return x.seniorId === id; }); }
function fraudsOf(db, id) { return db.frauds.filter(function (x) { return x.seniorId === id; }); }

/* ---------- 派单费用 ---------- */
function disHours(dur) {
  if (dur === '半天') return 4;
  var n = parseFloat(String(dur || ''));
  return isNaN(n) ? 1 : n;
}

function disFee(type, dur) {
  var t = null;
  DIS_TYPES.forEach(function (x) { if (x.k === type) t = x; });
  var p = t || { base: 49, hourly: true };
  return p.hourly ? Math.round(p.base * disHours(dur)) : p.base;
}

function disFeeOf(x) {
  return typeof x.fee === 'number' ? x.fee : disFee(x.type, x.dur);
}

function disPaid(x) { return x.payStatus !== '待结账'; }
function disYuan(n) { return '¥' + n; }

/* ---------- 提醒方式 ---------- */
function notifyMode(db) { return db.settings.seniorNotify || 'message'; }
function setNotifyMode(db, mode) { db.settings.seniorNotify = mode; saveDB(db); }

/* ---------- AI 周报（本地汇总，对应 H5 aiWeekly） ---------- */
function aiWeekly(db, s) {
  var list = alertsOf(db, s.id);
  var red = list.filter(function (a) { return a.level === 'red'; }).length;
  var yellow = list.filter(function (a) { return a.level === 'yellow'; }).length;
  var blue = list.filter(function (a) { return a.level === 'blue'; }).length;
  var diets = dietsOf(db, s.id);
  var taken = diets.filter(function (d) { return d.medicine === '已按时服药'; }).length;
  var grade = red ? '需要关注' : yellow > 1 ? '基本平稳' : '平稳';
  var paras = [
    '本周' + s.name + '共记录 ' + list.length + ' 条风险事件：红色 ' + red + ' 条、黄色 ' + yellow + ' 条、蓝色私人提示 ' + blue + ' 条；蓝色事件按隐私约定不流转社区。',
    diets.length
      ? '饮食与服药共 ' + diets.length + ' 条记录，其中 ' + taken + ' 餐已确认按时服药；' +
        (taken === diets.length ? '依从性良好，可保持现有提醒节奏。' : '仍有餐次未确认，建议在固定作息后补一次提醒。')
      : '本周暂无饮食与服药记录，建议家属在早饭后补录一次，便于研判。'
  ];
  var sug = [];
  if (red) sug.push('红色事件处置后 24 小时内回访一次，确认老人状态稳定。');
  if (taken < diets.length) sug.push('把服药提醒改到早饭后这类固定节点，减少忘记服药。');
  if (s.wake === '未起床') sug.push('老人当前标记为未起床，上午加一次电话确认更稳妥。');
  if (!sug.length) sug.push('保持现有提醒节奏，每天固定一次电话沟通即可。');
  return {
    grade: grade,
    paras: paras,
    sug: sug,
    stats: { total: list.length, red: red, yellow: yellow, blue: blue, diets: diets.length, taken: taken }
  };
}

module.exports = {
  nowStr: nowStr,
  loadDB: loadDB,
  saveDB: saveDB,
  pullFromServer: pullFromServer,
  getSession: getSession,
  setSession: setSession,
  clearSession: clearSession,
  curAccount: curAccount,
  curSenior: curSenior,
  seniorSelf: seniorSelf,
  seniorById: seniorById,
  seniorName: seniorName,
  seniorDevice: seniorDevice,
  seniorCommunity: seniorCommunity,
  alertsOf: alertsOf,
  isClosed: isClosed,
  communityAlerts: communityAlerts,
  wearableOf: wearableOf,
  vitalsOf: vitalsOf,
  devicesOf: devicesOf,
  guardFamsOf: guardFamsOf,
  guardOf: guardOf,
  disOf: disOf,
  medsOf: medsOf,
  remindersOf: remindersOf,
  dietsOf: dietsOf,
  fraudsOf: fraudsOf,
  disFee: disFee,
  disFeeOf: disFeeOf,
  disPaid: disPaid,
  disYuan: disYuan,
  notifyMode: notifyMode,
  setNotifyMode: setNotifyMode,
  aiWeekly: aiWeekly,
  DIS_TYPES: DIS_TYPES,
  DEVICE_TYPES: DEVICE_TYPES
};
