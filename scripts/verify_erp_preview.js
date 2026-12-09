// 线上只读预检：直接用三张真实 ERP 表调用生产 /api/import/erp/*?preview，不写库。
const fs = require('fs');
const path = require('path');

const BASE = process.env.CRM_BASE || 'http://47.94.5.75';
const ROOT = path.resolve(__dirname, '..', '..');

async function login() {
  const r = await fetch(BASE + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'boss', password: '123456' }),
  });
  const j = await r.json();
  if (!j.token) throw new Error('login failed: ' + JSON.stringify(j));
  return j.token;
}

async function preview(token, endpoint, file) {
  const p = path.join(ROOT, file);
  const b64 = fs.readFileSync(p).toString('base64');
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/import/erp/' + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ data: 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,' + b64, preview: true }),
  });
  const txt = await r.text();
  let j;
  try { j = JSON.parse(txt); } catch { j = { raw: txt.slice(0, 400) }; }
  return { endpoint, file, status: r.status, ms: Date.now() - t0, body: j };
}

(async () => {
  const token = await login();
  const cases = [
    ['products', '存货管理档案.xlsx'],
    ['stock', '现存量明细.xlsx'],
    ['prices', '销售明细.xlsx'],
    ['orders', '销售明细.xlsx'],
  ];
  const out = [];
  for (const [ep, f] of cases) {
    try { out.push(await preview(token, ep, f)); }
    catch (e) { out.push({ endpoint: ep, file: f, error: String(e && e.message || e) }); }
  }
  const brief = out.map(o => {
    const b = o.body || {};
    const keep = {};
    for (const k of ['preview', 'total', 'create', 'created', 'update', 'updated', 'existing', 'missing', 'missingCustomers', 'missingProducts', 'noPrice', 'active', 'inactive', 'orders', 'rows', 'totalAmount', 'netTotal', 'grossTotal', 'giftAmount', 'error', 'raw']) {
      if (b[k] !== undefined) keep[k] = b[k];
    }
    return { endpoint: o.endpoint, file: o.file, status: o.status, ms: o.ms, ...keep };
  });
  console.log(JSON.stringify({ base: BASE, at: new Date().toISOString(), results: brief }, null, 2));
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'erp-preview-prod.json'), JSON.stringify(out, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
