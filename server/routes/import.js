// 数据导入：产品价目表（.xlsx/.xls）与客商档案（.xls）
const express = require('express');
const router = express.Router();
const XLSX = require('xlsx');
const { query, wrap } = require('../db');

// base64 data:... → Buffer
function bufOf(body) {
  const data = (body || {}).data || '';
  const m = /^data:[^;]*;base64,([\s\S]+)$/.exec(data);
  if (!m) throw new Error('文件数据格式不正确');
  return Buffer.from(m[1], 'base64');
}

// 读成二维数组（prefSheet 优先）
function readRows(buf, prefSheet) {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const sn = (prefSheet && wb.SheetNames.includes(prefSheet)) ? prefSheet : wb.SheetNames[0];
  const ws = wb.Sheets[sn];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
}

function findHeader(rows, key) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].some(c => String(c).trim() === key)) return i;
  }
  return -1;
}

function cols(header) {
  const m = {};
  header.forEach((c, i) => { m[String(c).trim()] = i; });
  return m;
}

function num(v) { return Number(String(v == null ? '' : v).replace(/,/g, '')) || 0; }
function str(v) { return String(v == null ? '' : v).trim(); }

// 由名称关键词推断分类
function cateOf(name) {
  if (/酱油/.test(name)) return '酱油类';
  if (/料酒/.test(name)) return '料酒类';
  if (/油/.test(name) && !/醋|酱油/.test(name)) return '食用油类';
  if (/饮品|饮料|果醋饮|可乐|汽水|气泡|苏打|果汁|矿泉水|纯净水/.test(name)) return '饮品类';
  if (/礼盒|礼包/.test(name)) return '礼盒类';
  if (/醋/.test(name)) return '醋类';
  return '其他';
}

// 导入产品价目表：只保留「批发销售」货品（按「存货编码」去重）
// 批发价 ← 「批发销售」组参考售价（订单默认价）；其余价格项（零售/商超/专供/内部等）一律剔除
router.post('/products', wrap(async (req, res) => {
  const rows = readRows(bufOf(req.body));
  const h = findHeader(rows, '存货编码');
  if (h < 0) return res.status(400).json({ error: '未找到「存货编码」表头，请确认是价目表文件' });
  const c = cols(rows[h].map(x => str(x)));
  const iSku = c['存货编码'], iName = c['存货名称'], iUnit = c['计量单位'], iGroup = c['客户分组'], iPrice = c['参考售价'];
  if (iSku === undefined || iName === undefined) return res.status(400).json({ error: '缺少「存货编码」或「存货名称」列' });

  const map = {};
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const sku = str(r[iSku]);
    if (!sku || !/^[0-9A-Za-z.\-]+$/.test(sku)) continue;   // 跳过空行 / 合计 / 制表人页脚
    const name = str(r[iName]);
    if (!name) continue;
    const group = iGroup !== undefined ? str(r[iGroup]) : '';
    const unit = iUnit !== undefined ? str(r[iUnit]) : '';
    const price = num(r[iPrice]);
    if (!map[sku]) map[sku] = { name, unit, prices: {} };
    if (group) map[sku].prices[group] = price;
  }

  // 只保留有「批发销售」价的货品
  const skus = Object.keys(map).filter(sk => map[sk].prices['批发销售']);
  let count = 0;
  for (const sku of skus) {
    const m = map[sku];
    const wholesale = m.prices['批发销售'];   // 唯一价格：批发价（订单默认价）
    await query(
      `INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status)
       VALUES ($1,$2,$3,$4,'', $5, $5, '在售')
       ON CONFLICT (sku) DO UPDATE SET name=$2, category=$3, spec=$4, dist_price=$5, retail_price=$5, status='在售'`,
      [sku, m.name, cateOf(m.name), m.unit, wholesale]
    );
    count++;
  }
  // 删除价目表中非「批发销售」的货品，使产品目录只含批发货品
  let removed = 0;
  if (skus.length) {
    const r = await query('DELETE FROM products WHERE NOT (sku = ANY($1::text[]))', [skus]);
    removed = r.rowCount;
  }
  res.json({ count, removed });
}));

