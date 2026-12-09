const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');
const share = require('../../utils/share');

const TABS = [
  { key: '', label: '全部' },
  { key: '待审核', label: '待审核' },
  { key: '待发货', label: '待发货' },
  { key: '已发货', label: '已发货' },
  { key: '已签收', label: '已签收' },
  { key: '已取消', label: '已取消' },
];

Page({
  onShareAppMessage: share.onShareAppMessage,
  onShareTimeline: share.onShareTimeline,
  data: {
    tabs: TABS,
    status: '',
    rows: [],
    total: 0,
    page: 1,
    pageSize: 20,
    loading: false,
    noMore: false,
    err: '',
    q: '',
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    const preset = wx.getStorageSync('order_status_filter');
    if (preset) {
      wx.removeStorageSync('order_status_filter');
      this.setData({ status: preset, q: '', page: 1, rows: [], noMore: false }, () => this.load(true));
    } else {
      this.load(true);
    }
  },

  onPullDownRefresh() {
    this.load(true).then(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (!this.data.noMore && !this.data.loading) this.load(false);
  },

  pickTab(e) {
    const status = e.currentTarget.dataset.key || '';
    if (status === this.data.status) return;
    this.setData({ status, page: 1, rows: [], noMore: false }, () => this.load(true));
  },

  onSearch(e) {
    this.setData({ q: e.detail.value });
    clearTimeout(this._qt);
    this._qt = setTimeout(() => {
      this.setData({ page: 1, rows: [], noMore: false }, () => this.load(true));
    }, 350);
  },

  clearSearch() {
    if (!this.data.q) return;
    this.setData({ q: '', page: 1, rows: [], noMore: false }, () => this.load(true));
  },

  async load(reset) {
    if (this.data.loading && !reset) return;
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const status = this.data.status;
    const keyword = (this.data.q || '').trim();
    const page = reset ? 1 : this.data.page + 1;
    this.setData({ loading: true, err: '' });
    try {
      const q = [];
      if (status) q.push('status=' + encodeURIComponent(status));
      if (keyword) q.push('q=' + encodeURIComponent(keyword));
      q.push('page=' + page, 'pageSize=' + this.data.pageSize);
      const res = await get('/api/mall/orders?' + q.join('&'));
      if (seq !== this._loadSeq) return;
      const rows = (res.rows || []).map(o => {
        const itemCount = Number(o.item_count || 0);
        const totalQty = Number(o.total_qty || 0);
        const productName = o.first_product_name || '订单商品';
        return {
          ...o,
          statusStyle: fmt.statusStyle(o.status),
          amountText: fmt.money(o.total_amount),
          timeText: fmt.dateTime(o.created_at),
          productText: productName + (itemCount > 1 ? ' 等 ' + itemCount + ' 种' : ''),
          qtyText: totalQty > 0 ? '共 ' + totalQty + ' 件' : '',
          summary: productName +
            (itemCount > 1 ? ' 等 ' + itemCount + ' 种' : '') +
            ' · 共 ' + totalQty + ' 件',
        };
      });
      const merged = reset ? rows : this.data.rows.concat(rows);
      this.setData({
        rows: merged,
        total: res.total || 0,
        page,
        loading: false,
        noMore: merged.length >= (res.total || 0) || rows.length < this.data.pageSize,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
  },

  goOrdering() {
    wx.switchTab({ url: '/pages/product/product' });
  },
});
