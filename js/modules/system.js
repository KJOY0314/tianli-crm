// 模块：系统管理（用户与角色）
let _SYS_USERS = [];

// 可导出的数据集（CSV，Excel 可直接打开）
const EXPORTS = [
  { label: '客户档案', path: '/customers' },
  { label: '产品目录', path: '/products' },
  { label: '订单', path: '/orders' },
  { label: '应收账款', path: '/finance/receivables' },
  { label: '回款记录', path: '/finance/payments' },
];

PAGES_MAP['sys'] = async () => {
  const [users, perms] = await Promise.all([api('/users'), api('/users/permissions')]);
  _SYS_USERS = users;
  return `
    <div class="grid cols-2">
      <div class="card">
        <div class="card-h">用户与角色</div>
        <div class="card-b">
          <div class="flex mb8"><button class="btn primary btn-sm" onclick="userForm(null)">＋ 新增用户</button></div>
          <table><thead><tr><th>姓名</th><th>账号</th><th>角色</th><th>数据范围</th><th>状态</th><th>操作</th></tr></thead><tbody>
            ${users.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.username)}</td><td>${roleLabel(u.role)}</td><td>${esc(u.data_scope)}</td><td>${u.active ? '<span class="tag good">启用</span>' : '<span class="tag serious">停用</span>'}</td><td class="row-actions"><span class="link" onclick="userForm(${u.id})">编辑</span><span class="link danger" onclick="userDel(${u.id})">删除</span></td></tr>`).join('')}
          </tbody></table>
        </div>
      </div>
      <div class="card">
        <div class="card-h">权限说明</div>
        <div class="card-b">
          <table><thead><tr><th>角色</th><th>可见模块</th><th>数据范围</th></tr></thead><tbody>
            ${perms.map(p => `<tr><td>${roleLabel(p.role)}</td><td>${esc(p.modules)}</td><td>${esc(p.scope)}</td></tr>`).join('')}
          </tbody></table>
          <div class="kpi-note mt16">操作日志：全量记录。</div>
        </div>
      </div>
    </div>
    <div class="card mt16">
      <div class="card-h">数据导出与备份</div>
      <div class="card-b">
        <div class="flex" style="flex-wrap:wrap;gap:8px">
          ${EXPORTS.map(e => `<button class="btn" onclick="exportData('${e.path}','${e.label}')">导出${e.label}</button>`).join('')}
        </div>
        <div class="kpi-note mt8">导出为 CSV（Excel 可直接打开）。服务器每日 03:00 自动备份数据库，保留最近 14 天；建议定期把备份下载到本地或异地保存，防止服务器故障导致数据丢失。</div>
      </div>
    </div>
    <div class="card mt16">
      <div class="card-h">数据导入（Excel）</div>
      <div class="card-b">
        <div class="kpi-note mb8">从 Excel 导入产品价目表 / 客商档案（支持 .xlsx 和 .xls）。按「存货编码 / 客商编码」自动匹配：已有则更新、没有则新增。</div>
        <div class="flex" style="flex-wrap:wrap;gap:8px">
          <input type="file" id="imp_prod" accept=".xlsx,.xls" style="display:none" onchange="importExcel('products', this)" />
          <button class="btn primary" onclick="document.getElementById('imp_prod').click()">📥 导入产品（价目表）</button>
          <input type="file" id="imp_cust" accept=".xlsx,.xls" style="display:none" onchange="importExcel('customers', this)" />
          <button class="btn primary" onclick="document.getElementById('imp_cust').click()">📥 导入客户（客商档案）</button>
        </div>
      </div>
    </div>`;
};

function userForm(id) {
  const u = id ? _SYS_USERS.find(x => x.id === id) : null;
  const v = u || {};
  const roles = ['老板', '管理层', '财务', '内勤', '业务员', '客户'];
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${u ? '编辑用户' : '新增用户'}</h3>
    <div class="form-grid">
      <div><label>姓名 *</label><input id="u_name" value="${esc(v.name || '')}" /></div>
      <div><label>账号 *</label><input id="u_username" value="${esc(v.username || '')}" ${u ? 'disabled' : ''} /></div>
      <div><label>密码 ${u ? '(留空不改)' : '*'}</label><input id="u_password" type="password" /></div>
      <div><label>角色</label><select id="u_role">${sel(roles, v.role || '业务员')}</select></div>
      <div class="full"><label>数据范围</label><input id="u_scope" value="${esc(v.data_scope || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="userSave(${u ? u.id : 'null'})">保存</button>
    </div>`);
}

async function userSave(id) {
  const body = {
    name: document.getElementById('u_name').value.trim(),
    username: document.getElementById('u_username').value.trim(),
    role: document.getElementById('u_role').value,
    data_scope: document.getElementById('u_scope').value.trim(),
  };
  const pwd = document.getElementById('u_password').value;
  if (id) { if (pwd) body.password = pwd; }
  else { body.password = pwd; }
  if (!body.name || (!id && (!body.username || !body.password))) { toast('请填写姓名、账号、密码'); return; }
  try {
    await api(id ? '/users/' + id : '/users', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('sys');
  } catch (e) { toast(e.message); }
}

async function userDel(id) {
  if (!confirm('确定删除该用户？')) return;
  try { await api('/users/' + id, { method: 'DELETE' }); toast('已删除'); go('sys'); }
  catch (e) { toast(e.message); }
}

// 导出 CSV：加 BOM 避免 Excel 打开中文乱码，字段加引号转义
function downloadCSV(filename, rows) {
  if (!rows || !rows.length) { toast('没有可导出的数据'); return; }
  const headers = Object.keys(rows[0]);
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = '﻿' + [headers.join(','), ...rows.map(r => headers.map(h => q(r[h])).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function exportData(path, label) {
  try {
    const rows = await api(path);
    downloadCSV(label + '_' + today() + '.csv', rows);
    toast('已导出 ' + label + '（' + rows.length + ' 条）');
  } catch (e) { toast(e.message); }
}

// 导入 Excel（产品价目表 / 客商档案）
async function importExcel(type, input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  const label = type === 'products' ? '产品' : '客户';
  toast('正在导入' + label + '，大文件可能需要几秒钟…');
  try {
    const data = await new Promise((res, rej) => {
      const rd = new FileReader();
      rd.onload = () => res(rd.result);
      rd.onerror = () => rej(new Error('读取文件失败'));
      rd.readAsDataURL(f);
    });
    const r = await api('/import/' + type, { method: 'POST', body: { data } });
    toast('✅ 已导入' + label + ' ' + r.count + ' 条');
  } catch (e) { toast(e.message); }
}