// 导入客商档案（主表）：按「客商编码」（统一社会信用代码）去重
router.post('/customers', wrap(async (req, res) => {
  const rows = readRows(bufOf(req.body), '主表');
  const c = cols(rows[0].map(x => str(x)));
  const iCode = c['客商编码'], iName = c['客商名称'], iAddr = c['通信地址'], iContact = c['联系人1'], iMobile = c['手机1'], iPhone1 = c['电话1'];
  if (iName === undefined) return res.status(400).json({ error: '未找到「客商名称」表头，请确认是客商档案文件' });

  let count = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const name = str(r[iName]);
    if (!name) continue;
    const code = (iCode !== undefined ? str(r[iCode]).replace(/\.+$/, '') : '') || null;
    const address = iAddr !== undefined ? str(r[iAddr]) : '';
    const contact = iContact !== undefined ? str(r[iContact]) : '';
    const mobile = iMobile !== undefined ? str(r[iMobile]) : '';
    const phone1 = iPhone1 !== undefined ? str(r[iPhone1]) : '';
    await query(
      `INSERT INTO customers (name, code, address, contact, phone, ctype, tag, status)
       VALUES ($1,$2,$3,$4,$5,'经销商','流通','合作中')
       ON CONFLICT (code) DO UPDATE SET name=$1, address=$3, contact=$4, phone=$5`,
      [name, code, address, contact, mobile || phone1]
    );
    count++;
  }
  res.json({ count });
}));

// 导入库存（ERP 每日早间）：按「存货编码」匹配产品，覆盖更新「库存数量」与「安全库存」
router.post('/stock', wrap(async (req, res) => {
  const rows = readRows(bufOf(req.body));
  const h = findHeader(rows, '存货编码');
  if (h < 0) return res.status(400).json({ error: '未找到「存货编码」表头，请确认是库存文件' });
  const c = cols(rows[h].map(x => str(x)));
  const iSku = c['存货编码'];
  const pick = (...names) => { for (const n of names) if (c[n] !== undefined) return c[n]; return undefined; };
  const iQty = pick('结存数量', '库存数量', '现有库存', '库存', '数量');
  const iSafety = pick('安全库存', '冗余量', '安全存量');
  if (iSku === undefined) return res.status(400).json({ error: '缺少「存货编码」列' });
  if (iQty === undefined) return res.status(400).json({ error: '缺少库存数量列（如「结存数量」）' });

  // ERP 按批次号展开：同一存货编码可能多行 → 结存数量按编码求和
  const agg = {};      // 存货编码 → 结存数量合计
  const safetyOf = {}; // 存货编码 → 安全库存（文件含该列时才取）
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const sku = str(r[iSku]);
    if (!sku || !/^[0-9A-Za-z.\-]+$/.test(sku)) continue;   // 跳过空行 / 合计 / 页脚
    agg[sku] = (agg[sku] || 0) + num(r[iQty]);
    if (iSafety !== undefined) safetyOf[sku] = num(r[iSafety]);
  }

  const prods = await query('SELECT id, sku FROM products');
  const bySku = {};
  prods.rows.forEach(p => { bySku[p.sku] = p.id; });

  let count = 0, skipped = 0;
  for (const sku of Object.keys(agg)) {
    const pid = bySku[sku];
    if (!pid) { skipped++; continue; }                       // 非批发货品 / 目录外 SKU
    const qty = agg[sku];
    const safety = safetyOf[sku] != null ? safetyOf[sku] : 0; // 现存量文件无安全库存列 → 0（可售=现存量）
    await query(
      `INSERT INTO stock (product_id, quantity, initial_qty, safety_stock)
       VALUES ($1, $2, $2, $3)
       ON CONFLICT (product_id) DO UPDATE
         SET quantity=$2, initial_qty=$2, safety_stock=$3, updated_at=now()`,
      [pid, qty, safety]
    );
    count++;
  }
  res.json({ count, skipped });
}));

module.exports = router;
