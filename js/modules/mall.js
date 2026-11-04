
// ===== 图标（内联 SVG，线性、随文字颜色） =====
const M_ICONS = {
  home: 'M3.5 10.5 12 3.6l8.5 6.9M5.4 9.3V20h13.2V9.3',
  cart: 'M3.2 4.2h2.3l2.2 10.1h9.6l2.1-7.3H6.4M9 19.4a1.3 1.3 0 1 0 0-.1M17 19.4a1.3 1.3 0 1 0 0-.1',
  order: 'M6 3.6h9l3.6 3.6v13.2H6zM9 9.2h6M9 12.6h6M9 16h3.6',
  money: 'M12 3.6v16.8M16.4 7.4c-.9-1.2-2.5-1.9-4.4-1.9-2.4 0-4.2 1.1-4.2 2.9 0 4 8.6 2.1 8.6 6 0 1.9-1.9 3-4.4 3-2 0-3.7-.8-4.6-2.1',
  user: 'M12 11.4a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8ZM4.8 20.4c.7-3.6 3.7-5.7 7.2-5.7s6.5 2.1 7.2 5.7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.2V12l3.4 2',
  wallet: 'M3.6 7.8h13.2a3.6 3.6 0 0 1 3.6 3.6v5.4a2.4 2.4 0 0 1-2.4 2.4H6a2.4 2.4 0 0 1-2.4-2.4zM3.6 7.8V6.6a2 2 0 0 1 2-2h9M16.2 13.8h1.8',
  box: 'M12 3.4 20.4 7v10L12 20.6 3.6 17V7zM3.6 7 12 10.6 20.4 7M12 10.6v10',
  truck: 'M2.8 6.6h10.4v9.6H2.8zM13.2 9.8h3.6l3.2 3.4v3H13.2M6.4 19a1.6 1.6 0 1 0 0-.2M17 19a1.6 1.6 0 1 0 0-.2',
  receipt: 'M6 3.4h12v17.2l-2.4-1.6-2.4 1.6-2.4-1.6-2.4 1.6zM9 8h6M9 11.6h6M9 15.2h3.6',
  gift: 'M3.8 8.6h16.4V12H3.8zM5.4 12h13.2v7.6H5.4zM12 8.6v11M12 8.6c-1.4-3.4-3-4.2-4.2-3.4-1.2.8-.6 2.6 1 3.4zM12 8.6c1.4-3.4 3-4.2 4.2-3.4 1.2.8.6 2.6-1 3.4z',
  bank: 'M3.6 9.8 12 4.2l8.4 5.6M5.6 9.8V19h12.8V9.8M9.4 19v-6h5.2v6',
  tool: 'M14.4 3.8a4.6 4.6 0 0 0-4 6.9L4.2 16.9l2.9 2.9 6.2-6.2a4.6 4.6 0 0 0 6.9-4l-3 1.5-2.4-2.4z',
  bell: 'M6.4 16.6V10a5.6 5.6 0 1 1 11.2 0v6.6l1.6 2H4.8zM9.6 19a2.4 2.4 0 0 0 4.8 0',
  phone: 'M6.2 3.6h3l1.4 3.6-2 1.4a10 10 0 0 0 5 5l1.4-2 3.6 1.4v3c0 1.2-1 2.2-2.2 2.2A15.4 15.4 0 0 1 4 5.8c0-1.2 1-2.2 2.2-2.2Z',
  plus: 'M12 4.6v14.8M4.6 12h14.8',
  chev: 'M9 5.4 15.6 12 9 18.6',
  edit: 'M4.2 19.8h4l10-10-4-4-10 10zM13.2 5.8l4 4',
  pin: 'M12 21s6.6-6.1 6.6-10.4A6.6 6.6 0 0 0 5.4 10.6C5.4 14.9 12 21 12 21ZM12 13a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z',
  alert: 'M12 8.4v5M12 17.2v.1M10.6 3.9 2.9 17.4a1.6 1.6 0 0 0 1.4 2.4h15.4a1.6 1.6 0 0 0 1.4-2.4L13.4 3.9a1.6 1.6 0 0 0-2.8 0Z'
};
function mIcon(name, cls) {
  const d = M_ICONS[name] || M_ICONS.dot || '';
  return '<svg class="m-ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
}
// ===== 经销商订货端（移动 H5，客户角色）=====
// 注册 5 个页面：mall-home / mall-product / mall-order / mall-fin / mall-me
// 依赖 app.js 全局：api / esc / money / today / statusTag / toast / openModal / closeModal / go / ask
// 样式在 css/mall.css；桌面宽度下由 body.is-mall 居中到 640px（底部 tabbar 由 app.js 生成）

const MALL = {
  page: 'mall-home',
  arg: null,
  refresh: null,
  cid: null,          // 客户（经销商）id
  home: null,
  me: null,
  cart: {},           // 购物车：{ [product_id]: {id,name,spec,unit,price,min,stock,image,qty,gift} }
  cartCid: null,
  cartReady: false,
  prod: { step: 'list', q: '', cat: '', list: [], cats: [], err: '' },
  ord: { status: '', detail: null },
  fin: { tab: 'statement', detail: null },
  addr: [],
  addrLoaded: false,
  co: { addrId: null, pay: '', voucher: null, shipDate: '', remark: '', reserve: false },
  tmp: null,          // 加购弹层临时状态
  as: null,           // 售后申请临时状态
  searchTimer: null,
};

