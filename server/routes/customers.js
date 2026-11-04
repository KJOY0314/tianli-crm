// 客户档案
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');
const bcrypt = require('bcryptjs');

// 客户增减管理权限：仅内勤（及老板）可新增/编辑/删除客户、开通账号
const canManage = u => u && (u.role === '内勤' || u.role === '老板');
function requireManage(req, res, next) {
  if (!canManage(req.user)) return res.status(403).json({ error: '仅内勤有权限增删客户档案' });
  next();
}

// 列表（支持搜索；员工不分职级，全部可看）
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const r = await query(
    `SELECT c.id, c.name, c.code, c.ctype, c.tag, c.address, c.contact, c.phone, c.status,
            c.brand_scale, c.accumulated, c.receivable,
            u.name AS salesperson_name, lu.username AS login_username, lu.name AS account_name
     FROM customers c LEFT JOIN users u ON u.id = c.salesperson_id
     LEFT JOIN customer_companies cc ON cc.customer_id = c.id
     LEFT JOIN users lu ON lu.id = cc.user_id
     WHERE ($1 = '' OR c.name ILIKE '%'||$1||'%' OR c.contact ILIKE '%'||$1||'%' OR c.phone ILIKE '%'||$1||'%')
     ORDER BY c.id`,
    [q]
  );
  res.json(r.rows);
}));

// 详情（含资质附件、订单、回款、拜访）
router.get('/:id', wrap(async (req, res) => {
  const c = await query(
    `SELECT c.*, u.name AS salesperson_name, lu.username AS login_username, lu.name AS account_name
     FROM customers c LEFT JOIN users u ON u.id=c.salesperson_id
     LEFT JOIN customer_companies cc ON cc.customer_id = c.id
     LEFT JOIN users lu ON lu.id = cc.user_id
     WHERE c.id=$1`,
    [req.params.id]
  );
  if (c.rows.length === 0) return res.status(404).json({ error: '客户不存在' });
  const [files, orders, payments, visits] = await Promise.all([
    query('SELECT * FROM customer_files WHERE customer_id=$1 ORDER BY id', [req.params.id]),
    query(
      `SELECT o.id, o.order_no, o.status, to_char(o.created_at,'YYYY-MM-DD') AS order_date,
              COALESCE((SELECT SUM(oi.qty*oi.price) FROM order_items oi WHERE oi.order_id=o.id),0) AS total
       FROM orders o WHERE o.customer_id=$1 ORDER BY o.created_at DESC`,
      [req.params.id]
    ),
    query('SELECT * FROM payments WHERE customer_id=$1 ORDER BY pay_date DESC', [req.params.id]),
    query(
      `SELECT v.id, v.visit_date, v.content, v.status, u.name AS salesperson_name
       FROM visits v LEFT JOIN users u ON u.id=v.salesperson_id WHERE v.customer_id=$1 ORDER BY v.visit_date DESC`,
      [req.params.id]
    ),
  ]);
  res.json({ ...c.rows[0], files: files.rows, orders: orders.rows, payments: payments.rows, visits: visits.rows });
}));

// 新增
router.post('/', requireManage, wrap(async (req, res) => {
  const { name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale } = req.body || {};
  if (!name) return res.status(400).json({ error: '客户名称不能为空' });
  const r = await query(
    `INSERT INTO customers (name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [name, ctype || '经销商', tag || '流通', address || '', contact || '', phone || '', salesperson_id || null, status || '合作中', brand_scale || '']
  );
  res.json(r.rows[0]);
}));

// 更新
router.put('/:id', requireManage, wrap(async (req, res) => {
  const { name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale } = req.body || {};
  const r = await query(
    `UPDATE customers SET name=$1, ctype=$2, tag=$3, address=$4, contact=$5, phone=$6, salesperson_id=$7, status=$8, brand_scale=$9
     WHERE id=$10 RETURNING *`,
    [name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 删除（解除与登录账号的关联；若该账号已无其它公司则一并删除账号，避免孤儿账号）
router.delete('/:id', requireManage, wrap(async (req, res) => {
  const cc = await query('SELECT user_id FROM customer_companies WHERE customer_id=$1', [req.params.id]);
  await query('DELETE FROM customers WHERE id=$1', [req.params.id]);
  if (cc.rows.length) {
    const uid = cc.rows[0].user_id;
    const rest = await query('SELECT count(*)::int AS n FROM customer_companies WHERE user_id=$1', [uid]);
    if (rest.rows[0].n === 0) await query('DELETE FROM users WHERE id=$1', [uid]);
  }
  res.json({ ok: true });
}));

// 开通 / 重置客户登录账号（角色固定「客户」，自动关联本客户档案；老入口保留，多公司走 /api/accounts）
router.post('/:id/account', requireManage, wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: '请填写登录账号和密码' });
  const c = await query('SELECT * FROM customers WHERE id=$1', [req.params.id]);
  if (c.rows.length === 0) return res.status(404).json({ error: '客户不存在' });
  const cust = c.rows[0];
  const hash = bcrypt.hashSync(password, 10);
  const link = await query('SELECT user_id FROM customer_companies WHERE customer_id=$1', [cust.id]);
  if (link.rows.length) {
    // 已有账号：重置密码（账号名锁定，仅改密码）
    await query('UPDATE users SET password_hash=$1, name=$2 WHERE id=$3', [hash, cust.name, link.rows[0].user_id]);
    return res.json({ user_id: link.rows[0].user_id, username, created: false });
  }
  const dupe = await query('SELECT id FROM users WHERE username=$1', [username]);
  if (dupe.rows.length) return res.status(400).json({ error: '该登录账号已被占用，请换一个' });
  const r = await query(
    "INSERT INTO users (username, password_hash, name, role, data_scope) VALUES ($1,$2,$3,'客户','') RETURNING id",
    [username, hash, cust.name]
  );
  await query('INSERT INTO customer_companies (user_id, customer_id) VALUES ($1,$2)', [r.rows[0].id, cust.id]);
  res.json({ user_id: r.rows[0].id, username, created: true });
}));

module.exports = router;
