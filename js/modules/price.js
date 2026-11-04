// 价格体系：客户专属价 / 阶梯价 / 锁价
let PRICE_CID = null;
let PRICE_CUSTS = [];
let PRICE_PRODS = [];
let PRICE_CUST_DATA = null;
let PRICE_TIERS = [];
let PRICE_LOCKS = [];
let PRICE_TIER_EDIT = 0;
let PRICE_LOCK_EDIT = 0;
const PRICE_LEVELS = ['A', 'B', 'C'];

function priceVal(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}

function priceNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function priceDate(v) {
  return v ? String(v).slice(0, 10) : '—';
}

function priceProdName(pid) {
  if (!pid) return '全部产品';
  const p = PRICE_PRODS.find(x => Number(x.id) === Number(pid));
  return p ? (p.name || p.sku || ('#' + pid)) : ('#' + pid);
}

function priceCustName(cid) {
  if (!cid) return '全部客户';
  const c = PRICE_CUSTS.find(x => Number(x.id) === Number(cid));
  return c ? c.name : ('#' + cid);
}

function priceProdOptions(sel, allLabel) {
  const head = allLabel === false ? '<option value="">请选择产品</option>' : '<option value="">' + (allLabel || '全部产品') + '</option>';
  return head + PRICE_PRODS.map(p =>
    `<option value="${p.id}" ${Number(sel) === Number(p.id) ? 'selected' : ''}>${esc(p.name || '')}${p.sku ? '（' + esc(p.sku) + '）' : ''}</option>`
  ).join('');
}

function priceCustOptions(sel) {
  return '<option value="">全部客户</option>' + PRICE_CUSTS.map(c =>
    `<option value="${c.id}" ${Number(sel) === Number(c.id) ? 'selected' : ''}>${esc(c.name || '')}</option>`
  ).join('');
}

async function priceCustomerOptions() {
  try {
    const r = await api('/customers/options');
    return Array.isArray(r) ? r : (r.items || []);
  } catch (e) {
    const r = await api('/customers');
    return Array.isArray(r) ? r : (r.items || []);
  }
}

function priceLevelOptions(sel) {
  return '<option value="">不限等级</option>' + PRICE_LEVELS.map(l =>
    `<option value="${l}" ${String(sel || '') === l ? 'selected' : ''}>${l} 级</option>`
  ).join('');
}

// ---------- 客户专属价面板 ----------
function priceCustPanelHTML() {
  if (!PRICE_CUST_DATA) {
    return '<div class="empty">请选择客户，查看该客户的专属价与可用阶梯/锁价</div>';
  }
  const c = PRICE_CUST_DATA.customer || {};
  const prices = PRICE_CUST_DATA.prices || [];
  const tiers = PRICE_CUST_DATA.tiers || [];
  const locks = PRICE_CUST_DATA.locks || [];
  const rows = PRICE_PRODS.map(p => {
    const cp = prices.find(x => Number(x.product_id) === Number(p.id));
    const applicableTiers = tiers.filter(t => !t.product_id || Number(t.product_id) === Number(p.id));
    const lock = locks.find(l => !l.product_id || Number(l.product_id) === Number(p.id));
    const tierTxt = applicableTiers.slice(0, 4).map(t => `≥${t.min_qty} ¥${money(t.price)}`).join('；') || '—';
    return `<tr data-name="${esc((p.name || '') + ' ' + (p.sku || ''))}">
      <td>${esc(p.name || '')}</td>
      <td>${esc(p.sku || '')}</td>
      <td class="num">¥${money(p.dist_price)}</td>
      <td class="num">${cp ? '<b>¥' + money(cp.price) + '</b>' : '<span class="muted">—</span>'}</td>
      <td>${lock ? '<span class="tag blue">锁价 ¥' + money(lock.price) + '</span>' : esc(tierTxt)}</td>
      <td>${cp ? priceDate(cp.start_date) + ' ~ ' + priceDate(cp.end_date) : '—'}</td>
      <td class="row-actions">
        <span class="link" onclick="priceSetPrice(${p.id})">${cp ? '改专属价' : '设专属价'}</span>
        ${cp ? `<span class="link danger" onclick="priceDelPrice(${p.id})">删除</span>` : ''}
      </td>
    </tr>`;
  }).join('');
  return `<div class="flex mb8 price-hd" style="flex-wrap:wrap;gap:8px">
      <b>${esc(c.name || '')}</b>
      <span class="tag blue">等级 ${esc(c.level || '—')}</span>
      <span class="tag">${esc(c.settle_mode || '现款')}</span>
      <span class="spacer"></span>
      <input class="price-filter" placeholder="筛选产品名称 / 编码" oninput="priceFilterProd(this)" />
      <button class="btn" onclick="xlOpen('price')">导入专属价</button>
    </div>
    <div class="kpi-note price-sum">专属价 ${prices.length} 条 · 适用阶梯 ${tiers.length} 条 · 生效锁价 ${locks.length} 条</div>
    <div class="tbl-wrap"><table id="priceCustTbl">
      <thead><tr><th>产品</th><th>编码</th><th>默认价</th><th>专属价</th><th>阶梯/锁价</th><th>专属价生效期</th><th>操作</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7"><div class="empty">暂无产品</div></td></tr>'}</tbody>
    </table></div>`;
}

