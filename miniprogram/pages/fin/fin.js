const { get, post } = require('../../utils/request');
const fmt = require('../../utils/fmt');

Page({
  data: {
    tab: 'stmt',
    loading: false,
    statements: [],
    rows: [],
    summary: null,
    err: '',
    confirming: false,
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

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.tab) return;
    this.setData({ tab });
  },

  async load() {
    this.setData({ loading: true, err: '' });
    try {
      const [stmts, reb] = await Promise.all([
        get('/api/mall/statements'),
        get('/api/mall/rebates'),
      ]);
      this.setData({
        statements: (stmts || []).map(s => ({
          ...s,
          statusStyle: fmt.statusStyle(s.status),
          range: (s.period || '') + ' 期',
        })),
        rows: (reb.rows || []).map(r => ({
          ...r,
          statusStyle: fmt.statusStyle(r.status),
        })),
        summary: reb.summary || null,
        loading: false,
      });
    } catch (e) {
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  openStatement(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/statement/statement?id=' + id });
  },

  confirmStatement(e) {
    const id = e.currentTarget.dataset.id;
    if (this.data.confirming) return;
    wx.showModal({
      title: '确认对账',
      content: '确认本期账目无误？确认后厂家会收到对账回执。',
      success: async (r) => {
        if (!r.confirm) return;
        this.setData({ confirming: true });
        try {
          await post('/api/mall/statements/' + id + '/confirm', {});
          wx.showToast({ title: '已确认', icon: 'success' });
          this.load();
        } catch (e2) { /* toast shown */ }
        this.setData({ confirming: false });
      },
    });
  },
});
