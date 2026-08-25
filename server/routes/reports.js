// 报表：由订单/回款/客户聚合生成
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

// 业务员本月销售额
router.get('/salesperson', wrap(async (req, res) => {
  const r = await query(
    `SELECT u.name AS name, COALESCE(SUM(oi.qty*oi.price),0) AS amount
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     JOIN users u ON u.id = o.salesperson_id
     WHERE o.status <> '退货' AND date_trunc('month', o.order_date) = date_trunc('month', CURRENT_DATE)
     GROUP BY u.name ORDER BY amount DESC`
  );
  res.json(r.rows);
}));

// 应收账款账龄分析
router.get('/aging', wrap(async (req, res) => {
  const r = await query(
    `SELECT
       CASE
         WHEN r.due_date IS NULL OR r.due_date >= CURRENT_DATE THEN '0-30天'
         WHEN r.due_date >= CURRENT_DATE - INTERVAL '30 days' THEN '31-60天'
         ELSE '60天以上'
       END AS bucket,
       COUNT(*) AS cnt, COALESCE(SUM(r.amount),0) AS amount
     FROM receivables r
     GROUP BY bucket`
  );
  res.json(r.rows);
}));

// 产品销量占比
router.get('/share', wrap(async (req, res) => {
  const r = await query(
    `SELECT p.name, COALESCE(SUM(oi.qty),0) AS qty
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     JOIN orders o ON o.id = oi.order_id
     WHERE o.status <> '退货'
     GROUP BY p.name ORDER BY qty DESC`
  );
  res.json(r.rows);
}));

// 近 6 个月销售额趋势
router.get('/trend', wrap(async (req, res) => {
  const r = await query(
    `SELECT to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS month,
            COALESCE(SUM(oi.qty*oi.price),0) AS amount
     FROM orders o JOIN order_items oi ON oi.order_id = o.id
     WHERE o.status <> '退货'
       AND o.order_date >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
     GROUP BY 1 ORDER BY 1`
  );
  res.json(r.rows);
}));

module.exports = router;
