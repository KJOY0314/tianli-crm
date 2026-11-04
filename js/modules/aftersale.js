// 售后：列表 / 详情 / 审核 / 完成
let AS_ROWS = [];
let AS_STATUS = '';
let AS_Q = '';

function asVal(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}

function asStatusBadge(s) {
  const v = String(s || '');
  if (v === '待审核') return '<span class="tag warn">待审核</span>';
  if (v === '已通过') return '<span class="tag good">已通过</span>';
  if (v === '已驳回') return '<span class="tag crit">已驳回</span>';
  if (v === '已完成') return '<span class="tag good">已完成</span>';
  return statusTag(v);
}

function asRowsHTML(list) {
  const src = Array.isArray(list) ? list : AS_ROWS;
  const rows = src.map(r => `<tr>
    <td>${esc(r.as_no || '')}</td>
    <td>${esc(r.customer_name || '')}</td>
    <td>${esc(r.order_no || '')}</td>
    <td>${esc(r.type || '')}</td>
    <td>${esc(r.demand || '')}</td>
    <td class="num">${r.qty != null ? r.qty : (r.total_qty != null ? r.total_qty : (r.item_count != null ? r.item_count + ' 项' : '—'))}</td>
    <td class="num">¥${money(r.amount)}</td>
    <td>${asStatusBadge(r.status)}</td>
    <td>${esc(r.created_at ? String(r.created_at).slice(0, 16).replace('T', ' ') : '')}</td>
    <td class="row-actions">
      <span class="link" onclick="asDetail(${r.id})">详情</span>
      ${String(r.status || '') === '待审核' ? `<span class="link" onclick="asReview(${r.id})">审核</span>` : ''}
      ${String(r.status || '') === '已通过' ? `<span class="link" onclick="asComplete(${r.id})">完成</span>` : ''}
    </td>
  </tr>`).join('');
  return rows || '<tr><td colspan="10"><div class="empty">没有售后单</div></td></tr>';
}

async function asReload() {
  try {
    const p = new URLSearchParams();
    if (AS_STATUS) p.set('status', AS_STATUS);
    if (AS_Q) p.set('q', AS_Q);
    const r = await api('/aftersales?' + p.toString());
    AS_ROWS = r.items || (Array.isArray(r) ? r : []);
    const body = document.getElementById('asBody');
    if (body) body.innerHTML = asRowsHTML();
    const cnt = document.getElementById('asCount');
    if (cnt) cnt.textContent = `共 ${AS_ROWS.length} 单`;
  } catch (e) {
    toast(e.message);
  }
}

function asDateVal(id) {
  const el = document.getElementById(id);
  const v = el ? String(el.value || '').trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}
function asRange() {
  const from = asDateVal('as_from');
  const to = asDateVal('as_to');
  const now = new Date();
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  if (from && !to) return { from, to: today };
  return { from, to };
}
function asPreset(kind) {
  const now = new Date();
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  let from = '', to = '';
  if (kind === 'today') { from = to = fmt(now); }
  else if (kind === '7d') { from = fmt(new Date(now.getTime() - 6 * 86400000)); to = fmt(now); }
  else if (kind === 'month') { from = fmt(new Date(now.getFullYear(), now.getMonth(), 1)); to = fmt(new Date(now.getFullYear(), now.getMonth() + 1, 0)); }
  const a = document.getElementById('as_from'), b = document.getElementById('as_to');
  if (a) a.value = from;
  if (b) b.value = to;
  document.querySelectorAll('.o-presets .chip-f').forEach(x => x.classList.remove('on'));
  const hit = document.querySelector('.o-presets .chip-f[data-k="' + kind + '"]');
  if (hit && from) hit.classList.add('on');
  asRender();
}
function asRender() {
  const body = document.getElementById('asBody');
  if (!body) return;
  const r = asRange();
  const rows = AS_ROWS.filter(a => {
    const d = String(a.created_at || '').slice(0, 10);
    if (r.from && (!d || d < r.from)) return false;
    if (r.to && (!d || d > r.to)) return false;
    return true;
  });
  body.innerHTML = rows.length ? asRowsHTML(rows)
    : `<tr><td colspan="10"><div class="empty">${(r.from || r.to) ? '该时间段没有售后单，试着放宽时间范围' : '没有售后单'}</div></td></tr>`;
  const cnt = document.getElementById('asCount');
  if (cnt) cnt.textContent = `共 ${rows.length} 单`;
  const tip = document.getElementById('asRangeTip');
  if (tip) tip.innerHTML = (r.from || r.to)
    ? `<span class="o-range">时间：${r.from || '最早'} ~ ${r.to || '至今'}</span><span class="link" onclick="asClearDates()">清除时间</span>`
    : '';
}
function asClearDates() {
  const a = document.getElementById('as_from'), b = document.getElementById('as_to');
  if (a) a.value = '';
  if (b) b.value = '';
  asRender();
}

