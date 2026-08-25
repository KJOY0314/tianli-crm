// 渠道动销：拜访 + 定位打卡
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

const isSales = u => u && u.role === '业务员';

// ---------- 定位打卡 ----------
router.get('/punches', wrap(async (req, res) => {
  const r = await query(
    `SELECT p.*, u.name AS salesperson_name, c.name AS customer_name
     FROM punches p LEFT JOIN users u ON u.id=p.salesperson_id LEFT JOIN customers c ON c.id=p.customer_id
     ORDER BY p.punch_time DESC LIMIT 100`
  );
  res.json(r.rows);
}));

router.post('/punches', wrap(async (req, res) => {
  const { customer_id, lat, lng } = req.body || {};
  const r = await query(
    'INSERT INTO punches (salesperson_id, customer_id, lat, lng) VALUES ($1,$2,$3,$4) RETURNING *',
    [req.user.id, customer_id || null, lat || '', lng || '']
  );
  res.json(r.rows[0]);
}));

// ---------- 拜访 ----------
router.get('/', wrap(async (req, res) => {
  const date = req.query.date || '';
  const sales = isSales(req.user);
  const r = await query(
    `SELECT v.*, u.name AS salesperson_name, c.name AS customer_name
     FROM visits v LEFT JOIN users u ON u.id=v.salesperson_id LEFT JOIN customers c ON c.id=v.customer_id
     WHERE ($1 = '' OR v.visit_date = $1::date)
       AND ($2 = false OR v.salesperson_id = $3)
     ORDER BY v.visit_date DESC, v.id DESC`,
    [date, sales, req.user.id]
  );
  res.json(r.rows);
}));

router.post('/', wrap(async (req, res) => {
  const { customer_id, visit_date, vtime, content, display, feedback, photos, status } = req.body || {};
  if (!customer_id) return res.status(400).json({ error: '请选择客户' });
  const r = await query(
    `INSERT INTO visits (salesperson_id, customer_id, visit_date, vtime, content, display, feedback, photos, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.user.id, customer_id, visit_date || new Date().toISOString().slice(0, 10), vtime || '', content || '', display || '', feedback || '', photos || '', status || '待打卡']
  );
  res.json(r.rows[0]);
}));

router.put('/:id', wrap(async (req, res) => {
  const { customer_id, visit_date, vtime, content, display, feedback, photos, status } = req.body || {};
  const r = await query(
    `UPDATE visits SET customer_id=$1, visit_date=$2, vtime=$3, content=$4, display=$5, feedback=$6, photos=$7, status=$8
     WHERE id=$9 RETURNING *`,
    [customer_id, visit_date, vtime, content, display, feedback, photos, status, req.params.id]
  );
  res.json(r.rows[0]);
}));

router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM visits WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
