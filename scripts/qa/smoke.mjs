// 全模块 × 多角色 冒烟与权限矩阵
// 运行：node scripts/qa/smoke.mjs --base https://tianlidl.cn [--user neiqin] [--pass ...]
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i > -1 ? args[i + 1] : d; };
const BASE = arg('base', 'https://tianlidl.cn');

const ACCOUNTS = {
  neiqin: { user: arg('user', 'neiqin'), pass: arg('pass', 'Tianli@2026') },
  ywy: { user: 'qa_ywy', pass: 'Tianli@2026' },
  cang: { user: 'qa_cang', pass: 'Tianli@2026' },
  cw: { user: 'qa_cw', pass: 'Tianli@2026' },
  cust: { user: 'qa_cust', pass: 'Tianli@2026' },
};

async function login(u, p) {
  const r = await fetch(BASE + '/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, password: p }),
  });
  const j = await r.json().catch(() => ({}));
  return j.token ? { token: j.token, user: j.user } : null;
}

function api(token, method, path, body) {
  return fetch(BASE + path, {
    method,
    headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: body ? JSON.stringify(body) : undefined,
  }).then(async r => ({ code: r.status, body: await r.json().catch(() => null) }));
}

const rows = [];
function record(group, action, who, expect, got, note) {
  const ok = Array.isArray(expect) ? expect.includes(got) : expect === got;
  rows.push({ group, action, who, expect, got, ok, note: note || '' });
}

