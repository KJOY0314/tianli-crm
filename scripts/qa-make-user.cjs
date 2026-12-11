// 在服务器 /var/www/crm/server 下运行：node qa-make-user.mjs
// 造一个测试客户账号，验证「首次登录强制改密」
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
require('dotenv').config();

const USER = process.argv[2] || 'qa_kh';
const PASS = process.argv[3] || 'Tianli@2026';

(async () => {
  const p = new Pool({ connectionString: process.env.DATABASE_URL });
  const hash = bcrypt.hashSync(PASS, 10);
  await p.query('DELETE FROM users WHERE username=$1', [USER]);
  await p.query(
    "INSERT INTO users (username,password_hash,name,role,data_scope,must_change_password) VALUES ($1,$2,$3,'客户','',true)",
    [USER, hash, '测试客户']
  );
  const r = await p.query('SELECT id,username,must_change_password FROM users WHERE username=$1', [USER]);
  console.log('created', r.rows[0]);
  await p.end();
})();
