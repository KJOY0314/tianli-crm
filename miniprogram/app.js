// 天津天立醋业订货小程序
// 与网页版共用同一套后端接口（/api/mall/*），账号密码与网页一致。

App({
  globalData: {
    // ⚠️ 上线前改成已备案的 HTTPS 域名（微信要求 https 且域名已在小程序后台配置）
    // 例：baseUrl: 'https://crm.example.com'
    // 开发者工具调试阶段可保留 http://47.94.5.75，并在「详情 → 本地设置」勾选「不校验合法域名」
    baseUrl: 'http://47.94.5.75',
    token: '',
    user: null,
    home: null,
  },

  onLaunch() {
    const token = wx.getStorageSync('token') || '';
    const user = wx.getStorageSync('user') || null;
    if (token) {
      this.globalData.token = token;
      this.globalData.user = user;
    }
  },

  // 统一登录态清理
  clearLogin() {
    this.globalData.token = '';
    this.globalData.user = null;
    wx.removeStorageSync('token');
    wx.removeStorageSync('user');
  },

  goLogin() {
    this.clearLogin();
    wx.reLaunch({ url: '/pages/login/login' });
  },
});
