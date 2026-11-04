// 返利：政策 CRUD / 台账查询 / 期间计算 / 兑现（抵货款、抵货）/ 旧表兼容
// 计算与兑现的业务逻辑在 lib/rebate.js，本文件负责参数校验、权限与查询
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const rebate = require('../lib/rebate');
const R = require('../lib/roles');

const isFinanceOrOffice = role => R.canFinance(role) || R.isOffice(role);
const CYCLES = ['季度', '年度', '时段'];
const BASES = ['qty', 'amount'];
const REWARDS = ['抵货款', '返货', '返现金'];
const pick = (v, list, def) => (list.includes(v) ? v : def);

// 政策入参归一化（字段以 migrate_v2_arch.sql 为准，没有 rule_json/note）
function normalizePolicy(body, base = {}) {
  const b = body || {};
  const tiers = b.tiers !== undefined ? rebate.parseTiers(b.tiers) : rebate.parseTiers(base.tiers);
  return {
    name: String(b.name !== undefined ? b.name : (base.name || '')).trim(),
    cycle: pick(b.cycle, CYCLES, base.cycle || '季度'),
    period: String(b.period !== undefined ? b.period : (base.period || '')).trim(),
    basis: pick(b.basis, BASES, base.basis || 'qty'),
    rebate_group: String(b.rebate_group !== undefined ? b.rebate_group : (base.rebate_group || '')).trim(),
    tiers: JSON.stringify(tiers),
    reward_type: pick(b.reward_type, REWARDS, base.reward_type || '抵货款'),
    status: pick(b.status, ['启用', '停用'], base.status || '启用'),
  };
}

// ---------------- 政策 ----------------
router.get('/policies', wrap(async (req, res) => {
  const status = req.query.status || '';
  const q = req.query.q || '';
  const r = await query(
    `SELECT * FROM rebate_policies
     WHERE ($1 = '' OR status = $1)
       AND ($2 = '' OR name ILIKE '%'||$2||'%' OR rebate_group ILIKE '%'||$2||'%')
     ORDER BY id DESC`,
    [status, q]
  );
  res.json(r.rows);
}));

router.post('/policies', wrap(async (req, res) => {
  if (!isFinanceOrOffice(req.user.role)) return res.status(403).json({ error: '只有财务/内勤/管理岗可以维护返利政策' });
  const p = normalizePolicy(req.body);
  if (!p.name) return res.status(400).json({ error: '请填写政策名称' });
  if (p.period && !rebate.periodRange(p.period)) {
    return res.status(400).json({ error: '政策区间格式应为 2026Q4 / 2026 / 2026-11' });
  }
  const r = await query(
    `INSERT INTO rebate_policies (name, cycle, period, basis, rebate_group, tiers, reward_type, status)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8) RETURNING *`,
    [p.name, p.cycle, p.period, p.basis, p.rebate_group, p.tiers, p.reward_type, p.status]
  );
  res.json(r.rows[0]);
}));

router.put('/policies/:id', wrap(async (req, res) => {
  if (!isFinanceOrOffice(req.user.role)) return res.status(403).json({ error: '只有财务/内勤/管理岗可以维护返利政策' });
  const cur = await query('SELECT * FROM rebate_policies WHERE id = $1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '返利政策不存在' });
  const p = normalizePolicy(req.body, cur.rows[0]);
  if (!p.name) return res.status(400).json({ error: '请填写政策名称' });
  if (p.period && !rebate.periodRange(p.period)) {
    return res.status(400).json({ error: '政策区间格式应为 2026Q4 / 2026 / 2026-11' });
  }
  const r = await query(
    `UPDATE rebate_policies
        SET name=$1, cycle=$2, period=$3, basis=$4, rebate_group=$5, tiers=$6::jsonb,
            reward_type=$7, status=$8
      WHERE id=$9 RETURNING *`,
    [p.name, p.cycle, p.period, p.basis, p.rebate_group, p.tiers, p.reward_type, p.status, req.params.id]
  );
  res.json(r.rows[0]);
}));

router.delete('/policies/:id', wrap(async (req, res) => {
  if (!isFinanceOrOffice(req.user.role)) return res.status(403).json({ error: '只有财务/内勤/管理岗可以维护返利政策' });
  // 已有台账的政策不物理删除，避免历史返利失去政策名（改为停用）
  const used = await query('SELECT COUNT(*)::int AS n FROM rebate_ledger WHERE policy_id = $1', [req.params.id]);
  if (used.rows[0].n > 0) {
    return res.status(400).json({ error: '该政策已产生返利台账，不能删除，请改为「停用」' });
  }
  const r = await query('DELETE FROM rebate_policies WHERE id = $1 RETURNING id', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: '返利政策不存在' });
  res.json({ ok: true, id: r.rows[0].id });
}));

