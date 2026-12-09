-- 订单收货地址快照
-- 目的：下单时把收货信息写进订单，之后客户删除/修改地址不影响历史订单。
-- 幂等可重复执行。
BEGIN;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS addr_name    TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS addr_contact TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS addr_phone   TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS addr_region  TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS addr_detail  TEXT NOT NULL DEFAULT '';

COMMIT;
