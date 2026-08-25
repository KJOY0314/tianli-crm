// ===== 全局导航与交互逻辑 =====

// 侧边导航菜单定义（新增模块 = 在 PAGES 加一项 + 在 modules/ 加一个文件）
const PAGES = [
  { id:'dash', name:'工作台', ic:'▦', title:'工作台' },
  { id:'cust', name:'客户', ic:'☰', title:'客户管理' },
  { id:'prod', name:'产品', ic:'▤', title:'产品管理' },
  { id:'contract', name:'合同', ic:'▤', title:'经销合同' },
  { id:'order', name:'订单', ic:'▦', title:'订单管理' },
  { id:'visit', name:'拜访', ic:'◎', title:'渠道动销' },
  { id:'fin', name:'财务', ic:'¥', title:'财务管理' },
  { id:'report', name:'报表', ic:'▥', title:'报表分析' },
  { id:'sys', name:'系统', ic:'⚙', title:'系统管理' },
];

// 各模块页面注册表（modules/*.js 会往这里填页面内容）
const PAGES_MAP = {};

function renderNav(){
  const nav = document.getElementById('nav');
  nav.innerHTML = PAGES.map(p =>
    `<div class="nav-item" data-page="${p.id}" onclick="go('${p.id}')"><span class="ic">${p.ic}</span>${p.name}</div>`
  ).join('');
}

function go(id){
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === id));
  const p = PAGES.find(x => x.id === id);
  // 详情页（如客户详情）不在导航里，标题回退为「详情」，避免报错
  document.getElementById('pageTitle').textContent = p ? p.title : '详情';
  document.getElementById('content').innerHTML = PAGES_MAP[id]();
  document.getElementById('content').scrollTop = 0;
}

function doLogin(){
  document.getElementById('login').style.display = 'none';
  document.getElementById('app').classList.add('on');
  go('dash');
}

function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2200);
}

function closeOrder(){ document.getElementById('orderModal').classList.remove('on'); }
function submitOrder(){ closeOrder(); toast('✅ 订单已提交，待审核'); }

// ===== 图表 =====
function lineChart(){
  return `
  <svg viewBox="0 0 600 260" width="100%" role="img" aria-label="近6个月销售额趋势">
    ${[0,50,100,150,200].map(v => {
      const y = 220 - (v/200)*200;
      return `<line x1="50" y1="${y}" x2="580" y2="${y}" stroke="#e1e0d9" stroke-width="1"/>
              <text x="42" y="${y+4}" text-anchor="end" font-size="11" fill="#898781">${v}</text>`;
    }).join('')}
    <path d="M50,100 L156,85 L262,92 L368,64 L474,48 L580,32 L580,220 L50,220 Z" fill="#2a78d6" opacity="0.10"/>
    <path d="M50,100 L156,85 L262,92 L368,64 L474,48 L580,32" fill="none" stroke="#2a78d6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    ${[['50',100,'3月'],['156',85,'4月'],['262',92,'5月'],['368',64,'6月'],['474',48,'7月'],['580',32,'8月']].map(p =>
      `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#2a78d6" stroke="#fff" stroke-width="2"><title>${p[2]}：${(p[1]===100?120:p[1]===85?135:p[1]===92?128:p[1]===64?156:p[1]===48?172:188)} 万元</title></circle>
       <text x="${p[0]}" y="240" text-anchor="middle" font-size="11" fill="#898781">${p[2]}</text>`).join('')}
    <text x="580" y="20" text-anchor="end" font-size="12" fill="#1c5cab" font-weight="600">188 万</text>
  </svg>`;
}

function shareChart(){
  const segs = [
    ['老陈醋 500ml', 42, '#2a78d6'],
    ['果醋饮品 330ml', 25, '#eb6834'],
    ['米醋 500ml', 18, '#1baf7a'],
    ['袋装 300ml', 15, '#eda100'],
  ];
  return `
    <div class="hstack">
      ${segs.map((s,i) => `<div class="seg" style="width:${s[1]}%;background:${s[2]}" title="${s[0]} ${s[1]}%"></div>`).join('')}
    </div>
    <div class="legend">
      ${segs.map(s => `<span class="li"><span class="sw" style="background:${s[2]}"></span>${s[0]} · ${s[1]}%</span>`).join('')}
    </div>`;
}

// ===== 交互辅助 =====
function tab(el){
  el.parentElement.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const panes = el.parentElement.parentElement.querySelectorAll('.tabpane');
  const idx = Array.from(el.parentElement.children).indexOf(el);
  panes.forEach((p,i) => p.classList.toggle('on', i === idx));
}

function filterTable(input, tableId){
  const q = input.value.trim();
  document.querySelectorAll(`#${tableId} tbody tr`).forEach(r => {
    r.style.display = r.textContent.includes(q) ? '' : 'none';
  });
}

function punch(){ toast('📍 已进入定位打卡（本原型用手机端完成）'); }

function locate(){
  const st = document.getElementById('locStatus');
  const info = document.getElementById('locInfo');
  st.textContent = '定位中…';
  setTimeout(() => {
    st.innerHTML = '✅ 定位成功';
    st.style.color = '#006300';
    info.innerHTML = '业务员：张三 · 时间：14:23 · 坐标：39.9042°N, 116.4074°E<br>已关联客户：机关团购中心';
  }, 900);
}
