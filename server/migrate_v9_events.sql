-- v9：用户行为事件表（用于后期数据分析），不影响任何现有表
CREATE TABLE IF NOT EXISTS event_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER,
  event       TEXT NOT NULL,
  target_type TEXT,
  target_id   TEXT,
  amount      NUMERIC(12,2),
  payload     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_log_created ON event_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_event_log_event   ON event_log (event, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_event_log_user    ON event_log (user_id, created_at DESC);
