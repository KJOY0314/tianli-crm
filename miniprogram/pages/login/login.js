const { post } = require('../../utils/request');
const share = require('../../utils/share');

Page({
  onShareAppMessage: share.onShareAppMessage,
  onShareTimeline: share.onShareTimeline,
  data: {
    username: '',
    password: '',
    loading: false,
    err: '',
    baseUrl: '',
  },

  onLoad() {
    const app = getApp();
    this.setData({
      baseUrl: app.globalData.baseUrl,
      username: wx.getStorageSync('last_username') || '',
    });
    // 已登录直接进首页
    if (app.globalData.token) wx.reLaunch({ url: '/pages/home/home' });
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value, err: '' });
  },

  async onLogin() {
    const { username, password } = this.data;
    if (!username || !password) {
      this.setData({ err: '请输入账号和密码' });
      return;
    }
    this.setData({ loading: true, err: '' });
    try {
      const res = await post('/api/login', { username, password }, { silent: true });
      const app = getApp();
      app.globalData.token = res.token;
      app.globalData.user = res.user;
      wx.setStorageSync('token', res.token);
      wx.setStorageSync('user', res.user);
      wx.setStorageSync('last_username', username);

      if (res.user.role !== '客户') {
        wx.showModal({
          title: '账号类型不支持',
          content: '小程序仅供经销商账号使用（当前为「' + res.user.role + '」）。员工请使用电脑端后台。',
          showCancel: false,
        });
        app.clearLogin();
        this.setData({ loading: false });
        return;
      }
      wx.reLaunch({ url: '/pages/home/home' });
    } catch (e) {
      this.setData({ err: e.message || '登录失败', loading: false });
      return;
    }
    this.setData({ loading: false });
  },
});
