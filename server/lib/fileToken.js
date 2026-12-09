// 敏感上传文件短时签名：付款凭证、售后照片、拜访照片。
// 只校验“URL 是否由本系统签发”；业务接口仍按登录用户过滤。
const crypto = require('crypto');

const SECRET = process.env.FILE_TOKEN_SECRET || process.env.JWT_SECRET || 'crm-dev-file-secret';
const SENSITIVE = /^\/uploads\/(voucher_|aftersale_|punch_)/;
const DEFAULT_TTL = 15 * 60;

function signPathWithUid(pathname, userId, ttl = DEFAULT_TTL) {
  if (typeof pathname !== 'string' || !SENSITIVE.test(pathname)) return pathname;
  if (/[?&]token=/.test(pathname)) return pathname;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const uid = Number(userId) || 0;
  const raw = `${pathname}|${uid}|${exp}`;
  const sig = crypto.createHmac('sha256', SECRET).update(raw).digest('base64url');
  return `${pathname}?token=${exp}.${uid}.${sig}`;
}

function verifyToken(pathname, token) {
  if (!pathname || !token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expText, uidText, sig] = parts;
  const exp = Number(expText);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !sig) return false;
  const raw = `${pathname}|${Number(uidText) || 0}|${expText}`;
  const expected = crypto.createHmac('sha256', SECRET).update(raw).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function deepSign(value, userId) {
  if (typeof value === 'string') return signPathWithUid(value, userId);
  if (Array.isArray(value)) return value.map((v) => deepSign(v, userId));
  // 只递归普通对象；Date/Buffer/Decimal 等交给 res.json 原样序列化，不能变成 {}。
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepSign(v, userId);
    return out;
  }
  return value;
}

module.exports = { signPathWithUid, verifyToken, deepSign };
