// 对账单：生成本期、确认、导出、明细
let STMT_ROWS = [];
let STMT_CUSTS = [];
let STMT_PERIOD = '';
let STMT_CID = '';
let STMT_STATUS = '';

async function stmtCustomerOptions() {
  try {
    const r = await api('/customers/options');
    return Array.isArray(r) ? r : (r.items || []);
  } catch (e) {
    const r = await api('/customers');
    return Array.isArray(r) ? r : (r.items || []);
  }
}

function stmtVal(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}

function stmtQuery() {
  const p = new URLSearchParams();
  if (STMT_PERIOD) p.set('period', STMT_PERIOD);
  if (STMT_CID) p.set('customer_id', STMT_CID);
  if (STMT_STATUS) p.set('status', STMT_STATUS);
  return p.toString();
}

function stmtStatusBadge(s) {
  const v = String(s || '');
  if (v === '已确认') return '<span class="tag good">已确认</span>';
  if (v === '待确认') return '<span class="tag warn">待确认</span>';
  return statusTag(v);
}

function stmtRowsHTML() {
  const rows = STMT_ROWS.map(s => `<tr>
    <td>${esc(s.customer_name || '')}</td>
    <td>${esc(s.period || '')}</td>
    <td class="num">¥${money(s.begin_amount)}</td>
    <td class="num">¥${money(s.order_amount)}</td>
    <td class="num">¥${money(s.payment_amount)}</td>
    <td class="num">¥${money(s.rebate_amount)}</td>
    <td class="num"><b>¥${money(s.end_amount)}</b></td>
    <td>${stmtStatusBadge(s.status)}</td>
    <td class="row-actions">
      <span class="link" onclick="stmtDetail(${s.id})">查看</span>
      ${String(s.status || '') === '待确认' ? `<span class="link" onclick="stmtConfirm(${s.id})">确认</span>` : ''}
    </td>
  </tr>`).join('');
  return rows || '<tr><td colspan="9"><div class="empty">本期还没有对账单，点上方「生成本期对账单」生成</div></td></tr>';
}

async function stmtReload() {
  try {
    const r = await api('/statements?' + stmtQuery());
    STMT_ROWS = r.items || (Array.isArray(r) ? r : []);
    const body = document.getElementById('stmtBody');
    if (body) body.innerHTML = stmtRowsHTML();
    const cnt = document.getElementById('stmtCount');
    if (cnt) cnt.textContent = `共 ${STMT_ROWS.length} 张`;
  } catch (e) {
    toast(e.message);
  }
}

function stmtPreset(kind) {
  const now = new Date();
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const ym = (y, m) => y + '-' + pad(m);
  let v = '';
  if (kind === 'month') v = ym(now.getFullYear(), now.getMonth() + 1);
  else if (kind === 'last') { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); v = ym(d.getFullYear(), d.getMonth() + 1); }
  else if (kind === 'year') v = ym(now.getFullYear(), 1);
  const el = document.getElementById('stmt_period');
  if (el) el.value = v;
  document.querySelectorAll('.o-presets .chip-f').forEach(x => x.classList.remove('on'));
  const hit = document.querySelector('.o-presets .chip-f[data-k="' + kind + '"]');
  if (hit && v) hit.classList.add('on');
  stmtFilterChange();
}

function stmtFilterChange() {
  STMT_PERIOD = stmtVal('stmt_period');
  STMT_CID = stmtVal('stmt_cust');
  STMT_STATUS = stmtVal('stmt_status');
  stmtReload();
}

function stmtGenerate() {
  const custOpts = STMT_CUSTS.map(c => `<option value="${c.id}">${esc(c.name || '')}</option>`).join('');
  openModal(`<div class="section-title">生成本期对账单</div>
    <div class="form-grid">
      <div class="field"><label>期间</label><input id="gen_period" type="month" value="${esc(STMT_PERIOD || today().slice(0, 7))}"></div>
      <div class="field"><label>范围</label>
        <select id="gen_mode" onchange="document.getElementById('gen_cust_wrap').style.display=this.value==='one'?'':'none'">
          <option value="all">全部客户</option>
          <option value="one">指定客户</option>
        </select>
      </div>
      <div class="field" id="gen_cust_wrap" style="display:none"><label>客户</label>
        <select id="gen_cust"><option value="">请选择客户</option>${custOpts}</select>
      </div>
    </div>
    <div class="hint">重复生成同一客户同一期间会覆盖原对账单（明细重新汇总）。</div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="stmtGenerateDo()">生成</button>
    </div>`, 520);
}

async function stmtGenerateDo() {
  try {
    const period = stmtVal('gen_period');
    if (!period) return toast('请选择期间');
    const mode = stmtVal('gen_mode');
    const body = { period };
    if (mode === 'one') {
      const cid = Number(stmtVal('gen_cust'));
      if (!cid) return toast('请选择客户');
      body.customer_id = cid;
      body.all = false;
    } else {
      body.all = true;
    }
    const r = await api('/statements/generate', { method: 'POST', body });
    toast(`已生成 ${r.count || 0} 张对账单`);
    closeModal();
    STMT_PERIOD = period;
    go('statement');
  } catch (e) {
    toast(e.message);
  }
}

async function stmtConfirm(id) {
  if (!confirm('确认后该对账单将锁定为「已确认」，确定？')) return;
  try {
    await api('/statements/' + id + '/confirm', { method: 'POST', body: {} });
    toast('已确认');
    stmtReload();
  } catch (e) {
    toast(e.message);
  }
}

