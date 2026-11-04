// 返利：政策 / 台账 / 计算 / 兑现
let REBATE_POLICIES = [];
let REBATE_ROWS = [];
let REBATE_CUSTS = [];
let REBATE_CID = '';
let REBATE_PERIOD = '';
let REBATE_STATUS = '';
let REBATE_CALC = null;

const REBATE_CYCLES = ['季度', '年度', '时段'];
const REBATE_REWARDS = ['抵货款', '返货', '返现金'];

function rebateVal(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}

async function rebateCustomerOptions() {
  try {
    const r = await api('/customers/options');
    return Array.isArray(r) ? r : (r.items || []);
  } catch (e) {
    const r = await api('/customers');
    return Array.isArray(r) ? r : (r.items || []);
  }
}

function rebateStatusBadge(s) {
  const v = String(s || '');
  if (v === '待兑现') return '<span class="tag warn">待兑现</span>';
  if (v === '已兑现' || v === '已抵扣') return '<span class="tag good">' + esc(v) + '</span>';
  if (v === '启用') return '<span class="tag good">启用</span>';
  if (v === '停用') return '<span class="tag">停用</span>';
  return statusTag(v);
}

function rebateTiers(p) {
  let t = p && p.tiers;
  if (typeof t === 'string') {
    try { t = JSON.parse(t); } catch (e) { t = []; }
  }
  return Array.isArray(t) ? t : [];
}

function rebateTierSummary(p) {
  const ts = rebateTiers(p);
  if (!ts.length) return '—';
  return ts.map(t => `${t.min != null ? t.min : 0}~${t.max == null ? '∞' : t.max}：${(Number(t.rate) * 100).toFixed(2)}%`).join('；');
}

function rebatePolicyRows() {
  const rows = REBATE_POLICIES.map(p => `<tr>
    <td>${esc(p.name || '')}</td>
    <td>${esc(p.cycle || '')}</td>
    <td>${esc(p.period || '')}</td>
    <td>${esc(p.basis === 'amount' ? '金额' : '数量')}</td>
    <td>${esc(p.rebate_group || '')}</td>
    <td style="max-width:280px">${esc(rebateTierSummary(p))}</td>
    <td>${esc(p.reward_type || '')}</td>
    <td>${rebateStatusBadge(p.status || '启用')}</td>
    <td class="row-actions">
      <span class="link" onclick="rebatePolicyForm(${p.id})">编辑</span>
      <span class="link danger" onclick="rebatePolicyDel(${p.id})">删除</span>
    </td>
  </tr>`).join('');
  return rows || '<tr><td colspan="9"><div class="empty">还没有返利政策</div></td></tr>';
}

function rebateTierRow(t) {
  return `<tr class="rt_row">
    <td><input class="rt_min" type="number" step="0.01" value="${t && t.min != null ? t.min : 0}" style="width:110px"></td>
    <td><input class="rt_max" type="number" step="0.01" value="${t && t.max != null ? t.max : ''}" placeholder="不填=不限" style="width:110px"></td>
    <td><input class="rt_rate" type="number" step="0.01" value="${t && t.rate != null ? (Number(t.rate) * 100).toFixed(2) : ''}" style="width:100px"> %</td>
    <td><span class="link danger" onclick="this.closest('tr').remove()">删除</span></td>
  </tr>`;
}

