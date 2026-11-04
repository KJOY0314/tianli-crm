const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');

const CART_KEY = (cid) => 'mp_cart_' + (cid || 'anon');

Page({
  data: {
    loading: true,
    err: '',
    q: '',
    cats: [],
    cat: '',
    list: [],
    cart: [],
    cartCount: 0,
    cartTotal: '¥0.00',
    showCart: false,
    showDetail: false,
    detail: null,
    detailTiers: [],
    cid: 0,
    settle: '现款',
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    const home = app.globalData.home;
    const cid = home && home.customer ? home.customer.id : 0;
    const settle = home && home.customer ? home.customer.settle_mode : '现款';
    this.setData({ cid, settle });
    this.restoreCart();
    if (!this.data.cats.length) this.loadCats();
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  // ---------- 购物车（本地存储，按客户隔离） ----------
  restoreCart() {
    const cart = wx.getStorageSync(CART_KEY(this.data.cid)) || [];
    this.setData({ cart });
    this.recalc();
  },

  saveCart() {
    wx.setStorageSync(CART_KEY(this.data.cid), this.data.cart);
    this.recalc();
  },

  recalc() {
    const cart = this.data.cart || [];
    const count = cart.reduce((s, x) => s + Number(x.qty || 0), 0);
    const total = cart.reduce((s, x) => s + Number(x.qty || 0) * Number(x.price || 0), 0);
    this.setData({ cartCount: count, cartTotal: fmt.money(total) });
  },

  // ---------- 数据 ----------
  async loadCats() {
    try {
      const cats = await get('/api/mall/categories');
      this.setData({ cats: cats.filter(c => c.product_count > 0) });
    } catch (e) { /* 分类失败不影响商品列表 */ }
  },

  async load() {
    this.setData({ loading: !this.data.list.length, err: '' });
    try {
      const q = this.data.q.trim();
      const params = [];
      if (q) params.push('q=' + encodeURIComponent(q));
      if (this.data.cat) params.push('cat_code=' + encodeURIComponent(this.data.cat));
      const rows = await get('/api/mall/products' + (params.length ? '?' + params.join('&') : ''));
      const list = rows.map(p => {
        const inCart = (this.data.cart || []).find(c => c.product_id === p.id);
        return {
          ...p,
          priceText: fmt.money(p.price),
          baseText: p.base_price ? fmt.money(p.base_price) : '',
          stockText: p.available > 0 ? ('库存 ' + p.available + ' ' + p.unit) : '缺货（可预订）',
          minQty: Number(p.min_order_qty || 1),
          qty: inCart ? inCart.qty : 0,
          off: p.available <= 0,
        };
      });
      this.setData({ list, loading: false });
    } catch (e) {
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  onSearch(e) {
    this.setData({ q: e.detail.value });
    clearTimeout(this._t);
    this._t = setTimeout(() => this.load(), 350);
  },

  pickCat(e) {
    const cat = e.currentTarget.dataset.cat || '';
    this.setData({ cat: cat === this.data.cat ? '' : cat }, () => this.load());
  },

  // ---------- 加购 ----------
  addToCart(p) {
    const cart = this.data.cart.slice();
    const i = cart.findIndex(c => c.product_id === p.id);
    const minQty = Number(p.min_order_qty || 1);
    if (i >= 0) {
      cart[i].qty = Number(cart[i].qty) + minQty;
    } else {
      cart.push({
        product_id: p.id,
        name: p.name,
        sku: p.sku,
        unit: p.unit,
        price: Number(p.price),
        min_order_qty: minQty,
        qty: minQty,
      });
    }
    this.setData({ cart });
    this.saveCart();
    const list = this.data.list.map(x => (x.id === p.id ? { ...x, qty: (x.qty || 0) + minQty } : x));
    this.setData({ list });
    wx.showToast({ title: '已加入购物车', icon: 'none', duration: 800 });
  },

  onAdd(e) {
    const id = e.currentTarget.dataset.id;
    const p = this.data.list.find(x => x.id === id);
    if (p) this.addToCart(p);
  },

  onStep(e) {
    const { id, d } = e.currentTarget.dataset;
    const cart = this.data.cart.slice();
    const i = cart.findIndex(c => c.product_id === id);
    if (i < 0) return;
    const step = Number(cart[i].min_order_qty || 1);
    const next = Number(cart[i].qty) + Number(d) * step;
    if (next <= 0) cart.splice(i, 1);
    else cart[i].qty = next;
    this.setData({ cart });
    this.saveCart();
    const left = (this.data.cart || []).find(c => c.product_id === id);
    const list = this.data.list.map(x => (x.id === id ? { ...x, qty: left ? left.qty : 0 } : x));
    this.setData({ list });
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.showLoading({ title: '加载中', mask: true });
    get('/api/mall/products/' + id).then((d) => {
      wx.hideLoading();
      const tiers = (d.tiers || []).map(t => ({
        range: '满 ' + t.min_qty + ' ' + (d.unit || '') + (t.max_qty ? ' ~ ' + t.max_qty : ' 以上'),
        price: t.price,
      }));
      this.setData({
        showDetail: true,
        detail: {
          ...d,
          stockText: (d.available > 0 ? '库存 ' + d.available : '缺货（可预订）'),
          lockText: d.has_lock && d.lock ? ('已锁价至 ' + (d.lock.end_date || '')) : '',
        },
        detailTiers: tiers,
      });
    }).catch(() => wx.hideLoading());
  },

  closeDetail() {
    this.setData({ showDetail: false });
  },

  addFromDetail() {
    const d = this.data.detail;
    if (!d) return;
    const p = this.data.list.find(x => x.id === d.id) || {
      id: d.id, name: d.name, price: d.price, unit: d.unit, min_order_qty: d.min_order_qty,
    };
    this.addToCart(p);
    this.setData({ showDetail: false });
  },

  toggleCart() {
    this.setData({ showCart: !this.data.showCart });
  },

  clearCart() {
    wx.showModal({
      title: '清空购物车',
      content: '确定清空已选商品？',
      success: (r) => {
        if (!r.confirm) return;
        this.setData({ cart: [], showCart: false });
        wx.removeStorageSync(CART_KEY(this.data.cid));
        this.recalc();
        this.load();
      },
    });
  },

  goCheckout() {
    if (!this.data.cart.length) {
      wx.showToast({ title: '请先选择商品', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/checkout/checkout' });
  },
});
