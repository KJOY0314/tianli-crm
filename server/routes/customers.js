// 客户档案
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const bcrypt = require('bcryptjs');
const credit = require('../lib/credit');
const roles = require('../lib/roles');
const { writeAudit } = require('../lib/audit');
const { ensureCustomerOrg, bindCustomer } = require('../lib/orgSync');

// ---------- 权限 ----------
// 客户增减管理权限：仅内勤（及老板）可新增/编辑/删除客户、开通账号
const canManage = u => u && (u.role === '内勤' || u.role === '老板');
function requireManage(req, res, next) {
  if (!canManage(req.user)) return res.status(403).json({ error: '仅内勤有权限增删客户档案' });
  next();
}

// 授信/额度：财务（老板/管理层/财务）或 内勤/老板
const canCredit = u => !!u && (roles.canFinance(u.role) || roles.isOffice(u.role) || roles.isBoss(u.role));
function requireCredit(req, res, next) {
  if (!canCredit(req.user)) return res.status(403).json({ error: '仅财务/内勤/老板有权限维护授信' });
  next();
}

// ---------- 字段取值助手（统一在这里做类型收敛，避免 SQL 拼接注入） ----------
const LEVELS = ['A', 'B', 'C', '未分级'];
const SETTLE_MODES = ['现款', '赊销'];

// 布尔：兼容 true/false、1/0、'1'/'0'、'true'/'false'；无法识别返回 null（由调用方决定是否报错）
function pickBool(v) {
  if (v === undefined || v === null || v === '') return null;
  if (v === true || v === 1 || v === '1' || v === 'true') return true;
  if (v === false || v === 0 || v === '0' || v === 'false') return false;
  return null;
}
// 数字：空 → null；非法 → NaN
function pickNum(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}
const isBlank = v => v === undefined || v === null || v === '';
const fmtMoney = n => (Number(n) || 0).toFixed(2);

// 列表（支持搜索 + 等级/结算方式/锁单筛选；员工不分职级，全部可看）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const level = req.query.level || '';
  const settleMode = req.query.settle_mode || '';
  // order_locked=1/0（兼容 true/false）；不传则不过滤
  const lockRaw = req.query.order_locked;
  const orderLocked =
    lockRaw === '1' || lockRaw === 'true' ? true
      : lockRaw === '0' || lockRaw === 'false' ? false
        : null;
  const includeArchived = req.query.include_archived === '1';
  const r = await query(
    `WITH oa AS (
       SELECT o.customer_id,
              COUNT(*)::int AS order_count,
              COALESCE(SUM(o.total_amount),0)::numeric(14,2) AS order_amount,
              to_char(MAX(o.created_at)::date,'YYYY-MM-DD') AS last_order_date
       FROM orders o WHERE o.status NOT IN ('已取消','已拒绝')
       GROUP BY o.customer_id
     ), lu AS (
       SELECT DISTINCT ON (cc.customer_id) cc.customer_id, u2.username, u2.name
       FROM customer_companies cc JOIN users u2 ON u2.id = cc.user_id
       ORDER BY cc.customer_id, u2.id
     )
     SELECT c.id, c.name, c.code, c.ctype, c.tag, c.address, c.contact, c.phone, c.status,
            c.brand_scale, c.accumulated, c.receivable,
            c.level, c.settle_mode, c.credit_limit, c.credit_days, c.credit_used,
            c.order_locked, c.rebate_group,
            (COALESCE(c.credit_limit,0) - COALESCE(c.credit_used,0)) AS credit_available,
            u.name AS salesperson_name, lu.username AS login_username, lu.name AS account_name,
            COALESCE(oa.order_count,0) AS order_count,
            COALESCE(oa.order_amount,0)::numeric(14,2) AS order_amount,
            oa.last_order_date,
            CASE WHEN COALESCE(oa.order_count,0) = 0 THEN '未分级'
                 WHEN COALESCE(oa.order_amount,0) >= 50000 THEN 'A'
                 WHEN COALESCE(oa.order_amount,0) >= 10000 THEN 'B'
                 ELSE 'C' END AS suggested_level
     FROM customers c LEFT JOIN users u ON u.id = c.salesperson_id
     LEFT JOIN lu ON lu.customer_id = c.id
     LEFT JOIN oa ON oa.customer_id = c.id
     WHERE ($1 = '' OR c.name ILIKE '%'||$1||'%' OR c.contact ILIKE '%'||$1||'%' OR c.phone ILIKE '%'||$1||'%')
       AND ($2 = '' OR c.level = $2)
       AND ($3 = '' OR c.settle_mode = $3)
       AND ($4::boolean IS NULL OR c.order_locked = $4::boolean)
       AND ($5::boolean OR c.archived_at IS NULL)
     ORDER BY c.id`,
    [q, level, settleMode, orderLocked, includeArchived]
  );
  res.json(r.rows);
}));

