// 天津天立醋业订货小程序
// 与网页版共用同一套后端接口（/api/mall/*），账号密码与网页一致。

App({
  globalData: {
    // ⚠️ 上线前改成已备案的 HTTPS 域名（微信要求 https 且域名已在小程序后台配置）
    // 例：baseUrl: 'https://crm.example.com'
    // 正式版必须使用已备案的 HTTPS 域名
    baseUrl: 'https://tianlidl.cn',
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
      if (user && user.role && user.role !== '客户') {
        this.clearLogin();
        return;
      }
      this.refreshBadge();
    }
  },

  onShow() {
    if (this.globalData.token) this.refreshBadge();
  },

  // 统一登录态清理
  clearLogin() {
    this.globalData.token = '';
    this.globalData.user = null;
    this.globalData.home = null;
    wx.removeStorageSync('token');
    wx.removeStorageSync('user');
    wx.removeStorageSync('address_need_refresh');
    wx.removeStorageSync('order_status_filter');
    wx.removeStorageSync('mp_cart_anon');
    this.clearBadge();
  },

  goLogin() {
    this.clearLogin();
    wx.reLaunch({ url: '/pages/login/login' });
  },

  // 「我的」tab 上的未读消息角标
  refreshBadge() {
    if (!this.globalData.token) return;
    wx.request({
      url: this.globalData.baseUrl + '/api/mall/notifications/unread_count',
      header: { Authorization: 'Bearer ' + this.globalData.token },
      success: (res) => {
        const n = res && res.data && Number(res.data.unread || 0);
        if (!(n > 0)) {
          this.clearBadge();
          return;
        }
        wx.setTabBarBadge({ index: 4, text: n > 99 ? '99+' : String(n), fail() {} });
      },
      fail() {},
    });
  },

  clearBadge() {
    wx.removeTabBarBadge({ index: 4, fail() {} });
  },
});
