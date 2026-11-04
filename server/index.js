// 醋业销售 CRM 后端入口
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { login, authRequired } = require('./auth');
const { query, wrap } = require('./db');

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' }));

// 登录（公开）
app.post('/api/login', login);

// 其余接口需登录
app.use('/api', authRequired);

// 权限模型：员工（老板/总监/经理/业务员/内勤）不分职级、全部权限；
// 仅「客户」账户受限——只允许下单、查自己的订单、读产品目录，其余一律禁止。
app.use('/api', (req, res, next) => {
  if (req.user && req.user.role === '客户') {
    const ok =
      (req.path === '/products' && req.method === 'GET') ||
      (req.path === '/me' && req.method === 'GET') ||
      (req.path.startsWith('/orders') && (req.method === 'GET' || req.method === 'POST'));
    if (!ok) return res.status(403).json({ error: '客户账户仅可下单，无此权限' });
  }
  next();
});

// 当前用户信息；客户账户额外带出其所关联的公司（下单时选公司用）
app.get('/api/me', wrap(async (req, res) => {
  let companies = [];
  if (req.user.role === '客户') {
    const r = await query(
      `SELECT c.id, c.name, c.code
       FROM customer_companies cc JOIN customers c ON c.id = cc.customer_id
       WHERE cc.user_id = $1 ORDER BY c.id`,
      [req.user.id]
    );
    companies = r.rows;
  }
  res.json({ user: req.user, companies });
}));

// 各模块路由
app.use('/api/users', require('./routes/users'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/products', require('./routes/products'));
app.use('/api/contracts', require('./routes/contracts'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/stock', require('./routes/stock'));
app.use('/api/visits', require('./routes/visits'));
app.use('/api/finance', require('./routes/finance'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/import', require('./routes/import'));

// 统一错误处理
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '服务器内部错误：' + (err.message || err) });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('CRM 后端已启动，端口 ' + PORT));
