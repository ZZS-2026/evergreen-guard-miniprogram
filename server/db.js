// ============================================================
// 数据存储：MySQL（库 everguard）+ JSON 文件兜底
// 对外契约不变：load() 返回一整包业务数据对象，save(obj) 整包覆盖写。
// 内部实现：
//   1) 每个集合一张表，真实业务字段做成独立列（方便在 Navicat / SQL 里直接看和查）；
//   2) 每行同时保存一份 payload JSON（整条原始记录），保证字段不丢、契约绝对一致；
//   3) settings / guard 这类"全局对象"存在 sys_kv 表；
//   4) 首次启动：若库里是空的，先把 server/data/db.json 导入并改名 .migrated，否则写入种子；
//   5) MySQL 不可用（没装 / 没权限 / 没依赖）时自动回退 JSON 文件模式，保证演示不挂。
// ============================================================
var fs = require('fs');
var path = require('path');
var cfg = require('./config.js');

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function nowStr() {
  var d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// ---------- 集合定义：table 表名、cols 列（其余字段进 payload JSON）----------
// 说明：列类型只影响"能直接在库里看到"，不参与业务逻辑；payload 才是取值来源。
var COLLECTIONS = [
  {
    key: 'accounts', table: 'accounts',
    cols: {
      phone: 'varchar(32)', password: 'varchar(64)', familyName: 'varchar(64)',
      relation: 'varchar(32)', seniorIds: 'json'
    }
  },
  {
    key: 'seniors', table: 'seniors',
    cols: {
      id: 'varchar(32)', name: 'varchar(64)', device: 'varchar(64)', address: 'varchar(128)',
      community: 'varchar(32)', wake: 'varchar(32)', authorized: 'tinyint(1)', seq: 'int'
    }
  },
  {
    key: 'alerts', table: 'alerts',
    cols: {
      id: 'varchar(64)', time: 'varchar(32)', source: 'varchar(64)', level: 'varchar(16)',
      seniorId: 'varchar(32)', type: 'varchar(32)', summary: 'varchar(255)', summaryBy: 'varchar(64)',
      action: 'varchar(255)', status: 'varchar(16)', handler: 'varchar(64)',
      createdAt: 'varchar(32)', notes: 'json'
    }
  },
  {
    key: 'reminders', table: 'reminders',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', time: 'varchar(32)',
      content: 'varchar(255)', status: 'varchar(16)'
    }
  },
  {
    key: 'diets', table: 'diets',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', meal: 'varchar(32)', food: 'varchar(255)',
      medicine: 'varchar(64)', appetite: 'varchar(32)', source: 'varchar(64)', time: 'varchar(32)'
    }
  },
  {
    key: 'frauds', table: 'frauds',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', time: 'varchar(32)', level: 'varchar(16)',
      title: 'varchar(128)', detail: 'varchar(255)', status: 'varchar(32)', channel: 'varchar(64)'
    }
  },
  {
    key: 'authTrail', table: 'auth_trail',
    cols: {
      id: 'varchar(64)', time: 'varchar(32)', actor: 'varchar(64)',
      target: 'varchar(64)', action: 'varchar(255)'
    }
  },
  {
    key: 'wearables', table: 'wearables',
    cols: {
      seniorId: 'varchar(32)', model: 'varchar(64)', sn: 'varchar(64)', connected: 'tinyint(1)',
      wearing: 'tinyint(1)', battery: 'int', hr: 'int', spo2: 'int', steps: 'int',
      sleep: 'double', lastSync: 'varchar(32)'
    }
  },
  {
    key: 'vitals', table: 'vitals',
    cols: { seniorId: 'varchar(32)', time: 'varchar(32)', hr: 'int', spo2: 'int' }
  },
  {
    key: 'devices', table: 'devices',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', type: 'varchar(32)', name: 'varchar(64)',
      sn: 'varchar(64)', online: 'tinyint(1)', battery: 'int', lastReport: 'varchar(32)',
      lastText: 'varchar(255)', createdAt: 'varchar(32)'
    }
  },
  {
    key: 'dispatches', table: 'dispatches',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', type: 'varchar(32)', date: 'varchar(16)',
      time: 'varchar(16)', dur: 'varchar(16)', note: 'varchar(255)', status: 'varchar(32)',
      worker: 'varchar(64)', source: 'varchar(32)', payStatus: 'varchar(32)', fee: 'double',
      createdAt: 'varchar(32)'
    }
  },
  {
    key: 'meds', table: 'meds',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', at: 'varchar(16)', time: 'varchar(32)',
      name: 'varchar(128)', dose: 'varchar(64)', whenText: 'varchar(64)', usage: 'varchar(64)'
    },
    // 列名不能直接用保留字，做一次映射：记录字段 -> 列名
    colMap: { when: 'whenText', use: 'usage' }
  },
  {
    key: 'deviceEvents', table: 'device_events',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', deviceId: 'varchar(64)',
      type: 'varchar(32)', time: 'varchar(32)'
    }
  },
  {
    key: 'feedbacks', table: 'feedbacks',
    cols: {
      id: 'varchar(64)', seniorId: 'varchar(32)', phone: 'varchar(32)',
      type: 'varchar(32)', content: 'varchar(255)', time: 'varchar(32)'
    }
  }
];

