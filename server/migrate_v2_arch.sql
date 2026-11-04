-- ============================================================
-- 架构调整 v2 —— 阶段 0 迁移脚本（只做加法，不删列 / 不改类型）
--
-- 目标：在不动现有 11 模块、15 张表的前提下，为「B2B 经销商订货系统」
--       架构（经销商端 / 业务员端 / PC 后台 + 中台）补齐数据模型。
--
-- 原则：
--   1) 只 ADD COLUMN / CREATE TABLE / CREATE INDEX，不改不删现有结构；
--   2) 全部 IF NOT EXISTS，可重复执行（幂等）；
--   3) 金额单位统一为「元」（历史 customers.receivable 是「万元」，不动它）；
--   4) 回滚见 rollback_v2_arch.sql。
--
-- 执行：PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -f migrate_v2_arch.sql
-- ============================================================

BEGIN;

-- ============================================================
-- 一、扩展现有表
-- ============================================================

-- ---------- 客户（经销商档案）----------
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS level        TEXT           NOT NULL DEFAULT 'C',     -- 客户等级 A/B/C
  ADD COLUMN IF NOT EXISTS settle_mode  TEXT           NOT NULL DEFAULT '现款',  -- 现款/赊销
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14,2)  NOT NULL DEFAULT 0,      -- 授信额度（元）
  ADD COLUMN IF NOT EXISTS credit_days  INT            NOT NULL DEFAULT 0,      -- 账期（天，0=无账期）
  ADD COLUMN IF NOT EXISTS credit_used  NUMERIC(14,2)  NOT NULL DEFAULT 0,      -- 已占用额度（元，台账冗余）
  ADD COLUMN IF NOT EXISTS order_locked BOOLEAN        NOT NULL DEFAULT FALSE,  -- 暂停订货（锁单）
  ADD COLUMN IF NOT EXISTS rebate_group TEXT           NOT NULL DEFAULT '';     -- 返利分组

-- ---------- 产品 ----------
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS unit          TEXT          NOT NULL DEFAULT '箱',   -- 计价单位 瓶/箱/桶
  ADD COLUMN IF NOT EXISTS pack_qty      NUMERIC(12,2) NOT NULL DEFAULT 0,      -- 每箱数量（0=未知）
  ADD COLUMN IF NOT EXISTS min_order_qty NUMERIC(12,2) NOT NULL DEFAULT 1,      -- 起订量（按 unit）
  ADD COLUMN IF NOT EXISTS image         TEXT          NOT NULL DEFAULT '',     -- 图片路径
  ADD COLUMN IF NOT EXISTS cat_code      TEXT          NOT NULL DEFAULT '',     -- 分类编码 → product_categories.code
  ADD COLUMN IF NOT EXISTS is_gift       BOOLEAN       NOT NULL DEFAULT FALSE,  -- 赠品/试饮装/物料
  ADD COLUMN IF NOT EXISTS seasonal      BOOLEAN       NOT NULL DEFAULT FALSE,  -- 礼盒季节性商品
  ADD COLUMN IF NOT EXISTS stock_alert   NUMERIC(12,2) NOT NULL DEFAULT 0,      -- 库存预警线
  ADD COLUMN IF NOT EXISTS price_effective_at TIMESTAMPTZ;                      -- 定时调价生效时间（预留）

-- ---------- 订单 ----------
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS settle_mode   TEXT          NOT NULL DEFAULT '现款',  -- 现款/赊销
  ADD COLUMN IF NOT EXISTS credit_amount NUMERIC(14,2) NOT NULL DEFAULT 0,       -- 本单占用授信（元）
  ADD COLUMN IF NOT EXISTS total_amount  NUMERIC(14,2) NOT NULL DEFAULT 0,       -- 订单金额（元，快照）
  ADD COLUMN IF NOT EXISTS warehouse_id  INT,                                    -- 发货仓 → warehouses.id
  ADD COLUMN IF NOT EXISTS address_id    INT,                                    -- 收货地址 → customer_addresses.id
  ADD COLUMN IF NOT EXISTS delivery_no   TEXT          NOT NULL DEFAULT '',      -- 物流单号
  ADD COLUMN IF NOT EXISTS carrier       TEXT          NOT NULL DEFAULT '',      -- 承运商
  ADD COLUMN IF NOT EXISTS shipped_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signed_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT          NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reject_reason TEXT          NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_reserve    BOOLEAN       NOT NULL DEFAULT FALSE,   -- 预订单（缺货排产）
  ADD COLUMN IF NOT EXISTS shortage      BOOLEAN       NOT NULL DEFAULT FALSE,   -- 下单时库存不足标记
  ADD COLUMN IF NOT EXISTS price_snapshot JSONB        NOT NULL DEFAULT '{}'::jsonb; -- 价格快照

