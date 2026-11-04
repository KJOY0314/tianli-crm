// ===== 醋业销售 CRM 前端全局逻辑：认证 / API / 导航 =====

const TOKEN_KEY = 'crm_token';
const USER_KEY = 'crm_user';

let TOKEN = localStorage.getItem(TOKEN_KEY) || '';
let CURRENT_USER = null;
try { CURRENT_USER = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { CURRENT_USER = null; }

// HTML 转义，防 XSS
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

// 金额格式化
function money(n) { return Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// 今天日期（本地时区 YYYY-MM-DD）
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

// 状态 → 彩色标签
function statusTag(s) {
  const m = {
    '合作中':'good','潜在':'warn','暂停':'serious',
    '在售':'good','下架':'serious',
    '待审核':'warn','审核通过':'good','待发货':'blue','已发货':'serious','已签收':'good','退货':'crit',
    '有效':'good','即将到期':'warn','已到期':'crit',
    '已完成':'good','进行中':'blue','待打卡':'serious',
    '正常':'good','已逾期':'warn','严重逾期':'crit',
    '已归档':'good',
    // —— v2 订货新增状态 ——
    '部分发货':'blue','已取消':'crit','待确认':'warn','已确认':'good',
    '待兑现':'warn','已兑现':'good','已抵扣':'good',
    '已通过':'good','已驳回':'crit','已完结':'good',
    '启用':'good','停用':'serious','草稿':'warn','已发布':'good','已下线':'serious',
    '锁定':'crit','已锁单':'crit','未锁单':'good',
    '现款':'blue','赊销':'warn','已补发':'good','已扣款':'good',
  };
  return `<span class="tag ${m[s] || ''}">${esc(s)}</span>`;
}

// API 封装：自动带 token，出错抛出
async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}), ...(opts.headers || {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    if (res.status === 401) { logout(); throw new Error(data.error || '登录已过期，请重新登录'); }
    throw new Error(data.error || ('请求失败（' + res.status + '）'));
  }
  return data;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2200);
}

function logout() {
  TOKEN = ''; CURRENT_USER = null;
  localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY);
  document.getElementById('login').style.display = '';
  document.getElementById('app').classList.remove('on');
}

// 移动端侧栏开关
function toggleSidebar() {
  document.getElementById('app').classList.toggle('nav-open');
}

function roleLabel(role) {
  const m = { '老板':'老板', '管理层':'管理层', '财务':'财务', '内勤':'内勤', '业务员':'业务员', '客户':'客户', '仓库':'仓库' };
  return m[role] || role;
}

// 通用：确认框（避免各页面重复写 window.confirm）
function ask(msg) { return window.confirm(msg); }

// 客户增减管理权限：仅内勤（及老板）可新增/编辑/删除客户、开通账号
function isCustManager() {
  const r = CURRENT_USER && CURRENT_USER.role;
  return r === '内勤' || r === '老板';
}

// 登录后默认落地页：客户进「订货首页」，员工进「工作台」
function homePage() { return (CURRENT_USER && CURRENT_USER.role === '客户') ? 'mall-home' : 'dash'; }

