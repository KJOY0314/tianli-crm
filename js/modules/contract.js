// 模块：经销合同
let CONTRACT_ROWS = [];

// 合同由财务、内勤、管理岗维护；业务员与仓库只读（与 server/routes/contracts.js 的 canEdit 对齐）
const CONTRACT_EDIT_ROLES = ['老板', '管理层', '销售总监', '销售经理', '财务', '内勤', '销售内勤'];
const canEditContract = () => !!(CURRENT_USER && CONTRACT_EDIT_ROLES.includes(CURRENT_USER.role));

PAGES_MAP['contract'] = async () => {
  CONTRACT_ROWS = await api('/contracts');
  const expiring = CONTRACT_ROWS.filter(c => c.status_calc === '即将到期' || c.status_calc === '已到期').length;
  return `
    <div class="pg-hd">
      <div>
        <div class="pg-kicker">渠道 / 合同</div>
        <div class="t">经销合同</div>
        <div class="s">共 ${CONTRACT_ROWS.length} 份${expiring ? ` · ${expiring} 份临期或已到期` : ''}</div>
      </div>
      <div class="pg-acts">
        ${canEditContract() ? `
        <button class="btn primary hide-m" onclick="contractForm(null)">＋ 新建合同</button>
        <button class="fab" title="新建合同" onclick="contractForm(null)">＋</button>` : ''}
      </div>
    </div>
    <div class="toolbar">
      <input placeholder="搜索客户 / 合同编号" oninput="filterTable(this,'ctTbl')" />
    </div>
    <div class="card tbl-wrap">
      <table class="tbl" id="ctTbl">
        <thead><tr><th>客户</th><th>合同编号</th><th>合同名称</th><th>有效期起</th><th>有效期止</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          ${CONTRACT_ROWS.map(c => `
            <tr>
              <td>${esc(c.customer_name)}</td>
              <td>${esc(c.contract_no)}</td>
              <td>${esc(c.name)}</td>
              <td class="num">${c.start_date}</td>
              <td class="num">${c.end_date}</td>
              <td>${statusTag(c.status_calc)}</td>
              <td class="row-actions">${canEditContract() ? `<span class="link" onclick="contractForm(${c.id})">编辑</span><span class="link danger" onclick="contractDel(${c.id})">删除</span>` : '<span class="muted">只读</span>'}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${CONTRACT_ROWS.length ? '' : '<div class="empty">暂无合同</div>'}
    </div>`;
};

async function contractForm(id) {
  if (!canEditContract()) return toast('合同由财务或内勤维护，你没有权限修改');
  const c = id ? CONTRACT_ROWS.find(r => r.id === id) : null;
  const customers = await api('/customers');
  const v = c || {};
  openModal(`
    <h3>${c ? '编辑合同' : '新建合同'}</h3>
    <div class="form-grid">
      <div class="full"><label>客户 *</label><select id="f_customer">${customers.map(x => `<option value="${x.id}" ${Number(v.customer_id) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div><label>合同编号 *</label><input id="f_no" value="${esc(v.contract_no || '')}" /></div>
      <div><label>合同名称 *</label><input id="f_name" value="${esc(v.name || '')}" /></div>
      <div><label>有效期起 *</label><input id="f_start" type="date" value="${v.start_date || ''}" /></div>
      <div><label>有效期止 *</label><input id="f_end" type="date" value="${v.end_date || ''}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="contractSave(${c ? c.id : 'null'})">保存</button>
    </div>`);
}

async function contractSave(id) {
  const body = {
    customer_id: Number(document.getElementById('f_customer').value),
    contract_no: document.getElementById('f_no').value.trim(),
    name: document.getElementById('f_name').value.trim(),
    start_date: document.getElementById('f_start').value,
    end_date: document.getElementById('f_end').value,
  };
  if (!body.customer_id || !body.contract_no || !body.name || !body.start_date || !body.end_date) { toast('请填写完整合同信息'); return; }
  try {
    await api(id ? '/contracts/' + id : '/contracts', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('contract');
  } catch (e) { toast(e.message); }
}

async function contractDel(id) {
  if (!confirm('确定删除该合同？')) return;
  try { await api('/contracts/' + id, { method: 'DELETE' }); toast('已删除'); go('contract'); }
  catch (e) { toast(e.message); }
}
