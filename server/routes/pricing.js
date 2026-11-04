// 价格体系：客户专属价 / 阶梯价 / 锁价 / 试算
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');
const pricing = require('../lib/pricing');

const canWrite = u => u && ['老板', '管理层', '财务', '内勤'].includes(u.role);
const deny = (req, res) => res.status(403).json({ error: '无价格体系维护权限' });
const num = n => (n === '' || n === null || n === undefined ? null : Number(n));

// ---------- 客户专属价 ----------
router.get('/customer/:cid', wrap(async (req, res) => {
  const cid = Number(req.params.cid);
  const [prices, tiers, locks, cust] = await Promise.all([
    query(
      `SELECT cp.id, cp.product_id, cp.price, to_char(cp.start_date,'YYYY-MM-DD') AS start_date,
              to_char(cp.end_date,'YYYY-MM-DD') AS end_date, cp.remark, p.name AS product_name, p.sku, p.unit
       FROM customer_prices cp LEFT JOIN products p ON p.id = cp.product_id
       WHERE cp.customer_id = $1 ORDER BY p.sku`,
      [cid]
    ),
    query(
      `SELECT t.*, p.name AS product_name, p.sku FROM price_tiers t LEFT JOIN products p ON p.id = t.product_id
       WHERE (t.scope = 'customer' AND t.customer_id = $1)
          OR (t.scope = 'level' AND t.level = (SELECT level FROM customers WHERE id = $1))
       ORDER BY t.scope, t.product_id, t.min_qty`,
      [cid]
    ),
    query(
      `SELECT * FROM price_locks
       WHERE active = true AND (scope = 'all' OR (scope = 'customer' AND customer_id = $1)
         OR (scope = 'level' AND level = (SELECT level FROM customers WHERE id = $1)))
       ORDER BY id DESC`,
      [cid]
    ),
    query('SELECT id, name, level, settle_mode FROM customers WHERE id = $1', [cid]),
  ]);
  res.json({
    customer: cust.rows[0] || null,
    prices: prices.rows,
    tiers: tiers.rows,
    locks: locks.rows,
  });
}));

router.put('/customer/:cid/product/:pid', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  const { price, start_date, end_date, remark } = req.body || {};
  if (price === undefined || isNaN(Number(price))) return res.status(400).json({ error: '请填写价格' });
  const r = await query(
    `INSERT INTO customer_prices (customer_id, product_id, price, start_date, end_date, remark, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,now())
     ON CONFLICT (customer_id, product_id) DO UPDATE SET
       price = EXCLUDED.price, start_date = EXCLUDED.start_date,
       end_date = EXCLUDED.end_date, remark = EXCLUDED.remark, updated_at = now()
     RETURNING *`,
    [req.params.cid, req.params.pid, Number(price), start_date || null, end_date || null, remark || '']
  );
  res.json(r.rows[0]);
}));

router.delete('/customer/:cid/product/:pid', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  await query('DELETE FROM customer_prices WHERE customer_id = $1 AND product_id = $2', [req.params.cid, req.params.pid]);
  res.json({ ok: true });
}));

// ---------- 阶梯价 ----------
router.get('/tiers', wrap(async (req, res) => {
  const { scope, level, customer_id } = req.query;
  const r = await query(
    `SELECT t.*, p.name AS product_name, p.sku, c.name AS customer_name
     FROM price_tiers t LEFT JOIN products p ON p.id = t.product_id
     LEFT JOIN customers c ON c.id = t.customer_id
     WHERE ($1 = '' OR t.scope = $1) AND ($2 = '' OR t.level = $2) AND ($3::int IS NULL OR t.customer_id = $3::int)
     ORDER BY t.scope, t.level NULLS LAST, t.customer_id NULLS LAST, t.product_id NULLS FIRST, t.min_qty`,
    [scope || '', level || '', customer_id ? Number(customer_id) : null]
  );
  res.json(r.rows);
}));

