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

// 权限模型：员工（老板/总监/经理/业务员/内勤/仓库）不分职级、全部权限；
// 仅「客户（经销商）」账户受限——只允许经销商端接口（/mall/*）、下单、查自己的订单、读产品目录与试算价格。
app.use('/api', (req, res, next) => {
  if (req.user && req.user.role === '客户') {
    const p = req.path;
    const ok =
      p.startsWith('/mall') ||
      (p === '/me' && req.method === 'GET') ||
      (p === '/products' && req.method === 'GET') ||
      (p === '/pricing/quote' && req.method === 'POST') ||
      (p.startsWith('/orders') && req.method === 'GET') ||
      ((p === '/orders' || p === '/orders/') && req.method === 'POST') ||
      (/^\/orders\/\d+\/(sign|cancel)$/.test(p) && req.method === 'POST');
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
// —— v2 架构新增（B2B 订货）——
app.use('/api/settings', require('./routes/settings'));
app.use('/api/pricing', require('./routes/pricing'));

// 挂载一个路由模块；文件缺失时只告警不崩（便于分阶段上线），正式发布后可改为直接 require
function mount(path, mod) {
  try {
    app.use(path, require(mod));
    console.log('  已挂载 ' + path);
  } catch (e) {
    console.warn('  [跳过] ' + path + ' —— ' + e.message);
  }
}
mount('/api/mall', './routes/mall');                 // 经销商端（小程序/H5）
mount('/api/statements', './routes/statements');     // 对账单
mount('/api/rebates', './routes/rebates');           // 返利政策与台账
mount('/api/aftersales', './routes/aftersales');     // 售后报损
mount('/api/announcements', './routes/announcements'); // 公告
mount('/api/notifications', './routes/notifications'); // 消息

// 统一错误处理（err.status 由业务代码抛出，如 404 订单不存在）
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? '服务器内部错误：' + (err.message || err) : (err.message || '请求失败') });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('CRM 后端已启动，端口 ' + PORT));
