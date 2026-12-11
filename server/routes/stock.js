// 库存模块：每日早间从 ERP 导入，白天下单自动扣减，晚间导出回传 ERP
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const stockLib = require('../lib/stock');
const R = require('../lib/roles');

const num = n => {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
};
const canAdjust = role => R.canShip(role) || R.isFinance(role) || R.canFinance(role);

// 列表（含产品信息 + 可售数量 = 库存 − 安全库存）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const r = await query(
    `SELECT s.id, s.product_id, s.quantity, s.initial_qty, s.safety_stock,
            (s.quantity - s.safety_stock) AS available, s.updated_at,
            p.sku, p.name, p.category, p.spec
     FROM stock s JOIN products p ON p.id = s.product_id
     WHERE ($1 = '' OR p.name ILIKE '%'||$1||'%' OR p.sku ILIKE '%'||$1||'%')
     ORDER BY p.sku`,
    [q]
  );
  res.json(r.rows);
}));

// 手动调整库存 / 安全库存
router.put('/:id', wrap(async (req, res) => {
  const { quantity, safety_stock } = req.body || {};
  const r = await query(
    `UPDATE stock SET quantity=$1, safety_stock=$2, updated_at=now() WHERE id=$3 RETURNING *`,
    [Number(quantity) || 0, Number(safety_stock) || 0, req.params.id]
  );
  res.json(r.rows[0]);
}));

// ---------------- 以下为 PC 后台补充：流水 / 预警 / 手工调整 / 期初导入 ----------------

// 库存流水：?product_id=&q=&type=&from=&to=&limit=（默认最近 200 条）
router.get('/moves', wrap(async (req, res) => {
  const pid = req.query.product_id ? Number(req.query.product_id) : null;
  const q = req.query.q || '';
  const type = req.query.type || '';
  const from = req.query.from || '';
  const to = req.query.to || '';
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
  const r = await query(
    `SELECT m.id, m.product_id, m.type, m.qty, m.before_qty, m.after_qty,
            m.ref_type, m.ref_id, m.note, m.created_at,
            p.sku, p.name AS product_name, p.spec, u.name AS operator_name
     FROM stock_moves m
     LEFT JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.operator_id
     WHERE ($1::int IS NULL OR m.product_id = $1::int)
       AND ($2 = '' OR m.note ILIKE '%'||$2||'%' OR p.name ILIKE '%'||$2||'%' OR p.sku ILIKE '%'||$2||'%')
       AND ($3 = '' OR m.type = $3)
       AND ($4 = '' OR m.created_at >= NULLIF($4,'')::date)
       AND ($5 = '' OR m.created_at < (NULLIF($5,'')::date + INTERVAL '1 day'))
     ORDER BY m.id DESC
     LIMIT ${limit}`,
    [pid, q, type, from, to]
  );
  res.json(r.rows);
}));

// 库存预警：已建库存档的商品，缺货（≤0）或低于安全库存；或低于产品预警线 stock_alert（>0 时生效）。
// 注意：完全没有库存记录的产品不参与预警（那是「未建档」而非缺货），否则会把几百个空档案全报出来。
router.get('/alerts', wrap(async (req, res) => {
  const r = await query(
    `SELECT p.id, p.sku, p.name, p.unit, p.category, p.cat_code, p.spec, p.stock_alert,
            COALESCE(s.quantity,0) AS quantity, COALESCE(s.safety_stock,0) AS safety_stock,
            COALESCE(s.quantity,0) - COALESCE(s.safety_stock,0) AS available,
            CASE WHEN s.product_id IS NOT NULL AND COALESCE(s.quantity,0) <= 0 THEN '缺货'
                 WHEN COALESCE(p.stock_alert,0) > 0 AND COALESCE(s.quantity,0) <= p.stock_alert THEN '低于预警线'
                 ELSE '低于安全库存' END AS alert_reason
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE COALESCE(p.status,'在售') = '在售'
       AND ((s.product_id IS NOT NULL AND COALESCE(s.quantity,0) <= 0)
            OR (s.product_id IS NOT NULL AND COALESCE(s.safety_stock,0) > 0 AND COALESCE(s.quantity,0) <= s.safety_stock)
            OR (COALESCE(p.stock_alert,0) > 0 AND COALESCE(s.quantity,0) <= p.stock_alert))
     ORDER BY available ASC, p.sku`
  );
  res.json(r.rows);
}));

