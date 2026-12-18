// ============================================================
// 后端请求封装
// API_BASE：
//   - 线上服务器：http://134.175.90.165:3001（腾讯云，systemd 常驻 everguard.service）
//   - 本地调试：http://127.0.0.1:3000
// 注意：裸 IP + http 仅能在开发者工具勾选「不校验合法域名」时使用；
//       真机/正式上线需改为已备案 HTTPS 域名，并在小程序后台配置 request 合法域名。
// ============================================================
var API_BASE = 'http://134.175.90.165:3001';

function request(path, method, data) {
  return new Promise(function (resolve, reject) {
    wx.request({
      url: API_BASE + path,
      method: method || 'GET',
      data: data,
      timeout: 15000,
      success: function (res) {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error('HTTP ' + res.statusCode));
          return;
        }
        resolve(res.data);
      },
      fail: function (err) {
        reject(err || new Error('网络请求失败'));
      }
    });
  });
}

module.exports = { API_BASE: API_BASE, request: request };
