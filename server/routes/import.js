// 数据导入：产品价目表（.xlsx/.xls）与客商档案（.xls）
const express = require('express');
const router = express.Router();
const XLSX = require('xlsx');
const { pool, query, wrap } = require('../db');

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

// ============================================================
// v2.4 通用数据导入（Excel）：商品资料 / 订单 / 客户档案 / 客户专属价
// 与上面的 ERP 价目表导入、客商档案导入、库存导入并存，互不影响
// ============================================================

// 表头别名：同一含义允许多种叫法，方便客户直接拿自己的表来导
const P_ALIAS = {
  name: ['商品名称', '存货名称', '产品名称', '名称', '品名'],
  sku: ['存货编码', '商品编码', '商品货号', '编码', 'SKU', 'sku'],
  category: ['分类', '商品分类', '类别', '产品分类'],
  spec: ['规格', '规格型号'],
  unit: ['单位', '计量单位'],
  minQty: ['起订量', '最小起订量', '起订数量'],
  dist: ['经销价', '经销价(元)', '批发价', '批发价(元)'],
  retail: ['零售价', '零售价(元)', '建议零售价'],
  stock: ['库存', '库存数量', '结存数量', '现有库存'],
  safety: ['安全库存', '安全存量'],
  status: ['状态', '商品状态'],
  gift: ['赠品', '是否赠品', '物料'],
  seasonal: ['节庆', '季节性', '节庆商品'],
};

const ORDER_ALIAS = {
  no: ['单号', '订单号', '订单编号', '销售单号'],
  cust: ['客户', '客户名称', '经销商', '客户编码'],
  date: ['下单时间', '下单日期', '日期', '业务日期'],
  shipDate: ['期望发货日', '发货日', '发货日期', '送货日期'],
  pname: ['商品', '商品名称', '存货名称', '产品'],
  psku: ['存货编码', '商品编码', '编码'],
  qty: ['数量', '订购数量', '发货数量'],
  gift: ['赠品', '赠品数量'],
  price: ['单价', '成交价', '价格'],
  status: ['状态', '订单状态'],
  remark: ['备注', '说明'],
};

const C_ALIAS = {
  name: ['客户名称', '客户', '经销商', '名称', '单位名称'],
  code: ['客户编码', '客商编码', '编码', '信用代码'],
  ctype: ['类型', '客户类型'],
  tag: ['标签', '渠道'],
  contact: ['联系人', '联系人1'],
  phone: ['电话', '手机', '手机号', '联系电话', '手机1'],
  address: ['地址', '通信地址', '收货地址'],
  sales: ['业务员', '归属业务员', '销售员', '业务员姓名'],
  level: ['等级', '客户等级'],
  settle: ['结算方式', '结算', '结算类型'],
  credit: ['授信额度', '授信', '信用额度'],
  days: ['账期', '账期天数', '信用天数'],
  group: ['返利分组', '返利组', '返利政策组'],
  status: ['状态', '合作状态'],
};

function pickCol(map, keys) {
  for (let i = 0; i < keys.length; i++) if (map[keys[i]] !== undefined) return map[keys[i]];
  return undefined;
}
function cellAt(row, idx) { return idx === undefined ? '' : row[idx]; }

// 日期：Date / Excel 序列号 / 2026-9-22 之类字符串 → YYYY-MM-DD
function parseDate(v) {
  if (v === '' || v == null) return null;
  const p = n => String(n).padStart(2, '0');
  if (v instanceof Date) {
    return v.getFullYear() + '-' + p(v.getMonth() + 1) + '-' + p(v.getDate());
  }
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  const m = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(String(v).trim());
  return m ? m[1] + '-' + p(m[2]) + '-' + p(m[3]) : null;
}

function truthy(v) {
  return ['1', 'y', 'yes', 'true', '是', '有', '✓', '√'].indexOf(String(v == null ? '' : v).trim().toLowerCase()) >= 0;
}

