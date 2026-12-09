-- ============================================================
-- 迁移：客户账号 ↔ 公司（客商）多对多关联
-- 1) 建关联表 customer_companies
-- 2) 把旧的 customers.user_id（一对一）搬到关联表
-- 3) 删除 customers.user_id 列
-- 一次性执行（幂等：IF EXISTS / DO NOTHING 保护）
-- ============================================================

CREATE TABLE IF NOT EXISTS customer_companies (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  customer_id INT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE
);

-- 旧库才有 customers.user_id（一对一）；新库没有这一列，跳过搬迁即可
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema()
               AND table_name = 'customers' AND column_name = 'user_id') THEN
    INSERT INTO customer_companies (user_id, customer_id)
    SELECT user_id, id FROM customers WHERE user_id IS NOT NULL
    ON CONFLICT (customer_id) DO NOTHING;
  END IF;
END $$;

ALTER TABLE customers DROP COLUMN IF EXISTS user_id;
