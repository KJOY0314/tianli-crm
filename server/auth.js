// 认证：登录 + JWT 校验 + 角色校验 + 登录限速
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('./db');
const { writeAudit, writeLoginLog, ipOf } = require('./lib/audit');

const SECRET = process.env.JWT_SECRET || 'crm-dev-secret-change-me';
const TOKEN_TTL = '7d';
const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

// 单机内存限速；多实例部署时替换为 Redis。
const attempts = new Map();

function attemptKey(req, username) {
  return `${ipOf(req)}|${String(username || '').trim().toLowerCase()}`;
}

function readAttempt(key) {
  const item = attempts.get(key);
  if (!item) return { count: 0, first: 0, lockedUntil: 0 };
  if (item.lockedUntil && item.lockedUntil > Date.now()) return item;
  if (Date.now() - item.first > WINDOW_MS) {
    attempts.delete(key);
    return { count: 0, first: 0, lockedUntil: 0 };
  }
  return item;
}

function failAttempt(key) {
  const now = Date.now();
  const item = readAttempt(key);
  if (!item.first) item.first = now;
  item.count = (item.count || 0) + 1;
  if (item.count >= MAX_FAILS) item.lockedUntil = now + LOCK_MS;
  attempts.set(key, item);
}

function clearAttempt(key) {
  attempts.delete(key);
}

function signToken(user, ttl) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      role: user.role,
      username: user.username,
      tv: Number(user.token_version || 0),
    },
    SECRET,
    { expiresIn: ttl || TOKEN_TTL }
  );
}

// 登录（POST /api/login）
async function login(req, res) {
  const { username, password } = req.body || {};
  const name = String(username || '').trim();
  if (!name || !password) {
    await writeLoginLog(req, { username: name, success: false, reason: 'missing credentials' });
    return res.status(400).json({ error: '请输入账号和密码' });
  }

  const key = attemptKey(req, name);
  const state = readAttempt(key);
  if (state.lockedUntil && state.lockedUntil > Date.now()) {
    const mins = Math.max(1, Math.ceil((state.lockedUntil - Date.now()) / 60000));
    await writeLoginLog(req, { username: name, success: false, reason: 'locked' });
    return res.status(429).json({ error: `登录失败次数过多，请 ${mins} 分钟后再试` });
  }

  const r = await query('SELECT * FROM users WHERE username=$1 AND active=true', [name]);
  if (r.rows.length === 0) {
    failAttempt(key);
    await writeLoginLog(req, { username: name, success: false, reason: 'no user' });
    return res.status(401).json({ error: '账号或密码错误' });
  }
  const user = r.rows[0];
  if (user.reg_status === 'pending') {
    await writeLoginLog(req, { userId: user.id, username: name, success: false, reason: 'pending review' });
    return res.status(403).json({ error: '账号审核中，通过后即可登录' });
  }
  if (!bcrypt.compareSync(password, user.password_hash)) {
    failAttempt(key);
    await writeLoginLog(req, { userId: user.id, username: name, success: false, reason: 'bad password' });
    return res.status(401).json({ error: '账号或密码错误' });
  }

  clearAttempt(key);
  await query('UPDATE users SET last_login_at=now() WHERE id=$1', [user.id]);
  const token = signToken(user, user.role === '客户' ? '30d' : null);
  await writeLoginLog(req, { userId: user.id, username: name, success: true, reason: 'ok' });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      username: user.username,
      must_change_password: !!user.must_change_password,
    },
  });
}

// JWT 校验中间件：每次请求回查用户状态与 token_version，停用/改角色/改密后旧 token 立即失效。
async function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: '未登录' });
  let payload;
  try {
    payload = jwt.verify(token, SECRET);
  } catch (e) {
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
  try {
    const r = await query(
      'SELECT id, username, name, role, active, token_version, must_change_password FROM users WHERE id=$1',
      [payload.id]
    );
    if (r.rows.length === 0) return res.status(401).json({ error: '账号不存在，请重新登录' });
    const user = r.rows[0];
    if (!user.active) return res.status(401).json({ error: '账号已停用，请联系管理员' });
    if (Number(payload.tv || 0) !== Number(user.token_version || 0)) {
      return res.status(401).json({ error: '登录状态已失效，请重新登录' });
    }
    req.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      must_change_password: !!user.must_change_password,
    };
    next();
  } catch (e) {
    next(e);
  }
}

// 退出登录：递增 token_version，所有设备上的旧 token 立即失效。
async function logout(req, res) {
  try {
    await query('UPDATE users SET token_version=token_version+1 WHERE id=$1', [req.user.id]);
    await writeAudit(req, { action: 'auth.logout', entity: 'user', entityId: req.user.id });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: '退出失败，请重试' });
  }
}

// 修改密码：校验旧密码，改密后旧 token 全部失效，需要重新登录。
async function changePassword(req, res) {
  const oldPassword = String((req.body && req.body.old_password) || '');
  const newPassword = String((req.body && req.body.new_password) || '');
  if (!oldPassword || !newPassword) return res.status(400).json({ error: '请填写旧密码和新密码' });
  if (newPassword.length < 10) return res.status(400).json({ error: '新密码至少 10 位' });
  if (newPassword === oldPassword) return res.status(400).json({ error: '新密码不能与旧密码相同' });

  const r = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (r.rows.length === 0) return res.status(404).json({ error: '用户不存在' });
  if (!bcrypt.compareSync(oldPassword, r.rows[0].password_hash)) {
    return res.status(400).json({ error: '旧密码不正确' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  await query(
    'UPDATE users SET password_hash=$1, token_version=token_version+1, must_change_password=false WHERE id=$2',
    [hash, req.user.id]
  );
  await writeAudit(req, { action: 'auth.change_password', entity: 'user', entityId: req.user.id });
  res.json({ ok: true, relogin: true });
}

// 可选登录：有 token 就解析，没有/无效也继续（邀请接受页用）
async function optionalAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return next();
  try {
    const payload = jwt.verify(token, SECRET);
    const r = await query(
      'SELECT id, username, name, role, active, token_version FROM users WHERE id=$1',
      [payload.id]
    );
    if (r.rows.length) {
      const user = r.rows[0];
      if (user.active && Number(payload.tv || 0) === Number(user.token_version || 0)) {
        req.user = { id: user.id, username: user.username, name: user.name, role: user.role };
      }
    }
  } catch (e) {
    // 忽略无效 token，按未登录处理
  }
  next();
}

// 角色校验中间件
function roleRequired(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: '没有权限' });
    next();
  };
}

module.exports = { login, authRequired, optionalAuth, roleRequired, signToken, logout, changePassword };
