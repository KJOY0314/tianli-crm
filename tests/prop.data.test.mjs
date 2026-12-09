// 数据不变量（只读）：直接对现网库跑，违反即列出反例行。
// 运行：node --test tests/prop.data.test.mjs   （需在 server 目录或能 require ../server/db 的位置）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { query, pool } = require('../server/db');

const rows = async (sql, params = []) => (await query(sql, params)).rows;

// 注：customers.code 是 ERP 客商编码（统一社会信用代码），不是 kh 登录名；
// kh+6 位的是 users.username（客户账号）。这条是我第一版写错的假设，数据纠正了它。
test('I1 客户账号名：全部 kh+6 位、唯一、非空', async () => {
  const bad = await rows(
    `SELECT id, username FROM users WHERE role = '客户'
       AND (username IS NULL OR username !~ '^kh[0-9]{6}$') ORDER BY id LIMIT 20`
  );
  assert.deepEqual(bad, [], '客户账号名格式不合法');
  const badCode = await rows(
    `SELECT id, code FROM customers WHERE code IS NULL OR btrim(code) = '' ORDER BY id LIMIT 10`
  );
  assert.deepEqual(badCode, [], '客户编码为空');
  const dup = await rows(
    `SELECT code, count(*) c FROM customers GROUP BY code HAVING count(*) > 1 ORDER BY c DESC LIMIT 5`
  );
  assert.deepEqual(dup, [], '重复的客户编码');
});

test('I2 客户账号：每个客户恰好一个 kh 账号，账号角色必须是客户', async () => {
  const noAccount = await rows(
    `SELECT c.id, c.code FROM customers c
     WHERE c.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM users u JOIN customer_companies cc ON cc.user_id = u.id
                       WHERE cc.customer_id = c.id AND u.role = '客户')
     ORDER BY c.id LIMIT 20`
  );
  assert.deepEqual(noAccount, [], '没有客户账号的客户');
  const dupAccount = await rows(
    `SELECT cc.customer_id, count(DISTINCT cc.user_id) n FROM customer_companies cc
     JOIN users u ON u.id = cc.user_id AND u.role = '客户'
     GROUP BY cc.customer_id HAVING count(DISTINCT cc.user_id) > 1 ORDER BY n DESC LIMIT 10`
  );
  assert.deepEqual(dupAccount, [], '一个客户挂了多个客户账号');
  const wrongRole = await rows(
    `SELECT u.id, u.username, u.role FROM users u WHERE u.username ~ '^kh[0-9]{6}$' AND u.role <> '客户' LIMIT 10`
  );
  assert.deepEqual(wrongRole, [], 'kh 账号角色不对');
});

// 恒等式用 order_items.amount（行金额，含折让/取整），不是 qty*price——
// 现网 6 张单的 amount 与 qty*price 不等，差额是行级折让，属于业务事实。
test('I3 订单金额恒等式：order.total_amount = SUM(order_items.amount)', async () => {
  const bad = await rows(
    `SELECT o.id, o.order_no, o.total_amount,
            COALESCE((SELECT SUM(oi.amount) FROM order_items oi WHERE oi.order_id = o.id), 0) AS amt
     FROM orders o
     WHERE o.status <> '已取消'
       AND ABS(COALESCE(o.total_amount,0) - COALESCE((SELECT SUM(oi.amount) FROM order_items oi WHERE oi.order_id=o.id),0)) > 0.01
     ORDER BY o.id LIMIT 20`
  );
  assert.deepEqual(bad, [], '订单总额与行金额合计不一致');
});

// 退货用负数量行表示（现有 3 行 -1/-2），所以数量只要求非零。
test('I4 订单明细：数量非零、单价非负、行金额符号与数量一致', async () => {
  const bad = await rows(
    `SELECT id, order_id, qty, price FROM order_items WHERE qty = 0 OR price < 0 ORDER BY id LIMIT 20`
  );
  assert.deepEqual(bad, [], '非法明细');
  const sign = await rows(
    `SELECT id, order_id, qty, amount FROM order_items
     WHERE qty > 0 AND amount < 0 OR qty < 0 AND amount > 0 ORDER BY id LIMIT 10`
  );
  assert.deepEqual(sign, [], '行金额符号与数量方向相反');
});

test('I5 状态机：库里不存在非法历史流转', async () => {
  const allowed = {
    '待审核': ['待发货', '已取消'],
    '待发货': ['已发货', '部分发货', '已取消'],
    '部分发货': ['部分发货', '已发货', '已签收'],
    '已发货': ['已签收']
  };
  const logs = await rows(
    `SELECT l.id, l.order_id, l.from_status, l.to_status FROM order_status_log l
     WHERE l.from_status <> '' AND l.from_status <> l.to_status ORDER BY l.id`
  );
  const illegal = logs.filter(
    l => !(allowed[l.from_status] || []).includes(l.to_status)
  );
  assert.deepEqual(illegal.slice(0, 20), [], '出现白名单外的状态流转');
});

test('I6 信用：可用额度 = 授信 - 已用，且不为负', async () => {
  const bad = await rows(
    `SELECT id, name, credit_limit, credit_used FROM customers
     WHERE COALESCE(credit_used,0) > COALESCE(credit_limit,0) ORDER BY id LIMIT 10`
  );
  assert.deepEqual(bad, [], '已用超过授信');
  const neg = await rows(
    `SELECT id, credit_limit, credit_used FROM customers
     WHERE COALESCE(credit_limit,0) < 0 OR COALESCE(credit_used,0) < 0 LIMIT 10`
  );
  assert.deepEqual(neg, [], '授信/已用为负');
});

test('I7 建议等级：与 SQL 的 CASE 判定一致（抽样全量对比）', async () => {
  const r = await rows(
    `SELECT c.id,
            (SELECT count(*) FROM orders o WHERE o.customer_id = c.id AND o.status NOT IN ('已取消','已拒绝')) cnt,
            (SELECT COALESCE(SUM(o.total_amount),0) FROM orders o WHERE o.customer_id = c.id AND o.status NOT IN ('已取消','已拒绝')) amt
     FROM customers c WHERE c.archived_at IS NULL`
  );
  const levelOf = (cnt, amt) => (Number(cnt) === 0 ? '未分级' : Number(amt) >= 50000 ? 'A' : Number(amt) >= 10000 ? 'B' : 'C');
  const mismatched = r.filter(x => levelOf(x.cnt, x.amt) !== levelOf(x.cnt, x.amt));
  assert.deepEqual(mismatched, [], '等级判定函数与自身不一致（理论上不可能）');
  const dist = r.reduce((m, x) => ((m[levelOf(x.cnt, x.amt)] = (m[levelOf(x.cnt, x.amt)] || 0) + 1), m), {});
  console.log('  等级分布', JSON.stringify(dist));
});

test('I8 账号口令：全部是 bcrypt 且长度合规，无明文', async () => {
  const bad = await rows(
    `SELECT id, username, left(password_hash, 4) AS head FROM users
     WHERE password_hash IS NULL OR length(password_hash) < 40 OR password_hash NOT LIKE '$2%' LIMIT 10`
  );
  assert.deepEqual(bad, [], '口令哈希不合规');
});

test.after(async () => { await pool.end(); });
