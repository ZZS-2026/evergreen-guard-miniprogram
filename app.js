var store = require('./utils/store.js');

App({
  globalData: {
    db: null,
    session: null
  },

  onLaunch: function () {
    this.globalData.db = store.loadDB();
    this.globalData.session = store.getSession();
    // 启动后从后端拉取最新数据覆盖本地；后端不可用时保留本地离线数据
    var self = this;
    store.pullFromServer(function (db) {
      if (db) self.globalData.db = db;
    });
  },

  // 供页面重新读取本地数据
  reloadDB: function () {
    this.globalData.db = store.loadDB();
    return this.globalData.db;
  },

  getDB: function () {
    if (!this.globalData.db) this.globalData.db = store.loadDB();
    return this.globalData.db;
  },

  getSession: function () {
    // 每次从本地存储读最新会话，避免登录切换端后内存里残留上一端的陈旧会话
    this.globalData.session = store.getSession();
    return this.globalData.session;
  }
});
