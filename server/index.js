// 醋业销售 CRM 后端入口
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { login, authRequired } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

// 登录（公开）
app.post('/api/login', login);

// 其余接口需登录
app.use('/api', authRequired);

app.get('/api/me', (req, res) => res.json({ user: req.user }));

// 各模块路由
app.use('/api/users', require('./routes/users'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/products', require('./routes/products'));
app.use('/api/contracts', require('./routes/contracts'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/visits', require('./routes/visits'));
app.use('/api/finance', require('./routes/finance'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/dashboard', require('./routes/dashboard'));

// 统一错误处理
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '服务器内部错误：' + (err.message || err) });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('CRM 后端已启动，端口 ' + PORT));
