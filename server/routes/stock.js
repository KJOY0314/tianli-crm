// 库存模块：每日早间从 ERP 导入，白天下单自动扣减，晚间导出回传 ERP
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

// 列表（含产品信息 + 可售数量 = 库存 − 安全库存）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const r = await query(
    `SELECT s.id, s.product_id, s.quantity, s.initial_qty, s.safety_stock,
            (s.quantity - s.safety_stock) AS available, s.updated_at,
            p.sku, p.name, p.category, p.spec
     FROM stock s JOIN products p ON p.id = s.product_id
     WHERE ($1 = '' OR p.name ILIKE '%'||$1||'%' OR p.sku ILIKE '%'||$1||'%')
     ORDER BY p.sku`,
    [q]
  );
  res.json(r.rows);
}));

// 手动调整库存 / 安全库存
router.put('/:id', wrap(async (req, res) => {
  const { quantity, safety_stock } = req.body || {};
  const r = await query(
    `UPDATE stock SET quantity=$1, safety_stock=$2, updated_at=now() WHERE id=$3 RETURNING *`,
    [Number(quantity) || 0, Number(safety_stock) || 0, req.params.id]
  );
  res.json(r.rows[0]);
}));

module.exports = router;
