// 模块：客户（列表 + 详情 + 增删改）
// v2.1 视觉：手机端改成「客户信息卡」（名称/标签/联系/授信进度/操作一行到底），
// 桌面端换成 9 列紧凑表；搜索与等级/结算/锁单筛选即时生效，不再把 13 列拍成 13 行。
let CUSTOMER_ROWS = [];
const CUST_FILTER = { q: '', chip: 'all' };

function isPhone() { return window.matchMedia('(max-width: 768px)').matches; }

function custLevelText(c) {
  const lv = String((c && c.level) || '').trim();
  return lv && lv !== '未分级' ? lv + '级' : '未分级';
}

// 参考等级：按系统内非取消订单累计订货额估算，只读，不写 customers.level
// 口径：≥5万 A、≥1万 B、>0 C、无单 未分级（阈值在 server/routes/customers.js 的 suggested_level）
function custRefInfo(c) {
  const sug = String((c && c.suggested_level) || '').trim();
  return {
    sug: sug && sug !== '未分级' ? sug : '',
    n: Number((c && c.order_count) || 0),
    amt: Number((c && c.order_amount) || 0),
    last: String((c && c.last_order_date) || '').slice(0, 10),
  };
}

function custRefSub(c) {
  const r = custRefInfo(c);
  if (!r.sug || r.sug === String((c && c.level) || '未分级')) return '';
  return `<span class="muted refsub" title="按系统内非取消订单累计订货额估算，仅供参考">参考 ${r.sug} · ¥${money(r.amt)} / ${r.n} 单</span>`;
}

function custStats() {
  let credit = 0, locked = 0, used = 0, open = 0;
  CUSTOMER_ROWS.forEach(c => {
    const st = custCreditState(c);
    if (st.settle === '赊销') credit++;
    if (custLocked(st.locked)) locked++;
    if (c.login_username) open++;
    used += st.used;
  });
  return { credit, locked, used, open };
}

function custCreditBar(st) {
  const pct = st.limit > 0 ? Math.min(100, Math.round(st.used / st.limit * 100)) : 0;
  const cls = pct >= 90 ? 'crit' : (pct >= 60 ? 'warn' : '');
  return `<div class="c-bar ${cls}"><i style="width:${pct}%"></i></div>`;
}

function custMatch(c) {
  const f = CUST_FILTER;
  const chip = f.chip || 'all';
  if (chip !== 'all') {
    const st = custCreditState(c);
    if (chip === '赊销') { if (st.settle !== '赊销') return false; }
    else if (chip === 'lock') { if (!custLocked(st.locked)) return false; }
    else if (chip === 'open') { if (!c.login_username) return false; }
    else if (String(c.level || '未分级') !== chip) return false;
  }
  const q = String(f.q || '').trim().toLowerCase();
  if (!q) return true;
  return [c.name, c.contact, c.phone, c.salesperson_name, c.login_username, c.address, c.tag, c.ctype]
    .some(v => String(v || '').toLowerCase().indexOf(q) >= 0);
}