function asFilter() {
  AS_STATUS = asVal('as_status');
  AS_Q = asVal('as_q');
  asReload();
}

async function asDetail(id) {
  try {
    const d = await api('/aftersales/' + id);
    const a = d.after_sale || d.head || d;
    const items = d.items || a.items || [];
    let photos = d.photos_list;
    if (!Array.isArray(photos)) {
      photos = a.photos ? String(a.photos).split(',').filter(Boolean) : [];
    }
    const itemRows = items.map(it => `<tr>
      <td>${esc(it.product_name || '')}</td>
      <td>${esc(it.sku || '')}</td>
      <td class="num">${it.qty != null ? it.qty : ''}</td>
      <td>${esc(it.reason || '')}</td>
    </tr>`).join('');
    const photoHTML = photos.length
      ? `<div class="photo-grid">${photos.map(p => {
        const src = String(p).trim();
        return `<img class="photo-thumb as-thumb" src="${esc(src)}" onclick="asPhoto('${esc(src)}')" alt="售后照片">`;
      }).join('')}</div>`
      : '<div class="muted">无照片</div>';
    openModal(`<div class="section-title">售后单 ${esc(a.as_no || '')}</div>
      <div class="kv mb8">
        <div><span class="muted">客户</span> ${esc(a.customer_name || '')}</div>
        <div><span class="muted">订单号</span> ${esc(a.order_no || '')}</div>
        <div><span class="muted">类型</span> ${esc(a.type || '')}</div>
        <div><span class="muted">诉求</span> ${esc(a.demand || '')}</div>
        <div><span class="muted">金额</span> ¥${money(a.amount)}</div>
        <div><span class="muted">状态</span> ${asStatusBadge(a.status)}</div>
        <div><span class="muted">申请时间</span> ${esc(a.created_at ? String(a.created_at).slice(0, 16).replace('T', ' ') : '')}</div>
        <div><span class="muted">审核人</span> ${esc(a.review_by_name || a.review_by || '')}</div>
      </div>
      ${a.review_note ? `<div class="hint">审核意见：${esc(a.review_note)}</div>` : ''}
      <div class="section-title mt16">售后明细</div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>产品</th><th>编码</th><th>数量</th><th>原因</th></tr></thead>
        <tbody>${itemRows || '<tr><td colspan="4"><div class="empty">无明细</div></td></tr>'}</tbody>
      </table></div>
      <div class="section-title mt16">照片</div>
      ${photoHTML}
      <div class="flex mt16"><span class="spacer"></span>
        <button class="btn" onclick="closeModal()">关闭</button>
        ${String(a.status || '') === '待审核' ? `<button class="btn primary" onclick="closeModal();asReview(${a.id || id})">审核</button>` : ''}
        ${String(a.status || '') === '已通过' ? `<button class="btn primary" onclick="closeModal();asComplete(${a.id || id})">完成</button>` : ''}
      </div>`, 820);
  } catch (e) {
    toast(e.message);
  }
}

function asPhoto(src) {
  openModal(`<div class="section-title">售后照片</div><div style="text-align:center">
    <img src="${esc(src)}" style="max-width:100%;max-height:70vh;border-radius:6px" alt="售后照片"></div>
    <div class="flex mt16"><span class="spacer"></span><button class="btn" onclick="closeModal()">关闭</button></div>`, 760);
}

