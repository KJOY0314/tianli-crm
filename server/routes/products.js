// 产品 SKU 与价格
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

// 列表（支持搜索；附「可售数量 = 库存 − 安全库存」，无库存行为 null）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const r = await query(
    `SELECT p.*, (s.quantity - s.safety_stock) AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE ($1 = '' OR p.name ILIKE '%'||$1||'%' OR p.sku ILIKE '%'||$1||'%')
     ORDER BY p.id`,
    [q]
  );
  res.json(r.rows);
}));

// 新增
router.post('/', wrap(async (req, res) => {
  const { sku, name, category, spec, packing, dist_price, retail_price, status } = req.body || {};
  if (!sku || !name) return res.status(400).json({ error: '存货编码和产品名称不能为空' });
  const r = await query(
    `INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [sku, name, category || '醋类', spec || '', packing || '', dist_price || 0, retail_price || 0, status || '在售']
  );
  res.json(r.rows[0]);
}));

// 更新
router.put('/:id', wrap(async (req, res) => {
  const { sku, name, category, spec, packing, dist_price, retail_price, status } = req.body || {};
  const r = await query(
    `UPDATE products SET sku=$1, name=$2, category=$3, spec=$4, packing=$5, dist_price=$6, retail_price=$7, status=$8
     WHERE id=$9 RETURNING *`,
    [sku, name, category, spec, packing, dist_price, retail_price, status, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 删除
router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM products WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
