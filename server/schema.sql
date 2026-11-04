-- ============================================================
-- 醋业销售 CRM 数据库结构 + 初始数据
-- 环境：PostgreSQL 18
-- 说明：DROP 语句用于重复执行时重置；生产部署后不应再重复跑。
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- 清理（按依赖顺序） ----------
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS customer_files CASCADE;
DROP TABLE IF EXISTS contracts CASCADE;
DROP TABLE IF EXISTS visits CASCADE;
DROP TABLE IF EXISTS punches CASCADE;
DROP TABLE IF EXISTS receivables CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS rebates CASCADE;
DROP TABLE IF EXISTS damage_compensations CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS stock CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ============================================================
-- 用户与角色
-- ============================================================
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,                 -- 老板/管理层/财务/内勤/业务员/客户
  data_scope TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 客户
-- ============================================================
CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  ctype TEXT NOT NULL DEFAULT '经销商',     -- 经销商/二级分销商
  tag TEXT NOT NULL DEFAULT '流通',         -- 流通/直供KA/餐饮/团购/终端/线上/工业加工
  address TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  salesperson_id INT REFERENCES users(id),
  code TEXT,                                          -- 客商编码（统一社会信用代码，导入/查重用）
  status TEXT NOT NULL DEFAULT '合作中',     -- 合作中/潜在/暂停
  brand_scale TEXT NOT NULL DEFAULT '',
  accumulated NUMERIC(14,2) NOT NULL DEFAULT 0,   -- 累计成交（万元）
  receivable NUMERIC(14,2) NOT NULL DEFAULT 0,    -- 应收账款（万元）
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 客户账号 ↔ 公司（客商）关联：一个账号可挂多家公司，一家公司只归属一个账号
CREATE TABLE customer_companies (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  customer_id INT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE customer_files (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  fname TEXT NOT NULL DEFAULT '',
  ftype TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '已归档',
  note TEXT NOT NULL DEFAULT ''
);

-- ============================================================
-- 产品 SKU 与价格
-- ============================================================
CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '醋类',     -- 醋类/饮品类
  spec TEXT NOT NULL DEFAULT '',
  packing TEXT NOT NULL DEFAULT '',
  dist_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  retail_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT '在售',       -- 在售/下架
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 库存（每日早间从 ERP 导入，白天下单扣减，晚间导出回传）
-- ============================================================
CREATE TABLE stock (
  id SERIAL PRIMARY KEY,
  product_id INT NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0,     -- 当前库存（导入后随订单增减）
  initial_qty NUMERIC(12,2) NOT NULL DEFAULT 0,  -- 当日早间导入的初始库存
  safety_stock NUMERIC(12,2) NOT NULL DEFAULT 0, -- 安全库存（冗余量，应急发货用，不对客户展示）
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 经销合同（仅有效期）
-- ============================================================
CREATE TABLE contracts (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  contract_no TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT '有效'
);

-- ============================================================
-- 订单（下单即扣库存）+ 明细
-- ============================================================
CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  order_no TEXT UNIQUE NOT NULL,
  customer_id INT REFERENCES customers(id),          -- 可空：客户自助下单时无对应客户档案
  customer_name TEXT NOT NULL DEFAULT '',             -- 下单人姓名（=当前账户）
  ship_date DATE,                                      -- 预期发货时间（客户自选）
  salesperson_id INT REFERENCES users(id),             -- 保留：内部下单 / 历史数据
  created_by INT REFERENCES users(id),                 -- 下单人（客户自助下单=客户账号；用于客户只看自己的订单）
  pay_voucher TEXT NOT NULL DEFAULT '',                -- 支付凭证图片路径（/uploads/...）
  remark TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '待审核',               -- 待审核/待发货/已发货
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()        -- 下单时间
);

CREATE TABLE order_items (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INT NOT NULL REFERENCES products(id),
  unit TEXT NOT NULL DEFAULT '箱',
  qty INT NOT NULL DEFAULT 0,
  price NUMERIC(12,2) NOT NULL DEFAULT 0,    -- 含税单价
  gift INT NOT NULL DEFAULT 0,
  remark TEXT NOT NULL DEFAULT ''
);

-- ============================================================
-- 渠道动销：拜访 + 定位打卡
-- ============================================================
CREATE TABLE visits (
  id SERIAL PRIMARY KEY,
  salesperson_id INT REFERENCES users(id),
  customer_id INT REFERENCES customers(id),
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  vtime TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  display TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  photos TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '待打卡'
);

CREATE TABLE punches (
  id SERIAL PRIMARY KEY,
  salesperson_id INT REFERENCES users(id),
  customer_id INT REFERENCES customers(id),
  customer_name TEXT NOT NULL DEFAULT '',  -- 手动填写的拜访客户名称
  punch_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  lat TEXT NOT NULL DEFAULT '',
  lng TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',       -- 位置描述（水印/记录用，GPS 或手动填写）
  photos TEXT NOT NULL DEFAULT '',   -- 现场照片（逗号分隔 /uploads/... 路径）
  note TEXT NOT NULL DEFAULT ''      -- 打卡备注
);

-- ============================================================
-- 财务：应收 / 回款 / 返利 / 破损补偿
-- ============================================================
CREATE TABLE receivables (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  credit_days TEXT NOT NULL DEFAULT '30天',
  due_date DATE,
  status TEXT NOT NULL DEFAULT '正常'
);

CREATE TABLE payments (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  order_id INT REFERENCES orders(id),
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT '银行转账',
  pay_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE rebates (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  quarter TEXT NOT NULL DEFAULT '',
  target NUMERIC(14,2) NOT NULL DEFAULT 0,
  achieved NUMERIC(14,2) NOT NULL DEFAULT 0,
  rebate_amount NUMERIC(14,2) NOT NULL DEFAULT 0
);

CREATE TABLE damage_compensations (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  quarter TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '箱',
  qty INT NOT NULL DEFAULT 0,
  remark TEXT NOT NULL DEFAULT ''
);

-- ============================================================
-- 初始数据（密码统一为 123456）
-- ============================================================

-- 用户
INSERT INTO users (username, password_hash, name, role, data_scope) VALUES
 ('boss',  crypt('123456', gen_salt('bf')), '老板',   '老板',     '全公司'),
 ('chen',  crypt('123456', gen_salt('bf')), '陈总',   '销售总监', '全公司'),
 ('liu',   crypt('123456', gen_salt('bf')), '刘经理', '销售经理', '本团队'),
 ('zhang', crypt('123456', gen_salt('bf')), '张三',   '业务员',   '自己名下客户'),
 ('li',    crypt('123456', gen_salt('bf')), '李四',   '业务员',   '自己名下客户'),
 ('wang',  crypt('123456', gen_salt('bf')), '王五',   '业务员',   '自己名下客户'),
 ('zhao',  crypt('123456', gen_salt('bf')), '赵六',   '业务员',   '自己名下客户'),
 ('zhou',  crypt('123456', gen_salt('bf')), '小周',   '销售内勤', '订单/财务事务');

-- 产品
INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status) VALUES
 ('0101010047', '老陈醋 500ml',  '醋类',  '500ml 瓶', '12 瓶/箱', 96.00,  112.00, '在售'),
 ('0101010114', '老陈醋 1L',     '醋类',  '1L 瓶',    '12 瓶/箱', 150.00, 176.00, '在售'),
 ('0101010229', '米醋 500ml',    '醋类',  '500ml 瓶', '12 瓶/箱', 78.00,  92.00,  '在售'),
 ('0101010112', '袋装 300ml',    '醋类',  '300ml 袋', '20 袋/箱', 45.00,  54.00,  '在售'),
 ('0101020014', '果醋饮品 330ml','饮品类','330ml 瓶', '24 瓶/箱', 88.00,  104.00, '在售'),
 ('0101010227', '米醋 2L 桶装',  '醋类',  '2L 桶',    '6 桶/箱',  120.00, 140.00, '下架');

-- 客户
INSERT INTO customers (name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale, accumulated, receivable) VALUES
 ('华北总经销 王建国', '经销商',   '流通',   '北京市朝阳区XX路88号',   '王建国', '138-0000-0000', (SELECT id FROM users WHERE username='zhang'), '合作中', '老陈醋系列 · 年采购约 300 万元', 1280, 46.20),
 ('华东分销 李伟',     '二级分销商','流通',   '上海市闵行区XX路12号',   '李伟',   '139-0000-0000', (SELECT id FROM users WHERE username='zhang'), '合作中', '', 0, 0),
 ('永辉超市(华北)',    '经销商',   '直供KA', '北京市海淀区XX购物中心',  '采购部', '010-88888888', (SELECT id FROM users WHERE username='li'),    '合作中', '', 0, 0),
 ('海底捞(华北区)',    '经销商',   '餐饮',   '北京市东城区XX门店',      '供应链', '136-0000-0000', (SELECT id FROM users WHERE username='li'),    '合作中', '', 0, 0),
 ('机关团购中心',      '二级分销商','团购',   '天津市和平区XX路',       '刘主任', '135-0000-0000', (SELECT id FROM users WHERE username='wang'),  '潜在',   '', 0, 0),
 ('家乐福(华东)',      '经销商',   '直供KA', '上海市浦东新区XX店',      '采购部', '021-88888888', (SELECT id FROM users WHERE username='zhao'),  '暂停',   '', 0, 0);

-- 客户资质附件
INSERT INTO customer_files (customer_id, fname, ftype, status, note) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), '副本.pdf', '营业执照', '已归档', ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), '许可证.jpg', '食品经营许可证', '已归档', ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), '合同2024-2026.pdf', '经销合同', '已归档', '2026-12 到期');

