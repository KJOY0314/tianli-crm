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

function renderNav() {
  document.getElementById('nav').innerHTML = visiblePages().map(p =>
    `<div class="nav-item" data-page="${p.id}" onclick="go('${p.id}')"><span class="ic">${p.ic}</span>${p.name}</div>`
  ).join('');
  // 底部 tabbar（手机端主导航）：经销商端用订货四件套，员工沿用 工作台/订单/客户/拜访 + 更多
  const vis = visiblePages().map(p => p.id);
  const isMall = CURRENT_USER && CURRENT_USER.role === '客户';
  const tabs = (isMall
    ? ['mall-home', 'mall-product', 'mall-order', 'mall-fin', 'mall-me']   // 经销商端 5 个入口全放底部导航
    : ['dash', 'order', 'cust', 'visit'])
    .filter(id => vis.includes(id));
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
  document.getElementById('pageTitle').textContent = p ? p.title : '详情';
  document.getElementById('app').classList.remove('nav-open');
  const content = document.getElementById('content');
  content.innerHTML = '<div class="loading">加载中…</div>';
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
  const dots = pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#2a78d6" stroke="#fff" stroke-width="2"><title>${months[i]}：${money(vals[i])} 元</title></circle>`).join('');
  const labels = pts.map((p, i) => `<text x="${p[0]}" y="${h-12}" text-anchor="middle" font-size="11" fill="#898781">${months[i]}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="销售额趋势">${grid}<polygon points="${area}" fill="#2a78d6" opacity="0.10"/><polyline points="${poly}" fill="none" stroke="#2a78d6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}${labels}</svg>`;
}

function shareChart(rows) {
  if (!rows || !rows.length) return '<div class="empty">暂无数据</div>';
  const total = rows.reduce((s, r) => s + Number(r.qty || 0), 0) || 1;
  const colors = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948'];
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
function boot() {
  if (TOKEN && CURRENT_USER) {
    document.getElementById('login').style.display = 'none';
    document.getElementById('app').classList.add('on');
    document.getElementById('userAvatar').textContent = CURRENT_USER.name[0];
    document.getElementById('userName').textContent = CURRENT_USER.name;
    document.getElementById('userRole').textContent = roleLabel(CURRENT_USER.role);
  }
  renderNav();
}
boot();