function rebatePolicyForm(id) {
  const p = id ? REBATE_POLICIES.find(x => Number(x.id) === Number(id)) : null;
  const ts = p ? rebateTiers(p) : [];
  const tierRows = (ts.length ? ts : [{ min: 0, max: null, rate: 0 }]).map(rebateTierRow).join('');
  const cycleOpts = REBATE_CYCLES.map(c => `<option value="${c}" ${p && p.cycle === c ? 'selected' : ''}>${c}</option>`).join('');
  const rewardOpts = REBATE_REWARDS.map(c => `<option value="${c}" ${p && p.reward_type === c ? 'selected' : ''}>${c}</option>`).join('');
  const statusOpts = ['启用', '停用'].map(s => `<option value="${s}" ${p && (p.status || '启用') === s ? 'selected' : ''}>${s}</option>`).join('');
  openModal(`<div class="section-title">${p ? '编辑' : '新增'}返利政策</div>
    <div class="form-grid">
      <div class="field"><label>政策名称</label><input id="rb_name" value="${p ? esc(p.name || '') : ''}"></div>
      <div class="field"><label>周期</label><select id="rb_cycle">${cycleOpts}</select></div>
      <div class="field"><label>期间</label><input id="rb_period" placeholder="2025Q1 / 2025 / 2025-01" value="${p ? esc(p.period || '') : ''}"></div>
      <div class="field"><label>基数</label>
        <select id="rb_basis"><option value="qty" ${!p || p.basis !== 'amount' ? 'selected' : ''}>数量 qty</option><option value="amount" ${p && p.basis === 'amount' ? 'selected' : ''}>金额 amount</option></select>
      </div>
      <div class="field"><label>返利分组</label><input id="rb_group" placeholder="如 经销商A组" value="${p ? esc(p.rebate_group || '') : ''}"></div>
      <div class="field"><label>兑现方式</label><select id="rb_reward">${rewardOpts}</select></div>
      <div class="field"><label>状态</label><select id="rb_status">${statusOpts}</select></div>
    </div>
    <div class="section-title mt16">返利阶梯</div>
    <div class="hint mb8">按基数落在 [min, max] 区间取对应返利率，多档时取满足条件且下限最高的一档。</div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>下限 min</th><th>上限 max</th><th>返利率</th><th></th></tr></thead>
      <tbody id="rb_tiers">${tierRows}</tbody>
    </table></div>
    <div class="mt8"><button class="btn" onclick="document.getElementById('rb_tiers').insertAdjacentHTML('beforeend', rebateTierRowHTML())">+ 增加一档</button></div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="rebatePolicySave(${p ? p.id : 0})">保存</button>
    </div>`, 820);
}

function rebateTierRowHTML() {
  return rebateTierRow({ min: 0, max: null, rate: 0 });
}

function rebateReadTiers() {
  const list = [];
  document.querySelectorAll('#rb_tiers tr.rt_row').forEach(tr => {
    const min = Number(tr.querySelector('.rt_min').value);
    const maxRaw = tr.querySelector('.rt_max').value;
    const ratePct = Number(tr.querySelector('.rt_rate').value);
    if (!Number.isFinite(min) || !Number.isFinite(ratePct) || ratePct <= 0) return;
    list.push({ min, max: String(maxRaw).trim() === '' ? null : Number(maxRaw), rate: ratePct / 100 });
  });
  return list;
}