// ---------------- 台账 ----------------
router.get('/ledger', wrap(async (req, res) => {
  const cid = req.query.customer_id ? Number(req.query.customer_id) : null;
  const period = req.query.period || '';
  const status = req.query.status || '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(500, Math.max(1, Number(req.query.pageSize) || 50));
  const params = [cid, period, status];
  const where = `WHERE ($1::int IS NULL OR l.customer_id = $1::int)
       AND ($2 = '' OR l.period = $2)
       AND ($3 = '' OR l.status = $3)`;
  const cnt = await query(`SELECT COUNT(*)::int AS n FROM rebate_ledger l ${where}`, params);
  const rows = await query(
    `SELECT l.*, c.name AS customer_name, p.name AS policy_name, p.reward_type
     FROM rebate_ledger l
     LEFT JOIN customers c ON c.id = l.customer_id
     LEFT JOIN rebate_policies p ON p.id = l.policy_id
     ${where}
     ORDER BY l.period DESC, l.id DESC
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  res.json({ items: rows.rows, total: cnt.rows[0].n, page, pageSize });
}));

// 汇总：累计 / 已兑现（含已抵扣）/ 待兑现
router.get('/summary', wrap(async (req, res) => {
  const cid = req.query.customer_id ? Number(req.query.customer_id) : null;
  const r = await query(
    `SELECT COALESCE(SUM(rebate_amount),0) AS total,
            COALESCE(SUM(CASE WHEN status IN ('已兑现','已抵扣') THEN rebate_amount ELSE 0 END),0) AS settled,
            COALESCE(SUM(CASE WHEN status = '待兑现' THEN rebate_amount ELSE 0 END),0) AS pending,
            COUNT(*)::int AS count
     FROM rebate_ledger WHERE ($1::int IS NULL OR customer_id = $1::int)`,
    [cid]
  );
  const out = { customer_id: cid, ...r.rows[0] };
  // 不指定客户时附上按客户的明细，方便后台一眼看到谁还有返利没兑
  if (!cid) {
    const rows = await query(
      `SELECT l.customer_id, c.name AS customer_name,
              COALESCE(SUM(l.rebate_amount),0) AS total,
              COALESCE(SUM(CASE WHEN l.status IN ('已兑现','已抵扣') THEN l.rebate_amount ELSE 0 END),0) AS settled,
              COALESCE(SUM(CASE WHEN l.status = '待兑现' THEN l.rebate_amount ELSE 0 END),0) AS pending
       FROM rebate_ledger l LEFT JOIN customers c ON c.id = l.customer_id
       GROUP BY l.customer_id, c.name ORDER BY pending DESC, total DESC`
    );
    out.customers = rows.rows;
  }
  res.json(out);
}));

// ---------------- 计算 ----------------
router.post('/calc', wrap(async (req, res) => {
  if (!isFinanceOrOffice(req.user.role)) return res.status(403).json({ error: '只有财务/内勤/管理岗可以计算返利' });
  const body = req.body || {};
  const period = body.period || rebate.periodOf();
  if (!rebate.periodRange(period)) {
    return res.status(400).json({ error: '返利期间格式应为 YYYY-MM / YYYYQn / YYYY' });
  }
  const cid = body.customer_id ? Number(body.customer_id) : null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await rebate.calc(client, { period, customerId: cid });
    await client.query('COMMIT');
    res.json(out);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// ---------------- 兑现 ----------------
// 主路径：POST /api/rebates/settle/:id（契约里也有 POST /api/rebates/:id/settle，两个都挂）
async function settleHandler(req, res) {
  if (!isFinanceOrOffice(req.user.role)) return res.status(403).json({ error: '只有财务/内勤/管理岗可以兑现返利' });
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: '返利台账 ID 不正确' });
  const body = req.body || {};
  const mode = body.mode === '抵货' ? '抵货' : (body.mode === '抵货款' ? '抵货款' : null);
  if (!mode) return res.status(400).json({ error: '请选择兑现方式：抵货款 / 抵货' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await rebate.settle(client, {
      id,
      mode,
      remark: String(body.remark || '').trim(),
      operatorId: req.user.id,
    });
    await client.query('COMMIT');
    res.json(out);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
router.post('/settle/:id', wrap(settleHandler));
router.post('/:id/settle', wrap(settleHandler));

// ---------------- 旧表兼容（PC 返利页过渡期仍看旧 rebates 表） ----------------
router.get('/legacy', wrap(async (req, res) => {
  const cid = req.query.customer_id ? Number(req.query.customer_id) : null;
  const quarter = req.query.quarter || '';
  const r = await query(
    `SELECT r.*, c.name AS customer_name
     FROM rebates r JOIN customers c ON c.id = r.customer_id
     WHERE ($1::int IS NULL OR r.customer_id = $1::int)
       AND ($2 = '' OR r.quarter = $2)
     ORDER BY r.id DESC`,
    [cid, quarter]
  );
  res.json(r.rows);
}));

module.exports = router;