// ===== 导航（含角色可见性） =====
const PAGES = [
  // ---- 员工（PC 后台） ----
  { id:'dash', name:'工作台', ic:'▦', title:'工作台', roles:['老板','销售总监','销售经理','管理层','财务','内勤','仓库'] },
  { id:'cust', name:'客户', ic:'☰', title:'客户管理', roles:['老板','销售总监','销售经理','管理层','内勤','业务员'] },
  { id:'accounts', name:'客户账号', ic:'👤', title:'客户账号管理', roles:['老板','管理层','财务','内勤','业务员'] },
  { id:'prod', name:'产品', ic:'▤', title:'产品管理', roles:['老板','销售总监','销售经理','销售内勤','内勤','管理层'] },
  { id:'price', name:'价格', ic:'¥', title:'价格体系', roles:['老板','管理层','内勤'] },
  { id:'stock', name:'库存', ic:'▥', title:'库存管理', roles:['老板','管理层','财务','内勤','业务员','仓库'] },
  { id:'contract', name:'合同', ic:'▤', title:'经销合同', roles:['老板','销售总监','销售经理','销售内勤'] },
  { id:'order', name:'订单', ic:'▦', title:'订单管理', roles:['老板','销售总监','销售经理','管理层','业务员','销售内勤','内勤','财务','仓库'] },
  { id:'statement', name:'对账', ic:'⊞', title:'对账中心', roles:['老板','管理层','财务','内勤'] },
  { id:'rebate', name:'返利', ic:'%', title:'返利政策', roles:['老板','管理层','财务'] },
  { id:'aftersale', name:'售后', ic:'⚑', title:'售后报损', roles:['老板','管理层','财务','内勤','业务员','仓库'] },
  { id:'announce', name:'公告', ic:'✉', title:'公告管理', roles:['老板','管理层','内勤'] },
  { id:'visit', name:'拜访', ic:'◎', title:'渠道动销', roles:['老板','销售总监','销售经理','业务员'] },
  // 财务(fin)/报表(report) 暂缓上线：仅从导航移除，后端与页面代码保留，后续可随时恢复
  { id:'sys', name:'系统', ic:'⚙', title:'系统管理', roles:['老板','销售总监','管理层'] },
  // ---- 经销商（移动端 / 订货端） ----
  { id:'mall-home', name:'首页', ic:'⌂', title:'订货首页', roles:['客户'] },
  { id:'mall-product', name:'订货', ic:'🛒', title:'商品中心', roles:['客户'] },
  { id:'mall-order', name:'订单', ic:'▦', title:'我的订单', roles:['客户'] },
  { id:'mall-fin', name:'对账', ic:'⊞', title:'对账与返利', roles:['客户'] },
  { id:'mall-me', name:'我的', ic:'👤', title:'个人中心', roles:['客户'] },
];

const PAGES_MAP = {};

const MALL_PAGES = ['mall-home', 'mall-product', 'mall-order', 'mall-fin', 'mall-me'];

function visiblePages() {
  const role = CURRENT_USER ? CURRENT_USER.role : '老板';
  if (role === '客户') return PAGES.filter(p => MALL_PAGES.includes(p.id)); // 经销商端：订货/订单/对账/我的
  return PAGES.filter(p => !MALL_PAGES.includes(p.id)); // 员工不分职级，全部模块可见
}

// 侧栏分组（顺序与文案只影响观感）
const NAV_SECS = [
  { name: '经营', ids: ['dash', 'cust', 'accounts'] },
  { name: '交易', ids: ['order', 'price', 'prod', 'stock'] },
  { name: '财务', ids: ['statement', 'rebate', 'contract'] },
  { name: '渠道', ids: ['visit', 'aftersale', 'announce'] },
  { name: '系统', ids: ['sys'] },
];
function renderNav() {
  const vis = visiblePages().filter(p => !MALL_PAGES.includes(p.id));
  const groups = NAV_SECS.map(sec => {
    const items = vis.filter(p => sec.ids.includes(p.id));
    if (!items.length) return '';
    return `<div class="nav-sec">${sec.name}</div>` + items.map(p =>
      `<div class="nav-item" data-page="${p.id}" onclick="go('${p.id}')"><span class="ic">${p.ic}</span>${p.name}</div>`
    ).join('');
  }).join('');
  const rest = vis.filter(p => !NAV_SECS.some(sec => sec.ids.includes(p.id)));
  document.getElementById('nav').innerHTML = groups + rest.map(p =>
    `<div class="nav-item" data-page="${p.id}" onclick="go('${p.id}')"><span class="ic">${p.ic}</span>${p.name}</div>`
  ).join('');
  // 底部 tabbar（手机端主导航）：经销商端用订货四件套，员工沿用 工作台/订单/客户/拜访 + 更多
  const visIds = visiblePages().map(p => p.id);
  const isMall = CURRENT_USER && CURRENT_USER.role === '客户';
  const tabs = (isMall
    ? ['mall-home', 'mall-product', 'mall-order', 'mall-fin', 'mall-me']   // 经销商端 5 个入口全放底部导航
    : ['dash', 'order', 'cust', 'visit'])
    .filter(id => visIds.includes(id));
  document.getElementById('tabbar').innerHTML =
    tabs.map(id => { const p = PAGES.find(x => x.id === id); return `<div class="tb-item" data-page="${id}" onclick="go('${id}')"><span class="tb-ic">${p.ic}</span><span class="tb-label">${p.name}</span></div>`; }).join('') +
    (isMall ? '' : `<div class="tb-item" onclick="toggleSidebar()"><span class="tb-ic">☰</span><span class="tb-label">更多</span></div>`);
  // 经销商端隐藏侧栏入口（只有 5 个页面，用底部导航即可）
  document.body.classList.toggle('is-mall', !!isMall);
}

