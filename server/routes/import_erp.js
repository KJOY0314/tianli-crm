// 公司 ERP 三表导入：存货管理档案 → 产品，现存量明细 → 库存，
// 销售明细 → 客户专属价 + 历史订单。
// 设计原则：先预检、再事务写入；每次写入生成 import_batches，可整批撤销。
const express = require('express');
const router = express.Router();
const XLSX = require('xlsx');
const { pool, query, wrap } = require('../db');
const { ensureCustomerOrg } = require('../lib/orgSync');

function bufOf(body) {
  const data = (body || {}).data || '';
  const m = /^data:[^;]*;base64,([\s\S]+)$/.exec(data);
  if (!m) throw new Error('文件数据格式不正确');
  return Buffer.from(m[1], 'base64');
}

function readRows(buf) {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
}

function str(v) { return String(v == null ? '' : v).trim().replace(/^\uFEFF/, ''); }
function num(v) { return Number(String(v == null ? '' : v).replace(/,/g, '')) || 0; }
function money(v) { return Math.round((Number(v) || 0) * 100) / 100; }
function truthy(v) {
  return ['1', 'y', 'yes', 'true', '是', '有', '✓', '√'].includes(String(v == null ? '' : v).trim().toLowerCase());
}

function headerAt(rows, required) {
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const set = new Set((rows[i] || []).map(str));
    if (required.every(k => set.has(k))) return i;
  }
  return -1;
}
function colsOf(row) {
  const m = {};
  row.forEach((c, i) => { m[str(c)] = i; });
  return m;
}
function cell(row, idx) { return idx === undefined ? '' : row[idx]; }
function parseDate(v) {
  if (v === '' || v == null) return null;
  const p = n => String(n).padStart(2, '0');
  if (v instanceof Date) return v.getFullYear() + '-' + p(v.getMonth() + 1) + '-' + p(v.getDate());
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  const m = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(String(v).trim());
  return m ? m[1] + '-' + p(m[2]) + '-' + p(m[3]) : null;
}
function normName(v) { return str(v).replace(/\s+/g, ''); }

function catOf(name) {
  const s = String(name || '');
  if (/礼盒|礼包|礼箱|礼品/.test(s)) return { code: 'gift', name: '礼盒装' };
  if (/赠品|物料|包装|瓶盖|纸箱|标签|海报|展架|围裙|试饮/.test(s)) return { code: 'material', name: '赠品/物料' };
  if (/酱油|料酒|食用油|饮|醋饮|果醋|口服液|酱菜|面酱|冬菜|老酒|酒/.test(s)) return { code: 'derived', name: '衍生产品' };
  return { code: 'vinegar_bulk', name: '基础散醋/瓶装醋' };
}
function isStopName(name) { return /停用|送检|财务专用|待核查|样品|测试/.test(String(name || '')); }
function packQtyOf(name) {
  const m = /\*(\d+)\s*$/.exec(String(name || ''));
  return m ? Number(m[1]) || 0 : 0;
}
function skuOk(sku) { return /^[0-9A-Za-z.\-]+$/.test(sku) && sku.length <= 60; }

// ---------- 解析 ----------
function parseProducts(rows) {
  const h = headerAt(rows, ['存货编码', '存货名称', '主计量单位']);
  if (h < 0) return null;
  const c = colsOf(rows[h]);
  const out = [];
  const errors = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const sku = str(cell(r, c['存货编码']));
    const name = str(cell(r, c['存货名称']));
    if (!sku && !name) continue;
    if (!skuOk(sku)) { errors.push(`第 ${i + 1} 行：存货编码「${sku}」不合法`); continue; }
    if (!name) { errors.push(`第 ${i + 1} 行：存货名称为空`); continue; }
    const unit = str(cell(r, c['主计量单位'])) || '箱';
    const spec = [str(cell(r, c['规格'])), str(cell(r, c['型号']))].filter(Boolean).join(' / ');
    const cat = catOf(name);
    out.push({
      sku, name, unit, spec,
      refPrice: c['参考售价'] !== undefined ? money(cell(r, c['参考售价'])) : 0,
      minPrice: c['最低售价'] !== undefined ? money(cell(r, c['最低售价'])) : 0,
      cost: c['参考成本'] !== undefined ? money(cell(r, c['参考成本'])) : 0,
      stop: truthy(cell(r, c['是否封存'])) || isStopName(name),
      catCode: cat.code,
      category: cat.name,
      packQty: packQtyOf(name),
      row: i + 1,
    });
  }
  return { rows: out, errors };
}

// 编码只保留字母数字：去掉空格与结尾的点、竖线等分隔符
function cleanCode(s) {
  return String(s || '').replace(/[\s\u3000]+/g, '').replace(/[^0-9A-Za-z]+$/, '');
}

