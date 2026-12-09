// 属性测试（纯函数，不连库）：把踩过的 bug 变成"对所有输入都成立"的断言。
// 运行：node --test tests/prop.logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { can, FLOW } = require('../server/lib/orderFlow');
const { pickLock, pickTier, money, dayStr } = require('../server/lib/pricing');

// —— 可复现的伪随机（不引入依赖）——
function rng(seed = 20261209) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const dateOf = (r, y = 2026) => `${y}-${String(int(r, 1, 12)).padStart(2, '0')}-${String(int(r, 1, 28)).padStart(2, '0')}`;

// 建议等级：与 customers.js 里 SQL 的 CASE 一一对应
const levelOf = (count, amount) =>
  count === 0 ? '未分级' : amount >= 50000 ? 'A' : amount >= 10000 ? 'B' : 'C';

test('P1 状态机：只允许白名单流转，终态不可再变', () => {
  const states = Object.keys(FLOW);
  const r = rng(1);
  for (let i = 0; i < 5000; i++) {
    const from = pick(r, states);
    const to = pick(r, states);
    const expected = (FLOW[from] || []).includes(to);
    assert.equal(can(from, to), expected, `${from}→${to}`);
    if (from === '已签收' || from === '已取消') assert.equal(can(from, to), false, `终态 ${from} 不可变为 ${to}`);
  }
  // 已签收只能来自发货完成
  const froms = states.filter(s => can(s, '已签收'));
  assert.deepEqual(froms.sort(), ['已发货', '部分发货'].sort());
});

test('P2 价格锁：命中当且仅当日期落在区间内；区间外永不命中', () => {
  const r = rng(2);
  for (let i = 0; i < 3000; i++) {
    const s = dateOf(r);
    const e = dateOf(r);
    const [start, end] = s <= e ? [s, e] : [e, s];
    const ds = dateOf(r);
    const locks = [{ product_id: 7, scope: 'customer', s: start, e: end, price: 10 }];
    const hit = pickLock(locks, 7, ds);
    const inside = ds >= start && ds <= end;
    assert.equal(!!hit, inside, `${ds} 在 [${start},${end}] 内应命中=${inside}`);
    if (!inside) assert.equal(hit, null);
  }
  // 无区间限制视为永久有效
  assert.ok(pickLock([{ product_id: 7, scope: 'all', s: null, e: null }], 7, '2020-01-01'));
});

test('P3 阶梯价：数量达不到门槛的阶梯永不被选中；客户级优先于等级级', () => {
  const r = rng(3);
  for (let i = 0; i < 2000; i++) {
    const tiers = [
      { product_id: 7, scope: 'level', min_qty: 0, s: null, e: null, price: 20 },
      { product_id: 7, scope: 'level', min_qty: 100, s: null, e: null, price: 18 },
      { product_id: 7, scope: 'customer', min_qty: int(r, 0, 200), s: null, e: null, price: 15 }
    ];
    const qty = int(r, 0, 300);
    const hit = pickTier(tiers, 7, qty, '2026-06-01');
    assert.ok(hit);
    assert.ok(qty >= hit.min_qty, `选中阶梯门槛 ${hit.min_qty} 不能大于数量 ${qty}`);
    const customerTier = tiers.find(t => t.scope === 'customer');
    if (qty >= customerTier.min_qty) assert.equal(hit.scope, 'customer', '客户专属阶梯应优先');
    else assert.notEqual(hit.scope, 'customer');
  }
});

test('P4 建议等级边界：0/9999.99/10000/49999.99/50000 两侧不串档', () => {
  assert.equal(levelOf(0, 0), '未分级', '无订单一律未分级，即使金额为 0');
  assert.equal(levelOf(1, 0), 'C');
  assert.equal(levelOf(1, 9999.99), 'C');
  assert.equal(levelOf(1, 10000), 'B');
  assert.equal(levelOf(1, 49999.99), 'B');
  assert.equal(levelOf(1, 50000), 'A');
  assert.equal(levelOf(99, 1e9), 'A');
});

test('P5 金额：两位小数幂等，累加不产生漂移', () => {
  const r = rng(5);
  for (let i = 0; i < 2000; i++) {
    const vals = Array.from({ length: 20 }, () => Math.round(r() * 100000) / 100);
    const sum = vals.reduce((a, b) => a + b, 0);
    assert.equal(money(money(sum)), money(sum), 'money 必须幂等');
    assert.ok(Math.abs(money(sum) - sum) < 0.011, `四舍五入误差应小于 1 分：${sum} vs ${money(sum)}`);
  }
  assert.equal(money('3.005'), 3.01);
  assert.equal(money(null), 0);
  assert.equal(money('abc'), 0);
});

test('P6 日期串：任何 Date/字符串输入都产出 YYYY-MM-DD 且可逆', () => {
  const r = rng(6);
  for (let i = 0; i < 500; i++) {
    const ds = dateOf(r);
    assert.equal(dayStr(new Date(`${ds}T00:00:00`)), ds);
    assert.match(dayStr(ds), /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('P7 客户编码：kh + 6 位零填充，且唯一', () => {
  const code = id => 'kh' + String(id).padStart(6, '0');
  const r = rng(7);
  const byId = new Map();
  const byCode = new Map();
  for (let i = 0; i < 3000; i++) {
    const id = int(r, 1, 999998);
    const c = code(id);
    assert.match(c, /^kh\d{6}$/, `${id} → ${c}`);
    assert.equal(c.length, 8);
    if (byId.has(id)) assert.equal(byId.get(id), c, '同一客户必须得到同一编码');
    else {
      assert.equal(byCode.has(c), false, `不同客户不应撞码：${c}`);
      byId.set(id, c);
      byCode.set(c, id);
    }
  }
});
