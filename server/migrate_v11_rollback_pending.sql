-- 回滚回补待确认：导入批次回滚时，被删订单占用的库存不自动回补，
-- 写入本表由内勤/管理层确认后再入账（以产定销，库存归零会影响排产判断）
CREATE TABLE IF NOT EXISTS stock_rollback_pending (
  id           serial PRIMARY KEY,
  batch_id     integer REFERENCES import_batches(id),
  order_no     text,
  product_id   integer NOT NULL REFERENCES products(id),
  qty          numeric(14,2) NOT NULL,
  status       text NOT NULL DEFAULT 'pending',   -- pending / confirmed / rejected
  created_at   timestamptz NOT NULL DEFAULT now(),
  decided_by   integer,
  decided_at   timestamptz,
  note         text
);
CREATE INDEX IF NOT EXISTS stock_rollback_pending_status_idx ON stock_rollback_pending (status);