function parseCustomers(rows) {
  const h = headerAt(rows, ['客商编码', '客商名称']);
  if (h < 0) return null;
  const c = colsOf(rows[h]);
  const out = [];
  const skipped = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const rawCode = str(cell(r, c['客商编码'])).trim();
    const name = str(cell(r, c['客商名称']));
    if (!rawCode && !name) continue;
    if (!rawCode) { skipped.push({ row: i + 1, code: '', name, reason: '无编码' }); continue; }
    if (isStopName(name)) { skipped.push({ row: i + 1, code: rawCode, name, reason: '已停用' }); continue; }
    const code = cleanCode(rawCode);
    if (!code) { skipped.push({ row: i + 1, code: rawCode, name, reason: '编码无效' }); continue; }
    if (code !== rawCode) { skipped.push({ row: i + 1, code: rawCode, name, reason: '编码含多余字符' }); continue; }
    const addr = [
      str(cell(r, c['所属省/直辖市/自治区'])),
      str(cell(r, c['所属市/区'])),
      str(cell(r, c['所属街道/县'])),
    ].join('');
    const contact = str(cell(r, c['联系人']));
    const phone = str(cell(r, c['手机'])) || str(cell(r, c['电话']));
    out.push({ code, name, address: addr, contact, phone, row: i + 1 });
  }
  return { rows: out, skipped };
}

function parseStock(rows) {  const h = headerAt(rows, ['存货编码', '结存数量']);
  if (h < 0) return null;
  const c = colsOf(rows[h]);
  const agg = new Map();
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const sku = str(cell(r, c['存货编码']));
    if (!skuOk(sku)) continue;
    const qty = num(cell(r, c['结存数量']));
    const cur = agg.get(sku) || { sku, qty: 0, rows: 0 };
    cur.qty += qty;
    cur.rows++;
    agg.set(sku, cur);
  }
  return { rows: Array.from(agg.values()) };
}

function parseSales(rows) {
  const h = headerAt(rows, ['客户编码', '存货编码', '单据号', '单据日期']);
  if (h < 0) return null;
  const c = colsOf(rows[h]);
  const lines = [];
  const errors = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const orderNo = str(cell(r, c['单据号']));
    const sku = str(cell(r, c['存货编码']));
    if (!orderNo && !sku) continue;
    if (!orderNo || !sku) { errors.push(`第 ${i + 1} 行：单据号或存货编码为空`); continue; }
    const qty = num(cell(r, c['数量']));
    const price = money(cell(r, c['原币含税单价']));
    const amount = money(cell(r, c['原币价税合计'])) || money(qty * price);
    const gift = truthy(cell(r, c['是否赠品']));
    const date = parseDate(cell(r, c['单据日期']));
    const ship = parseDate(cell(r, c['发货日期'])) || date;
    lines.push({
      row: i + 1, orderNo, sku,
      pname: str(cell(r, c['存货名称'])),
      customerCode: str(cell(r, c['客户编码'])),
      customerName: str(cell(r, c['客户'])),
      salesperson: str(cell(r, c['业务员'])),
      qty, price, amount, gift, date, ship,
      unit: str(cell(r, c['计量单位'])) || '箱',
      remark: str(cell(r, c['行备注'])),
    });
  }
  return { lines, errors };
}

function groupSales(lines) {
  const orders = new Map();
  for (const ln of lines) {
    if (!orders.has(ln.orderNo)) {
      orders.set(ln.orderNo, {
        orderNo: ln.orderNo,
        customerCode: ln.customerCode,
        customerName: ln.customerName,
        salesperson: ln.salesperson,
        date: ln.date,
        ship: ln.ship,
        items: [],
        total: 0,
        gross: 0,
      });
    }
    const o = orders.get(ln.orderNo);
    o.items.push(ln);
    o.gross = money(o.gross + ln.amount);
    if (!ln.gift) o.total = money(o.total + ln.amount);
    if (!o.date && ln.date) o.date = ln.date;
    if (!o.ship && ln.ship) o.ship = ln.ship;
  }
  return Array.from(orders.values());
}

function pricePairs(lines) {
  const map = new Map();
  for (const ln of lines) {
    if (ln.gift || ln.price <= 0) continue;
    if (!ln.customerCode && !ln.customerName) continue;
    if (!ln.sku) continue;
    const key = (ln.customerCode || normName(ln.customerName)) + '|' + ln.sku;
    const cur = map.get(key);
    if (!cur || (ln.date || '') >= (cur.date || '')) {
      map.set(key, {
        key, customerCode: ln.customerCode, customerName: ln.customerName,
        sku: ln.sku, pname: ln.pname, price: ln.price,
        date: ln.date || '', row: ln.row,
      });
    }
  }
  return Array.from(map.values());
}

