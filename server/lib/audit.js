// 登录日志与通用审计。审计写入失败不能影响主流程。
const { query } = require('../db');

function ipOf(req) {
  if (!req) return '';
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.headers['x-real-ip'] || req.ip || '';
}

function uaOf(req) {
  return String((req && req.headers['user-agent']) || '').slice(0, 500);
}

function clean(value) {
  if (!value || typeof value !== 'object') return value;
  const copy = { ...value };
  for (const key of ['password', 'password_hash', 'token', 'authorization', 'secret']) {
    if (key in copy) copy[key] = '[redacted]';
  }
  return copy;
}

async function writeAudit(req, { action, entity = '', entityId = '', before = null, after = null, orgId = null }) {
  try {
    const actor = req && req.user ? req.user : {};
    await query(
      `INSERT INTO audit_logs
       (org_id, actor_id, actor_name, action, entity, entity_id, before_data, after_data, ip, user_agent, request_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        orgId,
        actor.id || null,
        actor.name || actor.username || '',
        action,
        entity,
        String(entityId || ''),
        before ? JSON.stringify(clean(before)) : null,
        after ? JSON.stringify(clean(after)) : null,
        ipOf(req),
        uaOf(req),
        (req && req.requestId) || '',
      ]
    );
  } catch (err) {
    console.error('[audit] write failed:', err.message);
  }
}

async function writeLoginLog(req, { userId = null, username = '', success = false, reason = '' }) {
  try {
    await query(
      'INSERT INTO login_logs (user_id, username, success, reason, ip, user_agent) VALUES ($1,$2,$3,$4,$5,$6)',
      [userId, String(username || '').slice(0, 100), !!success, String(reason || '').slice(0, 200), ipOf(req), uaOf(req)]
    );
  } catch (err) {
    console.error('[login-log] write failed:', err.message);
  }
}

module.exports = { ipOf, writeAudit, writeLoginLog };
