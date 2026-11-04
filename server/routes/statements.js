// 对账单：列表 / 生成（幂等重算）/ 详情 / 确认 / 导出 CSV
// 口径见 api-v2.md §6：期初 + 本期订货 - 本期回款 - 本期返利抵扣 = 期末
// 计算逻辑全部复用 lib/statement.js，本文件只做参数校验、查询与导出。
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const stmt = require('../lib/statement');
const R = require('../lib/roles');

const pad2 = n => String(n).padStart(2, '0');
// 当前月：YYYY-MM
const periodOf = d => {
  const x = d ? new Date(d) : new Date();
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}`;
};
// 期间只接受 YYYY-MM（对账单是月粒度）
const isPeriod = p => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(p || ''));
// CSV 单元格转义
const csvCell = v => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
// 分页参数
function paging(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 20));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
// 列表/导出共用的筛选条件：期间留空＝全部期间（按期间倒序）
function filters(req) {
  const period = isPeriod(req.query.period) ? req.query.period : '';
  const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
  const status = req.query.status || '';
  const q = req.query.q || '';
  const where = `WHERE ($1 = '' OR s.period = $1)
       AND ($2::int IS NULL OR s.customer_id = $2::int)
       AND ($3 = '' OR s.status = $3)
       AND ($4 = '' OR c.name ILIKE '%'||$4||'%' OR c.contact ILIKE '%'||$4||'%')`;
  return { period, customerId, status, q, where, params: [period, customerId, status, q] };
}

// 列表：期间缺省本月，返回客户名 + 金额四要素 + 状态 + 生成时间
router.get('/', wrap(async (req, res) => {
  const f = filters(req);
  const { page, pageSize, offset } = paging(req);
  const cnt = await query(
    `SELECT COUNT(*)::int AS n FROM statements s JOIN customers c ON c.id = s.customer_id ${f.where}`,
    f.params
  );
  const rows = await query(
    `SELECT s.id, s.customer_id, c.name AS customer_name, s.period,
            s.begin_amount, s.order_amount, s.payment_amount, s.rebate_amount, s.end_amount,
            s.status, s.generated_at, s.confirmed_at
     FROM statements s JOIN customers c ON c.id = s.customer_id
     ${f.where}
     ORDER BY s.period DESC, c.name
     LIMIT ${pageSize} OFFSET ${offset}`,
    f.params
  );
  res.json({ items: rows.rows, total: cnt.rows[0].n, page, pageSize });
}));

// 生成 / 重算（幂等）：指定客户 → 单客户；all=true → 全部（可用 customer_ids 限制范围）
router.post('/generate', wrap(async (req, res) => {
  if (!R.canFinance(req.user.role) && !R.isOffice(req.user.role)) {
    return res.status(403).json({ error: '只有财务/内勤/管理岗可以生成对账单' });
  }
  const body = req.body || {};
  // 传了非法期间就直接报错，避免「静默变成当月对账单」这种坑
  if (body.period !== undefined && body.period !== null && body.period !== '' && !isPeriod(body.period)) {
    return res.status(400).json({ error: '期间格式应为 YYYY-MM，例如 2026-09' });
  }
  const period = isPeriod(body.period) ? body.period : periodOf();
  const all = body.all === true || body.all === 'true' || body.all === 1 || body.all === '1';

  let targets = [];
  if (all) {
    const r = await query(`SELECT id FROM customers WHERE status <> '暂停' ORDER BY id`);
    targets = r.rows.map(x => x.id);
    const limit = Array.isArray(body.customer_ids) ? body.customer_ids.map(Number).filter(Boolean) : [];
    if (limit.length) {
      const set = new Set(limit);
      targets = targets.filter(id => set.has(id));
    }
  } else {
    const cid = Number(body.customer_id);
    if (!cid) return res.status(400).json({ error: '请指定客户，或传 all:true 生成全部客户' });
    const c = await query('SELECT id FROM customers WHERE id = $1', [cid]);
    if (!c.rows.length) return res.status(404).json({ error: '客户不存在' });
    targets = [cid];
  }
  if (!targets.length) return res.status(400).json({ error: '没有可生成对账单的客户' });

  // 逐客户独立事务：单个客户失败不影响其它客户
  const results = [];
  let count = 0;
  for (const cid of targets) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const one = await stmt.generate(client, { customerId: cid, period });
      await client.query('COMMIT');
      count++;
      results.push({ customer_id: cid, id: one.id, end_amount: one.end_amount });
    } catch (e) {
      await client.query('ROLLBACK');
      results.push({ customer_id: cid, error: e.message });
    } finally {
      client.release();
    }
  }
  res.json({ period, count, total: targets.length, results });
}));

// 导出 CSV（带 BOM，Excel 直接可读）：客户、期间、期初、订货、回款、返利、期末
// 必须定义在 /:id 之前，否则会被当成 id 参数
router.get('/export', wrap(async (req, res) => {
  const f = filters(req);
  const rows = await query(
    `SELECT s.period, c.name AS customer_name,
            s.begin_amount, s.order_amount, s.payment_amount, s.rebate_amount, s.end_amount
     FROM statements s JOIN customers c ON c.id = s.customer_id
     ${f.where}
     ORDER BY c.name, s.period`,
    f.params
  );
  const head = ['客户', '期间', '期初', '订货', '回款', '返利', '期末'];
  const lines = [head.join(',')];
  for (const r of rows.rows) {
    lines.push([
      csvCell(r.customer_name), csvCell(r.period),
      Number(r.begin_amount).toFixed(2), Number(r.order_amount).toFixed(2),
      Number(r.payment_amount).toFixed(2), Number(r.rebate_amount).toFixed(2),
      Number(r.end_amount).toFixed(2),
    ].join(','));
  }
  const csv = '\uFEFF' + lines.join('\r\n');
  res.type('text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="statements-${f.period}.csv"`);
  res.send(csv);
}));

// 详情：金额四要素 + 明细（order/payment/rebate）+ 客户信息
router.get('/:id', wrap(async (req, res) => {
  const d = await stmt.detail(req.params.id);
  if (!d) return res.status(404).json({ error: '对账单不存在' });
  const c = await query(
    `SELECT id, name, contact, phone, address, level, settle_mode
     FROM customers WHERE id = $1`,
    [d.customer_id]
  );
  res.json({ ...d, customer: c.rows[0] || null });
}));

// 确认对账：仅财务/老板/内勤
router.post('/:id/confirm', wrap(async (req, res) => {
  const role = req.user.role;
  if (!R.canFinance(role) && !R.isOffice(role)) {
    return res.status(403).json({ error: '只有财务/老板/内勤可以确认对账单' });
  }
  const r = await query(
    `UPDATE statements
        SET status = '已确认', confirmed_at = COALESCE(confirmed_at, now())
      WHERE id = $1
      RETURNING id, customer_id, period, status, confirmed_at`,
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '对账单不存在' });
  res.json(r.rows[0]);
}));

module.exports = router;