// ---------- 数据库小工具 ----------
async function ensureCustomer(client, code, name, payload) {
  let r;
  if (code) r = await client.query('SELECT id, name, code FROM customers WHERE code=$1', [code]);
  if (!r || !r.rows.length) r = await client.query('SELECT id, name, code FROM customers WHERE name=$1 ORDER BY id LIMIT 1', [name]);
  if (r.rows.length) return r.rows[0];
  const ins = await client.query(
    `INSERT INTO customers (name, code, ctype, tag, status)
     VALUES ($1,$2,'经销商','流通','合作中') RETURNING id, name, code`,
    [name, code || null]
  );
  payload.customers = payload.customers || [];
  const row = ins.rows[0];
  row.__created = true;
  payload.customers.push({ id: row.id, code: code || '', name });
  return row;
}

async function ensureServiceProduct(client, sku, name, unit, price, payload) {
  let r = await client.query('SELECT id, sku, name, unit FROM products WHERE sku=$1', [sku]);
  if (r.rows.length) return r.rows[0];
  const ins = await client.query(
    `INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status,
                           unit, min_order_qty, cat_code, is_gift, seasonal)
     VALUES ($1,$2,'衍生产品','','',$3,$3,'下架',$4,1,'derived',false,false)
     RETURNING id, sku, name, unit`,
    [sku, name || sku, money(price), unit || '吨']
  );
  payload.products = payload.products || { inserted: [], updated: [] };
  payload.products.inserted.push({ id: ins.rows[0].id, sku, name: name || sku });
  return ins.rows[0];
}

async function openBatch(client, kind, summary) {
  const r = await client.query(
    'INSERT INTO import_batches (kind, summary, payload) VALUES ($1,$2,$3) RETURNING id',
    [kind, JSON.stringify(summary || {}), '{}']
  );
  return r.rows[0].id;
}
async function finishBatch(client, id, summary, payload) {
  await client.query(
    'UPDATE import_batches SET summary=$2, payload=$3 WHERE id=$1',
    [id, JSON.stringify(summary || {}), JSON.stringify(payload || {})]
  );
}