// 页面跳转（arg 用于详情页等）
async function go(id, arg) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === id));
  document.querySelectorAll('.tb-item').forEach(n => n.classList.toggle('active', n.dataset.page === id));
  const p = PAGES.find(x => x.id === id);
  const el = document.getElementById('pageTitle');
  if (el) el.textContent = p ? p.title : '详情';
  const secMap = { dash: '经营', cust: '经营', accounts: '经营', order: '交易', price: '交易', prod: '交易', stock: '交易', statement: '财务', rebate: '财务', contract: '财务', visit: '渠道', aftersale: '渠道', announce: '渠道', sys: '系统' };
  const cs = document.getElementById('crumbSec');
  if (cs) cs.textContent = secMap[id] || '天立';
  document.getElementById('app').classList.remove('nav-open');
  const content = document.getElementById('content');
  content.innerHTML = '<div class="skeleton-wrap"><div class="sk bar"></div><div class="sk big"></div><div class="sk bar"></div><div class="sk bar"></div></div>';
  content.scrollTop = 0;
  try {
    content.innerHTML = PAGES_MAP[id] ? await PAGES_MAP[id](arg) : `<div class="empty">页面不存在或已下线<br><br><button class="btn" onclick="go(homePage())">返回首页</button></div>`;
  } catch (e) {
    content.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
  }
  applyDataLabels();
}

// 手机端：给有表头的表格加 data-label + as-cards，CSS 负责把表格渲染成卡片列表（桌面不受影响）
function applyDataLabels() {
  document.querySelectorAll('table').forEach(table => {
    const heads = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim());
    if (!heads.length) return;
    table.classList.add('as-cards');
    // 桌面端：给表格套一层横向滚动容器，列宽按内容取，避免窄列被挤成竖排
    if (!table.parentElement || !table.parentElement.classList.contains('tbl-wrap')) {
      const wrap = document.createElement('div');
      wrap.className = 'tbl-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    }
    table.querySelectorAll('tbody tr').forEach(tr => {
      Array.from(tr.querySelectorAll('td')).forEach((td, i) => {
        if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || '');
      });
    });
  });
}

async function doLogin() {
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  if (!username || !password) { toast('请输入账号和密码'); return; }
  try {
    const data = await api('/login', { method: 'POST', body: { username, password } });
    TOKEN = data.token; CURRENT_USER = data.user;
    localStorage.setItem(TOKEN_KEY, TOKEN); localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').classList.add('on');
    document.getElementById('userAvatar').textContent = data.user.name[0];
    document.getElementById('userName').textContent = data.user.name;
    document.getElementById('userRole').textContent = roleLabel(data.user.role);
    paintShell();
    renderNav();
    go(homePage());
  } catch (e) { toast(e.message); }
}

// ===== 通用弹窗 =====
function openModal(html, width) {
  const w = document.getElementById('modalWrap');
  w.innerHTML = '<div class="modal" style="width:' + (width || 560) + 'px">' +
    '<button class="modal-close" onclick="closeModal()" aria-label="关闭">✕</button>' + html + '</div>';
  w.classList.add('on');
  applyDataLabels();
}
function closeModal() { document.getElementById('modalWrap').classList.remove('on'); }

// ===== 交互辅助 =====
function tab(el) {
  el.parentElement.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const panes = el.parentElement.parentElement.querySelectorAll('.tabpane');
  const idx = Array.from(el.parentElement.children).indexOf(el);
  panes.forEach((p, i) => p.classList.toggle('on', i === idx));
}

function filterTable(input, tableId) {
  const q = input.value.trim();
  document.querySelectorAll('#' + tableId + ' tbody tr').forEach(r => {
    r.style.display = r.textContent.includes(q) ? '' : 'none';
  });
}

