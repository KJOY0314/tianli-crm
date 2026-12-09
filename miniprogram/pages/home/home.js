const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');
const share = require('../../utils/share');

Page({
  onShareAppMessage: share.onShareAppMessage,
  onShareTimeline: share.onShareTimeline,
  data: {
    loading: true,
    err: '',
    home: null,
    todoList: [],
    creditPercent: 0,
    announcements: [],
    greeting: '',
    dateText: '',
    issue: '',
    canCall: false,
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.load();
    if (app.refreshBadge) app.refreshBadge();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: !this.data.home, err: '' });
    try {
      const home = await get('/api/mall/home');
      if (seq !== this._loadSeq) return;
      // 商品页/结算页按 customer.id 区分购物车，必须在这里落到全局
      getApp().globalData.home = home;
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
        { k: 'pending_statement', label: '待对账', n: t.pending_statement || 0, page: 'fin', focus: 1 },
        { k: 'aftersale_pending', label: '售后处理', n: t.aftersale_pending || 0, page: 'me', url: '/pages/aftersales/aftersales' },
      // 需求 REQ-2026-001 验收第 4 条：没有待确认对账单时，这一行不该出现
      ].filter(it => !(it.k === 'pending_statement' && Number(it.n) === 0));

      const now = new Date();
      const hour = now.getHours();
      const greeting = hour < 5 ? '凌晨好'
        : hour < 9 ? '早上好'
        : hour < 12 ? '上午好'
        : hour < 14 ? '中午好'
        : hour < 18 ? '下午好'
        : '晚上好';
      const dateText = (now.getMonth() + 1) + '月' + now.getDate() + '日';
      const issue = now.getFullYear() + ' · ' + String(now.getMonth() + 1).padStart(2, '0');

      this.setData({
        home,
        todoList,
        creditPercent: percent,
        announcements: (home.announcements || []).slice(0, 3),
        greeting,
        dateText,
        issue,
        canCall: !!(home.salesperson && home.salesperson.phone),
        loading: false,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  // 待办 / 快捷入口跳转
  goTab(e) {
    const { page, status, url, focus } = e.currentTarget.dataset;
    if (url) { wx.navigateTo({ url }); return; }
    if (!page) return;
    if (focus) wx.setStorageSync('fin_focus_pending', 1);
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
    wx.navigateTo({ url: '/pages/notices/notices' });
  },

  openCompanyCard() {
    wx.navigateTo({ url: '/pages/company-card/company-card' });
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
