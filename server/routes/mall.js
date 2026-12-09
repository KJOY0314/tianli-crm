// ============================================================
// 经销商端（移动 H5）接口：/api/mall/*
// 挂载方式（由 index.js 统一处理，本文件不再加鉴权中间件）：
//   app.use('/api/mall', authRequired, require('./routes/mall'))
//
// 三条硬规则：
//   1) 价格隔离：只返回「当前经销商自己的价格」，绝不返回 products.dist_price /
//      retail_price 原值（专属价只返回是否命中，不返回他人价格）。
//   2) 数据隔离：每个接口都按 customerIdsOf(req.user) 过滤，越权一律 404，
//      多公司账号可用 ?customer_id= 选择，默认取第一个。
//   3) 开关优先：签收、授信等行为一律读 settings，默认保持旧行为。
// ============================================================
const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { pool, query, wrap } = require('../db');

const pricing = require('../lib/pricing');
const credit = require('../lib/credit');
const settings = require('../lib/settings');
const notify = require('../lib/notify');
const orderFlow = require('../lib/orderFlow');
const statementLib = require('../lib/statement');
const { createOrder, cancelOrder, customerIdsOf } = require('../lib/orderCreate');

const UPLOAD_DIR = '/var/www/crm/uploads'; // 与 routes/orders.js 同一上传目录
const money = n => Math.round((Number(n) || 0) * 100) / 100;
const num = n => Number(n) || 0;
const http = orderFlow.httpError;

// ------------------------------------------------------------
// 一、通用工具
// ------------------------------------------------------------

// 解析支付凭证 / 售后照片（base64 data URL）→ {ok, value:{ext,buf}} 或 {ok:false, error}
// 与 routes/orders.js 的 parseVoucherImage 完全一致（png/jpg/gif/webp，单张 ≤ 10MB）
function parseVoucherImage(data) {
  if (!data) return { ok: true, value: null };
  const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/.exec(data);
  if (!m) return { ok: false, error: '图片仅支持 png/jpg/gif/webp 格式' };
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 10 * 1024 * 1024) return { ok: false, error: '图片不能超过 10MB' };
  return { ok: true, value: { ext: m[1] === 'jpeg' ? 'jpg' : m[1], buf } };
}

// 保存图片到 /var/www/crm/uploads，返回可访问路径 /uploads/xxx
function saveImage(data, prefix = 'img') {
  const pv = parseVoucherImage(data);
  if (!pv.ok) return { ok: false, error: pv.error };
  if (!pv.value) return { ok: false, error: '未收到图片数据' };
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const fname = prefix + '_' + Date.now() + '_' + Math.floor(1000 + Math.random() * 9000) + '.' + pv.value.ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, fname), pv.value.buf);
  return { ok: true, url: '/uploads/' + fname };
}

const ymd = (d = new Date()) => {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
};

function genNo(prefix) {
  return prefix + '-' + ymd() + '-' + String(Math.floor(1000 + Math.random() * 9000));
}

// 分页参数：page/pageSize 默认 1/20，单页上限 100
function paging(req) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

// 列表类接口的数据范围：默认覆盖账号关联的全部公司；显式传 customer_id 时只看该公司
async function listScope(req) {
  const all = await customerIdsOf(req.user);
  if (!all.length) throw http(400, '当前账号未关联经销商，请联系内勤开通');
  const wanted = num(req.query.customer_id);
  if (wanted) {
    if (!all.includes(wanted)) throw http(404, '无此经销商数据');
    return { cids: [wanted], all };
  }
  return { cids: all, all };
}

// 单体接口（首页、下单、我的）：解析本次要操作的 customer_id（默认第一个）
async function mallCtx(req, wanted) {
  const all = await customerIdsOf(req.user);
  if (!all.length) throw http(400, '当前账号未关联经销商，请联系内勤开通');
  const wantedId = num(wanted);
  const cid = wantedId || all[0];
  if (!all.includes(cid)) throw http(404, '无此经销商数据');
  return { cid, cids: all };
}

// 校验某个 customer_id 是否属于当前账号
function assertOwn(cids, cid) {
  if (!cids.includes(num(cid))) throw http(404, '未找到对应数据');
}