-- 合同
INSERT INTO contracts (customer_id, contract_no, name, start_date, end_date, status) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'HT-2024-001', '华北区经销合同', '2024-01-01', '2026-12-31', '有效'),
 ((SELECT id FROM customers WHERE name='华东分销 李伟'),     'HT-2024-002', '华东区分销合同', '2024-09-20', '2026-09-19', '有效'),
 ((SELECT id FROM customers WHERE name='永辉超市(华北)'),    'HT-2025-003', 'KA 直供合同',    '2025-01-01', '2026-12-31', '有效'),
 ((SELECT id FROM customers WHERE name='家乐福(华东)'),      'HT-2023-004', 'KA 直供合同',    '2023-06-01', '2026-05-31', '有效');

-- 订单 + 明细
INSERT INTO orders (order_no, customer_id, customer_name, ship_date, salesperson_id, remark, status, created_at) VALUES
 ('ORD-20260819-03', (SELECT id FROM customers WHERE name='华北总经销 王建国'), '华北总经销 王建国', '2026-08-25', (SELECT id FROM users WHERE username='zhang'), '', '待审核', '2026-08-19 09:00:00+08'),
 ('ORD-20260818-07', (SELECT id FROM customers WHERE name='永辉超市(华北)'),    '永辉超市(华北)',    '2026-08-22', (SELECT id FROM users WHERE username='li'),    '', '待发货', '2026-08-18 10:00:00+08'),
 ('ORD-20260815-02', (SELECT id FROM customers WHERE name='海底捞(华北区)'),    '海底捞(华北区)',    '2026-08-19', (SELECT id FROM users WHERE username='li'),    '', '已发货', '2026-08-15 11:00:00+08'),
 ('ORD-20260810-01', (SELECT id FROM customers WHERE name='华北总经销 王建国'), '华北总经销 王建国', '2026-08-14', (SELECT id FROM users WHERE username='zhang'), '', '已签收', '2026-08-10 08:00:00+08'),
 ('ORD-20260808-05', (SELECT id FROM customers WHERE name='家乐福(华东)'),      '家乐福(华东)',      NULL,         (SELECT id FROM users WHERE username='zhao'),  '', '退货',   '2026-08-08 15:00:00+08');

INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark) VALUES
 ((SELECT id FROM orders WHERE order_no='ORD-20260819-03'), (SELECT id FROM products WHERE sku='0101010047'), '箱', 980, 96.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260818-07'), (SELECT id FROM products WHERE sku='0101020014'), '箱', 220, 88.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260815-02'), (SELECT id FROM products WHERE sku='0101010229'), '箱', 120, 78.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260810-01'), (SELECT id FROM products WHERE sku='0101010114'), '箱', 400, 150.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260808-05'), (SELECT id FROM products WHERE sku='0101010112'), '箱', -30, 45.00, 0, '');

-- 拜访计划 + 记录
INSERT INTO visits (salesperson_id, customer_id, visit_date, vtime, content, display, feedback, photos, status) VALUES
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='华北总经销 王建国'), '2026-08-25', '09:30', '月度对账 + 补货洽谈', '货架良好', '', '', '已完成'),
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='永辉超市(华北)'),    '2026-08-25', '11:00', '陈列检查',           '端架位充足', '', '', '已完成'),
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='海底捞(华北区)'),    '2026-08-25', '14:00', '新品果醋饮品推广',   '', '', '', '进行中'),
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='机关团购中心'),      '2026-08-25', '16:30', '团购意向跟进',       '', '', '', '待打卡'),
 ((SELECT id FROM users WHERE username='li'),    (SELECT id FROM customers WHERE name='永辉超市(华北)'),    '2026-08-18', '',     '',                   '端架位充足', '发现临期品 30 箱，已提醒', '2张', '已完成'),
 ((SELECT id FROM users WHERE username='wang'),  (SELECT id FROM customers WHERE name='机关团购中心'),      '2026-08-17', '',     '',                   '', '', '', '进行中');

-- 应收账款
INSERT INTO receivables (customer_id, amount, credit_days, due_date, status) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 46200.00, '30天', '2026-09-18', '正常'),
 ((SELECT id FROM customers WHERE name='机关团购中心'),       36000.00, '30天', '2026-07-23', '已逾期'),
 ((SELECT id FROM customers WHERE name='海底捞(华北区)'),     9360.00,  '月结', '2026-08-31', '正常'),
 ((SELECT id FROM customers WHERE name='家乐福(华东)'),       28500.00, '月结', '2026-07-11', '严重逾期');

-- 回款记录
INSERT INTO payments (customer_id, order_id, amount, method, pay_date) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), (SELECT id FROM orders WHERE order_no='ORD-20260810-01'), 52000.00, '银行转账', '2026-08-18'),
 ((SELECT id FROM customers WHERE name='永辉超市(华北)'),    (SELECT id FROM orders WHERE order_no='ORD-20260818-07'), 19360.00, '承兑汇票', '2026-08-16');

-- 返利
INSERT INTO rebates (customer_id, quarter, target, achieved, rebate_amount) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', 300, 268, 0),
 ((SELECT id FROM customers WHERE name='华东分销 李伟'),     'Q3', 150, 121, 0);

-- 破损补偿
INSERT INTO damage_compensations (customer_id, quarter, sku, product_name, unit, qty, remark) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', '0101010047', '老陈醋 500ml',  '箱', 34, ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', '0101010112', '袋装 300ml',    '箱', 42, ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', '0101010229', '果醋饮品 330ml','箱', 12, '');
