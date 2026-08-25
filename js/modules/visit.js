// 模块：渠道动销（拜访 + 手机定位打卡）
let VISIT_ROWS = [];

PAGES_MAP['visit'] = async () => {
  const [visits, customers] = await Promise.all([api('/visits'), api('/customers')]);
  VISIT_ROWS = visits;
  const plan = visits.filter(v => v.visit_date === today());
  const custOpts = customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  return `
    <div class="grid cols-2">
      <div class="card">
        <div class="card-h">今日拜访计划</div>
        <div class="card-b">
          ${plan.length ? `<table><thead><tr><th>时间</th><th>客户</th><th>拜访内容</th><th>状态</th></tr></thead><tbody>${plan.map(v => `<tr><td class="num">${esc(v.vtime || '')}</td><td>${esc(v.customer_name || '')}</td><td>${esc(v.content)}</td><td>${statusTag(v.status)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">今日暂无拜访计划</div>'}
          <div class="mt16 flex"><button class="btn primary" onclick="visitForm(null)">＋ 新增拜访计划</button></div>
        </div>
      </div>
      <div class="card">
        <div class="card-h">手机定位打卡 <span class="kpi-note">业务员在客户现场用手机完成</span></div>
        <div class="card-b">
          <div class="phone">
            <div class="ph-bar">🍶 醋业 CRM · 拜访打卡</div>
            <div class="ph-body">
              <div class="loc-pin">📍</div>
              <div class="loc-status" id="locStatus">选择客户后点击打卡</div>
              <div style="text-align:center">
                <select id="punch_customer" style="width:80%;margin-bottom:10px">${custOpts}</select><br/>
                <button class="btn primary" onclick="doPunch()">开始定位打卡</button>
              </div>
              <div class="muted mt16" style="font-size:12px">打卡将记录：业务员 + 时间 + GPS 坐标</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="card mt16">
      <div class="card-h">拜访记录 <span class="kpi-note">陈列 / 竞品 / 临期品 / 窜货反馈</span></div>
      <div class="card-b">
        ${visits.length ? `<table><thead><tr><th>日期</th><th>业务员</th><th>客户</th><th>陈列</th><th>竞品/临期/窜货</th><th>状态</th><th>操作</th></tr></thead><tbody>${visits.map(v => `<tr><td class="num">${v.visit_date}</td><td>${esc(v.salesperson_name || '')}</td><td>${esc(v.customer_name || '')}</td><td>${esc(v.display || '—')}</td><td>${esc(v.feedback || '—')}</td><td>${statusTag(v.status)}</td><td class="row-actions"><span class="link" onclick="visitForm(${v.id})">编辑</span><span class="link danger" onclick="visitDel(${v.id})">删除</span></td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无拜访记录</div>'}
      </div>
    </div>`;
};

function doPunch() {
  const cid = Number(document.getElementById('punch_customer').value);
  if (!cid) { toast('请先选择客户'); return; }
  document.getElementById('locStatus').textContent = '定位中…';
  punch(cid);
}

async function visitForm(id) {
  const v = id ? VISIT_ROWS.find(r => r.id === id) : null;
  const customers = await api('/customers');
  const vv = v || {};
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${v ? '编辑拜访' : '新增拜访计划'}</h3>
    <div class="form-grid">
      <div><label>客户 *</label><select id="v_customer">${customers.map(x => `<option value="${x.id}" ${Number(vv.customer_id) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div><label>日期</label><input id="v_date" type="date" value="${vv.visit_date || today()}" /></div>
      <div><label>时间</label><input id="v_time" value="${esc(vv.vtime || '')}" placeholder="如 09:30" /></div>
      <div><label>状态</label><select id="v_status">${sel(['待打卡', '进行中', '已完成'], vv.status || '待打卡')}</select></div>
      <div class="full"><label>拜访内容</label><input id="v_content" value="${esc(vv.content || '')}" /></div>
      <div class="full"><label>陈列情况</label><input id="v_display" value="${esc(vv.display || '')}" /></div>
      <div class="full"><label>竞品/临期/窜货反馈</label><input id="v_feedback" value="${esc(vv.feedback || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="visitSave(${v ? v.id : 'null'})">保存</button>
    </div>`);
}

async function visitSave(id) {
  const body = {
    customer_id: Number(document.getElementById('v_customer').value),
    visit_date: document.getElementById('v_date').value,
    vtime: document.getElementById('v_time').value.trim(),
    content: document.getElementById('v_content').value.trim(),
    display: document.getElementById('v_display').value.trim(),
    feedback: document.getElementById('v_feedback').value.trim(),
    status: document.getElementById('v_status').value,
  };
  if (!body.customer_id) { toast('请选择客户'); return; }
  try {
    await api(id ? '/visits/' + id : '/visits', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('visit');
  } catch (e) { toast(e.message); }
}

async function visitDel(id) {
  if (!confirm('确定删除该拜访记录？')) return;
  try { await api('/visits/' + id, { method: 'DELETE' }); toast('已删除'); go('visit'); }
  catch (e) { toast(e.message); }
}
