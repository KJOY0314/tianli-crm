const { get, post } = require('../../utils/request');
const fmt = require('../../utils/fmt');

Page({
  data: {
    tab: 'stmt',
    focus: false,        // 只看待确认（从首页「待对账」进来时打开）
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
    if (wx.getStorageSync('fin_focus_pending')) {
      wx.removeStorageSync('fin_focus_pending');
      this.setData({ focus: true, tab: 'stmt' });
    }
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  pickStatements() {
    const all = this._stmtAll || [];
    return this.data.focus ? all.filter(s => s.status === '待确认') : all;
  },

  toggleFocus(e) {
    const on = e.currentTarget.dataset.on === '1';
    this.setData({ focus: on }, () => this.setData({ statements: this.pickStatements() }));
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.tab) return;
    this.setData({ tab });
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: true, err: '' });
    try {
      const [stmts, reb] = await Promise.all([
        get('/api/mall/statements'),
        get('/api/mall/rebates'),
      ]);
      if (seq !== this._loadSeq) return;
      this._stmtAll = (stmts || []).map(s => ({
        ...s,
        statusStyle: fmt.statusStyle(s.status),
        range: (s.period || '') + ' 期',
      }));
      this.setData({
        statements: this.pickStatements(),
        rows: (reb.rows || []).map(r => ({
          ...r,
          statusStyle: fmt.statusStyle(r.status),
        })),
        summary: reb.summary || null,
        loading: false,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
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
