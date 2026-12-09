// 产品 SKU 与价格
const express = require('express');
const router = express.Router();
const { pool, query, wrap } = require('../db');
const pricing = require('../lib/pricing');
const roles = require('../lib/roles');
const { notifyRoles } = require('../lib/notify');

// ---------- 取值助手（白名单 + $n 参数，避免 SQL 注入） ----------
const isBlank = v => v === undefined || v === null || v === '';
function pickNum(v) {
  if (isBlank(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}
function pickBool(v) {
  if (isBlank(v)) return null;
  if (v === true || v === 1 || v === '1' || v === 'true') return true;
  if (v === false || v === 0 || v === '0' || v === 'false') return false;
  return null;
}
const money = pricing.money;

// 价格体系维护权限（老板/管理层/财务/内勤）；老接口保持原样不新增拦截
function requirePriceManager(req, res, next) {
  if (!req.user || !roles.canManagePrice(req.user.role)) {
    return res.status(403).json({ error: '仅管理岗/财务/内勤有权限维护价格' });
  }
  next();
}

// 客户号：登录账号 → 关联的第一家公司（一个账号可关联多家，商品列表按第一家定价）
async function customerIdOf(user) {
  if (!user) return null;
  const r = await query('SELECT customer_id FROM customer_companies WHERE user_id=$1 ORDER BY customer_id LIMIT 1', [user.id]);
  return r.rows.length ? r.rows[0].customer_id : null;
}

// 客户角色价格隔离：列表/详情 SQL 都不取 dist_price / retail_price 原值，
// 这里用 pricing.priceListForCustomer 算出该客户自己的价格，写回 dist_price 字段（旧前端因此仍能显示价格）。
async function maskPrices(rows, user) {
  if (!user || user.role !== '客户') return rows;
  const cid = await customerIdOf(user);
  if (!cid) {
    return rows.map(p => ({ ...p, dist_price: null, price_source: '未关联客户档案' }));
  }
  const priced = await pricing.priceListForCustomer(cid, rows);
  return priced.map(p => {
    const out = {
      ...p,
      dist_price: p.price == null ? null : money(p.price),
      price_source: p.price_source || '默认',
    };
    delete out.price;        // 只暴露最终单价，不暴露解析中间值
    delete out.retail_price; // 零售价为内部价，客户不可见
    return out;
  });
}

// 商品列表：支持搜索 / 分类 / 状态 / 是否赠品；客户角色只看在售且只看到自己的价格
router.get('/', wrap(async (req, res) => {
  const q = req.query.q || '';
  const catCode = req.query.cat_code || '';
  const isGift = pickBool(req.query.is_gift);
  const isCustomer = req.user && req.user.role === '客户';
  const status = isCustomer ? '在售' : (req.query.status || '');
  const includeArchived = !isCustomer && req.query.include_archived === '1';

  const cols = isCustomer
    // 客户：显式列，绝不查询 dist_price / retail_price
    ? `p.id, p.sku, p.name, p.category, p.spec, p.packing, p.status,
       p.unit, p.pack_qty, p.min_order_qty, p.image, p.cat_code,
       p.is_gift, p.seasonal, p.stock_alert, p.price_effective_at`
    : 'p.*';

  const r = await query(
    `SELECT ${cols}, (s.quantity - s.safety_stock) AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE ($1 = '' OR p.name ILIKE '%'||$1||'%' OR p.sku ILIKE '%'||$1||'%')
       AND ($2 = '' OR p.cat_code = $2)
       AND ($3 = '' OR p.status = $3)
       AND ($4::boolean IS NULL OR COALESCE(p.is_gift,false) = $4::boolean)
       AND ($5::boolean OR p.archived_at IS NULL)
     ORDER BY p.id`,
    [q, catCode, status, isGift, includeArchived]
  );
  res.json(await maskPrices(r.rows, req.user));
}));

// 商品分类 + 每个分类在售 SKU 数（必须在 /:id 之前声明）
router.get('/categories', wrap(async (req, res) => {
  const r = await query(
    `SELECT c.code, c.name, c.sort, c.active,
            COALESCE(x.sku_count, 0)::int AS sku_count
     FROM product_categories c
     LEFT JOIN (
       SELECT cat_code, COUNT(*)::int AS sku_count
       FROM products WHERE status = '在售' AND archived_at IS NULL AND COALESCE(cat_code,'') <> ''
       GROUP BY cat_code
     ) x ON x.cat_code = c.code
     ORDER BY c.sort NULLS LAST, c.code`
  ).catch(() => ({ rows: [] }));   // 未迁移老库时返回空数组，不阻塞页面
  res.json(r.rows);
}));

// 商品详情（客户角色同样做价格隔离）
router.get('/:id', wrap(async (req, res) => {
  const isCustomer = req.user && req.user.role === '客户';
  const cols = isCustomer
    ? `p.id, p.sku, p.name, p.category, p.spec, p.packing, p.status,
       p.unit, p.pack_qty, p.min_order_qty, p.image, p.cat_code,
       p.is_gift, p.seasonal, p.stock_alert, p.price_effective_at`
    : 'p.*';
  const r = await query(
    `SELECT ${cols}, (s.quantity - s.safety_stock) AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE p.id = $1`,
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '产品不存在' });
  const rows = await maskPrices(r.rows, req.user);
  res.json(rows[0]);
}));

// 新增
router.post('/', wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.sku || !b.name) return res.status(400).json({ error: '存货编码和产品名称不能为空' });

  const distPrice = isBlank(b.dist_price) ? 0 : pickNum(b.dist_price);
  const retailPrice = isBlank(b.retail_price) ? 0 : pickNum(b.retail_price);
  if (Number.isNaN(distPrice) || distPrice < 0) return res.status(400).json({ error: '经销商价必须是不小于 0 的数字' });
  if (Number.isNaN(retailPrice) || retailPrice < 0) return res.status(400).json({ error: '零售价必须是不小于 0 的数字' });
  const packQty = isBlank(b.pack_qty) ? 0 : pickNum(b.pack_qty);
  if (Number.isNaN(packQty) || packQty < 0) return res.status(400).json({ error: '装箱数量必须是不小于 0 的数字' });
  const minQty = isBlank(b.min_order_qty) ? 1 : pickNum(b.min_order_qty);
  if (Number.isNaN(minQty) || minQty <= 0) return res.status(400).json({ error: '起订量必须是大于 0 的数字' });
  const stockAlert = isBlank(b.stock_alert) ? 0 : pickNum(b.stock_alert);
  if (Number.isNaN(stockAlert) || stockAlert < 0) return res.status(400).json({ error: '库存预警值必须是不小于 0 的数字' });
  const isGift = pickBool(b.is_gift) === true;
  const seasonal = pickBool(b.seasonal) === true;

  const r = await query(
    `INSERT INTO products
       (sku, name, category, spec, packing, dist_price, retail_price, status,
        unit, pack_qty, min_order_qty, image, cat_code, is_gift, seasonal, stock_alert, price_effective_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [b.sku, b.name, b.category || '醋类', b.spec || '', b.packing || '',
      distPrice, retailPrice, b.status || '在售',
      isBlank(b.unit) ? '箱' : String(b.unit),
      packQty, minQty,
      isBlank(b.image) ? '' : String(b.image),
      isBlank(b.cat_code) ? '' : String(b.cat_code),
      isGift, seasonal, stockAlert,
      isBlank(b.price_effective_at) ? null : b.price_effective_at]
  );
  res.json(r.rows[0]);
}));

// 更新（v2 改部分更新：未传字段保持原值；经销商价变化时记生效时间并给老板/财务发调价通知）
router.put('/:id', wrap(async (req, res) => {
  const b = req.body || {};
  const cur = await query('SELECT * FROM products WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '产品不存在' });
  const old = cur.rows[0];

  const sets = [];       // 普通列 = $n
  const params = [];
  const raws = [];       // 无参数表达式（如 now()）
  const set = (col, val) => { params.push(val); sets.push(col + '=$' + params.length); };

  // 文本列：传 null 视为未传，避免把名称等清空
  for (const f of ['sku', 'name', 'category', 'spec', 'packing', 'status', 'unit', 'image', 'cat_code']) {
    if (b[f] === undefined || b[f] === null) continue;
    const v = String(b[f]);
    if ((f === 'sku' || f === 'name') && !v.trim()) {
      return res.status(400).json({ error: f === 'sku' ? '存货编码不能为空' : '产品名称不能为空' });
    }
    set(f, v);
  }

  // 数值列
  for (const [f, label, min, allowZero] of [
    ['dist_price', '经销商价', 0, true],
    ['retail_price', '零售价', 0, true],
    ['pack_qty', '装箱数量', 0, true],
    ['min_order_qty', '起订量', 0, false],
    ['stock_alert', '库存预警值', 0, true],
  ]) {
    if (isBlank(b[f])) continue;
    const v = pickNum(b[f]);
    if (Number.isNaN(v) || v < min || (!allowZero && v <= min)) {
      return res.status(400).json({ error: label + (allowZero ? '必须是不小于 0 的数字' : '必须是大于 0 的数字') });
    }
    set(f, v);
  }

  // 布尔列
  for (const f of ['is_gift', 'seasonal']) {
    if (isBlank(b[f])) continue;
    const v = pickBool(b[f]);
    if (v === null) return res.status(400).json({ error: f + ' 只能是 true/false' });
    set(f, v);
  }

  // 经销商价变化 → 记生效时间 + 留痕（零售价变化不算调价）
  const priceChanged = !isBlank(b.dist_price) && pickNum(b.dist_price) !== Number(old.dist_price);
  if (priceChanged && isBlank(b.price_effective_at)) raws.push('price_effective_at=now()');
  else if (!isBlank(b.price_effective_at)) set('price_effective_at', b.price_effective_at);

  if (!sets.length && !raws.length) return res.json(old);

  params.push(req.params.id);
  const r = await query(
    `UPDATE products SET ${[...sets, ...raws].join(', ')} WHERE id=$${params.length} RETURNING *`,
    params
  );
  const row = r.rows[0];

  if (priceChanged) {
    await notifyRoles(['老板', '财务'], {
      title: '调价记录',
      content: `${row.name}（${row.sku}）经销商价 ${money(old.dist_price)}→${money(row.dist_price)}`,
      kind: 'price',
      refType: 'product',
      refId: row.id,
    }).catch(() => { /* 通知失败不影响调价 */ });
  }
  res.json(row);
}));

// 批量调价：mode='set' 按明细改价；mode='percent' 按分类统一涨/降百分比
router.post('/batch-price', requirePriceManager, wrap(async (req, res) => {
  const b = req.body || {};
  const mode = b.mode === 'percent' ? 'percent' : 'set';
  const items = Array.isArray(b.items) ? b.items : [];
  const catCode = b.cat_code == null ? '' : String(b.cat_code);

  // ---- 参数校验全部在开事务之前做完，避免事务里提前 return 留下未回滚连接 ----
  if (mode === 'set') {
    if (!items.length) return res.status(400).json({ error: '请提供要调价的商品明细' });
    for (const it of items) {
      const pid = Number(it && it.product_id);
      const p = pickNum(it && it.dist_price);
      if (!pid) return res.status(400).json({ error: '商品明细中存在无效的 product_id' });
      if (Number.isNaN(p) || p === null || p < 0) return res.status(400).json({ error: '经销商价必须是不小于 0 的数字' });
      if (!isBlank(it && it.retail_price)) {
        const rp = pickNum(it.retail_price);
        if (Number.isNaN(rp) || rp < 0) return res.status(400).json({ error: '零售价必须是不小于 0 的数字' });
      }
    }
  } else {
    const pct = pickNum(b.raise_percent);
    if (pct === null || Number.isNaN(pct)) return res.status(400).json({ error: '请填写调价百分比' });
    if (pct <= -100) return res.status(400).json({ error: '调价百分比不能小于等于 -100%' });
    if (!catCode && !items.length) return res.status(400).json({ error: '请指定分类或商品明细' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const changes = [];   // {id, sku, name, oldPrice, newPrice}

    if (mode === 'set') {
      // 去重：同一商品多行以最后一行为准
      const plan = new Map();
      for (const it of items) plan.set(Number(it.product_id), it);
      const ids = [...plan.keys()];
      const cur = await client.query('SELECT id, sku, name, dist_price FROM products WHERE id = ANY($1::int[]) FOR UPDATE', [ids]);
      if (cur.rows.length !== ids.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: '部分商品不存在或已删除' });
      }
      for (const row of cur.rows) {
        const it = plan.get(Number(row.id));
        const newPrice = money(it.dist_price);
        const oldPrice = money(row.dist_price);
        const newRetail = isBlank(it.retail_price) ? null : money(it.retail_price);
        if (newPrice === oldPrice && newRetail === null) continue;   // 无变化不更新
        await client.query(
          `UPDATE products SET dist_price=$1, retail_price=COALESCE($2, retail_price), price_effective_at=now() WHERE id=$3`,
          [newPrice, newRetail, row.id]
        );
        changes.push({ id: row.id, sku: row.sku, name: row.name, oldPrice, newPrice });
      }
    } else {
      const pct = Number(b.raise_percent);
      const targets = items.length
        ? await client.query(
          'SELECT id, sku, name, dist_price FROM products WHERE id = ANY($1::int[]) FOR UPDATE',
          [[...new Set(items.map(i => Number(i.product_id)).filter(Boolean))]]
        )
        : await client.query(
          'SELECT id, sku, name, dist_price FROM products WHERE cat_code = $1 FOR UPDATE',
          [catCode]
        );
      for (const row of targets.rows) {
        const oldPrice = money(row.dist_price);
        const newPrice = money(oldPrice * (1 + pct / 100));
        if (newPrice === oldPrice) continue;
        await client.query(
          'UPDATE products SET dist_price=$1, price_effective_at=now() WHERE id=$2',
          [newPrice, row.id]
        );
        changes.push({ id: row.id, sku: row.sku, name: row.name, oldPrice, newPrice });
      }
    }

    await client.query('COMMIT');

    // 调价留痕：明细多时汇总成一条，避免刷屏
    await (changes.length > 20
      ? notifyRoles(['老板', '财务'], {
        title: '调价记录',
        content: `批量调价：共 ${changes.length} 个 SKU 经销商价已更新（${mode === 'percent' ? `按分类整体 ${Number(b.raise_percent)}%` : '按明细设定'}）`,
        kind: 'price',
        refType: 'product',
      })
      : (async () => {
        for (const c of changes) {
          await notifyRoles(['老板', '财务'], {
            title: '调价记录',
            content: `${c.name}（${c.sku}）经销商价 ${c.oldPrice}→${c.newPrice}`,
            kind: 'price',
            refType: 'product',
            refId: c.id,
          });
        }
      })()
    ).catch(() => { /* 通知失败不影响调价结果 */ });

    res.json({ ok: true, updated: changes.length, items: changes });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw e;
  } finally {
    client.release();
  }
}));

// 删除
router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM products WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- 阶梯价（price_tiers）：放在文件靠后，避免与 /categories、/:id 冲突 ----------

// 为某商品新增一条阶梯价（scope='customer' 需要 customer_id；scope='level' 需要 level）
router.post('/:id/tiers', requirePriceManager, wrap(async (req, res) => {
  const b = req.body || {};
  const pid = Number(req.params.id);
  if (!pid) return res.status(400).json({ error: '商品 ID 非法' });
  const scope = b.scope === 'customer' ? 'customer' : 'level';
  const level = scope === 'level' ? String(b.level || '').trim() : null;
  const customerId = scope === 'customer' ? Number(b.customer_id) : null;
  if (scope === 'level' && !level) return res.status(400).json({ error: '请选择等级' });
  if (scope === 'customer' && !customerId) return res.status(400).json({ error: '请选择客户' });

  const minQty = pickNum(b.min_qty);
  if (minQty === null || Number.isNaN(minQty) || minQty <= 0) return res.status(400).json({ error: '起订量必须是大于 0 的数字' });
  const price = pickNum(b.price);
  if (price === null || Number.isNaN(price) || price < 0) return res.status(400).json({ error: '阶梯价必须是不小于 0 的数字' });

  const exists = await query('SELECT id FROM products WHERE id=$1', [pid]);
  if (!exists.rows.length) return res.status(404).json({ error: '产品不存在' });

  const r = await query(
    `INSERT INTO price_tiers (scope, level, customer_id, product_id, min_qty, price, start_date, end_date, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [scope, level, customerId, pid, minQty, price,
      isBlank(b.start_date) ? null : b.start_date,
      isBlank(b.end_date) ? null : b.end_date,
      pickBool(b.active) === false ? false : true]
  );
  res.json(r.rows[0]);
}));

// 删除阶梯价
router.delete('/tiers/:tid', requirePriceManager, wrap(async (req, res) => {
  const r = await query('DELETE FROM price_tiers WHERE id=$1 RETURNING id', [req.params.tid]);
  if (!r.rows.length) return res.status(404).json({ error: '阶梯价记录不存在' });
  res.json({ ok: true, id: r.rows[0].id });
}));

module.exports = router;
