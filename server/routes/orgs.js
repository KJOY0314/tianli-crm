// P1 企业成员与邀请：兼容 customer_companies；不改变现有登录方式。
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { query, wrap } = require('../db');
const { writeAudit } = require('../lib/audit');
const { addMember, ensureCustomerOrg } = require('../lib/orgSync');

const CUSTOMER_ROLES = ['customer_owner', 'customer_purchaser', 'customer_finance', 'customer_viewer'];
const STAFF_INVITE_ROLES = ['staff_director', 'staff_manager', 'staff_finance', 'staff_office', 'staff_sales', 'staff_warehouse'];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function getOrg(id) {
  const r = await query('SELECT * FROM orgs WHERE id=$1', [id]);
  return r.rows[0] || null;
}

async function memberOf(orgId, userId) {
  const r = await query('SELECT * FROM org_members WHERE org_id=$1 AND user_id=$2', [orgId, userId]);
  return r.rows[0] || null;
}

async function canView(req, orgId) {
  const m = await memberOf(orgId, req.user.id);
  if (m && m.status === 'active') return true;
  return ['老板', '内勤', '管理层'].includes(req.user.role);
}

async function canManage(req, orgId) {
  const m = await memberOf(orgId, req.user.id);
  if (m && m.status === 'active' && ['staff_boss', 'staff_office', 'customer_owner'].includes(m.role)) return true;
  return ['老板', '内勤'].includes(req.user.role);
}

// 我所属的企业
router.get('/mine', wrap(async (req, res) => {
  const r = await query(
    `SELECT o.id, o.type, o.name, o.code, m.role, m.status, m.is_primary
     FROM org_members m JOIN orgs o ON o.id=m.org_id
     WHERE m.user_id=$1 ORDER BY o.type DESC, o.id`,
    [req.user.id]
  );
  res.json(r.rows);
}));

// 企业成员
router.get('/:id/members', wrap(async (req, res) => {
  const id = num(req.params.id);
  const org = await getOrg(id);
  if (!org) return res.status(404).json({ error: '企业不存在' });
  if (!(await canView(req, id))) return res.status(403).json({ error: '没有权限' });
  const r = await query(
    `SELECT m.id, m.user_id, u.username, u.name, u.phone, m.role, m.status,
            m.is_primary, m.created_at
     FROM org_members m JOIN users u ON u.id=m.user_id
     WHERE m.org_id=$1 ORDER BY m.is_primary DESC, m.id`,
    [id]
  );
  res.json({ org, members: r.rows });
}));

// 生成邀请码；只支持经销商企业邀请客户成员
router.post('/:id/invitations', wrap(async (req, res) => {
  const id = num(req.params.id);
  const org = await getOrg(id);
  if (!org) return res.status(404).json({ error: '企业不存在' });
  if (org.type !== 'dealer') return res.status(400).json({ error: '员工账号请到系统管理创建' });
  if (!(await canManage(req, id))) return res.status(403).json({ error: '没有权限' });

  const role = String((req.body && req.body.role) || 'customer_purchaser');
  if (!CUSTOMER_ROLES.includes(role)) return res.status(400).json({ error: '成员角色不合法' });
  const phone = String((req.body && req.body.phone) || '').replace(/[^\d]/g, '') || null;
  if (phone && !/^1\d{10}$/.test(phone)) return res.status(400).json({ error: '手机号格式不正确' });

  const code = crypto.randomBytes(6).toString('hex').slice(0, 10).toUpperCase();
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  const r = await query(
    `INSERT INTO invitations (org_id, code_hash, role, phone, expires_at, created_by)
     VALUES ($1,$2,$3,$4,now()+interval '7 days',$5)
     RETURNING id, role, phone, expires_at, created_at`,
    [id, hash, role, phone, req.user.id]
  );
  await writeAudit(req, {
    action: 'org.invitation.create', entity: 'org', entityId: id,
    after: { invitation_id: r.rows[0].id, role, phone },
  });
  res.json({ ok: true, code, ...r.rows[0] });
}));