// 下拉选项（订单页选客户用）。注意：必须放在 /:id 之前，否则会被当成 id
router.get('/options', wrap(async (req, res) => {
  const r = await query(
    `SELECT c.id, c.name, c.level, c.settle_mode, c.order_locked, u.name AS salesperson_name
     FROM customers c LEFT JOIN users u ON u.id = c.salesperson_id
     WHERE c.archived_at IS NULL
     ORDER BY c.id`
  );
  res.json(r.rows);
}));

// 详情（含资质附件、订单、回款、拜访；v2 追加授信、地址、锁价、专属价）
router.get('/:id', wrap(async (req, res) => {
  const c = await query(
    `SELECT c.*, u.name AS salesperson_name, lu.username AS login_username, lu.name AS account_name,
            oa.order_count, oa.order_amount, oa.last_order_date,
            CASE WHEN oa.order_count = 0 THEN '未分级'
                 WHEN oa.order_amount >= 50000 THEN 'A'
                 WHEN oa.order_amount >= 10000 THEN 'B'
                 ELSE 'C' END AS suggested_level
     FROM customers c LEFT JOIN users u ON u.id=c.salesperson_id
     LEFT JOIN LATERAL (
       SELECT u2.username, u2.name
       FROM customer_companies cc JOIN users u2 ON u2.id = cc.user_id
       WHERE cc.customer_id = c.id
       ORDER BY u2.id LIMIT 1
     ) lu ON true
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS order_count,
              COALESCE(SUM(o.total_amount),0)::numeric(14,2) AS order_amount,
              to_char(MAX(o.created_at)::date,'YYYY-MM-DD') AS last_order_date
       FROM orders o
       WHERE o.customer_id = c.id AND o.status NOT IN ('已取消','已拒绝')
     ) oa ON true
     WHERE c.id=$1`,
    [req.params.id]
  );
  if (c.rows.length === 0) return res.status(404).json({ error: '客户不存在' });
  const [files, orders, payments, visits, addresses, locks, prices, creditState] = await Promise.all([
    query('SELECT * FROM customer_files WHERE customer_id=$1 ORDER BY id', [req.params.id]),
    query(
      `SELECT o.id, o.order_no, o.status, to_char(o.created_at,'YYYY-MM-DD') AS order_date,
              COALESCE((SELECT SUM(oi.qty*oi.price) FROM order_items oi WHERE oi.order_id=o.id),0) AS total
       FROM orders o WHERE o.customer_id=$1 ORDER BY o.created_at DESC`,
      [req.params.id]
    ),
    query('SELECT * FROM payments WHERE customer_id=$1 ORDER BY pay_date DESC', [req.params.id]),
    query(
      `SELECT v.id, v.visit_date, v.content, v.status, u.name AS salesperson_name
       FROM visits v LEFT JOIN users u ON u.id=v.salesperson_id WHERE v.customer_id=$1 ORDER BY v.visit_date DESC`,
      [req.params.id]
    ),
    // 收货地址
    query(
      `SELECT id, customer_id, name, contact, phone, region, addr, is_default,
              to_char(created_at,'YYYY-MM-DD') AS created_date
       FROM customer_addresses WHERE customer_id=$1 ORDER BY is_default DESC, id`,
      [req.params.id]
    ).catch(() => ({ rows: [] })),   // 老库未迁移时不阻塞详情
    // 锁价：该客户的记录（scope='customer'）
    query(
      `SELECT l.*, p.name AS product_name, p.sku
       FROM price_locks l LEFT JOIN products p ON p.id = l.product_id
       WHERE l.customer_id = $1 ORDER BY l.id DESC`,
      [req.params.id]
    ).catch(() => ({ rows: [] })),
    // 客户专属价（联 products 带 sku/name/unit）
    query(
      `SELECT cp.id, cp.product_id, cp.price,
              to_char(cp.start_date,'YYYY-MM-DD') AS start_date,
              to_char(cp.end_date,'YYYY-MM-DD') AS end_date,
              cp.remark, cp.updated_at,
              p.sku, p.name, p.unit
       FROM customer_prices cp LEFT JOIN products p ON p.id = cp.product_id
       WHERE cp.customer_id = $1 ORDER BY p.sku`,
      [req.params.id]
    ).catch(() => ({ rows: [] })),
    // 授信状态（额度/已占用/剩余/锁单）
    credit.state(req.params.id).catch(() => null),
  ]);
  res.json({
    ...c.rows[0],
    files: files.rows,
    orders: orders.rows,
    payments: payments.rows,
    visits: visits.rows,
    credit: creditState,
    addresses: addresses.rows,
    locks: locks.rows,
    prices: prices.rows,
  });
}));

