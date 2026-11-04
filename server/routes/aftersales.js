// 售后 / 报损：列表 / 详情 / 审核（补发或扣款）/ 完结
// 表结构见 migrate_v2_arch.sql：after_sales / after_sale_items
// 状态集合：待审核 / 已通过 / 已驳回 / 已完成
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const stock = require('../lib/stock');
const notify = require('../lib/notify');
const R = require('../lib/roles');

const STATUS = ['待审核', '已通过', '已驳回', '已完成'];
const TYPES = ['破损', '少货', '质量问题'];
const DEMANDS = ['补发', '扣款'];
const pick = (v, list, def) => (list.includes(v) ? v : def);
const num = n => Math.round((Number(n) || 0) * 100) / 100;

// 售后单号：AS-YYYYMMDD-XXXX
function asNo() {
  const d = new Date();
  const ymd = '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  return 'AS-' + ymd + '-' + String(Math.floor(1000 + Math.random() * 9000));
}

// 通知客户（best-effort：通知失败不影响审核结果）
async function notifyCustomer(customerId, payload) {
  try {
    const u = await query('SELECT user_id FROM customer_companies WHERE customer_id = $1 LIMIT 1', [customerId]);
    if (!u.rows.length) return null;
    return await notify.notify({ ...payload, userId: u.rows[0].user_id }, query);
  } catch (e) {
    return null;
  }
}

