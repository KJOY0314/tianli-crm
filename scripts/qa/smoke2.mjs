// 第二轮：越权（IDOR）与写接口权限矩阵
const args = process.argv.slice(2);
const BASE = (() => { const i = args.indexOf('--base'); return i > -1 ? args[i + 1] : 'https://tianlidl.cn'; })();

const ACC = {
  neiqin: ['neiqin', 'Tianli@2026'], ywy: ['qa_ywy', 'Tianli@2026'],
  cang: ['qa_cang', 'Tianli@2026'], cw: ['qa_cw', 'Tianli@2026'], cust: ['qa_cust', 'Tianli@2026'],
};

async function login(u, p) {
  const r = await fetch(BASE + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
  const j = await r.json().catch(() => ({}));
  return j.token || null;
}
const call = (t, m, p, b) => fetch(BASE + p, {
  method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}),
  body: b ? JSON.stringify(b) : undefined,
}).then(async r => ({ code: r.status, body: await r.json().catch(() => null) }));

(async () => {
  const T = {};
  for (const [k, v] of Object.entries(ACC)) T[k] = await login(v[0], v[1]);

  const out = [];
  const add = (what, who, code, extra) => out.push({ what, who, code, extra: extra || '' });

  // 取一条不属于 qa_cust 的订单与客户
  const allOrders = await call(T.neiqin, 'GET', '/api/orders');
  const orders = Array.isArray(allOrders.body) ? allOrders.body : (allOrders.body.rows || []);
  const otherOrder = orders.find(o => o.id);
  const custs = await call(T.neiqin, 'GET', '/api/customers?limit=5');
  const clist = Array.isArray(custs.body) ? custs.body : (custs.body.rows || []);
  const otherCust = clist.find(c => c.id);

  // ---------- IDOR：客户读他人数据 ----------
  if (otherOrder) {
    const r = await call(T.cust, 'GET', '/api/orders/' + otherOrder.id);
    add('客户读他人订单详情 GET /orders/' + otherOrder.id, 'cust', r.code, JSON.stringify(r.body || {}).slice(0, 60));
    const lg = await call(T.cust, 'GET', `/api/orders/${otherOrder.id}/logs`);
    add('客户读他人订单日志', 'cust', lg.code);
  }
  if (otherCust) {
    const r = await call(T.cust, 'GET', '/api/customers/' + otherCust.id);
    add('客户读他人客户档案', 'cust', r.code);
    const r2 = await call(T.cust, 'GET', '/api/customers/' + otherCust.id + '/credit-ledger');
    add('客户读他人授信流水', 'cust', r2.code);
  }

  // ---------- 客户写员工数据 ----------
  const cw1 = await call(T.cust, 'POST', '/api/orders', { customer_id: otherCust && otherCust.id, items: [{ product_id: 1, qty: 1, price: 1 }] });
  add('客户下单（应为 200，落到自己公司）', 'cust', cw1.code, JSON.stringify(cw1.body || {}).slice(0, 70));
  if (cw1.body && cw1.body.id) await call(T.neiqin, 'POST', `/api/orders/${cw1.body.id}/cancel`, { reason: 'QA清理' });

  // ---------- 写接口权限矩阵（非对应岗位调用） ----------
  const payloads = [
    ['POST', '/api/contracts', { customer_id: otherCust && otherCust.id, contract_no: 'QA2-' + Date.now(), name: 'QA合同2', start_date: '2026-12-01', end_date: '2027-12-01' }],
    ['POST', '/api/statements', { customer_id: otherCust && otherCust.id }],
    ['POST', '/api/rebates/policies', { name: 'QA政策', base: 'amount', rate: 1 }],
    ['POST', '/api/pricing/customer', { customer_id: otherCust && otherCust.id, product_id: 1, price: 1 }],
    ['POST', '/api/import/erp/preview', {}],
    ['PUT', '/api/settings', { key: 'x', value: '1' }],
    ['POST', '/api/stock/initial', { product_id: 1, qty: 0 }],
    ['GET', '/api/accounts/bulk/preview', null],
    ['GET', '/api/finance/summary', null],
  ];
  for (const who of ['cang', 'ywy', 'cw']) {
    for (const [m, p, b] of payloads) {
      const r = await call(T[who], m, p, b);
      add(`${m} ${p}`, who, r.code, JSON.stringify(r.body || {}).slice(0, 50));
    }
  }

  // ---------- 合同越权改删 ----------
  const mk = await call(T.neiqin, 'POST', '/api/contracts', { customer_id: otherCust && otherCust.id, contract_no: 'QA3-' + Date.now(), name: 'QA合同3', start_date: '2026-12-01', end_date: '2027-12-01' });
  const ctid = mk.body && mk.body.id;
  if (ctid) {
    const u = await call(T.cang, 'PUT', '/api/contracts/' + ctid, { name: 'QA被仓库改了' });
    add('PUT /contracts/:id 仓库改合同', 'cang', u.code);
    const d = await call(T.ywy, 'DELETE', '/api/contracts/' + ctid);
    add('DELETE /contracts/:id 业务员删合同', 'ywy', d.code);
    await call(T.neiqin, 'DELETE', '/api/contracts/' + ctid);
  }

  const pad = (s, n) => String(s).padEnd(n, ' ');
  console.log('项目数', out.length);
  for (const r of out) console.log(pad(r.who, 7) + pad(r.code, 5) + pad(r.what, 46) + r.extra);
})();
