-- P1：企业（org）、成员、角色/权限、邀请；保留 customer_companies 作为兼容层
BEGIN;

CREATE TABLE IF NOT EXISTS orgs (
  id SERIAL PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('platform', 'dealer')),
  name TEXT NOT NULL,
  code TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  legacy_customer_id INT UNIQUE REFERENCES customers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE customers ADD COLUMN IF NOT EXISTS org_id INT REFERENCES orgs(id);
CREATE INDEX IF NOT EXISTS idx_customers_org ON customers(org_id);

CREATE TABLE IF NOT EXISTS org_members (
  id SERIAL PRIMARY KEY,
  org_id INT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON org_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org ON org_members(org_id);

CREATE TABLE IF NOT EXISTS roles (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('platform', 'dealer')),
  description TEXT
);

CREATE TABLE IF NOT EXISTS permissions (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_key TEXT NOT NULL REFERENCES roles(key) ON DELETE CASCADE,
  permission_key TEXT NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_key, permission_key)
);

CREATE TABLE IF NOT EXISTS invitations (
  id SERIAL PRIMARY KEY,
  org_id INT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  phone TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by INT REFERENCES users(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_invitations_org ON invitations(org_id);

-- 一家企业可以有多个账号；保留 user_id+customer_id 唯一，防止重复绑定
ALTER TABLE customer_companies DROP CONSTRAINT IF EXISTS customer_companies_customer_id_key;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customer_companies_user_customer_key'
  ) THEN
    ALTER TABLE customer_companies
      ADD CONSTRAINT customer_companies_user_customer_key UNIQUE (user_id, customer_id);
  END IF;
END $$;

-- 平台组织
INSERT INTO orgs (type, name, code, status)
SELECT 'platform', '天津市天立独流老醋股份有限公司', 'TIANLI', 'active'
WHERE NOT EXISTS (SELECT 1 FROM orgs WHERE type = 'platform');

-- 每个客户一个经销商组织
INSERT INTO orgs (type, name, code, status, legacy_customer_id)
SELECT 'dealer', c.name, NULLIF(c.code, ''), 'active', c.id
FROM customers c
ON CONFLICT (legacy_customer_id) DO NOTHING;

UPDATE customers c
SET org_id = o.id
FROM orgs o
WHERE o.legacy_customer_id = c.id AND c.org_id IS NULL;

-- 现有客户账号 → 企业 owner
INSERT INTO org_members (org_id, user_id, role, status, is_primary)
SELECT o.id, cc.user_id, 'customer_owner', 'active', true
FROM customer_companies cc
JOIN orgs o ON o.legacy_customer_id = cc.customer_id
ON CONFLICT (org_id, user_id) DO NOTHING;

-- 现有员工 → 平台组织
INSERT INTO org_members (org_id, user_id, role, status, is_primary)
SELECT p.id, u.id,
       CASE u.role
         WHEN '老板' THEN 'staff_boss'
         WHEN '销售总监' THEN 'staff_director'
         WHEN '管理层' THEN 'staff_manager'
         WHEN '财务' THEN 'staff_finance'
         WHEN '内勤' THEN 'staff_office'
         WHEN '仓库' THEN 'staff_warehouse'
         ELSE 'staff_sales'
       END,
       'active', true
FROM users u
CROSS JOIN (SELECT id FROM orgs WHERE type = 'platform' ORDER BY id LIMIT 1) p
WHERE u.role <> '客户'
ON CONFLICT (org_id, user_id) DO NOTHING;

INSERT INTO roles (key, name, scope, description) VALUES
  ('staff_boss', '老板', 'platform', '平台全部权限'),
  ('staff_director', '销售总监', 'platform', '全公司销售数据与审批'),
  ('staff_manager', '管理层', 'platform', '全公司只读与审批'),
  ('staff_finance', '财务', 'platform', '财务/对账/返利，订单只读'),
  ('staff_office', '内勤', 'platform', '客户/订单/商品/价格/账号邀请'),
  ('staff_sales', '业务员', 'platform', '自己客户/订单/拜访'),
  ('staff_warehouse', '仓库', 'platform', '库存/发货/签收'),
  ('customer_owner', '企业管理员', 'dealer', '本企业成员、订单、对账'),
  ('customer_purchaser', '采购', 'dealer', '本企业下单/对账'),
  ('customer_finance', '企业财务', 'dealer', '本企业对账/返利/凭证'),
  ('customer_viewer', '只读', 'dealer', '本企业只读')
ON CONFLICT (key) DO NOTHING;

COMMIT;