// ---------- 产品 / 库存 ----------
router.post('/products', wrap(async (req, res) => {
  const preview = truthy(req.body.preview);
  const rows = readRows(bufOf(req.body));
  const prod = parseProducts(rows);
  const stock = parseStock(rows);

  // 存货管理档案
  if (prod && prod.rows.length) {
    const existing = (await query('SELECT * FROM products')).rows;
    const bySku = new Map(existing.map(p => [p.sku, p]));
    const inFile = new Set(prod.rows.map(p => p.sku));
    const summary = {
      kind: 'product', total: prod.rows.length,
      create: 0, update: 0, active: 0, inactive: 0, noPrice: 0,
      dbOnly: existing.filter(p => !inFile.has(p.sku)).length,
      errors: prod.errors.slice(0, 20), errorCount: prod.errors.length,
      sample: prod.rows.slice(0, 8).map(p => ({ sku: p.sku, name: p.name, unit: p.unit, spec: p.spec, price: p.refPrice, status: p.stop ? '下架' : (p.refPrice > 0 ? '在售' : '下架' ) })),
    };
    for (const p of prod.rows) {
      const old = bySku.get(p.sku);
      if (old) summary.update++;
      else {
        summary.create++;
        if (p.refPrice > 0 && !p.stop && p.catCode !== 'material') summary.active++;
        else summary.inactive++;
      }
      if (!old && p.refPrice <= 0) summary.noPrice++;
    }
    summary.warnings = [];
    if (summary.noPrice) summary.warnings.push(`${summary.noPrice} 个新增商品没有参考售价，先以「下架」导入；价格页导入销售价后会上架有成交价的商品。`);
    if (summary.dbOnly) summary.warnings.push(`系统里有 ${summary.dbOnly} 个商品不在 ERP 文件中，本功能不会删除它们。`);
    if (preview) return res.json({ preview: true, ...summary });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const batchId = await openBatch(client, 'product', summary);
      const payload = { products: { inserted: [], updated: [] } };
      let created = 0, updated = 0, active = 0, inactive = 0, noPrice = 0;
      for (const p of prod.rows) {
        const old = bySku.get(p.sku);
        const cat = catOf(p.name);
        const status = old
          ? (p.stop ? '下架' : old.status)
          : (p.refPrice > 0 && !p.stop && cat.code !== 'material' ? '在售' : '下架');
        if (old) {
          const before = {
            name: old.name, category: old.category, spec: old.spec, packing: old.packing,
            unit: old.unit, pack_qty: old.pack_qty, cat_code: old.cat_code,
            is_gift: old.is_gift, seasonal: old.seasonal, status: old.status,
          };
          const isGift = Boolean(old.is_gift);
          await client.query(
            `UPDATE products SET name=$2, category=$3, spec=$4, packing=$5, unit=$6,
               pack_qty=$7, cat_code=$8, is_gift=$9, seasonal=$10, status=$11, archived_at=NULL
             WHERE id=$1`,
            [old.id, p.name, cat.name, p.spec || '', p.unit || '', p.unit,
              p.packQty || old.pack_qty || 0, cat.code, isGift, old.seasonal, status]
          );
          payload.products.updated.push({ id: old.id, before });
          updated++;
        } else {
          const ins = await client.query(
            `INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status,
                                   unit, pack_qty, min_order_qty, cat_code, is_gift, seasonal)
             VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$8,$9,1,$10,$11,false)
             RETURNING id`,
            [p.sku, p.name, cat.name, p.spec || '', p.unit || '', p.refPrice, status, p.unit, p.packQty || 0,
              cat.code, cat.code === 'material']
          );
          payload.products.inserted.push({ id: ins.rows[0].id, sku: p.sku, name: p.name });
          created++;
          if (status === '在售') active++; else inactive++;
          if (p.refPrice <= 0) noPrice++;
        }
      }
      const out = { count: created + updated, created, updated, active, inactive, noPrice, batchId };
      await finishBatch(client, batchId, out, payload);
      await client.query('COMMIT');
      return res.json({ ...out, warnings: summary.warnings, errors: summary.errors, errorCount: summary.errorCount });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  // 现存量明细
  if (stock && stock.rows.length) {
    const products = (await query('SELECT id, sku, name FROM products')).rows;
    const bySku = new Map(products.map(p => [p.sku, p]));
    const matched = stock.rows.filter(s => bySku.has(s.sku));
    const missing = stock.rows.filter(s => !bySku.has(s.sku));
    const summary = {
      kind: 'stock', total: stock.rows.length, matched: matched.length, missing: missing.length,
      qty: money(stock.rows.reduce((a, s) => a + s.qty, 0)),
      errors: missing.slice(0, 20).map(s => `SKU ${s.sku} 在系统里没有，先导入产品`),
      errorCount: missing.length,
      sample: matched.slice(0, 8).map(s => ({ sku: s.sku, name: bySku.get(s.sku).name, qty: money(s.qty) })),
    };
    if (preview) return res.json({ preview: true, ...summary });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const batchId = await openBatch(client, 'stock', summary);
      const payload = { stock: { inserted: [], updated: [] } };
      let count = 0;
      for (const s of matched) {
        const p = bySku.get(s.sku);
        const old = await client.query('SELECT product_id, quantity, initial_qty, safety_stock FROM stock WHERE product_id=$1', [p.id]);
        await client.query(
          `INSERT INTO stock (product_id, quantity, initial_qty, safety_stock)
           VALUES ($1,$2,$2,0)
           ON CONFLICT (product_id) DO UPDATE SET quantity=$2, initial_qty=$2, updated_at=now()`,
          [p.id, money(s.qty)]
        );
        if (old.rows.length) payload.stock.updated.push({ product_id: p.id, before: old.rows[0] });
        else payload.stock.inserted.push(p.id);
        count++;
      }
      const out = { count, matched: count, missing: missing.length, batchId };
      await finishBatch(client, batchId, out, payload);
      await client.query('COMMIT');
      return res.json({ ...out, errors: summary.errors, errorCount: summary.errorCount });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  return res.status(400).json({ error: '未识别文件：产品请用「存货管理档案」，库存请用「现存量明细」' });
}));

// ---------- 客商基本档案 ----------
router.post('/customers', wrap(async (req, res) => {
  const preview = truthy(req.body.preview);
  const rows = readRows(bufOf(req.body));
  const parsed = parseCustomers(rows);
  if (!parsed) return res.status(400).json({ error: '未识别客商档案表头（需要「客商编码」「客商名称」）' });

  const existing = (await query('SELECT id, code, name, address, contact, phone, org_id FROM customers')).rows;
  // 库中编码也归一化一份，避免历史脏编码导致同一客户被重复新建
  const byCode = new Map();
  for (const c of existing) {
    if (!c.code) continue;
    const raw = String(c.code);
    if (!byCode.has(raw)) byCode.set(raw, c);
    const k = cleanCode(raw);
    if (k && !byCode.has(k)) byCode.set(k, c);
  }
  const inFile = new Set(parsed.rows.map(c => c.code));
  const summary = {
    kind: 'customer', total: parsed.rows.length + parsed.skipped.length,
    valid: parsed.rows.length, create: 0, update: 0, skipped: parsed.skipped.length,
    dbOnly: existing.filter(c => c.code && !inFile.has(String(c.code))).length,
    errors: parsed.skipped.slice(0, 20).map(s => `第 ${s.row} 行：${s.name || s.code} ${s.reason || '已停用/无编码'}，跳过`),
    errorCount: parsed.skipped.length,
    sample: parsed.rows.slice(0, 8).map(c => ({ code: c.code, name: c.name, address: c.address, contact: c.contact, phone: c.phone })),
  };
  for (const c of parsed.rows) {
    const old = byCode.get(c.code);
    if (!old) { summary.create++; continue; }
    if ((c.name && c.name !== old.name) ||
        (!old.address && c.address) ||
        (!old.contact && c.contact) ||
        (!old.phone && c.phone)) summary.update++;
  }
  summary.warnings = [];
  if (summary.dbOnly) summary.warnings.push(`系统里有 ${summary.dbOnly} 个客户不在文件中，本功能不会删除它们。`);
  if (preview) return res.json({ preview: true, ...summary });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batchId = await openBatch(client, 'customer', summary);
    const payload = { customers: [], customerUpdates: [] };
    let created = 0, updated = 0;
    for (const c of parsed.rows) {
      const old = byCode.get(c.code);
      if (old) {
        const before = { name: old.name, address: old.address || '', contact: old.contact || '', phone: old.phone || '', org_id: old.org_id || null };
        const name = c.name || old.name;
        const address = old.address || c.address || '';
        const contact = old.contact || c.contact || '';
        const phone = old.phone || c.phone || '';
        if (name !== old.name || address !== (old.address || '') || contact !== (old.contact || '') || phone !== (old.phone || '')) {
          await client.query(
            'UPDATE customers SET name=$2, address=$3, contact=$4, phone=$5, archived_at=NULL WHERE id=$1',
            [old.id, name, address, contact, phone]
          );
          if (old.org_id && name !== old.name) {
            await client.query('UPDATE orgs SET name=$2 WHERE id=$1', [old.org_id, name]);
          }
          payload.customerUpdates.push({ id: old.id, before });
          updated++;
        }
      } else {
        const ins = await client.query(
          `INSERT INTO customers (name, code, address, contact, phone, ctype, tag, level, settle_mode, status)
           VALUES ($1,$2,$3,$4,$5,'经销商','流通','未分级','现款','合作中') RETURNING id`,
          [c.name, c.code, c.address || '', c.contact || '', c.phone || '']
        );
        const id = ins.rows[0].id;
        await ensureCustomerOrg(id, client.query.bind(client));
        payload.customers.push({ id, code: c.code, name: c.name });
        created++;
      }
    }
    const out = { count: created + updated, created, updated, skipped: summary.skipped, batchId };
    await finishBatch(client, batchId, { ...summary, ...out }, payload);
    await client.query('COMMIT');
    return res.json({ ...out, warnings: summary.warnings, errors: summary.errors, errorCount: summary.errorCount });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// ---------- 客户专属价 ----------
router.post('/prices', wrap(async (req, res) => {
  const preview = truthy(req.body.preview);
  const rows = readRows(bufOf(req.body));
  const sales = parseSales(rows);
  if (!sales) return res.status(400).json({ error: '未识别销售明细表头（需要客户编码、存货编码、单据号、单据日期）' });
  const pairs = pricePairs(sales.lines);
  const prods = (await query('SELECT id, sku, name, dist_price, status FROM products')).rows;
  const pBySku = new Map(prods.map(p => [p.sku, p]));
  const custs = (await query('SELECT id, code, name FROM customers')).rows;
  const cByCode = new Map(custs.filter(c => c.code).map(c => [String(c.code).trim(), c]));
  const cByName = new Map(custs.map(c => [normName(c.name), c]));

  const missingCust = new Map();
  const missingProd = new Set();
  for (const p of pairs) {
    const c = (p.customerCode && cByCode.get(p.customerCode)) || cByName.get(normName(p.customerName));
    if (!c) missingCust.set(p.customerCode || normName(p.customerName), { code: p.customerCode, name: p.customerName });
    if (!pBySku.has(p.sku)) missingProd.add(p.sku);
  }
  const summary = {
    kind: 'price', total: pairs.length, customers: new Set(pairs.map(p => p.customerCode || normName(p.customerName))).size,
    products: new Set(pairs.map(p => p.sku)).size,
    missingCustomers: missingCust.size, missingProducts: missingProd.size,
    createCustomers: missingCust.size,
    errors: [], errorCount: 0,
    warnings: [],
    sample: pairs.slice(0, 8).map(p => ({ customer: p.customerName, sku: p.sku, product: p.pname, price: p.price, date: p.date })),
  };
  if (missingCust.size) summary.warnings.push(`有 ${missingCust.size} 个客户在系统中不存在，确认写入时会按客户编码/名称补建。`);
  if (missingProd.size) summary.warnings.push(`有 ${missingProd.size} 个存货编码在系统中不存在，请先导入产品。`);
  if (preview) return res.json({ preview: true, ...summary });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batchId = await openBatch(client, 'price', summary);
    const payload = { prices: { inserted: [], updated: [] }, customers: [], products: { inserted: [], updated: [] } };
    let count = 0, createdPrices = 0, updatedPrices = 0, createdCustomers = 0;
    const latestBySku = new Map();
    for (const p of pairs) {
      if (!latestBySku.has(p.sku) || (p.date || '') >= (latestBySku.get(p.sku).date || '')) latestBySku.set(p.sku, p);
    }
    for (const p of pairs) {
      const c = await ensureCustomer(client, p.customerCode, p.customerName, payload);
      if (c.__created) { createdCustomers++; c.__created = false; }
      const prod = pBySku.get(p.sku);
      if (!prod) continue;
      const old = await client.query('SELECT price, start_date, end_date, remark FROM customer_prices WHERE customer_id=$1 AND product_id=$2', [c.id, prod.id]);
      await client.query(
        `INSERT INTO customer_prices (customer_id, product_id, price, start_date, end_date, remark, updated_at)
         VALUES ($1,$2,$3,$4,NULL,$5,now())
         ON CONFLICT (customer_id, product_id) DO UPDATE
           SET price=$3, start_date=COALESCE(customer_prices.start_date,$4), end_date=NULL, remark=$5, updated_at=now()`,
        [c.id, prod.id, p.price, p.date || null, `ERP销售明细 ${p.date || ''}`.trim()]
      );
      if (old.rows.length) { payload.prices.updated.push({ customer_id: c.id, product_id: prod.id, before: old.rows[0] }); updatedPrices++; }
      else { payload.prices.inserted.push({ customer_id: c.id, product_id: prod.id }); createdPrices++; }
      count++;
    }
    // 新增商品没有默认价时，用最近成交价补一个默认价，否则小程序会显示 0 元。
    let priced = 0;
    for (const [sku, p] of latestBySku) {
      const prod = pBySku.get(sku);
      if (!prod || Number(prod.dist_price) > 0 || isStopName(prod.name)) continue;
      const old = await client.query('SELECT id, dist_price, retail_price, status FROM products WHERE id=$1', [prod.id]);
      await client.query(
        `UPDATE products SET dist_price=$2, retail_price=CASE WHEN retail_price=0 THEN $2 ELSE retail_price END,
           status=CASE WHEN status='下架' THEN '在售' ELSE status END WHERE id=$1`,
        [prod.id, p.price]
      );
      payload.products.updated.push({ id: prod.id, before: old.rows[0] });
      priced++;
    }
    const out = { count, created: createdPrices, updated: updatedPrices, prices: count, customers: createdCustomers, productsPriced: priced, batchId };
    await finishBatch(client, batchId, out, payload);
    await client.query('COMMIT');
    return res.json({ ...out, warnings: summary.warnings, errors: summary.errors, errorCount: summary.errorCount });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// ---------- 历史订单 ----------
router.post('/orders', wrap(async (req, res) => {
  const preview = truthy(req.body.preview);
  const rows = readRows(bufOf(req.body));
  const sales = parseSales(rows);
  if (!sales) return res.status(400).json({ error: '未识别销售明细表头（需要客户编码、存货编码、单据号、单据日期）' });
  const orders = groupSales(sales.lines);
  const prods = (await query('SELECT id, sku, name, unit, dist_price, status FROM products')).rows;
  const pBySku = new Map(prods.map(p => [p.sku, p]));
  const custs = (await query('SELECT id, code, name FROM customers')).rows;
  const cByCode = new Map(custs.filter(c => c.code).map(c => [String(c.code).trim(), c]));
  const cByName = new Map(custs.map(c => [normName(c.name), c]));
  const users = (await query("SELECT id, name, username FROM users WHERE role <> '客户'")).rows;
  const uByName = new Map(users.map(u => [normName(u.name), u.id]));

  const missingCust = new Map();
  const missingProd = new Set();
  for (const o of orders) {
    const c = (o.customerCode && cByCode.get(o.customerCode)) || cByName.get(normName(o.customerName));
    if (!c) missingCust.set(o.customerCode || normName(o.customerName), { code: o.customerCode, name: o.customerName });
    for (const it of o.items) if (!pBySku.has(it.sku)) missingProd.add(it.sku);
  }
  const existing = (await query('SELECT order_no FROM orders WHERE order_no = ANY($1::text[])', [orders.map(o => o.orderNo)])).rows.map(r => r.order_no);
  const summary = {
    kind: 'order', orders: orders.length, lines: sales.lines.length,
    gifts: sales.lines.filter(l => l.gift).length,
    total: money(orders.reduce((a, o) => a + o.total, 0)),
    gross: money(orders.reduce((a, o) => a + o.gross, 0)),
    giftAmount: money(orders.reduce((a, o) => a + (o.gross - o.total), 0)),
    existing: existing.length, create: orders.length - existing.length,
    missingCustomers: missingCust.size, createCustomers: missingCust.size,
    missingProducts: missingProd.size,
    serviceProducts: Array.from(missingProd).filter(s => /^PS/.test(s)).length,
    errors: sales.errors.slice(0, 20), errorCount: sales.errors.length,
    warnings: [],
    sample: orders.slice(0, 5).map(o => ({ order_no: o.orderNo, customer: o.customerName, date: o.date, lines: o.items.length, total: o.total })),
  };
  if (missingCust.size) summary.warnings.push(`有 ${missingCust.size} 个客户不存在，确认写入时会补建客户档案。`);
  if (missingProd.size) summary.warnings.push(`有 ${missingProd.size} 个存货编码不在产品表中；销售明细里的「配送服务费(PSFWF)」会建成下架服务商品，其他缺失会阻止对应订单。`);
  if (existing.length) summary.warnings.push(`有 ${existing.length} 张订单已存在，会跳过，不会重复。`);
  if (summary.giftAmount > 0) summary.warnings.push(`赠品行金额合计 ${summary.giftAmount} 元不计入订单总额，订单总额按非赠品行计算。`);
  if (preview) return res.json({ preview: true, ...summary });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const batchId = await openBatch(client, 'order', summary);
    const payload = { orders: [], customers: [], products: { inserted: [], updated: [] } };
    let created = 0, skipped = 0, rowsIn = 0, createdCustomers = 0;
    const errs = sales.errors.slice();
    for (const o of orders) {
      if (existing.includes(o.orderNo)) { skipped++; continue; }
      const c = await ensureCustomer(client, o.customerCode, o.customerName, payload);
      if (c.__created) { createdCustomers++; c.__created = false; }
      const items = [];
      for (const it of o.items) {
        let prod = pBySku.get(it.sku);
        if (!prod && /^PS/.test(it.sku)) {
          prod = await ensureServiceProduct(client, it.sku, it.pname || '配送服务费', it.unit, it.price, payload);
          pBySku.set(it.sku, prod);
        }
        if (!prod) { errs.push(`订单 ${o.orderNo}：存货编码 ${it.sku} 不存在`); continue; }
        items.push({
          product_id: prod.id, unit: it.unit, qty: it.qty,
          price: it.gift ? 0 : it.price, gift: it.gift ? 1 : 0,
          amount: it.gift ? 0 : it.amount, remark: it.remark || '',
        });
      }
      if (!items.length) { errs.push(`订单 ${o.orderNo}：没有可导入的商品行`); continue; }
      const total = money(items.reduce((a, it) => a + it.amount, 0));
      const orr = await client.query(
        `INSERT INTO orders
           (order_no, customer_id, customer_name, ship_date, salesperson_id, remark, status,
            created_by, settle_mode, credit_amount, total_amount, price_snapshot, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,'已签收',NULL,'现款',0,$7,$8,$9)
         RETURNING id`,
        [o.orderNo, c.id, o.customerName || c.name, o.ship || o.date || null,
          uByName.get(normName(o.salesperson)) || null,
          'ERP销售明细导入' + (o.items.find(x => x.remark) ? '；' + o.items.find(x => x.remark).remark : ''),
          total, JSON.stringify(items), (o.date || new Date().toISOString().slice(0, 10)) + ' 12:00:00']
      );
      const oid = orr.rows[0].id;
      for (const it of items) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark, price_source, base_price, amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'ERP销售明细',0,$8)`,
          [oid, it.product_id, it.unit, it.qty, it.price, it.gift, it.remark, it.amount]
        );
        rowsIn++;
      }
      await client.query(
        `INSERT INTO order_status_log (order_id, from_status, to_status, operator_id, note)
         VALUES ($1,'','已签收',NULL,'ERP销售明细导入')`,
        [oid]
      );
      payload.orders.push({ id: oid, order_no: o.orderNo, total });
      created++;
    }
    const out = { orders: created, rows: rowsIn, skipped, total: money(payload.orders.reduce((a, o) => a + o.total, 0)), customers: createdCustomers, batchId };
    await finishBatch(client, batchId, out, payload);
    await client.query('COMMIT');
    return res.json({ ...out, warnings: summary.warnings, errors: errs.slice(0, 20), errorCount: errs.length });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// ---------- 批次与撤销 ----------
router.get('/batches', wrap(async (req, res) => {
  const kind = str(req.query.kind);
  const r = await query(
    `SELECT id, kind, summary, status, created_at, rolled_back_at
     FROM import_batches WHERE ($1 = '' OR kind = $1) ORDER BY id DESC LIMIT 20`,
    [kind]
  );
  res.json(r.rows);
}));

router.post('/rollback', wrap(async (req, res) => {
  const id = Number(req.body && req.body.batch_id);
  if (!id) return res.status(400).json({ error: '缺少 batch_id' });
  const b = (await query('SELECT * FROM import_batches WHERE id=$1', [id])).rows[0];
  if (!b) return res.status(404).json({ error: '导入批次不存在' });
  if (b.status !== 'committed') return res.status(400).json({ error: '该批次已撤销或不可撤销' });
  const p = b.payload || {};
  const warnings = [];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let orders = 0, prices = 0, products = 0, customers = 0, stock = 0, pending_restore = 0;
    for (const o of (p.orders || [])) {
      // 回滚前：这张订单当初占用的库存不自动退回，写入待确认，由内勤/管理层决定
      const mv = await client.query(
        `SELECT product_id, sum(-qty) AS qty FROM stock_moves
         WHERE ref_type='order' AND ref_id=$1 AND qty < 0 GROUP BY product_id`,
        [o.id]
      );
      for (const row of mv.rows) {
        await client.query(
          `INSERT INTO stock_rollback_pending (batch_id, order_no, product_id, qty, note)
           VALUES ($1,$2,$3,$4,$5)`,
          [b.id, o.order_no || String(o.id), row.product_id, row.qty,
           '订单回滚后待确认回补（原为下单占库）']
        );
        pending_restore++;
      }
      await client.query('DELETE FROM orders WHERE id=$1', [o.id]);
      orders++;
    }
    for (const x of (p.prices && p.prices.inserted) || []) {
      await client.query('DELETE FROM customer_prices WHERE customer_id=$1 AND product_id=$2', [x.customer_id, x.product_id]);
      prices++;
    }
    for (const x of (p.prices && p.prices.updated) || []) {
      const v = x.before || {};
      await client.query(
        'UPDATE customer_prices SET price=$3, start_date=$4, end_date=$5, remark=$6, updated_at=now() WHERE customer_id=$1 AND product_id=$2',
        [x.customer_id, x.product_id, v.price, v.start_date, v.end_date, v.remark || '']
      );
      prices++;
    }
    for (const x of (p.stock && p.stock.inserted) || []) {
      await client.query('DELETE FROM stock WHERE product_id=$1', [x]);
      stock++;
    }
    for (const x of (p.stock && p.stock.updated) || []) {
      const v = x.before || {};
      await client.query(
        'UPDATE stock SET quantity=$2, initial_qty=$3, safety_stock=$4, updated_at=now() WHERE product_id=$1',
        [x.product_id, v.quantity, v.initial_qty, v.safety_stock]
      );
      stock++;
    }
    for (const x of (p.products && p.products.updated) || []) {
      const v = x.before || {};
      const keys = Object.keys(v);
      if (!keys.length) continue;
      const sets = keys.map((k, i) => `${k}=$${i + 2}`).join(', ');
      await client.query(`UPDATE products SET ${sets} WHERE id=$1`, [x.id, ...keys.map(k => v[k])]);
      products++;
    }
    for (const x of (p.products && p.products.inserted) || []) {
      const ref = await client.query('SELECT 1 FROM order_items WHERE product_id=$1 LIMIT 1', [x.id]);
      if (ref.rows.length) { warnings.push(`商品 ${x.sku || x.id} 已被订单引用，保留`); continue; }
      await client.query('DELETE FROM products WHERE id=$1', [x.id]);
      products++;
    }
    for (const x of (p.customerUpdates || [])) {
      const b = x.before || {};
      await client.query(
        'UPDATE customers SET name=$2, address=$3, contact=$4, phone=$5 WHERE id=$1',
        [x.id, b.name || '', b.address || '', b.contact || '', b.phone || '']
      );
      if (b.org_id) await client.query('UPDATE orgs SET name=$2 WHERE id=$1', [b.org_id, b.name || '']);
      customers++;
    }
    for (const x of (p.customers || [])) {
      const ref1 = await client.query('SELECT 1 FROM orders WHERE customer_id=$1 LIMIT 1', [x.id]);
      const ref2 = await client.query('SELECT 1 FROM customer_prices WHERE customer_id=$1 LIMIT 1', [x.id]);
      if (ref1.rows.length || ref2.rows.length) { warnings.push(`客户 ${x.name || x.id} 已被引用，保留`); continue; }
      await client.query('DELETE FROM customers WHERE id=$1', [x.id]);
      customers++;
    }
    await client.query('UPDATE import_batches SET status=\'rolled_back\', rolled_back_at=now() WHERE id=$1', [id]);
    await client.query('COMMIT');
    res.json({ rolled_back: true, orders, prices, products, customers, stock, pending_restore, warnings });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}));

// 供部署自检脚本直接调用解析逻辑（不写库）
router.parseCustomersRaw = parseCustomers;

module.exports = router;
