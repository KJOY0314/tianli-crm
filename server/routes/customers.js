// 客户档案
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

const isSales = u => u && u.role === '业务员';

// 列表（支持搜索；业务员只能看自己名下客户）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const sales = isSales(req.user);
  const r = await query(
    `SELECT c.id, c.name, c.ctype, c.tag, c.address, c.contact, c.phone, c.status,
            c.brand_scale, c.accumulated, c.receivable,
            u.name AS salesperson_name
     FROM customers c LEFT JOIN users u ON u.id = c.salesperson_id
     WHERE ($1 = '' OR c.name ILIKE '%'||$1||'%' OR c.contact ILIKE '%'||$1||'%' OR c.phone ILIKE '%'||$1||'%')
       AND ($2 = false OR c.salesperson_id = $3)
     ORDER BY c.id`,
    [q, sales, req.user.id]
  );
  res.json(r.rows);
}));

// 详情（含资质附件、订单、回款、拜访）
router.get('/:id', wrap(async (req, res) => {
  const c = await query(
    `SELECT c.*, u.name AS salesperson_name FROM customers c LEFT JOIN users u ON u.id=c.salesperson_id WHERE c.id=$1`,
    [req.params.id]
  );
  if (c.rows.length === 0) return res.status(404).json({ error: '客户不存在' });
  const [files, orders, payments, visits] = await Promise.all([
    query('SELECT * FROM customer_files WHERE customer_id=$1 ORDER BY id', [req.params.id]),
    query(
      `SELECT o.id, o.order_no, o.status, o.order_date,
              COALESCE((SELECT SUM(oi.qty*oi.price) FROM order_items oi WHERE oi.order_id=o.id),0) AS total
       FROM orders o WHERE o.customer_id=$1 ORDER BY o.order_date DESC`,
      [req.params.id]
    ),
    query('SELECT * FROM payments WHERE customer_id=$1 ORDER BY pay_date DESC', [req.params.id]),
    query(
      `SELECT v.id, v.visit_date, v.content, v.status, u.name AS salesperson_name
       FROM visits v LEFT JOIN users u ON u.id=v.salesperson_id WHERE v.customer_id=$1 ORDER BY v.visit_date DESC`,
      [req.params.id]
    ),
  ]);
  res.json({ ...c.rows[0], files: files.rows, orders: orders.rows, payments: payments.rows, visits: visits.rows });
}));

// 新增
router.post('/', wrap(async (req, res) => {
  const { name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale } = req.body || {};
  if (!name) return res.status(400).json({ error: '客户名称不能为空' });
  const r = await query(
    `INSERT INTO customers (name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [name, ctype || '经销商', tag || '流通', address || '', contact || '', phone || '', salesperson_id || null, status || '合作中', brand_scale || '']
  );
  res.json(r.rows[0]);
}));

// 更新
router.put('/:id', wrap(async (req, res) => {
  const { name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale } = req.body || {};
  const r = await query(
    `UPDATE customers SET name=$1, ctype=$2, tag=$3, address=$4, contact=$5, phone=$6, salesperson_id=$7, status=$8, brand_scale=$9
     WHERE id=$10 RETURNING *`,
    [name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 删除
router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM customers WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
