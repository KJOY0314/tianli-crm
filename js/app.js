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
    '待审核':'warn','待发货':'blue','已发货':'serious','已签收':'good','退货':'crit',
    '有效':'good','即将到期':'warn','已到期':'crit',
    '已完成':'good','进行中':'blue','待打卡':'serious',
    '正常':'good','已逾期':'warn','严重逾期':'crit',
    '已归档':'good',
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

function roleLabel(role) {
  const m = { '老板':'管理层', '销售总监':'销售总监', '销售经理':'销售经理', '业务员':'业务员', '销售内勤':'销售内勤' };
  return m[role] || role;
}

// ===== 导航（含角色可见性） =====
const PAGES = [
  { id:'dash', name:'工作台', ic:'▦', title:'工作台', roles:['老板','销售总监','销售经理'] },
  { id:'cust', name:'客户', ic:'☰', title:'客户管理', roles:['老板','销售总监','销售经理','业务员'] },
  { id:'prod', name:'产品', ic:'▤', title:'产品管理', roles:['老板','销售总监','销售经理','销售内勤'] },
  { id:'contract', name:'合同', ic:'▤', title:'经销合同', roles:['老板','销售总监','销售经理','销售内勤'] },
  { id:'order', name:'订单', ic:'▦', title:'订单管理', roles:['老板','销售总监','销售经理','业务员','销售内勤'] },
  { id:'visit', name:'拜访', ic:'◎', title:'渠道动销', roles:['老板','销售总监','销售经理','业务员'] },
  { id:'fin', name:'财务', ic:'¥', title:'财务管理', roles:['老板','销售总监','销售内勤'] },
  { id:'report', name:'报表', ic:'▥', title:'报表分析', roles:['老板','销售总监','销售经理'] },
  { id:'sys', name:'系统', ic:'⚙', title:'系统管理', roles:['老板','销售总监'] },
];

const PAGES_MAP = {};

function visiblePages() {
  const role = CURRENT_USER ? CURRENT_USER.role : '老板';
  return PAGES.filter(p => p.roles.length === 0 || p.roles.includes(role));
}

function renderNav() {
  document.getElementById('nav').innerHTML = visiblePages().map(p =>
    `<div class="nav-item" data-page="${p.id}" onclick="go('${p.id}')"><span class="ic">${p.ic}</span>${p.name}</div>`
  ).join('');
}

// 页面跳转（arg 用于详情页等）
async function go(id, arg) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === id));
  const p = PAGES.find(x => x.id === id);
  document.getElementById('pageTitle').textContent = p ? p.title : '详情';
  const content = document.getElementById('content');
  content.innerHTML = '<div class="loading">加载中…</div>';
  content.scrollTop = 0;
  try {
    content.innerHTML = PAGES_MAP[id] ? await PAGES_MAP[id](arg) : '<div class="empty">页面不存在</div>';
  } catch (e) {
    content.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
  }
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
    go('dash');
  } catch (e) { toast(e.message); }
}

// ===== 通用弹窗 =====
function openModal(html, width) {
  const w = document.getElementById('modalWrap');
  w.innerHTML = '<div class="modal" style="width:' + (width || 560) + 'px">' + html + '</div>';
  w.classList.add('on');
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

// ===== 定位打卡 =====
function punch(customerId) {
  if (!navigator.geolocation) { toast('此设备不支持定位'); return; }
  navigator.geolocation.getCurrentPosition(async pos => {
    try {
      await api('/visits/punches', { method: 'POST', body: { customer_id: customerId, lat: String(pos.coords.latitude), lng: String(pos.coords.longitude) } });
      toast('✅ 打卡成功，已记录定位');
      const page = document.querySelector('.nav-item.active');
      if (page) go(page.dataset.page);
    } catch (e) { toast(e.message); }
  }, () => toast('定位失败：请允许浏览器获取位置'), { enableHighAccuracy: true });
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