// —— 手机端：客户信息卡 ——
function custCardHTML(c, canMg) {
  const st = custCreditState(c);
  const locked = custLocked(st.locked);
  return `<div class="c-card">
    <div class="c-top">
      <div class="c-name">${esc(c.name)}</div>
      <div class="c-tags">
        <span class="tag blue">${custLevelText(c)}</span>
        ${st.settle === '赊销' ? '<span class="tag warn">赊销</span>' : '<span class="tag">现款</span>'}
        ${locked ? '<span class="tag crit">锁单</span>' : ''}
      </div>
    </div>
    <div class="c-sub">
      ${c.contact ? `<span>${esc(c.contact)}</span>` : ''}
      ${c.phone ? `<a class="c-tel" href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ''}
      ${c.salesperson_name ? `<span class="muted">${esc(c.salesperson_name)}</span>` : ''}
      ${c.tag ? `<span class="muted">${esc(c.tag)}</span>` : ''}
      ${custRefSub(c)}
    </div>
    ${st.limit > 0 ? `<div class="c-credit">
      <span>可用 <b>¥${money(st.left)}</b></span>
      <span class="muted">额度 ¥${money(st.limit)} · 已用 ¥${money(st.used)}</span>
    </div>
    ${custCreditBar(st)}` : (st.settle === '赊销' ? '<div class="c-credit"><span class="muted">赊销 · 未设授信额度，下单前请先设置额度</span></div>' : '')}
    <div class="c-foot">
      <div class="c-state">${statusTag(c.status)}${c.login_username ? '<span class="tag good">账号已开通</span>' : '<span class="tag">未开通账号</span>'}</div>
      <div class="c-acts">
        <span class="link" onclick="go('custDetail', ${c.id})">详情</span>
        ${canMg ? `<span class="link" onclick="custCredit(${c.id})">授信</span>
        <span class="link" onclick="custEdit(${c.id})">编辑</span>
        <span class="link" onclick="custAccount(${c.id})">${c.login_username ? '改密' : '开号'}</span>` : ''}
      </div>
    </div>
  </div>`;
}

// —— 桌面端：紧凑表格（9 列）——
function custTableHTML(rows, canMg) {
  return `<div class="card">
    <div class="tbl-wrap"><table class="tbl tbl-cust">
      <colgroup><col style="width:20%"><col style="width:6%"><col style="width:6%"><col style="width:12%"><col style="width:13%"><col style="width:6%"><col style="width:8%"><col style="width:6%"><col style="width:23%"></colgroup>
      <thead><tr><th>客户</th><th>等级</th><th>结算</th><th>授信（可用 / 额度）</th><th>联系人</th><th>业务员</th><th>账号</th><th>状态</th><th class="ta-r">操作</th></tr></thead>
      <tbody>${rows.map(c => {
        const st = custCreditState(c);
        return `<tr>
          <td><span class="link" onclick="go('custDetail', ${c.id})">${esc(c.name)}</span>
            <div class="sub">${esc(c.ctype || '')}${c.tag ? ' · ' + esc(c.tag) : ''}${c.address ? ' · ' + esc(c.address) : ''}</div>${custRefSub(c)}</td>
          <td><span class="tag blue">${custLevelText(c)}</span></td>
          <td>${st.settle === '赊销' ? '<span class="tag warn">赊销</span>' : '<span class="tag">现款</span>'}</td>
          <td class="num">${st.limit > 0 ? `¥${money(st.left)}<div class="sub">额度 ¥${money(st.limit)} · 已用 ¥${money(st.used)}</div>` : '<span class="muted">未设授信</span>'}</td>
          <td>${esc(c.contact || '—')}<div class="sub">${esc(c.phone || '')}</div></td>
          <td>${esc(c.salesperson_name || '—')}</td>
          <td>${c.login_username ? esc(c.login_username) : '<span class="muted">未开通</span>'}</td>
          <td>${statusTag(c.status)}${custLocked(st.locked) ? ' <span class="tag crit">锁单</span>' : ''}</td>
          <td class="row-actions ta-r">
            <span class="link" onclick="go('custDetail', ${c.id})">查看</span>
            ${canMg ? `<span class="link" onclick="custCredit(${c.id})">授信</span><span class="link" onclick="custEdit(${c.id})">编辑</span><span class="link" onclick="custAccount(${c.id})">${c.login_username ? '改密' : '开号'}</span><span class="link danger" onclick="custDel(${c.id})">删除</span>` : ''}
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>
    ${rows.length ? '' : '<div class="empty">没有匹配的客户</div>'}
  </div>`;
}

function custListHTML() {
  const rows = CUSTOMER_ROWS.filter(custMatch);
  const canMg = isCustManager();
  if (isPhone()) {
    return rows.length ? `<div class="c-list">${rows.map(c => custCardHTML(c, canMg)).join('')}</div>`
      : '<div class="empty">没有匹配的客户</div>';
  }
  return custTableHTML(rows, canMg);
}

function custFilterSoon() {
  clearTimeout(custFilterSoon.t);
  custFilterSoon.t = setTimeout(custFilter, 150);
}

function custFilter() {
  const q = document.getElementById('custQ');
  if (q) CUST_FILTER.q = q.value;
  const box = document.getElementById('custList');
  if (box) box.innerHTML = custListHTML();
  const cnt = document.getElementById('custCnt');
  if (cnt) {
    const n = CUSTOMER_ROWS.filter(custMatch).length;
    const st2 = custStats();
    const base = `${CUSTOMER_ROWS.length} 家 · 赊销 ${st2.credit} · 锁单 ${st2.locked} · 授信占用 ¥${money(st2.used)}`;
    cnt.textContent = n === CUSTOMER_ROWS.length ? base : `${base} · 筛出 ${n}`;
  }
  applyDataLabels();
}

function custPickChip(el, key) {
  CUST_FILTER.chip = key;
  document.querySelectorAll('#custChips .chip-f').forEach(b => b.classList.toggle('on', b === el));
  custFilter();
}

PAGES_MAP['cust'] = async () => {
  CUSTOMER_ROWS = await api('/customers');
  const canMg = isCustManager();
  const st = custStats();
  const chips = [['all', '全部'], ['A', 'A 级'], ['B', 'B 级'], ['C', 'C 级'], ['未分级', '未分级'], ['赊销', '赊销'], ['lock', '已锁单'], ['open', '已开号']];
  CUST_FILTER.q = '';
  return `
  <div class="pg-hd">
    <div>
      <div class="t">客户档案</div>
      <div class="s" id="custCnt">${CUSTOMER_ROWS.length} 家 · 赊销 ${st.credit} · 锁单 ${st.locked} · 授信占用 ¥${money(st.used)}</div>
    </div>
    ${canMg ? '<button class="btn primary" onclick="custCreate()">＋ 新建客户</button>' : '<span class="kpi-note">仅内勤可增删</span>'}
  </div>

  <div class="stat-strip">
    <div class="stat"><b>${CUSTOMER_ROWS.length}</b><span>客户总数</span></div>
    <div class="stat"><b>${st.credit}</b><span>赊销客户</span></div>
    <div class="stat"><b>¥${money(st.used)}</b><span>授信占用</span></div>
    <div class="stat"><b>${st.open}</b><span>已开账号</span></div>
  </div>

  <div class="list-tools">
    <div class="search-box">
      <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5 16.6 16.6"/></svg>
      <input id="custQ" placeholder="搜客户名称 / 联系人 / 电话" oninput="custFilterSoon()" />
      ${canMg ? '<button class="btn xl-entry" onclick="xlOpen(\'customer\')">导入</button>' : ''}
    </div>
    <div class="chips" id="custChips">
      ${chips.map(([k, label], i) => `<button class="chip-f${i === 0 ? ' on' : ''}" data-k="${k}" onclick="custPickChip(this,'${k}')">${label}</button>`).join('')}
    </div>
  </div>

  <div id="custList">${custListHTML()}</div>

  ${canMg ? '<button class="fab" title="新建客户" onclick="custCreate()">＋</button>' : ''}
  `;
};

PAGES_MAP['custDetail'] = async (id) => {
  const c = await api('/customers/' + id);
  const st = custCreditState(c);
  const canMg = isCustManager();
  const locked = custLocked(st.locked);
  const ref = custRefInfo(c);
  const paneTable = (heads, rows, emptyText) => rows && rows.length
    ? `<div class="tbl-wrap"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : `<div class="empty">${emptyText}</div>`;
  return `
  <div class="detail-hd">
    <button class="btn btn-sm" onclick="go('cust')">←</button>
    <div class="dh-main">
      <div class="dh-name">${esc(c.name)}
        <span class="tag blue">${custLevelText(c)}</span>
        ${statusTag(c.status)}
        ${locked ? '<span class="tag crit">已锁单</span>' : ''}
        ${st.settle === '赊销' ? '<span class="tag warn">赊销</span>' : '<span class="tag">现款</span>'}
      </div>
      <div class="dh-sub">
        ${esc(c.ctype || '')}${c.tag ? ' · ' + esc(c.tag) : ''}
        ${c.contact ? ' · ' + esc(c.contact) : ''}
        ${c.phone ? ' · <a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a>' : ''}
      </div>
    </div>
    ${canMg ? `<button class="btn btn-sm" onclick="custEdit(${c.id})">编辑</button>` : ''}
  </div>

  <div class="grid cols-3">
    <div class="card tile"><div class="label">累计订货</div><div class="value">¥${money(ref.amt)}</div></div>
    <div class="card tile"><div class="label">订单笔数</div><div class="value">${ref.n}</div></div>
    <div class="card tile"><div class="label">最近下单</div><div class="value">${ref.last || '—'}</div></div>
  </div>

  <div class="ref-line">
    <span>分级参考 <b>${ref.sug ? ref.sug + ' 级' : '未分级'}</b></span>
    <span class="muted">按系统内非取消订单累计订货额估算：≥5 万 A、≥1 万 B、其余 C；不自动改客户等级</span>
  </div>

  <div class="qact">
    ${canMg ? `<button class="btn" onclick="custCredit(${c.id}, 'detail')">授信设置</button>
    <button class="btn" onclick="custAccount(${c.id})">${c.login_username ? '重置密码' : '开通账号'}</button>
    <button class="btn ${locked ? '' : 'danger'}" onclick="custLockDo(${c.id}, ${locked ? 'false' : 'true'}, 'detail')">${locked ? '解锁' : '锁单'}</button>` : ''}
    <button class="btn" onclick="go('order')">去下单</button>
  </div>

  ${custCreditCardHTML(c, canMg)}

  <div class="card mt16">
    <div class="card-b" style="padding:0 18px">
      <div class="tabs">
        <div class="tab active" onclick="tab(this)">基本信息</div>
        <div class="tab" onclick="tab(this)">资质归档</div>
        <div class="tab" onclick="tab(this)">拜访记录</div>
        <div class="tab" onclick="tab(this)">订单记录</div>
        <div class="tab" onclick="tab(this)">回款记录</div>
      </div>
      <div class="tabpane on" style="padding:8px 0 18px">
        <div class="form-grid">
          <div><label>客户名称</label><input value="${esc(c.name)}" disabled></div>
          <div><label>统一社会信用代码</label><input value="${esc(c.code)}" disabled></div>
          <div><label>客户类型</label><input value="${esc(c.ctype)}" disabled></div>
          <div><label>客户标签</label><input value="${esc(c.tag)}" disabled></div>
          <div><label>联系人</label><input value="${esc(c.contact)}" disabled></div>
          <div><label>电话</label><input value="${esc(c.phone)}" disabled></div>
          <div><label>归属业务员</label><input value="${esc(c.salesperson_name || '')}" disabled></div>
          <div><label>登录账号</label><input value="${esc(c.login_username || '未开通')}" disabled></div>
          <div class="full"><label>联系地址</label><input value="${esc(c.address)}" disabled></div>
          <div class="full"><label>经营品牌及体量</label><input value="${esc(c.brand_scale)}" disabled></div>
        </div>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        ${paneTable(['附件名称', '类型', '状态', '备注'], (c.files || []).map(f => `<tr><td>${esc(f.fname)}</td><td class="muted">${esc(f.ftype)}</td><td>${statusTag(f.status)}</td><td class="muted">${esc(f.note)}</td></tr>`), '暂无资质附件')}
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        ${paneTable(['拜访日期', '业务员', '沟通内容', '状态'], (c.visits || []).map(v => `<tr><td>${v.visit_date}</td><td>${esc(v.salesperson_name || '')}</td><td>${esc(v.content)}</td><td>${statusTag(v.status)}</td></tr>`), '暂无拜访记录')}
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        ${paneTable(['订单号', '金额', '状态', '日期'], (c.orders || []).map(o => `<tr><td>${esc(o.order_no)}</td><td class="num">¥${money(o.total)}</td><td>${statusTag(o.status)}</td><td>${o.order_date}</td></tr>`), '暂无订单')}
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        ${paneTable(['回款日期', '金额', '方式'], (c.payments || []).map(p => `<tr><td>${p.pay_date}</td><td class="num">¥${money(p.amount)}</td><td>${esc(p.method)}</td></tr>`), '暂无回款')}
      </div>
    </div>
  </div>`;
};

// 横竖屏切换（跨断点）时重画列表，避免手机/桌面布局错位
window.matchMedia('(max-width: 768px)').addEventListener('change', () => {
  const box = document.getElementById('custList');
  if (box) { box.innerHTML = custListHTML(); applyDataLabels(); }
});

function custCreate() { custForm(null); }
function custEdit(id) { custForm(CUSTOMER_ROWS.find(r => r.id === id)); }

async function custForm(c) {
  const users = await api('/users');
  const sales = users.filter(u => u.role === '业务员');
  const v = c || {};
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${c ? '编辑客户' : '新建客户'}</h3>
    <div class="form-grid">
      <div><label>客户名称 *</label><input id="f_name" value="${esc(v.name || '')}" /></div>
      <div><label>客户类型</label><select id="f_ctype">${sel(['经销商', '二级分销商'], v.ctype || '经销商')}</select></div>
      <div><label>客户标签</label><select id="f_tag">${sel(['流通', '直供KA', '餐饮', '团购', '终端', '线上', '工业加工'], v.tag || '流通')}</select></div>
      <div><label>归属业务员</label><select id="f_sales">${sales.map(u => `<option value="${u.id}" ${Number(v.salesperson_id) === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>
      <div><label>联系人</label><input id="f_contact" value="${esc(v.contact || '')}" /></div>
      <div><label>电话</label><input id="f_phone" value="${esc(v.phone || '')}" /></div>
      <div><label>合作状态</label><select id="f_status">${sel(['合作中', '潜在', '暂停'], v.status || '合作中')}</select></div>
      <div><label>客户等级</label><select id="f_level">${sel(['未分级', 'A', 'B', 'C'], v.level || '未分级')}</select></div>
      <div><label>结算方式</label><select id="f_settle">${sel(['现款', '赊销'], v.settle_mode || '现款')}</select></div>
      <div><label>授信额度（元）</label><input id="f_credit_limit" type="number" min="0" step="0.01" value="${v.credit_limit != null ? v.credit_limit : 0}" /></div>
      <div><label>账期（天）</label><input id="f_credit_days" type="number" min="0" value="${v.credit_days != null ? v.credit_days : 0}" /></div>
      <div><label>返利分组</label><input id="f_rebate_group" value="${esc(v.rebate_group || '')}" /></div>
      <div class="full"><label>联系地址</label><input id="f_address" value="${esc(v.address || '')}" /></div>
      <div class="full"><label>经营品牌及体量</label><input id="f_brand" value="${esc(v.brand_scale || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="custSave(${c ? c.id : 'null'})">保存</button>
    </div>`);
}

async function custSave(id) {
  const body = {
    name: document.getElementById('f_name').value.trim(),
    ctype: document.getElementById('f_ctype').value,
    tag: document.getElementById('f_tag').value,
    salesperson_id: Number(document.getElementById('f_sales').value) || null,
    contact: document.getElementById('f_contact').value.trim(),
    phone: document.getElementById('f_phone').value.trim(),
    status: document.getElementById('f_status').value,
    level: document.getElementById('f_level').value,
    settle_mode: document.getElementById('f_settle').value,
    credit_limit: Number(document.getElementById('f_credit_limit').value) || 0,
    credit_days: Number(document.getElementById('f_credit_days').value) || 0,
    rebate_group: document.getElementById('f_rebate_group').value.trim(),
    address: document.getElementById('f_address').value.trim(),
    brand_scale: document.getElementById('f_brand').value.trim(),
  };
  if (!body.name) { toast('请填写客户名称'); return; }
  try {
    await api(id ? '/customers/' + id : '/customers', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('cust');
  } catch (e) { toast(e.message); }
}

async function custDel(id) {
  if (!confirm('确定删除该客户？其关联的合同、订单等也会一并删除。')) return;
  try { await api('/customers/' + id, { method: 'DELETE' }); toast('已删除'); go('cust'); }
  catch (e) { toast(e.message); }
}

// 开通 / 重置客户登录账号（角色固定「客户」，自动绑定本客户档案）
async function custAccount(id) {
  let c = CUSTOMER_ROWS.find(r => r.id === id);
  if (!c) c = await api('/customers/' + id);
  const isReset = !!c.login_username;
  openModal(`
    <h3>${isReset ? '重置客户登录密码' : '开通客户登录账号'}</h3>
    <div class="kpi-note mb8">客户「${esc(c.name)}」登录后仅可自助下单、查看自己的订单。</div>
    <div class="form-grid">
      <div><label>登录账号 *</label><input id="a_username" value="${esc(c.login_username || '')}" ${isReset ? 'disabled' : ''} /></div>
      <div><label>密码 *</label><input id="a_password" type="password" placeholder="至少 10 位" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="custAccountSave(${id})">${isReset ? '重置密码' : '开通账号'}</button>
    </div>`);
}

async function custAccountSave(id) {
  const username = document.getElementById('a_username').value.trim();
  const password = document.getElementById('a_password').value;
  if (!username || !password) { toast('请填写账号和密码'); return; }
  if (password.length < 10) { toast('密码至少 10 位'); return; }
  try {
    const r = await api('/customers/' + id + '/account', { method: 'POST', body: { username, password } });
    closeModal();
    toast(r.created ? '已开通，客户可用「' + r.username + '」登录' : '密码已重置');
    go('cust');
  } catch (e) { toast(e.message); }
}

// ---------- 授信 ----------
function custLocked(v) {
  return v === true || v === 1 || String(v) === 'true' || String(v) === '1';
}

function custCreditState(c) {
  const st = (c && c.credit) || {};
  const limit = Number(st.credit_limit != null ? st.credit_limit : (c && c.credit_limit) || 0);
  const used = Number(st.credit_used != null ? st.credit_used : (c && c.credit_used) || 0);
  return {
    limit,
    used,
    left: limit - used,
    days: Number(st.credit_days != null ? st.credit_days : (c && c.credit_days) || 0),
    settle: st.settle_mode || (c && c.settle_mode) || '现款',
    locked: st.order_locked != null ? st.order_locked : (c && c.order_locked)
  };
}

function custLockTag(v) {
  return custLocked(v) ? '<span class="tag crit">已锁单</span>' : '<span class="tag good">正常</span>';
}

function custCreditCell(c) {
  const st = custCreditState(c);
  return `<div>¥${money(st.limit)}</div>
    <div class="muted">已用 ¥${money(st.used)} · 可用 ¥${money(st.left)}</div>`;
}

function custCreditCardHTML(c, canMg) {
  const st = custCreditState(c);
  return `<div class="card mt16" id="custCreditBox">
    <div class="card-h">授信与账期 <span class="spacer"></span>
      ${canMg ? `<button class="btn btn-sm" onclick="custCredit(${c.id}, 'detail')">编辑授信</button>` : ''}
    </div>
    <div class="card-b">
      <div class="grid cols-4">
        <div class="tile"><div class="label">授信额度</div><div class="value">¥${money(st.limit)}</div></div>
        <div class="tile"><div class="label">已用授信</div><div class="value">¥${money(st.used)}</div></div>
        <div class="tile"><div class="label">可用授信</div><div class="value">¥${money(st.left)}</div></div>
        <div class="tile"><div class="label">账期</div><div class="value">${st.days} 天</div></div>
      </div>
      <div class="flex mt8" style="flex-wrap:wrap;gap:12px">
        <span class="muted">结算方式</span>${st.settle === '赊销' ? '<span class="tag warn">赊销</span>' : '<span class="tag">现款</span>'}
        <span class="muted">返利分组</span><b>${esc(c.rebate_group || '—')}</b>
        <span class="muted">订单状态</span>${custLockTag(st.locked)}
        <span class="spacer"></span>
        ${canMg ? `<button class="btn btn-sm" onclick="custCreditLedger(${c.id}, 'custLedgerBox')">查看授信台账</button>
          <button class="btn btn-sm" onclick="custRecalc(${c.id})">重算授信</button>
          ${custLocked(st.locked)
            ? `<button class="btn btn-sm" onclick="custLockDo(${c.id}, false, 'detail')">解锁</button>`
            : `<button class="btn btn-sm danger" onclick="custLockDo(${c.id}, true, 'detail')">锁单</button>`}` : ''}
      </div>
      <div id="custLedgerBox"></div>
    </div>
  </div>`;
}

async function custCredit(id, from) {
  try {
    const c = await api('/customers/' + id);
    const st = custCreditState(c);
    openModal(`<div class="section-title">授信设置 · ${esc(c.name || '')}</div>
      <div class="grid cols-3 mb8">
        <div class="tile"><div class="label">授信额度</div><div class="value">¥${money(st.limit)}</div></div>
        <div class="tile"><div class="label">已用</div><div class="value">¥${money(st.used)}</div></div>
        <div class="tile"><div class="label">可用</div><div class="value">¥${money(st.left)}</div></div>
      </div>
      <div class="form-grid">
        <div class="field"><label>授信额度（元）</label><input id="cc_limit" type="number" min="0" step="0.01" value="${st.limit}"></div>
        <div class="field"><label>账期（天）</label><input id="cc_days" type="number" min="0" value="${st.days}"></div>
        <div class="field"><label>结算方式</label>
          <select id="cc_settle"><option value="现款" ${st.settle !== '赊销' ? 'selected' : ''}>现款</option><option value="赊销" ${st.settle === '赊销' ? 'selected' : ''}>赊销</option></select>
        </div>
        <div class="field"><label>订单锁定</label>
          <select id="cc_locked"><option value="0" ${custLocked(st.locked) ? '' : 'selected'}>正常</option><option value="1" ${custLocked(st.locked) ? 'selected' : ''}>锁单</option></select>
        </div>
      </div>
      <div class="hint">授信额度用于赊销下单占用；锁单后该客户无法新增订单。修改后可在台账查看占用与释放记录。</div>
      <div class="flex mt16" style="flex-wrap:wrap;gap:8px">
        <button class="btn btn-sm" onclick="custCreditLedger(${id}, 'cc_ledger')">刷新台账</button>
        <button class="btn btn-sm" onclick="custRecalc(${id})">重算授信</button>
        <span class="spacer"></span>
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn primary" onclick="custCreditSave(${id}, '${from || 'list'}')">保存</button>
      </div>
      <div id="cc_ledger"></div>`, 680);
    custCreditLedger(id, 'cc_ledger');
  } catch (e) {
    toast(e.message);
  }
}

async function custCreditSave(id, from) {
  try {
    const body = {
      credit_limit: Number(document.getElementById('cc_limit').value) || 0,
      credit_days: Number(document.getElementById('cc_days').value) || 0,
      settle_mode: document.getElementById('cc_settle').value,
      order_locked: document.getElementById('cc_locked').value === '1'
    };
    const r = await api('/customers/' + id + '/credit', { method: 'PUT', body });
    toast(r.note || '授信已更新');
    closeModal();
    go(from === 'detail' ? 'custDetail' : 'cust', from === 'detail' ? id : undefined);
  } catch (e) {
    toast(e.message);
  }
}

async function custLockDo(id, lock, from) {
  const tip = lock ? '确定锁定该客户？锁单后无法新增订单。' : '确定解锁该客户？';
  if (!confirm(tip)) return;
  try {
    await api('/customers/' + id + (lock ? '/lock' : '/unlock'), { method: 'POST', body: { reason: '' } });
    toast(lock ? '已锁单' : '已解锁');
    closeModal();
    if (from === 'detail') go('custDetail', id);
    else go('cust');
  } catch (e) {
    toast(e.message);
  }
}

async function custRecalc(id) {
  if (!confirm('按当前未结订单与回款重算授信占用？')) return;
  try {
    const r = await api('/customers/' + id + '/credit-recalc', { method: 'POST', body: {} });
    toast(r.note || '授信已重算');
    go('custDetail', id);
  } catch (e) {
    toast(e.message);
  }
}

async function custCreditLedger(id, boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  box.innerHTML = '<div class="loading">台账加载中…</div>';
  try {
    const rows = await api('/customers/' + id + '/credit-ledger');
    const typeMap = { occupy: '占用', release: '释放', payment: '回款', adjust: '调整' };
    const list = Array.isArray(rows) ? rows : (rows.items || []);
    box.innerHTML = `<div class="section-title mt16">授信台账</div>
      <div style="overflow-x:auto"><table>
        <thead><tr><th>时间</th><th>类型</th><th>金额</th><th>余额</th><th>订单号</th><th>备注</th></tr></thead>
        <tbody>${list.map(l => `<tr>
          <td>${l.created_at ? String(l.created_at).replace('T', ' ').slice(0, 16) : ''}</td>
          <td>${esc(typeMap[l.type] || l.type || '')}</td>
          <td class="num">${Number(l.amount) < 0 ? '' : '+'}¥${money(Math.abs(Number(l.amount) || 0))}</td>
          <td class="num">¥${money(l.balance_after)}</td>
          <td>${esc(l.order_no || '')}</td>
          <td>${esc(l.note || '')}</td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">暂无台账记录</div></td></tr>'}</tbody>
      </table></div>`;
  } catch (e) {
    box.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}
