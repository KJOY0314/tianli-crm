// 模块：系统管理（用户与角色 / 系统开关）
let _SYS_USERS = [];
let _SYS_SETTINGS = {};
let _SYS_WAREHOUSES = null;

// 可导出的数据集（CSV，Excel 可直接打开）
const EXPORTS = [
  { label: '客户档案', path: '/customers' },
  { label: '产品目录', path: '/products' },
  { label: '订单', path: '/orders' },
  { label: '应收账款', path: '/finance/receivables' },
  { label: '回款记录', path: '/finance/payments' },
];

PAGES_MAP['sys'] = async () => {
  const [users, perms, settings, warehouses] = await Promise.all([
    api('/users'),
    api('/users/permissions'),
    api('/settings').catch(() => ({})),
    // 后端暂未提供 /api/warehouses 时返回 null，仓库区块自动跳过
    api('/warehouses').catch(() => null),
  ]);
  _SYS_USERS = users.filter(u => u.role !== '客户');
  _SYS_SETTINGS = settings || {};
  _SYS_WAREHOUSES = Array.isArray(warehouses) ? warehouses : (warehouses && warehouses.items) || null;
  const canManageUsers = !!(CURRENT_USER && CURRENT_USER.role === '老板');
  const on = v => v === '1' || v === 'true' || v === true;
  const stockMode = _SYS_SETTINGS.stock_check_mode || 'warn';
  return `
    <div class="grid cols-2">
      <div class="card">
        <div class="card-h">用户与角色</div>
        <div class="card-b">
          ${canManageUsers ? `<div class="flex mb8"><button class="btn primary btn-sm hide-m" onclick="userForm(null)">＋ 新增用户</button></div><button class="fab" title="新增用户" onclick="userForm(null)">＋</button>` : '<div class="kpi-note mb8">账号管理仅老板可操作；你可以查看账号与角色。</div>'}
          <table><thead><tr><th>姓名</th><th>账号</th><th>角色</th><th>数据范围</th><th>状态</th><th>操作</th></tr></thead><tbody>
            ${_SYS_USERS.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.username)}</td><td>${roleLabel(u.role)}</td><td>${esc(u.data_scope)}</td><td>${u.active ? '<span class="tag good">启用</span>' : '<span class="tag serious">停用</span>'}</td><td class="row-actions">${canManageUsers ? `<span class="link" onclick="userForm(${u.id})">编辑</span><span class="link danger" onclick="userDel(${u.id})">删除</span>` : '<span class="muted">只读</span>'}</td></tr>`).join('')}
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
      <div class="card-h">系统开关</div>
      <div class="card-b">
        <div class="grid cols-2">
          <label class="inline"><input type="checkbox" id="set_sign" ${on(_SYS_SETTINGS.order_sign_required) ? 'checked' : ''} /> 发货后需经销商线上确认签收</label>
          <label class="inline"><input type="checkbox" id="set_credit" ${on(_SYS_SETTINGS.credit_enabled) ? 'checked' : ''} /> 启用授信赊销（超授信锁单）</label>
          <label class="inline"><input type="checkbox" id="set_scope" ${on(_SYS_SETTINGS.strict_sales_scope) ? 'checked' : ''} /> 业务员仅可查看本人客户</label>
        </div>
        <div class="form-grid mt8">
          <div><label>对账单生成日（每月几号）</label><input id="set_day" type="number" min="1" max="28" value="${esc(_SYS_SETTINGS.statement_day || '1')}" /></div>
          <div><label>库存不足校验</label>
            <select id="set_stock">
              <option value="off" ${stockMode === 'off' ? 'selected' : ''}>off 不校验</option>
              <option value="warn" ${stockMode === 'warn' ? 'selected' : ''}>warn 提示缺货不拦截</option>
              <option value="block" ${stockMode === 'block' ? 'selected' : ''}>block 拦截下单</option>
            </select>
          </div>
        </div>
        <div class="flex mt8">
          <button class="btn primary" onclick="sysSaveSettings()">保存系统开关</button>
          <span class="muted">仅老板/管理层可保存，保存后立即生效。</span>
        </div>
      </div>
    </div>
    ${_SYS_WAREHOUSES && _SYS_WAREHOUSES.length ? `
    <div class="card mt16">
      <div class="card-h">仓库</div>
      <div class="card-b">
        <table><thead><tr><th>仓库名称</th><th>编码</th><th>地址</th><th>状态</th></tr></thead><tbody>
          ${_SYS_WAREHOUSES.map(w => `<tr><td>${esc(w.name)}</td><td>${esc(w.code || '')}</td><td>${esc(w.address || '')}</td><td>${w.active === false ? '<span class="tag serious">停用</span>' : '<span class="tag good">启用</span>'}</td></tr>`).join('')}
        </tbody></table>
      </div>
    </div>` : ''}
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
  if (!CURRENT_USER || CURRENT_USER.role !== '老板') { toast('只有老板可以管理账号'); return; }
  const u = id ? _SYS_USERS.find(x => x.id === id) : null;
  const v = u || {};
  const roles = ['老板', '管理层', '销售总监', '财务', '内勤', '业务员', '仓库'];
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${u ? '编辑用户' : '新增用户'}</h3>
    <div class="form-grid">
      <div><label>姓名 *</label><input id="u_name" value="${esc(v.name || '')}" /></div>
      <div><label>账号 *</label><input id="u_username" value="${esc(v.username || '')}" ${u ? 'disabled' : ''} /></div>
      <div><label>密码 ${u ? '(留空不改)' : '*'}</label><input id="u_password" type="password" placeholder="至少 10 位" /></div>
      <div><label>角色</label><select id="u_role">${sel(roles, v.role || '业务员')}</select></div>
      <div class="full"><label>数据范围</label><input id="u_scope" value="${esc(v.data_scope || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="userSave(${u ? u.id : 'null'})">保存</button>
    </div>`);
}

async function userSave(id) {
  if (!CURRENT_USER || CURRENT_USER.role !== '老板') { toast('只有老板可以管理账号'); return; }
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
  if (!CURRENT_USER || CURRENT_USER.role !== '老板') { toast('只有老板可以管理账号'); return; }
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

// 保存系统开关（order_sign_required / credit_enabled / statement_day / stock_check_mode / strict_sales_scope）
async function sysSaveSettings() {
  const body = {
    order_sign_required: document.getElementById('set_sign').checked ? '1' : '0',
    credit_enabled: document.getElementById('set_credit').checked ? '1' : '0',
    strict_sales_scope: document.getElementById('set_scope').checked ? '1' : '0',
    statement_day: String(Number(document.getElementById('set_day').value) || 1),
    stock_check_mode: document.getElementById('set_stock').value,
  };
  try {
    const r = await api('/settings', { method: 'PUT', body });
    _SYS_SETTINGS = r || body;
    toast('系统开关已保存');
    go('sys');
  } catch (e) { toast(e.message); }
}
