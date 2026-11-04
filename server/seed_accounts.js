// 生产初始化（幂等，可重复执行）：
//   1) 客户表加「code」列（客商编码，导入幂等用）
//   2) 清空示例业务数据
//   3) 删除除 boss 外的所有账号
//   4) 建立正式账号（密码统一 123456）
// 用法：node seed_accounts.js
const { pool } = require('./db');

async function main() {
  const cli = await pool.connect();
  try {
    // 1) 客户表加 code 列 + 唯一索引（用于导入按客商编码去重）
    await cli.query('ALTER TABLE customers ADD COLUMN IF NOT EXISTS code TEXT');
    await cli.query('CREATE UNIQUE INDEX IF NOT EXISTS customers_code_uniq ON customers (code)');

    // 2) 清空业务数据（TRUNCATE 自动处理外键顺序，并重置自增序列）
    await cli.query(
      'TRUNCATE order_items, orders, customer_files, contracts, visits, punches, ' +
      'receivables, payments, rebates, damage_compensations, customers, products RESTART IDENTITY CASCADE'
    );

    // 3) 删除除 boss 外的所有账号
    await cli.query("DELETE FROM users WHERE username <> 'boss'");

    // 4) 建立正式账号
    const accounts = [
      ['业务员1', '业务员'], ['业务员2', '业务员'], ['业务员3', '业务员'],
      ['内勤1', '内勤'], ['内勤2', '内勤'], ['内勤3', '内勤'],
      ['财务1', '财务'],
      ['经销商1', '客户'],
      ['管理层1', '管理层'], ['管理层2', '管理层'], ['管理层3', '管理层'],
    ];
    for (const [name, role] of accounts) {
      await cli.query(
        "INSERT INTO users (username, password_hash, name, role, data_scope) VALUES ($1, crypt('123456', gen_salt('bf')), $1, $2, '全公司') ON CONFLICT (username) DO UPDATE SET name=$1, role=$2, data_scope='全公司'",
        [name, role]
      );
    }

    const users = await cli.query('SELECT id, username, name, role FROM users ORDER BY id');
    const counts = await cli.query('SELECT (SELECT count(*) FROM customers) AS customers, (SELECT count(*) FROM products) AS products, (SELECT count(*) FROM orders) AS orders');
    console.log('===== 当前账号 =====');
    users.rows.forEach(u => console.log(`${u.id}\t${u.username}\t${u.name}\t${u.role}`));
    console.log('===== 业务数据量（应为 0）=====', JSON.stringify(counts.rows[0]));
  } finally {
    cli.release();
  }
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
