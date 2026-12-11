// 订单（员工后台）：列表 / 审核 / 发货 / 签收 / 取消 / 改单 / 详情 / 代下单
let ORDER_ROWS = [];
let ORDER_PRODUCTS = [];
let ORDER_CUSTS = [];
let ORDER_SETTINGS = {};
let ORDER_CUST_PRICES = null;

const ORDER_STATUSES = ['待审核', '待发货', '部分发货', '已发货', '已签收', '已取消'];

function ordVal(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}

function ordNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function fmtTime(t) {
  if (!t) return '';
  return String(t).replace('T', ' ').slice(0, 16);
}

function orderSettingOn(key) {
  const v = ORDER_SETTINGS ? ORDER_SETTINGS[key] : null;
  return v === true || v === 1 || String(v) === '1' || String(v) === 'true';
}

function isCustomerUser() {
  return !!(CURRENT_USER && CURRENT_USER.role === '客户');
}

// 与后端 roles.js 的角色分组保持一致，避免看到无权操作的按钮
function ordRoleIn(list) {
  return !!(CURRENT_USER && list.indexOf(String(CURRENT_USER.role || '')) >= 0);
}
function ordCanAudit() {
  return ordRoleIn(['老板', '管理层', '销售总监', '销售经理', '内勤', '销售内勤', '业务员']);
}
function ordCanShip() {
  return ordRoleIn(['老板', '管理层', '内勤', '销售内勤', '仓库']);
}

async function ordCustomerOptions() {
  try {
    const r = await api('/customers/options');
    return Array.isArray(r) ? r : (r.items || []);
  } catch (e) {
    const r = await api('/customers');
    return Array.isArray(r) ? r : (r.items || []);
  }
}

function orderStatusBadge(s) {
  const v = String(s || '');
  if (v === '部分发货') return '<span class="tag blue">部分发货</span>';
  if (v === '已取消') return '<span class="tag">已取消</span>';
  if (v === '已发货') return '<span class="tag serious">已发货</span>';
  return statusTag(v);
}

function orderSettleTag(v) {
  const s = String(v || '现款');
  return `<span class="tag ${s === '赊销' ? 'warn' : ''}">${esc(s)}</span>`;
}

function priceSourceTag(src) {
  const s = String(src || '');
  if (!s) return '<span class="muted">—</span>';
  let cls = '';
  if (s === '手工改价') cls = 'warn';
  else if (s === '锁价') cls = 'crit';
  else if (s === '专属价' || s === '阶梯价' || s === '等级价') cls = 'blue';
  return `<span class="tag ${cls}">${esc(s)}</span>`;
}

function orderProdById(id) {
  return ORDER_PRODUCTS.find(p => Number(p.id) === Number(id)) || null;
}

function orderUnit(p) {
  return (p && (p.unit || p.spec)) || '箱';
}

function orderProdOptions(sel) {
  return '<option value="">请选择商品</option>' + ORDER_PRODUCTS.map(p =>
    `<option value="${p.id}" ${Number(sel) === Number(p.id) ? 'selected' : ''}>${esc(p.name || '')}${p.sku ? '（' + esc(p.sku) + '）' : ''}</option>`
  ).join('');
}

function ordRow(o) {
  return `<tr>
    <td>${esc(o.order_no || '')}<div class="muted">${o.is_reserve ? '预订单' : ''}</div></td>
    <td>${esc(o.customer_name || '')}<div class="muted">${esc(o.salesperson_name || '')}</div></td>
    <td class="num">¥${money(o.total_amount)}</td>
    <td>${orderSettleTag(o.settle_mode)}</td>
    <td>${orderStatusBadge(o.status)}${o.shortage ? ' <span class="tag warn">缺货待产</span>' : ''}</td>
    <td>${fmtTime(o.created_at)}</td>
    <td>${esc(o.delivery_no || '—')}${o.carrier ? `<div class="muted">${esc(o.carrier)}</div>` : ''}</td>
    <td style="max-width:200px">${esc(o.product_name || '')}${o.total_qty ? `<div class="muted">共 ${o.total_qty} 件</div>` : ''}</td>
    <td class="row-actions">${orderActions(o)}</td>
  </tr>`;
}

// 手机端：一行一项，不折行（超长省略号），点卡片进详情
function ordIsPhone() { return typeof isPhone === 'function' ? isPhone() : window.matchMedia('(max-width:768px)').matches; }

function ordCard(o) {
  const line = (k, v, cls) => v ? `<div class="o-line"><span class="o-k">${k}</span><span class="o-v${cls ? ' ' + cls : ''}">${v}</span></div>` : '';
  const sub = [esc(o.salesperson_name || ''), o.is_reserve ? '预订单' : ''].filter(Boolean).join(' · ');
  const goods = [esc(o.product_name || ''), o.total_qty ? '共 ' + o.total_qty + ' 件' : ''].filter(Boolean).join(' · ');
  return `<div class="c-card o-card">
    <div class="o-top">
      <span class="o-no" onclick="orderDetail(${o.id})">${esc(o.order_no || '')}</span>
      <span class="o-tags">${orderStatusBadge(o.status)}${o.shortage ? '<span class="tag warn">缺货待产</span>' : ''}</span>
    </div>
    <div class="o-line"><span class="o-v o-cust">${esc(o.customer_name || '')}</span>${sub ? `<span class="o-sub">${sub}</span>` : ''}</div>
    <div class="o-line o-money">
      <span class="o-v o-amt">¥${money(o.total_amount)}</span>
      ${orderSettleTag(o.settle_mode)}
      <span class="o-time">${fmtTime(o.created_at)}</span>
    </div>
    ${line('商品', goods)}
    ${line('物流', esc(o.delivery_no || '') + (o.carrier ? ' · ' + esc(o.carrier) : ''))}
    <div class="o-acts">${orderActions(o)}</div>
  </div>`;
}