// ===== 图表（真实数据驱动） =====
function lineChart(rows) {
  if (!rows || !rows.length) return '<div class="empty">暂无数据</div>';
  const months = rows.map(r => r.label);
  const vals = rows.map(r => Number(r.value) || 0);
  const max = Math.max(...vals, 1);
  const w = 600, h = 260, pad = 40, n = months.length;
  const step = (w - pad * 2) / n;
  const pts = vals.map((v, i) => [pad + step * i + step / 2, h - 40 - (v / max) * (h - 80)]);
  const grid = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const y = h - 40 - f * (h - 80);
    return `<line x1="${pad}" y1="${y}" x2="${w-pad}" y2="${y}" stroke="#e1e0d9" stroke-width="1"/><text x="${pad-6}" y="${y+4}" text-anchor="end" font-size="11" fill="#898781">${Math.round(max*f)}</text>`;
  }).join('');
  const poly = pts.map(p => p.join(',')).join(' ');
  const area = `${pad+step/2},${h-40} ${poly} ${pad+step*(n-1)+step/2},${h-40}`;
  const dots = pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#8C6C3B" stroke="#fff" stroke-width="2"><title>${months[i]}：${money(vals[i])} 元</title></circle>`).join('');
  const labels = pts.map((p, i) => `<text x="${p[0]}" y="${h-12}" text-anchor="middle" font-size="11" fill="#898781">${months[i]}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="销售额趋势">${grid}<polygon points="${area}" fill="#B08D57" opacity="0.12"/><polyline points="${poly}" fill="none" stroke="#8C6C3B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}${labels}</svg>`;
}

function shareChart(rows) {
  if (!rows || !rows.length) return '<div class="empty">暂无数据</div>';
  const total = rows.reduce((s, r) => s + Number(r.qty || 0), 0) || 1;
  const colors = ['#1C1A16', '#B08D57', '#8C6C3B', '#6E7A5E', '#A99274', '#7A6A55', '#4A443B', '#C9B79A'];
  const segs = rows.map((r, i) => {
    const pct = Math.round(Number(r.qty || 0) / total * 100);
    return `<div class="seg" style="width:${pct}%;background:${colors[i % colors.length]}" title="${esc(r.name)} ${pct}%"></div>`;
  }).join('');
  const legend = rows.map((r, i) => {
    const pct = Math.round(Number(r.qty || 0) / total * 100);
    return `<span class="li"><span class="sw" style="background:${colors[i % colors.length]}"></span>${esc(r.name)} · ${pct}%</span>`;
  }).join('');
  return `<div class="hstack">${segs}</div><div class="legend">${legend}</div>`;
}

// 启动：有登录态则直接进入
function paintShell() {
  const u = CURRENT_USER || {};
  const initial = (u.name || u.username || '天').slice(-1);
  const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
  set('topAvatar', initial);
  set('topName', u.name || u.username || '—');
  set('topRole', roleLabel(u.role || ''));
  const d = new Date();
  const wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  set('topClock', `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${wk}`);
}

function boot() {
  if (TOKEN && CURRENT_USER) {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').classList.add('on');
    document.getElementById('userAvatar').textContent = CURRENT_USER.name[0];
    document.getElementById('userName').textContent = CURRENT_USER.name;
    document.getElementById('userRole').textContent = roleLabel(CURRENT_USER.role);
    paintShell();
  }
  renderNav();
}
boot();

