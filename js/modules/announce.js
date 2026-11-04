// 公告：列表 / 新建 / 编辑 / 发布 / 下线
let AN_ROWS = [];

const AN_TYPES = ['通知', '调价', '停产', '新品', '促销', '发货排期', '停单'];

function anVal(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}

function anDate(v) {
  return v ? String(v).slice(0, 10) : '';
}

function anActive(a) {
  return a.active === true || a.active === 1 || String(a.active) === 'true' || String(a.active) === '1';
}

function anStatusBadge(a) {
  const st = a.state || (anActive(a) ? '已发布' : '草稿');
  if (st === '已发布') return '<span class="tag good">已发布</span>';
  if (st === '已下线') return '<span class="tag serious">已下线</span>';
  return '<span class="tag warn">草稿</span>';
}

function anRowsHTML() {
  const rows = AN_ROWS.map(a => `<tr>
    <td>${anActive(a) && (a.pinned === true || a.pinned === 1 || String(a.pinned) === '1') ? '<span class="tag crit">置顶</span> ' : ''}${esc(a.title || '')}</td>
    <td>${esc(a.type || '')}</td>
    <td>${anDate(a.start_at) || '—'} ~ ${anDate(a.end_at) || '—'}</td>
    <td>${anStatusBadge(a)}</td>
    <td>${esc(a.created_by_name || a.created_by || '')}</td>
    <td>${esc(a.created_at ? String(a.created_at).slice(0, 16).replace('T', ' ') : '')}</td>
    <td class="row-actions">
      <span class="link" onclick="anForm(${a.id})">编辑</span>
      ${anActive(a)
        ? `<span class="link danger" onclick="anToggle(${a.id},false)">下线</span>`
        : `<span class="link" onclick="anToggle(${a.id},true)">发布</span>`}
    </td>
  </tr>`).join('');
  return rows || '<tr><td colspan="7"><div class="empty">还没有公告</div></td></tr>';
}

async function anReload() {
  try {
    const r = await api('/announcements');
    AN_ROWS = Array.isArray(r) ? r : (r.items || []);
    const body = document.getElementById('anBody');
    if (body) body.innerHTML = anRowsHTML();
    const cnt = document.getElementById('anCount');
    if (cnt) cnt.textContent = `共 ${AN_ROWS.length} 条`;
  } catch (e) {
    toast(e.message);
  }
}

function anForm(id) {
  const a = id ? AN_ROWS.find(x => Number(x.id) === Number(id)) : null;
  const typeOpts = AN_TYPES.map(t => `<option value="${t}" ${a && a.type === t ? 'selected' : ''}>${t}</option>`).join('');
  const pinned = a && (a.pinned === true || a.pinned === 1 || String(a.pinned) === '1');
  openModal(`<div class="section-title">${a ? '编辑' : '新建'}公告</div>
    <div class="form-grid">
      <div class="field full"><label>标题</label><input id="an_title" value="${a ? esc(a.title || '') : ''}"></div>
      <div class="field"><label>类型</label><select id="an_type">${typeOpts}</select></div>
      <div class="field"><label>置顶</label>
        <select id="an_pinned"><option value="0" ${pinned ? '' : 'selected'}>否</option><option value="1" ${pinned ? 'selected' : ''}>是</option></select>
      </div>
      <div class="field"><label>开始时间（发布时自动写入）</label><input id="an_start" type="date" value="${a ? anDate(a.start_at) : ''}" disabled title="后端以实际发布时间为准"></div>
      <div class="field"><label>结束时间</label><input id="an_end" type="date" value="${a ? anDate(a.end_at) : ''}"></div>
      <div class="field full"><label>内容</label><textarea id="an_content" rows="6">${a ? esc(a.content || '') : ''}</textarea></div>
    </div>
    <div class="hint">保存后可在列表中「发布」或「下线」；起止时间留空表示长期有效。</div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="anSave(${a ? a.id : 0})">保存</button>
    </div>`, 640);
}

async function anSave(id) {
  try {
    const title = anVal('an_title');
    const content = anVal('an_content');
    if (!title) return toast('请填写公告标题');
    if (!content) return toast('请填写公告内容');
    const body = {
      title,
      content,
      type: anVal('an_type') || '通知',
      pinned: anVal('an_pinned') === '1',
      start_at: anVal('an_start') || null,
      end_at: anVal('an_end') || null
    };
    await api('/announcements' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
    toast('已保存');
    closeModal();
    anReload();
  } catch (e) {
    toast(e.message);
  }
}

async function anToggle(id, publish) {
  if (!confirm(publish ? '确定发布该公告？' : '确定下线该公告？')) return;
  try {
    await api('/announcements/' + id + (publish ? '/publish' : '/offline'), { method: 'POST', body: {} });
    toast(publish ? '已发布' : '已下线');
    anReload();
  } catch (e) {
    toast(e.message);
  }
}

PAGES_MAP['announce'] = async () => {
  try {
    const r = await api('/announcements');
    AN_ROWS = Array.isArray(r) ? r : (r.items || []);
  } catch (e) {
    toast(e.message);
  }
  return `
    <div class="pg-hd">
      <div>
        <div class="pg-kicker">渠道 / 公告</div>
        <div class="t">公告管理</div>
        <div class="s">共 <span id="anCount">${AN_ROWS.length}</span> 条 · 会展示在经销商小程序与业务员首页，可设置置顶与有效期</div>
      </div>
      <div class="pg-acts">
        <button class="btn" onclick="anReload()">刷新</button>
        <button class="btn primary hide-m" onclick="anForm(0)">新建公告</button>
        <button class="fab" title="新建公告" onclick="anForm(0)">＋</button>
      </div>
    </div>
    <div class="card">
      <div class="card-b">
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>标题</th><th>类型</th><th>有效期</th><th>状态</th><th>创建人</th><th>创建时间</th><th>操作</th></tr></thead>
        <tbody id="anBody">${anRowsHTML()}</tbody>
      </table></div>
      </div>
    </div>`;
};
