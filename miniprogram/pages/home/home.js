const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');

Page({
  data: {
    loading: true,
    err: '',
    home: null,
    todoList: [],
    creditPercent: 0,
    announcements: [],
    greeting: '',
    canCall: false,
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    this.setData({ loading: !this.data.home, err: '' });
    try {
      const home = await get('/api/mall/home');
      const c = home.customer || {};
      const t = home.todo || {};
      const limit = Number(c.credit_limit || 0);
      const used = Number(c.credit_used || 0);
      const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

      const todoList = [
        { k: 'pending_audit', label: '待审核', n: t.pending_audit || 0, page: 'order', status: '待审核' },
        { k: 'pending_pay', label: '待付款', n: t.pending_pay || 0, page: 'order', status: '待审核' },
        { k: 'pending_ship', label: '待发货', n: t.pending_ship || 0, page: 'order', status: '待发货' },
        { k: 'shipped', label: '已发货', n: t.shipped || 0, page: 'order', status: '已发货' },
        { k: 'pending_statement', label: '待对账', n: t.pending_statement || 0, page: 'fin' },
        { k: 'aftersale_pending', label: '售后处理', n: t.aftersale_pending || 0, page: 'me' },
      ];

      const hour = new Date().getHours();
      const greeting = hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

      this.setData({
        home,
        todoList,
        creditPercent: percent,
        announcements: (home.announcements || []).slice(0, 3),
        greeting,
        canCall: !!(home.salesperson && home.salesperson.phone),
        loading: false,
      });
    } catch (e) {
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  // 待办 / 快捷入口跳转
  goTab(e) {
    const { page, status } = e.currentTarget.dataset;
    if (!page) return;
    if (status) {
      wx.setStorageSync('order_status_filter', status);
    }
    wx.switchTab({ url: '/pages/' + page + '/' + page });
  },

  callSales() {
    const p = this.data.home && this.data.home.salesperson && this.data.home.salesperson.phone;
    if (p) wx.makePhoneCall({ phoneNumber: p });
    else wx.showToast({ title: '暂无专属业务员电话', icon: 'none' });
  },

  toggleAnn(e) {
    const i = e.currentTarget.dataset.i;
    const list = this.data.announcements.slice();
    list[i].open = !list[i].open;
    this.setData({ announcements: list });
  },

  viewNotices() {
    wx.switchTab({ url: '/pages/me/me' });
    wx.showToast({ title: '消息列表将在批次 3 上线', icon: 'none' });
  },

  goOrdering() {
    wx.switchTab({ url: '/pages/product/product' });
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号？',
      success: (r) => {
        if (r.confirm) {
          getApp().clearLogin();
          wx.reLaunch({ url: '/pages/login/login' });
        }
      },
    });
  },

  fmtStatus: fmt.statusStyle,
});