// ============================================================
// Excel 导入（商品 / 订单 / 客户 / 专属价）—— 与库存的 ERP 导入同一套交互
// ============================================================
const XL_PRESETS = {
  product: {
    url: '/import/products-basic',
    title: '导入商品资料',
    hint: '有「存货编码」按编码更新，没有编码先按名称找，找不到会自动生成编码。带库存列会同时更新库存。',
    cols: ['商品名称', '存货编码（可选）', '分类', '规格', '单位', '起订量', '经销价', '零售价', '库存', '安全库存', '状态', '赠品', '节庆'],
    template: [
      ['商品名称', '存货编码', '分类', '规格', '单位', '起订量', '经销价', '零售价', '库存', '安全库存', '状态', '赠品', '节庆'],
      ['山西老陈醋 500ml', '', '基础散醋/瓶装醋', '500ml*12', '箱', '1', '52.8', '65', '100', '20', '在售', '', ''],
      ['天年礼盒', '', '礼盒装', '2瓶装', '盒', '1', '54', '68', '', '', '在售', '', '是'],
    ],
    after: 'prod',
  },
  order: {
    url: '/import/orders',
    title: '导入订单',
    hint: '一行一个商品；同一「单号」（或同一客户同一天）的多行会合并成一张订单。客户按名称或编码匹配，商品按名称或存货编码匹配。',
    cols: ['单号（可选）', '客户', '商品', '数量', '单价（可选）', '下单时间', '期望发货日', '状态', '赠品', '备注'],
    modes: [
      { key: 'new', label: '按新订单导入', desc: '走正常下单流程：占用授信、扣减库存，订单状态为「待审核」，之后可在订单页审核、发货。' },
      { key: 'history', label: '导入历史订单', desc: '直接入库，不扣库存、不占授信；状态取表格「状态」列（没写记为已签收），下单时间用表格里的时间。适合把往年单据搬进系统。' },
    ],
    template: [
      ['单号', '客户', '商品', '数量', '单价', '下单时间', '期望发货日', '状态', '赠品', '备注'],
      ['', '天津市静海区陈官屯供销合作社纸制品厂', '1#桶醋1.2L', '10', '', '2026-10-20', '2026-10-22', '已签收', '0', '历史单示例'],
    ],
    after: 'order',
  },
  customer: {
    url: '/import/customers-basic',
    title: '导入客户档案',
    hint: '按「客户编码」更新，没有编码按「客户名称」匹配。等级、结算方式、授信额度、账期、返利分组都会一并写入。',
    cols: ['客户名称', '客户编码（可选）', '类型', '标签', '联系人', '电话', '地址', '业务员', '等级', '结算方式', '授信额度', '账期', '返利分组', '状态'],
    template: [
      ['客户名称', '客户编码', '类型', '标签', '联系人', '电话', '地址', '业务员', '等级', '结算方式', '授信额度', '账期', '返利分组', '状态'],
      ['示例商贸有限公司', '', '经销商', '流通', '张三', '13800000000', '天津市静海区', '业务员1', 'B', '赊销', '50000', '30', '华北', '合作中'],
    ],
    after: 'cust',
  },
  price: {
    url: '/import/prices',
    title: '导入客户专属价',
    hint: '一行一个「客户 + 商品 + 专属价」，已存在的会覆盖。价格优先级高于阶梯价。',
    cols: ['客户', '商品名称', '专属价'],
    template: [
      ['客户', '商品名称', '专属价'],
      ['天津市静海区陈官屯供销合作社纸制品厂', '1#桶醋1.2L', '48.5'],
    ],
    after: 'price',
  },
};

let XL = null;

function xlOpen(kind) {
  const cfg = XL_PRESETS[kind];
  if (!cfg) return toast('未知的导入类型');
  XL = { kind, cfg, mode: (cfg.modes && cfg.modes[0] ? cfg.modes[0].key : ''), data: '', name: '' };
  const modes = cfg.modes || [];
  openModal(`
    <h3>${esc(cfg.title)}</h3>
    ${cfg.hint ? `<p class="hint">${esc(cfg.hint)}</p>` : ''}
    ${modes.length ? `<div class="field"><label>导入方式</label>
      <div class="chips" id="xlModes">${modes.map((m, i) => `<button type="button" class="chip-f${i === 0 ? ' on' : ''}" data-k="${m.key}" onclick="xlMode(this,'${m.key}')">${esc(m.label)}</button>`).join('')}</div>
      <p class="hint" id="xlModeDesc">${esc(modes[0].desc || '')}</p>
    </div>` : ''}
    <p class="hint">表头需要包含：${cfg.cols.map(esc).join('、')}</p>
    <div class="field">
      <button class="btn" type="button" onclick="xlChoose()">📄 选择 Excel 文件（.xlsx / .xls）</button>
      <p class="hint" id="xlFileName">尚未选择文件</p>
    </div>
    <div class="field">
      <button class="btn ghost" type="button" onclick="xlTemplate()">下载 CSV 模板（可用 Excel 打开填写）</button>
    </div>
    <div id="xlResult"></div>
    <div class="foot">
      <button class="btn" type="button" onclick="closeModal()">关闭</button>
      <button class="btn primary" type="button" id="xlRunBtn" onclick="xlRun()">开始导入</button>
    </div>
  `, 620);
}

