-- 2026-12-03 只保留 ERP 档案文件中的商品/客户
-- 采用软归档：不删除历史订单、库存、价格引用
ALTER TABLE products  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_products_archived_at  ON products(archived_at);
CREATE INDEX IF NOT EXISTS idx_customers_archived_at ON customers(archived_at);
