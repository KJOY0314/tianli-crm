// 小程序接口契约自测：真实登录 + 只读接口 + 形状断言
// 用法：BASE=http://47.94.5.75 U=客户1 P=123456 node scripts/mp_api_check.js
const BASE = process.env.BASE || 'http://47.94.5.75';
const USER = process.env.U || '客户1';
const PASS = process.env.P || '123456';

let token = '';

async function call(path, opt = {}) {
  const res = await fetch(BASE + path, {
    method: opt.method || 'GET',
    headers: Object.assign(
      { 'Content-Type': 'application/json' },
      token ? { Authorization: 'Bearer ' + token } : {},
      opt.headers || {}
    ),
    body: opt.body ? JSON.stringify(opt.body) : undefined,
  });
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

const problems = [];
function need(cond, msg) { if (!cond) problems.push(msg); }

(async () => {
  // 1. 登录
  const login = await call('/api/login', { method: 'POST', body: { username: USER, password: PASS } });
  need(login.status === 200, `login status=${login.status}`);
  need(login.data && login.data.token, 'login 无 token');
  need(login.data && login.data.user && login.data.user.role, 'login 无 user.role');
  token = login.data && login.data.token;
  console.log('login:', login.status, login.data && login.data.user && login.data.user.role);

  // 2. 首页
  const home = await call('/api/mall/home');
  need(home.status === 200, `home status=${home.status}`);
  const h = home.data || {};
  need(h.customer && typeof h.customer === 'object', 'home.customer 缺失');
  need(h.todo && typeof h.todo === 'object', 'home.todo 缺失');
  need('pending_audit' in (h.todo || {}), 'home.todo.pending_audit 缺失');
  need(Array.isArray(h.announcements), 'home.announcements 非数组');
  need(typeof h.customer.credit_available === 'number', 'home.customer.credit_available 缺失');
  need(typeof h.customer.credit_used === 'number', 'home.customer.credit_used 缺失');
  need(h.rebate && 'available' in h.rebate, 'home.rebate.available 缺失');
  need(typeof h.unread === 'number', 'home.unread 缺失');
  console.log('home keys:', Object.keys(h).join(','));

  // 3. 商品与分类
  const prods = await call('/api/mall/products');
  need(prods.status === 200 && Array.isArray(prods.data), `products status=${prods.status}`);
  const p0 = (prods.data || [])[0] || {};
  ['id', 'name', 'price', 'unit', 'min_order_qty', 'available', 'cat_code'].forEach(k =>
    need(k in p0, `products[0].${k} 缺失`));
  need(!('retail_price' in p0), 'products 泄露 retail_price');
  const cats = await call('/api/mall/categories');
  need(cats.status === 200 && Array.isArray(cats.data), `categories status=${cats.status}`);
  console.log('products:', (prods.data || []).length, 'categories:', (cats.data || []).length);

  // 4. 订单列表 + 详情
  const ords = await call('/api/mall/orders?status=&page=1&pageSize=10');
  need(ords.status === 200, `orders status=${ords.status}`);
  need(Array.isArray(ords.data && ords.data.rows), 'orders.rows 非数组');
  need(typeof (ords.data || {}).total === 'number', 'orders.total 缺失');
  const o0 = ((ords.data || {}).rows || [])[0];
  if (o0) {
    ['id', 'order_no', 'status', 'total_amount', 'settle_mode', 'created_at', 'item_count', 'total_qty'].forEach(k =>
      need(k in o0, `orders.rows[0].${k} 缺失`));
    const det = await call('/api/mall/orders/' + o0.id);
    need(det.status === 200, `order detail status=${det.status}`);
    const d = det.data || {};
    need(Array.isArray(d.items), 'order.items 非数组');
    need('can_cancel' in d && 'can_sign' in d, 'order.can_cancel/can_sign 缺失');
  }
  console.log('orders:', (ords.data || {}).total);

  // 5. 对账
  const st = await call('/api/mall/statements');
  need(st.status === 200 && Array.isArray(st.data), `statements status=${st.status}`);
  const s0 = (st.data || [])[0];
  if (s0) {
    ['id', 'period', 'begin_amount', 'total_amount', 'payment_amount', 'rebate_amount', 'balance', 'status'].forEach(k =>
      need(k in s0, `statements[0].${k} 缺失`));
    const sd = await call('/api/mall/statements/' + s0.id);
    need(sd.status === 200, `statement detail status=${sd.status}`);
    need(Array.isArray((sd.data || {}).items), 'statement.items 非数组');
  }
  console.log('statements:', (st.data || []).length);

  // 6. 返利
  const rb = await call('/api/mall/rebates');
  need(rb.status === 200, `rebates status=${rb.status}`);
  need(Array.isArray((rb.data || {}).rows), 'rebates.rows 非数组');
  need((rb.data || {}).summary && 'available' in rb.data.summary, 'rebates.summary 缺失');
  console.log('rebates:', ((rb.data || {}).rows || []).length);

  // 7. 我的
  const me = await call('/api/mall/me');
  need(me.status === 200, `me status=${me.status}`);
  const m = me.data || {};
  need(m.customer && m.customer.name, 'me.customer 缺失');
  need(m.credit && 'limit' in m.credit && 'used' in m.credit && 'available' in m.credit, 'me.credit 字段缺失');
  need('salesperson' in m, 'me.salesperson 缺失');
  console.log('me:', m.customer && m.customer.name, 'credit:', JSON.stringify(m.credit || {}));

  // 8. 地址
  const ad = await call('/api/mall/addresses');
  need(ad.status === 200 && Array.isArray(ad.data), `addresses status=${ad.status}`);
  console.log('addresses:', (ad.data || []).length);

  // 9. 通知
  const nt = await call('/api/mall/notifications');
  need(nt.status === 200, `notifications status=${nt.status}`);
  need(Array.isArray((nt.data || {}).rows), 'notifications.rows 非数组');
  need(typeof (nt.data || {}).unread === 'number', 'notifications.unread 缺失');
  const uc = await call('/api/mall/notifications/unread_count');
  need(uc.status === 200, `unread_count status=${uc.status}`);
  console.log('notifications:', ((nt.data || {}).rows || []).length, 'unread:', (nt.data || {}).unread);

  // 10. 越权检查：客户不应能访问后台接口
  const den = await call('/api/customers');
  need(den.status === 403, `客户访问 /api/customers 应 403，实际 ${den.status}`);
  console.log('guard /api/customers:', den.status);

  console.log(problems.length ? '\nPROBLEMS:\n' + problems.join('\n') : '\nALL OK');
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(2); });
