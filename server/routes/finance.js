// 财务：应收 / 回款 / 返利 / 破损补偿
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

// 顶部四个指标
router.get('/summary', wrap(async (req, res) => {
  const [recv, pay, rebate, damage] = await Promise.all([
    query('SELECT COALESCE(SUM(amount),0) AS v FROM receivables'),
    query("SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE date_trunc('month', pay_date) = date_trunc('month', CURRENT_DATE)"),
    query('SELECT COALESCE(SUM(rebate_amount),0) AS v FROM rebates'),
    query('SELECT COALESCE(SUM(qty),0) AS v FROM damage_compensations'),
  ]);
  res.json({
    receivable: recv.rows[0].v,
    payment: pay.rows[0].v,
    rebate: rebate.rows[0].v,
    damage: damage.rows[0].v,
  });
}));

// ---------- 应收账款 ----------
router.get('/receivables', wrap(async (req, res) => {
  const r = await query(
    `SELECT r.*, c.name AS customer_name,
            CASE WHEN r.due_date < CURRENT_DATE THEN '已逾期' ELSE '正常' END AS status_calc,
            (CURRENT_DATE - r.due_date) AS overdue_days
     FROM receivables r JOIN customers c ON c.id=r.customer_id ORDER BY r.due_date ASC`
  );
  res.json(r.rows);
}));

router.post('/receivables', wrap(async (req, res) => {
  const { customer_id, amount, credit_days, due_date } = req.body || {};
  if (!customer_id || !amount) return res.status(400).json({ error: '请选择客户并填写金额' });
  const r = await query(
    'INSERT INTO receivables (customer_id, amount, credit_days, due_date) VALUES ($1,$2,$3,$4) RETURNING *',
    [customer_id, amount, credit_days || '30天', due_date || null]
  );
  res.json(r.rows[0]);
}));

router.put('/receivables/:id', wrap(async (req, res) => {
  const { amount, credit_days, due_date } = req.body || {};
  const r = await query(
    'UPDATE receivables SET amount=$1, credit_days=$2, due_date=$3 WHERE id=$4 RETURNING *',
    [amount, credit_days, due_date, req.params.id]
  );
  res.json(r.rows[0]);
}));

router.delete('/receivables/:id', wrap(async (req, res) => {
  await query('DELETE FROM receivables WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- 回款记录 ----------
router.get('/payments', wrap(async (req, res) => {
  const r = await query(
    `SELECT p.*, c.name AS customer_name, o.order_no
     FROM payments p JOIN customers c ON c.id=p.customer_id LEFT JOIN orders o ON o.id=p.order_id
     ORDER BY p.pay_date DESC`
  );
  res.json(r.rows);
}));

router.post('/payments', wrap(async (req, res) => {
  const { customer_id, order_id, amount, method, pay_date } = req.body || {};
  if (!customer_id || !amount) return res.status(400).json({ error: '请选择客户并填写金额' });
  const r = await query(
    'INSERT INTO payments (customer_id, order_id, amount, method, pay_date) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [customer_id, order_id || null, amount, method || '银行转账', pay_date || new Date().toISOString().slice(0, 10)]
  );
  // 行为埋点：回款/付款登记
  require('../lib/events').logEvent({
    userId: req.user && req.user.id,
    event: 'pay_success',
    targetType: 'payment',
    targetId: r.rows[0].id,
    amount,
    payload: { customer_id, order_id: order_id || null, method: method || '银行转账' },
  });
  res.json(r.rows[0]);
}));

router.delete('/payments/:id', wrap(async (req, res) => {
  await query('DELETE FROM payments WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- 返利 ----------
router.get('/rebates', wrap(async (req, res) => {
  const r = await query(
    `SELECT r.*, c.name AS customer_name FROM rebates r JOIN customers c ON c.id=r.customer_id ORDER BY r.id`
  );
  res.json(r.rows);
}));

router.post('/rebates', wrap(async (req, res) => {
  const { customer_id, quarter, target, achieved, rebate_amount } = req.body || {};
  if (!customer_id) return res.status(400).json({ error: '请选择客户' });
  const r = await query(
    'INSERT INTO rebates (customer_id, quarter, target, achieved, rebate_amount) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [customer_id, quarter || '', target || 0, achieved || 0, rebate_amount || 0]
  );
  res.json(r.rows[0]);
}));

router.put('/rebates/:id', wrap(async (req, res) => {
  const { quarter, target, achieved, rebate_amount } = req.body || {};
  const r = await query(
    'UPDATE rebates SET quarter=$1, target=$2, achieved=$3, rebate_amount=$4 WHERE id=$5 RETURNING *',
    [quarter, target, achieved, rebate_amount, req.params.id]
  );
  res.json(r.rows[0]);
}));

router.delete('/rebates/:id', wrap(async (req, res) => {
  await query('DELETE FROM rebates WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- 破损补偿 ----------
router.get('/damages', wrap(async (req, res) => {
  const r = await query(
    `SELECT d.*, c.name AS customer_name FROM damage_compensations d JOIN customers c ON c.id=d.customer_id ORDER BY d.id`
  );
  res.json(r.rows);
}));

router.post('/damages', wrap(async (req, res) => {
  const { customer_id, quarter, sku, product_name, unit, qty, remark } = req.body || {};
  if (!customer_id) return res.status(400).json({ error: '请选择客户' });
  const r = await query(
    'INSERT INTO damage_compensations (customer_id, quarter, sku, product_name, unit, qty, remark) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [customer_id, quarter || '', sku || '', product_name || '', unit || '箱', qty || 0, remark || '']
  );
  res.json(r.rows[0]);
}));

router.put('/damages/:id', wrap(async (req, res) => {
  const { quarter, sku, product_name, unit, qty, remark } = req.body || {};
  const r = await query(
    'UPDATE damage_compensations SET quarter=$1, sku=$2, product_name=$3, unit=$4, qty=$5, remark=$6 WHERE id=$7 RETURNING *',
    [quarter, sku, product_name, unit, qty, remark, req.params.id]
  );
  res.json(r.rows[0]);
}));

router.delete('/damages/:id', wrap(async (req, res) => {
  await query('DELETE FROM damage_compensations WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
