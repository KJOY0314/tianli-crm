// 订单（下单即扣库存、删单回补）+ 明细 + 支付凭证（下单时上传）
const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { pool, query, wrap } = require('../db');

const isCustomer = u => u && u.role === '客户';
const UPLOAD_DIR = '/var/www/crm/uploads';

// 解析支付凭证（base64 图片）→ {ok, value:{ext,buf}} 或 {ok:false, error}
function parseVoucherImage(data) {
  if (!data) return { ok: true, value: null };
  const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/.exec(data);
  if (!m) return { ok: false, error: '支付凭证仅支持 png/jpg/gif/webp 图片' };
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 10 * 1024 * 1024) return { ok: false, error: '图片不能超过 10MB' };
  return { ok: true, value: { ext: m[1] === 'jpeg' ? 'jpg' : m[1], buf } };
}

// 库存加减（下单扣减为负 / 删单回补为正）；无库存行时自动建行
async function adjustStock(client, productId, delta) {
  await client.query(
    `INSERT INTO stock (product_id, quantity, initial_qty, safety_stock)
     VALUES ($1, $2, 0, 0)
     ON CONFLICT (product_id) DO UPDATE SET quantity = stock.quantity + $2, updated_at = now()`,
    [productId, delta]
  );
}

// 客户账户 → 其关联的所有公司（客商）id
async function customerIdsOf(user) {
  if (!user || user.role !== '客户') return [];
  const r = await query('SELECT customer_id FROM customer_companies WHERE user_id=$1', [user.id]);
  return r.rows.map(x => x.customer_id);
}

// 列表（客户只看到自己的；员工不分职级看全部）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const cust = isCustomer(req.user);
  const cids = await customerIdsOf(req.user);
  const uid = req.user.id;
  const r = await query(
    `SELECT o.id, o.order_no, o.status, to_char(o.ship_date, 'YYYY-MM-DD') AS ship_date, o.pay_voucher, o.created_at, o.remark,
            COALESCE(o.customer_name, c.name) AS customer_name, u.name AS salesperson_name,
            (SELECT p.name FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=o.id ORDER BY oi.id LIMIT 1) AS product_name,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id=o.id) AS item_count,
            COALESCE((SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id=o.id),0) AS total_qty,
            COALESCE((SELECT SUM(oi.qty*oi.price) FROM order_items oi WHERE oi.order_id=o.id),0) AS total_amount
     FROM orders o
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN users u ON u.id = o.salesperson_id
     WHERE ($1 = '' OR o.order_no ILIKE '%'||$1||'%' OR o.customer_name ILIKE '%'||$1||'%' OR c.name ILIKE '%'||$1||'%')
       AND ($2 = false OR o.customer_id = ANY($3::int[]) OR o.created_by = $4)
     ORDER BY o.created_at DESC, o.id DESC`,
    [q, cust, cids, uid]
  );
  res.json(r.rows);
}));

// 详情（含明细）
router.get('/:id', wrap(async (req, res) => {
  const o = await query(
    `SELECT o.id, o.order_no, o.customer_id,
            COALESCE(o.customer_name, c.name) AS customer_name,
            to_char(o.ship_date, 'YYYY-MM-DD') AS ship_date,
            o.salesperson_id, u.name AS salesperson_name,
            o.pay_voucher, o.remark, o.status, o.created_at
     FROM orders o LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN users u ON u.id=o.salesperson_id
     WHERE o.id=$1`,
    [req.params.id]
  );
  if (o.rows.length === 0) return res.status(404).json({ error: '订单不存在' });
  if (isCustomer(req.user)) {
    const cids = await customerIdsOf(req.user);
    if (!cids.includes(o.rows[0].customer_id) && o.rows[0].created_by !== req.user.id) return res.status(404).json({ error: '订单不存在' });
  }
  const items = await query(
    `SELECT oi.id, oi.product_id, oi.unit, oi.qty, oi.price, oi.gift, oi.remark,
            p.name AS product_name, p.sku, (oi.qty*oi.price) AS amount,
            COALESCE(s.quantity, 0) AS stock_qty, COALESCE(s.safety_stock, 0) AS safety_stock
     FROM order_items oi JOIN products p ON p.id=oi.product_id
     LEFT JOIN stock s ON s.product_id=oi.product_id
     WHERE oi.order_id=$1 ORDER BY oi.id`,
    [req.params.id]
  );
  res.json({ ...o.rows[0], items: items.rows });
}));

