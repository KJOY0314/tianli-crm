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