var ARRAY_KEYS = COLLECTIONS.map(function (c) { return c.key; });
var KV_KEYS = ['settings', 'guard'];

// ---------- 状态 ----------
var pool = null;
var mode = 'file';          // 'mysql' | 'file'

// ---------- JSON 文件兜底 ----------
function ensureDir() { fs.mkdirSync(path.dirname(cfg.DB_FILE), { recursive: true }); }

function readFileDb() {
  try {
    return JSON.parse(fs.readFileSync(cfg.DB_FILE, 'utf8'));
  } catch (e) {
    return null;
  }
}

function writeFileDb(db) {
  ensureDir();
  fs.writeFileSync(cfg.DB_FILE, JSON.stringify(db, null, 2));
}

var DEVICE_NAMES = { radar: '毫米波跌倒雷达', camera: '智能摄像头', sos: '一键呼叫器' };

// 补齐种子里缺失的手环、家居设备、心率历史，保证 DB 结构完整
function hydrate(db) {
  ARRAY_KEYS.forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
  KV_KEYS.forEach(function (k) {
    if (!db[k] || typeof db[k] !== 'object' || Array.isArray(db[k])) {
      db[k] = k === 'settings' ? { seniorNotify: 'message' } : {};
    }
  });

  db.seniors.forEach(function (s, i) {
    var w = db.wearables.filter(function (x) { return x.seniorId === s.id; })[0];
    if (!w) {
      w = {
        seniorId: s.id, model: '常青手环 W2', sn: 'CY-W2-' + (1001 + i),
        connected: true, wearing: true, battery: 58 + (i * 9) % 32,
        hr: 74 + i * 4, spo2: 97, steps: 2200 + i * 700, sleep: 6.8, lastSync: nowStr()
      };
      db.wearables.push(w);
    }

    ['radar', 'camera', 'sos'].forEach(function (type, k) {
      var has = db.devices.some(function (d) { return d.seniorId === s.id && d.type === type; });
      if (!has) {
        db.devices.push({
          id: 'DEV-' + s.id + '-' + type, seniorId: s.id, type: type,
          name: DEVICE_NAMES[type], sn: 'CY-' + type.toUpperCase() + '-' + (3001 + i * 3 + k),
          online: true, battery: type === 'sos' ? 88 : null,
          lastReport: nowStr(), lastText: '设备在线，未上报异常', createdAt: nowStr()
        });
      }
    });

    var mine = db.vitals.filter(function (v) { return v.seniorId === s.id; });
    if (mine.length < 20) {
      db.vitals = db.vitals.filter(function (v) { return v.seniorId !== s.id; });
      var base = w ? w.hr : 74;
      for (var slot = 0; slot < 24; slot++) {
        var hr = Math.round(base + Math.sin((slot / 24) * Math.PI * 2) * 7);
        db.vitals.push({ seniorId: s.id, time: nowStr(), hr: hr, spo2: 96 });
      }
    }
  });

  return db;
}