// 手工调整库存（入库/盘盈为正，出库/盘亏为负），走 stock.move 记流水
router.post('/adjust', wrap(async (req, res) => {
  if (!canAdjust(req.user.role)) return res.status(403).json({ error: '没有库存调整权限' });
  const b = req.body || {};
  const productId = Number(b.product_id);
  const delta = num(b.delta);
  if (!productId) return res.status(400).json({ error: '请选择产品' });
  if (!delta) return res.status(400).json({ error: '调整数量不能为 0' });
  const p = await query('SELECT id, sku, name FROM products WHERE id = $1', [productId]);
  if (!p.rows.length) return res.status(404).json({ error: '产品不存在' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await stockLib.move(client, {
      productId,
      delta,
      type: '手工调整',
      refType: 'manual',
      refId: null,
      note: String(b.note || '').trim() || '后台手工调整',
      operatorId: req.user.id,
    });
    await client.query('COMMIT');
    res.json({ product_id: productId, sku: p.rows[0].sku, name: p.rows[0].name, delta, ...out });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// 期初导入：批量设置 initial_qty 与 quantity，并逐条写 type='期初导入' 流水
router.post('/initial', wrap(async (req, res) => {
  if (!(R.canFinance(req.user.role) || R.isOffice(req.user.role))) {
    return res.status(403).json({ error: '只有财务/内勤/管理岗可以导入期初库存' });
  }
  const items = Array.isArray((req.body || {}).items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ error: '请提供期初库存明细 items' });

  const client = await pool.connect();
  const results = [];
  try {
    await client.query('BEGIN');
    for (const it of items) {
      const productId = Number(it.product_id);
      const qty = num(it.quantity);
      const safety = num(it.safety_stock);
      if (!productId) throw Object.assign(new Error('明细中缺少 product_id'), { status: 400 });
      const p = await client.query('SELECT id, sku FROM products WHERE id = $1', [productId]);
      if (!p.rows.length) throw Object.assign(new Error(`产品 ${productId} 不存在`), { status: 400 });

      const cur = await client.query('SELECT quantity FROM stock WHERE product_id = $1 FOR UPDATE', [productId]);
      const before = cur.rows.length ? num(cur.rows[0].quantity) : 0;
      if (cur.rows.length) {
        await client.query(
          `UPDATE stock SET initial_qty = $1, quantity = $1, safety_stock = $2, updated_at = now()
            WHERE product_id = $3`,
          [qty, safety, productId]
        );
      } else {
        await client.query(
          `INSERT INTO stock (product_id, quantity, initial_qty, safety_stock) VALUES ($1,$2,$2,$3)`,
          [productId, qty, safety]
        );
      }
      await client.query(
        `INSERT INTO stock_moves (product_id, type, qty, before_qty, after_qty, ref_type, ref_id, note, operator_id)
         VALUES ($1,'期初导入',$2,$3,$4,'initial',NULL,$5,$6)`,
        [productId, qty - before, before, qty, '期初库存导入', req.user.id]
      );
      results.push({ product_id: productId, sku: p.rows[0].sku, before, after: qty, safety_stock: safety });
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json({ count: results.length, items: results });
}));

// ---------------- 回滚回补：导入批次回滚后需人工确认 ----------------
// GET /stock/rollback-pending：待确认列表（含商品名）
router.get('/rollback-pending', wrap(async (req, res) => {
  const r = await query(
    `SELECT p.id, p.batch_id, p.order_no, p.product_id, p.qty, p.status, p.created_at,
            pr.name AS product_name, pr.sku
     FROM stock_rollback_pending p JOIN products pr ON pr.id = p.product_id
     WHERE p.status = 'pending' ORDER BY p.created_at DESC`
  );
  res.json(r.rows);
}));

// POST /stock/rollback-pending/:id/decide  { approve: true|false, note }
// 只有内勤、老板、管理层能确认；确认后按流水入账（type=回滚回补）
router.post('/rollback-pending/:id/decide', wrap(async (req, res) => {
  const role = req.user && req.user.role;
  if (!(R.isOffice(role) || R.isBoss(role) || R.isManager(role))) {
    return res.status(403).json({ error: '只有内勤或管理层可以确认回补' });
  }
  const approve = !!(req.body && req.body.approve);
  const note = (req.body && req.body.note) || '';
  const id = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = (await client.query(
      'SELECT * FROM stock_rollback_pending WHERE id=$1 FOR UPDATE', [id]
    )).rows[0];
    if (!row) { await client.query('ROLLBACK'); return res.status(404).json({ error: '记录不存在' }); }
    if (row.status !== 'pending') { await client.query('ROLLBACK'); return res.status(400).json({ error: '该记录已处理' }); }
    if (approve) {
      await stockLib.move(client, {
        productId: row.product_id, delta: Number(row.qty), type: '回滚回补',
        refType: 'rollback', refId: row.id,
        note: '导入批次 ' + (row.batch_id || '') + ' 回滚回补，经 ' + (req.user.username || '') + ' 确认' + (note ? '：' + note : ''),
        operatorId: req.user.id,
      });
    }
    await client.query(
      `UPDATE stock_rollback_pending SET status=$2, decided_by=$3, decided_at=now(), note=coalesce(nullif($4,''),note) WHERE id=$1`,
      [id, approve ? 'confirmed' : 'rejected', req.user.id, note]
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json({ ok: true, approved: approve });
}));

module.exports = router;

