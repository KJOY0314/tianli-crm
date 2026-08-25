// 经销合同（仅有效期）
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');

// 列表（带客户名；状态按到期日实时推导）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const r = await query(
    `SELECT ct.*, c.name AS customer_name,
            CASE
              WHEN ct.end_date < CURRENT_DATE THEN '已到期'
              WHEN ct.end_date <= CURRENT_DATE + INTERVAL '30 days' THEN '即将到期'
              ELSE '有效'
            END AS status_calc
     FROM contracts ct JOIN customers c ON c.id = ct.customer_id
     WHERE ($1 = '' OR c.name ILIKE '%'||$1||'%' OR ct.contract_no ILIKE '%'||$1||'%')
     ORDER BY ct.end_date ASC`,
    [q]
  );
  res.json(r.rows);
}));

// 新增
router.post('/', wrap(async (req, res) => {
  const { customer_id, contract_no, name, start_date, end_date } = req.body || {};
  if (!customer_id || !contract_no || !name || !start_date || !end_date) return res.status(400).json({ error: '请填写完整合同信息' });
  const r = await query(
    `INSERT INTO contracts (customer_id, contract_no, name, start_date, end_date) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [customer_id, contract_no, name, start_date, end_date]
  );
  res.json(r.rows[0]);
}));

// 更新
router.put('/:id', wrap(async (req, res) => {
  const { customer_id, contract_no, name, start_date, end_date } = req.body || {};
  const r = await query(
    `UPDATE contracts SET customer_id=$1, contract_no=$2, name=$3, start_date=$4, end_date=$5 WHERE id=$6 RETURNING *`,
    [customer_id, contract_no, name, start_date, end_date, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 删除
router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM contracts WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