// 待用邀请
router.get('/:id/invitations', wrap(async (req, res) => {
  const id = num(req.params.id);
  const org = await getOrg(id);
  if (!org) return res.status(404).json({ error: '企业不存在' });
  if (!(await canManage(req, id))) return res.status(403).json({ error: '没有权限' });
  const r = await query(
    `SELECT i.id, i.role, i.phone, i.expires_at, i.created_at,
            u.name AS created_by_name
     FROM invitations i LEFT JOIN users u ON u.id=i.created_by
     WHERE i.org_id=$1 AND i.used_at IS NULL AND i.revoked_at IS NULL
       AND i.expires_at > now()
     ORDER BY i.id DESC`,
    [id]
  );
  res.json(r.rows);
}));

// 撤销邀请
router.delete('/:id/invitations/:invId', wrap(async (req, res) => {
  const id = num(req.params.id);
  if (!(await canManage(req, id))) return res.status(403).json({ error: '没有权限' });
  const r = await query(
    'UPDATE invitations SET revoked_at=now() WHERE id=$1 AND org_id=$2 AND used_at IS NULL RETURNING id',
    [num(req.params.invId), id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '邀请不存在或已使用' });
  await writeAudit(req, { action: 'org.invitation.revoke', entity: 'org', entityId: id, after: { invitation_id: r.rows[0].id } });
  res.json({ ok: true });
}));

// 启用/停用成员；停用后 customerIdsOf 不再返回该企业
router.patch('/:id/members/:userId', wrap(async (req, res) => {
  const id = num(req.params.id);
  const uid = num(req.params.userId);
  if (!(await canManage(req, id))) return res.status(403).json({ error: '没有权限' });
  if (uid === req.user.id) return res.status(400).json({ error: '不能停用自己的成员身份' });
  const m = await memberOf(id, uid);
  if (!m) return res.status(404).json({ error: '成员不存在' });
  const status = req.body && req.body.status !== undefined ? String(req.body.status) : m.status;
  if (!['active', 'disabled'].includes(status)) return res.status(400).json({ error: '状态不合法' });
  const role = req.body && req.body.role !== undefined ? String(req.body.role) : m.role;
  const org = await getOrg(id);
  if (!org) return res.status(404).json({ error: '企业不存在' });
  const allowedRoles = org.type === 'dealer' ? CUSTOMER_ROLES : [...STAFF_INVITE_ROLES, 'staff_boss'];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: '该企业不支持这个角色' });
  }
  if (m.role === 'customer_owner' && (status !== 'active' || role !== 'customer_owner')) {
    const n = await query(
      "SELECT count(*)::int AS n FROM org_members WHERE org_id=$1 AND role='customer_owner' AND status='active'",
      [id]
    );
    if (n.rows[0].n <= 1) return res.status(400).json({ error: '至少保留一个企业管理员' });
  }
  await query('UPDATE org_members SET status=$1, role=$2 WHERE org_id=$3 AND user_id=$4', [status, role, id, uid]);
  await query('UPDATE users SET token_version=token_version+1 WHERE id=$1', [uid]);
  if (status === 'active' && org && org.type === 'dealer' && org.legacy_customer_id) {
    await ensureCustomerOrg(org.legacy_customer_id);
    await query(
      `INSERT INTO customer_companies (user_id,customer_id) VALUES ($1,$2)
       ON CONFLICT (user_id,customer_id) DO NOTHING`,
      [uid, org.legacy_customer_id]
    );
  }
  await writeAudit(req, {
    action: 'org.member.update', entity: 'org', entityId: id,
    before: { user_id: uid, role: m.role, status: m.status },
    after: { user_id: uid, role, status },
  });
  res.json({ ok: true, user_id: uid, role, status });
}));

module.exports = router;
