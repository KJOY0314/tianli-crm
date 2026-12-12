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

function applyLogin(data) {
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
  // 首次登录（共享初始密码）必须先改掉，否则 985 个客户共用同一密码，谁都能登别人的号。
  if (data.user && data.user.must_change_password) setTimeout(forceChangePwd, 200);
}

function forceChangePwd() {
  openModal(`
    <div class="modal-hd"><h3>首次登录，请设置自己的密码</h3></div>
    <div class="modal-bd">
      <div class="kpi-note" style="margin-bottom:12px">当前用的是初始密码，改掉之后只有你自己知道。改完会用新密码重新登录。</div>
      <div class="field"><label>当前密码</label><input id="fcOld" type="password" autocomplete="current-password" /></div>
      <div class="field"><label>新密码（至少 10 位）</label><input id="fcNew" type="password" autocomplete="new-password" /></div>
      <div class="field"><label>再输一次新密码</label><input id="fcNew2" type="password" autocomplete="new-password" /></div>
    </div>
    <div class="modal-ft"><button class="btn primary" onclick="forceChangeSubmit()">保存并重新登录</button></div>`, 460, 'no-close');
}

async function forceChangeSubmit() {
  const oldP = document.getElementById('fcOld').value;
  const a = document.getElementById('fcNew').value;
  const b = document.getElementById('fcNew2').value;
  if (!oldP) { toast('请填写当前密码'); return; }
  if (a.length < 10) { toast('新密码至少 10 位'); return; }
  if (a !== b) { toast('两次输入的新密码不一致'); return; }
  if (a === oldP) { toast('新密码不能和当前密码一样'); return; }
  try {
    await api('/auth/change-password', { method: 'POST', body: { old_password: oldP, new_password: a } });
    toast('密码已设置，请用新密码登录');
    setTimeout(() => logout(), 600);
  } catch (e) { toast(e.message); }
}

async function doLogin() {
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  if (!username || !password) { toast('请输入账号和密码'); return; }
  try {
    const data = await api('/login', { method: 'POST', body: { username, password } });
    applyLogin(data);
  } catch (e) { toast(e.message); }
}

function loginTab(which) {
  const sms = which === 'sms';
  document.getElementById('panePwd').style.display = sms ? 'none' : '';
  document.getElementById('paneSms').style.display = sms ? '' : 'none';
  document.getElementById('tabPwd').classList.toggle('on', !sms);
  document.getElementById('tabSms').classList.toggle('on', sms);
  (sms ? document.getElementById('loginPhone') : document.getElementById('loginUser')).focus();
}

let smsCountdown = null;

async function sendSmsCode() {
  const btn = document.getElementById('smsSendBtn');
  const phone = document.getElementById('loginPhone').value.replace(/\D/g, '');
  const tip = document.getElementById('smsTip');
  if (!/^1[3-9]\d{9}$/.test(phone)) { toast('请输入 11 位手机号'); return; }
  btn.disabled = true; btn.textContent = '发送中…';
  try {
    const r = await api('/auth/sms/send', { method: 'POST', body: { phone } });
    if (r.dev) { tip.textContent = '短信通道未开通，验证码已写入服务器日志'; if (r.code) tip.textContent += '：' + r.code; }
    else tip.textContent = '验证码已发送，5 分钟内有效';
    let left = 60;
    btn.textContent = left + ' 秒后重发';
    clearInterval(smsCountdown);
    smsCountdown = setInterval(() => {
      left -= 1;
      if (left <= 0) { clearInterval(smsCountdown); btn.disabled = false; btn.textContent = '获取验证码'; }
      else btn.textContent = left + ' 秒后重发';
    }, 1000);
  } catch (e) {
    btn.disabled = false; btn.textContent = '获取验证码';
    toast(e.message);
  }
}

async function doSmsLogin() {
  const phone = document.getElementById('loginPhone').value.replace(/\D/g, '');
  const code = document.getElementById('loginCode').value.replace(/\D/g, '');
  const tip = document.getElementById('smsTip');
  if (!/^1[3-9]\d{9}$/.test(phone)) { toast('请输入 11 位手机号'); return; }
  if (code.length !== 6) { toast('请输入 6 位验证码'); return; }
  try {
    const r = await api('/auth/sms/verify', { method: 'POST', body: { phone, code } });
    if (r.pending) { tip.textContent = r.message; toast(r.message); return; }
    applyLogin(r);
  } catch (e) { toast(e.message); }
}