async function rebatePolicySave(id) {
  try {
    const name = rebateVal('rb_name');
    const period = rebateVal('rb_period');
    const tiers = rebateReadTiers();
    if (!name) return toast('请填写政策名称');
    if (!period) return toast('请填写期间');
    if (!tiers.length) return toast('至少配置一档有效返利率');
    const body = {
      name,
      cycle: rebateVal('rb_cycle'),
      period,
      basis: rebateVal('rb_basis') || 'qty',
      rebate_group: rebateVal('rb_group'),
      tiers,
      reward_type: rebateVal('rb_reward') || '抵货款',
      status: rebateVal('rb_status') || '启用'
    };
    await api('/rebates/policies' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
    toast('已保存');
    closeModal();
    go('rebate');
  } catch (e) {
    toast(e.message);
  }
}

async function rebatePolicyDel(id) {
  if (!confirm('确定删除该返利政策？已产生台账的政策建议改为停用。')) return;
  try {
    await api('/rebates/policies/' + id, { method: 'DELETE' });
    toast('已删除');
    go('rebate');
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 台账 ----------
function rebateLedgerQuery() {
  const p = new URLSearchParams();
  if (REBATE_CID) p.set('customer_id', REBATE_CID);
  if (REBATE_PERIOD) p.set('period', REBATE_PERIOD);
  if (REBATE_STATUS) p.set('status', REBATE_STATUS);
  return p.toString();
}

function rebateLedgerRows() {
  const rows = REBATE_ROWS.map(r => `<tr>
    <td>${esc(r.customer_name || '')}</td>
    <td>${esc(r.policy_name || '')}</td>
    <td>${esc(r.period || '')}</td>
    <td class="num">${Number(r.base_value || 0).toLocaleString()}</td>
    <td class="num"><b>¥${money(r.rebate_amount)}</b></td>
    <td>${rebateStatusBadge(r.status)}</td>
    <td>${esc(r.reward_type || '')}</td>
    <td>${esc(r.note || '')}</td>
    <td class="row-actions">
      ${String(r.status || '') === '待兑现' ? `<span class="link" onclick="rebateSettle(${r.id})">兑现</span>` : ''}
      ${r.settled_at ? `<span class="muted">${esc(String(r.settled_at).slice(0, 10))}</span>` : ''}
    </td>
  </tr>`).join('');
  return rows || '<tr><td colspan="9"><div class="empty">没有返利台账记录</div></td></tr>';
}

async function rebateReloadLedger() {
  try {
    const r = await api('/rebates/ledger?' + rebateLedgerQuery());
    REBATE_ROWS = r.items || (Array.isArray(r) ? r : []);
    const body = document.getElementById('rbLedgerBody');
    if (body) body.innerHTML = rebateLedgerRows();
    const sum = document.getElementById('rbLedgerSum');
    if (sum) sum.textContent = `共 ${REBATE_ROWS.length} 条，合计 ¥${money(REBATE_ROWS.reduce((a, x) => a + Number(x.rebate_amount || 0), 0))}`;
  } catch (e) {
    toast(e.message);
  }
}

function rebateLedgerFilter() {
  REBATE_CID = rebateVal('rb_f_cust');
  REBATE_PERIOD = rebateVal('rb_f_period');
  REBATE_STATUS = rebateVal('rb_f_status');
  rebateReloadLedger();
}

function rebateSettle(id) {
  const r = REBATE_ROWS.find(x => Number(x.id) === Number(id));
  if (!r) return;
  openModal(`<div class="section-title">兑现返利</div>
    <div class="kv mb8">
      <div><span class="muted">客户</span> ${esc(r.customer_name || '')}</div>
      <div><span class="muted">政策</span> ${esc(r.policy_name || '')}</div>
      <div><span class="muted">期间</span> ${esc(r.period || '')}</div>
      <div><span class="muted">返利金额</span> <b>¥${money(r.rebate_amount)}</b></div>
    </div>
    <div class="form-grid">
      <div class="field"><label>兑现方式</label>
        <select id="st_mode"><option value="抵货款">抵货款</option><option value="抵货">抵货</option></select>
      </div>
      <div class="field full"><label>备注</label><input id="st_remark" placeholder="如：冲抵 3 月货款"></div>
    </div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="rebateSettleDo(${id})">确认兑现</button>
    </div>`, 520);
}

async function rebateSettleDo(id) {
  try {
    await api('/rebates/settle/' + id, {
      method: 'POST',
      body: { mode: rebateVal('st_mode') || '抵货款', remark: rebateVal('st_remark') }
    });
    toast('已兑现');
    closeModal();
    rebateReloadLedger();
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 计算 ----------
function rebateCalcHTML() {
  if (!REBATE_CALC) return '<div class="empty">选择期间后点击「开始计算」，计算会按政策生成待兑现台账</div>';
  const d = REBATE_CALC;
  const rows = (d.details || []).map(x => x.skipped
    ? `<tr><td>${esc(x.customer_name || '')}</td><td>${esc(x.policy_name || '')}</td><td class="num">—</td><td class="num">—</td><td class="muted">${esc(x.skipped)}</td></tr>`
    : `<tr><td>${esc(x.customer_name || '')}</td><td>${esc(x.policy_name || '')}</td><td class="num">${Number(x.base_value || 0).toLocaleString()}</td><td class="num">¥${money(x.rebate_amount)}</td><td><span class="tag good">已生成</span></td></tr>`
  ).join('');
  return `<div class="flex mb8"><b>${esc(d.period || '')}</b><span class="muted">共生成 ${d.count || 0} 条</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>客户</th><th>政策</th><th>基数</th><th>返利金额</th><th>结果</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5"><div class="empty">没有命中政策</div></td></tr>'}</tbody>
    </table></div>`;
}

async function rebateCalcRun() {
  try {
    const period = rebateVal('rb_calc_period');
    if (!period) return toast('请选择期间');
    const cid = Number(rebateVal('rb_calc_cust'));
    const body = { period };
    if (cid) body.customer_id = cid;
    const r = await api('/rebates/calc', { method: 'POST', body });
    REBATE_CALC = r;
    toast(`已计算，生成 ${r.count || 0} 条`);
    const box = document.getElementById('rbCalcBox');
    if (box) box.innerHTML = rebateCalcHTML();
    rebateReloadLedger();
  } catch (e) {
    toast(e.message);
  }
}

function rebateShow(which) {
  ['policy', 'ledger', 'calc'].forEach(k => {
    const pane = document.getElementById('rbPane_' + k);
    if (pane) pane.classList.toggle('on', k === which);
  });
  const fab = document.querySelector('.fab.fab-rebate');
  if (fab) fab.style.display = which === 'policy' ? '' : 'none';
}

// ---------- 页面 ----------
PAGES_MAP['rebate'] = async () => {
  if (!REBATE_PERIOD) REBATE_PERIOD = '';
  try {
    const [policies, custs, ld] = await Promise.all([
      api('/rebates/policies'),
      rebateCustomerOptions(),
      api('/rebates/ledger?' + rebateLedgerQuery())
    ]);
    REBATE_POLICIES = Array.isArray(policies) ? policies : (policies.items || []);
    REBATE_CUSTS = custs || [];
    REBATE_ROWS = ld.items || (Array.isArray(ld) ? ld : []);
  } catch (e) {
    toast(e.message);
  }
  const custOpts = REBATE_CUSTS.map(c =>
    `<option value="${c.id}" ${String(REBATE_CID) === String(c.id) ? 'selected' : ''}>${esc(c.name || '')}</option>`
  ).join('');
  return `<div class="card">
    <div class="card-h">返利管理</div>
    <div class="card-b">
      <div class="tabs">
        <div class="tab active" onclick="tab(this);rebateShow('policy')">政策</div>
        <div class="tab" onclick="tab(this);rebateShow('ledger')">台账</div>
        <div class="tab" onclick="tab(this);rebateShow('calc')">计算</div>
      </div>

      <div class="tabpane on" id="rbPane_policy">
        <div class="flex mb8"><span class="muted">返利政策按周期与阶梯计算，生成的台账在「台账」页兑现。</span><span class="spacer"></span>
          <button class="btn primary hide-m" onclick="rebatePolicyForm(0)">新增政策</button></div><button class="fab fab-rebate" title="新增返利政策" onclick="rebatePolicyForm(0)">＋</button>
        <div style="overflow-x:auto"><table>
          <thead><tr><th>名称</th><th>周期</th><th>期间</th><th>基数</th><th>分组</th><th>阶梯</th><th>兑现方式</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>${rebatePolicyRows()}</tbody>
        </table></div>
      </div>

      <div class="tabpane" id="rbPane_ledger">
        <div class="filters" style="flex-wrap:wrap;gap:8px">
          <select id="rb_f_cust" onchange="rebateLedgerFilter()"><option value="">全部客户</option>${custOpts}</select>
          <input id="rb_f_period" placeholder="期间，如 2025Q1" value="${esc(REBATE_PERIOD)}" onchange="rebateLedgerFilter()">
          <select id="rb_f_status" onchange="rebateLedgerFilter()">
            <option value="">全部状态</option>
            <option value="待兑现" ${REBATE_STATUS === '待兑现' ? 'selected' : ''}>待兑现</option>
            <option value="已兑现" ${REBATE_STATUS === '已兑现' ? 'selected' : ''}>已兑现</option>
            <option value="已抵扣" ${REBATE_STATUS === '已抵扣' ? 'selected' : ''}>已抵扣</option>
          </select>
          <span class="spacer"></span>
          <span class="muted" id="rbLedgerSum">共 ${REBATE_ROWS.length} 条</span>
        </div>
        <div style="overflow-x:auto"><table>
          <thead><tr><th>客户</th><th>政策</th><th>期间</th><th>达成基数</th><th>返利金额</th><th>状态</th><th>兑现方式</th><th>备注</th><th>操作</th></tr></thead>
          <tbody id="rbLedgerBody">${rebateLedgerRows()}</tbody>
        </table></div>
      </div>

      <div class="tabpane" id="rbPane_calc">
        <div class="filters" style="flex-wrap:wrap;gap:8px">
          <input id="rb_calc_period" placeholder="期间，如 2025Q1" value="${esc(today().slice(0, 7))}">
          <select id="rb_calc_cust"><option value="">全部客户</option>${custOpts}</select>
          <button class="btn primary" onclick="rebateCalcRun()">开始计算</button>
        </div>
        <div class="hint mb8">计算会按政策为期间内达成客户生成「待兑现」台账；已兑现的不会重复生成。</div>
        <div id="rbCalcBox">${rebateCalcHTML()}</div>
      </div>
    </div>
  </div>`;
};
