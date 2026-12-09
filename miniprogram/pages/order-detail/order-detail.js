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
    as: null,          // 该订单已有的售后（有则不再提供「申请售后」）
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
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: !this.data.o, err: '' });
    try {
      const o = await get('/api/mall/orders/' + this.data.id);
      if (seq !== this._loadSeq) return;
      const logs = (o.logs || []).map(l => ({
        ...l,
        timeText: fmt.dateTime(l.created_at),
      }));
      const credit = Number(String(o.credit_amount || 0).replace(/[^\d.-]/g, '')) || 0;
      this._voucherTried = false;
      this.setData({
        o: {
          ...o,
          statusStyle: fmt.statusStyle(o.status),
          totalText: fmt.money(o.total_amount),
          creditText: credit > 0 ? fmt.money(credit) : '',
          createdText: fmt.dateTime(o.created_at),
          shippedText: o.shipped_at ? fmt.dateTime(o.shipped_at) : '',
          signedText: o.signed_at ? fmt.dateTime(o.signed_at) : '',
          voucherUrl: o.pay_voucher ? this.abs(o.pay_voucher) : '',
        },
        items: (o.items || []).map(it => ({
          ...it,
          priceText: fmt.money(it.price),
          amountText: fmt.money(it.amount),
          qtyAll: Number(it.qty || 0) + Number(it.gift || 0),
        })),
        logs,
        steps: this.buildSteps(o, logs),
        shipments: (o.shipments || []).map(s => ({
          ...s,
          timeText: s.shipped_at_text || fmt.dateTime(s.shipped_at),
        })),
        address: o.address,
        loading: false,
      });
      this.loadAftersale();
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  // 订单时间轴：按状态生成步骤，时间取流转日志
  buildSteps(o, logs) {
    const status = o.status || '';
    if (status === '已取消') {
      return [
        { label: '提交订单', time: fmt.dateTime(o.created_at), done: true, current: false },
        { label: '已取消', time: (logs.find(l => (l.to_status || l.status) === '已取消') || {}).timeText || '', done: true, current: true, last: true },
      ];
    }
    const flow = [
      { key: '待审核', label: '提交订单' },
      { key: '待发货', label: '审核通过' },
      { key: '已发货', label: '已发货' },
      { key: '已签收', label: '已签收' },
    ];
    const idxMap = { '待审核': 0, '待发货': 1, '已发货': 2, '部分发货': 2, '已签收': 3 };
    const idx = idxMap[status] === undefined ? 0 : idxMap[status];
    return flow.map((f, i) => {
      const hit = logs.find(l => (l.to_status || l.status) === f.key);
      let time = hit ? hit.timeText : '';
      if (f.key === '待审核') time = fmt.dateTime(o.created_at);
      if (f.key === '已发货' && !time && o.shipped_at) time = fmt.dateTime(o.shipped_at);
      if (f.key === '已签收' && !time && o.signed_at) time = fmt.dateTime(o.signed_at);
      return {
        label: f.label,
        time,
        done: i <= idx,
        current: i === idx,
        last: i === flow.length - 1,
      };
    });
  },

  previewVoucher() {
    const v = this.data.o && this.data.o.voucherUrl;
    if (v) wx.previewImage({ urls: [v] });
  },

  // 真机上 <image> 直连 HTTP 图片可能受 downloadFile 域名校验限制；
  // 图片加载失败时改用 wx.request 取二进制，写到本地临时文件再显示。
  onVoucherError() {
    const o = this.data.o;
    if (!o || !o.pay_voucher || this._voucherTried) return;
    this._voucherTried = true;
    const url = this.abs(o.pay_voucher);
    const ext = (url.split('?')[0].split('.').pop() || 'jpg').toLowerCase();
    wx.showLoading({ title: '加载凭证', mask: true });
    wx.request({
      url,
      responseType: 'arraybuffer',
      success: (res) => {
        if (res.statusCode !== 200 || !res.data) {
          wx.hideLoading();
          wx.showToast({ title: '凭证加载失败', icon: 'none' });
          return;
        }
        const filePath = `${wx.env.USER_DATA_PATH}/order_voucher_${this.data.id}.${ext}`;
        wx.getFileSystemManager().writeFile({
          filePath,
          data: res.data,
          success: () => {
            wx.hideLoading();
            this.setData({ 'o.voucherUrl': filePath });
          },
          fail: () => {
            wx.hideLoading();
            wx.showToast({ title: '凭证保存失败', icon: 'none' });
          },
        });
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: '凭证加载失败', icon: 'none' });
      },
    });
  },

  abs(u) {
    const base = getApp().globalData.baseUrl;
    return /^https?:/.test(u) ? u : base + u;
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

  // 该订单是否已经有售后：有就只给「查看」，避免同一单重复提申请。
  // 只读接口，失败静默，不影响订单详情本身。
  async loadAftersale() {
    if (this.data.as) return;
    try {
      const r = await get('/api/mall/aftersales?pageSize=50');
      const hit = ((r && r.rows) || []).find(x => Number(x.order_id) === Number(this.data.id));
      if (hit) this.setData({ as: hit });
    } catch (e) { /* 忽略 */ }
  },

  goAftersale() {
    wx.navigateTo({ url: '/pages/aftersale/aftersale?order_id=' + this.data.id });
  },

  goAftersales() {
    wx.navigateTo({ url: '/pages/aftersales/aftersales' });
  },

  copyNo() {
    if (this.data.o) wx.setClipboardData({ data: this.data.o.order_no });
  },
});