// ---------- 列值转换 ----------
function colValue(c, field, v) {
  if (v === undefined || v === null) return null;
  var t = c.cols[field];
  if (!t) return null;
  if (t === 'json') return JSON.stringify(v);
  if (t === 'tinyint(1)') return v ? 1 : 0;
  if (t === 'int' || t === 'double') {
    var n = Number(v);
    return isNaN(n) ? null : n;
  }
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function colName(c, field) {
  var m = c.colMap || {};
  return m[field] || field;
}

function createTableSql(c) {
  var lines = ['  `row_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT'];
  var uniq = [];
  Object.keys(c.cols).forEach(function (f) {
    var col = colName(c, f);
    var type = c.cols[f] === 'json' ? 'JSON' : c.cols[f];
    var nullAble = c.cols[f] === 'json' ? '' : ' NULL';
    lines.push('  `' + col + '` ' + type + nullAble);
    if (c.cols[f] === 'varchar(32)' && (f === 'id' || f === 'seniorId')) uniq.push('`' + col + '`');
  });
  lines.push('  `payload` JSON NOT NULL');
  lines.push('  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
  lines.push('  PRIMARY KEY (`row_id`)');
  var keys = [];
  if (uniq.indexOf('`id`') >= 0) keys.push('  UNIQUE KEY `uk_id` (`id`)');
  if (keys.length) lines.push(keys.join(',\n'));
  return 'CREATE TABLE IF NOT EXISTS `' + c.table + '` (\n' + lines.join(',\n') + '\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
}

var KV_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS `sys_kv` (' +
  '  `k` varchar(32) NOT NULL,' +
  '  `v` JSON NOT NULL,' +
  '  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,' +
  '  PRIMARY KEY (`k`)' +
  ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

// ---------- MySQL 读写 ----------
async function mysqlInit() {
  var mysql = require('mysql2/promise');
  pool = mysql.createPool({
    host: cfg.DB.host, port: cfg.DB.port, user: cfg.DB.user,
    password: cfg.DB.password, database: cfg.DB.database,
    connectionLimit: cfg.DB.connectionLimit || 4,
    charset: 'utf8mb4', waitForConnections: true, dateStrings: true
  });

  // 建表
  await pool.query(KV_TABLE_SQL);
  for (var i = 0; i < COLLECTIONS.length; i++) {
    await pool.query(createTableSql(COLLECTIONS[i]));
  }

  // 是否空库（以 seniors 为准）
  var rows = await pool.query('SELECT COUNT(*) AS n FROM `seniors`');
  var empty = !rows[0][0] || Number(rows[0][0].n) === 0;
  if (!empty) return;

  var fromFile = readFileDb();
  if (fromFile) {
    await mysqlSave(hydrate(fromFile));
    try { fs.renameSync(cfg.DB_FILE, cfg.DB_FILE + '.migrated'); } catch (e) {}
    console.log('[db] 已把 data/db.json 迁移进 MySQL，原文件改名为 db.json.migrated');
  } else {
    await mysqlSave(hydrate(cfg.SEED.getSeed()));
    console.log('[db] MySQL 空库，已写入种子数据');
  }
}

async function mysqlLoad() {
  var db = {};
  for (var i = 0; i < COLLECTIONS.length; i++) {
    var c = COLLECTIONS[i];
    var res = await pool.query('SELECT `payload` FROM `' + c.table + '` ORDER BY `row_id` ASC');
    db[c.key] = (res[0] || []).map(function (r) {
      var p = r.payload;
      if (typeof p === 'string') {
        try { return JSON.parse(p); } catch (e) { return {}; }
      }
      return p || {};
    });
  }
  var kv = await pool.query('SELECT `k`,`v` FROM `sys_kv`');
  KV_KEYS.forEach(function (k) { db[k] = null; });
  (kv[0] || []).forEach(function (r) {
    var v = r.v;
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    db[r.k] = v;
  });
  return hydrate(db);
}

async function mysqlSave(db) {
  var conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (var i = 0; i < COLLECTIONS.length; i++) {
      var c = COLLECTIONS[i];
      var list = Array.isArray(db[c.key]) ? db[c.key] : [];
      await conn.query('DELETE FROM `' + c.table + '`');
      if (list.length) {
        var fields = Object.keys(c.cols);
        var colSql = fields.map(function (f) { return '`' + colName(c, f) + '`'; }).join(',');
        var marks = fields.map(function () { return '?'; }).join(',');
        var sql = 'INSERT INTO `' + c.table + '` (' + colSql + ',`payload`) VALUES (' + marks + ',?)';
        // 逐行写入（一次一行，扁平参数最稳，避免批量占位符解析差异）
        for (var r = 0; r < list.length; r++) {
          var item = list[r] || {};
          var row = fields.map(function (f) { return colValue(c, f, item[f]); });
          row.push(JSON.stringify(item));
          try {
            await conn.query(sql, row);
          } catch (e) {
            console.log('[db] 写表失败 ' + c.table + '：' + (e && e.message) + ' | SQL=' + sql);
            throw e;
          }
        }
      }
    }
    for (var k = 0; k < KV_KEYS.length; k++) {
      var key = KV_KEYS[k];
      var val = db[key] && typeof db[key] === 'object' ? db[key] : (key === 'settings' ? { seniorNotify: 'message' } : {});
      await conn.query(
        'INSERT INTO `sys_kv` (`k`,`v`) VALUES (?,?) ON DUPLICATE KEY UPDATE `v`=VALUES(`v`)',
        [key, JSON.stringify(val)]
      );
    }
    await conn.commit();
  } catch (e) {
    try { await conn.rollback(); } catch (e2) {}
    throw e;
  } finally {
    conn.release();
  }
}

// ---------- 对外接口（保持 load/save 名字不变，改成 async）----------
async function init() {
  if (!cfg.DB || cfg.DB.enabled === false) {
    mode = 'file';
    console.log('[db] 已按配置关闭 MySQL，使用 JSON 文件存储');
    return mode;
  }
  try {
    await mysqlInit();
    mode = 'mysql';
    console.log('[db] MySQL 已连接：' + cfg.DB.user + '@' + cfg.DB.host + ':' + cfg.DB.port + '/' + cfg.DB.database);
  } catch (e) {
    mode = 'file';
    console.log('[db] MySQL 不可用，回落 JSON 文件存储：' + (e && e.message));
  }
  return mode;
}

async function load() {
  if (mode === 'mysql') {
    try {
      return await mysqlLoad();
    } catch (e) {
      console.log('[db] MySQL 读取失败，本次回落文件：' + (e && e.message));
      mode = 'file';
    }
  }
  var fileDb = readFileDb();
  if (fileDb) return hydrate(fileDb);
  var seeded = hydrate(cfg.SEED.getSeed());
  writeFileDb(seeded);
  return seeded;
}

async function save(db) {
  if (mode === 'mysql') {
    try {
      await mysqlSave(db);
      return;
    } catch (e) {
      console.log('[db] MySQL 写入失败，本次回落文件：' + (e && e.message));
      mode = 'file';
    }
  }
  writeFileDb(db);
}

function status() {
  return {
    mode: mode,
    host: cfg.DB ? cfg.DB.host : null,
    database: cfg.DB ? cfg.DB.database : null,
    user: cfg.DB ? cfg.DB.user : null
  };
}

module.exports = {
  init: init,
  load: load,
  save: save,
  status: status,
  nowStr: nowStr,
  hydrate: hydrate,
  COLLECTIONS: COLLECTIONS
};
