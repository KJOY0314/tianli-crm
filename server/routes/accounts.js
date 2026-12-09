// 客户账号管理：一个客户账号（登录账号，角色「客户」）可关联一家或多家公司（客商）
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const bcrypt = require('bcryptjs');
const { writeAudit } = require('../lib/audit');
const { bindCustomer, ensureCustomerOrg, addMember } = require('../lib/orgSync');

// 增删改权限：仅内勤（及老板）
const canManage = u => u && (u.role === '内勤' || u.role === '老板');
function requireManage(req, res, next) {
  if (!canManage(req.user)) return res.status(403).json({ error: '仅内勤有权限管理客户账号' });
  next();
}

// 可选角色（新建/编辑账号时的下拉数据）：与生产库角色对齐，v2 新增「仓库」
// ?detail=1 时返回与 /api/users/permissions 同结构的对象数组，默认返回角色名数组（可直接填进表单）
const ROLE_OPTIONS = ['老板', '管理层', '财务', '内勤', '业务员', '仓库', '客户'];
const ROLE_DETAIL = [
  { role: '老板', modules: '全部模块', scope: '全公司' },
  { role: '管理层', modules: '全部模块', scope: '全公司' },
  { role: '财务', modules: '全部模块', scope: '全公司' },
  { role: '内勤', modules: '全部模块', scope: '全公司' },
  { role: '业务员', modules: '全部模块', scope: '全公司' },
  { role: '仓库', modules: '库存 / 发货', scope: '全公司' },
  { role: '客户', modules: '仅下单 / 我的订单', scope: '仅自己' },
];

// 角色列表（供账号管理页新建账号时选择；固定数据，不查库）
router.get('/roles', wrap(async (req, res) => {
  const detail = req.query.detail === '1' || req.query.detail === 'true';
  res.json(detail ? ROLE_DETAIL : ROLE_OPTIONS);
}));

// 列表：所有客户账号 + 其关联公司
router.get('/', wrap(async (req, res) => {
  const r = await query(
    `SELECT u.id, u.username, u.name, to_char(u.created_at,'YYYY-MM-DD') AS created_date,
            u.must_change_password,
            COALESCE(json_agg(json_build_object('id', c.id, 'name', c.name, 'code', c.code, 'contact', c.contact, 'phone', c.phone)
                     ORDER BY c.id) FILTER (WHERE c.id IS NOT NULL), '[]') AS companies
     FROM users u
     LEFT JOIN customer_companies cc ON cc.user_id = u.id
     LEFT JOIN customers c ON c.id = cc.customer_id
     WHERE u.role = '客户'
     GROUP BY u.id
     ORDER BY u.username`,
  );
  res.json(r.rows);
}));

