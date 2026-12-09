// 统一请求封装：Bearer token、401 自动跳登录、错误提示
// 与网页版同一套接口契约（见 docs/api-v2.md）

function baseUrl() {
  const app = getApp();
  return (app && app.globalData.baseUrl) || '';
}

function request(path, options = {}) {
  const app = getApp();
  const token = (app && app.globalData.token) || wx.getStorageSync('token') || '';
  const header = Object.assign({ 'Content-Type': 'application/json' }, options.header || {});
  if (token) header.Authorization = 'Bearer ' + token;

  return new Promise((resolve, reject) => {
    wx.request({
      url: baseUrl() + path,
      method: options.method || 'GET',
      data: options.data || {},
      header,
      timeout: 20000,
      success(res) {
        const { statusCode, data } = res;
        if (statusCode >= 200 && statusCode < 300) return resolve(data);
        if (statusCode === 401) {
          // 登录过期：清 token 回登录页；登录接口本身失败不要重定向，否则错误提示会被刷掉
          if (path !== '/api/login') {
            const a = getApp();
            if (a && a.goLogin) a.goLogin();
          }
          return reject(new Error((data && data.error) || '登录已过期，请重新登录'));
        }
        const msg = (data && (data.error || data.message)) || ('请求失败（' + statusCode + '）');
        if (!options.silent) wx.showToast({ title: msg, icon: 'none' });
        reject(new Error(msg));
      },
      fail(err) {
        const raw = (err && err.errMsg) || '';
        console.error('[request:fail]', path, err);
        const msg = /timeout/i.test(raw)
          ? '网络超时，请重试'
          : (raw ? '网络异常：' + raw : '网络异常，请检查网络');
        if (!options.silent) wx.showToast({ title: msg, icon: 'none' });
        reject(new Error(msg));
      },
    });
  });
}

const get = (path, data, options) => request(path, Object.assign({ method: 'GET', data }, options));
const post = (path, data, options) => request(path, Object.assign({ method: 'POST', data }, options));
const put = (path, data, options) => request(path, Object.assign({ method: 'PUT', data }, options));
const patch = (path, data, options) => request(path, Object.assign({ method: 'PATCH', data }, options));
const del = (path, data, options) => request(path, Object.assign({ method: 'DELETE', data }, options));

module.exports = { request, get, post, put, patch, del };
