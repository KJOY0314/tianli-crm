// 返利：政策计算（按箱数/销售额落档）、台账幂等写入、兑现（抵货款 / 抵货）
// 表结构见 migrate_v2_arch.sql：rebate_policies / rebate_ledger
// 口径（api-v2.md §7）：按客户汇总期间内「非取消订单」→ 落档 → 写 rebate_ledger（待兑现）；
//                      同一政策 + 客户 + 期间只保留一条（重复计算覆盖，已兑现的不再覆盖）。
const { query } = require('../db');
const { httpError } = require('./orderFlow');

const money = n => Math.round((Number(n) || 0) * 100) / 100;
const pad2 = n => String(n).padStart(2, '0');

// 期间解析：支持 2026-11（月）/ 2026Q4（季）/ 2026（年），返回左闭右开区间 {start, end, kind}
function periodRange(period) {
  const p = String(period || '').trim();
  let m = /^(\d{4})-(\d{2})$/.exec(p);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    const next = mo === 12 ? `${y + 1}-01-01` : `${y}-${pad2(mo + 1)}-01`;
    return { start: `${y}-${pad2(mo)}-01`, end: next, kind: 'month', label: p };
  }
  m = /^(\d{4})[Qq]([1-4])$/.exec(p);
  if (m) {
    const y = Number(m[1]);
    const q = Number(m[2]);
    const sm = (q - 1) * 3 + 1;
    const em = sm + 3;
    const end = em > 12 ? `${y + 1}-01-01` : `${y}-${pad2(em)}-01`;
    return { start: `${y}-${pad2(sm)}-01`, end, kind: 'quarter', label: `${y}Q${q}` };
  }
  m = /^(\d{4})$/.exec(p);
  if (m) return { start: `${m[1]}-01-01`, end: `${Number(m[1]) + 1}-01-01`, kind: 'year', label: m[1] };
  return null;
}