// 新增（客户自助下单：下单人=当前账户；下单同时上传付款凭证并扣库存，进入待审核）
router.post('/', wrap(async (req, res) => {
  const { ship_date, remark, items, customer_id, pay_voucher } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: '请添加订单明细' });
  if (req.user.role === '客户' && !pay_voucher) return res.status(400).json({ error: '请上传付款凭证后再提交订单' });
  // 付款凭证（客户必传、员工选传）：保存图片并记录 URL
  let voucherUrl = null;
  if (pay_voucher) {
    const pv = parseVoucherImage(pay_voucher);
    if (!pv.ok) return res.status(400).json({ error: pv.error });
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const fname = 'voucher_' + Date.now() + '_' + Math.floor(1000 + Math.random() * 9000) + '.' + pv.value.ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, fname), pv.value.buf);
    voucherUrl = '/uploads/' + fname;
  }
  const d = new Date();
  const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const orderNo = 'ORD-' + ymd + '-' + String(Math.floor(1000 + Math.random() * 9000));
  let customerId = null;
  let customerName = req.user.name || req.user.username;
  if (req.user.role === '客户') {
    const cids = await customerIdsOf(req.user);
    const cid = Number(customer_id);
    if (!cids.includes(cid)) return res.status(400).json({ error: '请选择正确的下单公司' });
    const cr = await query('SELECT id, name FROM customers WHERE id=$1', [cid]);
    if (!cr.rows.length) return res.status(400).json({ error: '下单公司不存在' });
    customerId = cr.rows[0].id;
    customerName = cr.rows[0].name;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orr = await client.query(
      `INSERT INTO orders (order_no, customer_id, customer_name, ship_date, remark, status, pay_voucher, created_by)
       VALUES ($1,$2,$3,$4,$5,'待审核',$6,$7) RETURNING id, order_no`,
      [orderNo, customerId, customerName, ship_date || null, remark || '', voucherUrl, req.user.id]
    );
    const oid = orr.rows[0].id;
    for (const it of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [oid, it.product_id, it.unit || '箱', it.qty || 0, it.price || 0, it.gift || 0, it.remark || '']
      );
      // 下单即扣库存（数量 + 赠品都算实际占用）
      await adjustStock(client, it.product_id, -((Number(it.qty) || 0) + (Number(it.gift) || 0)));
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

// 更新（状态流转 / 预期发货时间 / 备注 / 下单人）
router.put('/:id', wrap(async (req, res) => {
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (cur.rows.length === 0) return res.status(404).json({ error: '订单不存在' });
  const c = cur.rows[0];
  const status = req.body.status !== undefined ? req.body.status : c.status;
  const ship_date = req.body.ship_date !== undefined ? req.body.ship_date : c.ship_date;
  const customer_name = req.body.customer_name !== undefined ? req.body.customer_name : c.customer_name;
  const remark = req.body.remark !== undefined ? req.body.remark : c.remark;
  const r = await query(
    `UPDATE orders SET status=$1, ship_date=$2, customer_name=$3, remark=$4 WHERE id=$5 RETURNING *`,
    [status, ship_date, customer_name, remark, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 上传 / 重新上传支付凭证（下单后、发货前可修改）
router.post('/:id/voucher', wrap(async (req, res) => {
  const vo = await query('SELECT status, customer_id, created_by FROM orders WHERE id=$1', [req.params.id]);
  if (!vo.rows.length) return res.status(404).json({ error: '订单不存在' });
  if (isCustomer(req.user)) {
    const cids = await customerIdsOf(req.user);
    if (!cids.includes(vo.rows[0].customer_id) && vo.rows[0].created_by !== req.user.id) return res.status(404).json({ error: '订单不存在' });
    if (vo.rows[0].status === '已发货') return res.status(400).json({ error: '订单已发货，不能再修改支付凭证' });
  }
  const { data } = req.body || {};
  if (!data) return res.status(400).json({ error: '未收到图片数据' });
  const pv = parseVoucherImage(data);
  if (!pv.ok) return res.status(400).json({ error: pv.error });
  const { ext, buf } = pv.value;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const fname = 'voucher_' + req.params.id + '_' + Date.now() + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, fname), buf);
  const url = '/uploads/' + fname;
  await query('UPDATE orders SET pay_voucher=$1 WHERE id=$2', [url, req.params.id]);
  res.json({ pay_voucher: url });
}));

// 删除（回补库存）
router.delete('/:id', wrap(async (req, res) => {
  const items = await query('SELECT product_id, qty, gift FROM order_items WHERE order_id=$1', [req.params.id]);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const it of items.rows) await adjustStock(client, it.product_id, (Number(it.qty) || 0) + (Number(it.gift) || 0));
    await client.query('DELETE FROM orders WHERE id=$1', [req.params.id]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json({ ok: true });
}));

module.exports = router;
