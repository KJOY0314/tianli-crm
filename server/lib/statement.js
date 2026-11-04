// 对账单：按月汇总「期初 + 订货 - 回款 - 返利抵扣 = 期末」，每笔可溯源
const { query } = require('../db');

const money = n => Math.round((Number(n) || 0) * 100) / 100;

// period: 'YYYY-MM'
async function generate(client, { customerId, period }) {
  const q = client.query.bind(client);
  if (!/^\d{4}-\d{2}$/.test(String(period || ''))) throw new Error('期间格式应为 YYYY-MM');
  const start = period + '-01';

  const prev = await q(
    `SELECT end_amount FROM statements WHERE customer_id = $1 AND period < $2 ORDER BY period DESC LIMIT 1`,
    [customerId, period]
  );
  const begin = prev.rows.length ? money(prev.rows[0].end_amount) : 0;

  const ord = await q(
    `SELECT id, order_no, to_char(created_at,'YYYY-MM-DD') AS d, COALESCE(total_amount,0) AS amount
     FROM orders
     WHERE customer_id = $1 AND status = ANY($2::text[])
       AND created_at >= $3::date AND created_at < ($3::date + interval '1 month')
     ORDER BY created_at`,
    [customerId, ['待发货', '部分发货', '已发货', '已签收'], start]
  );

  const pay = await q(
    `SELECT id, amount, to_char(pay_date,'YYYY-MM-DD') AS d, method
     FROM payments
     WHERE customer_id = $1 AND pay_date >= $2::date AND pay_date < ($2::date + interval '1 month')
     ORDER BY pay_date`,
    [customerId, start]
  );

  const reb = await q(
    `SELECT id, rebate_amount AS amount, period, to_char(COALESCE(settled_at, now()),'YYYY-MM-DD') AS d
     FROM rebate_ledger
     WHERE customer_id = $1 AND status = '已抵扣'
       AND COALESCE(settled_at, now()) >= $2::date
       AND COALESCE(settled_at, now()) < ($2::date + interval '1 month')
     ORDER BY id`,
    [customerId, start]
  );

  const orderSum = money(ord.rows.reduce((s, r) => s + Number(r.amount), 0));
  const paySum = money(pay.rows.reduce((s, r) => s + Number(r.amount), 0));
  const rebSum = money(reb.rows.reduce((s, r) => s + Number(r.amount), 0));
  const end = money(begin + orderSum - paySum - rebSum);

  const up = await q(
    `INSERT INTO statements (customer_id, period, begin_amount, order_amount, payment_amount, rebate_amount, end_amount, generated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,now())
     ON CONFLICT (customer_id, period) DO UPDATE SET
       begin_amount = EXCLUDED.begin_amount, order_amount = EXCLUDED.order_amount,
       payment_amount = EXCLUDED.payment_amount, rebate_amount = EXCLUDED.rebate_amount,
       end_amount = EXCLUDED.end_amount, generated_at = now()
     RETURNING id`,
    [customerId, period, begin, orderSum, paySum, rebSum, end]
  );
  const sid = up.rows[0].id;

  await q('DELETE FROM statement_items WHERE statement_id = $1', [sid]);
  for (const r of ord.rows) {
    await q(
      `INSERT INTO statement_items (statement_id, kind, ref_id, ref_no, happen_date, amount, note)
       VALUES ($1,'order',$2,$3,$4,$5,$6)`,
      [sid, r.id, r.order_no, r.d, r.amount, '订货']
    );
  }
  for (const r of pay.rows) {
    await q(
      `INSERT INTO statement_items (statement_id, kind, ref_id, ref_no, happen_date, amount, note)
       VALUES ($1,'payment',$2,$3,$4,$5,$6)`,
      [sid, r.id, 'PAY-' + r.id, r.d, -Number(r.amount), '回款 ' + (r.method || '')]
    );
  }
  for (const r of reb.rows) {
    await q(
      `INSERT INTO statement_items (statement_id, kind, ref_id, ref_no, happen_date, amount, note)
       VALUES ($1,'rebate',$2,$3,$4,$5,$6)`,
      [sid, r.id, 'REB-' + r.id, r.d, -Number(r.amount), '返利抵扣 ' + (r.period || '')]
    );
  }

  return {
    id: sid, customer_id: customerId, period,
    begin_amount: begin, order_amount: orderSum, payment_amount: paySum,
    rebate_amount: rebSum, end_amount: end,
  };
}

async function generateAll(q, period) {
  const cs = await q(`SELECT id FROM customers WHERE status <> '暂停' ORDER BY id`);
  const out = [];
  for (const c of cs.rows) {
    try {
      out.push(await generate({ query: q }, { customerId: c.id, period }));
    } catch (e) {
      out.push({ customer_id: c.id, error: e.message });
    }
  }
  return out;
}

async function detail(id, q = query) {
  const s = await q(
    `SELECT s.*, c.name AS customer_name FROM statements s
     JOIN customers c ON c.id = s.customer_id WHERE s.id = $1`,
    [id]
  );
  if (!s.rows.length) return null;
  const items = await q(
    `SELECT id, statement_id, kind, ref_id, ref_no,
            to_char(happen_date, 'YYYY-MM-DD') AS happen_date,
            amount, note
     FROM statement_items WHERE statement_id = $1 ORDER BY happen_date, id`,
    [id]
  );
  return { ...s.rows[0], items: items.rows };
}

module.exports = { generate, generateAll, detail, money };