async function stmtDetail(id) {
  try {
    const d = await api('/statements/' + id);
    const s = d.statement || d || {};
    const items = d.items || [];
    const cust = (d.customer && d.customer.name) || s.customer_name || '';
    const kindMap = { order: '订单', payment: '回款', rebate: '返利' };
    const rows = items.map(it => `<tr>
      <td>${esc(kindMap[it.kind] || it.kind || '')}</td>
      <td>${esc(it.ref_no || '')}</td>
      <td>${esc(it.happen_date ? String(it.happen_date).slice(0, 10) : '')}</td>
      <td class="num">${Number(it.amount) < 0 ? '-' : ''}¥${money(Math.abs(Number(it.amount) || 0))}</td>
      <td>${esc(it.note || '')}</td>
    </tr>`).join('');
    openModal(`<div class="section-title">对账单 · ${esc(cust)} · ${esc(s.period || '')}</div>
      <div class="grid cols-4 mb8">
        <div class="tile"><div class="label">期初</div><div class="value">¥${money(s.begin_amount)}</div></div>
        <div class="tile"><div class="label">订货</div><div class="value">¥${money(s.order_amount)}</div></div>
        <div class="tile"><div class="label">回款</div><div class="value">¥${money(s.payment_amount)}</div></div>
        <div class="tile"><div class="label">返利</div><div class="value">¥${money(s.rebate_amount)}</div></div>
      </div>
      <div class="flex mb8"><span class="muted">期末应收</span><b>¥${money(s.end_amount)}</b>
        <span class="spacer"></span>${stmtStatusBadge(s.status)}</div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>分类</th><th>单号</th><th>日期</th><th>金额</th><th>说明</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5"><div class="empty">本期无明细</div></td></tr>'}</tbody>
      </table></div>
      <div class="flex mt16"><span class="spacer"></span>
        <button class="btn" onclick="closeModal()">关闭</button>
        ${String(s.status || '') === '待确认' ? `<button class="btn primary" onclick="closeModal();stmtConfirm(${s.id})">确认对账</button>` : ''}
      </div>`, 880);
  } catch (e) {
    toast(e.message);
  }
}

async function stmtExport() {
  try {
    const res = await fetch('/api/statements/export?' + stmtQuery(), {
      headers: { Authorization: 'Bearer ' + TOKEN }
    });
    if (!res.ok) {
      let msg = '导出失败';
      try { const j = await res.json(); msg = j.error || msg; } catch (e) { }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '对账单_' + (STMT_PERIOD || today().slice(0, 7)) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('已开始下载');
  } catch (e) {
    toast(e.message);
  }
}

PAGES_MAP['statement'] = async () => {
  // 期间留空表示全部期间；只有用户选了月份才过滤
  try {
    const [custs, r] = await Promise.all([
      stmtCustomerOptions(),
      api('/statements?' + stmtQuery())
    ]);
    STMT_CUSTS = custs || [];
    STMT_ROWS = r.items || (Array.isArray(r) ? r : []);
  } catch (e) {
    toast(e.message);
  }
  const custOpts = STMT_CUSTS.map(c =>
    `<option value="${c.id}" ${String(STMT_CID) === String(c.id) ? 'selected' : ''}>${esc(c.name || '')}</option>`
  ).join('');
  return `<div class="card">
    <div class="card-h">对账单 <span class="muted" id="stmtCount" style="font-weight:400">共 ${STMT_ROWS.length} 张</span></div>
    <div class="card-b">
      <div class="filters" style="flex-wrap:wrap;gap:8px">
        <input id="stmt_period" type="month" value="${esc(STMT_PERIOD)}" title="留空＝全部期间" onchange="stmtFilterChange()">
        <div class="o-presets">
          <span class="chip-f" data-k="month" onclick="stmtPreset('month')">本月</span>
          <span class="chip-f" data-k="last" onclick="stmtPreset('last')">上月</span>
          <span class="chip-f" data-k="year" onclick="stmtPreset('year')">今年</span>
          <span class="chip-f" data-k="all" onclick="stmtPreset('all')">全部期间</span>
        </div>
        <select id="stmt_cust" onchange="stmtFilterChange()">
          <option value="">全部客户</option>${custOpts}
        </select>
        <select id="stmt_status" onchange="stmtFilterChange()">
          <option value="">全部状态</option>
          <option value="待确认" ${STMT_STATUS === '待确认' ? 'selected' : ''}>待确认</option>
          <option value="已确认" ${STMT_STATUS === '已确认' ? 'selected' : ''}>已确认</option>
        </select>
        <span class="spacer"></span>
        <button class="btn" onclick="stmtExport()">导出 CSV</button>
        <button class="btn primary" onclick="stmtGenerate()">生成本期对账单</button>
      </div>
      <div class="tbl-wrap"><table class="tbl-stmt">
        <thead><tr><th>客户</th><th>期间</th><th>期初</th><th>订货</th><th>回款</th><th>返利</th><th>期末</th><th>状态</th><th>操作</th></tr></thead>
        <tbody id="stmtBody">${stmtRowsHTML()}</tbody>
      </table></div>
      <div class="hint">期末 = 期初 + 订货 - 回款 - 返利；回款、返利在明细中为负数。</div>
    </div>
  </div>`;
};