router.post('/tiers', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  const { scope, level, customer_id, product_id, min_qty, price, start_date, end_date } = req.body || {};
  const s = scope === 'customer' ? 'customer' : 'level';
  if (s === 'level' && !level) return res.status(400).json({ error: '请选择客户等级' });
  if (s === 'customer' && !customer_id) return res.status(400).json({ error: '请选择客户' });
  if (price === undefined || isNaN(Number(price))) return res.status(400).json({ error: '请填写价格' });
  const r = await query(
    `INSERT INTO price_tiers (scope, level, customer_id, product_id, min_qty, price, start_date, end_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [s, s === 'level' ? level : null, s === 'customer' ? Number(customer_id) : null,
      product_id ? Number(product_id) : null, Number(min_qty) || 0, Number(price),
      start_date || null, end_date || null]
  );
  res.json(r.rows[0]);
}));

router.put('/tiers/:id', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  const { min_qty, price, start_date, end_date, active } = req.body || {};
  const r = await query(
    `UPDATE price_tiers SET min_qty = COALESCE($1, min_qty), price = COALESCE($2, price),
            start_date = $3, end_date = $4, active = COALESCE($5, active)
     WHERE id = $6 RETURNING *`,
    [num(min_qty), num(price), start_date || null, end_date || null,
      active === undefined ? null : !!active, req.params.id]
  );
  res.json(r.rows[0] || {});
}));

router.delete('/tiers/:id', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  await query('DELETE FROM price_tiers WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- 锁价 ----------
router.get('/locks', wrap(async (req, res) => {
  const r = await query(
    `SELECT l.*, p.name AS product_name, p.sku FROM price_locks l
     LEFT JOIN products p ON p.id = l.product_id ORDER BY l.id DESC`
  );
  res.json(r.rows);
}));

router.post('/locks', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  const { scope, level, customer_id, product_id, price, start_at, end_at, note } = req.body || {};
  const r = await query(
    `INSERT INTO price_locks (scope, level, customer_id, product_id, price, start_at, end_at, note, active)
     VALUES ($1,$2,$3,$4,$5,COALESCE($6::timestamptz, now()),$7::timestamptz,$8,true) RETURNING *`,
    [scope || 'all', level || null, customer_id ? Number(customer_id) : null,
      product_id ? Number(product_id) : null, num(price), start_at || null, end_at || null, note || '']
  );
  res.json(r.rows[0]);
}));

router.put('/locks/:id', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  const { price, end_at, note, active } = req.body || {};
  const r = await query(
    `UPDATE price_locks SET price = COALESCE($1, price), end_at = $2::timestamptz,
            note = COALESCE($3, note), active = COALESCE($4, active)
     WHERE id = $5 RETURNING *`,
    [num(price), end_at || null, note === undefined ? null : note,
      active === undefined ? null : !!active, req.params.id]
  );
  res.json(r.rows[0] || {});
}));

router.delete('/locks/:id', wrap(async (req, res) => {
  if (!canWrite(req.user)) return deny(req, res);
  await query('DELETE FROM price_locks WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- 试算 ----------
router.post('/quote', wrap(async (req, res) => {
  const { customer_id, items } = req.body || {};
  const cid = req.user.role === '客户' ? await customerIdOf(req.user) : Number(customer_id);
  if (!cid) return res.status(400).json({ error: '缺少客户' });
  const rows = await pricing.quote({ customerId: cid, items });
  const total = rows.reduce((s, r) => s + (r.ok ? r.price * (r.qty + (r.gift || 0)) : 0), 0);
  res.json({ items: rows, total: Math.round(total * 100) / 100 });
}));

async function customerIdOf(user) {
  const r = await query('SELECT customer_id FROM customer_companies WHERE user_id = $1 ORDER BY customer_id LIMIT 1', [user.id]);
  return r.rows.length ? r.rows[0].customer_id : null;
}

module.exports = router;
