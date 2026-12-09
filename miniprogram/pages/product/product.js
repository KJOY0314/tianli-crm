const { get } = require('../../utils/request');
const fmt = require('../../utils/fmt');
const share = require('../../utils/share');

const CART_KEY = (cid) => 'mp_cart_' + (cid || 'anon');
const UNIT_WORDS = ['瓶', '箱', '桶', '袋', '盒', '个', '件', '罐', '包', '支', '提', '组', '套'];

function specTextOf(p) {
  const spec = String(p.spec || '').trim();
  if (!spec) return '';
  const unit = String(p.unit || '').trim();
  const packing = String(p.packing || '').trim();
  if (spec === unit || spec === packing) return '';
  if (UNIT_WORDS.includes(spec)) return '';
  return spec;
}

Page({
  onShareAppMessage: share.onShareAppMessage,
  onShareTimeline: share.onShareTimeline,
  data: {
    loading: true,
    err: '',
    q: '',
    cats: [],
    cat: '',
    onlyExclusive: false,
    exclusiveCount: 0,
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
    const applyHome = (home) => {
      const cid = home && home.customer ? home.customer.id : 0;
      const settle = home && home.customer ? home.customer.settle_mode : '现款';
      this.setData({ cid, settle });
      this.restoreCart(cid);
      this.load(cid);
    };
    const home = app.globalData.home;
    if (home) {
      applyHome(home);
    } else {
      // 直接进「订货」tab 或首页接口尚未返回时，补拉一次，避免 cid=0 串购物车
      get('/api/mall/home').then((h) => {
        app.globalData.home = h;
        applyHome(h);
      }).catch(() => this.load());
    }
    if (!this.data.cats.length) this.loadCats();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  // ---------- 购物车（本地存储，按客户隔离） ----------
  restoreCart(cid) {
    const key = CART_KEY(cid !== undefined ? cid : this.data.cid);
    const cart = wx.getStorageSync(key) || [];
    this.setData({ cart });
    this.recalc(cart);
  },

  saveCart(cart) {
    const c = cart || this.data.cart || [];
    wx.setStorageSync(CART_KEY(this.data.cid), c);
    this.recalc(c);
  },

  recalc(cart) {
    const list = cart || this.data.cart || [];
    const count = list.reduce((s, x) => s + Number(x.qty || 0), 0);
    const total = list.reduce((s, x) => s + Number(x.qty || 0) * Number(x.price || 0), 0);
    this.setData({ cartCount: count, cartTotal: fmt.money(total) });
  },

  // ---------- 数据 ----------
  async loadCats() {
    try {
      const cats = await get('/api/mall/categories');
      this.setData({ cats: cats.filter(c => c.product_count > 0) });
    } catch (e) { /* 分类失败不影响商品列表 */ }
  },

  async load(cidArg) {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const cid = cidArg !== undefined ? cidArg : this.data.cid;
    this.setData({ loading: !this.data.list.length, err: '' });
    try {
      const q = this.data.q.trim();
      const params = [];
      if (q) params.push('q=' + encodeURIComponent(q));
      if (this.data.cat) params.push('cat_code=' + encodeURIComponent(this.data.cat));
      const rows = await get('/api/mall/products' + (params.length ? '?' + params.join('&') : ''));
      if (seq !== this._loadSeq) return;
      const cartNow = wx.getStorageSync(CART_KEY(cid)) || this.data.cart || [];
      const list = rows.map(p => {
        const inCart = cartNow.find(c => String(c.product_id) === String(p.id));
        const base = Number(p.base_price || 0);
        const price = Number(p.price || 0);
        const hasExclusive = !!(base > 0 && base > price);
        return {
          ...p,
          priceText: fmt.money(p.price),
          priceNum: fmt.money(p.price).replace('¥', ''),
          baseText: hasExclusive ? fmt.money(p.base_price) : '',
          hasExclusive,
          specText: specTextOf(p),
          priceLabel: hasExclusive ? '专属价' : (p.price_source && p.price_source !== '默认' ? p.price_source : ''),
          stockText: p.available > 0 ? ('库存 ' + p.available + ' ' + p.unit) : '缺货（可预订）',
          minQty: Number(p.min_order_qty || 1),
          qty: inCart ? inCart.qty : 0,
          off: p.available <= 0,
        };
      });
      this._all = list;
      this.setData({
        cid,
        cart: cartNow,
        exclusiveCount: list.filter(x => x.hasExclusive).length,
        loading: false,
      }, () => this.renderList());
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  renderList() {
    const all = this._all || [];
    const cart = this.data.cart || [];
    const list = (this.data.onlyExclusive ? all.filter(x => x.hasExclusive) : all).map(x => {
      const c = cart.find(y => String(y.product_id) === String(x.id));
      return { ...x, qty: c ? Number(c.qty || 0) : 0 };
    });
    this.setData({ list });
  },

  toggleExclusive() {
    this.setData({ onlyExclusive: !this.data.onlyExclusive }, () => this.renderList());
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
    const i = cart.findIndex(c => String(c.product_id) === String(p.id));
    const minQty = Number(p.min_order_qty || 1);
    if (i >= 0) {
      cart[i].qty = Number(cart[i].qty) + minQty;
      cart[i].available = Number(p.available || 0);
    } else {
      cart.push({
        product_id: p.id,
        name: p.name,
        sku: p.sku,
        unit: p.unit,
        price: Number(p.price),
        min_order_qty: minQty,
        qty: minQty,
        available: Number(p.available || 0),
      });
    }
    this.setData({ cart }, () => this.renderList());
    this.saveCart(cart);
    wx.showToast({ title: '已加入购物车', icon: 'none', duration: 800 });
  },

  onAdd(e) {
    const id = e.currentTarget.dataset.id;
    const p = this.data.list.find(x => String(x.id) === String(id));
    if (p) this.addToCart(p);
  },

  onStep(e) {
    const { id, d } = e.currentTarget.dataset;
    const cart = this.data.cart.slice();
    const i = cart.findIndex(c => String(c.product_id) === String(id));
    if (i < 0) return;
    const step = Number(cart[i].min_order_qty || 1);
    const next = Number(cart[i].qty) + Number(d) * step;
    if (next <= 0) cart.splice(i, 1);
    else cart[i].qty = next;
    this.setData({ cart }, () => this.renderList());
    this.saveCart(cart);
  },

  // 数量输入框：失焦/回车时校验，空值恢复原数量，低于起订量按起订量算
  onQtyBlur(e) {
    const id = e.currentTarget.dataset.id;
    const cart = this.data.cart.slice();
    const i = cart.findIndex(c => String(c.product_id) === String(id));
    if (i < 0) return;
    const min = Number(cart[i].min_order_qty || 1);
    const old = Number(cart[i].qty || min);
    let qty = parseInt(String(e.detail.value || '').trim(), 10);
    if (!Number.isFinite(qty) || qty < 1) qty = old;
    if (qty < min) qty = min;
    cart[i].qty = qty;
    this.setData({ cart }, () => this.renderList());
    this.saveCart(cart);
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
          priceText: fmt.money(d.price),
          priceNum: fmt.money(d.price).replace('¥', ''),
          hasExclusive: !!(Number(d.base_price || 0) > 0 && Number(d.base_price) > Number(d.price)),
          baseText: (Number(d.base_price || 0) > Number(d.price)) ? fmt.money(d.base_price) : '',
          specText: specTextOf(d),
          priceLabel: (Number(d.base_price || 0) > Number(d.price)) ? '专属价' : (d.price_source && d.price_source !== '默认' ? d.price_source : ''),
          priceSourceText: d.price_source === '默认' ? '默认（暂无专属价）' : d.price_source,
          stockText: (d.available > 0 ? '库存 ' + d.available + ' ' + (d.unit || '') : '缺货（可预订）'),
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
    const p = this.data.list.find(x => String(x.id) === String(d.id)) || {
      id: d.id, name: d.name, price: d.price, unit: d.unit, min_order_qty: d.min_order_qty,
      available: d.available,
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
        this.setData({ cart: [], showCart: false }, () => this.renderList());
        wx.removeStorageSync(CART_KEY(this.data.cid));
        this.recalc([]);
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
