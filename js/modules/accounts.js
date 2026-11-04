// 模块：客户账号（一个账号可关联一家或多家公司；员工建号并分发）
let ACCOUNT_ROWS = [];
let ACCOUNT_CUSTOMERS = [];   // 所有客商（公司），供勾选
let ACCOUNT_SEL = new Set();  // 当前表单已选公司 id

PAGES_MAP['accounts'] = async () => {
  ACCOUNT_ROWS = await api('/accounts');
  const canMg = isCustManager();
  return `
    <div class="toolbar">
      <input id="acctSearch" placeholder="搜索客户名字 / 登录账号 / 公司" oninput="accountFilter(this)" style="width:260px" />
      <span class="spacer"></span>
      ${canMg ? '<button class="btn primary hide-m" onclick="accountCreate()">＋ 新建客户账号</button><button class="fab" title="新建客户账号" onclick="accountCreate()">＋</button>' : '<span class="kpi-note">仅内勤可管理客户账号</span>'}
    </div>
    <div class="card">
      <table id="acctTbl">
        <thead><tr><th>客户名字</th><th>登录账号</th><th>关联公司</th><th>创建日期</th><th>操作</th></tr></thead>
        <tbody>
          ${ACCOUNT_ROWS.map(a => `
            <tr>
              <td>${esc(a.name)}</td>
              <td>${esc(a.username)}</td>
              <td>${a.companies.length ? a.companies.map(c => `<span class="tag">${esc(c.name)}</span>`).join(' ') : '<span class="muted">未关联</span>'}</td>
              <td class="num">${esc(a.created_date || '')}</td>
              <td class="row-actions">${canMg ? `<span class="link" onclick="accountEdit(${a.id})">编辑</span><span class="link danger" onclick="accountDel(${a.id})">删除</span>` : ''}</td>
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
      <div><label>${isEdit ? '重置密码（留空不修改）' : '密码 *'}</label><input id="acc_password" type="password" placeholder="至少 6 位" /></div>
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
    if (password.length < 6) { toast('密码至少 6 位'); return; }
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
