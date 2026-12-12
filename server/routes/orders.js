// 订单：下单（算价/授信/扣库存）、审核、发货（支持分批）、签收、取消、改单、凭证
const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const orderCreate = require('../lib/orderCreate');
const orderFlow = require('../lib/orderFlow');
const credit = require('../lib/credit');
const settings = require('../lib/settings');
const stockLib = require('../lib/stock');
const notify = require('../lib/notify');
const roles = require('../lib/roles');

const isCustomer = u => u && u.role === '客户';
const UPLOAD_DIR = process.env.UPLOAD_DIR || '/var/www/crm/uploads';

// 解析支付凭证（base64 图片）→ {ok, value:{ext,buf}} 或 {ok:false, error}
function parseVoucherImage(data) {
  if (!data) return { ok: true, value: null };
  const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/.exec(data);
  if (!m) return { ok: false, error: '支付凭证仅支持 png/jpg/gif/webp 图片' };
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 10 * 1024 * 1024) return { ok: false, error: '图片不能超过 10MB' };
  return { ok: true, value: { ext: m[1] === 'jpeg' ? 'jpg' : m[1], buf } };
}

function saveVoucher(data, prefix) {
  const pv = parseVoucherImage(data);
  if (!pv.ok) return { ok: false, error: pv.error };
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const fname = prefix + '_' + Date.now() + '_' + Math.floor(1000 + Math.random() * 9000) + '.' + pv.value.ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, fname), pv.value.buf);
  return { ok: true, url: '/uploads/' + fname };
}

// 客户可见范围
async function guardCustomer(req, order) {
  if (!isCustomer(req.user)) return true;
  const cids = await orderCreate.customerIdsOf(req.user);
  return cids.includes(order.customer_id) || order.created_by === req.user.id;
}

// 列表（客户只看到自己的；员工不分职级看全部，business scope 开关可收紧）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const status = req.query.status || '';
  const customerId = Number(req.query.customer_id) || 0;
  const from = req.query.from || '';
  const to = req.query.to || '';
  const cust = isCustomer(req.user);
  const cids = await orderCreate.customerIdsOf(req.user);
  const uid = req.user.id;
  const r = await query(
    `SELECT o.id, o.order_no, o.status, o.settle_mode, o.credit_amount,
            COALESCE(o.total_amount, (SELECT COALESCE(SUM(oi.qty*oi.price),0) FROM order_items oi WHERE oi.order_id=o.id)) AS total_amount,
            to_char(o.ship_date, 'YYYY-MM-DD') AS ship_date, o.pay_voucher, o.created_at, o.remark,
            o.delivery_no, o.carrier, o.is_reserve, o.shortage, o.reject_reason, o.cancel_reason,
            COALESCE(o.customer_name, c.name) AS customer_name, u.name AS salesperson_name,
            (SELECT p.name FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=o.id ORDER BY oi.id LIMIT 1) AS product_name,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id=o.id) AS item_count,
            COALESCE((SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id=o.id),0) AS total_qty
     FROM orders o
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN users u ON u.id = o.salesperson_id
     WHERE ($1 = '' OR o.order_no ILIKE '%'||$1||'%' OR o.customer_name ILIKE '%'||$1||'%' OR c.name ILIKE '%'||$1||'%')
       AND ($2 = false OR o.customer_id = ANY($3::int[]) OR o.created_by = $4)
       AND ($5 = '' OR o.status = $5)
       AND ($6 = 0 OR o.customer_id = $6)
       AND ($7 = '' OR o.created_at >= $7::date)
       AND ($8 = '' OR o.created_at < ($8::date + 1))
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT 500`,
    [q, cust, cids, uid, status, customerId, from, to]
  );
  res.json(r.rows);
}));