// 分类名 → product_categories.code
function catCodeOf(text) {
  const s = String(text || '');
  if (/物料|宣传|海报|展架|标签|试饮|围裙|赠品|纸箱|瓶盖/.test(s)) return 'material';
  if (/礼盒|礼包|礼箱/.test(s)) return 'gift';
  if (/酱油|料酒|食用油|饮|衍生/.test(s)) return 'derived';
  return 'vinegar_bulk';
}

// ---------- 1) 商品资料导入（任意自建表头，能识别常见叫法） ----------
router.post('/products-basic', wrap(async (req, res) => {
  const rows = readRows(bufOf(req.body));
  if (!rows.length) return res.status(400).json({ error: '文件没有内容' });
  const c = cols(rows[0].map(x => str(x)));
  const iName = pickCol(c, P_ALIAS.name);
  if (iName === undefined) return res.status(400).json({ error: '未找到「商品名称」列，请下载模板后按表头填写' });

  const iSku = pickCol(c, P_ALIAS.sku);
  const iCat = pickCol(c, P_ALIAS.category);
  const iSpec = pickCol(c, P_ALIAS.spec);
  const iUnit = pickCol(c, P_ALIAS.unit);
  const iMin = pickCol(c, P_ALIAS.minQty);
  const iDist = pickCol(c, P_ALIAS.dist);
  const iRetail = pickCol(c, P_ALIAS.retail);
  const iStock = pickCol(c, P_ALIAS.stock);
  const iSafety = pickCol(c, P_ALIAS.safety);
  const iStatus = pickCol(c, P_ALIAS.status);
  const iGift = pickCol(c, P_ALIAS.gift);
  const iSeason = pickCol(c, P_ALIAS.seasonal);

  let created = 0, updated = 0, stockCount = 0, skipped = 0;
  const errors = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = str(cellAt(r, iName));
    if (!name) { skipped++; continue; }
    const catName = str(cellAt(r, iCat));
    const spec = str(cellAt(r, iSpec));
    const unit = str(cellAt(r, iUnit)) || '箱';
    const minQty = num(cellAt(r, iMin)) || 1;
    const dist = num(cellAt(r, iDist));
    const retail = num(cellAt(r, iRetail)) || dist;
    const status = /下架|停用|停产/.test(str(cellAt(r, iStatus))) ? '下架' : '在售';
    const isGift = truthy(cellAt(r, iGift));
    const seasonal = truthy(cellAt(r, iSeason));
    const catCode = catCodeOf(catName || name);
    const category = catName ? cateOf(catName) : cateOf(name);

    try {
      // 有编码按编码；没有编码先按名称找，找不到就自动生成
      let sku = str(cellAt(r, iSku));
      if (!sku) {
        const hit = await query('SELECT sku FROM products WHERE name = $1 ORDER BY id LIMIT 1', [name]);
        if (hit.rows.length) {
          sku = hit.rows[0].sku;
        } else {
          // 用「IM+时间戳末 9 位+两位随机」生成编码，避免与自增 id 抢号
          sku = 'IM' + String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 90 + 10));
        }
      }
      const before = await query('SELECT id FROM products WHERE sku = $1', [sku]);
      const out = await query(
        `INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status,
                               unit, min_order_qty, cat_code, is_gift, seasonal)
         VALUES ($1,$2,$3,$4,'',$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (sku) DO UPDATE
           SET name=$2, category=$3, spec=$4, dist_price=$5, retail_price=$6, status=$7,
               unit=$8, min_order_qty=$9, cat_code=$10, is_gift=$11, seasonal=$12
         RETURNING id`,
        [sku, name, category, spec, dist, retail, status, unit, minQty, catCode, isGift, seasonal]
      );
      if (before.rows.length) updated++; else created++;

      if (iStock !== undefined && str(cellAt(r, iStock)) !== '') {
        const qty = num(cellAt(r, iStock));
        const safety = iSafety !== undefined ? num(cellAt(r, iSafety)) : 0;
        await query(
          `INSERT INTO stock (product_id, quantity, initial_qty, safety_stock)
           VALUES ($1,$2,$2,$3)
           ON CONFLICT (product_id) DO UPDATE
             SET quantity=$2, initial_qty=$2, safety_stock=$3, updated_at=now()`,
          [out.rows[0].id, qty, safety]
        );
        stockCount++;
      }
    } catch (e) {
      errors.push('第 ' + (i + 1) + ' 行「' + name + '」：' + e.message);
    }
  }

  res.json({
    count: created + updated, created, updated, stock: stockCount, skipped,
    errors: errors.slice(0, 10), errorCount: errors.length,
  });
}));