function priceFilterProd(input) {
  const kw = String(input.value || '').trim().toLowerCase();
  document.querySelectorAll('#priceCustTbl tbody tr').forEach(tr => {
    tr.style.display = !kw || String(tr.dataset.name || '').toLowerCase().indexOf(kw) >= 0 ? '' : 'none';
  });
}

function priceSetPrice(pid) {
  const p = PRICE_PRODS.find(x => Number(x.id) === Number(pid));
  if (!p) return;
  const cp = ((PRICE_CUST_DATA && PRICE_CUST_DATA.prices) || []).find(x => Number(x.product_id) === Number(pid));
  openModal(`<div class="section-title">${cp ? '修改' : '设置'}客户专属价</div>
    <div class="hint mb8">${esc(p.name || '')} · 默认价 ¥${money(p.dist_price)}</div>
    <div class="form-grid">
      <div class="field"><label>专属价（元）</label><input id="pp_price" type="number" step="0.01" min="0" value="${cp && cp.price !== null && cp.price !== undefined ? cp.price : (p.dist_price || '')}"></div>
      <div class="field"><label>开始日期</label><input id="pp_start" type="date" value="${cp ? priceDate(cp.start_date).replace('—', '') : ''}"></div>
      <div class="field"><label>结束日期</label><input id="pp_end" type="date" value="${cp ? priceDate(cp.end_date).replace('—', '') : ''}"></div>
      <div class="field full"><label>备注</label><input id="pp_remark" value="${cp ? esc(cp.remark || '') : ''}"></div>
    </div>
    <div class="hint">日期留空表示长期有效；同一产品再次保存会覆盖原专属价。</div>
    <div class="flex mt16"><span class="spacer"></span>
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="priceSavePrice(${pid})">保存</button>
    </div>`, 520);
}