// 当前月期间（YYYY-MM，按服务器本地时区）
function periodOf(date) {
  const d = date ? new Date(date) : new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

// tiers 可能是 JSONB 数组，也可能是前端传来的 JSON 字符串
function parseTiers(tiers) {
  if (Array.isArray(tiers)) return tiers;
  if (tiers && typeof tiers === 'string') {
    try {
      const v = JSON.parse(tiers);
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }
  if (tiers && typeof tiers === 'object') return [tiers];
  return [];
}

// 落档：取满足 min <= 基数 <= max 且 min 最大的一档（max 为空/负数视为不封顶）
// 返回 { min, max, rate } 或 null
function pickTier(tiers, base) {
  const list = parseTiers(tiers);
  const v = Number(base) || 0;
  let best = null;
  for (const t of list) {
    if (!t || typeof t !== 'object') continue;
    const min = Number(t.min) || 0;
    const rawMax = t.max;
    const max = rawMax === null || rawMax === undefined || rawMax === '' ? null : Number(rawMax);
    if (v < min) continue;
    if (max !== null && Number.isFinite(max) && max >= 0 && v > max) continue;
    const rate = Number(t.rate) || 0;
    if (!best || min > best.min) best = { min, max, rate };
  }
  return best;
}

// 政策是否适用于本次计算期间：政策 period 为空=长期有效；否则计算期间需落在政策期间内
function policyMatches(policy, period) {
  const pp = String((policy && policy.period) || '').trim();
  if (!pp) return true;
  const pr = periodRange(pp);
  const cr = periodRange(period);
  if (!pr || !cr) return false;
  return cr.start >= pr.start && cr.end <= pr.end;
}

// 某客户某期间的返利基数（箱数 / 金额）
async function baseOf(q, customerId, range, basis) {
  const r = await q(
    `SELECT COALESCE(SUM(oi.qty),0) AS qty,
            COALESCE(SUM(oi.qty * oi.price),0) AS amount
     FROM orders o JOIN order_items oi ON oi.order_id = o.id
     WHERE o.customer_id = $1
       AND o.status NOT IN ('已取消','退货')
       AND o.created_at >= $2::date AND o.created_at < $3::date`,
    [customerId, range.start, range.end]
  );
  const row = r.rows[0] || {};
  return money(basis === 'amount' ? row.amount : row.qty);
}

// 计算并落台账（幂等）。client 必须是事务内的连接，便于 FOR UPDATE 与回滚。
// 返回 { period, count, details: [...] }
async function calc(client, { period, customerId = null }) {
  const q = client.query.bind(client);
  const range = periodRange(period);
  if (!range) throw httpError(400, '返利期间格式应为 YYYY-MM / YYYYQn / YYYY');

  const pol = await q(`SELECT * FROM rebate_policies WHERE status = '启用' ORDER BY id`);
  const policies = pol.rows.filter(p => policyMatches(p, period));
  if (!policies.length) return { period, count: 0, details: [] };

  let customers;
  if (customerId) {
    const c = await q('SELECT id, name, rebate_group FROM customers WHERE id = $1', [customerId]);
    if (!c.rows.length) throw httpError(404, '客户不存在');
    customers = c.rows;
  } else {
    const c = await q(`SELECT id, name, rebate_group FROM customers WHERE status <> '暂停' ORDER BY id`);
    customers = c.rows;
  }

  let count = 0;
  const details = [];
  for (const p of policies) {
    for (const c of customers) {
      // rebate_group 为空 = 适用于全部客户
      if (p.rebate_group && p.rebate_group !== c.rebate_group) continue;

      const base = await baseOf(q, c.id, range, p.basis);
      if (base <= 0) continue;

      const tier = pickTier(p.tiers, base);
      if (!tier || tier.rate <= 0) continue;

      const amount = money(base * tier.rate);
      if (amount <= 0) continue;

      const ex = await q(
        `SELECT id, status FROM rebate_ledger
         WHERE policy_id = $1 AND customer_id = $2 AND period = $3
         FOR UPDATE`,
        [p.id, c.id, period]
      );

      const tierText = tier.max === null
        ? `${tier.min} 以上`
        : `${tier.min}~${tier.max}`;
      const note = `政策「${p.name}」基数 ${base}${p.basis === 'amount' ? ' 元' : ' 箱'}，档位 ${tierText}，费率 ${(tier.rate * 100).toFixed(2)}%`;

      if (ex.rows.length) {
        // 已兑现/已抵扣的台账不允许被重算覆盖，避免账实不符
        if (ex.rows[0].status !== '待兑现') {
          details.push({ customer_id: c.id, customer_name: c.name, policy_id: p.id, skipped: `已${ex.rows[0].status}` });
          continue;
        }
        await q(
          `UPDATE rebate_ledger SET base_value = $1, rebate_amount = $2, note = $3 WHERE id = $4`,
          [base, amount, note, ex.rows[0].id]
        );
      } else {
        await q(
          `INSERT INTO rebate_ledger (customer_id, policy_id, period, base_value, rebate_amount, status, note)
           VALUES ($1,$2,$3,$4,$5,'待兑现',$6)`,
          [c.id, p.id, period, base, amount, note]
        );
      }
      count++;
      details.push({
        customer_id: c.id, customer_name: c.name,
        policy_id: p.id, policy_name: p.name,
        base_value: base, rebate_amount: amount,
      });
    }
  }
  return { period, count, details };
}

// 兑现：抵货款 = 写一条 payments（method='返利抵扣'）冲减欠款；抵货 = 仅落台账，实物由仓库人工发赠品
// 注意：payments 在本项目里是「欠款冲减台账」，正数=欠款减少；台账置 已兑现 后不再计入
//       statement.rebate_amount（该列只统计 已抵扣），因此不会与对账单重复冲减。
async function settle(client, { id, mode, remark = '', operatorId = null }) {
  const q = client.query.bind(client);
  const r = await q('SELECT * FROM rebate_ledger WHERE id = $1 FOR UPDATE', [id]);
  if (!r.rows.length) throw httpError(404, '返利台账不存在');
  const row = r.rows[0];
  if (row.status !== '待兑现') throw httpError(400, `该返利已${row.status === '已兑现' ? '兑现' : row.status}，不能重复操作`);

  const amount = money(row.rebate_amount);
  if (amount <= 0) throw httpError(400, '返利金额为 0，无需兑现');

  const m = mode === '抵货' ? '抵货' : '抵货款';
  const note = [row.note, `${m}兑现 ${amount.toFixed(2)} 元`, remark].filter(Boolean).join('；');

  let payment = null;
  if (m === '抵货款') {
    const p = await q(
      `INSERT INTO payments (customer_id, order_id, amount, method, pay_date)
       VALUES ($1, NULL, $2, '返利抵扣', CURRENT_DATE)
       RETURNING id, customer_id, amount, method, pay_date`,
      [row.customer_id, amount]
    );
    payment = p.rows[0];
  }

  const up = await q(
    `UPDATE rebate_ledger
        SET status = '已兑现', settled_at = now(), note = $1
      WHERE id = $2
      RETURNING *`,
    [note, id]
  );

  return {
    ledger: up.rows[0],
    mode: m,
    amount,
    payment,
    operator_id: operatorId || null,
  };
}

module.exports = { money, periodRange, periodOf, parseTiers, pickTier, policyMatches, baseOf, calc, settle };
