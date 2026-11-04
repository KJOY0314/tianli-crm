const { get, post } = require('../../utils/request');
const fmt = require('../../utils/fmt');

Page({
  data: {
    id: 0,
    o: null,
    items: [],
    logs: [],
    shipments: [],
    address: null,
    loading: true,
    err: '',
    acting: false,
  },

  onLoad(q) {
    const id = Number(q.id || 0);
    this.setData({ id });
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    this.setData({ loading: !this.data.o, err: '' });
    try {
      const o = await get('/api/mall/orders/' + this.data.id);
      this.setData({
        o: {
          ...o,
          statusStyle: fmt.statusStyle(o.status),
          createdText: fmt.dateTime(o.created_at),
          shippedText: o.shipped_at ? fmt.dateTime(o.shipped_at) : '',
          signedText: o.signed_at ? fmt.dateTime(o.signed_at) : '',
        },
        items: (o.items || []).map(it => ({
          ...it,
          qtyAll: Number(it.qty || 0) + Number(it.gift || 0),
        })),
        logs: (o.logs || []).map(l => ({
          ...l,
          timeText: fmt.dateTime(l.created_at),
        })),
        shipments: (o.shipments || []).map(s => ({
          ...s,
          timeText: s.shipped_at_text || fmt.dateTime(s.shipped_at),
        })),
        address: o.address,
        loading: false,
      });
    } catch (e) {
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  previewVoucher() {
    const v = this.data.o && this.data.o.pay_voucher;
    if (v) wx.previewImage({ urls: [this.abs(v)] });
  },

  abs(u) {
    const base = getApp().globalData.baseUrl;
    return /^https?:/.test(u) ? u : base + u;
  },

  callSales() {
    wx.makePhoneCall({ phoneNumber: '4000000000' }).catch(() => {});
  },

  cancelOrder() {
    if (this.data.acting) return;
    wx.showModal({
      title: '取消订单',
      content: '仅「待审核」的订单可取消，确定取消？',
      success: async (r) => {
        if (!r.confirm) return;
        this.setData({ acting: true });
        try {
          await post('/api/mall/orders/' + this.data.id + '/cancel', { reason: '客户在小程序取消' });
          wx.showToast({ title: '已取消', icon: 'success' });
          this.load();
        } catch (e) { /* toast already shown */ }
        this.setData({ acting: false });
      },
    });
  },

  signOrder() {
    if (this.data.acting) return;
    wx.showModal({
      title: '确认收货',
      content: '确认已收到全部货物且无破损？确认后订单进入已完成。',
      success: async (r) => {
        if (!r.confirm) return;
        this.setData({ acting: true });
        try {
          await post('/api/mall/orders/' + this.data.id + '/sign', {});
          wx.showToast({ title: '已签收', icon: 'success' });
          this.load();
        } catch (e) { /* toast already shown */ }
        this.setData({ acting: false });
      },
    });
  },

  goAftersale() {
    wx.navigateTo({ url: '/pages/aftersale/aftersale?order_id=' + this.data.id });
  },

  copyNo() {
    if (this.data.o) wx.setClipboardData({ data: this.data.o.order_no });
  },
});