async function priceSavePrice(pid) {
  try {
    const body = {
      price: priceNum(priceVal('pp_price')),
      start_date: priceVal('pp_start') || null,
      end_date: priceVal('pp_end') || null,
      remark: priceVal('pp_remark')
    };
    if (!body.price) return toast('请填写专属价');
    await api('/pricing/customer/' + PRICE_CID + '/product/' + pid, { method: 'PUT', body });
    closeModal();
    toast('已保存');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

async function priceDelPrice(pid) {
  if (!confirm('确定删除该客户的专属价？')) return;
  try {
    await api('/pricing/customer/' + PRICE_CID + '/product/' + pid, { method: 'DELETE' });
    toast('已删除');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 阶梯价 ----------
function priceTierListHTML() {
  const scope = priceVal('tier_filter_scope');
  const rows = PRICE_TIERS.filter(t => !scope || String(t.scope) === scope).map(t => {
    const obj = t.scope === 'customer' ? ('客户 ' + esc(t.customer_name || priceCustName(t.customer_id))) : ('等级 ' + esc(t.level || '—'));
    const st = String(t.active) === 'false' || t.active === false ? '<span class="tag">停用</span>' : '<span class="tag good">启用</span>';
    return `<tr>
      <td>${t.scope === 'customer' ? '客户' : '等级'}</td>
      <td>${obj}</td>
      <td>${esc(t.product_name || priceProdName(t.product_id))}</td>
      <td class="num">${t.min_qty || 0}</td>
      <td class="num">¥${money(t.price)}</td>
      <td>${priceDate(t.start_date)} ~ ${priceDate(t.end_date)}</td>
      <td>${st}</td>
      <td class="row-actions">
        <span class="link" onclick="priceTierEdit(${t.id})">编辑</span>
        <span class="link" onclick="priceTierToggle(${t.id})">${String(t.active) === 'false' || t.active === false ? '启用' : '停用'}</span>
        <span class="link danger" onclick="priceTierDel(${t.id})">删除</span>
      </td>
    </tr>`;
  }).join('');
  return `<div style="overflow-x:auto"><table>
    <thead><tr><th>范围</th><th>对象</th><th>产品</th><th>起订量</th><th>单价</th><th>生效期</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8"><div class="empty">还没有阶梯价</div></td></tr>'}</tbody>
  </table></div>`;
}

function priceRenderTiers() {
  const box = document.getElementById('tierBox');
  if (box) box.innerHTML = priceTierListHTML();
}

function priceTierReset() {
  PRICE_TIER_EDIT = 0;
  ['tier_min', 'tier_price', 'tier_start', 'tier_end'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const scope = document.getElementById('tier_scope');
  if (scope) { scope.value = 'level'; scope.disabled = false; }
  ['tier_level', 'tier_cust', 'tier_prod'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.disabled = false; }
  });
  const hint = document.getElementById('tier_edit_hint');
  if (hint) hint.textContent = '同一产品可设多档，客户下单时取满足起订量且门槛最高的一档。';
}

function priceTierEdit(id) {
  const t = PRICE_TIERS.find(x => Number(x.id) === Number(id));
  if (!t) return;
  PRICE_TIER_EDIT = t.id;
  const set = (id2, v) => { const el = document.getElementById(id2); if (el) el.value = v == null ? '' : v; };
  set('tier_scope', t.scope || 'level');
  set('tier_level', t.level || '');
  set('tier_cust', t.customer_id || '');
  set('tier_prod', t.product_id || '');
  set('tier_min', t.min_qty || 1);
  set('tier_price', t.price || '');
  set('tier_start', priceDate(t.start_date).replace('—', ''));
  set('tier_end', priceDate(t.end_date).replace('—', ''));
  ['tier_scope', 'tier_level', 'tier_cust', 'tier_prod'].forEach(id2 => {
    const el = document.getElementById(id2);
    if (el) el.disabled = true;
  });
  const hint = document.getElementById('tier_edit_hint');
  if (hint) hint.textContent = '编辑时范围、对象与产品不可改，如需更换请删除后重建。';
  const card = document.getElementById('tierFormCard');
  if (card && card.scrollIntoView) card.scrollIntoView({ block: 'start' });
}

async function priceTierSave() {
  try {
    const body = {
      min_qty: priceNum(priceVal('tier_min')) || 1,
      price: priceNum(priceVal('tier_price')),
      start_date: priceVal('tier_start') || null,
      end_date: priceVal('tier_end') || null
    };
    if (!body.price) return toast('请填写阶梯单价');
    if (PRICE_TIER_EDIT) {
      await api('/pricing/tiers/' + PRICE_TIER_EDIT, { method: 'PUT', body });
    } else {
      const scope = priceVal('tier_scope') || 'level';
      const pid = priceNum(priceVal('tier_prod'));
      if (!pid) return toast('请选择产品');
      body.scope = scope;
      body.product_id = pid;
      if (scope === 'customer') {
        body.customer_id = priceNum(priceVal('tier_cust')) || null;
        if (!body.customer_id) return toast('请选择客户');
      } else {
        body.level = priceVal('tier_level') || null;
        if (!body.level) return toast('请选择等级');
      }
      await api('/pricing/tiers', { method: 'POST', body });
    }
    toast('已保存');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

async function priceTierToggle(id) {
  const t = PRICE_TIERS.find(x => Number(x.id) === Number(id));
  if (!t) return;
  try {
    await api('/pricing/tiers/' + id, { method: 'PUT', body: { active: !(String(t.active) === 'false' || t.active === false) } });
    toast('已更新');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

async function priceTierDel(id) {
  if (!confirm('确定删除该阶梯价？')) return;
  try {
    await api('/pricing/tiers/' + id, { method: 'DELETE' });
    toast('已删除');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 锁价 ----------
function priceLockListHTML() {
  const rows = PRICE_LOCKS.map(l => {
    let obj = '全部客户';
    if (l.scope === 'customer') obj = '客户 ' + esc(l.customer_name || priceCustName(l.customer_id));
    else if (l.scope === 'level') obj = '等级 ' + esc(l.level || '—');
    const act = String(l.active) === 'false' || l.active === false ? '<span class="tag">停用</span>' : '<span class="tag good">生效</span>';
    return `<tr>
      <td>${esc(l.scope === 'all' ? '全部' : l.scope === 'level' ? '等级' : '客户')}</td>
      <td>${obj}</td>
      <td>${esc(l.product_name || priceProdName(l.product_id))}</td>
      <td class="num">¥${money(l.price)}</td>
      <td>${l.start_at ? String(l.start_at).slice(0, 16).replace('T', ' ') : '—'} ~ ${l.end_at ? String(l.end_at).slice(0, 16).replace('T', ' ') : '—'}</td>
      <td>${esc(l.note || '')}</td>
      <td>${act}</td>
      <td class="row-actions">
        <span class="link" onclick="priceLockEdit(${l.id})">编辑</span>
        <span class="link" onclick="priceLockToggle(${l.id})">${String(l.active) === 'false' || l.active === false ? '启用' : '停用'}</span>
        <span class="link danger" onclick="priceLockDel(${l.id})">删除</span>
      </td>
    </tr>`;
  }).join('');
  return `<div style="overflow-x:auto"><table>
    <thead><tr><th>范围</th><th>对象</th><th>产品</th><th>锁价</th><th>起止时间</th><th>备注</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8"><div class="empty">还没有锁价记录</div></td></tr>'}</tbody>
  </table></div>`;
}

function priceRenderLocks() {
  const box = document.getElementById('lockBox');
  if (box) box.innerHTML = priceLockListHTML();
}

function priceLockReset() {
  PRICE_LOCK_EDIT = 0;
  ['lock_price', 'lock_start', 'lock_end', 'lock_note'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  ['lock_scope', 'lock_level', 'lock_cust', 'lock_prod'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = false;
  });
  const hint = document.getElementById('lock_edit_hint');
  if (hint) hint.textContent = '锁价优先级高于客户专属价与阶梯价；范围为全部时对所有客户生效。';
}

function priceLockEdit(id) {
  const l = PRICE_LOCKS.find(x => Number(x.id) === Number(id));
  if (!l) return;
  PRICE_LOCK_EDIT = l.id;
  const set = (id2, v) => { const el = document.getElementById(id2); if (el) el.value = v == null ? '' : v; };
  set('lock_scope', l.scope || 'all');
  set('lock_level', l.level || '');
  set('lock_cust', l.customer_id || '');
  set('lock_prod', l.product_id || '');
  set('lock_price', l.price || '');
  set('lock_start', l.start_at ? String(l.start_at).slice(0, 16) : '');
  set('lock_end', l.end_at ? String(l.end_at).slice(0, 16) : '');
  set('lock_note', l.note || '');
  ['lock_scope', 'lock_level', 'lock_cust', 'lock_prod'].forEach(id2 => {
    const el = document.getElementById(id2);
    if (el) el.disabled = true;
  });
  const hint = document.getElementById('lock_edit_hint');
  if (hint) hint.textContent = '编辑时范围、对象与产品不可改；可调整锁价、结束时间、备注。';
}

async function priceLockSave() {
  try {
    const price = priceNum(priceVal('lock_price'));
    if (!price) return toast('请填写锁价');
    if (PRICE_LOCK_EDIT) {
      await api('/pricing/locks/' + PRICE_LOCK_EDIT, {
        method: 'PUT',
        body: { price, end_at: priceVal('lock_end') || null, note: priceVal('lock_note') }
      });
    } else {
      const scope = priceVal('lock_scope') || 'all';
      const pid = priceNum(priceVal('lock_prod'));
      if (!pid) return toast('请选择产品');
      const body = {
        scope,
        product_id: pid,
        price,
        start_at: priceVal('lock_start') || null,
        end_at: priceVal('lock_end') || null,
        note: priceVal('lock_note')
      };
      if (scope === 'customer') {
        body.customer_id = priceNum(priceVal('lock_cust')) || null;
        if (!body.customer_id) return toast('请选择客户');
      } else if (scope === 'level') {
        body.level = priceVal('lock_level') || null;
        if (!body.level) return toast('请选择等级');
      }
      await api('/pricing/locks', { method: 'POST', body });
    }
    toast('已保存');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

async function priceLockToggle(id) {
  const l = PRICE_LOCKS.find(x => Number(x.id) === Number(id));
  if (!l) return;
  try {
    await api('/pricing/locks/' + id, { method: 'PUT', body: { active: !(String(l.active) === 'false' || l.active === false) } });
    toast('已更新');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

async function priceLockDel(id) {
  if (!confirm('确定删除该锁价？')) return;
  try {
    await api('/pricing/locks/' + id, { method: 'DELETE' });
    toast('已删除');
    go('price', PRICE_CID);
  } catch (e) {
    toast(e.message);
  }
}

// ---------- 页面 ----------
PAGES_MAP['price'] = async (arg) => {
  const want = Number(arg) || PRICE_CID || null;
  try {
    const [prods, custs, tiers, locks] = await Promise.all([
      api('/products'),
      priceCustomerOptions(),
      api('/pricing/tiers'),
      api('/pricing/locks')
    ]);
    PRICE_PRODS = prods || [];
    PRICE_CUSTS = custs || [];
    PRICE_TIERS = tiers || [];
    PRICE_LOCKS = locks || [];
    PRICE_CID = want;
    if (!PRICE_CID && PRICE_CUSTS.length) PRICE_CID = PRICE_CUSTS[0].id;
    PRICE_CUST_DATA = null;
    if (PRICE_CID) {
      try { PRICE_CUST_DATA = await api('/pricing/customer/' + PRICE_CID); }
      catch (e) { toast(e.message); }
    }
  } catch (e) {
    toast(e.message);
  }
  PRICE_TIER_EDIT = 0;
  PRICE_LOCK_EDIT = 0;
  const custOpts = PRICE_CUSTS.map(c =>
    `<option value="${c.id}" ${Number(PRICE_CID) === Number(c.id) ? 'selected' : ''}>${esc(c.name || '')}${c.level ? '（' + esc(c.level) + '级）' : ''}</option>`
  ).join('');
  return `<div class="card">
    <div class="card-h">价格体系 <span class="muted" style="font-weight:400">客户专属价 · 阶梯价 · 锁价</span></div>
    <div class="card-b">
      <div class="flex mb8" style="flex-wrap:wrap;gap:8px">
        <label class="muted">选择客户</label>
        <select id="price_cust" onchange="pricePickCust(this)">
          <option value="">请选择客户</option>${custOpts}
        </select>
        <span class="hint">选择客户后展示价格命中情况，可直接设置专属价。</span>
      </div>
      <div id="priceCustBox">${priceCustPanelHTML()}</div>
    </div>
  </div>

  <div class="card">
    <div class="card-h">阶梯价与锁价</div>
    <div class="card-b">
      <div class="tabs">
        <div class="tab active" onclick="tab(this);priceShowTab('tier')">阶梯价</div>
        <div class="tab" onclick="tab(this);priceShowTab('lock')">锁价</div>
      </div>
      <div class="tabpane on" id="tierPane">
        <div class="card" id="tierFormCard">
          <div class="card-b">
            <div class="form-grid">
              <div class="field"><label>范围</label><select id="tier_scope"><option value="level">按等级</option><option value="customer">按客户</option></select></div>
              <div class="field"><label>等级</label><select id="tier_level">${priceLevelOptions()}</select></div>
              <div class="field"><label>客户</label><select id="tier_cust">${priceCustOptions()}</select></div>
              <div class="field"><label>产品</label><select id="tier_prod">${priceProdOptions('', false)}</select></div>
              <div class="field"><label>起订量</label><input id="tier_min" type="number" min="1" value="1"></div>
              <div class="field"><label>单价（元）</label><input id="tier_price" type="number" step="0.01" min="0"></div>
              <div class="field"><label>生效日期</label><input id="tier_start" type="date"></div>
              <div class="field"><label>失效日期</label><input id="tier_end" type="date"></div>
            </div>
            <div class="flex mt8" style="flex-wrap:wrap;gap:8px">
              <span class="hint" id="tier_edit_hint">同一产品可设多档，客户下单时取满足起订量且门槛最高的一档。</span>
              <span class="spacer"></span>
              <button class="btn" onclick="priceTierReset()">清空</button>
              <button class="btn primary" onclick="priceTierSave()">保存阶梯价</button>
            </div>
          </div>
        </div>
        <div class="flex mb8" style="gap:8px;align-items:center">
          <label class="muted">范围筛选</label>
          <select id="tier_filter_scope" onchange="priceRenderTiers()">
            <option value="">全部</option><option value="level">等级</option><option value="customer">客户</option>
          </select>
        </div>
        <div id="tierBox">${priceTierListHTML()}</div>
      </div>
      <div class="tabpane" id="lockPane">
        <div class="card">
          <div class="card-b">
            <div class="form-grid">
              <div class="field"><label>范围</label><select id="lock_scope"><option value="all">全部客户</option><option value="level">按等级</option><option value="customer">按客户</option></select></div>
              <div class="field"><label>等级</label><select id="lock_level">${priceLevelOptions()}</select></div>
              <div class="field"><label>客户</label><select id="lock_cust">${priceCustOptions()}</select></div>
              <div class="field"><label>产品</label><select id="lock_prod">${priceProdOptions('', false)}</select></div>
              <div class="field"><label>锁价（元）</label><input id="lock_price" type="number" step="0.01" min="0"></div>
              <div class="field"><label>开始时间</label><input id="lock_start" type="datetime-local"></div>
              <div class="field"><label>结束时间</label><input id="lock_end" type="datetime-local"></div>
              <div class="field"><label>备注</label><input id="lock_note"></div>
            </div>
            <div class="flex mt8" style="flex-wrap:wrap;gap:8px">
              <span class="hint" id="lock_edit_hint">锁价优先级高于客户专属价与阶梯价；范围为全部时对所有客户生效。</span>
              <span class="spacer"></span>
              <button class="btn" onclick="priceLockReset()">清空</button>
              <button class="btn primary" onclick="priceLockSave()">保存锁价</button>
            </div>
          </div>
        </div>
        <div id="lockBox">${priceLockListHTML()}</div>
      </div>
    </div>
  </div>`;
};

function priceShowTab(which) {
  const tier = document.getElementById('tierPane');
  const lock = document.getElementById('lockPane');
  if (tier) tier.classList.toggle('on', which === 'tier');
  if (lock) lock.classList.toggle('on', which === 'lock');
}

async function pricePickCust(sel) {
  const cid = Number(sel.value) || null;
  PRICE_CID = cid;
  try {
    PRICE_CUST_DATA = cid ? await api('/pricing/customer/' + cid) : null;
  } catch (e) {
    PRICE_CUST_DATA = null;
    toast(e.message);
  }
  const box = document.getElementById('priceCustBox');
  if (box) box.innerHTML = priceCustPanelHTML();
}