function asReview(id) {
  const r = AS_ROWS.find(x => Number(x.id) === Number(id)) || {};
  openModal(`<div class="section-title">审核售后单 ${esc(r.as_no || '')}</div>
    <div class="kv mb8">
      <div><span class="muted">客户</span> ${esc(r.customer_name || '')}</div>
      <div><span class="muted">类型</span> ${esc(r.type || '')}</div>
      <div><span class="muted">原诉求</span> ${esc(r.demand || '')}</div>
      <div><span class="muted">申请金额</span> ¥${money(r.amount)}</div>
    </div>
    <div class="form-grid">
      <div class="field"><label>审核结果</label>
        <select id="as_approve"><option value="1">通过</option><option value="0">驳回</option></select>
      </div>
      <div class="field"><label>处理方式</label>
        <select id="as_mode">
          <option value="补发" ${r.demand === '补发' ? 'selected' : ''}>补发</option>
          <option value="扣款" ${r.demand === '扣款' ? 'selected' : ''}>扣款</option>
        </select>
      </div>
      <div class="field"><label>处理金额</label><input id="as_amount" type="number" step="0.01" value="${r.amount != null ? r.amount : ''}"></div>
      <div class="field full"><label>备注</label><textarea id="as_remark" rows="2" placeholder="审核意见"></textarea></div>
    </div>
    <div class="hint">驳回时处理方式与金额不生效；通过后订单会按选定方式补发或扣款。</div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="asReviewDo(${id})">提交审核</button>
    </div>`, 560);
}

async function asReviewDo(id) {
  try {
    const approve = asVal('as_approve') === '1';
    const body = { approve, remark: asVal('as_remark') };
    if (approve) {
      body.mode = asVal('as_mode') || '补发';
      const amt = asVal('as_amount');
      if (amt !== '') body.amount = Number(amt);
    }
    await api('/aftersales/' + id + '/review', { method: 'POST', body });
    toast(approve ? '已通过' : '已驳回');
    closeModal();
    asReload();
  } catch (e) {
    toast(e.message);
  }
}

async function asComplete(id) {
  if (!confirm('确认该售后单已处理完成？')) return;
  try {
    await api('/aftersales/' + id + '/complete', { method: 'POST', body: {} });
    toast('已完成');
    asReload();
  } catch (e) {
    toast(e.message);
  }
}

PAGES_MAP['aftersale'] = async () => {
  try {
    const r = await api('/aftersales');
    AS_ROWS = r.items || (Array.isArray(r) ? r : []);
  } catch (e) {
    toast(e.message);
  }
  return `
    <div class="pg-hd">
      <div>
        <div class="pg-kicker">渠道 / 售后</div>
        <div class="t">售后报损</div>
        <div class="s">共 <span id="asCount">${AS_ROWS.length}</span> 单 · 玻璃瓶破损、少货、质量问题在这里审核，通过后可补发或扣款</div>
      </div>
      <div class="pg-acts">
        <button class="btn" onclick="asReload && asReload()">刷新</button>
      </div>
    </div>
    <div class="card">
    <div class="card-b">
      <div class="filters" style="flex-wrap:wrap;gap:8px">
        <input id="as_q" placeholder="售后单号 / 客户 / 订单号" style="width:220px" onchange="asFilter()">
        <input id="as_from" type="date" class="ord-date" onchange="asRender()" oninput="asRender()" title="开始日期（只填开始＝至今）">
        <input id="as_to" type="date" class="ord-date" onchange="asRender()" oninput="asRender()" title="结束日期（只填结束＝截至该日）">
        <div class="o-presets">
          <span class="chip-f" data-k="today" onclick="asPreset('today')">今天</span>
          <span class="chip-f" data-k="7d" onclick="asPreset('7d')">近 7 天</span>
          <span class="chip-f" data-k="month" onclick="asPreset('month')">本月</span>
          <span class="chip-f" data-k="all" onclick="asPreset('all')">全部时间</span>
        </div>
        <select id="as_status" onchange="asFilter()">
          <option value="">全部状态</option>
          <option value="待审核">待审核</option>
          <option value="已通过">已通过</option>
          <option value="已驳回">已驳回</option>
          <option value="已完成">已完成</option>
        </select>
        <span class="spacer"></span>
        <button class="btn" onclick="asFilter()">刷新</button>
      </div>
      <div class="o-range-tip" id="asRangeTip"></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>售后单号</th><th>客户</th><th>订单号</th><th>类型</th><th>诉求</th><th>数量</th><th>金额</th><th>状态</th><th>申请时间</th><th>操作</th></tr></thead>
        <tbody id="asBody">${asRowsHTML()}</tbody>
      </table></div>
    </div>
  </div>`;
};
