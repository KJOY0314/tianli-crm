// 认证：登录 + JWT 校验 + 角色校验
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('./db');

const SECRET = process.env.JWT_SECRET || 'crm-dev-secret-change-me';

function signToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, role: user.role, username: user.username },
    SECRET,
    { expiresIn: '7d' }
  );
}

// 登录（POST /api/login）
async function login(req, res) {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: '请输入账号和密码' });
  const r = await query('SELECT * FROM users WHERE username=$1 AND active=true', [username]);
  if (r.rows.length === 0) return res.status(401).json({ error: '账号或密码错误' });
  const user = r.rows[0];
  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: '账号或密码错误' });
  }
  const token = signToken(user);
  res.json({ token, user: { id: user.id, name: user.name, role: user.role, username: user.username } });
}

// JWT 校验中间件
function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: '未登录' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

// 角色校验中间件
function roleRequired(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: '没有权限' });
    next();
  };
}

module.exports = { login, authRequired, roleRequired, signToken };
