// 客户账号管理：一个客户账号（登录账号，角色「客户」）可关联一家或多家公司（客商）
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const bcrypt = require('bcryptjs');

// 增删改权限：仅内勤（及老板）
const canManage = u => u && (u.role === '内勤' || u.role === '老板');
function requireManage(req, res, next) {
  if (!canManage(req.user)) return res.status(403).json({ error: '仅内勤有权限管理客户账号' });
  next();
}

// 列表：所有客户账号 + 其关联公司
router.get('/', wrap(async (req, res) => {
  const r = await query(
    `SELECT u.id, u.username, u.name, to_char(u.created_at,'YYYY-MM-DD') AS created_date,
            COALESCE(json_agg(json_build_object('id', c.id, 'name', c.name, 'code', c.code)
                     ORDER BY c.id) FILTER (WHERE c.id IS NOT NULL), '[]') AS companies
     FROM users u
     LEFT JOIN customer_companies cc ON cc.user_id = u.id
     LEFT JOIN customers c ON c.id = cc.customer_id
     WHERE u.role = '客户'
     GROUP BY u.id
     ORDER BY u.id`,
  );
  res.json(r.rows);
}));

// 新建账号 + 关联公司
router.post('/', requireManage, wrap(async (req, res) => {
  const { name, username, password, company_ids } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: '请填写客户名字' });
  if (!username || !password) return res.status(400).json({ error: '请填写登录账号和密码' });
  if (String(password).length < 6) return res.status(400).json({ error: '密码至少 6 位' });
  const ids = [...new Set((Array.isArray(company_ids) ? company_ids : []).map(Number).filter(Boolean))];
  const dupe = await query('SELECT id FROM users WHERE username=$1', [username]);
  if (dupe.rows.length) return res.status(400).json({ error: '该登录账号已被占用，请换一个' });
  if (ids.length) {
    const exists = await query('SELECT id FROM customers WHERE id = ANY($1::int[])', [ids]);
    if (exists.rows.length !== ids.length) return res.status(400).json({ error: '所选公司中存在无效公司' });
    const used = await query('SELECT customer_id FROM customer_companies WHERE customer_id = ANY($1::int[])', [ids]);
    if (used.rows.length) return res.status(400).json({ error: '所选公司已被其它账号关联，请刷新后重试' });
  }
  const hash = bcrypt.hashSync(String(password), 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      "INSERT INTO users (username, password_hash, name, role, data_scope) VALUES ($1,$2,$3,'客户','') RETURNING id",
      [username, hash, name.trim()]
    );
    for (const cid of ids) {
      await client.query('INSERT INTO customer_companies (user_id, customer_id) VALUES ($1,$2)', [r.rows[0].id, cid]);
    }
    await client.query('COMMIT');
    res.json({ id: r.rows[0].id, username, name: name.trim(), created: true });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// 更新：改名 / 重置密码 / 替换关联公司
router.put('/:id', requireManage, wrap(async (req, res) => {
  const u = await query('SELECT * FROM users WHERE id=$1 AND role=$2', [req.params.id, '客户']);
  if (!u.rows.length) return res.status(404).json({ error: '账号不存在' });
  const { name, password, company_ids } = req.body || {};

  const fields = [], params = [];
  if (name !== undefined) {
    fields.push('name=$' + (params.length + 1));
    params.push((name || '').trim() || u.rows[0].name);
  }
  if (password !== undefined && password !== '') {
    if (String(password).length < 6) return res.status(400).json({ error: '密码至少 6 位' });
    fields.push('password_hash=$' + (params.length + 1));
    params.push(bcrypt.hashSync(String(password), 10));
  }
  if (fields.length) {
    params.push(req.params.id);
    await query(`UPDATE users SET ${fields.join(', ')} WHERE id=$${params.length}`, params);
  }
  if (company_ids !== undefined) {
    const ids = [...new Set((Array.isArray(company_ids) ? company_ids : []).map(Number).filter(Boolean))];
    if (ids.length) {
      const exists = await query('SELECT id FROM customers WHERE id = ANY($1::int[])', [ids]);
      if (exists.rows.length !== ids.length) return res.status(400).json({ error: '所选公司中存在无效公司' });
      const used = await query('SELECT customer_id FROM customer_companies WHERE customer_id = ANY($1::int[]) AND user_id <> $2', [ids, req.params.id]);
      if (used.rows.length) return res.status(400).json({ error: '所选公司已被其它账号关联，请刷新后重试' });
    }
    await query('DELETE FROM customer_companies WHERE user_id=$1', [req.params.id]);
    for (const cid of ids) {
      await query('INSERT INTO customer_companies (user_id, customer_id) VALUES ($1,$2)', [req.params.id, cid]);
    }
  }
  const r = await query('SELECT id, username, name FROM users WHERE id=$1', [req.params.id]);
  res.json(r.rows[0]);
}));

// 删除账号（解除与公司的关联，公司保留）
router.delete('/:id', requireManage, wrap(async (req, res) => {
  const u = await query('SELECT id FROM users WHERE id=$1 AND role=$2', [req.params.id, '客户']);
  if (!u.rows.length) return res.status(404).json({ error: '账号不存在' });
  await query('DELETE FROM users WHERE id=$1', [req.params.id]);   // customer_companies 级联解绑
  res.json({ ok: true });
}));

module.exports = router;
