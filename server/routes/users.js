// 系统管理：用户与角色
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query, wrap } = require('../db');

// 用户列表
router.get('/', wrap(async (req, res) => {
  const r = await query('SELECT id, username, name, role, data_scope, active FROM users ORDER BY id');
  res.json(r.rows);
}));

// 新增用户
router.post('/', wrap(async (req, res) => {
  const { username, password, name, role, data_scope } = req.body || {};
  if (!username || !password || !name || !role) return res.status(400).json({ error: '账号、密码、姓名、角色为必填' });
  const hash = bcrypt.hashSync(password, 10);
  const r = await query(
    'INSERT INTO users (username, password_hash, name, role, data_scope) VALUES ($1,$2,$3,$4,$5) RETURNING id, username, name, role, data_scope, active',
    [username, hash, name, role, data_scope || '']
  );
  res.json(r.rows[0]);
}));

// 更新用户（姓名/角色/数据范围/启用，密码可选）
router.put('/:id', wrap(async (req, res) => {
  const cur = await query('SELECT * FROM users WHERE id=$1', [req.params.id]);
  if (cur.rows.length === 0) return res.status(404).json({ error: '用户不存在' });
  const c = cur.rows[0];
  const name = req.body.name !== undefined ? req.body.name : c.name;
  const role = req.body.role !== undefined ? req.body.role : c.role;
  const scope = req.body.data_scope !== undefined ? req.body.data_scope : c.data_scope;
  const active = req.body.active !== undefined ? req.body.active : c.active;
  const hash = req.body.password ? bcrypt.hashSync(req.body.password, 10) : c.password_hash;
  const r = await query(
    'UPDATE users SET name=$1, role=$2, data_scope=$3, active=$4, password_hash=$5 WHERE id=$6 RETURNING id, username, name, role, data_scope, active',
    [name, role, scope, active, hash, req.params.id]
  );
  res.json(r.rows[0]);
}));

// 删除用户
router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM users WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// 角色-权限说明（静态）
router.get('/permissions', wrap(async (req, res) => {
  res.json([
    { role: '老板',   modules: '全部模块', scope: '全公司' },
    { role: '管理层', modules: '全部模块', scope: '全公司' },
    { role: '财务',   modules: '全部模块', scope: '全公司' },
    { role: '内勤',   modules: '全部模块', scope: '全公司' },
    { role: '业务员', modules: '全部模块', scope: '全公司' },
    { role: '客户',   modules: '仅下单 / 我的订单', scope: '仅自己' },
  ]);
}));

module.exports = router;
