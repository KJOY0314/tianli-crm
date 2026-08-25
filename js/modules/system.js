// 模块：系统管理（用户与角色）
let _SYS_USERS = [];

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
          <div class="kpi-note mt16">数据备份：每日自动备份 · 操作日志：全量记录。</div>
        </div>
      </div>
    </div>`;
};

function userForm(id) {
  const u = id ? _SYS_USERS.find(x => x.id === id) : null;
  const v = u || {};
  const roles = ['老板', '销售总监', '销售经理', '业务员', '销售内勤'];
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
