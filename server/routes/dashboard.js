// 工作台：指标 + 待办 + 团队拜访动态
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

router.get('/', wrap(async (req, res) => {
  const month = "date_trunc('month', CURRENT_DATE)";
  const [sales, payment, newCust, todoVisits, pendingOrders, expiring, overdue, visits] = await Promise.all([
    query(
      `SELECT COALESCE(SUM(oi.qty*oi.price),0) AS v FROM orders o JOIN order_items oi ON oi.order_id=o.id
       WHERE o.status <> '退货' AND date_trunc('month', o.created_at) = ${month}`
    ),
    query(`SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE date_trunc('month', pay_date) = ${month}`),
    query(`SELECT COUNT(*) AS v FROM customers WHERE date_trunc('month', created_at) = ${month}`),
    query(`SELECT COUNT(*) AS v FROM visits WHERE visit_date = CURRENT_DATE AND status IN ('待打卡','进行中')`),
    query(
      `SELECT o.id, o.order_no, COALESCE(o.customer_name, c.name) AS customer_name, o.status,
              COALESCE((SELECT SUM(oi.qty*oi.price) FROM order_items oi WHERE oi.order_id=o.id),0) AS total
       FROM orders o LEFT JOIN customers c ON c.id=o.customer_id
       WHERE o.status IN ('待审核','待发货') ORDER BY o.created_at DESC LIMIT 5`
    ),
    query(
      `SELECT ct.id, c.name AS customer_name, ct.name AS contract_name, ct.end_date
       FROM contracts ct JOIN customers c ON c.id=ct.customer_id
       WHERE ct.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
       ORDER BY ct.end_date LIMIT 5`
    ),
    query(
      `SELECT r.id, c.name AS customer_name, r.amount, r.due_date
       FROM receivables r JOIN customers c ON c.id=r.customer_id
       WHERE r.due_date < CURRENT_DATE ORDER BY r.due_date LIMIT 5`
    ),
    query(
      `SELECT v.id, v.visit_date, v.content, v.status, u.name AS salesperson_name, c.name AS customer_name
       FROM visits v LEFT JOIN users u ON u.id=v.salesperson_id LEFT JOIN customers c ON c.id=v.customer_id
       ORDER BY v.visit_date DESC, v.id DESC LIMIT 6`
    ),
  ]);

  // 组装待办列表
  const todos = [];
  for (const o of pendingOrders.rows) {
    todos.push({ type: o.status === '待审核' ? '审核' : '发货', text: `订单 ${o.order_no}（${o.customer_name} · ¥${Number(o.total).toLocaleString()}）` });
  }
  for (const c of expiring.rows) {
    const days = Math.round((new Date(c.end_date) - new Date()) / 86400000);
    todos.push({ type: '合同', text: `${c.customer_name} · ${c.contract_name}将于 ${days} 天后到期` });
  }
  for (const r of overdue.rows) {
    todos.push({ type: '回款', text: `${r.customer_name} · 应收 ¥${Number(r.amount).toLocaleString()} 已逾期` });
  }

  res.json({
    tiles: {
      sales: sales.rows[0].v,
      payment: payment.rows[0].v,
      newCust: Number(newCust.rows[0].v),
      todoVisits: Number(todoVisits.rows[0].v),
    },
    todos,
    visits: visits.rows,
  });
}));

module.exports = router;
