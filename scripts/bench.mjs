// bench.mjs —— 接口基线：登录一次，每个 GET 打 N 次，报 p50/p95 和响应体大小
// 用法：node scripts/bench.mjs --base https://tianlidl.cn --user neiqin --pass '口令' [--n 20]
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, [])
);
const BASE = args.base || 'http://127.0.0.1:3000';
const N = Number(args.n || 20);

const ENDPOINTS = [
  '/api/me',
  '/api/customers',
  '/api/accounts',
  '/api/products',
  '/api/orders',
  '/api/stock',
  '/api/reports/summary',
  '/api/statements',
  '/api/rebates',
  '/api/aftersales',
  '/api/pricing',
  '/api/orgs',
  '/api/mall/products'
];

const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function main() {
  const loginRes = await fetch(`${BASE}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: args.user, password: args.pass })
  });
  const login = await loginRes.json();
  if (!login.token) throw new Error('登录失败：' + JSON.stringify(login).slice(0, 120));
  const H = { authorization: `Bearer ${login.token}` };

  console.log(`base=${BASE}  n=${N}  账号=${args.user}`);
  console.log('endpoint'.padEnd(26), 'p50'.padStart(8), 'p95'.padStart(8), 'max'.padStart(8), 'body'.padStart(9), 'rows');
  for (const ep of ENDPOINTS) {
    const times = [];
    let bytes = 0, rows = '-';
    for (let i = 0; i < N; i++) {
      const t0 = process.hrtime.bigint();
      const r = await fetch(`${BASE}${ep}`, { headers: H });
      const body = await r.text();
      times.push(Number(process.hrtime.bigint() - t0) / 1e6);
      bytes = body.length;
      if (i === 0) {
        try {
          const j = JSON.parse(body);
          const arr = Array.isArray(j) ? j : j.items || j.rows || j.data;
          if (Array.isArray(arr)) rows = arr.length;
        } catch {}
      }
    }
    console.log(
      ep.padEnd(26),
      pct(times, 50).toFixed(0).padStart(8),
      pct(times, 95).toFixed(0).padStart(8),
      Math.max(...times).toFixed(0).padStart(8),
      `${(bytes / 1024).toFixed(0)}K`.padStart(9),
      String(rows).padStart(5)
    );
  }
}
main().catch(e => { console.error('✗', e.message); process.exit(1); });