// users.phone 列在老库里不存在，这里做一次列探测并缓存，避免直接 500
let userPhoneColPromise = null;
function salespersonPhoneSql(alias = 'u') {
  if (!userPhoneColPromise) {
    userPhoneColPromise = query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'phone' LIMIT 1`
    ).then(r => r.rows.length > 0);
  }
  return userPhoneColPromise.then(has => (has ? alias + '.phone' : `''::text`));
}

// 客户档案 + 专属业务员（users 表 name/phone）
async function customerRow(cid) {
  const phoneSql = await salespersonPhoneSql('u');
  const r = await query(
    `SELECT c.id, c.name, c.code, c.ctype, c.tag, c.level, c.settle_mode, c.credit_limit,
            c.credit_days, c.credit_used, c.order_locked, c.rebate_group, c.contact, c.phone,
            c.address, c.status, c.receivable, c.salesperson_id,
            u.name AS salesperson_name, ${phoneSql} AS salesperson_phone
     FROM customers c LEFT JOIN users u ON u.id = c.salesperson_id
     WHERE c.id = $1`,
    [cid]
  );
  if (!r.rows.length) throw http(404, '客户档案不存在');
  return r.rows[0];
}

// 公告可见条件（announcements 真实列：type/pinned/start_at/end_at/active）：
// 已启用 + 已到发布时间 + 未过期
const ANN_WHERE = `active = TRUE AND start_at <= now() AND (end_at IS NULL OR end_at >= now())`;
const ANN_ORDER = 'pinned DESC, start_at DESC, id DESC';

// 售后单的状态中文 Mapping（列表/详情都用）
const AS_STATUS_TEXT = { '待审核': '待审核', '已通过': '已通过', '已驳回': '已驳回', '已完成': '已完成' };

// ------------------------------------------------------------
// 二、首页看板
// ------------------------------------------------------------

// GET /home：待办计数 + 授信 + 返利 + 公告 + 未读数 + 专属业务员
router.get('/home', wrap(async (req, res) => {
  const { cid } = await mallCtx(req, req.query.customer_id);
  const c = await customerRow(cid);
  const cs = await credit.state(cid);
  const creditOn = await credit.enabled();

  const [todoR, stR, rebR, afR, annR, unread] = await Promise.all([
    // 统计口径：待审核 / 待付款（现款且未上传凭证）/ 待发货 / 已发货
    query(
      `SELECT COUNT(*) FILTER (WHERE status = '待审核')::int AS pending_audit,
              COUNT(*) FILTER (WHERE settle_mode = '现款' AND status IN ('待审核', '待发货')
                                 AND COALESCE(pay_voucher, '') = '')::int AS pending_pay,
              COUNT(*) FILTER (WHERE status = '待发货')::int AS pending_ship,
              COUNT(*) FILTER (WHERE status IN ('已发货', '部分发货'))::int AS shipped
       FROM orders WHERE customer_id = $1`,
      [cid]
    ),
    // 待对账：最近一期未确认的对账单数量（无对账单时为 0）
    query(`SELECT COUNT(*)::int AS n FROM statements WHERE customer_id = $1 AND status = '待确认'`, [cid]),
    query(
      `SELECT COALESCE(SUM(rebate_amount), 0) AS total,
              COALESCE(SUM(rebate_amount) FILTER (WHERE status = '待兑现'), 0) AS available
       FROM rebate_ledger WHERE customer_id = $1`,
      [cid]
    ),
    query(
      `SELECT COUNT(*)::int AS n FROM after_sales WHERE customer_id = $1 AND status IN ('待审核', '已通过')`,
      [cid]
    ),
    query(
      `SELECT id, title, content, type, pinned, start_at
       FROM announcements WHERE ${ANN_WHERE} ORDER BY ${ANN_ORDER} LIMIT 5`
    ),
    notify.unreadCount(req.user.id, req.user.role),
  ]);

  const t = todoR.rows[0] || {};
  res.json({
    customer: {
      id: c.id,
      name: c.name,
      contact: c.contact || '',
      phone: c.phone || '',
      address: c.address || '',
      level: c.level || 'C',
      settle_mode: c.settle_mode || '现款',
      credit_limit: money(cs ? cs.credit_limit : 0),
      credit_used: money(cs ? cs.credit_used : 0),
      credit_available: money(cs ? cs.credit_left : 0),
      order_locked: !!(cs && cs.order_locked),
      credit_enabled: creditOn,
    },
    todo: {
      pending_audit: num(t.pending_audit),
      pending_pay: num(t.pending_pay),
      pending_ship: num(t.pending_ship),
      shipped: num(t.shipped),
      pending_statement: num(stR.rows[0] && stR.rows[0].n),
      aftersale_pending: num(afR.rows[0] && afR.rows[0].n),
    },
    rebate: {
      available: money(rebR.rows[0] && rebR.rows[0].available),
      total: money(rebR.rows[0] && rebR.rows[0].total),
    },
    announcements: annR.rows.map(a => ({
      id: a.id,
      title: a.title,
      content: a.content,
      type: a.type || '',
      level: a.type || '',           // 兼容前端旧字段名
      pinned: !!a.pinned,
      start_at: a.start_at,
      published_at: a.start_at,      // 兼容前端旧字段名
    })),
    unread: num(unread),
    salesperson: {
      name: c.salesperson_name || '',
      phone: c.salesperson_phone || '',
    },
  });
}));

// ------------------------------------------------------------
// 三、商品中心（价格隔离重点区域）
// ------------------------------------------------------------

// 礼盒季节性商品（products.seasonal）：一年中只有旺季对外展示，其余月份视为「下架期」。
// 旺季口径：10 月 — 次年 2 月（春节礼盒档期）。
function inGiftSeason(d = new Date()) {
  const m = d.getMonth() + 1;
  return m >= 10 || m <= 2;
}

// GET /products：只出本人价格。绝不返回 dist_price / retail_price 原值，
// 「专属价」用 base_price 仅在价格与基准不一致时提示，供前端打标签。
router.get('/products', wrap(async (req, res) => {
  const { cid } = await mallCtx(req, req.query.customer_id);
  const params = [];
  let where = `p.status = '在售' AND p.archived_at IS NULL`;

  const kw = String(req.query.q || '').trim();
  if (kw) {
    params.push('%' + kw + '%');
    where += ` AND (p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`;
  }
  const cat = String(req.query.cat_code || '').trim();
  if (cat) {
    params.push(cat);
    where += ` AND p.cat_code = $${params.length}`;
  }
  if (['1', 'true', '是'].includes(String(req.query.only_gift))) where += ' AND p.is_gift = TRUE';

  // 季节性商品：仅旺季可见（非季节性商品不受影响）
  params.push(inGiftSeason());
  where += ` AND (p.seasonal = FALSE OR $${params.length}::boolean)`;

  const r = await query(
    `SELECT p.id, p.sku, p.name, p.category, p.cat_code, p.spec, p.packing, p.unit,
            p.pack_qty, p.image, p.min_order_qty, p.is_gift, p.seasonal, p.status,
            p.dist_price, p.stock_alert,
            COALESCE(s.quantity, 0) - COALESCE(s.safety_stock, 0) AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE ${where}
     ORDER BY p.cat_code, p.id`,
    params
  );

  const priced = await pricing.priceListForCustomer(cid, r.rows);
  const rows = priced.map(p => {
    const base = money(p.dist_price);
    const price = money(p.price);
    const row = {
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      cat_code: p.cat_code || '',
      spec: p.spec || '',
      packing: p.packing || '',
      unit: p.unit || '箱',
      pack_qty: num(p.pack_qty),
      image: p.image || '',
      min_order_qty: num(p.min_order_qty),
      price,
      price_source: p.price_source || '默认',
      available: num(p.available),
      stock_alert: num(p.stock_alert),
      is_gift: !!p.is_gift,
      seasonal: !!p.seasonal,
      status: p.status,
    };
    // 只有真正的专属/阶梯/锁价（且非赠品）才带出基准价，用于「专属价」标识
    if (!row.is_gift && base > 0 && Math.abs(price - base) > 0.001) row.base_price = base;
    return row;
  });

  res.json(rows);
}));

// GET /categories：商品分类 + 每类在售商品数
router.get('/categories', wrap(async (req, res) => {
  await mallCtx(req, req.query.customer_id); // 仍需先登录为有效客户账户
  const r = await query(
    `SELECT c.code, c.name, c.sort, c.active,
            (SELECT COUNT(*)::int FROM products p
              WHERE p.cat_code = c.code AND p.status = '在售' AND p.archived_at IS NULL) AS product_count
     FROM product_categories c
     ORDER BY c.sort, c.code`
  );
  res.json(r.rows.map(x => ({
    id: x.code, // 分类以 code 作为主键，前端可直接当 id 用
    code: x.code,
    name: x.name,
    sort: x.sort,
    active: !!x.active,
    product_count: num(x.product_count),
  })));
}));

// GET /products/:id：详情（本人价 + 阶梯价提示 + 是否有锁价）
router.get('/products/:id', wrap(async (req, res) => {
  const pid = num(req.params.id);
  if (!pid) throw http(404, '商品不存在');
  const { cid } = await mallCtx(req, req.query.customer_id);

  const r = await query(
    `SELECT p.id, p.sku, p.name, p.category, p.cat_code, p.spec, p.packing, p.unit,
            p.pack_qty, p.image, p.min_order_qty, p.is_gift, p.seasonal, p.status,
            p.dist_price, p.stock_alert,
            COALESCE(s.quantity, 0) - COALESCE(s.safety_stock, 0) AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE p.id = $1 AND p.archived_at IS NULL`,
    [pid]
  );
  if (!r.rows.length) throw http(404, '商品不存在');
  const p = r.rows[0];
  if (p.status !== '在售') throw http(404, '商品已下架');

  const qty = Math.max(1, num(p.min_order_qty) || 1);
  const quoted = await pricing.quote({ customerId: cid, items: [{ product_id: pid, qty }] });
  const q0 = quoted[0] || { price: money(p.dist_price), source: '默认' };

  const cust = await query('SELECT level FROM customers WHERE id = $1', [cid]);
  const level = (cust.rows[0] && cust.rows[0].level) || 'C';

  // 阶梯价：该客户专属 + 其等级命中的规则，按起订量升序（同档客户专属优先）
  const tierR = await query(
    `SELECT scope, min_qty, price FROM price_tiers
     WHERE active = TRUE
       AND (product_id = $1 OR product_id IS NULL)
       AND ((scope = 'customer' AND customer_id = $2) OR (scope = 'level' AND level = $3))
       AND (start_date IS NULL OR start_date <= CURRENT_DATE)
       AND (end_date IS NULL OR end_date >= CURRENT_DATE)
     ORDER BY min_qty ASC, CASE scope WHEN 'customer' THEN 0 ELSE 1 END`,
    [pid, cid, level]
  );
  const tierMap = new Map();
  for (const t of tierR.rows) {
    const k = num(t.min_qty);
    if (!tierMap.has(k)) tierMap.set(k, money(t.price));
  }
  const tiers = [...tierMap.entries()]
    .map(([min_qty, price]) => ({ min_qty, price }))
    .sort((a, b) => a.min_qty - b.min_qty);

  // 锁价：命中则前端显示「锁价中」（价格本身已由 pricing 解析）
  const lockR = await query(
    `SELECT id, scope, price, to_char(start_at, 'YYYY-MM-DD') AS start_at,
            to_char(end_at, 'YYYY-MM-DD') AS end_at, note
     FROM price_locks
     WHERE active = TRUE AND start_at <= now() AND (end_at IS NULL OR end_at >= now())
       AND (product_id = $1 OR product_id IS NULL)
       AND (scope = 'all' OR (scope = 'customer' AND customer_id = $2)
            OR (scope = 'level' AND level = $3))
     ORDER BY (product_id IS NULL), CASE scope WHEN 'customer' THEN 1 WHEN 'level' THEN 2 ELSE 3 END
     LIMIT 1`,
    [pid, cid, level]
  );
  const lock = lockR.rows[0] || null;

  const base = money(p.dist_price);
  const price = money(q0.price);
  res.json({
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category,
    cat_code: p.cat_code || '',
    spec: p.spec || '',
    packing: p.packing || '',
    unit: p.unit || '箱',
    pack_qty: num(p.pack_qty),
    image: p.image || '',
    min_order_qty: num(p.min_order_qty),
    price,
    price_source: q0.source || '默认',
    base_price: !p.is_gift && base > 0 && Math.abs(price - base) > 0.001 ? base : null,
    available: num(p.available),
    stock_alert: num(p.stock_alert),
    is_gift: !!p.is_gift,
    seasonal: !!p.seasonal,
    status: p.status,
    tiers,
    has_lock: !!lock,
    lock: lock
      ? { price: lock.price == null ? null : money(lock.price), start_at: lock.start_at, end_at: lock.end_at, note: lock.note || '' }
      : null,
  });
}));

// POST /quote：购物车试算（客户只能用自己的 id，忽略前端传的价格）
router.post('/quote', wrap(async (req, res) => {
  const body = req.body || {};
  const { cid } = await mallCtx(req, body.customer_id);
  if (!Array.isArray(body.items) || body.items.length === 0) throw http(400, '请添加试算商品');
  const rows = await pricing.quote({ customerId: cid, items: body.items });
  let total = 0;
  const out = rows.map(r => {
    const amount = r.ok ? money(r.price * (r.qty + num(r.gift))) : 0;
    total += amount;
    return {
      product_id: r.product_id, name: r.name, sku: r.sku, unit: r.unit,
      qty: r.qty, gift: r.gift || 0, price: money(r.price), source: r.source,
      min_order_qty: num(r.min_order_qty), amount, ok: !!r.ok, error: r.error || '',
    };
  });
  res.json({ rows: out, total: money(total), all_ok: out.every(x => x.ok) });
}));

// ------------------------------------------------------------
// 四、下单
// ------------------------------------------------------------

// 收货地址归属校验
async function assertAddress(addressId, cid) {
  if (!addressId) return null;
  const r = await query('SELECT id FROM customer_addresses WHERE id = $1 AND customer_id = $2', [addressId, cid]);
  if (!r.rows.length) throw http(404, '收货地址不存在');
  return num(addressId);
}

// POST /orders：经销商下单（算价/库存/授信/凭证全部走 lib/orderCreate）
router.post('/orders', wrap(async (req, res) => {
  const body = req.body || {};
  const { cid } = await mallCtx(req, body.customer_id);

  if (!Array.isArray(body.items) || body.items.length === 0) throw http(400, '请添加订单明细');
  const items = [];
  for (const it of body.items) {
    const pid = num(it.product_id);
    const qty = num(it.qty);
    if (!pid) throw http(400, '订单明细缺少商品');
    if (!(qty > 0)) throw http(400, '请填写正确的订购数量');
    items.push({
      product_id: pid,
      qty,
      gift: num(it.gift),
      remark: it.remark ? String(it.remark).slice(0, 200) : '',
    });
  }

  const addressId = await assertAddress(num(body.address_id), cid);

  // 付款凭证要求：未启用授信 或 客户非赊销 → 必须上传
  const cust = await query('SELECT id, name, settle_mode FROM customers WHERE id = $1', [cid]);
  if (!cust.rows.length) throw http(404, '客户档案不存在');
  const creditOn = await credit.enabled();
  const needVoucher = !creditOn || cust.rows[0].settle_mode !== '赊销';

  let voucherUrl = null;
  if (body.pay_voucher) {
    if (String(body.pay_voucher).startsWith('/uploads/')) {
      voucherUrl = String(body.pay_voucher); // 前端复用手持已上传的地址
    } else {
      const saved = saveImage(body.pay_voucher, 'voucher');
      if (!saved.ok) throw http(400, saved.error);
      voucherUrl = saved.url;
    }
  } else if (needVoucher) {
    throw http(400, '请上传付款凭证');
  }

  const created = await createOrder({
    user: req.user,
    customerId: cid,
    items,
    shipDate: body.ship_date || null,
    remark: body.remark ? String(body.remark).slice(0, 500) : '',
    payVoucher: voucherUrl,
    addressId,
    isReserve: !!body.is_reserve,
  });

  // 行为埋点：客户下单（失败不影响下单结果）
  require('../lib/events').logEvent({
    userId: req.user && req.user.id,
    event: 'order_create',
    targetType: 'order',
    targetId: created.id,
    amount: created.total_amount,
    payload: { items: items.length, customer_id: cid, settle_mode: created.settle_mode },
  });

  res.json({
    id: created.id,
    order_no: created.order_no,
    total_amount: money(created.total_amount),
    settle_mode: created.settle_mode,
    shortage: !!created.shortage,
    sign_required: !!created.sign_required,
  });
}));

// ------------------------------------------------------------
// 五、我的订单
// ------------------------------------------------------------

// GET /orders：列表（status 筛选 / q 搜单号 / 分页）
router.get('/orders', wrap(async (req, res) => {
  const { cids } = await listScope(req);
  const status = String(req.query.status || '').trim();
  const kw = String(req.query.q || '').trim();
  const { pageSize, offset } = paging(req);

  const where = `o.customer_id = ANY($1::int[])
    AND ($2 = '' OR o.status = $2)
    AND ($3 = '' OR o.order_no ILIKE '%' || $3 || '%')`;
  const params = [cids, status, kw];

  const [cnt, rows] = await Promise.all([
    query(`SELECT COUNT(*)::int AS n FROM orders o WHERE ${where}`, params),
    query(
      `SELECT o.id, o.order_no, o.status, o.total_amount, o.settle_mode, o.created_at,
              to_char(o.ship_date, 'YYYY-MM-DD') AS ship_date,
              o.delivery_no, o.carrier, o.is_reserve, o.shortage,
              (SELECT COUNT(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
              (SELECT COALESCE(SUM(COALESCE(oi.qty, 0) + COALESCE(oi.gift, 0)), 0)
                 FROM order_items oi WHERE oi.order_id = o.id) AS total_qty,
              (SELECT p.name FROM order_items oi JOIN products p ON p.id = oi.product_id
                 WHERE oi.order_id = o.id ORDER BY oi.id LIMIT 1) AS first_product_name
       FROM orders o
       WHERE ${where}
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT $4 OFFSET $5`,
      [...params, pageSize, offset]
    ),
  ]);

  res.json({
    rows: rows.rows.map(o => ({
      ...o,
      total_amount: money(o.total_amount),
      total_qty: num(o.total_qty),
      item_count: num(o.item_count),
      delivery_no: o.delivery_no || '',
      carrier: o.carrier || '',
    })),
    total: num(cnt.rows[0] && cnt.rows[0].n),
    page: Math.floor(offset / pageSize) + 1,
    pageSize,
  });
}));

// GET /orders/:id：详情（明细 / 流转日志 / 发货批次 / 收货地址 / 可操作标记）
router.get('/orders/:id', wrap(async (req, res) => {
  const oid = num(req.params.id);
  if (!oid) throw http(404, '订单不存在');
  const cids = await customerIdsOf(req.user);

  const oR = await query(
    `SELECT o.id, o.order_no, o.customer_id, COALESCE(o.customer_name, c.name) AS customer_name,
            o.status, o.total_amount, o.settle_mode, o.credit_amount, o.created_at,
            to_char(o.ship_date, 'YYYY-MM-DD') AS ship_date,
            o.delivery_no, o.carrier, o.shipped_at, o.signed_at, o.remark, o.pay_voucher,
            o.cancel_reason, o.reject_reason, o.is_reserve, o.shortage, o.address_id,
            o.addr_name, o.addr_contact, o.addr_phone, o.addr_region, o.addr_detail
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
     WHERE o.id = $1`,
    [oid]
  );
  if (!oR.rows.length) throw http(404, '订单不存在');
  const order = oR.rows[0];
  assertOwn(cids, order.customer_id);

  const cfg = await settings.getAll();
  const signOn = settings.isOn(cfg.order_sign_required);

  const [itemsR, logsR, shipR] = await Promise.all([
    query(
      `SELECT oi.id, oi.product_id, oi.unit, oi.qty, oi.gift, oi.price, oi.price_source,
              p.name AS product_name, p.sku,
              COALESCE(NULLIF(oi.amount, 0),
                       (COALESCE(oi.qty, 0) + COALESCE(oi.gift, 0)) * COALESCE(oi.price, 0)) AS amount
       FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = $1 ORDER BY oi.id`,
      [oid]
    ),
    orderFlow.logs(oid),
    query(
      `SELECT id, delivery_no, carrier, items, note,
              to_char(shipped_at, 'YYYY-MM-DD HH24:MI') AS shipped_at_text,
              shipped_at
       FROM order_shipments WHERE order_id = $1 ORDER BY id`,
      [oid]
    ),
  ]);

  // 收货地址：优先使用订单里的地址快照；老订单没有快照时才回退到实时地址。
  let address = null;
  if (order.addr_name || order.addr_contact || order.addr_detail) {
    address = {
      id: order.address_id || null,
      name: order.addr_name || '',
      contact: order.addr_contact || '',
      phone: order.addr_phone || '',
      region: order.addr_region || '',
      addr: order.addr_detail || '',
    };
  }
  if (!address && order.address_id) {
    const ar = await query(
      `SELECT id, name, contact, phone, region, addr, is_default
       FROM customer_addresses WHERE id = $1 AND customer_id = $2`,
      [order.address_id, order.customer_id]
    );
    address = ar.rows[0] || null;
  }
  if (!address) {
    const ar = await query(
      `SELECT id, name, contact, phone, region, addr, is_default
       FROM customer_addresses WHERE customer_id = $1
       ORDER BY is_default DESC, id DESC LIMIT 1`,
      [order.customer_id]
    );
    address = ar.rows[0] || null;
  }
  if (!address) {
    const cr = await query('SELECT name, contact, phone, address FROM customers WHERE id = $1', [order.customer_id]);
    if (cr.rows.length) {
      address = { id: null, name: cr.rows[0].name, contact: cr.rows[0].contact, phone: cr.rows[0].phone, region: '', addr: cr.rows[0].address };
    }
  }

  res.json({
    ...order,
    total_amount: money(order.total_amount),
    items: itemsR.rows.map(it => ({ ...it, price: money(it.price), amount: money(it.amount), price_source: it.price_source || '默认' })),
    logs: logsR,
    shipments: shipR.rows,
    address,
    can_cancel: order.status === '待审核',
    can_sign: signOn && ['已发货', '部分发货'].includes(order.status),
    sign_required: signOn,
  });
}));

// POST /orders/:id/cancel：客户仅能取消自己「待审核」的订单
router.post('/orders/:id/cancel', wrap(async (req, res) => {
  const oid = num(req.params.id);
  if (!oid) throw http(404, '订单不存在');
  const cids = await customerIdsOf(req.user);
  const oR = await query('SELECT id, order_no, customer_id, status FROM orders WHERE id = $1', [oid]);
  if (!oR.rows.length) throw http(404, '订单不存在');
  const order = oR.rows[0];
  assertOwn(cids, order.customer_id);
  if (order.status !== '待审核') throw http(400, '仅「待审核」的订单可以取消，其他状态请联系业务员');

  const reason = String((req.body || {}).reason || '').slice(0, 200) || '客户取消';
  await cancelOrder({ orderId: oid, user: req.user, reason });

  try {
    await notify.notifyRoles(['内勤', '业务员'], {
      title: '客户取消订单',
      content: `${order.order_no} 已被经销商取消（${reason}）`,
      kind: 'order', refType: 'order', refId: oid,
    });
  } catch (e) { /* 通知失败不影响主流程 */ }

  res.json({ ok: true, status: '已取消' });
}));

// POST /orders/:id/sign：经销商线上签收（受 settings.order_sign_required 控制）
router.post('/orders/:id/sign', wrap(async (req, res) => {
  const oid = num(req.params.id);
  if (!oid) throw http(404, '订单不存在');
  const cfg = await settings.getAll();
  if (!settings.isOn(cfg.order_sign_required)) throw http(400, '签收由仓库在后台确认');

  const cids = await customerIdsOf(req.user);
  const oR = await query('SELECT id, order_no, customer_id, status FROM orders WHERE id = $1', [oid]);
  if (!oR.rows.length) throw http(404, '订单不存在');
  const order = oR.rows[0];
  assertOwn(cids, order.customer_id);
  if (!['已发货', '部分发货'].includes(order.status)) throw http(400, '当前状态不能签收');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await orderFlow.changeStatus(client, {
      orderId: oid, to: '已签收', operatorId: req.user.id, note: '经销商线上签收',
    });
    await client.query('UPDATE orders SET signed_at = now() WHERE id = $1', [oid]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  try {
    await notify.notifyRoles(['内勤', '业务员'], {
      title: '订单已签收',
      content: `${order.order_no} 已由经销商确认签收`,
      kind: 'order', refType: 'order', refId: oid,
    });
  } catch (e) { /* 忽略通知失败 */ }

  res.json({ ok: true, status: '已签收' });
}));

// ------------------------------------------------------------
// 六、对账单
// ------------------------------------------------------------

// GET /statements：我的对账单
router.get('/statements', wrap(async (req, res) => {
  const { cids } = await listScope(req);
  const period = String(req.query.period || '').trim();
  const r = await query(
    `SELECT id, customer_id, period, begin_amount, order_amount, payment_amount, rebate_amount, end_amount,
            order_amount AS total_amount, end_amount AS balance, status, confirmed_at,
            to_char(generated_at, 'YYYY-MM-DD') AS generated_at
     FROM statements
     WHERE customer_id = ANY($1::int[]) AND ($2 = '' OR period = $2)
     ORDER BY period DESC, id DESC`,
    [cids, period]
  );
  res.json(r.rows.map(s => ({
    ...s,
    begin_amount: money(s.begin_amount),
    total_amount: money(s.total_amount),
    payment_amount: money(s.payment_amount),
    rebate_amount: money(s.rebate_amount),
    balance: money(s.balance),
  })));
}));

// GET /statements/:id：对账单明细（statement_items）
router.get('/statements/:id', wrap(async (req, res) => {
  const sid = num(req.params.id);
  if (!sid) throw http(404, '对账单不存在');
  const cids = await customerIdsOf(req.user);
  const d = await statementLib.detail(sid);
  if (!d) throw http(404, '对账单不存在');
  assertOwn(cids, d.customer_id);

  const KIND = { order: '订货', payment: '回款', rebate: '返利抵扣', adjust: '调整' };
  res.json({
    ...d,
    begin_amount: money(d.begin_amount),
    total_amount: money(d.order_amount),
    payment_amount: money(d.payment_amount),
    rebate_amount: money(d.rebate_amount),
    balance: money(d.end_amount),
    items: (d.items || []).map(it => ({
      id: it.id,
      kind: it.kind,
      kind_name: KIND[it.kind] || it.kind,
      ref_id: it.ref_id,
      ref_no: it.ref_no,
      happen_date: it.happen_date,
      amount: money(it.amount),
      note: it.note || '',
    })),
  });
}));

// POST /statements/:id/confirm：经销商确认对账（写 confirmed_at）
router.post('/statements/:id/confirm', wrap(async (req, res) => {
  const sid = num(req.params.id);
  if (!sid) throw http(404, '对账单不存在');
  const cids = await customerIdsOf(req.user);
  const r = await query('SELECT id, customer_id, status FROM statements WHERE id = $1', [sid]);
  if (!r.rows.length) throw http(404, '对账单不存在');
  assertOwn(cids, r.rows[0].customer_id);
  if (r.rows[0].status === '已确认') return res.json({ ok: true, status: '已确认' });

  await query(`UPDATE statements SET status = '已确认', confirmed_at = now() WHERE id = $1`, [sid]);
  res.json({ ok: true, status: '已确认' });
}));

// ------------------------------------------------------------
// 七、返利
// ------------------------------------------------------------

// GET /rebates：我的返利台账 + 汇总
router.get('/rebates', wrap(async (req, res) => {
  const { cids } = await listScope(req);
  const period = String(req.query.period || '').trim();
  const r = await query(
    `SELECT l.id, l.customer_id, l.period, l.base_value, l.rebate_amount, l.status,
            l.settled_at, l.note,
            p.name AS policy_name, p.basis, p.reward_type, p.cycle
     FROM rebate_ledger l LEFT JOIN rebate_policies p ON p.id = l.policy_id
     WHERE l.customer_id = ANY($1::int[]) AND ($2 = '' OR l.period = $2)
     ORDER BY l.period DESC, l.id DESC`,
    [cids, period]
  );

  const summary = { available: 0, settled: 0, total: 0 };
  const rows = r.rows.map(x => {
    const amt = money(x.rebate_amount);
    summary.total += amt;
    if (x.status === '待兑现') summary.available += amt;
    else if (x.status === '已兑现' || x.status === '已抵扣') summary.settled += amt;
    return {
      id: x.id,
      policy_name: x.policy_name || '',
      period: x.period || '',
      basis: x.basis || '',
      reward_type: x.reward_type || '',
      achieved: money(x.base_value), // 达成量（basis=qty 为箱数，amount 为金额）
      rebate_amount: amt,
      status: x.status,
      settled_at: x.settled_at,
      note: x.note || '',
    };
  });

  res.json({
    rows,
    summary: {
      available: money(summary.available),
      settled: money(summary.settled),
      total: money(summary.total),
    },
  });
}));

// ------------------------------------------------------------
// 八、售后 / 报损
// ------------------------------------------------------------

// GET /aftersales：我的售后申请（status 筛选 + 分页）
router.get('/aftersales', wrap(async (req, res) => {
  const { cids } = await listScope(req);
  const status = String(req.query.status || '').trim();
  const { pageSize, offset } = paging(req);
  const where = `a.customer_id = ANY($1::int[]) AND ($2 = '' OR a.status = $2)`;
  const params = [cids, status];

  const [cnt, rows] = await Promise.all([
    query(`SELECT COUNT(*)::int AS n FROM after_sales a WHERE ${where}`, params),
    query(
      `SELECT a.id, a.as_no, a.order_id, o.order_no, a.type, a.demand, a.photos, a.amount,
              a.status, a.review_note, a.created_at,
              (SELECT COUNT(*)::int FROM after_sale_items i WHERE i.after_sale_id = a.id) AS item_count
       FROM after_sales a LEFT JOIN orders o ON o.id = a.order_id
       WHERE ${where}
       ORDER BY a.id DESC LIMIT $3 OFFSET $4`,
      [...params, pageSize, offset]
    ),
  ]);

  res.json({
    rows: rows.rows.map(a => ({
      ...a,
      amount: money(a.amount),
      photos: a.photos ? String(a.photos).split(',').filter(Boolean) : [],
      status_text: AS_STATUS_TEXT[a.status] || a.status,
    })),
    total: num(cnt.rows[0] && cnt.rows[0].n),
  });
}));

// POST /aftersales：提交售后（破损/少货/质量问题 + 数量 + 照片 + 诉求）
router.post('/aftersales', wrap(async (req, res) => {
  const body = req.body || {};
  const { cid } = await mallCtx(req, body.customer_id);
  const orderId = num(body.order_id);
  if (!orderId) throw http(400, '请选择要申请售后的订单');

  const oR = await query('SELECT id, order_no, customer_id, status FROM orders WHERE id = $1', [orderId]);
  if (!oR.rows.length) throw http(404, '订单不存在');
  assertOwn([cid], oR.rows[0].customer_id);
  if (oR.rows[0].status === '已取消') throw http(400, '该订单已取消，不能申请售后');

  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw http(400, '请添加售后商品明细');

  const oiR = await query(
    `SELECT oi.product_id, oi.qty, oi.price, p.name
     FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1`,
    [orderId]
  );
  const oiMap = new Map(oiR.rows.map(x => [num(x.product_id), x]));

  let amount = 0;
  const lines = [];
  for (const it of items) {
    const pid = num(it.product_id);
    const qty = num(it.qty);
    if (!pid) throw http(400, '售后明细缺少商品');
    if (!(qty > 0)) throw http(400, '请填写正确的售后数量');
    const oi = oiMap.get(pid);
    if (!oi) throw http(400, '售后商品不在该订单中');
    amount += qty * num(oi.price);
    lines.push({ pid, name: oi.name || '', qty, reason: String(it.reason || '').slice(0, 100) });
  }

  // 照片：最多 5 张，支持 base64 data URL 或已上传的 /uploads/ 地址，单张 ≤ 10MB
  const photoIn = Array.isArray(body.photos) ? body.photos.filter(Boolean) : [];
  if (photoIn.length > 5) throw http(400, '最多上传 5 张照片');
  const photoUrls = [];
  for (const ph of photoIn) {
    if (typeof ph === 'string' && ph.startsWith('/uploads/')) {
      photoUrls.push(ph);
      continue;
    }
    const saved = saveImage(ph, 'aftersale');
    if (!saved.ok) throw http(400, saved.error);
    photoUrls.push(saved.url);
  }

  const claim = ['补发', '扣款'].includes(body.claim) ? body.claim : '补发';
  const type = ['破损', '少货', '质量问题'].includes(body.type) ? body.type : '破损';
  const remark = String(body.remark || '').slice(0, 300);
  const asNo = genNo('AS');

  const client = await pool.connect();
  let newId = null;
  try {
    await client.query('BEGIN');
    const ar = await client.query(
      `INSERT INTO after_sales
         (as_no, customer_id, order_id, type, demand, photos, amount, status, review_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'待审核',$8)
       RETURNING id, as_no`,
      [asNo, cid, orderId, type, claim, photoUrls.join(','), money(amount), remark ? '客户备注：' + remark : '']
    );
    newId = ar.rows[0].id;
    for (const l of lines) {
      await client.query(
        `INSERT INTO after_sale_items (after_sale_id, product_id, product_name, qty, reason)
         VALUES ($1,$2,$3,$4,$5)`,
        [newId, l.pid, l.name, l.qty, l.reason]
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  const c = await customerRow(cid);
  try {
    await notify.notifyRoles(['内勤', '业务员'], {
      title: '新的售后申请',
      content: `${c.name} 提交售后单 ${asNo}（${type} / ${claim}）`,
      kind: 'aftersale', refType: 'aftersale', refId: newId,
    });
  } catch (e) { /* 忽略通知失败 */ }

  res.json({ id: newId, as_no: asNo, status: '待审核', amount: money(amount) });
}));

// GET /aftersales/:id：售后详情
router.get('/aftersales/:id', wrap(async (req, res) => {
  const aid = num(req.params.id);
  if (!aid) throw http(404, '售后单不存在');
  const cids = await customerIdsOf(req.user);

  const aR = await query(
    `SELECT a.*, o.order_no FROM after_sales a LEFT JOIN orders o ON o.id = a.order_id WHERE a.id = $1`,
    [aid]
  );
  if (!aR.rows.length) throw http(404, '售后单不存在');
  const a = aR.rows[0];
  assertOwn(cids, a.customer_id);

  const items = await query(
    `SELECT id, product_id, product_name, qty, reason FROM after_sale_items WHERE after_sale_id = $1 ORDER BY id`,
    [aid]
  );

  res.json({
    id: a.id,
    as_no: a.as_no,
    order_id: a.order_id,
    order_no: a.order_no || '',
    type: a.type,
    demand: a.demand,
    claim: a.demand,
    amount: money(a.amount),
    status: a.status,
    status_text: AS_STATUS_TEXT[a.status] || a.status,
    review_note: a.review_note || '',
    photos: a.photos ? String(a.photos).split(',').filter(Boolean) : [],
    created_at: a.created_at,
    items: items.rows.map(it => ({ ...it, qty: num(it.qty) })),
  });
}));

// ------------------------------------------------------------
// 九、我的（档案 / 授信 / 业务员）
// ------------------------------------------------------------

// GET /me：个人信息 + 公司信息 + 专属业务员 + 授信状态
router.get('/me', wrap(async (req, res) => {
  const wanted = req.query.customer_id;
  const { cid } = await mallCtx(req, wanted);
  const c = await customerRow(cid);
  const cs = await credit.state(cid);
  const creditOn = await credit.enabled();

  const compR = await query(
    `SELECT c.id, c.name, c.code
     FROM customer_companies cc JOIN customers c ON c.id = cc.customer_id
     WHERE cc.user_id = $1 ORDER BY c.id`,
    [req.user.id]
  );

  res.json({
    user: { id: req.user.id, username: req.user.username, name: req.user.name, role: req.user.role },
    customer: {
      id: c.id,
      name: c.name,
      code: c.code || '',
      ctype: c.ctype || '',
      tag: c.tag || '',
      level: c.level || 'C',
      settle_mode: c.settle_mode || '现款',
      credit_days: num(c.credit_days),
      contact: c.contact || '',
      phone: c.phone || '',
      address: c.address || '',
      status: c.status || '',
      receivable: money(c.receivable), // 历史字段单位「万元」，仅作展示
    },
    companies: compR.rows.map(x => ({ id: x.id, name: x.name, code: x.code || '' })),
    salesperson: {
      id: c.salesperson_id || null,
      name: c.salesperson_name || '',
      phone: c.salesperson_phone || '',
    },
    credit: {
      enabled: creditOn,
      settle_mode: c.settle_mode || '现款',
      limit: money(cs ? cs.credit_limit : 0),
      used: money(cs ? cs.credit_used : 0),
      available: money(cs ? cs.credit_left : 0),
      locked: !!(cs && cs.order_locked),
      credit_days: num(c.credit_days),
    },
  });
}));

// PUT /me：只允许修改联系人 contact / 联系电话 phone（写 customers）
router.put('/me', wrap(async (req, res) => {
  const body = req.body || {};
  const { cid } = await mallCtx(req, body.customer_id !== undefined ? body.customer_id : req.query.customer_id);
  if (body.contact === undefined && body.phone === undefined) {
    throw http(400, '只允许修改联系人和联系电话');
  }

  const c = await customerRow(cid);
  const contact = body.contact === undefined ? c.contact : String(body.contact).trim().slice(0, 50);
  const phone = body.phone === undefined ? c.phone : String(body.phone).trim();
  if (phone && !/^[0-9+\-\s]{5,20}$/.test(phone)) throw http(400, '请填写正确的联系电话');

  await query('UPDATE customers SET contact = $1, phone = $2 WHERE id = $3', [contact, phone, cid]);
  res.json({ ok: true, customer: { id: cid, contact, phone } });
}));

// ------------------------------------------------------------
// 十、收货地址
// ------------------------------------------------------------

// GET /addresses：我的地址（默认地址置顶）
router.get('/addresses', wrap(async (req, res) => {
  const { cid } = await mallCtx(req, req.query.customer_id);
  const r = await query(
    `SELECT id, name, contact, phone, region, addr, is_default, created_at
     FROM customer_addresses WHERE customer_id = $1
     ORDER BY is_default DESC, id DESC`,
    [cid]
  );
  res.json(r.rows);
}));

// POST /addresses：新增地址（设默认时同客户其它地址置 false）
router.post('/addresses', wrap(async (req, res) => {
  const body = req.body || {};
  const { cid } = await mallCtx(req, body.customer_id);
  const name = String(body.name || '').trim().slice(0, 50);
  const contact = String(body.contact || '').trim().slice(0, 50);
  const phone = String(body.phone || '').trim();
  const region = String(body.region || '').trim().slice(0, 100);
  const addr = String(body.addr || '').trim().slice(0, 200);
  if (!contact) throw http(400, '请填写收货人');
  if (!phone) throw http(400, '请填写联系电话');
  if (!/^[0-9+\-\s]{5,20}$/.test(phone)) throw http(400, '请填写正确的联系电话');
  if (!addr) throw http(400, '请填写详细地址');

  const client = await pool.connect();
  let row = null;
  try {
    await client.query('BEGIN');
    const cnt = await client.query('SELECT COUNT(*)::int AS n FROM customer_addresses WHERE customer_id = $1', [cid]);
    // 第一条地址自动成为默认地址
    const isDefault = body.is_default === undefined ? num(cnt.rows[0].n) === 0 : !!body.is_default;
    if (isDefault) {
      await client.query('UPDATE customer_addresses SET is_default = FALSE WHERE customer_id = $1', [cid]);
    }
    const r = await client.query(
      `INSERT INTO customer_addresses (customer_id, name, contact, phone, region, addr, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [cid, name || contact, contact, phone, region, addr, isDefault]
    );
    row = r.rows[0];
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json(row);
}));

// PUT /addresses/:id：修改地址（也能设为默认）
router.put('/addresses/:id', wrap(async (req, res) => {
  const aid = num(req.params.id);
  if (!aid) throw http(404, '收货地址不存在');
  const body = req.body || {};
  const { cid } = await mallCtx(req, body.customer_id);

  const cur = await query('SELECT * FROM customer_addresses WHERE id = $1 AND customer_id = $2', [aid, cid]);
  if (!cur.rows.length) throw http(404, '收货地址不存在');
  const a = cur.rows[0];

  const name = body.name === undefined ? a.name : String(body.name).trim().slice(0, 50);
  const contact = body.contact === undefined ? a.contact : String(body.contact).trim().slice(0, 50);
  const phone = body.phone === undefined ? a.phone : String(body.phone).trim();
  const region = body.region === undefined ? a.region : String(body.region).trim().slice(0, 100);
  const addr = body.addr === undefined ? a.addr : String(body.addr).trim().slice(0, 200);
  const isDefault = body.is_default === undefined ? !!a.is_default : !!body.is_default;

  if (!contact) throw http(400, '请填写收货人');
  if (!phone) throw http(400, '请填写联系电话');
  if (!/^[0-9+\-\s]{5,20}$/.test(phone)) throw http(400, '请填写正确的联系电话');
  if (!addr) throw http(400, '请填写详细地址');

  const client = await pool.connect();
  let row = null;
  try {
    await client.query('BEGIN');
    if (isDefault) {
      await client.query('UPDATE customer_addresses SET is_default = FALSE WHERE customer_id = $1 AND id <> $2', [cid, aid]);
    }
    const r = await client.query(
      `UPDATE customer_addresses
          SET name = $1, contact = $2, phone = $3, region = $4, addr = $5, is_default = $6
        WHERE id = $7 RETURNING *`,
      [name, contact, phone, region, addr, isDefault, aid]
    );
    row = r.rows[0];
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json(row);
}));

// DELETE /addresses/:id：删除地址（删掉默认地址后自动顺延一条）
router.delete('/addresses/:id', wrap(async (req, res) => {
  const aid = num(req.params.id);
  if (!aid) throw http(404, '收货地址不存在');
  const cids = await customerIdsOf(req.user);
  const cur = await query('SELECT id, customer_id, is_default FROM customer_addresses WHERE id = $1', [aid]);
  if (!cur.rows.length) throw http(404, '收货地址不存在');
  assertOwn(cids, cur.rows[0].customer_id);

  const cid = num(cur.rows[0].customer_id);
  await query('DELETE FROM customer_addresses WHERE id = $1', [aid]);
  if (cur.rows[0].is_default) {
    await query(
      `UPDATE customer_addresses SET is_default = TRUE
       WHERE id = (SELECT id FROM customer_addresses WHERE customer_id = $1 ORDER BY id DESC LIMIT 1)`,
      [cid]
    );
  }
  res.json({ ok: true });
}));

// ------------------------------------------------------------
// 十一、消息通知
// ------------------------------------------------------------

// GET /notifications：我的消息（用户直投 + 角色广播，默认 50 条）
router.get('/notifications', wrap(async (req, res) => {
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const rows = await notify.listFor(req.user.id, req.user.role, limit);
  const unread = await notify.unreadCount(req.user.id, req.user.role);
  res.json({ rows, unread });
}));

// GET /notifications/unread_count：未读数
router.get('/notifications/unread_count', wrap(async (req, res) => {
  const n = await notify.unreadCount(req.user.id, req.user.role);
  res.json({ count: num(n), unread: num(n) });
}));

// POST /notifications/:id/read：单条已读
router.post('/notifications/:id/read', wrap(async (req, res) => {
  const nid = num(req.params.id);
  if (!nid) throw http(404, '消息不存在');
  const own = await query(
    `SELECT id FROM notifications
     WHERE id = $1 AND (user_id = $2 OR (user_id IS NULL AND role = $3))`,
    [nid, req.user.id, req.user.role || '']
  );
  if (!own.rows.length) throw http(404, '消息不存在');
  await notify.markRead(req.user.id, req.user.role, [nid]);
  res.json({ ok: true });
}));

// POST /notifications/read_all：全部已读
router.post('/notifications/read_all', wrap(async (req, res) => {
  await notify.markRead(req.user.id, req.user.role, null);
  res.json({ ok: true });
}));

// ------------------------------------------------------------
// 十二、公告
// ------------------------------------------------------------

// GET /announcements：已发布公告（分页，置顶优先）
router.get('/announcements', wrap(async (req, res) => {
  const { pageSize, offset } = paging(req);
  const params = [];
  let where = ANN_WHERE;
  const type = String(req.query.type || '').trim();
  if (type) {
    params.push(type);
    where += ` AND type = $${params.length}`;
  }

  const [cnt, rows] = await Promise.all([
    query(`SELECT COUNT(*)::int AS n FROM announcements WHERE ${where}`, params),
    query(
      `SELECT id, title, content, type, pinned, start_at, end_at
       FROM announcements WHERE ${where}
       ORDER BY ${ANN_ORDER} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset]
    ),
  ]);

  res.json({
    rows: rows.rows.map(a => ({
      id: a.id,
      title: a.title,
      content: a.content,
      type: a.type || '',
      pinned: !!a.pinned,
      start_at: a.start_at,
      end_at: a.end_at,
    })),
    total: num(cnt.rows[0] && cnt.rows[0].n),
    pageSize,
    offset,
  });
}));

module.exports = router;