// ===== 通用弹窗 =====
function openModal(html, width, cls) {
  const w = document.getElementById('modalWrap');
  w.innerHTML = '<div class="modal ' + (cls || '') + '" style="width:' + (width || 560) + 'px">' +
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
  const dots = pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#A32F1B" stroke="#fff" stroke-width="2"><title>${months[i]}：${money(vals[i])} 元</title></circle>`).join('');
  const labels = pts.map((p, i) => `<text x="${p[0]}" y="${h-12}" text-anchor="middle" font-size="11" fill="#898781">${months[i]}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="销售额趋势">${grid}<polygon points="${area}" fill="#A32F1B" opacity="0.10"/><polyline points="${poly}" fill="none" stroke="#A32F1B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}${labels}</svg>`;
}

function shareChart(rows, minPct = 2, maxItems = 8) {
  if (!rows || !rows.length) return '<div class="empty">暂无数据</div>';
  const totalAll = rows.reduce((s, r) => s + Number(r.qty || 0), 0) || 1;
  const sorted = rows.slice().sort((a, b) => Number(b.qty || 0) - Number(a.qty || 0));
  const kept = [];
  let rest = 0, restN = 0;
  sorted.forEach((r, i) => {
    const pct = Math.round(Number(r.qty || 0) / totalAll * 100);
    if (i < maxItems && pct >= minPct) kept.push(r);
    else { rest += Number(r.qty || 0); restN++; }
  });
  if (restN) kept.push({ name: `其他 ${restN} 项`, qty: rest, __rest: true });
  rows = kept;
  const total = totalAll;
  const colors = ['#A32F1B', '#C49A4F', '#8C6A3F', '#6E7F52', '#B4552F', '#9E7B57', '#7A3B2E', '#C9A87C', '#BDB5A8'];
  const colorOf = (r, i) => (r.__rest ? '#BDB5A8' : colors[i % 8]);
  const segs = rows.map((r, i) => {
    const pct = Math.round(Number(r.qty || 0) / total * 100);
    return `<div class="seg" style="width:${pct}%;background:${colorOf(r, i)}" title="${esc(r.name)} ${pct}%"></div>`;
  }).join('');
  const legend = rows.map((r, i) => {
    const pct = Math.round(Number(r.qty || 0) / total * 100);
    return `<span class="li"><span class="sw" style="background:${colorOf(r, i)}"></span>${esc(r.name)} · ${pct}%</span>`;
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
    erpUrl: '/import/erp/products',
    erpName: '公司 ERP 存货基本档案 / 现存量',
    erpHint: '读取公司 ERP 的《存货基本档案》或《现存量明细》，第 1 行或第 8 行表头都能识别；先预检，确认后再写入。',
    erpCols: ['存货编码', '存货名称', '主计量单位', '规格 / 型号（可选）', '参考售价（可选）'],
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
    erpUrl: '/import/erp/orders',
    erpName: '公司 ERP 销售明细',
    erpHint: '读取公司 ERP《销售明细》，按单据号合并成订单；先预检，确认后再写入。',
    erpCols: ['客户', '单据号', '单据日期', '存货编码', '数量', '原币含税单价', '是否赠品'],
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
    erpUrl: '/import/erp/customers',
    erpName: '公司 ERP 客商基本档案',
    erpHint: '读取公司 ERP《客商基本档案2026》，自动识别第 5 行表头；已停用客商跳过，质保金客户照常导入，编码带多余字符的行跳过，先预检再写入。',
    erpCols: ['客商编码', '客商名称', '所属省/市/街道', '联系人', '电话 / 手机'],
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
    erpUrl: '/import/erp/prices',
    erpName: '公司 ERP 销售明细',
    erpHint: '读取公司 ERP《销售明细》，按客户 × 存货取最近成交价；先预检，确认后再写入。',
    erpCols: ['客户', '客户编码', '单据日期', '存货编码', '原币含税单价', '是否赠品'],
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
  XL = { kind, cfg, mode: (cfg.modes && cfg.modes[0] ? cfg.modes[0].key : ''), data: '', name: '', erp: !!cfg.erpUrl };
  const modes = cfg.modes || [];
  openModal(`
    <div class="xl-top">
      <div class="xl-kicker">DATA IMPORT · 数据接入</div>
      <h3>${esc(cfg.title)}</h3>
      <p class="xl-sub" id="xlSub">${esc(cfg.hint || '把公司 ERP 导出的 Excel 直接接入系统。')}</p>
      <div class="xl-steps">
        <div class="xl-step on" id="xlStepFile"><b>01</b><span>选择文件</span></div>
        <i></i>
        <div class="xl-step" id="xlStepPreview"><b>02</b><span>预检</span></div>
        <i></i>
        <div class="xl-step" id="xlStepWrite"><b>03</b><span>写入</span></div>
      </div>
    </div>
    <div class="xl-body">
      ${cfg.erpUrl ? `<div class="xl-block">
        <div class="xl-label">文件格式</div>
        <div class="xl-seg" id="xlFmt">
          <button type="button" class="on" onclick="xlFmt(true)">${esc(cfg.erpName)}</button>
          <button type="button" onclick="xlFmt(false)">通用模板</button>
        </div>
        <p class="xl-hint" id="xlFmtHint">先预检，确认后才写入；写入后可整批撤销。</p>
      </div>` : ''}
      ${modes.length ? `<div class="xl-block" id="xlModesBlock">
        <div class="xl-label">导入方式</div>
        <div class="xl-seg xl-seg-3" id="xlModes">${modes.map((m, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" data-k="${m.key}" onclick="xlMode(this,'${m.key}')">${esc(m.label)}</button>`).join('')}</div>
        <p class="xl-hint" id="xlModeDesc">${esc(modes[0].desc || '')}</p>
      </div>` : ''}
      <div class="xl-pick" id="xlPick" onclick="xlChoose()" ondragover="xlDrag(event,true)" ondragleave="xlDrag(event,false)" ondrop="xlDrop(event)">
        <div class="xl-pick-ic">↓</div>
        <div class="xl-pick-tx"><b>选择 Excel 文件</b><span>支持 .xlsx / .xls / .csv · 最大 12MB</span></div>
        <span class="xl-pick-btn">浏览文件</span>
      </div>
      <p class="xl-file" id="xlFileName">尚未选择文件</p>
      <p class="xl-cols" id="xlCols">表头需要包含：${cfg.cols.map(esc).join('、')}</p>
      <div class="xl-template" id="xlTemplateRow">
        <button type="button" class="xl-text" onclick="xlTemplate()">下载通用 CSV 模板 →</button>
      </div>
      <div id="xlResult"></div>
      <div class="xl-actions" id="xlBottomActions">
        <button class="xl-text" type="button" onclick="closeModal()">取消</button>
        <button class="btn primary" type="button" id="xlRunBtn" onclick="xlRun()">${XL.erp ? '开始预检' : '开始导入'}</button>
      </div>
    </div>
  `, 720, 'xl-modal');
  xlFmt(XL.erp);
}

function xlMode(el, key) {
  if (!XL) return;
  XL.mode = key;
  document.querySelectorAll('#xlModes button').forEach(b => b.classList.toggle('on', b === el));
  const m = (XL.cfg.modes || []).filter(x => x.key === key)[0];
  const d = document.getElementById('xlModeDesc');
  if (d && m) d.textContent = m.desc || '';
}

function xlFmt(isErp) {
  if (!XL || !XL.cfg.erpUrl) return;
  XL.erp = !!isErp;
  XL.data = '';
  XL.name = '';
  const fn = document.getElementById('xlFileName');
  if (fn) { fn.textContent = '尚未选择文件'; fn.classList.remove('has'); }
  const pick = document.getElementById('xlPick');
  if (pick) pick.classList.remove('ready');
  const box = document.getElementById('xlFmt');
  if (box) Array.from(box.querySelectorAll('button')).forEach((b, i) => b.classList.toggle('on', isErp ? i === 0 : i === 1));
  const h = document.getElementById('xlFmtHint');
  if (h) h.textContent = isErp
    ? '先预检，确认后才写入；写入后可整批撤销。销售明细按历史订单导入，状态为已签收。'
    : '通用模板会直接写入；公司 ERP 文件建议用左侧入口先预检。';
  const sub = document.getElementById('xlSub');
  if (sub) sub.textContent = (isErp && XL.cfg.erpHint) ? XL.cfg.erpHint : (XL.cfg.hint || '把公司 ERP 导出的 Excel 直接接入系统。');
  const colLine = document.getElementById('xlCols');
  if (colLine) {
    const cols = (isErp && XL.cfg.erpCols) ? XL.cfg.erpCols : XL.cfg.cols;
    colLine.textContent = '表头需要包含：' + cols.join('、');
  }
  const m = document.getElementById('xlModesBlock');
  if (m) m.style.display = isErp ? 'none' : '';
  const tr = document.getElementById('xlTemplateRow');
  if (tr) tr.style.display = isErp ? 'none' : '';
  const btn = document.getElementById('xlRunBtn');
  if (btn) btn.textContent = isErp ? '开始预检' : '开始导入';
  const res = document.getElementById('xlResult');
  if (res) res.innerHTML = '';
  xlBottom(true);
  xlStep(1);
}

function xlStep(n) {
  ['xlStepFile', 'xlStepPreview', 'xlStepWrite'].forEach((id, i) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('done', i + 1 < n);
    el.classList.toggle('on', i + 1 === n);
  });
}

function xlBottom(show) {
  const el = document.getElementById('xlBottomActions');
  if (el) el.style.display = show ? '' : 'none';
}

function xlSize(n) {
  if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

function xlReadFile(f) {
  if (!f) return;
  if (f.size > 12 * 1024 * 1024) return toast('文件超过 12MB，请拆分成小文件');
  const fr = new FileReader();
  fr.onload = function () {
    XL.data = fr.result;
    XL.name = f.name;
    const box = document.getElementById('xlFileName');
    if (box) box.innerHTML = '<b>' + esc(f.name) + '</b><span>' + xlSize(f.size) + '</span>';
    if (box) box.classList.add('has');
    const z = document.getElementById('xlPick');
    if (z) z.classList.add('ready');
    xlStep(1);
    const res = document.getElementById('xlResult');
    if (res) res.innerHTML = '';
    xlBottom(true);
    const btn = document.getElementById('xlRunBtn');
    if (btn) btn.textContent = XL.erp ? '开始预检' : '开始导入';
  };
  fr.readAsDataURL(f);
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
    xlReadFile(el.files && el.files[0]);
  };
  el.click();
}

function xlDrag(e, on) {
  e.preventDefault();
  const z = document.getElementById('xlPick');
  if (z) z.classList.toggle('drag', on);
}

function xlDrop(e) {
  e.preventDefault();
  xlDrag(e, false);
  xlReadFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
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
  if (btn) { btn.disabled = true; btn.textContent = XL.erp ? '预检中…' : '导入中…'; }
  if (box) box.innerHTML = '<p class="hint">' + (XL.erp ? '正在解析并预检，不会写入数据库…' : '正在解析并写入，请不要关闭…') + '</p>';
  try {
    const body = Object.assign({ data: XL.data }, XL.mode ? { mode: XL.mode } : {});
    if (XL.erp && XL.cfg.erpUrl) {
      body.preview = true;
      const r = await api(XL.cfg.erpUrl, { method: 'POST', body });
      if (box) box.innerHTML = xlErpPreviewHTML(r);
      if (btn) btn.textContent = '重新预检';
      xlBottom(false);
      xlStep(2);
      return;
    }
    const r = await api(XL.cfg.url, { method: 'POST', body });
    if (box) box.innerHTML = xlResultHTML(r);
    xlBottom(false);
    const n = r.count != null ? r.count : (r.orders || 0);
    toast('✅ 导入完成：' + n + ' 条');
  } catch (e) {
    if (box) box.innerHTML = '<p class="err">导入失败：' + esc(e.message) + '</p>';
    xlBottom(true);
  } finally {
    if (btn) { btn.disabled = false; if (btn.textContent === '导入中…') btn.textContent = '再导入一次'; }
  }
}

function xlErpRows(r) {
  const rows = [];
  if (r.kind === 'product') {
    rows.push(['存货行数', r.total], ['新增商品', r.create], ['更新商品', r.update], ['新增在售', r.active], ['新增下架', r.inactive], ['新增无价', r.noPrice], ['系统独有（不删）', r.dbOnly]);
  } else if (r.kind === 'stock') {
    rows.push(['库存 SKU', r.total], ['可匹配', r.matched], ['缺产品', r.missing], ['结存合计', r.qty]);
  } else if (r.kind === 'price') {
    rows.push(['价格对', r.total], ['客户数', r.customers], ['商品数', r.products], ['缺客户（会补建）', r.createCustomers], ['缺商品', r.missingProducts]);
  } else if (r.kind === 'order') {
    rows.push(['订单数', r.orders], ['明细行', r.lines], ['赠品行', r.gifts], ['订单总额（非赠品）', r.total], ['含赠品毛额', r.gross], ['赠品金额（不计入）', r.giftAmount], ['已存在跳过', r.existing], ['将新增', r.create], ['缺客户（会补建）', r.createCustomers], ['缺商品', r.missingProducts]);
  } else {
    Object.keys(r).forEach(k => {
      if (['kind', 'warnings', 'errors', 'errorCount', 'sample', 'preview'].includes(k)) return;
      if (typeof r[k] !== 'object') rows.push([k, r[k]]);
    });
  }
  return rows;
}

function xlErpValue(k, v) {
  const n = Number(v);
  if (/金额|总额|毛额/.test(k) && isFinite(n)) {
    return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (typeof v === 'number' || (/^\d+(\.\d+)?$/.test(String(v)) && isFinite(n))) {
    return n.toLocaleString('zh-CN');
  }
  return String(v == null ? '' : v);
}

function xlErpPreviewHTML(r) {
  const rows = xlErpRows(r);
  const warns = (r.warnings || []).map(w => '<li>' + esc(w) + '</li>').join('');
  const errs = (r.errors || []).map(e => '<li>' + esc(e) + '</li>').join('');
  const more = r.errorCount > (r.errors || []).length ? `<p class="xl-more">共 ${r.errorCount} 条问题，只显示前 ${(r.errors || []).length} 条。</p>` : '';
  return `<div class="xl-preview">
      <div class="xl-preview-hd">
        <span class="xl-badge">预检 · 未写入</span>
        <span class="xl-preview-file">${esc(XL && XL.name ? XL.name : '')}</span>
      </div>
      <div class="xl-metrics">${rows.map(([k, v]) => `<div class="xl-metric"><span>${esc(k)}</span><b>${esc(xlErpValue(k, v))}</b></div>`).join('')}</div>
      ${errs ? `<div class="xl-callout error"><b>需要处理的问题</b><ul>${errs}</ul>${more}</div>` : (warns ? `<div class="xl-callout warn"><b>提醒</b><ul>${warns}</ul></div>` : `<div class="xl-callout ok"><b>检查通过</b><span>没有发现需要处理的问题。</span></div>`)}
      <p class="xl-note">预检只读，不写入数据库。确认数字和问题清单无误后，再点「确认写入」。</p>
      <div class="xl-actions">
        <button class="xl-text" type="button" onclick="closeModal()">取消</button>
        <button class="btn primary" type="button" id="xlCommitBtn" onclick="xlCommit()">确认写入</button>
      </div>
    </div>`;
}

async function xlCommit() {
  if (!XL || !XL.cfg.erpUrl) return;
  const box = document.getElementById('xlResult');
  const btn = document.getElementById('xlCommitBtn');
  if (btn) { btn.disabled = true; btn.textContent = '写入中…'; }
  if (box) box.innerHTML = '<div class="xl-loading"><i></i><p>正在写入，请不要关闭窗口…</p></div>';
  try {
    const r = await api(XL.cfg.erpUrl, { method: 'POST', body: { data: XL.data, preview: false, mode: XL.mode } });
    if (box) box.innerHTML = xlResultHTML(r);
    xlBottom(false);
    xlStep(3);
    toast('✅ 已导入，可撤销');
  } catch (e) {
    if (box) box.innerHTML = '<p class="err">导入失败：' + esc(e.message) + '</p>';
    xlBottom(true);
    if (btn) { btn.disabled = false; btn.textContent = '确认写入'; }
  }
}

async function xlRollback(id) {
  if (!id) return;
  if (!confirm('撤销这一批导入？会删除本批新增的订单/价格/商品，并还原被更新的记录。')) return;
  const box = document.getElementById('xlResult');
  if (box) box.innerHTML = '<p class="hint">正在撤销…</p>';
  try {
    const r = await api('/import/erp/rollback', { method: 'POST', body: { batch_id: id } });
    if (box) box.innerHTML = `<div class="xl-preview">
      <div class="xl-preview-hd"><span class="xl-badge">已撤销</span><span class="xl-preview-file">批次 #${id}</span></div>
      <div class="xl-metrics">
        <div class="xl-metric"><span>删除订单</span><b>${r.orders || 0}</b></div>
        <div class="xl-metric"><span>还原/删除价格</span><b>${r.prices || 0}</b></div>
        <div class="xl-metric"><span>还原/删除商品</span><b>${r.products || 0}</b></div>
        <div class="xl-metric"><span>还原/删除客户</span><b>${r.customers || 0}</b></div>
        <div class="xl-metric"><span>还原库存</span><b>${r.stock || 0}</b></div>
      </div>
      ${(r.warnings || []).length ? '<div class="xl-callout warn"><b>保留项</b><ul>' + r.warnings.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></div>' : '<div class="xl-callout ok"><b>已撤销</b><span>本批写入已撤回。</span></div>'}
      <div class="xl-actions"><button class="btn primary" type="button" onclick="closeModal()">关闭</button></div>
    </div>`;
    xlBottom(false);
    toast('已撤销');
  } catch (e) {
    if (box) box.innerHTML = '<p class="err">撤销失败：' + esc(e.message) + '</p>';
    xlBottom(true);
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
  if (r.batchId) rows.push(['批次号', '#' + r.batchId]);
  const errs = (r.errors || []).map(e => '<li>' + esc(e) + '</li>').join('');
  const more = r.errorCount > (r.errors || []).length ? `<p class="xl-more">共 ${r.errorCount} 条问题，只显示前 ${(r.errors || []).length} 条。</p>` : '';
  return `<div class="xl-preview">
      <div class="xl-preview-hd">
        <span class="xl-badge ok">写入完成</span>
        <span class="xl-preview-file">${r.batchId ? '批次 #' + r.batchId : (XL && XL.name ? esc(XL.name) : '')}</span>
      </div>
      ${rows.length ? `<div class="xl-metrics">${rows.map(([k, v]) => `<div class="xl-metric"><span>${esc(k)}</span><b>${esc(xlErpValue(k, v))}</b></div>`).join('')}</div>` : ''}
      ${errs ? `<div class="xl-callout error"><b>需要处理的问题</b><ul>${errs}</ul>${more}</div>` : `<div class="xl-callout ok"><b>已完成</b><span>数据已写入，可以继续下一步。</span></div>`}
      ${r.orderNos && r.orderNos.length ? `<p class="xl-more">单号：${r.orderNos.map(esc).join('、')}${r.orders > r.orderNos.length ? '…' : ''}</p>` : ''}
      <p class="xl-note">${r.batchId ? '如需撤回，可整批撤销；撤销会删除本批新增记录并还原被更新的记录。' : '可关闭窗口，或前往对应页面查看结果。'}</p>
      <div class="xl-actions">
        ${r.batchId ? `<button class="xl-text danger" type="button" onclick="xlRollback(${r.batchId})">撤销本批</button>` : ''}
        <button class="btn primary" type="button" onclick="xlDone()">去查看</button>
      </div>
    </div>`;
}

function xlDone() {
  const after = XL && XL.cfg ? XL.cfg.after : null;
  closeModal();
  if (after) go(after);
}


// ===== 账户菜单 / 修改密码 =====
function userMenu() {
  if (!CURRENT_USER) return;
  openModal(`
    <div class="modal-hd"><h3>${esc(CURRENT_USER.name)}</h3></div>
    <div class="modal-bd">
      <div class="kpi-note" style="margin-bottom:12px">登录账号：${esc(CURRENT_USER.username || '')}</div>
      <div class="field"><label>原密码</label><input id="cpOld" type="password" autocomplete="current-password" /></div>
      <div class="field"><label>新密码（至少 10 位）</label><input id="cpNew" type="password" autocomplete="new-password" /></div>
      <div class="field"><label>再输一次新密码</label><input id="cpNew2" type="password" autocomplete="new-password" /></div>
      <div class="kpi-note">改完会自动退出，用新密码重新登录一次。</div>
    </div>
    <div class="modal-ft">
      <button class="btn" onclick="logout()">退出登录</button>
      <button class="btn primary" onclick="changePwd()">保存新密码</button>
    </div>`, 460);
}

async function changePwd() {
  const oldPassword = document.getElementById('cpOld').value;
  const a = document.getElementById('cpNew').value;
  const b = document.getElementById('cpNew2').value;
  if (!oldPassword || !a) { toast('请填写原密码和新密码'); return; }
  if (a.length < 10) { toast('新密码至少 10 位'); return; }
  if (a !== b) { toast('两次输入的新密码不一致'); return; }
  try {
    await api('/auth/change-password', { method: 'POST', body: { old_password: oldPassword, new_password: a } });
    closeModal();
    toast('密码已修改，请重新登录');
    setTimeout(() => logout(), 800);
  } catch (e) { toast(e.message); }
}