// ---------- 2) 订单导入（mode=new 正常下单 / mode=history 历史迁移） ----------
function importOrderNo() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return 'IMP-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
    String(Math.floor(1000 + Math.random() * 9000));
}

router.post('/orders', wrap(async (req, res) => {
  const mode = (req.body && req.body.mode) === 'history' ? 'history' : 'new';
  const rows = readRows(bufOf(req.body));
  if (!rows.length) return res.status(400).json({ error: '文件没有内容' });

  // 表头可能不在第一行，最多往下找 6 行
  let h = -1;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const hs = rows[i].map(x => str(x));
    if (hs.some(x => ORDER_ALIAS.cust.indexOf(x) >= 0 || ORDER_ALIAS.no.indexOf(x) >= 0)) { h = i; break; }
  }
  if (h < 0) return res.status(400).json({ error: '未找到表头（至少需要「客户」「商品」「数量」列）' });

  const c = cols(rows[h].map(x => str(x)));
  const iNo = pickCol(c, ORDER_ALIAS.no);
  const iCust = pickCol(c, ORDER_ALIAS.cust);
  const iDate = pickCol(c, ORDER_ALIAS.date);
  const iShip = pickCol(c, ORDER_ALIAS.shipDate);
  const iPname = pickCol(c, ORDER_ALIAS.pname);
  const iPsku = pickCol(c, ORDER_ALIAS.psku);
  const iQty = pickCol(c, ORDER_ALIAS.qty);
  const iGift = pickCol(c, ORDER_ALIAS.gift);
  const iPrice = pickCol(c, ORDER_ALIAS.price);
  const iStatus = pickCol(c, ORDER_ALIAS.status);
  const iRemark = pickCol(c, ORDER_ALIAS.remark);

  if (iCust === undefined) return res.status(400).json({ error: '缺少「客户」列' });
  if (iQty === undefined) return res.status(400).json({ error: '缺少「数量」列' });
  if (iPname === undefined && iPsku === undefined) return res.status(400).json({ error: '缺少「商品」或「存货编码」列' });

  const custs = (await query('SELECT id, name, code, salesperson_id, settle_mode, order_locked FROM customers')).rows;
  const custByCode = {}, custByName = {};
  custs.forEach(x => {
    if (x.code) custByCode[String(x.code).trim()] = x;
    custByName[x.name.trim()] = x;
  });
  const prods = (await query('SELECT id, sku, name, unit, dist_price FROM products')).rows;
  const prodBySku = {}, prodByName = {};
  prods.forEach(x => { prodBySku[x.sku] = x; prodByName[x.name.trim()] = x; });

  const groups = new Map();
  const errors = [];
  let rowCount = 0;

  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const pname = str(cellAt(r, iPname));
    const psku = str(cellAt(r, iPsku));
    const qty = num(cellAt(r, iQty));
    if (!pname && !psku && !qty) continue;
    rowCount++;

    const custText = str(cellAt(r, iCust));
    const cust = custByCode[custText] || custByName[custText];
    if (!cust) { errors.push('第 ' + (i + 1) + ' 行：客户「' + custText + '」在系统里找不到'); continue; }

    const prod = (psku && prodBySku[psku]) || (pname && prodByName[pname]);
    if (!prod) { errors.push('第 ' + (i + 1) + ' 行：商品「' + (pname || psku) + '」在系统里找不到'); continue; }
    if (!(qty > 0)) { errors.push('第 ' + (i + 1) + ' 行：数量必须大于 0'); continue; }

    const date = parseDate(cellAt(r, iDate));
    const no = str(cellAt(r, iNo));
    const key = no || (cust.id + '|' + (date || ''));
    if (!groups.has(key)) {
      groups.set(key, {
        key, customer: cust, order_no: no || null, date,
        ship_date: parseDate(cellAt(r, iShip)),
        status: str(cellAt(r, iStatus)),
        remark: str(cellAt(r, iRemark)),
        items: [],
      });
    }
    const g = groups.get(key);
    if (!g.remark && iRemark !== undefined) g.remark = str(cellAt(r, iRemark));
    g.items.push({
      product_id: prod.id,
      qty,
      gift: iGift !== undefined ? num(cellAt(r, iGift)) : 0,
      manual_price: (iPrice !== undefined && str(cellAt(r, iPrice)) !== '') ? num(cellAt(r, iPrice)) : '',
      unit: prod.unit || '箱',
      remark: '',
    });
  }

  let created = 0;
  const orderNos = [];

  for (const g of Array.from(groups.values())) {
    try {
      if (mode === 'new') {
        const orderCreate = require('../lib/orderCreate');
        if (g.customer.order_locked) throw new Error('客户已锁单，不能下单');
        const out = await orderCreate.createOrder({
          user: req.user,
          customerId: g.customer.id,
          items: g.items,
          shipDate: g.ship_date || null,
          remark: g.remark || 'Excel 导入',
        });
        created++;
        orderNos.push(out.order_no);
      } else {
        const ST = ['待审核', '待发货', '部分发货', '已发货', '已签收', '已取消'];
        const status = ST.indexOf(g.status) >= 0 ? g.status : '已签收';
        const money = n => Math.round((Number(n) || 0) * 100) / 100;
        let total = 0;
        const priced = g.items.map(it => {
          const prod = prods.find(p => p.id === it.product_id);
          const price = it.manual_price !== '' ? money(it.manual_price) : money(prod.dist_price);
          const amount = money(price * (it.qty + (it.gift || 0)));
          total = money(total + amount);
          return {
            product_id: it.product_id, unit: it.unit, qty: it.qty, gift: it.gift || 0,
            price: price, amount: amount,
            price_source: it.manual_price !== '' ? '导入成交价' : '导入目录价',
          };
        });

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const orr = await client.query(
            `INSERT INTO orders
               (order_no, customer_id, customer_name, ship_date, remark, status, pay_voucher, created_by,
                salesperson_id, settle_mode, total_amount, is_reserve, shortage, price_snapshot, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,'',$7,$8,$9,$10,false,false,$11,$12)
             RETURNING id, order_no`,
            [
              g.order_no || importOrderNo(), g.customer.id, g.customer.name, g.ship_date,
              g.remark || 'Excel 导入历史单', status, req.user.id, g.customer.salesperson_id || null,
              g.customer.settle_mode === '赊销' ? '赊销' : '现款', total, JSON.stringify(priced),
              g.date ? g.date + ' 00:00:00' : new Date().toISOString(),
            ]
          );
          const oid = orr.rows[0].id;
          for (const it of priced) {
            await client.query(
              `INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark, price_source, base_price, amount)
               VALUES ($1,$2,$3,$4,$5,$6,'',$7,0,$8)`,
              [oid, it.product_id, it.unit, it.qty, it.price, it.gift, it.price_source, it.amount]
            );
          }
          await client.query(
            `INSERT INTO order_status_log (order_id, from_status, to_status, operator_id, note)
             VALUES ($1,'',$2,$3,'Excel 导入')`,
            [oid, status, req.user.id]
          );
          await client.query('COMMIT');
          created++;
          orderNos.push(orr.rows[0].order_no);
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      }
    } catch (e) {
      errors.push('订单「' + (g.order_no || g.customer.name + ' ' + (g.date || '')) + '」：' + e.message);
    }
  }

  res.json({
    mode, orders: created, rows: rowCount,
    orderNos: orderNos.slice(0, 20),
    errors: errors.slice(0, 10), errorCount: errors.length,
  });
}));