// 新增
router.post('/', requireManage, wrap(async (req, res) => {
  const b = req.body || {};
  const { name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale } = b;
  if (!name) return res.status(400).json({ error: '客户名称不能为空' });

  // 新字段：校验 + 默认值（level='C' / settle_mode='现款' / credit_limit=0 / credit_days=0 / rebate_group='' / order_locked=false）
  let level = '未分级';
  if (!isBlank(b.level)) {
    if (!LEVELS.includes(String(b.level))) return res.status(400).json({ error: '客户等级只能是 A/B/C/未分级' });
    level = String(b.level);
  }
  let settleMode = '现款';
  if (!isBlank(b.settle_mode)) {
    if (!SETTLE_MODES.includes(String(b.settle_mode))) return res.status(400).json({ error: '结算方式只能是 现款/赊销' });
    settleMode = String(b.settle_mode);
  }
  const creditLimit = isBlank(b.credit_limit) ? 0 : pickNum(b.credit_limit);
  if (Number.isNaN(creditLimit) || creditLimit < 0) return res.status(400).json({ error: '授信额度必须是不小于 0 的数字' });
  const creditDays = isBlank(b.credit_days) ? 0 : Math.trunc(Number(b.credit_days));
  if (!Number.isFinite(creditDays) || creditDays < 0) return res.status(400).json({ error: '账期必须是不小于 0 的整数（天）' });
  const rebateGroup = isBlank(b.rebate_group) ? '' : String(b.rebate_group);
  const lockPick = pickBool(b.order_locked);
  if (!isBlank(b.order_locked) && lockPick === null) return res.status(400).json({ error: 'order_locked 只能是 true/false' });
  const orderLocked = lockPick === true;

  const r = await query(
    `INSERT INTO customers
       (name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale,
        level, settle_mode, credit_limit, credit_days, rebate_group, order_locked)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [name, ctype || '经销商', tag || '流通', address || '', contact || '', phone || '',
      salesperson_id || null, status || '合作中', brand_scale || '',
      level, settleMode, creditLimit, creditDays, rebateGroup, orderLocked]
  );
  await ensureCustomerOrg(r.rows[0].id);
  res.json(r.rows[0]);
}));

// 更新（v2 改为部分更新：只更新请求里显式传入的字段，未传的保持原值，老前端只传老字段也不会清空其它列）
router.put('/:id', requireManage, wrap(async (req, res) => {
  const b = req.body || {};
  const cur = await query('SELECT * FROM customers WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '客户不存在' });

  // 字段 → 值 白名单：列名是常量，值一律走 $n 参数，杜绝 SQL 注入
  const sets = [];
  const params = [];
  const set = (col, val) => {
    params.push(val);
    sets.push(col + '=$' + params.length);
  };

  // 老字段（文本列 NOT NULL：显式传 null 视为未传，避免把档案清空）
  for (const f of ['name', 'ctype', 'tag', 'address', 'contact', 'phone', 'status', 'brand_scale', 'code']) {
    if (b[f] === undefined || b[f] === null) continue;
    const v = String(b[f]);
    if (f === 'name' && !v.trim()) return res.status(400).json({ error: '客户名称不能为空' });
    set(f, v);
  }
  // 业务员：允许 null / '' 清空
  if (b.salesperson_id !== undefined) {
    const v = pickNum(b.salesperson_id);
    if (Number.isNaN(v)) return res.status(400).json({ error: '业务员 ID 非法' });
    set('salesperson_id', v);
  }
  // 新字段
  if (!isBlank(b.level)) {
    if (!LEVELS.includes(String(b.level))) return res.status(400).json({ error: '客户等级只能是 A/B/C/未分级' });
    set('level', String(b.level));
  }
  if (!isBlank(b.settle_mode)) {
    if (!SETTLE_MODES.includes(String(b.settle_mode))) return res.status(400).json({ error: '结算方式只能是 现款/赊销' });
    set('settle_mode', String(b.settle_mode));
  }
  if (!isBlank(b.credit_limit)) {
    const v = pickNum(b.credit_limit);
    if (Number.isNaN(v) || v < 0) return res.status(400).json({ error: '授信额度必须是不小于 0 的数字' });
    set('credit_limit', v);
  }
  if (!isBlank(b.credit_days)) {
    const v = Math.trunc(Number(b.credit_days));
    if (!Number.isFinite(v) || v < 0) return res.status(400).json({ error: '账期必须是不小于 0 的整数（天）' });
    set('credit_days', v);
  }
  if (b.rebate_group !== undefined && b.rebate_group !== null) set('rebate_group', String(b.rebate_group));
  if (!isBlank(b.order_locked)) {
    const v = pickBool(b.order_locked);
    if (v === null) return res.status(400).json({ error: 'order_locked 只能是 true/false' });
    set('order_locked', v);
  }

  // 一个字段都没传：原样返回当前档案，不清空任何列
  if (!sets.length) return res.json(cur.rows[0]);

  params.push(req.params.id);
  const r = await query(
    `UPDATE customers SET ${sets.join(', ')} WHERE id=$${params.length} RETURNING *`,
    params
  );
  // 企业名变化时同步 orgs.name，成员页/邀请页显示同一名称
  if (b.name !== undefined && String(b.name).trim() !== cur.rows[0].name) {
    await ensureCustomerOrg(req.params.id);
    await query('UPDATE orgs SET name=$1 WHERE legacy_customer_id=$2', [String(b.name).trim(), req.params.id]);
  }
  res.json(r.rows[0]);
}));

// 授信 / 结算方式维护：改 customers + 写一条 credit_ledger（type='额度调整'，amount=0，note 记录前后值）
router.put('/:id/credit', requireCredit, wrap(async (req, res) => {
  const b = req.body || {};
  const cur = await query('SELECT * FROM customers WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '客户不存在' });
  const c = cur.rows[0];

  const limit = isBlank(b.credit_limit) ? (Number(c.credit_limit) || 0) : pickNum(b.credit_limit);
  if (Number.isNaN(limit) || limit < 0) return res.status(400).json({ error: '授信额度必须是不小于 0 的数字' });
  const days = isBlank(b.credit_days) ? (Number(c.credit_days) || 0) : Math.trunc(Number(b.credit_days));
  if (!Number.isFinite(days) || days < 0) return res.status(400).json({ error: '账期必须是不小于 0 的整数（天）' });
  const settle = isBlank(b.settle_mode) ? (c.settle_mode || '现款') : String(b.settle_mode);
  if (!SETTLE_MODES.includes(settle)) return res.status(400).json({ error: '结算方式只能是 现款/赊销' });

  let locked = !!c.order_locked;
  if (!isBlank(b.order_locked)) {
    const v = pickBool(b.order_locked);
    if (v === null) return res.status(400).json({ error: 'order_locked 只能是 true/false' });
    locked = v;
  }

  // 变更前后写进台账 note，便于财务追溯
  const changes = [];
  if (Number(c.credit_limit) !== limit) changes.push(`额度 ${fmtMoney(c.credit_limit)}→${fmtMoney(limit)} 元`);
  if (Number(c.credit_days) !== days) changes.push(`账期 ${Number(c.credit_days) || 0}→${days} 天`);
  if ((c.settle_mode || '') !== settle) changes.push(`结算方式 ${c.settle_mode || '现款'}→${settle}`);
  if (!!c.order_locked !== locked) changes.push(`锁单 ${c.order_locked ? '是' : '否'}→${locked ? '是' : '否'}`);
  const note = changes.length ? '授信调整：' + changes.join('；') : '授信调整（无变化）';

  // 改客户 + 写台账放同一事务
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE customers SET credit_limit=$1, credit_days=$2, settle_mode=$3, order_locked=$4 WHERE id=$5',
      [limit, days, settle, locked, req.params.id]
    );
    await client.query(
      `INSERT INTO credit_ledger (customer_id, type, amount, balance_after, note)
       VALUES ($1,'额度调整',0,$2,$3)`,
      [req.params.id, Number(c.credit_used) || 0, note]
    );
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw e;
  } finally {
    client.release();
  }

  const state = await credit.state(req.params.id);
  res.json({ ...state, note });
}));

// 锁单（暂停订货）：customers 没有原因字段，reason 仅回显不落库
router.post('/:id/lock', requireCredit, wrap(async (req, res) => {
  const reason = String((req.body && req.body.reason) || '手工锁单');
  const r = await query(
    'UPDATE customers SET order_locked=true WHERE id=$1 RETURNING id, order_locked',
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '客户不存在' });
  res.json({ ok: true, id: r.rows[0].id, order_locked: r.rows[0].order_locked, reason });
}));

// 解锁
router.post('/:id/unlock', requireCredit, wrap(async (req, res) => {
  const reason = String((req.body && req.body.reason) || '手工解锁');
  const r = await query(
    'UPDATE customers SET order_locked=false WHERE id=$1 RETURNING id, order_locked',
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '客户不存在' });
  res.json({ ok: true, id: r.rows[0].id, order_locked: r.rows[0].order_locked, reason });
}));

// 授信台账
router.get('/:id/credit-ledger', requireCredit, wrap(async (req, res) => {
  const c = await query('SELECT id FROM customers WHERE id=$1', [req.params.id]);
  if (!c.rows.length) return res.status(404).json({ error: '客户不存在' });
  res.json(await credit.ledger(req.params.id));
}));

// 按台账重算 credit_used（对账兜底）
router.post('/:id/credit-recalc', requireCredit, wrap(async (req, res) => {
  const c = await query('SELECT id FROM customers WHERE id=$1', [req.params.id]);
  if (!c.rows.length) return res.status(404).json({ error: '客户不存在' });
  res.json(await credit.recalc(req.params.id));
}));

// 删除（解除与登录账号的关联；若该账号已无其它公司则一并删除账号，避免孤儿账号）
router.delete('/:id', requireManage, wrap(async (req, res) => {
  const cc = await query('SELECT user_id FROM customer_companies WHERE customer_id=$1', [req.params.id]);
  const org = await query('SELECT id FROM orgs WHERE legacy_customer_id=$1', [req.params.id]);
  // 企业被删后 org 保留用于历史审计，但状态和成员都要停用；不能留下还能访问的成员关系
  await query("UPDATE orgs SET status='disabled' WHERE legacy_customer_id=$1", [req.params.id]);
  if (org.rows.length) {
    await query("UPDATE org_members SET status='disabled' WHERE org_id=$1", [org.rows[0].id]);
  }
  await query('DELETE FROM customers WHERE id=$1', [req.params.id]);
  for (const row of cc.rows) {
    const uid = row.user_id;
    const rest = await query('SELECT count(*)::int AS n FROM customer_companies WHERE user_id=$1', [uid]);
    if (rest.rows[0].n === 0) await query('DELETE FROM users WHERE id=$1', [uid]);
  }
  res.json({ ok: true });
}));

// 开通 / 重置客户登录账号（角色固定「客户」，自动关联本客户档案；老入口保留，多公司走 /api/accounts）
router.post('/:id/account', requireManage, wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: '请填写登录账号和密码' });
  if (String(password).length < 10) return res.status(400).json({ error: '密码至少 10 位' });
  const c = await query('SELECT * FROM customers WHERE id=$1', [req.params.id]);
  if (c.rows.length === 0) return res.status(404).json({ error: '客户不存在' });
  const cust = c.rows[0];
  const hash = bcrypt.hashSync(password, 10);
  const link = await query('SELECT user_id FROM customer_companies WHERE customer_id=$1', [cust.id]);
  if (link.rows.length) {
    // 已有账号：重置密码（账号名锁定，仅改密码；旧 token 全部失效）
    await query('UPDATE users SET password_hash=$1, name=$2, token_version=token_version+1 WHERE id=$3', [hash, cust.name, link.rows[0].user_id]);
    await bindCustomer(cust.id, link.rows[0].user_id, 'customer_owner');
    await writeAudit(req, { action: 'customer.account.reset', entity: 'user', entityId: link.rows[0].user_id, after: { customer_id: cust.id, username } });
    return res.json({ user_id: link.rows[0].user_id, username, created: false });
  }
  const dupe = await query('SELECT id FROM users WHERE username=$1', [username]);
  if (dupe.rows.length) return res.status(400).json({ error: '该登录账号已被占用，请换一个' });
  const r = await query(
    "INSERT INTO users (username, password_hash, name, role, data_scope) VALUES ($1,$2,$3,'客户','') RETURNING id",
    [username, hash, cust.name]
  );
  await bindCustomer(cust.id, r.rows[0].id, 'customer_owner');
  await writeAudit(req, { action: 'customer.account.create', entity: 'user', entityId: r.rows[0].id, after: { customer_id: cust.id, username } });
  res.json({ user_id: r.rows[0].id, username, created: true });
}));

module.exports = router;
