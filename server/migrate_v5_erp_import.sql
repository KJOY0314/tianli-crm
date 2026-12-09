-- ERP 三表导入：批次日志 + 订单数量支持小数（千克/吨）
CREATE TABLE IF NOT EXISTS import_batches (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'committed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  rolled_back_at TIMESTAMPTZ
);

ALTER TABLE order_items
  ALTER COLUMN qty TYPE NUMERIC(12,3) USING qty::numeric;
