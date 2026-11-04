// 消息提醒：一行可挂在具体用户（user_id）或整角色（role），读取时二者取并集
const { query } = require('../db');

async function notify(payload, q = query) {
  const {
    userId = null, role = '', title = '', content = '',
    kind = '', refType = '', refId = null,
  } = payload || {};
  if (!title) return null;
  try {
    const r = await q(
      `INSERT INTO notifications (user_id, role, title, content, kind, ref_type, ref_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [userId, role, title, content, kind, refType, refId]
    );
    return r.rows[0].id;
  } catch (e) {
    // 通知失败绝不能影响主业务事务外的调用
    if (!/relation .*notifications.* does not exist/.test(String(e.message))) throw e;
    return null;
  }
}

// 广播给若干角色（每个角色一行，避免按用户数扇出）
async function notifyRoles(roles, payload, q = query) {
  const ids = [];
  for (const role of (roles || []).filter(Boolean)) {
    const id = await notify({ ...payload, userId: null, role }, q);
    if (id) ids.push(id);
  }
  return ids;
}

async function listFor(userId, role, limit = 50, q = query) {
  const r = await q(
    `SELECT id, title, content, kind, ref_type, ref_id, read_at, created_at
     FROM notifications
     WHERE user_id = $1 OR (user_id IS NULL AND role = $2)
     ORDER BY created_at DESC, id DESC
     LIMIT ${Number(limit) || 50}`,
    [userId, role || '']
  );
  return r.rows;
}

async function unreadCount(userId, role, q = query) {
  const r = await q(
    `SELECT COUNT(*)::int AS n FROM notifications
     WHERE read_at IS NULL AND (user_id = $1 OR (user_id IS NULL AND role = $2))`,
    [userId, role || '']
  );
  return r.rows[0].n;
}

async function markRead(userId, role, ids, q = query) {
  if (Array.isArray(ids) && ids.length) {
    await q(
      `UPDATE notifications SET read_at = now()
       WHERE id = ANY($1::int[]) AND (user_id = $2 OR (user_id IS NULL AND role = $3))`,
      [ids, userId, role || '']
    );
  } else {
    await q(
      `UPDATE notifications SET read_at = now()
       WHERE read_at IS NULL AND (user_id = $1 OR (user_id IS NULL AND role = $2))`,
      [userId, role || '']
    );
  }
}

module.exports = { notify, notifyRoles, listFor, unreadCount, markRead };