function ordListHTML(rows) {
  if (ordIsPhone()) {
    if (!rows.length) return `<div class="empty">${ordEmptyText()}</div>`;
    return `<div class="c-list">${rows.map(ordCard).join('')}</div>`;
  }
  return `<div class="tbl-wrap"><table id="ordTbl">
        <thead><tr><th>单号</th><th>客户</th><th>金额</th><th>结算</th><th>状态</th><th>下单时间</th><th>物流单号</th><th>商品摘要</th><th>操作</th></tr></thead>
        <tbody id="ordBody">${rows.length ? rows.map(ordRow).join('') : `<tr><td colspan="9"><div class="empty">${ordEmptyText()}</div></td></tr>`}</tbody>
      </table></div>`;
}

function ordEmptyText() {
  const r = ordRange();
  if (r.from || r.to) return `该时间段（${r.from || '最早'} ~ ${r.to || '至今'}）没有订单，试着放宽时间范围`;
  return '还没有订单';
}

function orderActions(o) {
  const s = String(o.status || '');
  const out = [`<span class="link" onclick="orderDetail(${o.id})">详情</span>`];
  if (s === '待审核') {
    if (ordCanAudit()) out.push(`<span class="link" onclick="orderAudit(${o.id})">审核</span>`);
    out.push(`<span class="link" onclick="orderEdit(${o.id})">改单</span>`);
    out.push(`<span class="link danger" onclick="orderDel(${o.id})">删除</span>`);
  } else {
    if ((s === '待发货' || s === '部分发货') && ordCanShip()) out.push(`<span class="link" onclick="orderShip(${o.id})">发货</span>`);
    if (s === '待发货') out.push(`<span class="link" onclick="orderEdit(${o.id})">改单</span>`);
    if (s === '已发货' && orderSettingOn('order_sign_required')) out.push(`<span class="link" onclick="orderSign(${o.id})">签收</span>`);
    if (s !== '已签收' && s !== '已取消') out.push(`<span class="link danger" onclick="orderCancel(${o.id})">取消</span>`);
  }
  if (s !== '已取消') out.push(`<span class="link" onclick="orderVoucher(${o.id})">凭证</span>`);
  return out.join('');
}

function orderActionBtns(o) {
  const s = String(o.status || '');
  const b = [];
  if (s === '待审核') {
    if (ordCanAudit()) b.push(`<button class="btn primary" onclick="closeModal();orderAudit(${o.id})">审核</button>`);
    b.push(`<button class="btn" onclick="closeModal();orderEdit(${o.id})">改单</button>`);
  } else {
    if ((s === '待发货' || s === '部分发货') && ordCanShip()) b.push(`<button class="btn primary" onclick="closeModal();orderShip(${o.id})">发货</button>`);
    if (s === '待发货') b.push(`<button class="btn" onclick="closeModal();orderEdit(${o.id})">改单</button>`);
    if (s === '已发货' && orderSettingOn('order_sign_required')) b.push(`<button class="btn" onclick="closeModal();orderSign(${o.id})">签收</button>`);
    if (s !== '已签收' && s !== '已取消') b.push(`<button class="btn" onclick="closeModal();orderCancel(${o.id})">取消</button>`);
  }
  if (s !== '已取消') b.push(`<button class="btn" onclick="closeModal();orderVoucher(${o.id})">凭证</button>`);
  return b.join('');
}

function ordDateVal(id) {
  const el = document.getElementById(id);
  const v = el ? String(el.value || '').trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}

// 只填开始 = 从该日至今；只填结束 = 截至该日；都填 = 区间；都没填 = 不限
function ordRange() {
  const from = ordDateVal('ord_from');
  const to = ordDateVal('ord_to');
  const today = new Date();
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const todayStr = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
  if (from && !to) return { from, to: todayStr, fromOnly: true };
  if (!from && to) return { from: '', to, toOnly: true };
  return { from, to, fromOnly: false, toOnly: false };
}

function ordFmtDate(dt) {
  const p = n => (n < 10 ? '0' + n : '' + n);
  return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
}

// 快捷区间：today / 7d / month / lastmonth / clear
function ordPreset(kind) {
  const now = new Date();
  let from = '', to = '';
  if (kind === 'today') { from = to = ordFmtDate(now); }
  else if (kind === '7d') { from = ordFmtDate(new Date(now.getTime() - 6 * 86400000)); to = ordFmtDate(now); }
  else if (kind === 'month') { from = ordFmtDate(new Date(now.getFullYear(), now.getMonth(), 1)); to = ordFmtDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)); }
  else if (kind === 'lastmonth') { from = ordFmtDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)); to = ordFmtDate(new Date(now.getFullYear(), now.getMonth(), 0)); }
  const a = document.getElementById('ord_from'), b = document.getElementById('ord_to');
  if (a) a.value = from;
  if (b) b.value = to;
  document.querySelectorAll('.o-presets .chip-f').forEach(el => el.classList.remove('on'));
  const hit = document.querySelector('.o-presets .chip-f[data-k="' + kind + '"]');
  if (hit && from) hit.classList.add('on');
  ordFilter();
}

