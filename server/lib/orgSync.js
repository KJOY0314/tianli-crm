// P1 企业/成员兼容层：新客户、新账号、新员工都要同步到 orgs/org_members。
const { query } = require('../db');

const STAFF_ROLE_MAP = {
  '老板': 'staff_boss',
  '销售总监': 'staff_director',
  '管理层': 'staff_manager',
  '财务': 'staff_finance',
  '内勤': 'staff_office',
  '仓库': 'staff_warehouse',
  '业务员': 'staff_sales',
};

function staffRoleKey(role) {
  return STAFF_ROLE_MAP[role] || 'staff_sales';
}

async function platformOrgId(q = query) {
  const r = await q("SELECT id FROM orgs WHERE type='platform' ORDER BY id LIMIT 1");
  if (r.rows.length) return r.rows[0].id;
  const ins = await q(
    "INSERT INTO orgs (type,name,code,status) VALUES ('platform','天津市天立独流老醋股份有限公司','TIANLI','active') RETURNING id"
  );
  return ins.rows[0].id;
}

async function ensureCustomerOrg(customerId, q = query) {
  const c = await q('SELECT id,name,code,org_id FROM customers WHERE id=$1', [customerId]);
  if (!c.rows.length) throw new Error('客户不存在');
  if (c.rows[0].org_id) return c.rows[0].org_id;
  const ins = await q(
    `INSERT INTO orgs (type,name,code,status,legacy_customer_id)
     VALUES ('dealer',$1,$2,'active',$3)
     ON CONFLICT (legacy_customer_id) DO UPDATE SET name=EXCLUDED.name
     RETURNING id`,
    [c.rows[0].name, c.rows[0].code || null, customerId]
  );
  await q('UPDATE customers SET org_id=$1 WHERE id=$2 AND org_id IS NULL', [ins.rows[0].id, customerId]);
  return ins.rows[0].id;
}

async function addMember(orgId, userId, role, isPrimary = false, q = query) {
  const r = await q(
    `INSERT INTO org_members (org_id,user_id,role,status,is_primary)
     VALUES ($1,$2,$3,'active',$4)
     ON CONFLICT (org_id,user_id) DO UPDATE
       SET role=EXCLUDED.role, status='active', is_primary=EXCLUDED.is_primary
     RETURNING id`,
    [orgId, userId, role, !!isPrimary]
  );
  return r.rows[0].id;
}

async function bindCustomer(customerId, userId, role = 'customer_owner', q = query) {
  const orgId = await ensureCustomerOrg(customerId, q);
  await addMember(orgId, userId, role, role === 'customer_owner', q);
  await q(
    `INSERT INTO customer_companies (user_id,customer_id) VALUES ($1,$2)
     ON CONFLICT (user_id,customer_id) DO NOTHING`,
    [userId, customerId]
  );
  return orgId;
}

async function ensureStaff(userId, role, q = query) {
  const orgId = await platformOrgId(q);
  await addMember(orgId, userId, staffRoleKey(role), true, q);
  return orgId;
}

module.exports = { staffRoleKey, platformOrgId, ensureCustomerOrg, addMember, bindCustomer, ensureStaff };