// 详情（含明细 + 状态日志 + 发货记录）
router.get('/:id', wrap(async (req, res) => {
  const o = await query(
    `SELECT o.*, COALESCE(o.customer_name, c.name) AS customer_name,
            to_char(o.ship_date, 'YYYY-MM-DD') AS ship_date,
            u.name AS salesperson_name,
            COALESCE(NULLIF(o.addr_name, ''), a.name) AS addr_name,
            COALESCE(NULLIF(o.addr_contact, ''), a.contact) AS addr_contact,
            COALESCE(NULLIF(o.addr_phone, ''), a.phone) AS addr_phone,
            COALESCE(NULLIF(o.addr_region, ''), a.region) AS addr_region,
            COALESCE(NULLIF(o.addr_detail, ''), a.addr) AS addr_detail,
            COALESCE(o.total_amount, 0) AS total_amount
     FROM orders o
     LEFT JOIN customers c ON c.id=o.customer_id
     LEFT JOIN users u ON u.id=o.salesperson_id
     LEFT JOIN customer_addresses a ON a.id=o.address_id
     WHERE o.id=$1`,
    [req.params.id]
  );
  if (o.rows.length === 0) return res.status(404).json({ error: '订单不存在' });
  const order = o.rows[0];
  if (!(await guardCustomer(req, order))) return res.status(404).json({ error: '订单不存在' });

  const [items, logs, shipments] = await Promise.all([
    query(
      `SELECT oi.id, oi.product_id, oi.unit, oi.qty, oi.price, oi.gift, oi.remark,
              oi.price_source, oi.base_price, COALESCE(oi.amount, oi.qty*oi.price) AS amount,
              p.name AS product_name, p.sku, p.spec, p.image,
              COALESCE(s.quantity, 0) AS stock_qty, COALESCE(s.safety_stock, 0) AS safety_stock
       FROM order_items oi JOIN products p ON p.id=oi.product_id
       LEFT JOIN stock s ON s.product_id=oi.product_id
       WHERE oi.order_id=$1 ORDER BY oi.id`,
      [req.params.id]
    ),
    orderFlow.logs(req.params.id),
    query(
      `SELECT os.id, os.delivery_no, os.carrier, os.items, os.note,
              to_char(os.shipped_at,'YYYY-MM-DD HH24:MI') AS shipped_at
       FROM order_shipments os WHERE os.order_id=$1 ORDER BY os.id`,
      [req.params.id]
    ).catch(() => ({ rows: [] })),
  ]);
  const cfg = await settings.getAll();
  res.json({
    ...order,
    items: items.rows,
    logs: logs || [],
    shipments: shipments.rows || [],
    can_cancel: !['已签收', '已取消'].includes(order.status),
    can_sign: order.status === '已发货' && settings.isOn(cfg.order_sign_required),
    sign_required: settings.isOn(cfg.order_sign_required),
    credit: await credit.state(order.customer_id).catch(() => null),
  });
}));

// 新增订单（客户自助下单 / 员工代下单）
router.post('/', wrap(async (req, res) => {
  const { ship_date, remark, items, customer_id, pay_voucher, address_id, is_reserve } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: '请添加订单明细' });

  // 结算方式预判（决定是否必须上传凭证）
  let needVoucher = false;
  try {
    const cfg = await settings.getAll();
    if (!settings.isOn(cfg.credit_enabled)) needVoucher = true;
    else {
      const cid = isCustomer(req.user) ? (await orderCreate.customerIdsOf(req.user))[0] : Number(customer_id);
      const st = cid ? await credit.state(cid) : null;
      needVoucher = !st || st.settle_mode !== '赊销';
    }
  } catch (e) { needVoucher = true; }
  if (isCustomer(req.user) && !pay_voucher && needVoucher) {
    return res.status(400).json({ error: '请上传付款凭证后再提交订单' });
  }

  let voucherUrl = null;
  if (pay_voucher) {
    const sv = saveVoucher(pay_voucher, 'voucher');
    if (!sv.ok) return res.status(400).json({ error: sv.error });
    voucherUrl = sv.url;
  }

  // 兼容老前端：员工传的 price 视为手工改价
  const mapped = items.map(it => ({
    product_id: it.product_id,
    qty: Number(it.qty) || 0,
    gift: Number(it.gift) || 0,
    unit: it.unit,
    remark: it.remark,
    manual_price: it.manual_price !== undefined ? it.manual_price
      : (!isCustomer(req.user) && it.price !== undefined ? it.price : undefined),
  }));

  const out = await orderCreate.createOrder({
    user: req.user, customerId: customer_id, items: mapped,
    shipDate: ship_date, remark, payVoucher: voucherUrl,
    addressId: address_id, isReserve: is_reserve,
  });
  res.json(out);
}));

