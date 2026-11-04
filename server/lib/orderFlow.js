// 订单状态机 + 流转日志
const httpError = (status, msg) => {
  const e = new Error(msg);
  e.status = status;
  return e;
};

const FLOW = {
  '待审核': ['待发货', '已取消'],
  '待发货': ['已发货', '部分发货', '已取消'],
  '部分发货': ['部分发货', '已发货', '已签收'],
  '已发货': ['已签收'],
  '已签收': [],
  '已取消': [],
};

const can = (from, to) => (FLOW[from] || []).includes(to);

async function changeStatus(client, { orderId, to, operatorId = null, note = '' }) {
  const q = client.query.bind(client);
  const cur = await q('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
  if (!cur.rows.length) throw httpError(404, '订单不存在');
  const order = cur.rows[0];
  const from = order.status;
  if (from === to) return order;
  if (!can(from, to)) throw httpError(400, `订单状态不能从「${from}」变为「${to}」`);
  await q('UPDATE orders SET status = $1 WHERE id = $2', [to, orderId]);
  await log(client, { orderId, from, to, operatorId, note });
  return { ...order, status: to };
}

async function log(client, { orderId, from = '', to, operatorId = null, note = '' }) {
  const q = client.query.bind(client);
  try {
    await q(
      `INSERT INTO order_status_log (order_id, from_status, to_status, operator_id, note)
       VALUES ($1,$2,$3,$4,$5)`,
      [orderId, from, to, operatorId, note]
    );
  } catch (e) {
    if (!/relation .*order_status_log.* does not exist/.test(String(e.message))) throw e;
  }
}

async function logs(orderId, q) {
  const run = q || require('../db').query;
  const r = await run(
    `SELECT l.*, u.name AS operator_name FROM order_status_log l
     LEFT JOIN users u ON u.id = l.operator_id
     WHERE l.order_id = $1 ORDER BY l.id`,
    [orderId]
  );
  return r.rows;
}

module.exports = { FLOW, can, changeStatus, log, logs, httpError };
