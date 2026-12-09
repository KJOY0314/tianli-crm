// P1 邀请接受：公开预览 + 接受（可未登录创建账号，或已登录绑定）
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const { optionalAuth, signToken } = require('../auth');
const { writeAudit } = require('../lib/audit');
const { addMember, bindCustomer } = require('../lib/orgSync');

const CUSTOMER_ROLES = ['customer_owner', 'customer_purchaser', 'customer_finance', 'customer_viewer'];
const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = 20;
const hits = new Map();

function rateLimit(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const item = hits.get(key) || { count: 0, first: now };
  if (now - item.first > WINDOW_MS) {
    item.count = 0;
    item.first = now;
  }
  item.count += 1;
  hits.set(key, item);
  if (item.count > MAX_PER_WINDOW) {
    return res.status(429).json({ error: '请求过于频繁，请稍后再试' });
  }
  next();
}

const hashOf = code => crypto.createHash('sha256').update(String(code || '').trim().toUpperCase()).digest('hex');
const cleanPhone = v => String(v || '').replace(/[^\d]/g, '');
const isPhone = v => /^1\d{10}$/.test(v);
const fail = (status, message) => {
  const e = new Error(message);
  e.status = status;
  throw e;
};

async function findInvitation(code) {
  if (!code) return null;
  const r = await query(
    `SELECT i.*, o.name AS org_name, o.type AS org_type, o.legacy_customer_id
     FROM invitations i JOIN orgs o ON o.id=i.org_id
     WHERE i.code_hash=$1
       AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
     LIMIT 1`,
    [hashOf(code)]
  );
  return r.rows[0] || null;
}

router.use(optionalAuth);
router.use(rateLimit);

// 邀请预览：只返回企业名/角色/有效期，不暴露手机号全量
router.get('/:code', wrap(async (req, res) => {
  const inv = await findInvitation(req.params.code);
  if (!inv) return res.status(404).json({ error: '邀请码不存在、已使用或已过期' });
  res.json({
    org: { id: inv.org_id, name: inv.org_name, type: inv.org_type },
    role: inv.role,
    phone_masked: inv.phone ? inv.phone.slice(0, 3) + '****' + inv.phone.slice(-4) : '',
    expires_at: inv.expires_at,
  });
}));

// 接受邀请
router.post('/:code/accept', wrap(async (req, res) => {
  const inv = await findInvitation(req.params.code);
  if (!inv) return res.status(404).json({ error: '邀请码不存在、已使用或已过期' });
  if (inv.org_type !== 'dealer') return res.status(400).json({ error: '该邀请不是经销商企业邀请' });

  const body = req.body || {};
  const codePhone = cleanPhone(body.phone || '');
  if (inv.phone) {
    if (!codePhone) return res.status(400).json({ error: '请输入受邀手机号' });
    if (codePhone !== inv.phone) return res.status(400).json({ error: '手机号与邀请不一致' });
  } else if (codePhone && !isPhone(codePhone)) {
    return res.status(400).json({ error: '手机号格式不正确' });
  }

  let user = null;
  if (req.user) {
    const r = await query('SELECT id,username,name,role,active,token_version,phone FROM users WHERE id=$1', [req.user.id]);
    if (!r.rows.length || !r.rows[0].active) return res.status(401).json({ error: '登录已失效，请重新登录' });
    user = r.rows[0];
    if (inv.phone && cleanPhone(user.phone) !== inv.phone) {
      return res.status(400).json({ error: '当前账号手机号与邀请不一致' });
    }
  }

  const client = await pool.connect();
  let created = false;
  try {
    await client.query('BEGIN');
    const q = (text, params) => client.query(text, params);

    if (!user) {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const name = String(body.name || '').trim() || username;
      if (!username || !password) fail(400, '请填写账号和密码');
      if (password.length < 10) fail(400, '密码至少 10 位');
      const phone = inv.phone || codePhone || null;
      if (phone && !isPhone(phone)) fail(400, '手机号格式不正确');

      const dupName = await q('SELECT id FROM users WHERE username=$1', [username]);
      if (dupName.rows.length) fail(409, '账号已存在，请先登录后接受邀请');
      if (phone) {
        const dupPhone = await q('SELECT id FROM users WHERE phone=$1', [phone]);
        if (dupPhone.rows.length) fail(409, '手机号已绑定其他账号，请先登录后接受邀请');
      }
      const ins = await q(
        `INSERT INTO users (username,password_hash,name,role,active,must_change_password,phone)
         VALUES ($1,$2,$3,'客户',true,false,$4)
         RETURNING id,username,name,role,active,token_version,phone`,
        [username, bcrypt.hashSync(password, 10), name, phone]
      );
      user = ins.rows[0];
      created = true;
    }

    const existing = await q('SELECT * FROM org_members WHERE org_id=$1 AND user_id=$2', [inv.org_id, user.id]);
    if (existing.rows.length && existing.rows[0].status === 'active') {
      fail(409, '你已经是该企业成员');
    }
    if (existing.rows.length) {
      await q(
        "UPDATE org_members SET status='active', role=$1 WHERE org_id=$2 AND user_id=$3",
        [inv.role, inv.org_id, user.id]
      );
    } else {
      await addMember(inv.org_id, user.id, inv.role, inv.role === 'customer_owner', q);
    }
    if (inv.legacy_customer_id) {
      await bindCustomer(inv.legacy_customer_id, user.id, inv.role, q);
    }

    const consumed = await q(
      'UPDATE invitations SET used_at=now(), used_by=$1 WHERE id=$2 AND used_at IS NULL',
      [user.id, inv.id]
    );
    if (!consumed.rowCount) fail(409, '邀请码已被使用');

    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.status) return res.status(e.status).json({ error: e.message });
    throw e;
  } finally {
    client.release();
  }

  req.user = { id: user.id, username: user.username, name: user.name, role: user.role };
  await writeAudit(req, {
    action: 'invitation.accept', entity: 'org', entityId: inv.org_id,
    after: { user_id: user.id, role: inv.role, created },
  });
  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, username: user.username, name: user.name, role: user.role, phone: user.phone || '' },
    org: { id: inv.org_id, name: inv.org_name, type: inv.org_type },
    role: inv.role,
    created,
  });
}));

module.exports = router;
