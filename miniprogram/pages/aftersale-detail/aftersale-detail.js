const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');

Page({
  data: {
    id: 0,
    a: null,
    loading: true,
    err: '',
  },

  onLoad(q) {
    const id = Number(q.id || 0);
    this.setData({ id });
    if (!id) {
      wx.showToast({ title: '缺少售后单号', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 600);
      return;
    }
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: !this.data.a, err: '' });
    try {
      const a = await get('/api/mall/aftersales/' + this.data.id);
      if (seq !== this._loadSeq) return;
      this.setData({
        a: {
          ...a,
          statusStyle: fmt.statusStyle(a.status),
          createdText: fmt.dateTime(a.created_at),
          photos: (a.photos || []).map(u => this.abs(u)),
        },
        loading: false,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  abs(u) {
    const base = getApp().globalData.baseUrl;
    return /^https?:/.test(u) ? u : base + u;
  },

  preview(e) {
    const list = (this.data.a && this.data.a.photos) || [];
    const i = Number(e.currentTarget.dataset.i || 0);
    if (list.length) wx.previewImage({ current: list[i], urls: list });
  },

  openOrder() {
    const id = this.data.a && this.data.a.order_id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
  },

  copyNo() {
    const n = this.data.a && this.data.a.as_no;
    if (n) wx.setClipboardData({ data: n });
  },
});
