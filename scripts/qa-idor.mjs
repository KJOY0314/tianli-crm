// 在 /var/www/crm/server 下运行：node qa-idor.mjs
// 临时改 kh000001 的密码，验证客户账号能否越权读到别人的数据，结束后恢复原哈希。
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
require('dotenv').config();

const BASE = 'https://tianlidl.cn';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

(async () => {
  const { rows } = await pool.query("SELECT id, password_hash FROM users WHERE username='kh000001' AND role='客户'");
  if (!rows.length) { console.log('找不到 kh000001'); process.exit(1); }
  const orig = rows[0].password_hash;
  const tmpPass = 'QaTest@20261211';
  await pool.query('UPDATE users SET password_hash=$1, must_change_password=false WHERE id=$2',
    [bcrypt.hashSync(tmpPass, 10), rows[0].id]);

  try {
    const lr = await fetch(BASE + '/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'kh000001', password: tmpPass })
    });
    const lj = await lr.json();
    if (!lj.token) { console.log('登录失败：', JSON.stringify(lj).slice(0, 200)); return; }
    console.log('登录成功，角色=', lj.user.role, ' name=', lj.user.name);

    const urls = ['/api/orders', '/api/customers', '/api/statements', '/api/accounts',
      '/api/reports/summary', '/api/orders?customer_id=1', '/api/customers?keyword=天津',
      '/api/pricing', '/api/mall/products', '/api/aftersales'];
    for (const u of urls) {
      const r = await fetch(BASE + u, { headers: { Authorization: 'Bearer ' + lj.token } });
      const t = await r.text();
      let n = 0, note = '';
      try {
        const j = JSON.parse(t);
        if (Array.isArray(j)) n = j.length;
        else if (j && Array.isArray(j.rows)) n = j.rows.length;
        else if (j && Array.isArray(j.items)) n = j.items.length;
        else note = Object.keys(j || {}).slice(0, 5).join(',');
      } catch { note = t.slice(0, 60); }
      console.log(`${r.status}  ${u}  条数=${n} ${note ? '| ' + note : ''}`);
    }
  } finally {
    await pool.query('UPDATE users SET password_hash=$1 WHERE id=$2', [orig, rows[0].id]);
    const chk = await pool.query("SELECT password_hash FROM users WHERE username='kh000001'");
    console.log('哈希恢复：', chk.rows[0].password_hash === orig ? '一致' : '不一致！');
    await pool.end();
  }
})();