-- ---------- 订单明细 ----------
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS price_source TEXT          NOT NULL DEFAULT '默认',   -- 专属/阶梯/等级/锁价/默认
  ADD COLUMN IF NOT EXISTS base_price   NUMERIC(12,2) NOT NULL DEFAULT 0,        -- 基准批发价（审计用）
  ADD COLUMN IF NOT EXISTS amount       NUMERIC(14,2) NOT NULL DEFAULT 0;        -- 行金额 = qty*price

-- ---------- 库存（阶段 1 仍单仓，字段先留）----------
ALTER TABLE stock
  ADD COLUMN IF NOT EXISTS warehouse_id INT;

-- ============================================================
-- 二、新增表
-- ============================================================

-- ---------- 商品分类 ----------
CREATE TABLE IF NOT EXISTS product_categories (
  code       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sort       INT  NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO product_categories (code, name, sort) VALUES
  ('vinegar_bulk', '基础散醋/瓶装醋', 10),
  ('gift',         '礼盒装',          20),
  ('derived',      '衍生产品',        30),
  ('material',     '赠品/物料',       40)
ON CONFLICT (code) DO NOTHING;

-- ---------- 仓库 ----------
CREATE TABLE IF NOT EXISTS warehouses (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  address    TEXT NOT NULL DEFAULT '',
  contact    TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL DEFAULT '',
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO warehouses (name, address) VALUES ('主仓', '')
ON CONFLICT (name) DO NOTHING;

-- ---------- 客户专属价 ----------
CREATE TABLE IF NOT EXISTS customer_prices (
  id          SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_id  INT NOT NULL REFERENCES products(id)  ON DELETE CASCADE,
  price       NUMERIC(12,2) NOT NULL,
  start_date  DATE,
  end_date    DATE,
  remark      TEXT NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (customer_id, product_id)
);

-- ---------- 阶梯价（按等级或按客户） ----------
CREATE TABLE IF NOT EXISTS price_tiers (
  id          SERIAL PRIMARY KEY,
  scope       TEXT NOT NULL DEFAULT 'level',   -- level=按客户等级 / customer=按单个客户
  level       TEXT,                            -- scope=level 时：A/B/C
  customer_id INT REFERENCES customers(id) ON DELETE CASCADE,
  product_id  INT REFERENCES products(id)  ON DELETE CASCADE,  -- NULL=全品类通用
  min_qty     NUMERIC(12,2) NOT NULL DEFAULT 0,
  price       NUMERIC(12,2) NOT NULL,
  start_date  DATE,
  end_date    DATE,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_price_tiers
  ON price_tiers (scope, COALESCE(level,''), COALESCE(customer_id,0), COALESCE(product_id,0), min_qty);

-- ---------- 锁价 ----------
CREATE TABLE IF NOT EXISTS price_locks (
  id          SERIAL PRIMARY KEY,
  scope       TEXT NOT NULL DEFAULT 'all',     -- all / level / customer
  level       TEXT,
  customer_id INT REFERENCES customers(id) ON DELETE CASCADE,
  product_id  INT REFERENCES products(id)  ON DELETE CASCADE,  -- NULL=全部产品
  price       NUMERIC(12,2),                   -- 锁定价（NULL=锁定现有配置，不允许调价）
  start_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_at      TIMESTAMPTZ,
  note        TEXT NOT NULL DEFAULT '',
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- 授信台账 ----------
CREATE TABLE IF NOT EXISTS credit_ledger (
  id            SERIAL PRIMARY KEY,
  customer_id   INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  order_id      INT REFERENCES orders(id) ON DELETE SET NULL,
  type          TEXT NOT NULL,                 -- occupy=占用 / release=释放 / payment=回款冲减 / adjust=调整
  amount        NUMERIC(14,2) NOT NULL,        -- 正数=增加占用，负数=释放
  balance_after NUMERIC(14,2) NOT NULL DEFAULT 0,
  note          TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_cust ON credit_ledger (customer_id, created_at DESC);

-- ---------- 对账单 ----------
CREATE TABLE IF NOT EXISTS statements (
  id             SERIAL PRIMARY KEY,
  customer_id    INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  period         TEXT NOT NULL,                -- YYYY-MM
  begin_amount   NUMERIC(14,2) NOT NULL DEFAULT 0,  -- 期初欠款
  order_amount   NUMERIC(14,2) NOT NULL DEFAULT 0,  -- 本期订货
  payment_amount NUMERIC(14,2) NOT NULL DEFAULT 0,  -- 本期回款
  rebate_amount  NUMERIC(14,2) NOT NULL DEFAULT 0,  -- 本期返利抵扣
  end_amount     NUMERIC(14,2) NOT NULL DEFAULT 0,  -- 期末欠款
  status         TEXT NOT NULL DEFAULT '待确认',     -- 待确认/已确认
  generated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at   TIMESTAMPTZ,
  UNIQUE (customer_id, period)
);
CREATE TABLE IF NOT EXISTS statement_items (
  id           SERIAL PRIMARY KEY,
  statement_id INT NOT NULL REFERENCES statements(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,                  -- order/payment/rebate/adjust
  ref_id       INT,
  ref_no       TEXT NOT NULL DEFAULT '',
  happen_date  DATE,
  amount       NUMERIC(14,2) NOT NULL DEFAULT 0,
  note         TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_statement_items ON statement_items (statement_id);

-- ---------- 返利 ----------
CREATE TABLE IF NOT EXISTS rebate_policies (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  cycle         TEXT NOT NULL DEFAULT '季度',   -- 季度/年度/时段
  period        TEXT NOT NULL DEFAULT '',       -- 2026Q4 / 2026 / 2026-11
  basis         TEXT NOT NULL DEFAULT 'qty',    -- qty=按箱数 / amount=按销售额
  rebate_group  TEXT NOT NULL DEFAULT '',       -- 适用的客户返利分组（空=全部）
  tiers         JSONB NOT NULL DEFAULT '[]'::jsonb,  -- [{"min":0,"max":100,"rate":0.02}]
  reward_type   TEXT NOT NULL DEFAULT '抵货款', -- 抵货款/返货/返现金
  status        TEXT NOT NULL DEFAULT '启用',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rebate_ledger (
  id            SERIAL PRIMARY KEY,
  customer_id   INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  policy_id     INT REFERENCES rebate_policies(id) ON DELETE SET NULL,
  period        TEXT NOT NULL DEFAULT '',
  base_value    NUMERIC(14,2) NOT NULL DEFAULT 0,  -- 计算基数（箱数或金额）
  rebate_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT '待兑现',     -- 待兑现/已兑现/已抵扣
  settled_at    TIMESTAMPTZ,
  note          TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_rebate_ledger_cust ON rebate_ledger (customer_id, period);

-- ---------- 售后/报损 ----------
CREATE TABLE IF NOT EXISTS after_sales (
  id          SERIAL PRIMARY KEY,
  as_no       TEXT UNIQUE NOT NULL,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  order_id    INT REFERENCES orders(id) ON DELETE SET NULL,
  type        TEXT NOT NULL DEFAULT '破损',     -- 破损/少货/质量问题
  demand      TEXT NOT NULL DEFAULT '补发',     -- 补发/扣款
  photos      TEXT NOT NULL DEFAULT '',         -- 逗号分隔 /uploads/...
  amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT '待审核',   -- 待审核/已通过/已驳回/已完成
  review_by   INT REFERENCES users(id),
  review_note TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS after_sale_items (
  id            SERIAL PRIMARY KEY,
  after_sale_id INT NOT NULL REFERENCES after_sales(id) ON DELETE CASCADE,
  product_id    INT REFERENCES products(id),
  product_name  TEXT NOT NULL DEFAULT '',
  qty           NUMERIC(12,2) NOT NULL DEFAULT 0,
  reason        TEXT NOT NULL DEFAULT ''
);

-- ---------- 库存流水 ----------
CREATE TABLE IF NOT EXISTS stock_moves (
  id           SERIAL PRIMARY KEY,
  product_id   INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id INT,
  type         TEXT NOT NULL,                 -- 入库/出库/盘点/订单扣减/订单回补/售后补发
  qty          NUMERIC(12,2) NOT NULL,        -- 正数增加，负数减少
  before_qty   NUMERIC(12,2) NOT NULL DEFAULT 0,
  after_qty    NUMERIC(12,2) NOT NULL DEFAULT 0,
  ref_type     TEXT NOT NULL DEFAULT '',
  ref_id       INT,
  note         TEXT NOT NULL DEFAULT '',
  operator_id  INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stock_moves_prod ON stock_moves (product_id, created_at DESC);

-- ---------- 收货地址 ----------
CREATE TABLE IF NOT EXISTS customer_addresses (
  id          SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT '',       -- 收货人/配送点名称
  contact     TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  region      TEXT NOT NULL DEFAULT '',       -- 省市区
  addr        TEXT NOT NULL DEFAULT '',
  is_default  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- 公告 ----------
CREATE TABLE IF NOT EXISTS announcements (
  id         SERIAL PRIMARY KEY,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL DEFAULT '',
  type       TEXT NOT NULL DEFAULT '通知',     -- 通知/调价/停产/新品/促销/发货排期/停单
  pinned     BOOLEAN NOT NULL DEFAULT FALSE,
  start_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_at     TIMESTAMPTZ,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- 消息提醒 ----------
CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT '',
  title      TEXT NOT NULL,
  content    TEXT NOT NULL DEFAULT '',
  kind       TEXT NOT NULL DEFAULT '',        -- order/ship/statement/policy
  ref_type   TEXT NOT NULL DEFAULT '',
  ref_id     INT,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, created_at DESC);

-- ---------- 订单状态流转审计 ----------
CREATE TABLE IF NOT EXISTS order_status_log (
  id          SERIAL PRIMARY KEY,
  order_id    INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT NOT NULL DEFAULT '',
  to_status   TEXT NOT NULL,
  operator_id INT REFERENCES users(id),
  note        TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_status_log ON order_status_log (order_id, created_at);

-- ---------- 分批发货 ----------
CREATE TABLE IF NOT EXISTS order_shipments (
  id          SERIAL PRIMARY KEY,
  order_id    INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  delivery_no TEXT NOT NULL DEFAULT '',
  carrier     TEXT NOT NULL DEFAULT '',
  items       JSONB NOT NULL DEFAULT '[]'::jsonb,  -- [{product_id,qty}]
  shipped_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  note        TEXT NOT NULL DEFAULT ''
);

-- ---------- 系统开关 ----------
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO settings (key, value) VALUES
  ('order_sign_required', '0'),   -- 1=发货后需经销商线上确认签收（9-22 口径默认关闭）
  ('credit_enabled',      '0'),   -- 1=启用授信赊销与超授信锁单
  ('statement_day',       '1')    -- 每月几号生成对账单
ON CONFLICT (key) DO NOTHING;

-- ============================================================
-- 三、回填数据（存量订单金额 / 明细行金额）
-- ============================================================
UPDATE order_items
   SET amount = COALESCE(qty,0) * COALESCE(price,0)
 WHERE amount = 0 AND COALESCE(qty,0) * COALESCE(price,0) <> 0;

UPDATE orders o
   SET total_amount = COALESCE((SELECT SUM(i.amount) FROM order_items i WHERE i.order_id = o.id), 0)
 WHERE o.total_amount = 0;

-- 存量商品归类：把历史中文 category 映射到 v2 分类编码（只补空值，可重复执行）
UPDATE products SET cat_code = 'vinegar_bulk' WHERE cat_code = '' AND category = '醋类';
UPDATE products SET cat_code = 'gift',         seasonal = TRUE
 WHERE cat_code = '' AND category IN ('礼盒类');
UPDATE products SET cat_code = 'material',     is_gift  = TRUE
 WHERE cat_code = '' AND (category = '其他')
   AND (name ~ '海报|展架|宣传|物料|标签|试饮|赠品|围裙');
UPDATE products SET cat_code = 'derived'
 WHERE cat_code = '' AND category IN ('酱油类', '食用油类', '料酒类', '饮品类', '其他');
UPDATE products SET cat_code = 'vinegar_bulk' WHERE cat_code = '';

-- ============================================================
-- 四、索引（查询路径）
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_orders_customer  ON orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_createdby ON orders (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status    ON orders (status);
CREATE INDEX IF NOT EXISTS idx_customer_prices_cust ON customer_prices (customer_id);
CREATE INDEX IF NOT EXISTS idx_cust_salesperson ON customers (salesperson_id);

COMMIT;

-- 完成。验证：
--   SELECT count(*) FROM information_schema.tables WHERE table_schema='public';
--   SELECT key, value FROM settings;
