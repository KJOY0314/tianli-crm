// 醋业销售 CRM 后端入口
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const { login, authRequired, logout, changePassword } = require('./auth');
const { query, wrap } = require('./db');

const app = express();
app.set('trust proxy', 1);

const CORS_ORIGINS = (process.env.CORS_ORIGINS ||
  'https://tianlidl.cn,http://47.94.5.75,http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    return cb(null, CORS_ORIGINS.includes(origin));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  maxAge: 600,
}));
app.use(express.json({ limit: '25mb' }));

// 每个请求一个 request_id，便于把审计日志和访问日志对上。
app.use((req, res, next) => {
  req.requestId = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
});

// 登录（公开）
app.post('/api/login', login);

// 手机号 + 短信验证码登录（公开，短信登录与自助注册）
app.use('/api/auth/sms', require('./routes/auth_sms'));

// 上传文件签名校验（供 Nginx auth_request 调用，公开但只验签名）
app.use('/api/files', require('./routes/files'));

// 企业邀请：预览公开；接受时可选登录（已登录绑定 / 未登录创建账号）
app.use('/api/invitations', require('./routes/invitations'));

// 其余接口需登录
app.use('/api', authRequired);
app.use('/photo-inbox', express.static(process.env.PHOTO_DIR || path.join(__dirname, '..', 'photo-inbox'), { maxAge: '1h', fallthrough: true }));
app.use('/api/photo-tool', require('./routes/photo_tool'));

// 给 API 响应里的敏感上传路径加短时签名；图片/凭证由 Nginx auth_request 校验 token。
app.use('/api', (req, res, next) => {
  const { deepSign } = require('./lib/fileToken');
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      if (req.user) body = deepSign(body, req.user.id);
    } catch (e) {
      console.error('[file-token] sign response failed:', e.message);
    }
    return originalJson(body);
  };
  next();
});

// 退出登录 / 修改密码（都需要当前 token；改密后旧 token 全部失效）
app.post('/api/auth/logout', wrap(logout));
app.post('/api/auth/change-password', wrap(changePassword));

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
      (/^\/orders\/\d+\/(sign|cancel)$/.test(p) && req.method === 'POST') ||
      p.startsWith('/orgs');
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
app.use('/api/orgs', require('./routes/orgs'));
app.use('/api/users', require('./routes/users'));
app.use('/api/customers', require('./lib/respCache')({ ttl: 15000 }), require('./routes/customers'));
app.use('/api/accounts', require('./lib/respCache')({ ttl: 15000 }), require('./routes/accounts'));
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
app.use('/api/import/erp', require('./routes/import_erp'));
// —— v9 行为事件与数据分析 ——
app.use('/api', require('./routes/analytics'));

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