function ordFilterList() {
  const st = ordVal('ord_status');
  const cid = ordVal('ord_cust');
  const range = ordRange();
  const from = range.from;
  const to = range.to;
  const kw = ordVal('ord_q').toLowerCase();
  return ORDER_ROWS.filter(o => {
    if (st && String(o.status || '') !== st) return false;
    if (cid && String(o.customer_id) !== String(cid)) return false;
    const d = String(o.created_at || '').slice(0, 10);
    if (from && (!d || d < from)) return false;
    if (to && (!d || d > to)) return false;
    if (kw) {
      const text = [o.order_no, o.customer_name, o.product_name, o.delivery_no, o.salesperson_name, o.contact, o.phone]
        .map(x => String(x || '')).join(' ').toLowerCase();
      if (text.indexOf(kw) < 0) return false;
    }
    return true;
  });
}

matchMedia('(max-width:768px)').addEventListener('change', () => { if (document.getElementById('ordList')) ordFilter(); });

function ordFilter() {
  const rows = ordFilterList();
  const box = document.getElementById('ordList');
  if (box) box.innerHTML = ordListHTML(rows);
  const cnt = document.getElementById('ordCount');
  if (cnt) cnt.textContent = `共 ${rows.length} 单`;
  const tip = document.getElementById('ordRangeTip');
  if (tip) {
    const r = ordRange();
    const active = r.from || r.to;
    tip.innerHTML = active
      ? `<span class="o-range">时间：${r.from || '最早'} ~ ${r.to || '至今'}</span><span class="link" onclick="ordClearDates()">清除时间</span>`
      : '';
  }
}

function ordClearDates() {
  const a = document.getElementById('ord_from'), b = document.getElementById('ord_to');
  if (a) a.value = '';
  if (b) b.value = '';
  ordFilter();
}

async function ordReload() {
  try {
    const r = await api('/orders');
    ORDER_ROWS = Array.isArray(r) ? r : (r.items || []);
    ordFilter();
  } catch (e) {
    toast(e.message);
  }
}

PAGES_MAP['order'] = async () => {
  try {
    const [rows, st, custs] = await Promise.all([api('/orders'), api('/settings'), ordCustomerOptions()]);
    ORDER_ROWS = Array.isArray(rows) ? rows : (rows.items || []);
    ORDER_SETTINGS = st || {};
    ORDER_CUSTS = custs || [];
  } catch (e) {
    toast(e.message);
  }
  const statusOpts = ORDER_STATUSES.map(s => `<option value="${s}">${s}</option>`).join('');
  const custOpts = ORDER_CUSTS.map(c => `<option value="${c.id}">${esc(c.name || '')}</option>`).join('');
  return `<div class="card">
    <div class="card-h">订单管理 <span class="muted" id="ordCount" style="font-weight:400">共 ${ORDER_ROWS.length} 单</span></div>
    <div class="card-b">
      <div class="filters" style="flex-wrap:wrap;gap:8px">
        <select id="ord_status" onchange="ordFilter()"><option value="">全部状态</option>${statusOpts}</select>
        <select id="ord_cust" onchange="ordFilter()"><option value="">全部客户</option>${custOpts}</select>
        <input id="ord_from" type="date" class="ord-date" onchange="ordFilter()" oninput="ordFilter()" title="开始日期（不填=不限，只填开始=至今）">
        <input id="ord_to" type="date" class="ord-date" onchange="ordFilter()" oninput="ordFilter()" title="结束日期（只填结束=截至该日）">
        <input id="ord_q" placeholder="单号 / 客户 / 商品 / 物流单号" style="width:220px" oninput="ordFilter()">
        <div class="o-presets">
          <span class="chip-f" data-k="today" onclick="ordPreset('today')">今天</span>
          <span class="chip-f" data-k="7d" onclick="ordPreset('7d')">近 7 天</span>
          <span class="chip-f" data-k="month" onclick="ordPreset('month')">本月</span>
          <span class="chip-f" data-k="lastmonth" onclick="ordPreset('lastmonth')">上月</span>
          <span class="chip-f" data-k="clear" onclick="ordPreset('clear')">全部时间</span>
        </div>
        <span class="spacer"></span>
        <button class="btn" onclick="ordReload()">刷新</button>
        <button class="btn" onclick="xlOpen('order')">导入订单</button>
        <button class="btn primary hide-m" onclick="orderCreate()">新增订单</button><button class="fab" title="新增订单" onclick="orderCreate()">＋</button>
      </div>
      <div class="o-range-tip" id="ordRangeTip"></div>
      <div id="ordList">${ordListHTML(ORDER_ROWS)}</div>
      <div class="hint">金额按 单价 ×（数量 + 赠品）计算；审核、发货、签收按角色与订单状态显示。</div>
    </div>
  </div>`;
};

// ---------- 详情 ----------
function orderVoucherHTML(v) {
  if (!v) return '';
  let url = String(v);
  let name = '';
  try {
    const j = JSON.parse(String(v));
    if (j && typeof j === 'object') {
      url = j.url || j.data || url;
      name = j.name || '';
    }
  } catch (e) { }
  if (!url) return '';
  if (/^data:image\//.test(url) || /\.(png|jpe?g|webp|gif)$/i.test(url) || /^\/uploads\//.test(url)) {
    return `<div class="mt8"><img class="voucher-img" src="${esc(url)}" alt="付款凭证" onclick="previewVoucher(this.src)">${name ? `<div class="muted">${esc(name)}</div>` : ''}</div>`;
  }
  return `<div class="mt8"><a class="link" href="${esc(url)}" target="_blank" rel="noopener">查看付款凭证</a></div>`;
}