// ---------- 3) 客户档案导入（含等级 / 结算 / 授信 / 账期） ----------
router.post('/customers-basic', wrap(async (req, res) => {
  const rows = readRows(bufOf(req.body));
  if (!rows.length) return res.status(400).json({ error: '文件没有内容' });
  const c = cols(rows[0].map(x => str(x)));
  const iName = pickCol(c, C_ALIAS.name);
  if (iName === undefined) return res.status(400).json({ error: '未找到「客户名称」列，请下载模板后按表头填写' });

  const iCode = pickCol(c, C_ALIAS.code);
  const iType = pickCol(c, C_ALIAS.ctype);
  const iTag = pickCol(c, C_ALIAS.tag);
  const iContact = pickCol(c, C_ALIAS.contact);
  const iPhone = pickCol(c, C_ALIAS.phone);
  const iAddr = pickCol(c, C_ALIAS.address);
  const iSales = pickCol(c, C_ALIAS.sales);
  const iLevel = pickCol(c, C_ALIAS.level);
  const iSettle = pickCol(c, C_ALIAS.settle);
  const iCredit = pickCol(c, C_ALIAS.credit);
  const iDays = pickCol(c, C_ALIAS.days);
  const iGroup = pickCol(c, C_ALIAS.group);
  const iStatus = pickCol(c, C_ALIAS.status);

  const users = (await query("SELECT id, name, username FROM users WHERE role <> '客户'")).rows;
  const uByName = {}, uByUser = {};
  users.forEach(u => { uByName[u.name.trim()] = u.id; uByUser[u.username] = u.id; });

  let created = 0, updated = 0, skipped = 0;
  const errors = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = str(cellAt(r, iName));
    if (!name) { skipped++; continue; }
    const code = str(cellAt(r, iCode)) || null;
    const salesText = str(cellAt(r, iSales));
    const salesId = salesText ? (uByName[salesText] || uByUser[salesText] || null) : null;
    if (salesText && !salesId) errors.push('第 ' + (i + 1) + ' 行：业务员「' + salesText + '」不存在');

    const lv = str(cellAt(r, iLevel)).toUpperCase();
    const level = /^[ABC]$/.test(lv) ? lv : 'C';
    const settle = /赊/.test(str(cellAt(r, iSettle))) ? '赊销' : '现款';
    const credit = iCredit !== undefined ? num(cellAt(r, iCredit)) : 0;
    const days = iDays !== undefined ? Math.max(0, Math.round(num(cellAt(r, iDays)))) : 0;
    const group = str(cellAt(r, iGroup));
    const status = str(cellAt(r, iStatus)) || '合作中';

    try {
      const exist = code
        ? await query('SELECT id FROM customers WHERE code = $1', [code])
        : await query('SELECT id FROM customers WHERE name = $1 ORDER BY id LIMIT 1', [name]);

      if (exist.rows.length) {
        await query(
          `UPDATE customers SET name=$2, ctype=COALESCE(NULLIF($3,''),ctype), tag=COALESCE(NULLIF($4,''),tag),
             address=COALESCE(NULLIF($5,''),address), contact=COALESCE(NULLIF($6,''),contact),
             phone=COALESCE(NULLIF($7,''),phone), salesperson_id=COALESCE($8,salesperson_id),
             level=$9, settle_mode=$10, credit_limit=$11, credit_days=$12,
             rebate_group=COALESCE(NULLIF($13,''),rebate_group), status=COALESCE(NULLIF($14,''),status),
             code=COALESCE($15, code)
           WHERE id=$1`,
          [exist.rows[0].id, name, str(cellAt(r, iType)), str(cellAt(r, iTag)), str(cellAt(r, iAddr)),
            str(cellAt(r, iContact)), str(cellAt(r, iPhone)), salesId, level, settle, credit, days,
            group, status, code]
        );
        updated++;
      } else {
        await query(
          `INSERT INTO customers (name, code, ctype, tag, address, contact, phone, salesperson_id,
                                  status, level, settle_mode, credit_limit, credit_days, rebate_group)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [name, code, str(cellAt(r, iType)) || '经销商', str(cellAt(r, iTag)) || '流通',
            str(cellAt(r, iAddr)), str(cellAt(r, iContact)), str(cellAt(r, iPhone)), salesId,
            status, level, settle, credit, days, group]
        );
        created++;
      }
    } catch (e) {
      errors.push('第 ' + (i + 1) + ' 行「' + name + '」：' + e.message);
    }
  }

  res.json({
    count: created + updated, created, updated, skipped,
    errors: errors.slice(0, 10), errorCount: errors.length,
  });
}));

// ---------- 4) 客户专属价导入 ----------
router.post('/prices', wrap(async (req, res) => {
  const rows = readRows(bufOf(req.body));
  if (!rows.length) return res.status(400).json({ error: '文件没有内容' });
  const c = cols(rows[0].map(x => str(x)));
  const iCust = pickCol(c, ['客户', '客户名称', '客户编码', '经销商']);
  const iPname = pickCol(c, ['商品名称', '商品', '存货名称']);
  const iPsku = pickCol(c, ['存货编码', '商品编码', '编码']);
  const iPrice = pickCol(c, ['专属价', '价格', '单价']);
  if (iCust === undefined || iPrice === undefined) return res.status(400).json({ error: '缺少「客户」或「专属价」列' });
  if (iPname === undefined && iPsku === undefined) return res.status(400).json({ error: '缺少「商品名称」或「存货编码」列' });

  const custs = (await query('SELECT id, name, code FROM customers')).rows;
  const cByCode = {}, cByName = {};
  custs.forEach(x => {
    if (x.code) cByCode[String(x.code).trim()] = x;
    cByName[x.name.trim()] = x;
  });
  const prods = (await query('SELECT id, sku, name FROM products')).rows;
  const pBySku = {}, pByName = {};
  prods.forEach(x => { pBySku[x.sku] = x; pByName[x.name.trim()] = x; });

  let count = 0, skipped = 0;
  const errors = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const cv = str(cellAt(r, iCust));
    const skuText = str(cellAt(r, iPsku));
    const nameText = str(cellAt(r, iPname));
    const price = num(cellAt(r, iPrice));
    if (!cv && !skuText && !nameText) continue;
    const cust = cByCode[cv] || cByName[cv];
    const prod = (skuText && pBySku[skuText]) || (nameText && pByName[nameText]);
    if (!cust) { errors.push('第 ' + (i + 1) + ' 行：客户「' + cv + '」不存在'); skipped++; continue; }
    if (!prod) { errors.push('第 ' + (i + 1) + ' 行：商品「' + (skuText || nameText) + '」不存在'); skipped++; continue; }
    if (!(price > 0)) { errors.push('第 ' + (i + 1) + ' 行：价格必须大于 0'); skipped++; continue; }
    await query(
      `INSERT INTO customer_prices (customer_id, product_id, price, updated_at)
       VALUES ($1,$2,$3,now())
       ON CONFLICT (customer_id, product_id) DO UPDATE SET price=$3, updated_at=now()`,
      [cust.id, prod.id, price]
    );
    count++;
  }

  res.json({ count, skipped, errors: errors.slice(0, 10), errorCount: errors.length });
}));
