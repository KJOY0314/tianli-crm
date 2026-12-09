const { get, post } = require('../../utils/request');
const fmt = require('../../utils/fmt');

const CART_KEY = (cid) => 'mp_cart_' + (cid || 'anon');

Page({
  data: {
    cid: 0,
    cart: [],
    addresses: [],
    addressId: 0,
    address: null,
    me: null,
    needVoucher: true,
    voucher: '',        // dataURL，提交时直接带上
    voucherPreview: '',
    shipDate: '',
    minDate: '',
    remark: '',
    isReserve: false,
    hasShortage: false,
    totalText: '¥0.00',
    count: 0,
    submitting: false,
    err: '',
  },

  onShow() {
    // 从「新增/编辑地址」返回时重新拉取，否则新地址要退出重进才出现
    if (!this._shownOnce) {
      this._shownOnce = true;
      return;
    }
    if (wx.getStorageSync('address_need_refresh')) {
      wx.removeStorageSync('address_need_refresh');
      this.load();
    }
  },

  async onLoad() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    let home = app.globalData.home;
    if (!home) {
      try {
        home = await get('/api/mall/home');
        app.globalData.home = home;
      } catch (e) {
        home = {};
      }
    }
    const cid = (home.customer && home.customer.id) || 0;
    const cart = wx.getStorageSync(CART_KEY(cid)) || [];
    if (!cart.length) {
      wx.showToast({ title: '购物车是空的', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 600);
      return;
    }
    const count = cart.reduce((s, x) => s + Number(x.qty || 0), 0);
    const total = cart.reduce((s, x) => s + Number(x.qty || 0) * Number(x.price || 0), 0);
    const hasShortage = cart.some(x => (x.available !== undefined ? Number(x.available) < Number(x.qty) : false));

    const d = new Date();
    d.setDate(d.getDate() + 2);
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    const shipDate = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    const now = new Date();
    const minDate = now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());

    this.setData({
      cid, cart, count, totalText: fmt.money(total), hasShortage,
      shipDate, minDate,
    });
    this.load();
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    try {
      const [addrs, me] = await Promise.all([
        get('/api/mall/addresses'),
        get('/api/mall/me'),
      ]);
      if (seq !== this._loadSeq) return;
      const def = addrs.find(a => a.is_default) || addrs[0] || null;
      const needVoucher = !(me.credit && me.credit.enabled && me.credit.settle_mode === '赊销');
      this.setData({
        addresses: addrs,
        address: def,
        addressId: def ? def.id : 0,
        me,
        needVoucher,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ err: e.message || '加载失败' });
    }
  },

  pickAddress(e) {
    const id = Number(e.currentTarget.dataset.id);
    const address = this.data.addresses.find(a => a.id === id) || null;
    this.setData({ addressId: id, address });
  },

  onShipDate(e) {
    this.setData({ shipDate: e.detail.value });
  },

  onRemark(e) {
    this.setData({ remark: e.detail.value });
  },

  toggleReserve() {
    this.setData({ isReserve: !this.data.isReserve });
  },

  // 现款凭证：拍照/相册 → 压缩 → base64
  chooseVoucher() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['camera', 'album'],
      success: (res) => {
        const file = res.tempFiles[0];
        if (file.size > 6 * 1024 * 1024) {
          wx.showToast({ title: '图片过大，请压缩后重试', icon: 'none' });
          return;
        }
        wx.getFileSystemManager().readFile({
          filePath: file.tempFilePath,
          encoding: 'base64',
          success: (r) => {
            const ext = /\.(png|jpe?g|webp|gif)$/i.exec(file.tempFilePath);
            const type = ext ? ext[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
            this.setData({
              voucher: 'data:image/' + type + ';base64,' + r.data,
              voucherPreview: file.tempFilePath,
            });
          },
          fail: () => wx.showToast({ title: '读取图片失败', icon: 'none' }),
        });
      },
    });
  },

  removeVoucher() {
    this.setData({ voucher: '', voucherPreview: '' });
  },

  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  async submit() {
    const { cart, addressId, shipDate, remark, voucher, needVoucher, isReserve, submitting } = this.data;
    if (submitting) return;
    if (!addressId) {
      wx.showToast({ title: '请先添加收货地址', icon: 'none' });
      return;
    }
    if (needVoucher && !voucher) {
      wx.showToast({ title: '请上传付款凭证', icon: 'none' });
      return;
    }
    this.setData({ submitting: true, err: '' });
    try {
      const res = await post('/api/mall/orders', {
        items: cart.map(x => ({ product_id: x.product_id, qty: Number(x.qty), gift: 0 })),
        address_id: addressId || undefined,
        ship_date: shipDate,
        remark,
        pay_voucher: needVoucher ? voucher : null,
        is_reserve: isReserve,
      });
      wx.removeStorageSync(CART_KEY(this.data.cid));
      this.setData({ submitting: false });
      wx.showModal({
        title: '下单成功',
        content: '单号 ' + res.order_no + '\n金额 ' + res.total_amount + (res.shortage ? '\n（含缺货预订商品，将排产后再发）' : ''),
        showCancel: false,
        success: () => {
          wx.setStorageSync('order_status_filter', '待审核');
          wx.switchTab({ url: '/pages/order/order' });
        },
      });
    } catch (e) {
      this.setData({ submitting: false, err: e.message || '提交失败' });
    }
  },
});