// 站内查看凭证：不跳新标签页，右上角固定关闭按钮
function previewVoucher(src) {
  if (!src) return;
  openModal(`<div class="section-title">付款凭证</div>
    <div class="voucher-view"><img class="voucher-full" src="${esc(src)}" alt="付款凭证"></div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">关闭</button>
    </div>`, 880);
}

function orderShippedMap(shipments) {
  const map = {};
  (shipments || []).forEach(s => {
    let arr = s.items;
    if (typeof arr === 'string') {
      try { arr = JSON.parse(arr); } catch (e) { arr = []; }
    }
    (arr || []).forEach(it => {
      const pid = Number(it.product_id);
      map[pid] = (map[pid] || 0) + (Number(it.qty) || 0);
    });
  });
  return map;
}

async function orderDetail(id) {
  try {
    const o = await api('/orders/' + id);
    const items = o.items || [];
    const logs = o.logs || [];
    const shipments = o.shipments || [];
    const shipped = orderShippedMap(shipments);
    const shortItems = (o.status === '待审核' || o.status === '待发货' || o.status === '部分发货')
      ? items.filter(it => Number(it.stock_qty) < Number(it.qty) && !it.gift)
      : [];
    const itemRows = items.map(it => {
      const qty = Number(it.qty) || 0;
      const gift = Number(it.gift) || 0;
      const amount = it.amount != null ? Number(it.amount) : (Number(it.price) || 0) * (qty + gift);
      const left = qty - (shipped[Number(it.product_id)] || 0);
      return `<tr>
        <td>${esc(it.product_name || '')}<div class="muted">${esc(it.sku || '')}</div></td>
        <td>${esc(it.unit || '')}</td>
        <td class="num">${qty}${left > 0 && (o.status === '部分发货') ? `<div class="muted">待发 ${left}</div>` : ''}</td>
        <td class="num">${gift || ''}</td>
        <td class="num">¥${money(it.price)}</td>
        <td class="num">¥${money(amount)}</td>
        <td>${priceSourceTag(it.price_source)}</td>
        <td>${esc(it.remark || '')}</td>
      </tr>`;
    }).join('');
    const logRows = logs.map(l => `<tr>
      <td>${fmtTime(l.created_at)}</td>
      <td>${esc(l.operator_name || l.operator || '')}</td>
      <td>${esc(l.from_status ? (l.from_status + ' → ' + (l.to_status || '')) : (l.to_status || ''))}</td>
      <td>${esc(l.note || '')}</td>
    </tr>`).join('');
    const shipRows = shipments.map(s => `<tr>
      <td>${esc(s.delivery_no || '')}</td>
      <td>${esc(s.carrier || '')}</td>
      <td>${fmtTime(s.shipped_at || s.created_at)}</td>
      <td>${esc(s.note || '')}</td>
    </tr>`).join('');
    const addr = [o.addr_province, o.addr_city, o.addr_district, o.addr_detail].filter(Boolean).join(' ');
    openModal(`<div class="section-title">订单 ${esc(o.order_no || '')} ${orderStatusBadge(o.status)}</div>
      ${shortItems.length ? `<div class="hint" style="color:#c0392b">库存不足：${esc(shortItems.map(x => x.product_name + ' 缺 ' + (Number(x.qty) - Number(x.stock_qty || 0))).join('；'))}</div>` : ''}
      <div class="kv mb8">
        <div><span class="muted">客户</span> ${esc(o.customer_name || '')}</div>
        <div><span class="muted">业务员</span> ${esc(o.salesperson_name || '')}</div>
        <div><span class="muted">金额</span> <b>¥${money(o.total_amount)}</b></div>
        <div><span class="muted">结算方式</span> ${orderSettleTag(o.settle_mode)}</div>
        <div><span class="muted">下单时间</span> ${fmtTime(o.created_at)}</div>
        <div><span class="muted">发货时间</span> ${fmtTime(o.ship_date)}</div>
        <div><span class="muted">物流</span> ${esc(o.delivery_no || '—')} ${esc(o.carrier || '')}</div>
        <div><span class="muted">收货地址</span> ${esc(addr || '—')}</div>
        <div class="full"><span class="muted">备注</span> ${esc(o.remark || '—')}</div>
        ${o.reject_reason ? `<div class="full"><span class="muted">驳回原因</span> ${esc(o.reject_reason)}</div>` : ''}
        ${o.cancel_reason ? `<div class="full"><span class="muted">取消原因</span> ${esc(o.cancel_reason)}</div>` : ''}
      </div>
      <div class="section-title">商品明细</div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>商品</th><th>单位</th><th>数量</th><th>赠品</th><th>单价</th><th>金额</th><th>价格来源</th><th>备注</th></tr></thead>
        <tbody>${itemRows || '<tr><td colspan="8"><div class="empty">无明细</div></td></tr>'}</tbody>
      </table></div>
      ${shipRows ? `<div class="section-title mt16">发货记录</div><div class="tbl-wrap"><table>
        <thead><tr><th>物流单号</th><th>承运商</th><th>发货时间</th><th>备注</th></tr></thead><tbody>${shipRows}</tbody></table></div>` : ''}
      ${logRows ? `<div class="section-title mt16">状态日志</div><div class="tbl-wrap"><table>
        <thead><tr><th>时间</th><th>操作人</th><th>操作</th><th>说明</th></tr></thead><tbody>${logRows}</tbody></table></div>` : ''}
      <div class="section-title mt16">付款凭证</div>
      ${orderVoucherHTML(o.pay_voucher) || '<div class="muted">暂无凭证</div>'}
      <div class="flex mt16"><span class="spacer"></span>
        <button class="btn" onclick="closeModal()">关闭</button>
        ${orderActionBtns(o)}
      </div>`, 940);
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 审核 ----------
function orderAudit(id) {
  openModal(`<div class="section-title">审核订单</div>
    <div class="form-grid">
      <div class="field"><label>审核结果</label>
        <select id="oa_approve"><option value="1">通过</option><option value="0">驳回</option></select>
      </div>
      <div class="field full"><label>原因 / 说明</label><textarea id="oa_reason" rows="2" placeholder="驳回时建议填写原因"></textarea></div>
    </div>
    <div class="hint">通过后订单进入「待发货」；驳回会取消订单并记录原因。</div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="orderAuditDo(${id})">提交</button>
    </div>`, 520);
}

async function orderAuditDo(id) {
  try {
    const approve = ordVal('oa_approve') === '1';
    await api('/orders/' + id + '/audit', { method: 'POST', body: { approve, reason: ordVal('oa_reason') } });
    toast(approve ? '已通过审核' : '已驳回');
    closeModal();
    ordReload();
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 发货 ----------
async function orderShip(id) {
  try {
    const o = await api('/orders/' + id);
    const items = o.items || [];
    const shipped = orderShippedMap(o.shipments);
    const rows = items.map(it => {
      const qty = Number(it.qty) || 0;
      const done = shipped[Number(it.product_id)] || 0;
      const left = Math.max(0, qty - done);
      return `<tr>
        <td>${esc(it.product_name || '')}<div class="muted">${esc(it.sku || '')}</div></td>
        <td class="num">${qty}</td>
        <td class="num">${done}</td>
        <td class="num">${left}</td>
        <td><input class="s_qty" data-pid="${it.product_id}" type="number" min="0" max="${left}" value="${left}" style="width:90px" ${left ? '' : 'disabled'}></td>
      </tr>`;
    }).join('');
    openModal(`<div class="section-title">订单发货 ${esc(o.order_no || '')}</div>
      <div class="form-grid">
        <div class="field"><label>物流单号 *</label><input id="os_delivery" placeholder="必填"></div>
        <div class="field"><label>承运商</label><input id="os_carrier" placeholder="如 顺丰 / 德邦"></div>
        <div class="field full"><label>备注</label><input id="os_note"></div>
      </div>
      <div class="flex mt8"><label><input id="os_partial" type="checkbox" onchange="orderShipPartial(this)"> 分批发货（只发下面填写的数量）</label>
        <span class="spacer"></span><span class="muted">不勾选则整单全部发出</span></div>
      <div class="tbl-wrap"><table class="mt8">
        <thead><tr><th>商品</th><th>订单数量</th><th>已发</th><th>待发</th><th>本次发货</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5"><div class="empty">无明细</div></td></tr>'}</tbody>
      </table></div>
      <div class="hint">分批发货累计达到订单数量后自动变为「已发货」，否则为「部分发货」。</div>
      <div class="flex mt16"><span class="spacer"></span>
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn primary" onclick="orderShipDo(${id})">确认发货</button>
      </div>`, 720);
  } catch (e) {
    toast(e.message);
  }
}

function orderShipPartial(cb) {
  document.querySelectorAll('.s_qty').forEach(inp => {
    if (!cb.checked) inp.value = inp.max || 0;
    inp.disabled = !cb.checked || Number(inp.max) === 0;
  });
}

async function orderShipDo(id) {
  try {
    const delivery_no = ordVal('os_delivery');
    if (!delivery_no) return toast('请填写物流单号');
    const body = { delivery_no, carrier: ordVal('os_carrier'), note: ordVal('os_note') };
    if (document.getElementById('os_partial') && document.getElementById('os_partial').checked) {
      const items = [];
      document.querySelectorAll('.s_qty').forEach(inp => {
        const q = Number(inp.value) || 0;
        if (q > 0) items.push({ product_id: Number(inp.dataset.pid), qty: q });
      });
      if (!items.length) return toast('请填写本次发货数量');
      body.items = items;
    }
    await api('/orders/' + id + '/ship', { method: 'POST', body });
    toast('已发货');
    closeModal();
    ordReload();
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 签收 / 取消 / 删除 ----------
async function orderSign(id) {
  if (!confirm('确认该订单客户已签收？')) return;
  try {
    await api('/orders/' + id + '/sign', { method: 'POST', body: {} });
    toast('已签收');
    ordReload();
  } catch (e) {
    toast(e.message);
  }
}

function orderCancel(id) {
  openModal(`<div class="section-title">取消订单</div>
    <div class="field"><label>取消原因</label><textarea id="oc_reason" rows="3" placeholder="请填写取消原因"></textarea></div>
    <div class="hint">取消后订单不可恢复，涉及授信占用会自动释放。</div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">返回</button>
      <button class="btn primary" onclick="orderCancelDo(${id})">确认取消</button>
    </div>`, 480);
}

async function orderCancelDo(id) {
  try {
    await api('/orders/' + id + '/cancel', { method: 'POST', body: { reason: ordVal('oc_reason') } });
    toast('已取消');
    closeModal();
    ordReload();
  } catch (e) {
    toast(e.message);
  }
}

async function orderDel(id) {
  if (!confirm('确定删除该待审核订单？')) return;
  try {
    await api('/orders/' + id, { method: 'DELETE' });
    toast('已删除');
    ordReload();
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 改单 ----------
function orderEditRow(it) {
  return `<tr class="e_row">
    <td><select class="e_prod" onchange="orderEditPick(this)" style="min-width:180px">${orderProdOptions(it.price !== undefined ? it.product_id : '')}</select></td>
    <td><input class="e_qty" type="number" min="0" value="${it.qty != null ? it.qty : 1}" style="width:80px"></td>
    <td><input class="e_gift" type="number" min="0" value="${it.gift || 0}" style="width:80px"></td>
    <td><input class="e_price" type="number" step="0.01" value="${it.price != null ? it.price : ''}" data-orig="${it.price != null ? it.price : ''}" style="width:100px"></td>
    <td><input class="e_remark" value="${esc(it.remark || '')}"></td>
    <td><span class="link danger" onclick="this.closest('tr').remove()">删除</span></td>
  </tr>`;
}

function orderEditPick(sel) {
  const tr = sel.closest('tr');
  const p = orderProdById(sel.value);
  if (!p) return;
  const priceEl = tr.querySelector('.e_price');
  priceEl.value = p.dist_price != null ? p.dist_price : '';
  priceEl.dataset.orig = priceEl.value;
}

async function orderEdit(id) {
  try {
    if (!ORDER_PRODUCTS.length) ORDER_PRODUCTS = await api('/products');
    const o = await api('/orders/' + id);
    const items = o.items || [];
    openModal(`<div class="section-title">改单 ${esc(o.order_no || '')}</div>
      <div class="hint">修改商品、数量或单价后保存；只有手动改过的单价才会按「手工改价」记录。库存与授信会按差额自动调整。</div>
      <div class="tbl-wrap"><table class="mt8">
        <thead><tr><th>商品</th><th>数量</th><th>赠品</th><th>单价</th><th>备注</th><th></th></tr></thead>
        <tbody id="oe_rows">${items.map(orderEditRow).join('')}</tbody>
      </table></div>
      <div class="mt8"><button class="btn" onclick="orderEditAdd()">+ 添加商品</button></div>
      <div class="field mt8"><label>整单备注</label><input id="oe_remark" value="${esc(o.remark || '')}"></div>
      <div class="flex mt16"><span class="spacer"></span>
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn primary" onclick="orderEditSave(${id})">保存</button>
      </div>`, 880);
  } catch (e) {
    toast(e.message);
  }
}

function orderEditAdd() {
  const body = document.getElementById('oe_rows');
  if (!body) return;
  body.insertAdjacentHTML('beforeend', orderEditRow({ qty: 1, gift: 0, price: '' }));
}

async function orderEditSave(id) {
  try {
    const items = [];
    document.querySelectorAll('#oe_rows tr.e_row').forEach(tr => {
      const pid = Number(tr.querySelector('.e_prod').value);
      if (!pid) return;
      const qty = Number(tr.querySelector('.e_qty').value) || 0;
      if (!(qty > 0)) return;
      const priceEl = tr.querySelector('.e_price');
      const item = {
        product_id: pid,
        qty,
        gift: Number(tr.querySelector('.e_gift').value) || 0,
        remark: String(tr.querySelector('.e_remark').value || '').trim()
      };
      const pv = priceEl.value === '' ? NaN : Number(priceEl.value);
      const orig = priceEl.dataset.orig === '' || priceEl.dataset.orig == null ? NaN : Number(priceEl.dataset.orig);
      if (Number.isFinite(pv) && pv !== orig) item.price = pv;
      items.push(item);
    });
    if (!items.length) return toast('请至少保留一条有效明细');
    await api('/orders/' + id + '/items', { method: 'PUT', body: { items, remark: ordVal('oe_remark') } });
    toast('已保存改单');
    closeModal();
    ordReload();
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 付款凭证 ----------
function orderVoucher(id) {
  openModal(`<div class="section-title">上传付款凭证</div>
    <div class="hint">支持图片，大小不超过 4MB。</div>
    <input id="ov_file" type="file" accept="image/*" onchange="orderUploadVoucher(${id}, this)">
    <div id="ov_box" class="mt8"></div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">关闭</button>
    </div>`, 480);
}

function orderReadFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('未选择文件'));
    if (file.size > 4 * 1024 * 1024) return reject(new Error('图片不能超过 4MB'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

async function orderUploadVoucher(id, input) {
  try {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const data = await orderReadFile(file);
    await api('/orders/' + id + '/voucher', { method: 'POST', body: { data } });
    toast('凭证已上传');
    const box = document.getElementById('ov_box');
    if (box) box.innerHTML = `<img class="voucher-img" src="${esc(data)}" alt="付款凭证">`;
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 代下单 ----------
function orderItemCard() {
  return `<div class="item-card card" style="margin-bottom:8px">
    <div class="card-b">
      <div class="form-grid">
        <div class="field full"><label>商品</label>
          <select class="o_prod" onchange="orderPickProdSel(this)">${orderProdOptions('')}</select></div>
        <div class="field"><label>数量</label>
          <div class="flex">
            <button class="btn" onclick="orderStep(this,-1)">−</button>
            <input class="o_qty" type="number" min="1" value="1" oninput="orderQtyChange(this)" style="width:70px;text-align:center">
            <button class="btn" onclick="orderStep(this,1)">＋</button>
          </div></div>
        <div class="field"><label>赠品数量</label><input class="o_gift" type="number" min="0" value="0" oninput="orderCalc(this)"></div>
        <div class="field"><label>单价（元）</label><input class="o_price" type="number" step="0.01" oninput="orderPriceEdit(this)"></div>
        <div class="field"><label>小计</label><div class="o_amount">¥0.00</div></div>
        <div class="field"><label>单位</label><div class="u_unit muted">—</div></div>
        <div class="field full"><label>备注</label><input class="o_remark" placeholder="规格 / 包装要求"></div>
      </div>
      <div class="flex"><span class="hint o_hint"></span><span class="spacer"></span>
        <span class="link danger" onclick="this.closest('.item-card').remove();orderTotals()">删除</span></div>
    </div>
  </div>`;
}

async function orderCreate() {
  try {
    const [prods, custs] = await Promise.all([api('/products'), ordCustomerOptions()]);
    ORDER_PRODUCTS = prods || [];
    ORDER_CUSTS = custs || [];
    if (!ORDER_PRODUCTS.length) return toast('暂无产品，无法下单');
    const custOpts = ORDER_CUSTS.map(c =>
      `<option value="${c.id}">${esc(c.name || '')}${c.level ? '（' + esc(c.level) + '级）' : ''}</option>`
    ).join('');
    ORDER_CUST_PRICES = null;
    openModal(`<div class="section-title">新增订单（代下单）</div>
      <div class="form-grid">
        <div class="field"><label>客户 *</label><select id="o_cust" onchange="orderCustChange()">
          <option value="">请选择客户</option>${custOpts}</select></div>
        <div class="field"><label>发货日期</label><input id="o_ship_date" type="date" value="${today()}"></div>
        <div class="field full"><div class="hint" id="o_price_hint">请先选择客户，系统会带出专属价 / 阶梯价 / 锁价。</div></div>
      </div>
      <div class="section-title mt8">商品明细</div>
      <div id="o_items">${orderItemCard()}</div>
      <div class="mt8"><button class="btn" onclick="orderAddItem()">+ 添加商品</button></div>
      <div class="form-grid mt8">
        <div class="field full"><label>订单备注</label><input id="o_remark"></div>
        <div class="field full"><label>付款凭证（可选）</label><input id="o_voucher_file" type="file" accept="image/*"></div>
      </div>
      <div class="flex mt8"><span class="muted">合计</span> <b id="o_total" style="font-size:18px">¥0.00</b><span class="spacer"></span>
        <span class="muted">金额 = 单价 ×（数量 + 赠品）</span></div>
      <div class="flex mt16"><span class="spacer"></span>
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn primary" onclick="orderSubmit()">提交订单</button>
      </div>`, 900);
  } catch (e) {
    toast(e.message);
  }
}

function orderAddItem() {
  const box = document.getElementById('o_items');
  if (!box) return;
  box.insertAdjacentHTML('beforeend', orderItemCard());
  orderTotals();
}

function orderPickProdSel(sel) {
  const card = sel.closest('.item-card');
  if (!card) return;
  card.dataset.priceEdited = '';
  const p = orderProdById(sel.value);
  if (!p) {
    card.querySelector('.u_unit').textContent = '—';
    card.querySelector('.o_price').value = '';
    card.querySelector('.o_hint').innerHTML = '';
    orderCalc(card);
    return;
  }
  card.querySelector('.u_unit').textContent = orderUnit(p);
  orderApplyQuote(card);
}

function orderQuote(pid, qty) {
  const p = orderProdById(pid);
  const base = p && p.dist_price != null ? Number(p.dist_price) : 0;
  if (!ORDER_CUST_PRICES) return { price: base, source: '默认', unit: p ? orderUnit(p) : '' };
  const data = ORDER_CUST_PRICES;
  const todayStr = today();
  // 与服务端 pricing.quote 一致：锁价 > 专属价 > 阶梯价 > 默认价
  const lock = (data.locks || []).find(l => (!l.product_id || Number(l.product_id) === Number(pid)) &&
    (!l.start_at || String(l.start_at).slice(0, 10) <= todayStr) &&
    (!l.end_at || String(l.end_at).slice(0, 10) >= todayStr));
  if (lock) return { price: Number(lock.price), source: '锁价', unit: (p && orderUnit(p)) || '' };
  const cp = (data.prices || []).find(x => Number(x.product_id) === Number(pid) &&
    (!x.start_date || String(x.start_date).slice(0, 10) <= todayStr) &&
    (!x.end_date || String(x.end_date).slice(0, 10) >= todayStr));
  if (cp) return { price: Number(cp.price), source: '专属价', unit: (p && orderUnit(p)) || cp.unit };
  const tiers = (data.tiers || []).filter(t => (!t.product_id || Number(t.product_id) === Number(pid)) &&
    Number(t.min_qty || 0) <= Number(qty || 0))
    .sort((a, b) => Number(b.min_qty || 0) - Number(a.min_qty || 0));
  if (tiers.length) {
    const t = tiers[0];
    return { price: Number(t.price), source: t.scope === 'customer' ? '阶梯价' : '等级价', unit: (p && orderUnit(p)) || '' };
  }
  return { price: base, source: '默认', unit: p ? orderUnit(p) : '' };
}

function orderApplyQuote(card) {
  const sel = card.querySelector('.o_prod');
  const pid = Number(sel.value);
  if (!pid) return;
  const qty = Number(card.querySelector('.o_qty').value) || 0;
  const q = orderQuote(pid, qty);
  card.querySelector('.u_unit').textContent = q.unit || '—';
  if (card.dataset.priceEdited !== '1') card.querySelector('.o_price').value = q.price;
  const p = orderProdById(pid);
  card.querySelector('.o_hint').innerHTML = priceSourceTag(q.source) +
    (p && p.min_order_qty && qty < Number(p.min_order_qty) ? ` <span class="muted">起订量 ${p.min_order_qty}</span>` : '');
  orderCalc(card);
}

function orderQtyChange(el) {
  const card = el.closest('.item-card');
  if (!card) return;
  if (card.dataset.priceEdited !== '1') orderApplyQuote(card);
  else orderCalc(el);
}

function orderPriceEdit(el) {
  const card = el.closest('.item-card');
  if (card) card.dataset.priceEdited = '1';
  orderCalc(el);
}

function orderStep(btn, delta) {
  const card = btn.closest('.item-card');
  if (!card) return;
  const inp = card.querySelector('.o_qty');
  const v = Math.max(1, (Number(inp.value) || 1) + delta);
  inp.value = v;
  orderQtyChange(inp);
}

function orderCalc(el) {
  const card = el ? el.closest('.item-card') : null;
  const cards = card ? [card] : Array.from(document.querySelectorAll('#o_items .item-card'));
  cards.forEach(c => {
    const price = Number((c.querySelector('.o_price') || {}).value) || 0;
    const qty = Number((c.querySelector('.o_qty') || {}).value) || 0;
    const gift = Number((c.querySelector('.o_gift') || {}).value) || 0;
    const amt = c.querySelector('.o_amount');
    if (amt) amt.textContent = '¥' + money(price * (qty + gift));
  });
  orderTotals();
}

function orderTotals() {
  let sum = 0;
  document.querySelectorAll('#o_items .item-card').forEach(c => {
    const price = Number((c.querySelector('.o_price') || {}).value) || 0;
    const qty = Number((c.querySelector('.o_qty') || {}).value) || 0;
    const gift = Number((c.querySelector('.o_gift') || {}).value) || 0;
    sum += price * (qty + gift);
  });
  const total = document.getElementById('o_total');
  if (total) total.textContent = '¥' + money(sum);
}

async function orderCustChange() {
  const cid = Number(ordVal('o_cust'));
  ORDER_CUST_PRICES = null;
  const hint = document.getElementById('o_price_hint');
  if (!cid) {
    if (hint) hint.textContent = '请先选择客户，系统会带出专属价 / 阶梯价 / 锁价。';
    return;
  }
  try {
    ORDER_CUST_PRICES = await api('/pricing/customer/' + cid);
    const c = (ORDER_CUST_PRICES && ORDER_CUST_PRICES.customer) || {};
    const cu = ORDER_CUSTS.find(x => Number(x.id) === cid) || {};
    if (hint) {
      hint.innerHTML = `等级 <b>${esc(c.level || cu.level || '—')}</b> · 结算 <b>${esc(c.settle_mode || cu.settle_mode || '现款')}</b>` +
        (cu.order_locked ? ' <span class="tag crit">该客户已锁单</span>' : '') +
        '；单价可手工修改（仅员工生效）。';
    }
  } catch (e) {
    toast(e.message);
    if (hint) hint.textContent = '价格加载失败，暂按产品默认价显示。';
  }
  document.querySelectorAll('#o_items .item-card').forEach(c => {
    c.dataset.priceEdited = '';
    orderApplyQuote(c);
  });
}

async function orderSubmit() {
  try {
    const cid = Number(ordVal('o_cust'));
    if (!cid) return toast('请选择客户');
    const items = [];
    document.querySelectorAll('#o_items .item-card').forEach(card => {
      const pid = Number((card.querySelector('.o_prod') || {}).value);
      if (!pid) return;
      const qty = Number((card.querySelector('.o_qty') || {}).value) || 0;
      if (!(qty > 0)) return;
      const item = {
        product_id: pid,
        qty,
        gift: Number((card.querySelector('.o_gift') || {}).value) || 0,
        unit: (card.querySelector('.u_unit') || {}).textContent || '',
        remark: String((card.querySelector('.o_remark') || {}).value || '').trim()
      };
      if (card.dataset.priceEdited === '1') {
        const pv = Number((card.querySelector('.o_price') || {}).value);
        if (Number.isFinite(pv)) item.manual_price = pv;
      }
      items.push(item);
    });
    if (!items.length) return toast('请至少添加一条有效商品');
    const body = {
      customer_id: cid,
      ship_date: ordVal('o_ship_date') || today(),
      remark: ordVal('o_remark'),
      items
    };
    const fileInput = document.getElementById('o_voucher_file');
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (file) body.pay_voucher = await orderReadFile(file);
    await api('/orders', { method: 'POST', body });
    toast('订单已提交');
    closeModal();
    go('order');
  } catch (e) {
    toast(e.message);
  }
}
