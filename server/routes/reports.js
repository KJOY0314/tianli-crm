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
     WHERE o.status <> '退货' AND date_trunc('month', o.created_at) = date_trunc('month', CURRENT_DATE)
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
    `SELECT to_char(date_trunc('month', o.created_at), 'YYYY-MM') AS month,
            COALESCE(SUM(oi.qty*oi.price),0) AS amount
     FROM orders o JOIN order_items oi ON oi.order_id = o.id
     WHERE o.status <> '退货'
       AND o.created_at >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
     GROUP BY 1 ORDER BY 1`
  );
  res.json(r.rows);
}));

// ---------------- 以下为 PC 后台补充报表（只读 SQL 聚合） ----------------
// 说明：from/to 缺省为「本月 1 日 ~ 本月最后一天」，由 SQL 侧兜底，避免时区误差。
// 订单口径统一排除 已取消 / 退货 / 已驳回，金额取 order_items.qty*price（与现有报表一致）。

const NOT_SALES = `o.status NOT IN ('已取消','退货','已驳回')`;
// 统一的时间区间占位符：$n = from（可空）、$n+1 = to（可空，含当天）
const RANGE = (fromParam, toParam) => `o.created_at >= COALESCE($${fromParam}::date, date_trunc('month', CURRENT_DATE)::date)
       AND o.created_at < COALESCE($${toParam}::date, (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::date) + INTERVAL '1 day'`;

// 分析维度：按产品
router.get('/sales-by-product', wrap(async (req, res) => {
  const r = await query(
    `SELECT p.id AS product_id, p.sku, p.name, p.category, p.unit, p.spec,
            COALESCE(SUM(oi.qty),0) AS qty,
            COALESCE(SUM(oi.qty * oi.price),0) AS amount,
            COALESCE(SUM(oi.gift),0) AS gift_qty
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN products p ON p.id = oi.product_id
     WHERE ${NOT_SALES} AND ${RANGE(1, 2)}
     GROUP BY p.id, p.sku, p.name, p.category, p.unit, p.spec
     ORDER BY amount DESC`,
    [req.query.from || null, req.query.to || null]
  );
  res.json(r.rows);
}));

// 分析维度：按客户（订单数 / 金额 / 回款分别聚合，避免多表 JOIN 相乘）
router.get('/sales-by-customer', wrap(async (req, res) => {
  const r = await query(
    `WITH ord AS (
       SELECT o.customer_id, COUNT(DISTINCT o.id) AS order_count,
              COALESCE(SUM(oi.qty * oi.price),0) AS amount
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE ${NOT_SALES} AND ${RANGE(1, 2)}
       GROUP BY o.customer_id
     ), pay AS (
       SELECT customer_id, COALESCE(SUM(amount),0) AS paid
       FROM payments
       WHERE pay_date >= COALESCE($1::date, date_trunc('month', CURRENT_DATE)::date)
         AND pay_date < COALESCE($2::date, (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::date) + INTERVAL '1 day'
       GROUP BY customer_id
     )
     SELECT COALESCE(ord.customer_id, pay.customer_id) AS customer_id,
            c.name AS customer_name, c.tag,
            COALESCE(ord.order_count,0) AS order_count,
            COALESCE(ord.amount,0) AS amount,
            COALESCE(pay.paid,0) AS paid
     FROM ord FULL JOIN pay ON pay.customer_id = ord.customer_id
     LEFT JOIN customers c ON c.id = COALESCE(ord.customer_id, pay.customer_id)
     ORDER BY amount DESC`,
    [req.query.from || null, req.query.to || null]
  );
  res.json(r.rows);
}));

// 分析维度：按业务员
router.get('/sales-by-salesperson', wrap(async (req, res) => {
  const r = await query(
    `SELECT o.salesperson_id, COALESCE(u.name,'未分配') AS name,
            COUNT(DISTINCT o.id) AS order_count,
            COUNT(DISTINCT o.customer_id) AS customer_count,
            COALESCE(SUM(oi.qty),0) AS qty,
            COALESCE(SUM(oi.qty * oi.price),0) AS amount
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN users u ON u.id = o.salesperson_id
     WHERE ${NOT_SALES} AND ${RANGE(1, 2)}
     GROUP BY o.salesperson_id, u.name
     ORDER BY amount DESC`,
    [req.query.from || null, req.query.to || null]
  );
  res.json(r.rows);
}));

// 12 个月走势（year 缺省今年）：用 generate_series 补零，前端直接画柱状图
router.get('/monthly', wrap(async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const r = await query(
    `WITH months AS (
       SELECT generate_series(make_date($1::int,1,1), make_date($1::int,12,1), INTERVAL '1 month')::date AS m
     ), agg AS (
       SELECT date_trunc('month', o.created_at)::date AS m,
              COUNT(DISTINCT o.id) AS order_count,
              COALESCE(SUM(oi.qty * oi.price),0) AS amount
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE ${NOT_SALES} AND o.created_at >= make_date($1::int,1,1)
         AND o.created_at < make_date($1::int,12,31) + INTERVAL '1 day'
       GROUP BY 1
     )
     SELECT to_char(months.m,'YYYY-MM') AS month,
            COALESCE(agg.order_count,0) AS order_count,
            COALESCE(agg.amount,0) AS amount
     FROM months LEFT JOIN agg ON agg.m = months.m
     ORDER BY months.m`,
    [year]
  );
  res.json({ year, items: r.rows });
}));

