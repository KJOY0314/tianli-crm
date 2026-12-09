const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');

Page({
  data: {
    rows: [],
    total: 0,
    loading: false,
    err: '',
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
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: true, err: '' });
    try {
      const res = await get('/api/mall/aftersales');
      if (seq !== this._loadSeq) return;
      this.setData({
        rows: (res.rows || []).map(r => ({
          ...r,
          statusStyle: fmt.statusStyle(r.status),
          timeText: fmt.dateTime(r.created_at),
        })),
        total: res.total || 0,
        loading: false,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/aftersale-detail/aftersale-detail?id=' + id });
  },
});
