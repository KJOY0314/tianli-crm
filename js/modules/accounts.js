// 模块：客户账号（一个账号可关联一家或多家公司；员工建号并分发）
let ACCOUNT_ROWS = [];
let ACCOUNT_CUSTOMERS = [];   // 所有客商（公司），供勾选
let ACCOUNT_SEL = new Set();  // 当前表单已选公司 id

PAGES_MAP['accounts'] = async () => {
  ACCOUNT_ROWS = await api('/accounts');
  const canMg = isCustManager();
  const PEND = canMg ? await api('/accounts/pending').catch(() => []) : [];
  return `
    ${PEND.length ? `<div class="card" style="border-left:3px solid #c77700">
      <div class="kpi-note" style="margin-bottom:8px"><b>待审核 ${PEND.length} 个</b>：客户用手机号自助注册后在这里确认，通过后才能登录下单</div>
      ${PEND.map(u => `
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)">
          <div style="min-width:180px"><b>${esc(u.name)}</b><div class="kpi-note">${esc(u.phone)} ｜ ${esc((u.created_at || '').slice(0, 16).replace('T', ' '))}</div></div>
          <select id="pendSel${u.id}" style="flex:1;min-width:220px">
            <option value="">不绑定公司</option>
            ${(u.matches || []).map(c => `<option value="${c.id}">${esc(c.name)}（${esc(c.code || '')}${c.bound ? '，已被占用' : ''}）</option>`).join('')}
          </select>
          <button class="btn primary" onclick="accountApprove(${u.id})">通过</button>
          <button class="btn" onclick="accountReject(${u.id})">驳回</button>
        </div>`).join('')}
      ${PEND.every(u => (u.matches || []).length) ? '' : '<div class="kpi-note mt8">有的号码在客户档案里找不到对应公司，关联网站下单前需要业务员先补手机号。</div>'}
    </div>` : ''}
    <div class="toolbar">
      <input id="acctSearch" placeholder="搜索客户名字 / 登录账号 / 公司" oninput="accountFilter(this)" style="width:260px" />
      <span class="spacer"></span>
      ${canMg ? '<button class="btn" onclick="accountExport()">导出用户信息表</button><button class="btn" onclick="accountBulk()">批量生成账号</button><button class="btn primary hide-m" onclick="accountCreate()">＋ 新建客户账号</button><button class="fab" title="新建客户账号" onclick="accountCreate()">＋</button>' : '<span class="kpi-note">仅内勤可管理客户账号</span>'}
    </div>
    <div class="card">
      <table id="acctTbl">
        <thead><tr><th>登录账号</th><th>客户名字</th><th>关联公司</th><th>联系人手机</th><th>创建日期</th><th>操作</th></tr></thead>
        <tbody>
          ${ACCOUNT_ROWS.map(a => `
            <tr>
              <td><b>${esc(a.username)}</b></td>
              <td>${esc(a.name)}</td>
              <td>${a.companies.length ? a.companies.map(c => `<span class="tag">${esc(c.name)}</span>`).join(' ') : '<span class="muted">未关联</span>'}</td>
              <td>${a.companies.length ? a.companies.map(c => [c.contact, c.phone].filter(Boolean).join(' ') || '—').join(' / ') : '—'}</td>
              <td class="num">${esc(a.created_date || '')}</td>
              <td class="row-actions">${canMg ? `<span class="link" onclick="accountCopy('${esc(a.username)}','${esc(a.name)}')">复制</span><span class="link" onclick="accountEdit(${a.id})">编辑</span><span class="link danger" onclick="accountDel(${a.id})">删除</span>` : ''}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${ACCOUNT_ROWS.length ? '' : '<div class="empty">暂无客户账号，点左上「新建客户账号」创建</div>'}
    </div>
    <div class="kpi-note mt8">一个客户账号可关联<b>一家或多家公司</b>；客户登录下单时选择「下单给哪家公司」。创建后把账号密码发给客户即可。</div>`;
};

function accountFilter(input) {
  const q = (input.value || '').trim();
  document.querySelectorAll('#acctTbl tbody tr').forEach((tr, i) => {
    const a = ACCOUNT_ROWS[i];
    if (!a) return;
    const hay = [a.name, a.username, ...a.companies.map(c => c.name)].join(' ');
    tr.style.display = (!q || hay.includes(q)) ? '' : 'none';
  });
}

async function accountCreate() { accountForm(null); }
async function accountEdit(id) { accountForm(ACCOUNT_ROWS.find(a => a.id === id)); }

async function accountForm(a) {
  ACCOUNT_CUSTOMERS = await api('/customers');
  ACCOUNT_SEL = new Set(a ? a.companies.map(c => c.id) : []);
  const isEdit = !!a;
  openModal(`
    <h3>${isEdit ? '编辑客户账号' : '新建客户账号'}</h3>
    <div class="form-grid">
      <div><label>客户名字 *</label><input id="acc_name" value="${esc(a ? a.name : '')}" /></div>
      <div><label>登录账号 *</label><input id="acc_username" value="${esc(a ? a.username : '')}" ${isEdit ? 'disabled' : ''} /></div>
      <div><label>${isEdit ? '重置密码（留空不修改）' : '密码 *'}</label><input id="acc_password" type="password" placeholder="至少 10 位" /></div>
    </div>
    <div class="kpi-note mt8">关联公司（可多选，可搜索，勾选要挂到该账号下的公司）：</div>
    <input id="acc_company_search" placeholder="搜索公司名称 / 信用代码" oninput="accountFilterCompanies(this)" style="width:100%;margin-top:8px" />
    <div id="acc_company_list" style="max-height:240px;overflow:auto;border:1px solid var(--border);border-radius:6px;padding:8px;margin-top:8px">
      ${ACCOUNT_CUSTOMERS.map(c => `
        <label class="company-opt" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:4px;cursor:pointer">
          <input type="checkbox" value="${c.id}" ${ACCOUNT_SEL.has(c.id) ? 'checked' : ''} onchange="accountToggleCompany(this)" />
          <span>${esc(c.name)}</span><span class="muted" style="margin-left:auto">${esc(c.code || '')}</span>
        </label>`).join('')}
    </div>
    <div class="kpi-note mt8">已选 <b id="acc_company_count">${ACCOUNT_SEL.size}</b> 家公司</div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="accountSave(${isEdit ? a.id : 'null'})">${isEdit ? '保存' : '创建账号'}</button>
    </div>`, 660);
}

function accountToggleCompany(cb) {
  const id = Number(cb.value);
  if (cb.checked) ACCOUNT_SEL.add(id); else ACCOUNT_SEL.delete(id);
  const cnt = document.getElementById('acc_company_count');
  if (cnt) cnt.textContent = ACCOUNT_SEL.size;
}

function accountFilterCompanies(input) {
  const q = (input.value || '').trim();
  document.querySelectorAll('#acc_company_list .company-opt').forEach(opt => {
    const txt = (opt.textContent || '').trim();
    opt.style.display = (!q || txt.includes(q)) ? '' : 'none';
  });
}

async function accountSave(id) {
  const name = document.getElementById('acc_name').value.trim();
  const username = document.getElementById('acc_username').value.trim();
  const password = document.getElementById('acc_password').value;
  const company_ids = [...ACCOUNT_SEL];
  if (!name) { toast('请填写客户名字'); return; }
  if (id === null) {
    if (!username || !password) { toast('请填写账号和密码'); return; }
    if (password.length < 10) { toast('密码至少 10 位'); return; }
  }
  try {
    if (id === null) {
      const r = await api('/accounts', { method: 'POST', body: { name, username, password, company_ids } });
      closeModal();
      accountCredential(r, password);
    } else {
      const body = { name, company_ids };
      if (password) body.password = password;
      await api('/accounts/' + id, { method: 'PUT', body });
      closeModal(); toast('已保存'); go('accounts');
    }
  } catch (e) { toast(e.message); }
}

// 创建成功后弹「账号信息」，方便员工把账号密码发给客户（分发）
function accountCredential(r, pwd) {
  openModal(`
    <h3>✅ 客户账号已创建</h3>
    <div class="kpi-note mb8">请把下面的账号和密码发给客户「${esc(r.name)}」：</div>
    <div class="card" style="padding:16px;margin:8px 0">
      <div style="font-size:15px;margin-bottom:8px">登录账号：<b>${esc(r.username)}</b></div>
      <div style="font-size:15px">登录密码：<b>${esc(pwd)}</b></div>
    </div>
    <div class="kpi-note">正式网址：http://47.94.5.75/app/</div>
    <div class="foot"><button class="btn primary" onclick="closeModal();go('accounts')">完成</button></div>`, 480);
}

async function accountDel(id) {
  const a = ACCOUNT_ROWS.find(x => x.id === id);
  if (!confirm('确定删除客户账号「' + (a ? a.name : '') + '」吗？将解除与公司的关联，公司档案保留。')) return;
  try { await api('/accounts/' + id, { method: 'DELETE' }); toast('已删除'); go('accounts'); }
  catch (e) { toast(e.message); }
}


// ---- 自助注册审核 ----
async function accountApprove(id) {
  const sel = document.getElementById('pendSel' + id);
  const cid = sel && sel.value ? Number(sel.value) : null;
  try {
    await api(`/accounts/${id}/approve`, { method: 'POST', body: { customerIds: cid ? [cid] : [] } });
    toast('已通过');
    go('accounts');
  } catch (e) { toast(e.message); }
}

async function accountReject(id) {
  if (!confirm('驳回后该手机号不能再登录，确定吗？')) return;
  try {
    await api(`/accounts/${id}/reject`, { method: 'POST', body: {} });
    toast('已驳回');
    go('accounts');
  } catch (e) { toast(e.message); }
}


// ---- 批量生成客户账号 ----
let BULK_MODE = 'phone';

async function accountBulk() {
  const pv = await api('/accounts/bulk/preview?mode=' + BULK_MODE).catch(e => { toast(e.message); return null; });
  if (!pv) return;
  openModal(`
    <div class="modal-hd"><h3>批量生成客户账号</h3></div>
    <div class="modal-bd">
      <div class="field"><label>账号规则</label>
        <div style="display:flex;gap:8px">
          <button class="btn ${BULK_MODE === 'phone' ? 'primary' : ''}" onclick="accountBulkMode('phone')">用手机号</button>
          <button class="btn ${BULK_MODE === 'code' ? 'primary' : ''}" onclick="accountBulkMode('code')">用编号 kh+客户ID</button>
        </div>
      </div>
      <div class="kpi-note" style="margin:8px 0 14px">
        可开通 ${pv.ready} 家${pv.mode === 'phone' ? `（合 ${pv.groups} 个手机号，${pv.no_phone} 家档案里没手机号会跳过）` : ''}；已有账号的 ${pv.already} 家只补绑公司，不重建。
      </div>
      <div class="field"><label>统一初始密码（至少 10 位）</label>
        <input id="bulkPwd" value="tianli2026" />
      </div>
      <div class="kpi-note">生成后首次登录会要求改密码。清单在浏览器里下载成 CSV，可发给内勤逐户转达。</div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="accountBulkRun()">生成</button></div>`);
}

function accountBulkMode(m) {
  BULK_MODE = m;
  closeModal();
  accountBulk();
}

async function accountBulkRun() {
  const password = (document.getElementById('bulkPwd').value || '').trim();
  if (password.length < 10) { toast('初始密码至少 10 位'); return; }
  let r;
  try {
    r = await api('/accounts/bulk', { method: 'POST', body: { mode: BULK_MODE, password } });
  } catch (e) { toast(e.message); return; }
  const rows = r.rows || [];
  const csv = ['客户名字,登录账号,初始密码,关联公司数']
    .concat(rows.map(x => [x.name, x.username, password, x.count].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')))
    .join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = '客户账号清单-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  closeModal();
  toast(`已生成 ${r.created} 个账号，清单已下载`);
  go('accounts');
}


// ---- 导出用户信息表（CSV，与小程序同源）----
async function accountExport() {
  try {
    const res = await fetch('/api/accounts/export.csv', { headers: { Authorization: 'Bearer ' + TOKEN } });
    if (!res.ok) throw new Error('导出失败');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '用户信息表-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    toast('已导出');
  } catch (e) { toast(e.message); }
}


// ---- 复制「账号 / 初始密码 / 商户」一句话，直接发微信 ----
function accountCopy(username, name) {
  const txt = `${username} / tianli2026  ${name}`;
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('已复制：' + txt)).catch(() => toast(txt));
  else toast(txt);
}
