// 订单（不扣库存）+ 明细
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');

const isSales = u => u && u.role === '业务员';

// 列表（带客户/业务员/首个产品/合计，业务员只看到自己的）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const sales = isSales(req.user);
  const r = await query(
    `SELECT o.id, o.order_no, o.otype, o.status, o.order_date, o.remark,
            c.name AS customer_name, u.name AS salesperson_name,
            (SELECT p.name FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=o.id ORDER BY oi.id LIMIT 1) AS product_name,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id=o.id) AS item_count,
            COALESCE((SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id=o.id),0) AS total_qty,
            COALESCE((SELECT SUM(oi.qty*oi.price) FROM order_items oi WHERE oi.order_id=o.id),0) AS total_amount
     FROM orders o
     JOIN customers c ON c.id = o.customer_id
     LEFT JOIN users u ON u.id = o.salesperson_id
     WHERE ($1 = '' OR o.order_no ILIKE '%'||$1||'%' OR c.name ILIKE '%'||$1||'%')
       AND ($2 = false OR o.salesperson_id = $3)
     ORDER BY o.order_date DESC, o.id DESC`,
    [q, sales, req.user.id]
  );
  res.json(r.rows);
}));

// 详情（含明细）
router.get('/:id', wrap(async (req, res) => {
  const o = await query(
    `SELECT o.*, c.name AS customer_name, u.name AS salesperson_name
     FROM orders o JOIN customers c ON c.id=o.customer_id LEFT JOIN users u ON u.id=o.salesperson_id
     WHERE o.id=$1`,
    [req.params.id]
  );
  if (o.rows.length === 0) return res.status(404).json({ error: '订单不存在' });
  const items = await query(
    `SELECT oi.id, oi.product_id, oi.unit, oi.qty, oi.price, oi.gift, oi.remark,
            p.name AS product_name, p.sku, (oi.qty*oi.price) AS amount
     FROM order_items oi JOIN products p ON p.id=oi.product_id
     WHERE oi.order_id=$1 ORDER BY oi.id`,
    [req.params.id]
  );
  res.json({ ...o.rows[0], items: items.rows });
}));

// 新增（含明细，事务）
router.post('/', wrap(async (req, res) => {
  const { customer_id, otype, salesperson_id, remark, order_date, items } = req.body || {};
  if (!customer_id || !Array.isArray(items) || items.length === 0) return res.status(400).json({ error: '请选择客户并添加明细行' });
  const d = new Date();
  const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const orderNo = 'ORD-' + ymd + '-' + String(Math.floor(1000 + Math.random() * 9000));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orr = await client.query(
      `INSERT INTO orders (order_no, customer_id, otype, salesperson_id, remark, status, order_date)
       VALUES ($1,$2,$3,$4,$5,'待审核',$6) RETURNING id, order_no`,
      [orderNo, customer_id, otype || '正常销售', salesperson_id || null, remark || '', order_date || ymd]
    );
    const oid = orr.rows[0].id;
    for (const it of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [oid, it.product_id, it.unit || '箱', it.qty || 0, it.price || 0, it.gift || 0, it.remark || '']
      );
    }
    await client.query('COMMIT');
    res.json({ id: oid, order_no: orderNo });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// 更新（常用于改状态：审核/发货/签收）
router.put('/:id', wrap(async (req, res) => {
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (cur.rows.length === 0) return res.status(404).json({ error: '订单不存在' });
  const c = cur.rows[0];
  const status = req.body.status !== undefined ? req.body.status : c.status;
  const otype = req.body.otype !== undefined ? req.body.otype : c.otype;
  const salesperson_id = req.body.salesperson_id !== undefined ? req.body.salesperson_id : c.salesperson_id;
  const remark = req.body.remark !== undefined ? req.body.remark : c.remark;
  const order_date = req.body.order_date !== undefined ? req.body.order_date : c.order_date;
  const r = await query(
    `UPDATE orders SET status=$1, otype=$2, salesperson_id=$3, remark=$4, order_date=$5 WHERE id=$6 RETURNING *`,
    [status, otype, salesperson_id, remark, order_date, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 删除
router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM orders WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