// 新建账号 + 关联公司
router.post('/', requireManage, wrap(async (req, res) => {
  const { name, username, password, company_ids } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: '请填写客户名字' });
  if (!username || !password) return res.status(400).json({ error: '请填写登录账号和密码' });
  if (String(password).length < 10) return res.status(400).json({ error: '密码至少 10 位' });
  const ids = [...new Set((Array.isArray(company_ids) ? company_ids : []).map(Number).filter(Boolean))];
  const dupe = await query('SELECT id FROM users WHERE username=$1', [username]);
  if (dupe.rows.length) return res.status(400).json({ error: '该登录账号已被占用，请换一个' });
  if (ids.length) {
    const exists = await query('SELECT id FROM customers WHERE id = ANY($1::int[])', [ids]);
    if (exists.rows.length !== ids.length) return res.status(400).json({ error: '所选公司中存在无效公司' });
  }
  const hash = bcrypt.hashSync(String(password), 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const q = (text, params) => client.query(text, params);
    const r = await q(
      "INSERT INTO users (username, password_hash, name, role, data_scope) VALUES ($1,$2,$3,'客户','') RETURNING id",
      [username, hash, name.trim()]
    );
    for (const cid of ids) {
      await bindCustomer(cid, r.rows[0].id, 'customer_owner', q);
    }
    await client.query('COMMIT');
    await writeAudit(req, {
      action: 'account.create',
      entity: 'user',
      entityId: r.rows[0].id,
      after: { id: r.rows[0].id, username, name: name.trim(), role: '客户', company_ids: ids },
    });
    res.json({ id: r.rows[0].id, username, name: name.trim(), created: true });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// 关联公司（给已有客户账号追加一家公司）
router.post('/link', requireManage, wrap(async (req, res) => {
  const b = req.body || {};
  const uid = Number(b.user_id);
  const cid = Number(b.customer_id);
  if (!uid || !cid) return res.status(400).json({ error: '请提供账号和客户 ID' });

  const u = await query("SELECT id, name FROM users WHERE id=$1 AND role='客户'", [uid]);
  if (!u.rows.length) return res.status(404).json({ error: '账号不存在' });
  const c = await query('SELECT id, name FROM customers WHERE id=$1', [cid]);
  if (!c.rows.length) return res.status(404).json({ error: '客户档案不存在，请先在客户档案中建档' });

  // P1：一家公司允许多个账号；同一账号重复关联直接返回 already
  const used = await query('SELECT user_id FROM customer_companies WHERE customer_id=$1 AND user_id=$2', [cid, uid]);
  if (used.rows.length) {
    await bindCustomer(cid, uid, 'customer_owner');
    return res.json({ ok: true, user_id: uid, customer_id: cid, already: true });
  }

  await bindCustomer(cid, uid, 'customer_owner');
  res.json({ ok: true, user_id: uid, customer_id: cid, already: false });
}));

// 解除关联（账号保留；body 或 query 传 user_id + customer_id）
router.delete('/link', requireManage, wrap(async (req, res) => {
  const src = { ...(req.query || {}), ...(req.body || {}) };
  const uid = Number(src.user_id);
  const cid = Number(src.customer_id);
  if (!cid) return res.status(400).json({ error: '请提供要解除关联的客户 ID' });

  const where = ['customer_id = $1'];
  const params = [cid];
  if (uid) { params.push(uid); where.push('user_id = $' + params.length); }

  const r = await query(`DELETE FROM customer_companies WHERE ${where.join(' AND ')} RETURNING user_id, customer_id`, params);
  if (!r.rows.length) return res.status(404).json({ error: '未找到该关联记录' });
  res.json({ ok: true, removed: r.rows.length, user_id: r.rows[0].user_id, customer_id: r.rows[0].customer_id });
}));

// 更新：改名 / 重置密码 / 替换关联公司
router.put('/:id', requireManage, wrap(async (req, res) => {
  const u = await query('SELECT * FROM users WHERE id=$1 AND role=$2', [req.params.id, '客户']);
  if (!u.rows.length) return res.status(404).json({ error: '账号不存在' });
  const { name, password, company_ids } = req.body || {};

  const fields = [], params = [];
  if (name !== undefined) {
    fields.push('name=$' + (params.length + 1));
    params.push((name || '').trim() || u.rows[0].name);
  }
  if (password !== undefined && password !== '') {
    if (String(password).length < 10) return res.status(400).json({ error: '密码至少 10 位' });
    fields.push('password_hash=$' + (params.length + 1));
    params.push(bcrypt.hashSync(String(password), 10));
    fields.push('token_version=token_version+1');
  }
  if (fields.length) {
    params.push(req.params.id);
    await query(`UPDATE users SET ${fields.join(', ')} WHERE id=$${params.length}`, params);
  }
  if (company_ids !== undefined) {
    const ids = [...new Set((Array.isArray(company_ids) ? company_ids : []).map(Number).filter(Boolean))];
    if (ids.length) {
      const exists = await query('SELECT id FROM customers WHERE id = ANY($1::int[])', [ids]);
      if (exists.rows.length !== ids.length) return res.status(400).json({ error: '所选公司中存在无效公司' });
    }
    const old = await query(
      `SELECT cc.customer_id, om.role, om.is_primary
       FROM customer_companies cc
       LEFT JOIN orgs o ON o.legacy_customer_id = cc.customer_id
       LEFT JOIN org_members om ON om.org_id = o.id AND om.user_id = $1
       WHERE cc.user_id = $1`,
      [req.params.id]
    );
    const oldRole = new Map(old.rows.map(x => [Number(x.customer_id), { role: x.role, primary: !!x.is_primary }]));
    await query('DELETE FROM customer_companies WHERE user_id=$1', [req.params.id]);
    for (const cid of ids) {
      const prev = oldRole.get(Number(cid));
      const role = prev && prev.role ? prev.role : 'customer_owner';
      const org = await ensureCustomerOrg(cid);
      await addMember(org, req.params.id, role, prev ? prev.primary : role === 'customer_owner');
      await query(
        'INSERT INTO customer_companies (user_id,customer_id) VALUES ($1,$2) ON CONFLICT (user_id,customer_id) DO NOTHING',
        [req.params.id, cid]
      );
    }
    for (const row of old.rows) {
      if (ids.includes(Number(row.customer_id))) continue;
      const org = await ensureCustomerOrg(row.customer_id);
      await query("UPDATE org_members SET status='disabled' WHERE org_id=$1 AND user_id=$2", [org, req.params.id]);
    }
  }
  const r = await query('SELECT id, username, name FROM users WHERE id=$1', [req.params.id]);
  await writeAudit(req, {
    action: 'account.update',
    entity: 'user',
    entityId: req.params.id,
    before: { id: u.rows[0].id, username: u.rows[0].username, name: u.rows[0].name },
    after: r.rows[0],
  });
  res.json(r.rows[0]);
}));

// 删除账号（解除与公司的关联，公司保留）
router.delete('/:id', requireManage, wrap(async (req, res) => {
  const u = await query('SELECT id FROM users WHERE id=$1 AND role=$2', [req.params.id, '客户']);
  if (!u.rows.length) return res.status(404).json({ error: '账号不存在' });
  await query('DELETE FROM users WHERE id=$1', [req.params.id]);   // customer_companies 级联解绑
  res.json({ ok: true });
}));


// ---- 自助注册待审核（手机号验证码注册进来的客户账号）----
// 列表：待审账号 + 按手机号能匹配到的客户，供审核时确认
router.get('/pending', requireManage, wrap(async (req, res) => {
  const r = await query(
    `SELECT u.id, u.username AS phone, u.name, u.created_at, u.reg_status
       FROM users u WHERE u.reg_status = 'pending' ORDER BY u.created_at DESC`
  );
  const rows = [];
  for (const u of r.rows) {
    const cs = await query(
      `SELECT c.id, c.name, c.code, c.level, c.address,
              (SELECT count(*) FROM customer_companies cc WHERE cc.customer_id = c.id) AS bound
         FROM customers c
        WHERE (c.phone = $1 OR c.contact = $2) AND c.archived_at IS NULL
        ORDER BY c.id LIMIT 5`,
      [u.phone, u.name]
    );
    rows.push({ ...u, matches: cs.rows });
  }
  res.json(rows);
}));

// 通过：可同时指定要绑定的客户（默认用匹配到的第一家）
router.post('/:id/approve', requireManage, wrap(async (req, res) => {
  const u = await query('SELECT id, name FROM users WHERE id=$1', [req.params.id]);
  if (!u.rows.length) return res.status(404).json({ error: '账号不存在' });
  const ids = Array.isArray(req.body && req.body.customerIds) ? req.body.customerIds.map(Number).filter(Boolean) : [];
  for (const cid of ids) {
    await query('INSERT INTO customer_companies (user_id, customer_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.id, cid]);
  }
  await query(`UPDATE users SET reg_status='approved', active=true, token_version=token_version+1 WHERE id=$1`, [req.params.id]);
  await writeAudit(req, {
    action: 'account.approve', entity: 'user', entityId: req.params.id,
    after: { customerIds: ids },
  });
  res.json({ ok: true });
}));

// 驳回
router.post('/:id/reject', requireManage, wrap(async (req, res) => {
  await query(`UPDATE users SET reg_status='rejected', active=false WHERE id=$1`, [req.params.id]);
  await writeAudit(req, { action: 'account.reject', entity: 'user', entityId: req.params.id });
  res.json({ ok: true });
}));

// ===== 批量生成客户账号（管理员建号分发给商户，不走自助注册）=====
const PHONE_RE = /^1[3-9]\d{9}$/;

async function bulkPlan(mode) {
  const cs = await query(
    `SELECT id, name, code, phone, archived_at FROM customers WHERE archived_at IS NULL ORDER BY id`
  );
  const bound = await query('SELECT customer_id FROM customer_companies');
  const boundSet = new Set(bound.rows.map(r => Number(r.customer_id)));
  const groups = new Map(); // key -> { username, customers: [] }
  let noPhone = 0;
  for (const c of cs.rows) {
    const phone = String(c.phone || '').replace(/\D/g, '');
    let key;
    if (mode === 'code') key = 'kh' + String(c.id).padStart(6, '0'); // 与已有账号 kh000045 保持同一格式
    else {
      if (!PHONE_RE.test(phone)) { noPhone += 1; continue; }
      key = phone;
    }
    if (!groups.has(key)) groups.set(key, { username: key, customers: [] });
    groups.get(key).customers.push(c);
  }
  const usernames = [...groups.keys()];
  const exists = usernames.length
    ? await query('SELECT username FROM users WHERE username = ANY($1::text[])', [usernames])
    : { rows: [] };
  const existsSet = new Set(exists.rows.map(r => r.username));
  let already = 0;
  for (const g of groups.values()) {
    const fresh = g.customers.filter(c => !boundSet.has(Number(c.id)));
    g.fresh = fresh;
    g.isNew = !existsSet.has(g.username);
    if (!g.isNew) already += 1;
  }
  return { total: cs.rows.length, groups, noPhone, already };
}

router.get('/bulk/preview', requireManage, wrap(async (req, res) => {
  const mode = req.query.mode === 'code' ? 'code' : 'phone';
  const { total, groups, noPhone, already } = await bulkPlan(mode);
  const readyGroups = [...groups.values()].filter(g => g.isNew || g.fresh.length);
  res.json({
    mode,
    total,
    groups: groups.size,
    ready: readyGroups.reduce((n, g) => n + g.customers.length, 0),
    no_phone: noPhone,
    already,
  });
}));

router.post('/bulk', requireManage, wrap(async (req, res) => {
  const mode = req.body && req.body.mode === 'code' ? 'code' : 'phone';
  const password = String((req.body && req.body.password) || '');
  if (password.length < 10) return res.status(400).json({ error: '初始密码至少 10 位' });
  const { groups } = await bulkPlan(mode);
  const hash = bcrypt.hashSync(password, 10);
  const rows = [];
  let created = 0;
  let boundCount = 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const q = (t, p) => client.query(t, p);
    for (const g of groups.values()) {
      if (!g.isNew && !g.fresh.length) continue;
      let uid;
      if (g.isNew) {
        const r = await q(
          `INSERT INTO users (username, password_hash, name, role, data_scope, must_change_password, reg_status, source)
           VALUES ($1,$2,$3,'客户','',true,'approved','bulk') RETURNING id`,
          [g.username, hash, g.customers[0].name]
        );
        uid = r.rows[0].id;
        created += 1;
      } else {
        const r = await q("SELECT id FROM users WHERE username=$1 AND role='客户'", [g.username]);
        if (!r.rows.length) continue;
        uid = r.rows[0].id;
      }
      for (const c of g.customers) {
        await bindCustomer(c.id, uid, 'customer_owner', q);
        boundCount += 1;
      }
      rows.push({ name: g.customers[0].name, username: g.username, count: g.customers.length });
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  await writeAudit(req, {
    action: 'account.bulk_create',
    entity: 'user',
    after: { mode, created, bound: boundCount },
  });
  res.json({ ok: true, created, bound: boundCount, rows });
}));

// ===== 用户信息表（给内勤的台账，与小程序同源）=====
router.get('/export.csv', requireManage, wrap(async (req, res) => {
  const r = await query(
    `SELECT u.username, u.name, u.must_change_password, to_char(u.created_at,'YYYY-MM-DD') AS created,
            COALESCE(string_agg(c.name, ' / ' ORDER BY c.id), '') AS companies,
            COALESCE(string_agg(c.code, ' / ' ORDER BY c.id), '') AS codes,
            COALESCE(string_agg(COALESCE(c.contact,''), ' / ' ORDER BY c.id), '') AS contacts,
            COALESCE(string_agg(COALESCE(c.phone,''), ' / ' ORDER BY c.id), '') AS phones
     FROM users u
     LEFT JOIN customer_companies cc ON cc.user_id = u.id
     LEFT JOIN customers c ON c.id = cc.customer_id
     WHERE u.role = '客户'
     GROUP BY u.id
     ORDER BY u.username`
  );
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const head = ['登录账号', '商户名称', '关联公司', '客商编码', '联系人', '手机', '首次改密待完成', '开通日期'];
  const lines = [head.map(q).join(',')].concat(
    r.rows.map(x => [x.username, x.name, x.companies, x.codes, x.contacts, x.phones,
      x.must_change_password ? '是' : '否', x.created].map(q).join(','))
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="user-info.csv"');
  res.send('\ufeff' + lines.join('\r\n'));
}));

module.exports = router;
