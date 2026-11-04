// 系统开关（settings 表）：所有会改变既有行为的规则都走这里，默认值 = 旧行为
const { query } = require('../db');

const DEFAULTS = {
  order_sign_required: '0',   // 1=发货后需经销商线上确认签收
  credit_enabled: '0',        // 1=启用授信赊销、超授信锁单
  statement_day: '1',         // 每月几号生成对账单
  stock_check_mode: 'warn',   // off 不校验 / warn 标缺货 / block 拦截
  strict_sales_scope: '0',    // 1=业务员只能看自己客户
};

const isOn = v => v === '1' || v === 'true' || v === true;

async function getAll(q = query) {
  const m = { ...DEFAULTS };
  try {
    const r = await q('SELECT key, value FROM settings');
    r.rows.forEach(x => { m[x.key] = x.value; });
  } catch (e) {
    // settings 表尚未迁移时不影响旧功能
    if (!/relation .*settings.* does not exist/.test(String(e.message))) throw e;
  }
  return m;
}

async function get(key, q = query) {
  const all = await getAll(q);
  return all[key] !== undefined ? all[key] : DEFAULTS[key];
}

async function set(obj, q = query) {
  const keys = Object.keys(obj || {}).filter(k => DEFAULTS[k] !== undefined);
  for (const k of keys) {
    await q(
      `INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [k, String(obj[k])]
    );
  }
  return getAll(q);
}

module.exports = { DEFAULTS, isOn, getAll, get, set };
