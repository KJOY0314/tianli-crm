// 价格解析：锁价 → 客户专属价 → 阶梯价(客户) → 阶梯价(等级) → 默认批发价
// 未配置任何价格体系时结果与旧逻辑完全一致（全部走 products.dist_price）。
const { query } = require('../db');

const money = n => Math.round((Number(n) || 0) * 100) / 100;
const dayStr = d => {
  const x = d instanceof Date ? d : new Date(d);
  const p = n => String(n).padStart(2, '0');
  return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
};

const covers = (ds, start, end) => (!start || String(start) <= ds) && (!end || String(end) >= ds);

const SCOPE_RANK = { customer: 1, level: 2, all: 3 };

function pickLock(locks, pid, ds) {
  const cand = locks.filter(l => (l.product_id == null || Number(l.product_id) === pid) && covers(ds, l.s, l.e));
  if (!cand.length) return null;
  cand.sort((a, b) => {
    const sp = Number(a.product_id) === pid ? 0 : 1;
    const sq = Number(b.product_id) === pid ? 0 : 1;
    if (sp !== sq) return sp - sq;
    return (SCOPE_RANK[a.scope] || 9) - (SCOPE_RANK[b.scope] || 9);
  });
  return cand[0];
}

function pickTier(tiers, pid, qty, ds) {
  const cand = tiers.filter(
    t => (t.product_id == null || Number(t.product_id) === pid)
      && covers(ds, t.s, t.e)
      && qty >= (Number(t.min_qty) || 0)
  );
  if (!cand.length) return null;
  cand.sort((a, b) => {
    const sa = a.scope === 'customer' ? 0 : 1;
    const sb = b.scope === 'customer' ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const ma = Number(a.min_qty) || 0;
    const mb = Number(b.min_qty) || 0;
    if (ma !== mb) return mb - ma;
    const pa = a.product_id == null ? 1 : 0;
    const pb = b.product_id == null ? 1 : 0;
    return pa - pb;
  });
  return cand[0];
}

// items: [{product_id, qty, gift}]  → [{product_id, name, unit, qty, price, source, base_price, min_order_qty, ok, error}]
async function quote({ customerId, items, date }, q = query) {
  const list = (items || [])
    .map(i => ({
      product_id: Number(i.product_id),
      qty: Number(i.qty) || 0,
      gift: Number(i.gift) || 0,
    }))
    .filter(i => i.product_id);
  if (!list.length) return [];

  const pids = [...new Set(list.map(i => i.product_id))];
  const ds = dayStr(date || new Date());

  const prodR = await q(
    `SELECT id, name, sku, unit, dist_price, min_order_qty, is_gift, cat_code, spec, packing, image
     FROM products WHERE id = ANY($1::int[])`,
    [pids]
  );
  const prodMap = new Map(prodR.rows.map(p => [Number(p.id), p]));

  let level = 'C';
  if (customerId) {
    const cR = await q('SELECT level FROM customers WHERE id = $1', [customerId]);
    if (cR.rows.length) level = cR.rows[0].level || 'C';
  }

  const [cpR, lockR, tierR] = customerId
    ? await Promise.all([
        q(
          `SELECT product_id, price, to_char(start_date,'YYYY-MM-DD') AS s, to_char(end_date,'YYYY-MM-DD') AS e
           FROM customer_prices WHERE customer_id = $1 AND product_id = ANY($2::int[])`,
          [customerId, pids]
        ),
        q(
          `SELECT id, scope, level, customer_id, product_id, price,
                  to_char(start_at,'YYYY-MM-DD') AS s, to_char(end_at,'YYYY-MM-DD') AS e
           FROM price_locks
           WHERE active = true
             AND start_at <= now() AND (end_at IS NULL OR end_at >= now())
             AND (product_id IS NULL OR product_id = ANY($1::int[]))
             AND (scope = 'all' OR (scope = 'customer' AND customer_id = $2) OR (scope = 'level' AND level = $3))`,
          [pids, customerId, level]
        ),
        q(
          `SELECT id, scope, level, customer_id, product_id, min_qty, price,
                  to_char(start_date,'YYYY-MM-DD') AS s, to_char(end_date,'YYYY-MM-DD') AS e
           FROM price_tiers
           WHERE active = true
             AND (product_id IS NULL OR product_id = ANY($1::int[]))
             AND ((scope = 'customer' AND customer_id = $2) OR (scope = 'level' AND level = $3))
             AND (start_date IS NULL OR start_date <= $4::date)
             AND (end_date IS NULL OR end_date >= $4::date)`,
          [pids, customerId, level, ds]
        ),
      ])
    : [[{ rows: [] }], [{ rows: [] }], [{ rows: [] }]];

  const cps = cpR.rows || [];
  const locks = lockR.rows || [];
  const tiers = tierR.rows || [];

  return list.map(it => {
    const p = prodMap.get(it.product_id);
    if (!p) {
      return { ...it, ok: false, error: '产品不存在或已删除', price: 0, source: '默认', base_price: 0 };
    }
    const base = money(p.dist_price);
    const minQty = Number(p.min_order_qty) || 0;
    // 赠品/物料：单价 0，不参与价格体系
    if (p.is_gift || it.gift) {
      return {
        product_id: it.product_id, name: p.name, sku: p.sku, unit: p.unit || '箱',
        qty: it.qty, price: 0, source: '默认', base_price: base, min_order_qty: minQty, ok: it.qty > 0,
        error: it.qty > 0 ? '' : '数量必须大于 0',
      };
    }
    let price = null;
    let source = '默认';

    const lock = pickLock(locks, it.product_id, ds);
    if (lock && lock.price != null) { price = money(lock.price); source = '锁价'; }

    if (price == null) {
      const cp = cps.find(x => Number(x.product_id) === it.product_id && covers(ds, x.s, x.e));
      if (cp) { price = money(cp.price); source = '专属价'; }
    }

    if (price == null) {
      const t = pickTier(tiers, it.product_id, it.qty, ds);
      if (t) { price = money(t.price); source = t.scope === 'customer' ? '阶梯价' : '等级价'; }
    }

    if (price == null) { price = base; source = '默认'; }

    let ok = true;
    let error = '';
    if (!(it.qty > 0)) { ok = false; error = '数量必须大于 0'; }
    else if (minQty > 0 && it.qty < minQty) { ok = false; error = `低于起订量（${minQty} ${p.unit || '箱'}）`; }

    return {
      product_id: it.product_id, name: p.name, sku: p.sku, unit: p.unit || '箱',
      qty: it.qty, gift: it.gift, price, source, base_price: base,
      min_order_qty: minQty, ok, error,
    };
  });
}

// 给经销商端商品列表定价（按起订量试算，展示「起价」）
async function priceListForCustomer(customerId, products, q = query) {
  if (!customerId) return products;
  const items = products.map(p => ({ product_id: p.id, qty: Math.max(1, Number(p.min_order_qty) || 1) }));
  if (!items.length) return products;
  const rows = await quote({ customerId, items }, q);
  const map = new Map(rows.map(r => [Number(r.product_id), r]));
  return products.map(p => {
    const r = map.get(Number(p.id));
    return { ...p, price: r ? r.price : money(p.dist_price), price_source: r ? r.source : '默认' };
  });
}

module.exports = { quote, pickTier, pickLock, priceListForCustomer, money, dayStr };