// 应收账龄（按客户）：未结应收分 4 档 + 已回款 + 最长逾期天数
// 注意：GET /aging 已有历史接口（返回按档汇总，前端 report.js 在用），这里新增独立路径，不改老接口。
router.get('/aging-by-customer', wrap(async (req, res) => {
  const r = await query(
    `WITH rec AS (
       SELECT customer_id,
              COALESCE(SUM(amount),0) AS open_amount,
              COALESCE(SUM(amount) FILTER (WHERE due_date IS NULL OR CURRENT_DATE - due_date <= 30),0) AS b0_30,
              COALESCE(SUM(amount) FILTER (WHERE due_date IS NOT NULL AND CURRENT_DATE - due_date BETWEEN 31 AND 60),0) AS b31_60,
              COALESCE(SUM(amount) FILTER (WHERE due_date IS NOT NULL AND CURRENT_DATE - due_date BETWEEN 61 AND 90),0) AS b61_90,
              COALESCE(SUM(amount) FILTER (WHERE due_date IS NOT NULL AND CURRENT_DATE - due_date > 90),0) AS b90p,
              COALESCE(MAX(GREATEST(CURRENT_DATE - due_date, 0)),0) AS max_overdue_days
       FROM receivables
       WHERE COALESCE(status,'') NOT IN ('已结清','已核销') AND amount > 0
       GROUP BY customer_id
     ), pay AS (
       SELECT customer_id, COALESCE(SUM(amount),0) AS received
       FROM payments GROUP BY customer_id
     )
     SELECT c.id AS customer_id, c.name AS customer_name, c.level, c.settle_mode,
            COALESCE(rec.open_amount,0) AS open_amount,
            COALESCE(rec.b0_30,0) AS b0_30,
            COALESCE(rec.b31_60,0) AS b31_60,
            COALESCE(rec.b61_90,0) AS b61_90,
            COALESCE(rec.b90p,0) AS b90p,
            COALESCE(rec.max_overdue_days,0) AS max_overdue_days,
            COALESCE(pay.received,0) AS received
     FROM customers c
     LEFT JOIN rec ON rec.customer_id = c.id
     LEFT JOIN pay ON pay.customer_id = c.id
     WHERE rec.customer_id IS NOT NULL OR pay.customer_id IS NOT NULL
     ORDER BY b90p DESC, b61_90 DESC, open_amount DESC`
  );
  res.json(r.rows);
}));

// 礼盒类动销（按月）：products.cat_code='gift' 或 category='礼盒'
router.get('/gift-sales', wrap(async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const r = await query(
    `WITH months AS (
       SELECT generate_series(make_date($1::int,1,1), make_date($1::int,12,1), INTERVAL '1 month')::date AS m
     ), agg AS (
       SELECT date_trunc('month', o.created_at)::date AS m,
              COALESCE(SUM(oi.qty),0) AS qty,
              COALESCE(SUM(oi.qty * oi.price),0) AS amount
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       JOIN products p ON p.id = oi.product_id
       WHERE ${NOT_SALES} AND o.created_at >= make_date($1::int,1,1)
         AND o.created_at < make_date($1::int,12,31) + INTERVAL '1 day'
         AND (p.cat_code = 'gift' OR p.category = '礼盒')
       GROUP BY 1
     )
     SELECT to_char(months.m,'YYYY-MM') AS month,
            COALESCE(agg.qty,0) AS qty,
            COALESCE(agg.amount,0) AS amount
     FROM months LEFT JOIN agg ON agg.m = months.m
     ORDER BY months.m`,
    [year]
  );
  res.json({ year, items: r.rows });
}));

// 授信总览：额度 / 已用 / 可用 / 锁单 / 最长逾期天数
router.get('/credit-overview', wrap(async (req, res) => {
  const r = await query(
    `SELECT c.id AS customer_id, c.name AS customer_name, c.level, c.settle_mode,
            c.credit_limit, c.credit_used,
            c.credit_limit - c.credit_used AS credit_left,
            c.credit_days, c.order_locked, c.rebate_group,
            COALESCE((SELECT MAX(GREATEST(CURRENT_DATE - r.due_date, 0))
                        FROM receivables r
                       WHERE r.customer_id = c.id
                         AND r.due_date IS NOT NULL
                         AND COALESCE(r.status,'') NOT IN ('已结清','已核销')),0) AS max_overdue_days,
            COALESCE((SELECT SUM(r.amount) FROM receivables r
                       WHERE r.customer_id = c.id
                         AND COALESCE(r.status,'') NOT IN ('已结清','已核销')),0) AS open_amount
     FROM customers c
     ORDER BY c.credit_used DESC, c.credit_limit DESC`
  );
  res.json(r.rows);
}));

// 库存总览：按品类统计 SKU 数 / 总量 / 预警数 / 库存金额（按批发价估）
router.get('/stock-summary', wrap(async (req, res) => {
  const r = await query(
    `SELECT COALESCE(NULLIF(p.category,''),'未分类') AS category,
            COUNT(*)::int AS sku_count,
            COALESCE(SUM(COALESCE(s.quantity,0)),0) AS qty,
            COALESCE(SUM(COALESCE(s.quantity,0) * p.dist_price),0) AS stock_value,
            COUNT(*) FILTER (
              WHERE COALESCE(s.quantity,0) <= COALESCE(s.safety_stock,0)
                 OR (COALESCE(p.stock_alert,0) > 0 AND COALESCE(s.quantity,0) <= p.stock_alert)
            )::int AS alert_count
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE COALESCE(p.status,'在售') = '在售'
     GROUP BY 1
     ORDER BY qty DESC`
  );
  res.json(r.rows);
}));

module.exports = router;