// 列表：客户名、订单号、状态、申请时间、诉求、金额
router.get('/', wrap(async (req, res) => {
  const status = req.query.status || '';
  const q = req.query.q || '';
  const cid = req.query.customer_id ? Number(req.query.customer_id) : null;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 20));
  const params = [status, q, cid];
  const where = `WHERE ($1 = '' OR a.status = $1)
       AND ($2 = '' OR a.as_no ILIKE '%'||$2||'%' OR c.name ILIKE '%'||$2||'%' OR o.order_no ILIKE '%'||$2||'%')
       AND ($3::int IS NULL OR a.customer_id = $3::int)`;
  const cnt = await query(
    `SELECT COUNT(*)::int AS n FROM after_sales a
     LEFT JOIN customers c ON c.id = a.customer_id
     LEFT JOIN orders o ON o.id = a.order_id ${where}`,
    params
  );
  const rows = await query(
    `SELECT a.id, a.as_no, a.customer_id, c.name AS customer_name,
            a.order_id, o.order_no, a.type, a.demand, a.amount, a.status,
            a.review_note, a.created_at,
            (SELECT COUNT(*)::int FROM after_sale_items i WHERE i.after_sale_id = a.id) AS item_count
     FROM after_sales a
     LEFT JOIN customers c ON c.id = a.customer_id
     LEFT JOIN orders o ON o.id = a.order_id
     ${where}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  res.json({ items: rows.rows, total: cnt.rows[0].n, page, pageSize });
}));

// 详情：含明细与照片（photos 是逗号分隔字符串，这里拆成数组返回，原字段保留）
router.get('/:id', wrap(async (req, res) => {
  const r = await query(
    `SELECT a.*, c.name AS customer_name, c.contact, c.phone, o.order_no, u.name AS review_by_name
     FROM after_sales a
     LEFT JOIN customers c ON c.id = a.customer_id
     LEFT JOIN orders o ON o.id = a.order_id
     LEFT JOIN users u ON u.id = a.review_by
     WHERE a.id = $1`,
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '售后单不存在' });
  const head = r.rows[0];
  const items = await query(
    `SELECT i.*, p.sku FROM after_sale_items i
     LEFT JOIN products p ON p.id = i.product_id
     WHERE i.after_sale_id = $1 ORDER BY i.id`,
    [req.params.id]
  );
  res.json({
    ...head,
    photos_list: String(head.photos || '').split(',').map(x => x.trim()).filter(Boolean),
    items: items.rows,
  });
}));

// 新建（内勤代客户登记，客户也可能走 /mall 端；这里供 PC 后台补录）
router.post('/', wrap(async (req, res) => {
  if (!R.canReviewAfterSale(req.user.role)) return res.status(403).json({ error: '没有售后登记权限' });
  const b = req.body || {};
  const cid = Number(b.customer_id);
  if (!cid) return res.status(400).json({ error: '请选择客户' });
  const c = await query('SELECT id FROM customers WHERE id = $1', [cid]);
  if (!c.rows.length) return res.status(404).json({ error: '客户不存在' });
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) return res.status(400).json({ error: '请填写售后明细' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let no = asNo();
    let ins = null;
    for (let i = 0; i < 3 && !ins; i++) {
      try {
        ins = await client.query(
          `INSERT INTO after_sales (as_no, customer_id, order_id, type, demand, photos, amount, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'待审核') RETURNING id, as_no`,
          [
            no, cid, b.order_id || null,
            pick(b.type, TYPES, '破损'),
            pick(b.demand, DEMANDS, '补发'),
            Array.isArray(b.photos) ? b.photos.join(',') : String(b.photos || ''),
            num(b.amount),
          ]
        );
      } catch (e) {
        if (e.code !== '23505') throw e; // 单号重复则重试
        no = asNo();
      }
    }
    if (!ins) throw new Error('售后单号生成失败，请重试');
    const id = ins.rows[0].id;
    for (const it of items) {
      await client.query(
        `INSERT INTO after_sale_items (after_sale_id, product_id, product_name, qty, reason)
         VALUES ($1,$2,$3,$4,$5)`,
        [id, it.product_id || null, it.product_name || '', num(it.qty), it.reason || '']
      );
    }
    await client.query('COMMIT');
    res.json({ id, as_no: ins.rows[0].as_no });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// 审核：approve=true 通过（补发出库 / 扣款冲减欠款），approve=false 驳回
router.post('/:id/review', wrap(async (req, res) => {
  if (!R.canReviewAfterSale(req.user.role)) return res.status(403).json({ error: '没有售后审核权限' });
  const b = req.body || {};
  const approve = b.approve === true || b.approve === 'true' || b.approve === 1 || b.approve === '1';
  const remark = String(b.remark || '').trim();
  const id = Number(req.params.id);

  const client = await pool.connect();
  let out = null;
  let customerId = null;
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT * FROM after_sales WHERE id = $1 FOR UPDATE', [id]);
    if (!cur.rows.length) throw Object.assign(new Error('售后单不存在'), { status: 404 });
    const row = cur.rows[0];
    customerId = row.customer_id;
    if (row.status !== '待审核') {
      throw Object.assign(new Error(`该售后单已${row.status}，不能再审核`), { status: 400 });
    }

    if (!approve) {
      const up = await client.query(
        `UPDATE after_sales SET status = '已驳回', review_by = $1, review_note = $2
          WHERE id = $3 RETURNING *`,
        [req.user.id, remark, id]
      );
      out = { ...up.rows[0], handled: '已驳回' };
      await client.query('COMMIT');
    } else {
      const mode = pick(b.mode, DEMANDS, pick(row.demand, DEMANDS, '补发'));
      const items = await client.query(
        'SELECT product_id, product_name, qty FROM after_sale_items WHERE after_sale_id = $1 ORDER BY id',
        [id]
      );

      let amount = num(row.amount);
      let payment = null;

      if (mode === '补发') {
        const rows = items.rows.filter(x => x.product_id && Number(x.qty) > 0);
        if (!rows.length) throw Object.assign(new Error('售后明细为空，无法补发出库'), { status: 400 });
        for (const it of rows) {
          // 补发是出库：delta 为负，note 记售后单号
          await stock.move(client, {
            productId: it.product_id,
            delta: -Math.abs(Number(it.qty) || 0),
            type: '售后补发',
            refType: 'after_sale',
            refId: id,
            note: `${row.as_no} ${it.product_name || ''} 售后补发`.trim(),
            operatorId: req.user.id,
          });
          // 原订单明细备注上留下补发痕迹
          if (row.order_id) {
            await client.query(
              `UPDATE order_items
                  SET remark = LEFT(COALESCE(NULLIF(remark,'') || '；', '') || $1, 200)
                WHERE order_id = $2 AND product_id = $3`,
              [`售后补发 ${row.as_no}`, row.order_id, it.product_id]
            );
          }
        }
      } else {
        // 扣款：冲减欠款（payments.amount 正数 = 欠款减少），并通知客户
        if (b.amount !== undefined && b.amount !== null) amount = num(b.amount);
        if (amount <= 0) throw Object.assign(new Error('扣款金额必须大于 0'), { status: 400 });
        const p = await client.query(
          `INSERT INTO payments (customer_id, order_id, amount, method, pay_date)
           VALUES ($1,$2,$3,'售后扣款',CURRENT_DATE)
           RETURNING id, customer_id, amount, method, pay_date`,
          [row.customer_id, row.order_id || null, amount]
        );
        payment = p.rows[0];
      }

      const note = [remark, `${mode}审核通过`].filter(Boolean).join('；');
      const up = await client.query(
        `UPDATE after_sales SET status = '已通过', review_by = $1, review_note = $2, amount = $3
          WHERE id = $4 RETURNING *`,
        [req.user.id, note, amount, id]
      );
      out = { ...up.rows[0], handled: mode, payment };
      await client.query('COMMIT');
    }
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  // 审核结果通知客户（事务外，失败不影响业务）
  const statusText = out.status;
  await notifyCustomer(customerId, {
    title: `售后审核结果：${out.as_no}`,
    content: `您的售后单 ${out.as_no} 已${statusText}${out.review_note ? '（' + out.review_note + '）' : ''}`,
    kind: 'aftersale',
    refType: 'after_sale',
    refId: out.id,
  });

  res.json(out);
}));

// 完结：补发完成后由内勤/仓库标记（仅「已通过」可完结）
router.post('/:id/complete', wrap(async (req, res) => {
  if (!R.canReviewAfterSale(req.user.role)) return res.status(403).json({ error: '没有售后处理权限' });
  const r = await query(
    `UPDATE after_sales SET status = '已完成'
      WHERE id = $1 AND status = '已通过'
      RETURNING id, as_no, status`,
    [req.params.id]
  );
  if (!r.rows.length) {
    const cur = await query('SELECT status FROM after_sales WHERE id = $1', [req.params.id]);
    if (!cur.rows.length) return res.status(404).json({ error: '售后单不存在' });
    return res.status(400).json({ error: `当前状态「${cur.rows[0].status}」不能完结，需先审核通过` });
  }
  res.json(r.rows[0]);
}));

module.exports = router;
