// 生成「无批发销售价货品清单.xlsx」到项目根目录
const XLSX = require('xlsx');
const path = require('path');

const SRC = 'C:/Users/Administrator/Desktop/Claude Project/CRM/价目表维护.xlsx';
const OUT = 'C:/Users/Administrator/Desktop/Claude Project/CRM/crm-project/无批发销售价货品清单.xlsx';

const wb = XLSX.readFile(SRC);
const ws = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

const h = 5; // 表头行
const c = {};
rows[h].forEach((x, i) => { c[String(x).trim()] = i; });
const iSku = c['存货编码'], iName = c['存货名称'], iGroup = c['客户分组'], iPrice = c['参考售价'], iUnit = c['计量单位'];

const map = {};
for (let i = h + 1; i < rows.length; i++) {
  const r = rows[i];
  const sku = String(r[iSku]).trim();
  if (!sku || !/^[0-9A-Za-z.\-]+$/.test(sku)) continue;
  const name = String(r[iName]).trim();
  if (!name) continue;
  const g = String(r[iGroup]).trim(), unit = String(r[iUnit]).trim();
  if (!map[sku]) map[sku] = { name, unit, prices: {} };
  if (g) map[sku].prices[g] = Number(String(r[iPrice]).replace(/,/g, '')) || 0;
}

function cate(name) {
  if (/老白干/.test(name)) return '白酒';
  if (/气泡酒|甜白/.test(name)) return '气泡酒';
  if (/啤酒/.test(name)) return '啤酒';
  if (/料酒/.test(name)) return '料酒';
  if (/酱油/.test(name)) return '酱油';
  if (/苹果醋饮|醋饮/.test(name)) return '醋饮';
  if (/桶油|油/.test(name) && !/醋/.test(name)) return '食用油';
  if (/冬菜|甜面酱|糖醋蒜|黄豆酱|豆瓣酱/.test(name)) return '调味酱料';
  if (/礼盒/.test(name)) return '礼盒';
  return '醋';
}

function tip(name) {
  if (/四年醋|五年醋|六年醋|香甜桶醋|1#桶醋2\.1L|一号醋/.test(name)) return '疑似漏批发价，请核对';
  return '';
}

const noPf = Object.keys(map).filter(s => !map[s].prices['批发销售']).sort();

const header = ['序号', '存货编码', '存货名称', '计量单位', '分类', '现有价格项（均无批发销售）', '提示'];
const aoa = [header];
noPf.forEach((s, i) => {
  const m = map[s];
  const ps = Object.entries(m.prices).map(([g, v]) => g + '=' + v).join('；');
  aoa.push([i + 1, s, m.name, m.unit, cate(m.name), ps, tip(m.name)]);
});

const nws = XLSX.utils.aoa_to_sheet(aoa);
nws['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 26 }, { wch: 8 }, { wch: 10 }, { wch: 28 }, { wch: 20 }];

const nwb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(nwb, nws, '无批发销售价货品');
XLSX.writeFile(nwb, OUT);
console.log('已生成:', OUT, '共', noPf.length, '条');
