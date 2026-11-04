// 授信 / 赊销：额度校验、占用、释放、回款冲减、台账重算
const { query } = require('../db');
const settings = require('./settings');

const money = n => Math.round((Number(n) || 0) * 100) / 100;

async function state(customerId, q = query) {
  const r = await q(
    `SELECT id, name, level, settle_mode, credit_limit, credit_days, credit_used, order_locked
     FROM customers WHERE id = $1`,
    [customerId]
  );
  if (!r.rows.length) return null;
  const c = r.rows[0];
  return {
    ...c,
    credit_limit: Number(c.credit_limit) || 0,
    credit_used: Number(c.credit_used) || 0,
    credit_left: money((Number(c.credit_limit) || 0) - (Number(c.credit_used) || 0)),
  };
}

async function enabled(q = query) {
  return settings.isOn(await settings.get('credit_enabled', q));
}

// 占用额度（下单时，事务内调用）。返回 {ok, error, credit_amount}
async function occupy(client, { customerId, orderId, amount, note }) {
  const q = client.query.bind(client);
  const c = await state(customerId, q);
  if (!c) return { ok: false, error: '客户不存在' };
  if (c.order_locked) return { ok: false, error: '该客户已暂停订货，请联系业务员' };
  if (!(await enabled(q))) return { ok: true, credit_amount: 0 };
  if (c.settle_mode !== '赊销') return { ok: true, credit_amount: 0 };

  const amt = money(amount);
  if (c.credit_used + amt > c.credit_limit + 0.001) {
    return {
      ok: false,
      error: `超出授信额度：额度 ${c.credit_limit.toFixed(2)} 元，已占用 ${c.credit_used.toFixed(2)} 元，本单需 ${amt.toFixed(2)} 元，剩余 ${c.credit_left.toFixed(2)} 元`,
    };
  }
  const after = money(c.credit_used + amt);
  await q('UPDATE customers SET credit_used = $1 WHERE id = $2', [after, customerId]);
  await q(
    `INSERT INTO credit_ledger (customer_id, order_id, type, amount, balance_after, note)
     VALUES ($1,$2,'occupy',$3,$4,$5)`,
    [customerId, orderId || null, amt, after, note || '下单占用']
  );
  return { ok: true, credit_amount: amt };
}

// 释放额度（取消/删除订单）
async function release(client, { customerId, orderId, amount, note }) {
  const q = client.query.bind(client);
  const c = await state(customerId, q);
  if (!c) return { ok: false };
  const amt = money(amount);
  if (amt <= 0) return { ok: true };
  const after = money(Math.max(0, c.credit_used - amt));
  await q('UPDATE customers SET credit_used = $1 WHERE id = $2', [after, customerId]);
  await q(
    `INSERT INTO credit_ledger (customer_id, order_id, type, amount, balance_after, note)
     VALUES ($1,$2,'release',$3,$4,$5)`,
    [customerId, orderId || null, -amt, after, note || '订单取消释放']
  );
  return { ok: true, credit_used: after };
}

// 回款冲减（财务录回款时）
async function applyPayment(client, { customerId, paymentId, amount }) {
  const q = client.query.bind(client);
  const c = await state(customerId, q);
  if (!c) return { ok: false };
  const amt = money(amount);
  if (amt <= 0) return { ok: true };
  const after = money(Math.max(0, c.credit_used - amt));
  await q('UPDATE customers SET credit_used = $1 WHERE id = $2', [after, customerId]);
  await q(
    `INSERT INTO credit_ledger (customer_id, order_id, type, amount, balance_after, note)
     VALUES ($1,NULL,'payment',$2,$3,$4)`,
    [customerId, -amt, after, '回款冲减 #' + (paymentId || '')]
  );
  return { ok: true, credit_used: after };
}

// 手工调整
async function adjust(client, { customerId, amount, note }) {
  const q = client.query.bind(client);
  const c = await state(customerId, q);
  if (!c) return { ok: false };
  const amt = money(amount);
  const after = money(Math.max(0, c.credit_used + amt));
  await q('UPDATE customers SET credit_used = $1 WHERE id = $2', [after, customerId]);
  await q(
    `INSERT INTO credit_ledger (customer_id, order_id, type, amount, balance_after, note)
     VALUES ($1,NULL,'adjust',$2,$3,$4)`,
    [customerId, amt, after, note || '手工调整']
  );
  return { ok: true, credit_used: after };
}

// 按台账重算 credit_used（对账兜底）
async function recalc(customerId, q = query) {
  const r = await q(
    `SELECT COALESCE(SUM(amount),0) AS used FROM credit_ledger WHERE customer_id = $1`,
    [customerId]
  );
  const used = money(r.rows[0].used);
  await q('UPDATE customers SET credit_used = $1 WHERE id = $2', [Math.max(0, used), customerId]);
  return { credit_used: Math.max(0, used) };
}

async function ledger(customerId, q = query) {
  const r = await q(
    `SELECT l.*, o.order_no FROM credit_ledger l LEFT JOIN orders o ON o.id = l.order_id
     WHERE l.customer_id = $1 ORDER BY l.id DESC LIMIT 200`,
    [customerId]
  );
  return r.rows;
}

module.exports = { state, enabled, occupy, release, applyPayment, adjust, recalc, ledger, money };
