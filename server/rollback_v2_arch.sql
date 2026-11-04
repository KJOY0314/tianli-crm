-- ============================================================
-- 架构调整 v2 —— 阶段 0 回滚脚本（撤销 migrate_v2_arch.sql）
--
-- 只在「阶段 1 代码上线前」可直接使用：一旦新代码写入 orders.status='已签收'
-- 或新表有业务数据，回滚会丢数据，必须先备份。
-- 用法：PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -f rollback_v2_arch.sql
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS order_shipments;
DROP TABLE IF EXISTS order_status_log;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS announcements;
DROP TABLE IF EXISTS customer_addresses;
DROP TABLE IF EXISTS stock_moves;
DROP TABLE IF EXISTS after_sale_items;
DROP TABLE IF EXISTS after_sales;
DROP TABLE IF EXISTS rebate_ledger;
DROP TABLE IF EXISTS rebate_policies;
DROP TABLE IF EXISTS statement_items;
DROP TABLE IF EXISTS statements;
DROP TABLE IF EXISTS credit_ledger;
DROP TABLE IF EXISTS price_locks;
DROP TABLE IF EXISTS price_tiers;
DROP TABLE IF EXISTS customer_prices;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS warehouses;
DROP TABLE IF EXISTS product_categories;

DROP INDEX IF EXISTS idx_orders_customer;
DROP INDEX IF EXISTS idx_orders_createdby;
DROP INDEX IF EXISTS idx_orders_status;
DROP INDEX IF EXISTS idx_customer_prices_cust;
DROP INDEX IF EXISTS idx_cust_salesperson;

ALTER TABLE stock DROP COLUMN IF EXISTS warehouse_id;

ALTER TABLE order_items
  DROP COLUMN IF EXISTS price_source,
  DROP COLUMN IF EXISTS base_price,
  DROP COLUMN IF EXISTS amount;

ALTER TABLE orders
  DROP COLUMN IF EXISTS settle_mode,
  DROP COLUMN IF EXISTS credit_amount,
  DROP COLUMN IF EXISTS total_amount,
  DROP COLUMN IF EXISTS warehouse_id,
  DROP COLUMN IF EXISTS address_id,
  DROP COLUMN IF EXISTS delivery_no,
  DROP COLUMN IF EXISTS carrier,
  DROP COLUMN IF EXISTS shipped_at,
  DROP COLUMN IF EXISTS signed_at,
  DROP COLUMN IF EXISTS cancel_reason,
  DROP COLUMN IF EXISTS reject_reason,
  DROP COLUMN IF EXISTS is_reserve,
  DROP COLUMN IF EXISTS shortage,
  DROP COLUMN IF EXISTS price_snapshot;

ALTER TABLE products
  DROP COLUMN IF EXISTS unit,
  DROP COLUMN IF EXISTS pack_qty,
  DROP COLUMN IF EXISTS min_order_qty,
  DROP COLUMN IF EXISTS image,
  DROP COLUMN IF EXISTS cat_code,
  DROP COLUMN IF EXISTS is_gift,
  DROP COLUMN IF EXISTS seasonal,
  DROP COLUMN IF EXISTS stock_alert,
  DROP COLUMN IF EXISTS price_effective_at;

ALTER TABLE customers
  DROP COLUMN IF EXISTS level,
  DROP COLUMN IF EXISTS settle_mode,
  DROP COLUMN IF EXISTS credit_limit,
  DROP COLUMN IF EXISTS credit_days,
  DROP COLUMN IF EXISTS credit_used,
  DROP COLUMN IF EXISTS order_locked,
  DROP COLUMN IF EXISTS rebate_group;

COMMIT;