function xlMode(el, key) {
  if (!XL) return;
  XL.mode = key;
  document.querySelectorAll('#xlModes .chip-f').forEach(b => b.classList.toggle('on', b === el));
  const m = (XL.cfg.modes || []).filter(x => x.key === key)[0];
  const d = document.getElementById('xlModeDesc');
  if (d && m) d.textContent = m.desc || '';
}

function xlChoose() {
  let el = document.getElementById('_xlPick');
  if (!el) {
    el = document.createElement('input');
    el.type = 'file';
    el.id = '_xlPick';
    el.accept = '.xlsx,.xls,.csv';
    el.style.display = 'none';
    document.body.appendChild(el);
  }
  el.value = '';
  el.onchange = function () {
    const f = el.files && el.files[0];
    if (!f) return;
    if (f.size > 12 * 1024 * 1024) return toast('文件超过 12MB，请拆分成小文件');
    const fr = new FileReader();
    fr.onload = function () {
      XL.data = fr.result;
      XL.name = f.name;
      const box = document.getElementById('xlFileName');
      if (box) box.textContent = '已选择：' + f.name;
    };
    fr.readAsDataURL(f);
  };
  el.click();
}

function xlTemplate() {
  if (!XL) return;
  const rows = XL.cfg.template || [XL.cfg.cols];
  const csv = rows.map(r => r.map(v => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = XL.cfg.title + '模板.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function xlRun() {
  if (!XL) return;
  if (!XL.data) return toast('请先选择 Excel 文件');
  const btn = document.getElementById('xlRunBtn');
  const box = document.getElementById('xlResult');
  if (btn) { btn.disabled = true; btn.textContent = '导入中…'; }
  if (box) box.innerHTML = '<p class="hint">正在解析并写入，请不要关闭…</p>';
  try {
    const body = Object.assign({ data: XL.data }, XL.mode ? { mode: XL.mode } : {});
    const r = await api(XL.cfg.url, { method: 'POST', body });
    if (box) box.innerHTML = xlResultHTML(r);
    const n = r.count != null ? r.count : (r.orders || 0);
    toast('✅ 导入完成：' + n + ' 条');
  } catch (e) {
    if (box) box.innerHTML = '<p class="err">导入失败：' + esc(e.message) + '</p>';
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '再导入一次'; }
  }
}

function xlResultHTML(r) {
  const rows = [];
  if (r.count != null) rows.push(['成功处理', r.count + ' 条']);
  if (r.created != null) rows.push(['新增', r.created]);
  if (r.updated != null) rows.push(['更新', r.updated]);
  if (r.stock != null && r.stock) rows.push(['同步库存', r.stock + ' 条']);
  if (r.orders != null) rows.push(['生成订单', r.orders + ' 单']);
  if (r.rows != null) rows.push(['数据行数', r.rows]);
  if (r.skipped != null && r.skipped) rows.push(['跳过', r.skipped + ' 条']);
  const errs = (r.errors || []).map(e => '<li>' + esc(e) + '</li>').join('');
  const more = r.errorCount > (r.errors || []).length ? `<p class="hint">共 ${r.errorCount} 条问题，只显示前 ${(r.errors || []).length} 条。</p>` : '';
  return `<div class="xl-res">
      ${rows.length ? `<div class="kv">${rows.map(([k, v]) => `<div class="kv-i"><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join('')}</div>` : ''}
      ${r.orderNos && r.orderNos.length ? `<p class="hint">单号：${r.orderNos.map(esc).join('、')}${r.orders > r.orderNos.length ? '…' : ''}</p>` : ''}
      ${errs ? `<div class="xl-err"><b>需要处理的问题</b><ul>${errs}</ul>${more}</div>` : '<p class="hint">没有发现问题行。</p>'}
      <div class="foot" style="margin-top:10px">
        <button class="btn primary" type="button" onclick="xlDone()">去查看</button>
      </div>
    </div>`;
}

function xlDone() {
  const after = XL && XL.cfg ? XL.cfg.after : null;
  closeModal();
  if (after) go(after);
}