(async () => {
  const S = {};
  for (const [k, v] of Object.entries(ACCOUNTS)) {
    S[k] = await login(v.user, v.pass);
  }
  const T = k => (S[k] ? S[k].token : null);

  // ---------- 1. 未登录 ----------
  for (const p of ['/api/customers', '/api/orders', '/api/users', '/api/stock']) {
    const r = await api(null, 'GET', p);
    record('未登录', 'GET ' + p, '-', 401, r.code);
  }

  // ---------- 2. 客户账号越权 ----------
  for (const p of ['/api/customers', '/api/users', '/api/orders', '/api/stock', '/api/accounts']) {
    const r = await api(T('cust'), 'GET', p);
    record('客户越权', 'GET ' + p, '客户', 403, r.code);
  }
  const mallList = await api(T('cust'), 'GET', '/api/mall/products');
  record('客户越权', 'GET /api/mall/products', '客户', [200], mallList.code);

  // ---------- 3. 员工读取 ----------
  for (const p of ['/api/customers', '/api/products', '/api/stock', '/api/orders', '/api/dashboard/summary']) {
    for (const who of ['neiqin', 'ywy', 'cang', 'cw']) {
      const r = await api(T(who), 'GET', p);
      record('员工读取', 'GET ' + p, who, [200], r.code);
    }
  }

  // ---------- 4. 账号管理权限（users:read / users:manage） ----------
  for (const who of ['neiqin', 'ywy', 'cang', 'cw']) {
    const r = await api(T(who), 'GET', '/api/users');
    record('账号管理', 'GET /api/users', who, 403, r.code);
  }

  // ---------- 5. 客户档案增删（内勤可，其余 403） ----------
  const qaName = 'QA测试客户_' + Date.now();
  const cCreate = await api(T('neiqin'), 'POST', '/api/customers', { name: qaName, phone: '13800000000' });
  record('客户档案', 'POST /api/customers', 'neiqin', [200, 201], cCreate.code);
  const cid = cCreate.body && (cCreate.body.id || (cCreate.body.customer && cCreate.body.customer.id));
  for (const who of ['ywy', 'cang', 'cw', 'cust']) {
    const r = await api(T(who), 'POST', '/api/customers', { name: qaName + '_x' });
    record('客户档案', 'POST /api/customers', who, 403, r.code);
  }
  if (cid) {
    const r = await api(T('neiqin'), 'DELETE', '/api/customers/' + cid);
    record('客户档案', 'DELETE /api/customers/:id', 'neiqin', [200, 204], r.code);
  } else {
    record('客户档案', 'DELETE /api/customers/:id', 'neiqin', [200, 204], 'skip: 未取到 id');
  }

  // ---------- 6. 公告 ----------
  const aCreate = await api(T('neiqin'), 'POST', '/api/announcements', { title: 'QA公告_' + Date.now(), content: 'QA', active: false });
  record('公告', 'POST /api/announcements', 'neiqin', [200, 201], aCreate.code);
  const aid = aCreate.body && aCreate.body.id;
  for (const who of ['ywy', 'cang', 'cw', 'cust']) {
    const r = await api(T(who), 'POST', '/api/announcements', { title: 'QA_x', content: 'x' });
    record('公告', 'POST /api/announcements', who, 403, r.code);
  }
  if (aid) {
    const r = await api(T('neiqin'), 'DELETE', '/api/announcements/' + aid);
    record('公告', 'DELETE /api/announcements/:id', 'neiqin', [200, 204], r.code);
  }

  // ---------- 7. 库存调整 ----------
  const prods = await api(T('neiqin'), 'GET', '/api/products?limit=1');
  const pid = prods.body && (prods.body[0] ? prods.body[0].id : (prods.body.rows ? prods.body.rows[0].id : null));
  if (pid) {
    for (const who of ['neiqin', 'cang', 'cw', 'ywy', 'cust']) {
      const r = await api(T(who), 'POST', '/api/stock/adjust', { product_id: pid, delta: 0, reason: 'QA' });
      // delta=0 应 400（参数校验），重点看是否 403
      record('库存调整', 'POST /api/stock/adjust(delta=0)', who, who === 'cust' ? 403 : [400], r.code, 'delta=0 用于只验权限，不落库');
    }
  }

  // ---------- 8. 订单全流程（内勤） ----------
  const custList = await api(T('neiqin'), 'GET', '/api/customers?limit=1');
  const anyCid = custList.body && (custList.body[0] ? custList.body[0].id : (custList.body.rows ? custList.body.rows[0].id : null));
  if (pid && anyCid) {
    const oCreate = await api(T('neiqin'), 'POST', '/api/orders', {
      customer_id: anyCid, items: [{ product_id: pid, qty: 1, price: 1 }], remark: 'QA冒烟',
    });
    record('订单流程', 'POST /api/orders', 'neiqin', [200, 201], oCreate.code, JSON.stringify(oCreate.body || {}).slice(0, 80));
    const oid = oCreate.body && (oCreate.body.id || (oCreate.body.order && oCreate.body.order.id));
    if (oid) {
      const audit = await api(T('neiqin'), 'POST', `/api/orders/${oid}/audit`, { approve: true });
      record('订单流程', 'POST /orders/:id/audit', 'neiqin', [200], audit.code, JSON.stringify(audit.body || {}).slice(0, 60));
      const ship = await api(T('cang'), 'POST', `/api/orders/${oid}/ship`, { express_company: 'QA', express_no: 'QA' + Date.now() });
      record('订单流程', 'POST /orders/:id/ship', 'cang', [200], ship.code, JSON.stringify(ship.body || {}).slice(0, 60));
      const cancel = await api(T('neiqin'), 'POST', `/api/orders/${oid}/cancel`, { reason: 'QA冒烟' });
      record('订单流程', 'POST /orders/:id/cancel', 'neiqin', [200], cancel.code, JSON.stringify(cancel.body || {}).slice(0, 60));
      const del = await api(T('neiqin'), 'DELETE', `/api/orders/${oid}`);
      record('订单流程', 'DELETE /orders/:id', 'neiqin', [200, 204], del.code, JSON.stringify(del.body || {}).slice(0, 60));
    }
  }

  // ---------- 9. 拜访（业务员） ----------
  if (anyCid) {
    const v = await api(T('ywy'), 'POST', '/api/visits', { customer_id: anyCid, content: 'QA拜访' });
    record('拜访', 'POST /api/visits', 'ywy', [200, 201], v.code);
    const vid = v.body && v.body.id;
    if (vid) {
      const d = await api(T('ywy'), 'DELETE', '/api/visits/' + vid);
      record('拜访', 'DELETE /api/visits/:id', 'ywy', [200, 204], d.code);
    }
    const vc = await api(T('cust'), 'POST', '/api/visits', { customer_id: anyCid, content: 'QA' });
    record('拜访', 'POST /api/visits', 'cust', 403, vc.code);
  }

  // ---------- 10. 合同（检查是否有权限门） ----------
  if (anyCid) {
    const ct = await api(T('ywy'), 'POST', '/api/contracts', {
      customer_id: anyCid, contract_no: 'QA-' + Date.now(), name: 'QA合同',
      start_date: '2026-12-01', end_date: '2027-12-01',
    });
    record('合同', 'POST /api/contracts', 'ywy', 403, ct.code, '业务员写合同是否为权限漏洞待判定');
    const ctid = ct.body && ct.body.id;
    if (ctid) { await api(T('neiqin'), 'DELETE', '/api/contracts/' + ctid); }
  }

  // ---------- 输出 ----------
  const bad = rows.filter(r => !r.ok);
  const pad = (s, n) => String(s).padEnd(n, ' ');
  console.log('总数', rows.length, '不符合预期', bad.length);
  console.log(pad('组', 10) + pad('动作', 34) + pad('角色', 8) + pad('期望', 8) + pad('实际', 6) + '备注');
  for (const r of rows) {
    if (r.ok) continue;
    console.log(pad(r.group, 10) + pad(r.action, 34) + pad(r.who, 8) + pad(JSON.stringify(r.expect), 8) + pad(r.got, 6) + r.note);
  }
  console.log('--- 全部明细 ---');
  for (const r of rows) console.log((r.ok ? 'OK  ' : 'FAIL') + ' ' + r.group + ' | ' + r.action + ' | ' + r.who + ' | 期望' + JSON.stringify(r.expect) + ' 实际' + r.got + (r.note ? ' | ' + r.note : ''));
})();