// 更新（备注 / 预期发货时间 / 下单公司名；状态流转请走专用接口）
router.put('/:id', wrap(async (req, res) => {
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (cur.rows.length === 0) return res.status(404).json({ error: '订单不存在' });
  const c = cur.rows[0];
  if (!(await guardCustomer(req, c))) return res.status(404).json({ error: '订单不存在' });
  if (isCustomer(req.user)) return res.status(403).json({ error: '客户不能修改订单' });

  const ship_date = req.body.ship_date !== undefined ? req.body.ship_date : c.ship_date;
  const customer_name = req.body.customer_name !== undefined ? req.body.customer_name : c.customer_name;
  const remark = req.body.remark !== undefined ? req.body.remark : c.remark;
  const r = await query(
    'UPDATE orders SET ship_date=$1, customer_name=$2, remark=$3 WHERE id=$4 RETURNING *',
    [ship_date, customer_name, remark, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 改单（发货前替换明细）
router.put('/:id/items', wrap(async (req, res) => {
  if (isCustomer(req.user)) return res.status(403).json({ error: '客户不能改单，请取消后重新下单' });
  const items = (req.body.items || []).map(it => ({
    product_id: it.product_id, qty: Number(it.qty) || 0, gift: Number(it.gift) || 0,
    manual_price: it.manual_price !== undefined ? it.manual_price : it.price,
  }));
  const out = await orderCreate.updateOrderItems({ orderId: req.params.id, user: req.user, items, remark: req.body.remark });
  res.json(out);
}));

// 审核（通过 → 待发货；驳回 → 已取消 + reject_reason）
router.post('/:id/audit', wrap(async (req, res) => {
  if (!roles.canAuditOrder(req.user.role)) return res.status(403).json({ error: '无审核权限' });
  const { approve, reason } = req.body || {};
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '订单不存在' });
  const order = cur.rows[0];
  if (order.status !== '待审核') return res.status(400).json({ error: '仅待审核订单可审核' });

  if (approve === false) {
    const out = await orderCreate.cancelOrder({ orderId: Number(req.params.id), user: req.user, reason: reason || '审核驳回' });
    await query('UPDATE orders SET reject_reason=$1 WHERE id=$2', [reason || '审核驳回', req.params.id]);
    try { await notify.notifyRoles(['客户'], { title: '订单被驳回', content: `订单 ${order.order_no} 被驳回：${reason || '未说明原因'}`, kind: 'order', refType: 'order', refId: order.id }); } catch (e) {}
    return res.json({ ...out, status: '已取消' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await orderFlow.changeStatus(client, { orderId: Number(req.params.id), from: '待审核', to: '待发货', operatorId: req.user.id, note: reason || '审核通过' });
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  try { await notify.notifyRoles(['客户', '内勤'], { title: '订单已审核', content: `订单 ${order.order_no} 审核通过，等待发货`, kind: 'order', refType: 'order', refId: order.id }); } catch (e) {}
  res.json({ ok: true, status: '待发货' });
}));

// 发货（支持分批：items 传本次发货数量）
router.post('/:id/ship', wrap(async (req, res) => {
  if (!roles.canShip(req.user.role)) return res.status(403).json({ error: '无发货权限' });
  const { delivery_no, carrier, items } = req.body || {};
  if (!delivery_no) return res.status(400).json({ error: '请填写物流单号' });
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '订单不存在' });
  const order = cur.rows[0];
  if (!['待发货', '部分发货'].includes(order.status)) return res.status(400).json({ error: '当前状态不可发货' });

  const cfg = await settings.getAll();
  const signRequired = settings.isOn(cfg.order_sign_required);

  const client = await pool.connect();
  let nextStatus;
  try {
    await client.query('BEGIN');
    const all = await client.query('SELECT id, product_id, qty FROM order_items WHERE order_id=$1', [req.params.id]);
    if (Array.isArray(items) && items.length) {
      // 分批：本次发货明细写 JSONB，与历史累计比较判断是否发完
      const payload = items.map(it => ({ product_id: it.product_id, qty: Number(it.qty) || 0 }));
      await client.query(
        'INSERT INTO order_shipments (order_id, delivery_no, carrier, items, note) VALUES ($1,$2,$3,$4,$5)',
        [req.params.id, delivery_no, carrier || '', JSON.stringify(payload), req.body.note || '']
      );
      const prev = await client.query('SELECT items FROM order_shipments WHERE order_id=$1', [req.params.id]);
      let shippedQty = 0;
      for (const row of prev.rows) {
        const arr = Array.isArray(row.items) ? row.items : [];
        shippedQty += arr.reduce((s, x) => s + (Number(x.qty) || 0), 0);
      }
      const totalQty = all.rows.reduce((s, r) => s + Number(r.qty), 0);
      nextStatus = shippedQty >= totalQty ? '已发货' : '部分发货';
    } else {
      const payload = all.rows.map(r => ({ product_id: r.product_id, qty: Number(r.qty) }));
      await client.query(
        'INSERT INTO order_shipments (order_id, delivery_no, carrier, items, note) VALUES ($1,$2,$3,$4,$5)',
        [req.params.id, delivery_no, carrier || '', JSON.stringify(payload), req.body.note || '']
      );
      nextStatus = '已发货';
    }
    await orderFlow.changeStatus(client, { orderId: Number(req.params.id), from: order.status, to: nextStatus, operatorId: req.user.id, note: '物流单号 ' + delivery_no });
    await client.query(
      'UPDATE orders SET delivery_no=$1, carrier=$2, shipped_at=now(), status=$3 WHERE id=$4',
      [delivery_no, carrier || '', nextStatus, req.params.id]
    );
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }

  try { await notify.notifyRoles(['客户'], { title: '订单已发货', content: `订单 ${order.order_no} 已发货，物流单号 ${delivery_no}（${carrier || '未填承运商'}）`, kind: 'order', refType: 'order', refId: order.id }); } catch (e) {}
  res.json({ ok: true, status: nextStatus, sign_required: signRequired });
}));

// 签收（开关关闭时由员工在后台确认，客户不显示按钮）
router.post('/:id/sign', wrap(async (req, res) => {
  const cfg = await settings.getAll();
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '订单不存在' });
  const order = cur.rows[0];
  if (!(await guardCustomer(req, order))) return res.status(404).json({ error: '订单不存在' });
  if (isCustomer(req.user) && !settings.isOn(cfg.order_sign_required)) return res.status(400).json({ error: '签收由仓库在后台确认' });
  if (order.status !== '已发货') return res.status(400).json({ error: '仅已发货订单可签收' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await orderFlow.changeStatus(client, { orderId: Number(req.params.id), from: '已发货', to: '已签收', operatorId: req.user.id, note: '确认签收' });
    await client.query('UPDATE orders SET signed_at=now() WHERE id=$1', [req.params.id]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  res.json({ ok: true, status: '已签收' });
}));

// 取消（回补库存 + 释放授信）
router.post('/:id/cancel', wrap(async (req, res) => {
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '订单不存在' });
  const order = cur.rows[0];
  if (!(await guardCustomer(req, order))) return res.status(404).json({ error: '订单不存在' });
  if (isCustomer(req.user) && order.status !== '待审核') return res.status(400).json({ error: '订单已进入流程，请联系业务员取消' });
  const out = await orderCreate.cancelOrder({ orderId: Number(req.params.id), user: req.user, reason: req.body.reason || (isCustomer(req.user) ? '客户取消' : '') });
  res.json(out);
}));

// 状态日志
router.get('/:id/logs', wrap(async (req, res) => {
  const lo = await query('SELECT id, customer_id FROM orders WHERE id=$1', [req.params.id]);
  if (!lo.rows.length) return res.status(404).json({ error: '订单不存在' });
  if (!(await guardCustomer(req, lo.rows[0]))) return res.status(404).json({ error: '订单不存在' });
  res.json(await orderFlow.logs(req.params.id));
}));

// 上传 / 重新上传支付凭证（下单后、发货前可修改）
router.post('/:id/voucher', wrap(async (req, res) => {
  const vo = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (!vo.rows.length) return res.status(404).json({ error: '订单不存在' });
  if (!(await guardCustomer(req, vo.rows[0]))) return res.status(404).json({ error: '订单不存在' });
  if (['已发货', '已签收', '已取消'].includes(vo.rows[0].status)) return res.status(400).json({ error: '订单已结束，不能再修改支付凭证' });
  const { data } = req.body || {};
  if (!data) return res.status(400).json({ error: '未收到图片数据' });
  const sv = saveVoucher(data, 'voucher_' + req.params.id);
  if (!sv.ok) return res.status(400).json({ error: sv.error });
  await query('UPDATE orders SET pay_voucher=$1 WHERE id=$2', [sv.url, req.params.id]);
  res.json({ pay_voucher: sv.url });
}));

// 删除（仅待审核订单硬删除；回补库存并释放授信）
router.delete('/:id', wrap(async (req, res) => {
  const cur = await query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '订单不存在' });
  const order = cur.rows[0];
  if (isCustomer(req.user)) return res.status(403).json({ error: '客户不能删除订单' });
  if (order.status !== '待审核') return res.status(400).json({ error: '只有待审核订单可以删除，其它请取消' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const items = await client.query('SELECT product_id, qty, gift FROM order_items WHERE order_id=$1', [req.params.id]);
    for (const it of items.rows) {
      const q = (Number(it.qty) || 0) + (Number(it.gift) || 0);
      if (q > 0) await stockLib.move(client, { productId: it.product_id, delta: q, type: '回补', refType: 'order', refId: Number(req.params.id), note: '删除回补', operatorId: req.user.id });
    }
    if (Number(order.credit_amount) > 0) {
      await credit.release(client, { customerId: order.customer_id, orderId: Number(req.params.id), amount: Number(order.credit_amount), note: '删除释放授信' });
    }
    await client.query('DELETE FROM order_items WHERE order_id=$1', [req.params.id]);
    await client.query('DELETE FROM order_status_log WHERE order_id=$1', [req.params.id]);
    await client.query('DELETE FROM order_shipments WHERE order_id=$1', [req.params.id]);
    await client.query('DELETE FROM orders WHERE id=$1', [req.params.id]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  res.json({ ok: true });
}));

module.exports = router;
