// 行为事件记录：写进 event_log，供后期数据分析。
// 原则：只记 id 和数量，不记手机号、地址等敏感内容；写失败不影响业务主流程。
const { query } = require('../db');

const ALLOWED = new Set([
  'view_product', 'search', 'add_cart', 'remove_cart',
  'order_create', 'order_cancel', 'order_sign',
  'pay_success', 'pay_fail',
  'login', 'page_view',
]);

function clip(v, n) {
  if (v === null || v === undefined) return null;
  const s = String(v);
  return s.length > n ? s.slice(0, n) : s;
}

function logEvent({ userId, event, targetType, targetId, amount, payload }) {
  if (!ALLOWED.has(event)) return Promise.resolve();
  const sql = `INSERT INTO event_log (user_id, event, target_type, target_id, amount, payload)
               VALUES ($1,$2,$3,$4,$5,$6)`;
  return query(sql, [
    userId || null,
    event,
    clip(targetType, 32),
    clip(targetId, 64),
    Number.isFinite(Number(amount)) && amount !== undefined && amount !== null ? Number(amount) : null,
    payload ? JSON.stringify(payload).slice(0, 4000) : null,
  ]).catch((e) => {
    console.error('[event_log] 写入失败', event, e.message);
  });
}

module.exports = { logEvent, ALLOWED_EVENTS: ALLOWED };