// ---------- 通用小工具（都做空值兜底） ----------
function mn(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function mfirst(obj, keys, dflt) {
  if (obj && typeof obj === 'object') {
    for (let i = 0; i < keys.length; i++) {
      const v = obj[keys[i]];
      if (v !== undefined && v !== null && v !== '') return v;
    }
  }
  return dflt;
}
function marr(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') {
    const keys = ['list', 'rows', 'data', 'items', 'results', 'records'];
    for (let i = 0; i < keys.length; i++) if (Array.isArray(v[keys[i]])) return v[keys[i]];
  }
  return [];
}
function mfmt(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (isNaN(d.getTime())) return String(t);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function mdate(t) {
  if (!t) return '';
  const d = new Date(t);
  if (isNaN(d.getTime())) return String(t).slice(0, 10);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function mtag(s) {
  const t = String(s == null ? '' : s);
  if (!t) return '';
  const map = {
    '待审核': 'warn', '待确认': 'warn', '待兑现': 'warn', '待发货': 'blue', '部分发货': 'serious',
    '已发货': 'serious', '已签收': 'good', '已取消': 'crit', '已驳回': 'crit', '已通过': 'good',
    '已完成': 'good', '已确认': 'good', '已兑现': 'good', '已抵扣': 'blue', '处理中': 'blue',
  };
  if (map[t]) return '<span class="tag ' + map[t] + '">' + esc(t) + '</span>';
  return statusTag(t);
}
function mErr(e) {
  const msg = (e && e.message) ? e.message : String(e || '未知错误');
  return '<div class="m-empty">加载失败：' + esc(msg) + '</div>';
}
function mUnit(p) { return mfirst(p, ['unit', 'measure_unit'], '箱'); }
function mMin(p) { const v = mn(mfirst(p, ['min_order_qty', 'min_qty', 'moq'], 1)); return v > 0 ? v : 1; }
function mStock(p) {
  const v = mfirst(p, ['stock', 'available', 'stock_qty', 'available_qty'], null);
  return v === null || v === undefined || v === '' ? null : mn(v);
}
function mPrice(p) {
  const base = mn(mfirst(p, ['base_price', 'dist_price', 'origin_price'], 0));
  return mn(mfirst(p, ['price', 'my_price', 'sale_price', 'unit_price'], base));
}
function mOldPrice(p) { return mn(mfirst(p, ['base_price', 'dist_price', 'origin_price'], 0)); }
function mThumb(p) {
  const src = mfirst(p, ['image', 'img', 'photo', 'pic', 'thumb'], '');
  return '<div class="m-thumb"><span class="m-thumb-ph">🍶</span>'
    + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.remove()">' : '')
    + '</div>';
}
function mReadImage(file) {
  return new Promise(function (resolve, reject) {
    const rd = new FileReader();
    rd.onload = function () { resolve(rd.result); };
    rd.onerror = function () { reject(new Error('图片读取失败')); };
    rd.readAsDataURL(file);
  });
}
function mallImgShow(el) {
  if (!el || !el.src) return;
  openModal('<div class="m-img-wrap"><img class="m-img-full" src="' + esc(el.src) + '" alt="图片"></div>'
    + '<div class="m-foot-btns"><button class="m-btn" onclick="closeModal()">关闭</button></div>', 560);
}

// ---------- 客户 id / 档案 / 地址缓存 ----------
async function mallEnsureCid() {
  if (MALL.cid != null) return MALL.cid;
  try {
    const me = (await api('/mall/me')) || {};
    const c = me.customer || me.cust || me.profile || me;
    if (c && c.id != null) MALL.cid = c.id;
  } catch (e) { /* 拿不到时购物车用匿名 key */ }
  mallCartLoad(MALL.cid);
  return MALL.cid;
}
async function mallEnsureMe(force) {
  if (MALL.me && !force) return MALL.me;
  try { MALL.me = (await api('/mall/me')) || {}; } catch (e) { MALL.me = MALL.me || {}; }
  const c = MALL.me.customer || MALL.me.cust || MALL.me.profile || MALL.me;
  if (c && c.id != null) { MALL.cid = c.id; mallCartLoad(MALL.cid); }
  return MALL.me;
}
async function mallAddrs(force) {
  if (MALL.addrLoaded && !force) return MALL.addr || [];
  try { MALL.addr = marr(await api('/mall/addresses')); } catch (e) { MALL.addr = MALL.addr || []; }
  MALL.addrLoaded = true;
  return MALL.addr;
}
function mallMeCredit(c, extra) {
  const src = Object.assign({}, c || {}, extra || {});
  const limit = mn(mfirst(src, ['credit_limit', 'limit'], 0));
  const used = mn(mfirst(src, ['credit_used', 'used'], 0));
  const left = mn(mfirst(src, ['credit_left', 'left', 'available'], limit - used));
  return { limit: limit, used: used, left: left };
}

// ---------- 页面重绘 ----------
async function mallPaint() {
  const el = document.getElementById('content');
  if (!el || typeof MALL.refresh !== 'function') return;
  try { el.innerHTML = await MALL.refresh(); } catch (e) { el.innerHTML = mErr(e); }
  if (typeof applyDataLabels === 'function') applyDataLabels();
}
function mallBackBar(title, action) {
  return '<div class="m-backbar"><button class="m-back" onclick="' + (action || 'mallOrderBack()') + '">‹ 返回</button><span>'
    + esc(title || '详情') + '</span></div>';
}

// ============================================================
// 购物车（localStorage['mall_cart_' + 客户id]，页面重渲染保留）
// ============================================================
function mallCartKey() { return 'mall_cart_' + (MALL.cartCid == null ? 'anon' : MALL.cartCid); }
function mallCartLoad(cid) {
  const ncid = (cid == null || cid === '') ? null : String(cid);
  if (MALL.cartReady && ncid === MALL.cartCid) return;
  const prev = MALL.cart || {};
  MALL.cartCid = ncid;
  let obj = null;
  try {
    const raw = localStorage.getItem('mall_cart_' + (ncid == null ? 'anon' : ncid));
    obj = raw ? JSON.parse(raw) : null;
  } catch (e) { obj = null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
  // 未拿到客户 id 前加购的商品，拿到 id 后合并过来，避免丢失
  if (!Object.keys(obj).length && Object.keys(prev).length) obj = prev;
  MALL.cart = obj;
  MALL.cartReady = true;
  mallCartSave();
}
function mallCartSave() {
  try { localStorage.setItem(mallCartKey(), JSON.stringify(MALL.cart || {})); } catch (e) { /* 隐私模式忽略 */ }
}
function mallCartItems() {
  const out = [];
  const obj = MALL.cart || {};
  Object.keys(obj).forEach(function (k) {
    const it = obj[k];
    if (it && it.id != null) out.push(it);
  });
  return out;
}
function mallCartCount() { return mallCartItems().reduce(function (s, it) { return s + mn(it.qty); }, 0); }
function mallCartTotal() { return mallCartItems().reduce(function (s, it) { return s + mn(it.qty) * mn(it.price); }, 0); }
function mallCartPut(p, qty, gift) {
  const key = String(p.id);
  const old = (MALL.cart || {})[key];
  MALL.cart[key] = {
    id: p.id,
    name: p.name || '',
    spec: mfirst(p, ['spec'], ''),
    unit: mUnit(p),
    price: mPrice(p),
    min: mMin(p),
    stock: mStock(p),
    image: mfirst(p, ['image', 'img', 'photo'], ''),
    qty: old ? mn(old.qty) + qty : qty,
    gift: old ? Math.max(mn(old.gift), gift || 0) : (gift || 0),
  };
  mallCartSave();
}
function mallCartStep(id, d) {
  const it = (MALL.cart || {})[String(id)];
  if (!it) return;
  const min = Math.max(1, mn(it.min) || 1);
  let q = mn(it.qty) + d;
  if (q < min) q = min;
  it.qty = q;
  mallCartSave();
}
function mallCartDel(id) {
  delete (MALL.cart || {})[String(id)];
  mallCartSave();
  mallCartSyncAll();
}
function mallCartClear() {
  MALL.cart = {};
  mallCartSave();
  mallCartSyncAll();
}
function mallCartClearAsk() {
  if (!ask('确定清空购物车？')) return;
  mallCartClear();
}
function mallCartSyncAll() {
  mallCartBarSync();
  const sheet = document.getElementById('mCartBody');
  if (sheet) {
    sheet.innerHTML = mallCartRows() || '<div class="m-empty">购物车是空的</div>';
    const bar = document.getElementById('mCartSheetBar');
    if (bar) bar.innerHTML = mallCartSheetBtns();
  }
  const co = document.getElementById('mCoItems');
  if (co) co.innerHTML = mallCoItemsHtml();
  mallCoSumSync();
}
function mallCartBarHtml() {
  const n = mallCartCount();
  if (!n) return '';
  return '<div class="m-cart" id="mCartBar">'
    + '<div class="m-fab" onclick="mallCartSheet()"><span class="m-fab-ic">🛒</span><i class="m-badge">' + n + '</i></div>'
    + '<div class="m-cart-sum"><b>¥' + money(mallCartTotal()) + '</b><span>共 ' + n + ' 件</span></div>'
    + '<button class="m-btn primary" onclick="mallProdCheckout()">去结算</button>'
    + '</div>';
}
function mallCartBarSync() {
  const html = mallCartBarHtml();
  const old = document.getElementById('mCartBar');
  if (old) {
    if (html) old.outerHTML = html; else old.remove();
    return;
  }
  if (html) {
    const c = document.getElementById('content');
    if (c) c.insertAdjacentHTML('beforeend', html);
  }
}
function mallCartRows() {
  return mallCartItems().map(function (it) {
    return '<div class="m-item">'
      + mThumb({ image: it.image })
      + '<div class="m-item-main">'
      + '<div class="m-item-name">' + esc(it.name) + '</div>'
      + '<div class="m-item-meta">¥' + money(it.price) + ' × ' + mn(it.qty) + (mn(it.gift) ? ' · 赠 ' + mn(it.gift) : '') + '</div>'
      + '<div class="m-item-foot">'
      + '<div class="m-qty"><button type="button" onclick="mallCartStep(' + it.id + ',-1);mallCartSyncAll()">−</button>'
      + '<span>' + mn(it.qty) + '</span>'
      + '<button type="button" onclick="mallCartStep(' + it.id + ',1);mallCartSyncAll()">＋</button></div>'
      + '<span class="m-item-amt">¥' + money(mn(it.qty) * mn(it.price)) + '</span>'
      + '</div></div>'
      + '<button class="m-del" type="button" onclick="mallCartDel(' + it.id + ')">✕</button>'
      + '</div>';
  }).join('');
}
function mallCartSheetBtns() {
  const n = mallCartCount();
  return '<button class="m-btn ghost" onclick="mallCartClearAsk()">清空</button>'
    + '<button class="m-btn primary" ' + (n ? '' : 'disabled ') + 'onclick="mallCartToCheckout()">去结算' + (n ? '（' + n + '）' : '') + '</button>';
}
function mallCartSheet() {
  openModal('<h3>购物车</h3><div id="mCartBody">' + (mallCartRows() || '<div class="m-empty">购物车是空的</div>') + '</div>'
    + '<div class="m-foot-btns" id="mCartSheetBar">' + mallCartSheetBtns() + '</div>', 480);
}
function mallCartToCheckout() {
  if (!mallCartCount()) { toast('购物车是空的'); return; }
  closeModal();
  mallProdCheckout();
}

// ============================================================
// 首页 mall-home
// ============================================================
PAGES_MAP['mall-home'] = async () => {
  MALL.page = 'mall-home';
  MALL.arg = null;
  MALL.refresh = mallHomeHtml;
  try { return await mallHomeHtml(); } catch (e) { return mErr(e); }
};


// 手机端品牌横幅（banner-mall.jpg 到位后自动替换渐变占位）
function mallBrandBanner() {
  return '<div class="m-brand-banner">'
    + '<img class="mbb-img" src="assets/banner-mall.jpg" alt="" onload="this.parentNode.classList.add(\'has-img\')" onerror="this.remove()">'
    + '<div class="mbb-inner">'
    + '<div class="mbb-kicker">天津市天立独流老醋股份有限公司</div>'
    + '<div class="mbb-title">三百年老醋 · 一瓶一味</div>'
    + '<div class="mbb-sub">下单 · 对账 · 返利 · 售后</div>'
    + '</div></div>';
}

async function mallHomeHtml() {
  try {
    const home = (await api('/mall/home')) || {};
    MALL.home = home;
    const cust = home.customer || home.cust || {};
    if (cust.id != null) MALL.cid = cust.id;
    if (MALL.cid == null) {
      try {
        const me = (await mallEnsureMe(true)) || {};
        const c = me.customer || me.cust || me.profile || me;
        if (c && c.id != null) MALL.cid = c.id;
      } catch (e) { /* 忽略 */ }
    }
    mallCartLoad(MALL.cid);

    const counts = home.counts || home.todos || home.todo || {};
    const anns = marr(home.announcements || (home.announcement ? [home.announcement] : []));
    const level = mfirst(cust, ['level'], mfirst(home, ['level'], ''));
    const name = mfirst(cust, ['name'], mfirst(home, ['customer_name'], (CURRENT_USER && CURRENT_USER.name) || '经销商'));
    const company = mfirst(home, ['company_name'], mfirst(cust, ['company_name'], ''));
    const locked = !!(home.order_locked || cust.order_locked);

    const credit = home.credit || {};
    const limit = mn(mfirst(credit, ['limit', 'credit_limit'], mfirst(cust, ['credit_limit'], 0)));
    const used = mn(mfirst(credit, ['used', 'credit_used'], mfirst(cust, ['credit_used'], 0)));
    const left = mn(mfirst(credit, ['left', 'credit_left', 'available'],
      mfirst(cust, ['credit_available', 'credit_left'], limit - used)));
    const pct = limit > 0 ? Math.min(100, Math.max(0, Math.round(used / limit * 100))) : 0;
    // 欠款只用明确字段；customers.receivable 是「万元」历史字段，不能当元用
    const debt = mn(mfirst(home, ['debt', 'arrears', 'receivable_amount'], 0));

    const rebObj = home.rebate || home.rebates || {};
    const rebateAvail = mn(mfirst(rebObj, ['available', 'balance', 'left', 'pending'], mfirst(home, ['rebate_balance', 'rebate_available'], 0)));

    const sp = home.salesperson || cust.salesperson || {};
    const spName = mfirst(sp, ['name'], mfirst(cust, ['salesperson_name'], ''));
    const spPhone = mfirst(sp, ['phone', 'mobile', 'tel'], mfirst(cust, ['salesperson_phone'], ''));
    const unread = mallCount(counts, ['未读消息', 'unread', 'unread_count', 'messages'], mn(mfirst(home, ['unread', 'unread_count'], 0)));

    const kpi = [
      { ic: 'clock', label: '待审核', v: mallCount(counts, ['待审核', 'audit', 'pending_audit', 'to_audit', 'wait_audit']), go: "go('mall-order',{status:'待审核'})" },
      { ic: 'box', label: '待发货', v: mallCount(counts, ['待发货', 'ship', 'to_ship', 'wait_ship']), go: "go('mall-order',{status:'待发货'})" },
      { ic: 'receipt', label: '待对账', v: mallCount(counts, ['待对账', 'statement', 'to_statement', 'pending_statement']), go: "go('mall-fin')" },
      { ic: 'bell', label: '未读消息', v: unread, go: 'mallMsgOpen()' },
    ];
    const mini = [
      { ic: 'truck', label: '已发货', v: mallCount(counts, ['已发货', 'shipped', 'shipping']), go: "go('mall-order',{status:'已发货'})" },
      { ic: 'tool', label: '售后中', v: mallCount(counts, ['售后处理中', 'aftersale', 'aftersales', 'aftersale_open', 'after_sale', 'aftersale_pending']), go: "go('mall-order',{status:'售后'})" },
      { ic: 'gift', label: '返利余额', money: rebateAvail, go: "go('mall-fin',{tab:'rebate'})" },
      { ic: 'bank', label: '授信剩余', money: left, go: "go('mall-me')" },
    ];
    const kpiGrid = kpi.map(function (c) {
      const n = c.v ? String(c.v) : '0';
      return '<div class="mk-tile' + (c.v > 0 ? ' has' : '') + '" onclick="' + c.go + '">'
        + '<span class="mk-ic">' + mIcon(c.ic) + '</span>'
        + '<span class="mk-num">' + n + '</span>'
        + '<span class="mk-label">' + c.label + '</span>'
        + '</div>';
    }).join('');
    const miniRow = mini.map(function (c) {
      const n = c.money !== undefined ? '¥' + money(c.money) : (c.v ? String(c.v) : '0');
      return '<div class="mk-mini" onclick="' + c.go + '">'
        + '<span class="mk-mini-ic">' + mIcon(c.ic) + '</span>'
        + '<span class="mk-mini-num">' + n + '</span>'
        + '<span class="mk-mini-label">' + c.label + '</span>'
        + '</div>';
    }).join('');

    const ticker = anns.length
      ? '<div class="m-ann-bar" onclick="mallAnnOpen()"><span class="m-ann-ic">' + mIcon('bell') + '</span><span class="m-ann-txt">'
        + esc(anns[0].title || anns[0].content || (typeof anns[0] === 'string' ? anns[0] : '') || '公告')
        + '</span><span class="m-ann-arrow">' + mIcon('chev') + '</span></div>'
      : '<div class="m-ann-bar"><span class="m-ann-ic">' + mIcon('bell') + '</span><span class="m-ann-txt">暂无公告</span></div>';

    const annList = anns.length
      ? anns.slice(0, 2).map(mallAnnItem).join('')
        + (anns.length > 2
          ? '<div class="m-ann-more" id="mAnnMore">' + anns.slice(2).map(mallAnnItem).join('') + '</div>'
            + '<div class="m-center"><button class="m-btn ghost" onclick="mallAnnToggle(this)">展开全部</button></div>'
          : '')
      : '<div class="m-empty">暂无公告</div>';

    return mallBrandBanner()
      + '<div class="m-idcard">'
      + '<div class="m-id-main">'
      + '<div class="m-id-kicker">经销商</div>'
      + '<div class="m-id-name">' + esc(name) + '</div>'
      + '<div class="m-id-meta">'
      + (level ? '<span class="m-tag gold">' + esc(level) + ' 级</span>' : '')
      + '<span class="m-tag">' + (mfirst(cust, ['settle_mode'], '现款') === '赊销' ? '赊销' : '现款') + '结算</span>'
      + (locked ? '<span class="m-tag danger">已锁单</span>' : '')
      + '</div>'
      + '</div>'
      + '<div class="m-id-seal">' + esc(String(name || '经').slice(0, 1)) + '</div>'
      + '</div>'
      + (locked ? '<div class="m-lockbar">' + mIcon('alert') + ' 已暂停订货，请联系业务员处理后再下单</div>' : '')
      + '<div class="m-sec-h"><b>待办</b><span>共 ' + (kpi.reduce(function (a, b) { return a + (b.v || 0); }, 0)) + ' 项</span></div>'
      + '<div class="mk-grid">' + kpiGrid + '</div>'
      + '<div class="mk-mini-row">' + miniRow + '</div>'
      + '<div class="m-card m-credit">'
      + '<div class="m-credit-top"><span class="m-label">授信额度</span><span class="m-credit-num">¥' + money(limit) + '</span></div>'
      + '<div class="m-progress' + (pct >= 90 ? ' warn' : '') + '"><i style="width:' + pct + '%"></i></div>'
      + '<div class="m-credit-foot"><span>已用 <b>¥' + money(used) + '</b></span><span>可用 <b class="gold-text">¥' + money(left) + '</b></span></div>'
      + (debt > 0 ? '<div class="m-note">当前欠款 ¥' + money(debt) + '</div>' : '')
      + '</div>'
      + '<div class="m-card m-acts">'
      + mallAct('cart', '去订货', "go('mall-product')")
      + mallAct('order', '我的订单', "go('mall-order')")
      + mallAct('receipt', '对账单', "go('mall-fin')")
      + mallAct('gift', '返利', "go('mall-fin',{tab:'rebate'})")
      + (spPhone
        ? '<a class="m-act" href="tel:' + esc(spPhone) + '"><span class="m-act-ic">' + mIcon('phone') + '</span><em>联系业务员</em></a>'
        : '<div class="m-act" onclick="toast(\'未设置业务员电话\')"><span class="m-act-ic">' + mIcon('phone') + '</span><em>联系业务员</em></div>')
      + '</div>'
      + (spName ? '<div class="m-note m-sp">专属业务员 ' + esc(spName) + (spPhone ? ' · ' + esc(spPhone) : '') + '</div>' : '')
      + '<div class="m-card">'
      + '<div class="m-card-h"><b>公告</b><span class="m-link" onclick="mallAnnOpen()">全部</span></div>'
      + annList + '</div>';
  } catch (e) {
    return mErr(e);
  }
}

function mallAct(ic, label, goExpr) {
  return '<div class="m-act" onclick="' + goExpr + '">'
    + '<span class="m-act-ic">' + mIcon(ic) + '</span><em>' + label + '</em></div>';
}

function mallCount(counts, keys, dflt) {
  if (counts && typeof counts === 'object') {
    for (let i = 0; i < keys.length; i++) {
      const v = counts[keys[i]];
      if (v !== undefined && v !== null && v !== '') return mn(v);
    }
  }
  return dflt === undefined ? 0 : dflt;
}
function mallAnnItem(a) {
  if (typeof a === 'string') a = { title: a };
  a = a || {};
  const title = a.title || a.content || '';
  const content = (a.content && a.content !== title) ? a.content : '';
  return '<div class="m-ann">'
    + '<div class="m-ann-h"><b>' + esc(title) + '</b>' + (a.type ? '<span class="tag">' + esc(a.type) + '</span>' : '') + '</div>'
    + (content ? '<div class="m-ann-c">' + esc(content) + '</div>' : '')
    + '<div class="m-ann-t">' + mfmt(a.created_at || a.start_at) + '</div>'
    + '</div>';
}
function mallAnnToggle(btn) {
  const box = document.getElementById('mAnnMore');
  if (!box) return;
  const on = box.classList.toggle('on');
  btn.textContent = on ? '收起' : '展开全部';
}

// ============================================================
// 商品中心 mall-product（列表 / 结算 同页切换）
// ============================================================
PAGES_MAP['mall-product'] = async (arg) => {
  MALL.page = 'mall-product';
  MALL.arg = arg || null;
  MALL.prod.step = (arg && arg.step) ? arg.step : 'list';
  MALL.prod.q = '';
  MALL.prod.cat = '';
  MALL.prod.err = '';
  MALL.refresh = mallProdHtml;
  try { return await mallProdHtml(); } catch (e) { return mErr(e); }
};

async function mallProdHtml() {
  await mallEnsureCid();
  mallCartLoad(MALL.cid);
  if (MALL.prod.step === 'checkout') return await mallCheckoutHtml();
  try {
    await mallProdEnsureCats();
    await mallProdLoad();
    return mallProdListPage();
  } catch (e) {
    return mErr(e);
  }
}
async function mallProdEnsureCats() {
  if (MALL.prod.cats.length) return;
  let cats = [];
  try { cats = marr(await api('/mall/categories')); } catch (e) { cats = []; }
  cats = cats.map(function (c) { return typeof c === 'string' ? { code: c, name: c } : c; }).filter(Boolean);
  if (!cats.length) {
    cats = [
      { code: 'vinegar_bulk', name: '基础散醋' },
      { code: 'gift', name: '礼盒' },
      { code: 'derived', name: '衍生' },
      { code: 'material', name: '赠品物料' }
    ];
  }
  if (!cats.some(function (c) { return !c.code; })) cats.unshift({ code: '', name: '全部' });
  MALL.prod.cats = cats;
}
async function mallProdLoad() {
  const qs = [];
  if (MALL.prod.q) qs.push('q=' + encodeURIComponent(MALL.prod.q));
  if (MALL.prod.cat) qs.push('cat_code=' + encodeURIComponent(MALL.prod.cat));
  MALL.prod.err = '';
  try {
    MALL.prod.list = marr(await api('/mall/products' + (qs.length ? '?' + qs.join('&') : '')));
  } catch (e) {
    MALL.prod.list = [];
    MALL.prod.err = e.message || '商品加载失败';
  }
}
function mallProdListPage() {
  return '<div class="m-prod-page">'
    + '<div class="m-searchbar"><input class="m-search" type="search" placeholder="搜索商品名称 / 编码" value="' + esc(MALL.prod.q) + '" oninput="mallProdSearch(this.value)" /></div>'
    + '<div class="m-chips" id="mProdChips">' + mallChipsHtml() + '</div>'
    + '<div id="mProdList">' + mallProdListHtml() + '</div>'
    + mallCartBarHtml()
    + '</div>';
}
function mallChipsHtml() {
  const cur = MALL.prod.cat || '';
  return (MALL.prod.cats || []).map(function (c) {
    const code = c.code || '';
    return '<button class="m-chip' + (cur === code ? ' on' : '') + '" data-code="' + esc(code) + '" onclick="mallProdCat(this.dataset.code)">'
      + esc(c.name || code || '全部') + '</button>';
  }).join('');
}
function mallChipsPaint() {
  const box = document.getElementById('mProdChips');
  if (box) box.innerHTML = mallChipsHtml();
}
function mallProdListPaint() {
  const box = document.getElementById('mProdList');
  if (box) box.innerHTML = mallProdListHtml();
  mallCartBarSync();
}
function mallProdSearch(v) {
  MALL.prod.q = String(v || '').trim();
  clearTimeout(MALL.searchTimer);
  MALL.searchTimer = setTimeout(async function () {
    await mallProdLoad();
    mallProdListPaint();
  }, 300);
}
function mallProdCat(code) {
  MALL.prod.cat = code || '';
  mallProdLoad().then(function () {
    mallChipsPaint();
    mallProdListPaint();
  });
}
function mallProdById(id) {
  const list = MALL.prod.list || [];
  for (let i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
  return null;
}
function mallProdListHtml() {
  if (MALL.prod.err) return '<div class="m-empty">加载失败：' + esc(MALL.prod.err) + '</div>';
  const list = MALL.prod.list || [];
  if (!list.length) return '<div class="m-empty">没有找到商品<br><span class="m-note">换个关键词或分类试试</span></div>';
  return list.map(mallProdCard).join('');
}
function mallProdCard(p) {
  const price = mPrice(p);
  const old = mOldPrice(p);
  const unit = mUnit(p);
  const minQ = mMin(p);
  const stock = mStock(p);
  const low = stock !== null && stock < minQ;
  const spec = mfirst(p, ['spec'], '');
  return '<div class="m-card m-prod" onclick="mallProdAdd(' + p.id + ')">'
    + mThumb(p)
    + '<div class="m-prod-main">'
    + '<div class="m-prod-name">' + esc(p.name || '') + '</div>'
    + '<div class="m-prod-meta">' + esc(spec || '') + (spec ? ' · ' : '') + esc(unit)
    + (minQ > 1 ? ' · ' + minQ + esc(unit) + '起订' : '') + '</div>'
    + '<div class="m-prod-foot">'
    + '<span class="m-price"><i>¥</i>' + money(price) + (old > price ? '<span class="m-price-old">¥' + money(old) + '</span>' : '') + '</span>'
    + '<span class="m-stock' + (low ? ' low' : '') + '">' + (low ? '缺货可预订' : (stock === null ? '' : '库存 ' + stock)) + '</span>'
    + '</div></div>'
    + '<button class="m-add" type="button" onclick="event.stopPropagation();mallProdAdd(' + p.id + ')">＋</button>'
    + '</div>';
}

async function mallProdAdd(id) {
  const p = mallProdById(id);
  if (!p) return;
  let detail = p;
  try {
    const r = await api('/mall/products/' + id);
    const d = (r && r.product) ? r.product : r;
    if (d && (d.id != null || d.name)) detail = Object.assign({}, p, d);
  } catch (e) { /* 详情失败就用列表数据 */ }
  MALL.tmp = { product: detail, qty: Math.max(1, mMin(detail)), gift: false };
  openModal(mallAddHtml(), 480);
}
function mallAddHtml() {
  const t = MALL.tmp || {};
  const p = t.product || {};
  const minQ = Math.max(1, mMin(p));
  const qty = mn(t.qty);
  const price = mPrice(p);
  const unit = mUnit(p);
  const tiers = Array.isArray(p.tiers) ? p.tiers : [];
  const bad = qty < minQ;
  return '<div id="mAddBody">'
    + '<div class="m-add-head">' + mThumb(p)
    + '<div class="m-add-info"><div class="m-prod-name">' + esc(p.name || '') + '</div>'
    + '<div class="m-prod-meta">' + esc(mfirst(p, ['spec'], '')) + ' · ' + esc(unit) + '</div>'
    + '<div class="m-price"><i>¥</i>' + money(price) + '<span class="m-unit">/' + esc(unit) + '</span></div></div>'
    + '</div>'
    + (tiers.length
      ? '<div class="m-tier"><div class="m-tier-t">阶梯价</div>' + tiers.map(function (tr) {
        return '<div class="m-tier-row"><span>' + mn(tr.min_qty) + esc(unit) + '起</span><b>¥' + money(tr.price) + '</b></div>';
      }).join('') + '</div>'
      : '')
    + '<div class="m-row m-between m-add-qty">'
    + '<span class="m-label">数量（' + esc(unit) + '）</span>'
    + '<div class="m-qty"><button type="button" onclick="mallAddStep(-1)">−</button>'
    + '<input type="number" inputmode="numeric" value="' + qty + '" oninput="mallAddQtyInput(this)">'
    + '<button type="button" onclick="mallAddStep(1)">＋</button></div>'
    + '</div>'
    + '<div class="m-note" id="mAddTip">' + (bad ? '起订量 ' + minQ + esc(unit) : '起订量 ' + minQ + esc(unit)) + '</div>'
    + '<label class="m-switch"><input type="checkbox" ' + (t.gift ? 'checked ' : '') + 'onchange="mallAddGift(this.checked)"><span>附带赠品 / 试饮 1 件（不计价）</span></label>'
    + '<div class="m-subtotal"><span>小计</span><b class="m-price" id="mAddSub">¥' + money(qty * price) + '</b></div>'
    + '<div class="m-foot-btns">'
    + '<button class="m-btn ghost" onclick="closeModal()">取消</button>'
    + '<button class="m-btn primary" id="mAddBtn" ' + (bad ? 'disabled ' : '') + 'onclick="mallAddConfirm()">' + (bad ? '低于起订量 ' + minQ : '加入购物车') + '</button>'
    + '</div></div>';
}
function mallAddStep(d) {
  const t = MALL.tmp;
  if (!t) return;
  t.qty = Math.max(0, mn(t.qty) + d);
  mallAddPaint();
}
function mallAddPaint() {
  const body = document.getElementById('mAddBody');
  if (body) body.outerHTML = mallAddHtml();
}
function mallAddQtyInput(el) {
  const t = MALL.tmp;
  if (!t) return;
  t.qty = Math.max(0, Number(el.value) || 0);
  mallAddSync();
}
function mallAddSync() {
  const t = MALL.tmp;
  if (!t) return;
  const p = t.product || {};
  const minQ = Math.max(1, mMin(p));
  const bad = mn(t.qty) < minQ;
  const sub = document.getElementById('mAddSub');
  if (sub) sub.textContent = '¥' + money(mn(t.qty) * mPrice(p));
  const btn = document.getElementById('mAddBtn');
  if (btn) {
    btn.disabled = bad;
    btn.textContent = bad ? '低于起订量 ' + minQ : '加入购物车';
  }
}
function mallAddGift(on) {
  if (MALL.tmp) MALL.tmp.gift = !!on;
}
function mallAddConfirm() {
  const t = MALL.tmp;
  if (!t) return;
  const p = t.product || {};
  const minQ = Math.max(1, mMin(p));
  if (mn(t.qty) < minQ) { toast('低于起订量 ' + minQ + mUnit(p)); return; }
  mallCartPut(p, mn(t.qty), t.gift ? 1 : 0);
  closeModal();
  toast('已加入购物车');
  mallCartSyncAll();
}
function mallProdCheckout() {
  if (!mallCartCount()) { toast('购物车是空的'); return; }
  MALL.prod.step = 'checkout';
  MALL.addrLoaded = false;
  if (!MALL.co.shipDate) MALL.co.shipDate = today();
  mallPaint();
}
function mallProdListBack() {
  MALL.prod.step = 'list';
  mallPaint();
}

// ---------- 结算 ----------
async function mallCheckoutHtml() {
  try {
    const items = mallCartItems();
    if (!items.length) {
      return '<div class="m-empty">购物车是空的</div><div class="m-center"><button class="m-btn primary" onclick="mallProdListBack()">去订货</button></div>';
    }
    const addrs = await mallAddrs(true);
    if (MALL.co.addrId == null) {
      const def = addrs.filter(function (a) { return a.is_default; })[0] || addrs[0];
      if (def) MALL.co.addrId = def.id;
    }
    let addr = null;
    for (let i = 0; i < addrs.length; i++) if (String(addrs[i].id) === String(MALL.co.addrId)) addr = addrs[i];
    if (!addr) addr = addrs.filter(function (a) { return a.is_default; })[0] || addrs[0] || null;

    const me = await mallEnsureMe();
    const c = me.customer || me.cust || me.profile || me;
    const settleMode = mfirst(c, ['settle_mode'], '现款');
    // 授信开关：/mall/me 返回 credit.enabled；兼容顶层 credit_enabled；GET /mall/home 亦带 customer.credit_enabled
    const creditEnabled = (me.credit && me.credit.enabled !== undefined)
      ? !!me.credit.enabled
      : (c.credit_enabled !== undefined ? !!c.credit_enabled
        : (me.credit_enabled !== undefined ? !!me.credit_enabled : true));
    const canCredit = settleMode === '赊销' && creditEnabled;
    if (!canCredit) MALL.co.pay = '现款';
    else if (!MALL.co.pay) MALL.co.pay = '赊销';

    const cr = mallMeCredit(c, me.credit || (MALL.home && MALL.home.credit) || {});
    const total = mallCartTotal();
    const after = cr.left - total;
    const needReserve = mallNeedReserve();
    const pay = MALL.co.pay || '现款';

    const addrHtml = addr
      ? '<div class="m-addr-main"><div class="m-addr-h">' + esc(addr.name || addr.contact || '收货地址')
        + (addr.is_default ? '<span class="tag blue">默认</span>' : '') + '</div>'
        + '<div class="m-note">' + esc(addr.contact || '') + ' ' + esc(addr.phone || '') + '</div>'
        + '<div class="m-note">' + esc(((addr.region || '') + ' ' + (addr.addr || '')).trim()) + '</div></div>'
        + '<span class="m-arrow">›</span>'
      : '<div class="m-addr-main"><div class="m-addr-h">请选择收货地址</div><div class="m-note">点击选择或新增收货地址</div></div><span class="m-arrow">›</span>';

    return '<div class="m-co-page">'
      + '<div class="m-steps">'
      + '<div class="m-steps-i on"><b>1</b><span>购物车</span></div>'
      + '<div class="m-steps-i on"><b>2</b><span>填写订单</span></div>'
      + '<div class="m-steps-i"><b>3</b><span>提交</span></div>'
      + '</div>'
      + '<div class="m-card m-addr" onclick="mallAddrPick()">' + addrHtml + '</div>'
      + '<div class="m-card"><div class="m-card-h"><b>商品</b><span class="m-note">共 ' + mallCartCount() + ' 件</span></div>'
      + '<div id="mCoItems">' + mallCoItemsHtml() + '</div></div>'
      + '<div class="m-card">'
      + '<div class="m-field"><label>期望发货日期</label><input type="date" value="' + esc(MALL.co.shipDate || today()) + '" onchange="MALL.co.shipDate=this.value"></div>'
      + '<div class="m-field"><label>订单备注</label><input maxlength="100" placeholder="选填，如送货时间要求" value="' + esc(MALL.co.remark || '') + '" oninput="MALL.co.remark=this.value"></div>'
      + '<div class="m-field"><label>支付方式</label><div class="m-chips" id="mPayOpts">'
      + '<button class="m-chip' + (pay === '现款' ? ' on' : '') + '" onclick="mallPayPick(\'现款\')">现款</button>'
      + '<button class="m-chip' + (pay === '赊销' ? ' on' : '') + '" ' + (canCredit ? '' : 'disabled ') + 'onclick="mallPayPick(\'赊销\')">赊销' + (canCredit ? '' : '（未开通）') + '</button>'
      + '</div></div>'
      + '<div id="mPayVoucherBlock" style="display:' + (pay === '现款' ? 'block' : 'none') + '">'
      + '<label class="m-upload" for="mPayVoucher">📷 上传付款凭证（≤10MB）</label>'
      + '<input type="file" id="mPayVoucher" accept="image/*" class="m-file" onchange="mallVoucherPick(this)">'
      + '<div id="mVoucherBox">' + (MALL.co.voucher ? '<img class="m-voucher" src="' + esc(MALL.co.voucher) + '" onclick="mallImgShow(this)" alt="付款凭证">' : '') + '</div>'
      + '</div>'
      + '<div id="mPayCreditBlock" style="display:' + (pay === '赊销' ? 'block' : 'none') + '">'
      + '<div class="m-note">本单预计占用授信 <b>¥' + money(total) + '</b>，可用 ¥' + money(cr.left) + '</div>'
      + '<div class="m-note' + (after < 0 ? ' warn' : '') + '" id="mCreditHint">' + (after < 0
        ? '⚠ 超出可用授信 ¥' + money(Math.abs(after)) + '，可能被驳回，建议先回款或改用现款'
        : '提交后剩余可用约 ¥' + money(after)) + '</div>'
      + '</div>'
      + '<div class="m-note' + (needReserve ? ' warn' : ' m-hide') + '">' + (needReserve ? '⚠ 部分商品库存不足，提交后将按预订单排产' : '') + '</div>'
      + '</div>'
      + '<div class="m-card"><div class="m-kv m-kv-strong"><span>合计（不含赠品）</span><b>¥<span id="mCoTotal">' + money(total) + '</span></b></div></div>'
      + '<div class="m-bar"><div class="m-bar-sum"><span>合计</span><b>¥<span id="mCoBarTotal">' + money(total) + '</span></b></div>'
      + '<button class="m-btn primary" onclick="mallSubmitOrder()">提交订单</button></div>'
      + '</div>';
  } catch (e) {
    return mErr(e);
  }
}
function mallCoItemsHtml() {
  const items = mallCartItems();
  if (!items.length) return '<div class="m-empty">购物车是空的</div>';
  return items.map(function (it) {
    return '<div class="m-item">' + mThumb({ image: it.image })
      + '<div class="m-item-main"><div class="m-item-name">' + esc(it.name) + '</div>'
      + '<div class="m-item-meta">¥' + money(it.price) + ' / ' + esc(it.unit || '箱') + (mn(it.gift) ? ' · 赠 ' + mn(it.gift) : '') + '</div>'
      + '<div class="m-item-foot">'
      + '<div class="m-qty"><button type="button" onclick="mallCoStep(' + it.id + ',-1)">−</button><span>' + mn(it.qty) + '</span>'
      + '<button type="button" onclick="mallCoStep(' + it.id + ',1)">＋</button></div>'
      + '<span class="m-item-amt">¥' + money(mn(it.qty) * mn(it.price)) + '</span>'
      + '</div></div>'
      + '<button class="m-del" type="button" onclick="mallCoDel(' + it.id + ')">✕</button>'
      + '</div>';
  }).join('');
}
function mallCoStep(id, d) {
  mallCartStep(id, d);
  const box = document.getElementById('mCoItems');
  if (box) box.innerHTML = mallCoItemsHtml();
  mallCoSumSync();
}
function mallCoDel(id) {
  delete (MALL.cart || {})[String(id)];
  mallCartSave();
  if (!mallCartCount()) { mallPaint(); return; }
  const box = document.getElementById('mCoItems');
  if (box) box.innerHTML = mallCoItemsHtml();
  mallCoSumSync();
}
function mallCoSumSync() {
  const total = mallCartTotal();
  const a = document.getElementById('mCoTotal');
  if (a) a.textContent = money(total);
  const b = document.getElementById('mCoBarTotal');
  if (b) b.textContent = money(total);
  const hint = document.getElementById('mCreditHint');
  if (hint) {
    let left = 0;
    try {
      const me = MALL.me || {};
      const c = me.customer || me.cust || me.profile || me;
      left = mallMeCredit(c, me.credit || {}).left;
    } catch (e) { left = 0; }
    const after = left - total;
    hint.className = 'm-note' + (after < 0 ? ' warn' : '');
    hint.textContent = after < 0 ? '⚠ 超出可用授信 ¥' + money(Math.abs(after)) + '，可能被驳回' : '提交后剩余可用约 ¥' + money(after);
  }
}
function mallPayPick(mode) {
  if (mode === '赊销') {
    const me = MALL.me || {};
    const c = me.customer || me.cust || me.profile || me;
    const canCredit = mfirst(c, ['settle_mode'], '现款') === '赊销' && me.credit_enabled !== false;
    if (!canCredit) { toast('当前未开通赊销，请联系业务员'); return; }
  }
  MALL.co.pay = mode;
  const opts = document.querySelectorAll('#mPayOpts .m-chip');
  for (let i = 0; i < opts.length; i++) opts[i].classList.toggle('on', opts[i].textContent.indexOf(mode) === 0);
  const v = document.getElementById('mPayVoucherBlock');
  const cr = document.getElementById('mPayCreditBlock');
  if (v) v.style.display = mode === '现款' ? 'block' : 'none';
  if (cr) cr.style.display = mode === '赊销' ? 'block' : 'none';
}
function mallNeedReserve() {
  return mallCartItems().some(function (it) {
    return it.stock !== null && it.stock !== undefined && (mn(it.qty) + mn(it.gift)) > mn(it.stock);
  });
}
async function mallVoucherPick(input) {
  const f = input.files && input.files[0];
  const box = document.getElementById('mVoucherBox');
  if (!f) { MALL.co.voucher = null; if (box) box.innerHTML = ''; return; }
  if (f.size > 10 * 1024 * 1024) { toast('付款凭证不能超过 10MB'); input.value = ''; return; }
  try {
    const data = await mReadImage(f);
    MALL.co.voucher = data;
    if (box) box.innerHTML = '<img class="m-voucher" src="' + esc(data) + '" onclick="mallImgShow(this)" alt="付款凭证">';
    toast('凭证已选择');
  } catch (e) {
    toast(e.message || '图片读取失败');
  }
}
async function mallSubmitOrder() {
  if (!mallCartCount()) { toast('购物车是空的'); return; }
  const pay = MALL.co.pay || '现款';
  if (pay === '现款' && !MALL.co.voucher) { toast('请先上传付款凭证'); return; }
  const items = mallCartItems().map(function (it) { return { product_id: it.id, qty: mn(it.qty), gift: mn(it.gift) }; });
  if (!items.length) { toast('购物车是空的'); return; }
  const body = {
    items: items,
    ship_date: MALL.co.shipDate || today(),
    remark: MALL.co.remark || '',
    pay_voucher: pay === '现款' ? (MALL.co.voucher || null) : null,
    address_id: MALL.co.addrId || null,
    is_reserve: !!mallNeedReserve(),
  };
  if (MALL.cid != null) body.customer_id = MALL.cid;
  try {
    const r = await api('/mall/orders', { method: 'POST', body: body });
    mallCartClear();
    MALL.co.voucher = null;
    MALL.co.remark = '';
    MALL.prod.step = 'list';
    toast('下单成功，等待审核');
    const oid = r && (r.id || r.order_id || (r.order && r.order.id));
    if (oid != null) go('mall-order', oid); else go('mall-order');
  } catch (e) {
    toast(e.message);
  }
}

// ============================================================
// 我的订单 mall-order
// ============================================================
PAGES_MAP['mall-order'] = async (arg) => {
  MALL.page = 'mall-order';
  MALL.arg = arg || null;
  if (arg && typeof arg === 'object') {
    if (arg.status !== undefined) MALL.ord.status = arg.status || '';
    MALL.ord.detail = (arg.id != null) ? arg.id : null;
  } else if (arg != null && arg !== '') {
    MALL.ord.detail = arg;
  } else {
    MALL.ord.detail = null;
    MALL.ord.status = '';
  }
  MALL.refresh = mallOrderHtml;
  try { return await mallOrderHtml(); } catch (e) { return mErr(e); }
};

async function mallOrderHtml() {
  await mallEnsureCid();
  if (MALL.ord.detail != null) return await mallOrderDetailHtml(MALL.ord.detail);
  if (MALL.ord.status === '售后') return await mallAftersaleListHtml();
  let rows = [];
  try {
    const qs = '?status=' + encodeURIComponent(MALL.ord.status || '') + '&page=1&pageSize=50';
    rows = marr(await api('/mall/orders' + qs));
  } catch (e) {
    return mallOrderTabsHtml() + mErr(e);
  }
  return mallOrderTabsHtml()
    + (rows.length ? rows.map(mallOrderCard).join('') : '<div class="m-empty">暂无订单</div>');
}
function mallOrderTabsHtml() {
  const ts = [['', '全部'], ['待审核', '待审核'], ['待发货', '待发货'], ['已发货', '已发货'], ['已签收', '已签收'], ['售后', '售后']];
  const cur = MALL.ord.status || '';
  return '<div class="m-tabs">' + ts.map(function (t) {
    return '<button class="m-tab' + (cur === t[0] ? ' on' : '') + '" data-s="' + esc(t[0]) + '" onclick="mallOrderTab(this.dataset.s)">' + t[1] + '</button>';
  }).join('') + '</div>';
}
function mallOrderTab(s) {
  MALL.ord.status = s || '';
  MALL.ord.detail = null;
  mallPaint();
}
function mallOrderBack() {
  MALL.ord.detail = null;
  mallPaint();
}
function mallOrderCard(o) {
  const items = marr(o.items);
  const first = items[0] || {};
  const count = mn(mfirst(o, ['item_count'], items.length)) || items.length;
  const summary = mfirst(o, ['first_product_name', 'product_name'], mfirst(first, ['product_name', 'name'], count ? count + ' 件商品' : '订单'));
  const more = count > 1 ? ' 等 ' + count + ' 项' : '';
  const qty = mn(mfirst(o, ['total_qty', 'qty'], items.reduce(function (s, it) { return s + mn(it.qty); }, 0)));
  const amount = mn(mfirst(o, ['total_amount', 'amount'], 0));
  const canCancel = o.status === '待审核' && o.can_cancel !== false;
  const canSign = ['已发货', '部分发货'].indexOf(o.status) >= 0 && (o.can_sign === true || o.can_sign === undefined);
  const canAs = ['已发货', '已签收', '部分发货'].indexOf(o.status) >= 0;
  const acts = (canCancel || canSign || o.delivery_no || canAs)
    ? '<div class="m-acts" onclick="event.stopPropagation()">'
      + (canCancel ? '<button class="m-btn" onclick="mallOrderCancel(' + o.id + ')">取消订单</button>' : '')
      + (canSign ? '<button class="m-btn primary" onclick="mallOrderSign(' + o.id + ')">确认签收</button>' : '')
      + (o.delivery_no ? '<button class="m-btn ghost" onclick="mallOrderLogistics(' + o.id + ')">查看物流</button>' : '')
      + (canAs ? '<button class="m-btn ghost" onclick="mallAsOpen(' + o.id + ')">申请售后</button>' : '')
      + '</div>'
    : '';
  return '<div class="m-card m-order" onclick="mallOrderOpen(' + o.id + ')">'
    + '<div class="m-row m-between"><span class="m-order-no">' + esc(o.order_no || '') + '</span>' + mtag(o.status) + '</div>'
    + '<div class="m-order-prod">' + esc(summary) + esc(more) + '</div>'
    + '<div class="m-row m-between m-order-foot"><span class="muted">' + mfmt(o.created_at) + ' · 共 ' + qty + ' 件</span>'
    + '<b class="m-order-amt">¥' + money(amount) + '</b></div>'
    + acts
    + '</div>';
}
function mallOrderOpen(id) { go('mall-order', id); }

async function mallOrderDetailHtml(id) {
  let o = null;
  try {
    const r = await api('/mall/orders/' + id);
    o = (r && r.order) ? r.order : r;
  } catch (e) {
    return mallBackBar('订单详情') + mErr(e);
  }
  if (!o) return mallBackBar('订单详情') + mErr(new Error('订单不存在'));
  const items = marr(o.items);
  const qty = items.reduce(function (s, it) { return s + mn(it.qty); }, 0);
  const sub = items.reduce(function (s, it) {
    return s + (it.amount != null ? mn(it.amount) : mn(it.qty) * mn(it.price));
  }, 0);
  const total = mn(mfirst(o, ['total_amount'], 0)) || sub;
  const logs = marr(o.logs || o.order_logs || o.status_logs);
  const ships = marr(o.shipments || o.ship_records);
  const addrText = mallOrderAddr(o);
  const canCancel = o.status === '待审核' && o.can_cancel !== false;
  const canSign = ['已发货', '部分发货'].indexOf(o.status) >= 0 && (o.can_sign === true || o.can_sign === undefined);
  const canAs = ['已发货', '已签收', '部分发货'].indexOf(o.status) >= 0;

  const itemHtml = items.length
    ? items.map(function (it) {
      return '<div class="m-item"><div class="m-item-main">'
        + '<div class="m-item-name">' + esc(it.product_name || it.name || '') + '</div>'
        + '<div class="m-item-meta">' + esc(it.spec || '') + (it.unit ? ' · ' + esc(it.unit) : '')
        + (it.sku ? ' · ' + esc(it.sku) : '') + '</div>'
        + '<div class="m-item-meta">¥' + money(it.price) + ' × ' + mn(it.qty)
        + (mn(it.gift) ? ' · 赠 ' + mn(it.gift) : '')
        + (it.price_source ? ' <span class="tag">' + esc(it.price_source) + '</span>' : '') + '</div>'
        + '</div><span class="m-item-amt">¥' + money(it.amount != null ? it.amount : mn(it.qty) * mn(it.price)) + '</span></div>';
    }).join('')
    : '<div class="m-empty">无商品明细</div>';

  const shipHtml = ships.length
    ? '<div class="m-card"><div class="m-card-h"><b>发货记录</b></div>'
      + ships.map(function (s) {
        return '<div class="m-ship"><div class="m-row m-between"><b>' + esc(s.carrier || '—') + '</b>'
          + '<span class="muted">' + mfmt(s.shipped_at_text || s.shipped_at) + '</span></div>'
          + '<div class="m-note">物流单号：' + esc(s.delivery_no || '—') + '</div>'
          + (s.note ? '<div class="m-note">' + esc(s.note) + '</div>' : '') + '</div>';
      }).join('') + '</div>'
    : '';
  const logHtml = logs.length
    ? '<div class="m-card"><div class="m-card-h"><b>状态流转</b></div><div class="m-timeline">'
      + logs.map(function (l, i) {
        return '<div class="m-step' + (i === 0 ? ' on' : '') + '">'
          + '<div class="m-step-x">' + esc(l.to_status || l.status || '') + (l.note ? ' <span class="muted">' + esc(l.note) + '</span>' : '') + '</div>'
          + '<div class="m-step-t">' + mfmt(l.created_at) + (l.operator_name ? ' · ' + esc(l.operator_name) : '') + '</div>'
          + '</div>';
      }).join('') + '</div></div>'
    : '';
  const vouHtml = o.pay_voucher
    ? '<div class="m-card"><div class="m-card-h"><b>支付凭证</b></div>'
      + '<img class="m-voucher" src="' + esc(o.pay_voucher) + '" onclick="mallImgShow(this)" alt="支付凭证"></div>'
    : '';

  return mallBackBar('订单详情')
    + '<div class="m-card"><div class="m-row m-between"><span class="m-order-no">' + esc(o.order_no || '') + '</span>' + mtag(o.status) + '</div>'
    + '<div class="m-note">下单时间 ' + mfmt(o.created_at) + '</div>'
    + (o.reject_reason ? '<div class="m-note warn">驳回原因：' + esc(o.reject_reason) + '</div>' : '')
    + (o.cancel_reason ? '<div class="m-note warn">取消原因：' + esc(o.cancel_reason) + '</div>' : '')
    + (o.shortage ? '<div class="m-note warn">⚠ 下单时库存不足，已按预订单处理</div>' : '')
    + '</div>'
    + '<div class="m-card"><div class="m-card-h"><b>商品明细</b><span class="m-note">共 ' + qty + ' 件</span></div>'
    + itemHtml
    + '<div class="m-total"><div class="m-kv"><span>商品金额</span><b>¥' + money(sub) + '</b></div>'
    + '<div class="m-kv m-kv-strong"><span>订单合计</span><b>¥' + money(total) + '</b></div></div></div>'
    + '<div class="m-card"><div class="m-card-h"><b>收货信息</b></div>'
    + '<div class="m-addr-line">' + esc(addrText) + '</div>'
    + (o.ship_date ? '<div class="m-note">期望发货 ' + esc(o.ship_date) + '</div>' : '')
    + (o.remark ? '<div class="m-note">备注：' + esc(o.remark) + '</div>' : '')
    + (o.settle_mode ? '<div class="m-note">结算方式：' + esc(o.settle_mode) + '</div>' : '')
    + '</div>'
    + shipHtml + logHtml + vouHtml
    + (canCancel || canSign || o.delivery_no || canAs
      ? '<div class="m-acts m-acts-line">'
        + (canCancel ? '<button class="m-btn" onclick="mallOrderCancel(' + o.id + ')">取消订单</button>' : '')
        + (canSign ? '<button class="m-btn primary" onclick="mallOrderSign(' + o.id + ')">确认签收</button>' : '')
        + (o.delivery_no ? '<button class="m-btn ghost" onclick="mallOrderLogistics(' + o.id + ')">查看物流</button>' : '')
        + (canAs ? '<button class="m-btn ghost" onclick="mallAsOpen(' + o.id + ')">申请售后</button>' : '')
        + '</div>'
      : '');
}
function mallOrderAddr(o) {
  const a = o.address || o.shipping_address || o.recv_address;
  if (a && typeof a === 'object') {
    const parts = [mfirst(a, ['name'], ''), mfirst(a, ['contact'], ''), mfirst(a, ['phone'], ''), ((a.region || '') + ' ' + (a.addr || '')).trim()];
    const txt = parts.filter(function (x) { return !!String(x).trim(); }).join(' ');
    if (txt) return txt;
  }
  if (typeof a === 'string' && a.trim()) return a;
  const s = mfirst(o, ['address_text', 'address', 'recv_address'], '');
  return (typeof s === 'string' && s.trim()) ? s : '未填写收货地址';
}
async function mallOrderCancel(id) {
  if (!ask('确定取消该订单吗？')) return;
  try {
    await api('/mall/orders/' + id + '/cancel', { method: 'POST', body: { reason: '客户取消' } });
    toast('订单已取消');
    await mallPaint();
  } catch (e) { toast(e.message); }
}
async function mallOrderSign(id) {
  if (!ask('确认已收到货物并签收？')) return;
  try {
    await api('/mall/orders/' + id + '/sign', { method: 'POST', body: {} });
    toast('已确认签收');
    await mallPaint();
  } catch (e) { toast(e.message); }
}
async function mallOrderLogistics(id) {
  try {
    const r = await api('/mall/orders/' + id);
    const o = (r && r.order) ? r.order : (r || {});
    const ships = marr(o.shipments);
    openModal('<h3>物流信息</h3>'
      + '<div class="m-kv"><span>承运商</span><b>' + esc(o.carrier || '—') + '</b></div>'
      + '<div class="m-kv"><span>物流单号</span><b>' + esc(o.delivery_no || '—') + '</b></div>'
      + '<div class="m-note">发货时间 ' + mfmt(o.shipped_at) + '</div>'
      + (ships.length ? ships.map(function (s) {
        return '<div class="m-ship"><div class="m-note">' + esc(s.carrier || '') + ' · ' + esc(s.delivery_no || '')
          + ' · ' + mfmt(s.shipped_at) + '</div></div>';
      }).join('') : '')
      + '<div class="m-foot-btns"><button class="m-btn" onclick="closeModal()">关闭</button></div>', 460);
  } catch (e) { toast(e.message); }
}

// ---------- 售后 ----------
async function mallAftersaleListHtml() {
  let rows = [];
  try { rows = marr(await api('/mall/aftersales')); } catch (e) { return mallOrderTabsHtml() + mErr(e); }
  return mallOrderTabsHtml()
    + (rows.length ? rows.map(mallAsCard).join('') : '<div class="m-empty">暂无售后记录</div>');
}
function mallAsCard(a) {
  return '<div class="m-card m-order" onclick="mallAsDetail(' + a.id + ')">'
    + '<div class="m-row m-between"><span class="m-order-no">' + esc(a.as_no || '') + '</span>' + mtag(a.status) + '</div>'
    + '<div class="m-order-prod">' + esc(a.type || '') + ' · 诉求：' + esc(a.demand || '')
    + (a.order_no ? ' · 订单 ' + esc(a.order_no) : '') + '</div>'
    + '<div class="m-row m-between m-order-foot"><span class="muted">' + mfmt(a.created_at) + '</span>'
    + '<b class="m-order-amt">¥' + money(a.amount) + '</b></div>'
    + '</div>';
}
async function mallAsDetail(id) {
  try {
    const r = await api('/mall/aftersales/' + id);
    const a = (r && r.aftersale) ? r.aftersale : (r || {});
    const items = marr((r && r.items) || a.items);
    openModal('<h3>售后 ' + esc(a.as_no || '') + '</h3>'
      + '<div class="m-row m-between mb16">' + mtag(a.status) + '<span class="muted">' + mfmt(a.created_at) + '</span></div>'
      + '<div class="m-kv"><span>类型</span><b>' + esc(a.type || '—') + '</b></div>'
      + '<div class="m-kv"><span>诉求</span><b>' + esc(a.demand || '—') + '</b></div>'
      + '<div class="m-kv"><span>关联订单</span><b>' + esc(a.order_no || '—') + '</b></div>'
      + (a.review_note ? '<div class="m-kv"><span>审核意见</span><b>' + esc(a.review_note) + '</b></div>' : '')
      + (items.length ? '<div class="m-sub-h">售后商品</div>' + items.map(function (it) {
        return '<div class="m-kv"><span>' + esc(it.product_name || '') + ' × ' + mn(it.qty) + '</span><span class="muted">' + esc(it.reason || '') + '</span></div>';
      }).join('') : '')
      + (a.photos ? '<div class="m-sub-h">照片</div><div class="m-photos">' + mallPhotoList(a.photos) + '</div>' : '')
      + '<div class="m-foot-btns"><button class="m-btn" onclick="closeModal()">关闭</button></div>', 520);
  } catch (e) { toast(e.message); }
}
function mallPhotoList(photos) {
  let arr = photos;
  if (typeof photos === 'string') arr = photos.split(',').filter(function (x) { return !!x.trim(); });
  arr = marr(arr);
  return arr.map(function (src) {
    return '<img src="' + esc(src) + '" alt="售后照片" onclick="mallImgShow(this)">';
  }).join('');
}
async function mallAsOpen(orderId) {
  try {
    const r = await api('/mall/orders/' + orderId);
    const o = (r && r.order) ? r.order : r;
    const items = marr(o && o.items);
    if (!items.length) { toast('该订单没有可申请售后的商品'); return; }
    MALL.as = { orderId: orderId, order: o, items: items, idx: 0, qty: Math.max(1, mn(items[0].qty)), type: '破损', demand: '补发', photos: [] };
    openModal(mallAsHtml(), 540);
  } catch (e) { toast(e.message); }
}
function mallAsHtml() {
  const s = MALL.as;
  if (!s) return '';
  const it = s.items[s.idx] || {};
  const maxQ = Math.max(1, mn(it.qty));
  return '<div id="mAsBody">'
    + '<h3>申请售后</h3>'
    + '<div class="m-field"><label>商品</label><select onchange="mallAsPick(this.value)">'
    + s.items.map(function (x, i) {
      return '<option value="' + i + '"' + (i === s.idx ? ' selected' : '') + '>' + esc(x.product_name || x.name || ('商品 ' + (i + 1))) + '</option>';
    }).join('') + '</select></div>'
    + '<div class="m-field"><label>数量（本单 ' + maxQ + '）</label>'
    + '<div class="m-qty"><button type="button" onclick="mallAsQty(-1)">−</button>'
    + '<input type="number" inputmode="numeric" value="' + s.qty + '" oninput="mallAsQtyInput(this)">'
    + '<button type="button" onclick="mallAsQty(1)">＋</button></div></div>'
    + '<div class="m-field"><label>问题类型</label><div class="m-chips" id="mAsTypes">'
    + ['破损', '少货', '质量问题'].map(function (t) {
      return '<button type="button" class="m-chip' + (s.type === t ? ' on' : '') + '" data-t="' + t + '" onclick="mallAsType(this.dataset.t)">' + t + '</button>';
    }).join('') + '</div></div>'
    + '<div class="m-field"><label>诉求</label><div class="m-chips" id="mAsDemands">'
    + ['补发', '扣款'].map(function (t) {
      return '<button type="button" class="m-chip' + (s.demand === t ? ' on' : '') + '" data-t="' + t + '" onclick="mallAsDemand(this.dataset.t)">' + t + '</button>';
    }).join('') + '</div></div>'
    + '<div class="m-field"><label>照片（最多 5 张）</label>'
    + '<label class="m-upload" for="mAsPhotos">📷 添加照片</label>'
    + '<input type="file" id="mAsPhotos" accept="image/*" multiple class="m-file" onchange="mallAsPhotos(this)">'
    + '<div class="m-photos" id="mAsPhotoBox">' + mallAsPhotoHtml() + '</div></div>'
    + '<div class="m-foot-btns"><button class="m-btn ghost" onclick="closeModal()">取消</button>'
    + '<button class="m-btn primary" onclick="mallAsSubmit()">提交申请</button></div>'
    + '</div>';
}
function mallAsPhotoHtml() {
  const s = MALL.as;
  if (!s || !s.photos.length) return '';
  return s.photos.map(function (src, i) {
    return '<span class="m-photo"><img src="' + esc(src) + '" alt="照片"><i class="m-photo-del" onclick="mallAsPhotoDel(' + i + ')">✕</i></span>';
  }).join('');
}
function mallAsPick(i) {
  const s = MALL.as;
  if (!s) return;
  s.idx = Number(i) || 0;
  s.qty = Math.max(1, mn((s.items[s.idx] || {}).qty));
  mallAsPaint();
}
function mallAsQty(d) {
  const s = MALL.as;
  if (!s) return;
  const maxQ = Math.max(1, mn((s.items[s.idx] || {}).qty));
  s.qty = Math.min(maxQ, Math.max(1, mn(s.qty) + d));
  mallAsPaint();
}
function mallAsQtyInput(el) {
  const s = MALL.as;
  if (!s) return;
  const maxQ = Math.max(1, mn((s.items[s.idx] || {}).qty));
  s.qty = Math.min(maxQ, Math.max(1, Number(el.value) || 1));
}
function mallAsType(t) {
  const s = MALL.as; if (!s) return;
  s.type = t;
  mallAsChips('mAsTypes', t);
}
function mallAsDemand(t) {
  const s = MALL.as; if (!s) return;
  s.demand = t;
  mallAsChips('mAsDemands', t);
}
function mallAsChips(id, active) {
  const box = document.getElementById(id);
  if (!box) return;
  const chips = box.querySelectorAll('.m-chip');
  for (let i = 0; i < chips.length; i++) chips[i].classList.toggle('on', chips[i].dataset.t === active);
}
function mallAsPaint() {
  const box = document.getElementById('mAsBody');
  if (!box) return;
  const html = mallAsHtml();
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const next = tmp.firstChild;
  // 保留当前照片预览由 mallAsHtml 重新生成
  box.parentNode.replaceChild(next, box);
}
async function mallAsPhotos(input) {
  const s = MALL.as;
  if (!s) return;
  const files = Array.prototype.slice.call(input.files || []);
  input.value = '';
  if (!files.length) return;
  const room = 5 - s.photos.length;
  if (room <= 0) { toast('最多上传 5 张照片'); return; }
  for (let i = 0; i < files.length && i < room; i++) {
    const f = files[i];
    if (f.size > 10 * 1024 * 1024) { toast('单张照片不能超过 10MB'); continue; }
    try { s.photos.push(await mReadImage(f)); } catch (e) { toast('图片读取失败'); }
  }
  const box = document.getElementById('mAsPhotoBox');
  if (box) box.innerHTML = mallAsPhotoHtml();
}
function mallAsPhotoDel(i) {
  const s = MALL.as;
  if (!s) return;
  s.photos.splice(i, 1);
  const box = document.getElementById('mAsPhotoBox');
  if (box) box.innerHTML = mallAsPhotoHtml();
}
async function mallAsSubmit() {
  const s = MALL.as;
  if (!s) return;
  const it = s.items[s.idx] || {};
  const productId = it.product_id != null ? it.product_id : it.id;
  const body = {
    order_id: s.orderId,
    type: s.type,
    demand: s.demand,
    items: [{
      product_id: productId,
      product_name: it.product_name || it.name || '',
      qty: mn(s.qty),
      reason: s.type,
    }],
    photos: s.photos.slice(),
  };
  try {
    const r = await api('/mall/aftersales', { method: 'POST', body: body });
    MALL.as = null;
    closeModal();
    toast('售后申请已提交' + (r && r.as_no ? '：' + r.as_no : ''));
    await mallPaint();
  } catch (e) { toast(e.message); }
}

// ============================================================
// 对账与返利 mall-fin
// ============================================================
PAGES_MAP['mall-fin'] = async (arg) => {
  MALL.page = 'mall-fin';
  MALL.arg = arg || null;
  if (arg && typeof arg === 'object') {
    if (arg.tab) MALL.fin.tab = arg.tab;
    MALL.fin.detail = (arg.detail != null) ? arg.detail : ((arg.id != null) ? arg.id : null);
  } else if (typeof arg === 'number') {
    MALL.fin.detail = arg;
  } else if (!arg) {
    MALL.fin.detail = null;
  }
  MALL.refresh = mallFinHtml;
  try { return await mallFinHtml(); } catch (e) { return mErr(e); }
};

async function mallFinHtml() {
  await mallEnsureCid();
  if (MALL.fin.detail != null) return await mallStmtDetailHtml(MALL.fin.detail);
  const tabs = '<div class="m-tabs">'
    + '<button class="m-tab' + (MALL.fin.tab === 'statement' ? ' on' : '') + '" onclick="mallFinTab(\'statement\')">对账单</button>'
    + '<button class="m-tab' + (MALL.fin.tab === 'rebate' ? ' on' : '') + '" onclick="mallFinTab(\'rebate\')">返利</button>'
    + '</div>';
  return tabs + (MALL.fin.tab === 'rebate' ? await mallRebateView() : await mallStmtList());
}
function mallFinTab(t) {
  MALL.fin.tab = t;
  MALL.fin.detail = null;
  mallPaint();
}
function mallFinOpen(id) {
  MALL.fin.detail = id;
  mallPaint();
}
function mallFinBack() {
  MALL.fin.detail = null;
  mallPaint();
}
async function mallStmtList() {
  let rows = [];
  try { rows = marr(await api('/mall/statements')); } catch (e) { return mErr(e); }
  if (!rows.length) return '<div class="m-empty">暂无对账单</div>';
  return rows.map(function (s) {
    return '<div class="m-card m-stmt" onclick="mallFinOpen(' + s.id + ')">'
      + '<div class="m-row m-between"><b>' + esc(s.period || '') + '</b>' + mtag(s.status || '待确认') + '</div>'
      + '<div class="m-kv"><span>本期订货</span><b>¥' + money(s.order_amount) + '</b></div>'
      + '<div class="m-kv"><span>本期回款</span><b>¥' + money(s.payment_amount) + '</b></div>'
      + '<div class="m-kv"><span>返利抵扣</span><b>¥' + money(s.rebate_amount) + '</b></div>'
      + '<div class="m-kv m-kv-strong"><span>期末欠款</span><b>¥' + money(s.end_amount) + '</b></div>'
      + '</div>';
  }).join('');
}
async function mallStmtDetailHtml(id) {
  let s = null;
  let items = [];
  try {
    const r = await api('/mall/statements/' + id);
    s = (r && r.statement) ? r.statement : r;
    items = marr((r && r.items) || (s && s.items));
  } catch (e) {
    return mallBackBar('对账单', 'mallFinBack()') + mErr(e);
  }
  if (!s) return mallBackBar('对账单', 'mallFinBack()') + mErr(new Error('对账单不存在'));
  const kinds = [['order', '订货'], ['payment', '回款'], ['rebate', '返利'], ['adjust', '调整']];
  const body = kinds.map(function (k) {
    const list = items.filter(function (it) { return String(it.kind) === k[0]; });
    if (!list.length) return '';
    return '<div class="m-sub-h">' + k[1] + '明细</div>' + list.map(function (it) {
      return '<div class="m-kv m-kv-item"><span>' + esc(it.ref_no || it.note || '')
        + '<em class="muted">' + mdate(it.happen_date) + '</em></span><b>¥' + money(it.amount) + '</b></div>';
    }).join('');
  }).join('');
  return mallBackBar('对账单', 'mallFinBack()')
    + '<div class="m-card"><div class="m-row m-between"><b>' + esc(s.period || '') + '</b>' + mtag(s.status || '') + '</div>'
    + '<div class="m-kv"><span>期初欠款</span><b>¥' + money(s.begin_amount) + '</b></div>'
    + '<div class="m-kv"><span>本期订货</span><b>¥' + money(s.order_amount) + '</b></div>'
    + '<div class="m-kv"><span>本期回款</span><b>¥' + money(s.payment_amount) + '</b></div>'
    + '<div class="m-kv"><span>返利抵扣</span><b>¥' + money(s.rebate_amount) + '</b></div>'
    + '<div class="m-kv m-kv-strong"><span>期末欠款</span><b>¥' + money(s.end_amount) + '</b></div>'
    + (s.confirmed_at ? '<div class="m-note">确认时间 ' + mfmt(s.confirmed_at) + '</div>' : '')
    + '</div>'
    + '<div class="m-card"><div class="m-card-h"><b>明细</b></div>'
    + (body || '<div class="m-empty">暂无明细</div>') + '</div>';
}
async function mallRebateView() {
  let r = null;
  try { r = await api('/mall/rebates'); } catch (e) { return mErr(e); }
  const obj = (r && !Array.isArray(r)) ? r : {};
  const ledger = marr(obj.ledger || obj.list || obj.rows || (Array.isArray(r) ? r : []));
  const sm = obj.summary || obj.total || {};
  const sumBy = function (fn) {
    return ledger.reduce(function (acc, x) { return acc + (fn(x) ? mn(x.rebate_amount || x.amount) : 0); }, 0);
  };
  const available = mn(mfirst(sm, ['available', 'left', 'pending'], sumBy(function (x) { return String(x.status || '').indexOf('待') === 0; })));
  const settled = mn(mfirst(sm, ['settled', 'used', 'done'], sumBy(function (x) { return /已(兑现|抵扣)/.test(String(x.status || '')); })));
  const total = mn(mfirst(sm, ['total', 'sum'], available + settled));
  return '<div class="m-card m-rebate">'
    + '<div class="m-rebate-t">可用返利</div>'
    + '<div class="m-rebate-big">¥' + money(available) + '</div>'
    + '<div class="m-row m-between m-rebate-sub"><span>已兑现 ¥' + money(settled) + '</span><span>累计 ¥' + money(total) + '</span></div>'
    + '</div>'
    + '<div class="m-card"><div class="m-card-h"><b>返利台账</b></div>'
    + (ledger.length
      ? ledger.map(function (x) {
        return '<div class="m-kv m-kv-item"><span>' + esc(x.period || '')
          + (x.policy_name ? ' · ' + esc(x.policy_name) : '')
          + (mfirst(x, ['achieved', 'base_value'], '') !== '' ? ' · 基数 ' + money(mfirst(x, ['achieved', 'base_value'], 0)) : '')
          + '<em class="muted">' + mfmt(x.settled_at || x.created_at) + '</em></span>'
          + '<b>¥' + money(x.rebate_amount || x.amount) + ' ' + mtag(x.status || '待兑现') + '</b></div>';
      }).join('')
      : '<div class="m-empty">暂无返利记录</div>')
    + '</div>';
}

// ============================================================
// 我的 mall-me
// ============================================================
PAGES_MAP['mall-me'] = async () => {
  MALL.page = 'mall-me';
  MALL.arg = null;
  MALL.refresh = mallMeHtml;
  try { return await mallMeHtml(); } catch (e) { return mErr(e); }
};

async function mallMeHtml() {
  try {
    await mallEnsureCid();
    const me = await mallEnsureMe(true);
    const c = me.customer || me.cust || me.profile || me;
    const u = me.user || CURRENT_USER || {};
    const name = mfirst(c, ['name', 'contact'], mfirst(u, ['name'], '经销商'));
    const company = mfirst(c, ['company_name', 'company'], '');
    const level = mfirst(c, ['level'], '');
    const phone = mfirst(c, ['phone', 'mobile'], mfirst(u, ['phone'], ''));
    const contact = mfirst(c, ['contact'], '');
    const cr = mallMeCredit(c, me.credit || {});
    // 欠款取最近一期对账单期末数；customers.receivable 是「万元」历史字段，不作金额展示
    let debt = null;
    try {
      const stl = marr(await api('/mall/statements'));
      if (stl.length) debt = mn(stl[0].end_amount);
    } catch (e) { debt = null; }
    const pct = cr.limit > 0 ? Math.min(100, Math.max(0, Math.round(cr.used / cr.limit * 100))) : 0;
    const sp = me.salesperson || c.salesperson || {};
    const spName = mfirst(sp, ['name'], mfirst(c, ['salesperson_name'], ''));
    const spPhone = mfirst(sp, ['phone', 'mobile'], mfirst(c, ['salesperson_phone'], ''));
    const addrs = await mallAddrs(true);
    let notif = [];
    try { notif = marr(await api('/mall/notifications')); } catch (e) { notif = []; }
    const unread = notif.filter(function (n) { return !n.read_at; }).length;
    const settleMode = mfirst(c, ['settle_mode'], '现款');

    return '<div class="m-idcard big">'
      + '<div class="m-id-main">'
      + '<div class="m-id-kicker">' + esc(company || '经销商') + '</div>'
      + '<div class="m-id-name">' + esc(name) + '</div>'
      + '<div class="m-id-meta">'
      + '<span class="m-tag gold">' + (settleMode === '赊销' ? '赊销结算' : '现款结算') + '</span>'
      + (level ? '<span class="m-tag">' + esc(level) + ' 级</span>' : '')
      + (phone ? '<span class="m-tag">' + esc(phone) + '</span>' : '')
      + (contact ? '<span class="m-tag">' + esc(contact) + '</span>' : '')
      + '</div>'
      + (spName ? '<div class="m-id-sp">专属业务员 ' + esc(spName)
        + (spPhone ? ' · <a href="tel:' + esc(spPhone) + '">' + esc(spPhone) + '</a>' : '') + '</div>' : '')
      + '</div>'
      + '<div class="m-id-seal">' + esc(String(name || '经').slice(0, 1)) + '</div>'
      + '</div>'
      + '<div class="m-card m-credit">'
      + '<div class="m-row m-between"><span class="m-label">授信额度</span><span class="m-credit-num">¥' + money(cr.limit) + '</span></div>'
      + '<div class="m-progress' + (pct >= 90 ? ' warn' : '') + '"><i style="width:' + pct + '%"></i></div>'
      + '<div class="m-row m-between m-credit-sub"><span>已用 ¥' + money(cr.used) + '</span><span>可用 <b>¥' + money(cr.left) + '</b></span></div>'
      + (debt !== null
        ? '<div class="m-row m-between m-credit-debt"><span>当前欠款（上期期末）</span><b class="' + (debt > 0 ? 'warn-text' : '') + '">¥' + money(debt) + '</b></div>'
        : '')
      + '</div>'
      + '<div class="m-card"><div class="m-card-h"><b>收货地址</b>'
      + '<button class="m-btn ghost" onclick="mallAddrForm(null)">＋ 新增</button></div>'
      + (addrs.length ? addrs.map(mallAddrRow).join('') : '<div class="m-empty">还没有收货地址</div>')
      + '</div>'
      + '<div class="m-card m-links">'
      + '<div class="m-link-row" onclick="mallAnnOpen()"><span class="m-link-ic">' + mIcon('bell') + '</span><span>公告</span><span class="arr">' + mIcon('chev') + '</span></div>'
      + '<div class="m-link-row" onclick="mallMsgOpen()"><span class="m-link-ic">' + mIcon('alert') + '</span><span>消息中心</span>'
      + (unread ? '<i class="m-pill">' + unread + '</i>' : '') + '<span class="arr">' + mIcon('chev') + '</span></div>'
      + '<div class="m-link-row" onclick="mallMeEdit()"><span class="m-link-ic">' + mIcon('edit') + '</span><span>修改联系人 / 手机号</span><span class="arr">' + mIcon('chev') + '</span></div>'
      + '</div>'
      + '<button class="m-btn danger block" onclick="logout()">退出登录</button>'
      + '<div class="m-foot-note">天津天立 · 经销商订货端</div>';
  } catch (e) {
    return mErr(e);
  }
}
function mallAddrRow(a) {
  const line = ((a.region || '') + ' ' + (a.addr || '')).trim();
  return '<div class="m-addr-item">'
    + '<div class="m-addr-main"><div class="m-addr-h">' + esc(a.name || a.contact || '收货地址')
    + (a.is_default ? '<span class="tag blue">默认</span>' : '') + '</div>'
    + '<div class="m-note">' + esc(a.contact || '') + ' ' + esc(a.phone || '') + '</div>'
    + '<div class="m-note">' + esc(line) + '</div></div>'
    + '<div class="m-addr-acts">'
    + '<button onclick="mallAddrForm(' + a.id + ')">编辑</button>'
    + (a.is_default ? '' : '<button onclick="mallAddrDefault(' + a.id + ')">设默认</button>')
    + '<button class="danger" onclick="mallAddrDel(' + a.id + ')">删除</button>'
    + '</div></div>';
}
function mallAddrForm(id) {
  const list = MALL.addr || [];
  let a = null;
  if (id != null) {
    for (let i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) a = list[i];
  }
  const v = function (k) { return esc((a && a[k] != null) ? a[k] : ''); };
  openModal('<h3>' + (a ? '编辑' : '新增') + '收货地址</h3>'
    + '<div class="m-form">'
    + '<div class="m-field"><label>收货人 / 配送点</label><input id="mAdName" maxlength="40" value="' + v('name') + '" placeholder="如：张三 / 城南仓库"></div>'
    + '<div class="m-field"><label>联系人</label><input id="mAdContact" maxlength="20" value="' + v('contact') + '" placeholder="联系人姓名"></div>'
    + '<div class="m-field"><label>手机号</label><input id="mAdPhone" type="tel" maxlength="20" value="' + v('phone') + '" placeholder="配送联系电话"></div>'
    + '<div class="m-field"><label>省市区</label><input id="mAdRegion" maxlength="40" value="' + v('region') + '" placeholder="如：天津市 静海区"></div>'
    + '<div class="m-field"><label>详细地址</label><input id="mAdAddr" maxlength="80" value="' + v('addr') + '" placeholder="街道、门牌号"></div>'
    + '<label class="m-switch"><input type="checkbox" id="mAdDef"' + (a && a.is_default ? ' checked' : '') + '><span>设为默认地址</span></label>'
    + '</div>'
    + '<div class="m-foot-btns"><button class="m-btn ghost" onclick="closeModal()">取消</button>'
    + '<button class="m-btn primary" onclick="mallAddrSave(' + (a ? a.id : 'null') + ')">保存</button></div>', 480);
}
async function mallAddrSave(id) {
  const val = function (elId) { const el = document.getElementById(elId); return el ? String(el.value || '').trim() : ''; };
  const defEl = document.getElementById('mAdDef');
  const body = {
    name: val('mAdName'),
    contact: val('mAdContact'),
    phone: val('mAdPhone'),
    region: val('mAdRegion'),
    addr: val('mAdAddr'),
    is_default: !!(defEl && defEl.checked),
  };
  if (!body.name && !body.contact) { toast('请填写收货人或联系人'); return; }
  if (!body.phone) { toast('请填写手机号'); return; }
  if (!body.addr) { toast('请填写详细地址'); return; }
  try {
    let r = null;
    if (id != null) r = await api('/mall/addresses/' + id, { method: 'PUT', body: body });
    else r = await api('/mall/addresses', { method: 'POST', body: body });
    closeModal();
    MALL.addrLoaded = false;
    await mallAddrs(true);
    if (id == null && r && r.id != null) MALL.co.addrId = r.id;
    toast('地址已保存');
    await mallPaint();
  } catch (e) { toast(e.message); }
}
async function mallAddrDel(id) {
  if (!ask('确定删除该收货地址？')) return;
  try {
    await api('/mall/addresses/' + id, { method: 'DELETE' });
    MALL.addrLoaded = false;
    if (String(MALL.co.addrId) === String(id)) MALL.co.addrId = null;
    await mallAddrs(true);
    toast('已删除');
    await mallPaint();
  } catch (e) { toast(e.message); }
}
async function mallAddrDefault(id) {
  try {
    await api('/mall/addresses/' + id, { method: 'PUT', body: { is_default: true } });
    MALL.addrLoaded = false;
    await mallAddrs(true);
    toast('已设为默认');
    await mallPaint();
  } catch (e) { toast(e.message); }
}
async function mallAddrPick() {
  const addrs = await mallAddrs();
  const cur = MALL.co.addrId;
  openModal('<h3>选择收货地址</h3>'
    + (addrs.length ? addrs.map(function (a) {
      return '<div class="m-addr-pick' + (String(a.id) === String(cur) ? ' on' : '') + '" onclick="mallAddrChoose(' + a.id + ')">'
        + '<div class="m-addr-h">' + esc(a.name || a.contact || '收货地址')
        + (a.is_default ? '<span class="tag blue">默认</span>' : '') + '</div>'
        + '<div class="m-note">' + esc(a.contact || '') + ' ' + esc(a.phone || '') + '</div>'
        + '<div class="m-note">' + esc(((a.region || '') + ' ' + (a.addr || '')).trim()) + '</div>'
        + '</div>';
    }).join('') : '<div class="m-empty">还没有收货地址</div>')
    + '<div class="m-foot-btns"><button class="m-btn ghost" onclick="mallAddrForm(null)">＋ 新增地址</button>'
    + '<button class="m-btn" onclick="closeModal()">取消</button></div>', 480);
}
function mallAddrChoose(id) {
  MALL.co.addrId = id;
  closeModal();
  mallPaint();
}
function mallMeEdit() {
  const me = MALL.me || {};
  const c = me.customer || me.cust || me.profile || me;
  const u = me.user || CURRENT_USER || {};
  const contact = mfirst(c, ['contact'], '');
  const phone = mfirst(c, ['phone', 'mobile'], mfirst(u, ['phone'], ''));
  openModal('<h3>修改联系人 / 手机号</h3>'
    + '<div class="m-form">'
    + '<div class="m-field"><label>联系人</label><input id="mMeContact" maxlength="20" value="' + esc(contact) + '" placeholder="联系人姓名"></div>'
    + '<div class="m-field"><label>手机号</label><input id="mMePhone" type="tel" maxlength="20" value="' + esc(phone) + '" placeholder="手机号"></div>'
    + '</div>'
    + '<div class="m-foot-btns"><button class="m-btn ghost" onclick="closeModal()">取消</button>'
    + '<button class="m-btn primary" onclick="mallMeSave()">保存</button></div>', 420);
}
async function mallMeSave() {
  const contact = (document.getElementById('mMeContact') || {}).value || '';
  const phone = (document.getElementById('mMePhone') || {}).value || '';
  if (!phone.trim()) { toast('请填写手机号'); return; }
  try {
    await api('/mall/me', { method: 'PUT', body: { contact: contact.trim(), phone: phone.trim() } });
    closeModal();
    toast('已保存');
    await mallPaint();
  } catch (e) { toast(e.message); }
}

// ---------- 公告 / 消息（首页与「我的」共用） ----------
async function mallAnnOpen() {
  let rows = [];
  try { rows = marr(await api('/mall/announcements')); } catch (e) { toast(e.message); return; }
  openModal('<h3>公告</h3>'
    + (rows.length ? rows.map(mallAnnItem).join('') : '<div class="m-empty">暂无公告</div>')
    + '<div class="m-foot-btns"><button class="m-btn" onclick="closeModal()">关闭</button></div>', 560);
}
async function mallMsgOpen() {
  let rows = [];
  try { rows = marr(await api('/mall/notifications')); } catch (e) { toast(e.message); return; }
  openModal('<h3>消息中心</h3>'
    + (rows.length
      ? '<div class="m-msg-list">' + rows.map(function (n) {
        return '<div class="m-msg' + (n.read_at ? '' : ' unread') + '" onclick="mallMsgRead(' + n.id + ', this)">'
          + '<div class="m-msg-h"><b>' + esc(n.title || '') + '</b>' + (n.read_at ? '' : '<i class="m-dot"></i>') + '</div>'
          + (n.content ? '<div class="m-msg-c">' + esc(n.content) + '</div>' : '')
          + '<div class="m-msg-t">' + mfmt(n.created_at) + '</div>'
          + '</div>';
      }).join('') + '</div>'
      : '<div class="m-empty">暂无消息</div>')
    + '<div class="m-foot-btns"><button class="m-btn" onclick="closeModal()">关闭</button></div>', 560);
}
async function mallMsgRead(id, el) {
  if (!el || !el.classList.contains('unread')) return;
  try {
    await api('/mall/notifications/' + id + '/read', { method: 'POST', body: {} });
    el.classList.remove('unread');
    const d = el.querySelector('.m-dot');
    if (d) d.remove();
    const pill = document.querySelector('.m-pill');
    if (pill) {
      const n = mn(pill.textContent) - 1;
      if (n > 0) pill.textContent = n; else pill.remove();
    }
  } catch (e) { toast(e.message); }
}
