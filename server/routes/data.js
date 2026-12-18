// ============================================================
// 业务数据接口：登录校验、全量数据读取 / 保存（JSON 文件落库）
// 角色：family 家属（手机号+密码）、community 社区（工号+密码）、senior 老人（免密）。
// ============================================================
var dbStore = require('../db.js');
var cfg = require('../config.js');

async function login(body) {
  var db = await dbStore.load();
  var role = body.role;

  if (role === 'senior') {
    var s0 = db.seniors[0];
    if (!s0) throw { status: 400, message: '设备尚未绑定老人' };
    return {
      ok: true,
      session: { end: 'senior', phone: null, seniorId: null, device: s0.device, code: null, staffName: null }
    };
  }

  if (role === 'community') {
    var code = String(body.code || '').trim();
    var pwd = String(body.password || '');
    var staff = cfg.SEED.STAFF.filter(function (x) {
      return x.code.toUpperCase() === code.toUpperCase() && x.pwd === pwd;
    })[0];
    if (!staff) throw { status: 401, message: '工号或密码不正确' };
    return {
      ok: true,
      session: { end: 'community', phone: null, seniorId: null, device: null, code: staff.code, staffName: staff.name }
    };
  }

  // family 家属
  var phone = String(body.phone || '').trim();
  var fpwd = String(body.password || '');
  var acc = db.accounts.filter(function (a) { return a.phone === phone && a.password === fpwd; })[0];
  if (!acc) throw { status: 401, message: '手机号或密码不正确' };
  return {
    ok: true,
    session: { end: 'family', phone: acc.phone, seniorId: acc.seniorIds[0] || null, device: null, code: null, staffName: null }
  };
}

async function getDb() {
  return await dbStore.load();
}

async function saveDb(body) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.seniors)) {
    throw { status: 400, message: '数据格式不正确' };
  }
  await dbStore.save(body);
  return { ok: true, mode: dbStore.status().mode };
}

module.exports = { login: login, getDb: getDb, saveDb: saveDb };
