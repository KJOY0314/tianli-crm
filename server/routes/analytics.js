// 数据分析：行为事件上报 + 经营/行为汇总
// 挂载：app.use('/api', analyticsRouter)
const express = require('express');
const { query, wrap } = require('../db');
const { logEvent } = require('../lib/events');

const router = express.Router();

function isStaff(req) {
  return req.user && req.user.role !== '客户';
}

// 前端埋点上报（客户和小程序都可以调）
router.post('/events', wrap(async (req, res) => {
  const b = req.body || {};
  const list = Array.isArray(b.events) ? b.events.slice(0, 50) : [b];
  await Promise.all(list.map((e) => logEvent({
    userId: req.user && req.user.id,
    event: e.event,
    targetType: e.target_type,
    targetId: e.target_id,
    amount: e.amount,
    payload: e.payload,
  })));
  res.json({ ok: true, saved: list.length });
}));

// 经营与行为汇总（仅员工侧可见）
router.get('/analytics/summary', wrap(async (req, res) => {
  if (!isStaff(req)) return res.status(403).json({ error: '无权查看' });
  const days = Math.min(180, Math.max(1, Number(req.query.days) || 30));

  const [totals, daily, topProducts, funnel, recvDaily] = await Promise.all([
    query(
      `SELECT
         (SELECT count(*) FROM orders WHERE created_at >= now() - ($1||' days')::interval) AS order_count,
         (SELECT COALESCE(sum(total_amount),0) FROM orders WHERE created_at >= now() - ($1||' days')::interval) AS order_amount,
         (SELECT count(DISTINCT customer_id) FROM orders WHERE created_at >= now() - ($1||' days')::interval) AS ordering_customers,
         (SELECT count(*) FROM customers) AS customer_total,
         (SELECT COALESCE(sum(amount),0) FROM payments WHERE pay_date >= (now() - ($1||' days')::interval)::date) AS pay_amount`,
      [days]
    ),
    query(
      `WITH d AS (
         SELECT generate_series((now() - ($1||' days')::interval)::date, now()::date, '1 day')::date AS day
       )
       SELECT d.day,
         COALESCE(o.cnt,0) AS order_count,
         COALESCE(o.amt,0) AS order_amount,
         COALESCE(p.amt,0) AS pay_amount,
         COALESCE(e.users,0) AS active_users
       FROM d
       LEFT JOIN (SELECT created_at::date AS day, count(*) cnt, sum(total_amount) amt FROM orders GROUP BY 1) o ON o.day = d.day
       LEFT JOIN (SELECT pay_date AS day, sum(amount) amt FROM payments GROUP BY 1) p ON p.day = d.day
       LEFT JOIN (SELECT created_at::date AS day, count(DISTINCT COALESCE(user_id, 0)) users FROM event_log GROUP BY 1) e ON e.day = d.day
       ORDER BY d.day`,
      [days]
    ),
    query(
      `SELECT oi.product_id, pr.name, sum(oi.qty) AS qty, sum(oi.amount) AS amount
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products pr ON pr.id = oi.product_id
       WHERE o.created_at >= now() - ($1||' days')::interval
       GROUP BY oi.product_id, pr.name
       ORDER BY amount DESC NULLS LAST
       LIMIT 10`,
      [days]
    ),
    query(
      `SELECT event, count(*) AS cnt, count(DISTINCT COALESCE(user_id,0)) AS users
       FROM event_log
       WHERE created_at >= now() - ($1||' days')::interval
       GROUP BY event ORDER BY cnt DESC`,
      [days]
    ),
    query(
      `SELECT COALESCE(sum(amount),0) AS amt, count(*) AS cnt
       FROM payments WHERE pay_date >= (now() - ($1||' days')::interval)::date`,
      [days]
    ),
  ]);

  res.json({
    days,
    totals: totals.rows[0],
    payments: recvDaily.rows[0],
    daily: daily.rows,
    topProducts: topProducts.rows,
    funnel: funnel.rows,
  });
}));

module.exports = router;
