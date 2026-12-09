// 系统管理：用户与角色。P0：账号管理只允许老板，读取允许老板/管理层/销售总监。
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query, wrap } = require('../db');
const { STAFF_ROLES, requirePermission } = require('../lib/permissions');
const { writeAudit } = require('../lib/audit');
const { ensureStaff } = require('../lib/orgSync');

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    data_scope: u.data_scope,
    active: u.active,
    phone: u.phone || '',
    must_change_password: !!u.must_change_password,
    last_login_at: u.last_login_at || null,
  };
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 10;
}

// 用户列表
router.get('/', requirePermission('users:read'), wrap(async (req, res) => {
  const r = await query(
    `SELECT id, username, name, role, data_scope, active, phone, must_change_password, last_login_at
     FROM users ORDER BY id`
  );
  res.json(r.rows.map(publicUser));
}));

// 新增员工账号
router.post('/', requirePermission('users:manage'), wrap(async (req, res) => {
  const { username, password, name, role, data_scope } = req.body || {};
  const uname = String(username || '').trim();
  if (!uname || !password || !name || !role) {
    return res.status(400).json({ error: '账号、密码、姓名、角色为必填' });
  }
  if (!validPassword(password)) return res.status(400).json({ error: '密码至少 10 位' });
  if (!STAFF_ROLES.includes(role)) return res.status(400).json({ error: '角色不合法' });
  if (role === '客户') return res.status(400).json({ error: '客户账号请从客户档案创建' });

  try {
    const hash = bcrypt.hashSync(password, 10);
    const r = await query(
      `INSERT INTO users (username, password_hash, name, role, data_scope)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, username, name, role, data_scope, active, phone, must_change_password, last_login_at`,
      [uname, hash, String(name).trim(), role, data_scope || '']
    );
    await ensureStaff(r.rows[0].id, role);
    await writeAudit(req, { action: 'user.create', entity: 'user', entityId: r.rows[0].id, after: publicUser(r.rows[0]) });
    res.json(publicUser(r.rows[0]));
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: '账号已存在' });
    throw e;
  }
}));

// 更新员工（姓名/角色/数据范围/启用，密码可选）
router.put('/:id', requirePermission('users:manage'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await query('SELECT * FROM users WHERE id=$1', [id]);
  if (cur.rows.length === 0) return res.status(404).json({ error: '用户不存在' });
  const c = cur.rows[0];

  const name = req.body.name !== undefined ? String(req.body.name).trim() : c.name;
  const role = req.body.role !== undefined ? req.body.role : c.role;
  const scope = req.body.data_scope !== undefined ? req.body.data_scope : c.data_scope;
  const active = req.body.active !== undefined ? !!req.body.active : c.active;
  const password = req.body.password;

  if (!STAFF_ROLES.includes(role)) return res.status(400).json({ error: '角色不合法' });
  if (role === '客户') return res.status(400).json({ error: '客户账号请从客户档案管理' });
  if (password !== undefined && password !== '' && !validPassword(password)) {
    return res.status(400).json({ error: '密码至少 10 位' });
  }
  if (id === req.user.id && (role !== '老板' || !active)) {
    return res.status(400).json({ error: '不能停用或降级自己的账号' });
  }

  const hash = password ? bcrypt.hashSync(password, 10) : c.password_hash;
  const bump = role !== c.role || active !== c.active || !!password;
  const r = await query(
    `UPDATE users
     SET name=$1, role=$2, data_scope=$3, active=$4, password_hash=$5,
         token_version=token_version + $6::int,
         must_change_password=CASE WHEN $7::boolean THEN true ELSE must_change_password END
     WHERE id=$8
     RETURNING id, username, name, role, data_scope, active, phone, must_change_password, last_login_at`,
    [name, role, scope, active, hash, bump ? 1 : 0, !!password, id]
  );
  await ensureStaff(id, role);
  await writeAudit(req, {
    action: 'user.update',
    entity: 'user',
    entityId: id,
    before: publicUser(c),
    after: publicUser(r.rows[0]),
  });
  res.json(publicUser(r.rows[0]));
}));

// 删除员工
router.delete('/:id', requirePermission('users:manage'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: '不能删除自己的账号' });
  const cur = await query('SELECT * FROM users WHERE id=$1', [id]);
  if (cur.rows.length === 0) return res.status(404).json({ error: '用户不存在' });
  if (cur.rows[0].role === '老板') {
    const n = await query("SELECT count(*)::int AS n FROM users WHERE role='老板' AND active=true");
    if (n.rows[0].n <= 1) return res.status(400).json({ error: '至少保留一个老板账号' });
  }
  await query('DELETE FROM org_members WHERE user_id=$1', [id]);
  await query('DELETE FROM users WHERE id=$1', [id]);
  await writeAudit(req, { action: 'user.delete', entity: 'user', entityId: id, before: publicUser(cur.rows[0]) });
  res.json({ ok: true });
}));

// 角色-权限说明（静态）
router.get('/permissions', requirePermission('users:read'), wrap(async (req, res) => {
  res.json([
    { role: '老板', modules: '全部模块', scope: '全公司，可管理账号' },
    { role: '管理层', modules: '经营/交易/财务/渠道/系统', scope: '全公司，只读账号' },
    { role: '销售总监', modules: '经营/交易/渠道', scope: '全公司，只读账号' },
    { role: '财务', modules: '交易/财务', scope: '全公司' },
    { role: '内勤', modules: '客户/订单/对账/售后', scope: '全公司' },
    { role: '业务员', modules: '客户/订单/拜访', scope: '默认全公司，待 P1 收窄' },
    { role: '仓库', modules: '库存/发货', scope: '全公司' },
    { role: '客户', modules: '仅下单 / 我的订单', scope: '仅自己企业' },
  ]);
}));

module.exports = router;
