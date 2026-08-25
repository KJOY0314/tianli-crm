// 数据库连接池（PostgreSQL）
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE || 'crm',
  user: process.env.PGUSER || 'crm',
  password: process.env.PGPASSWORD || 'crm123456'
});

// 统一查询助手：出错抛出，由路由层捕获
const query = (text, params) => pool.query(text, params);

// 异步路由包装：捕获 async 错误交给错误中间件
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { pool, query, wrap };
