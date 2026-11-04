// 模块：订单（客户自助下单，下单同时上传凭证并扣库存）+ 审核流程（待审核→待发货→已发货）
// 移动优先：新建订单用「产品卡片 + 步进器」布局，列表/详情表格在手机上自动转卡片（见 app.js 的 applyDataLabels）
let ORDER_ROWS = [];
let ORDER_PRODUCTS = [];
let ORDER_COMPANIES = [];   // 客户关联的公司（下单时选择）

PAGES_MAP['order'] = async () => {
  ORDER_ROWS = await api('/orders');
  return `
    <div class="toolbar">
      <input placeholder="搜索订单号 / 下单人" oninput="filterTable(this,'ordTbl')" />
      <span class="spacer"></span>
      <button class="btn primary" onclick="orderCreate()">＋ 新建订单</button>
    </div>
    <div class="card">
      <table id="ordTbl">
        <thead><tr><th>订单号</th><th>下单人</th><th>产品</th><th>数量</th><th>总价</th><th>状态</th><th>下单时间</th><th>预期发货</th><th>操作</th></tr></thead>
        <tbody>
          ${ORDER_ROWS.map(o => `
            <tr>
              <td class="link" onclick="orderDetail(${o.id})">${esc(o.order_no)}</td>
              <td>${esc(o.customer_name || '')}</td>
              <td>${esc(o.product_name || '')}${o.item_count > 1 ? ' 等' + o.item_count + '项' : ''}</td>
              <td class="num">${o.total_qty}</td>
              <td class="num">¥${money(o.total_amount)}</td>
              <td>${statusTag(o.status)}${o.pay_voucher ? ' <span class="tag good">已传凭证</span>' : ''}</td>
              <td class="num">${fmtTime(o.created_at)}</td>
              <td class="num">${o.ship_date || '—'}</td>
              <td class="row-actions">${orderActions(o)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${ORDER_ROWS.length ? '' : '<div class="empty">暂无订单</div>'}
    </div>`;
};

function fmtTime(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (isNaN(d.getTime())) return esc(t);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function isCustomerUser() { return CURRENT_USER && CURRENT_USER.role === '客户'; }

function orderActions(o) {
  const b = [`<span class="link" onclick="orderDetail(${o.id})">查看</span>`];
  if (isCustomerUser()) {
    // 客户：发货前可重新上传凭证
    if (o.status === '待审核' || o.status === '待发货') b.push(`<span class="link" onclick="orderVoucher(${o.id})">${o.pay_voucher ? '重新上传凭证' : '上传支付凭证'}</span>`);
  } else {
    if (o.status === '待审核') b.push(`<span class="link" onclick="orderStatus(${o.id},'待发货')">审核通过</span>`);
    if (o.status === '待发货') b.push(`<span class="link" onclick="orderStatus(${o.id},'已发货')">发货</span>`);
    b.push(`<span class="link danger" onclick="orderDel(${o.id})">删除</span>`);
  }
  return b.join('');
}

function orderProdById(id) { return ORDER_PRODUCTS.find(p => p.id === Number(id)); }
function orderProdBySku(sku) { return ORDER_PRODUCTS.find(p => p.sku === String(sku).trim()); }
// 产品计量单位（桶/瓶/盒/箱…），缺省用「箱」
function orderUnit(p) { const u = (p && p.spec || '').trim(); return u || '箱'; }

async function orderCreate() {
  ORDER_PRODUCTS = await api('/products');
  ORDER_COMPANIES = [];
  if (isCustomerUser()) {
    const me = await api('/me');
    ORDER_COMPANIES = me.companies || [];
  }
  const skuList = ORDER_PRODUCTS.map(p => `<option value="${p.sku}">${esc(p.name)}</option>`).join('');
  openModal(`
    <h3>新建订单</h3>
    ${isCustomerUser() ? orderCustomerBlock() : ''}
    <div class="form-grid">
      <div><label>预期发货时间</label><input id="o_ship" type="date" value="${today()}" /></div>
      <div><label>付款凭证${isCustomerUser() ? '（必传）' : '（选传）'}</label><input type="file" id="o_voucher" accept="image/*" onchange="orderVoucherPick(this)" /></div>
    </div>
    <div id="o_voucher_preview"></div>
    <div class="kpi-note mt8">输入存货编码或产品名称（名称随输入自动匹配），自动带出单价与单位；${isCustomerUser() ? '请一并上传付款凭证，' : ''}提交后订单进入「待审核」，公司审核通过后发货</div>
    <div class="order-items" id="o_items"></div>
    <button class="btn ghost btn-block mt8" onclick="orderAddItem()">＋ 添加产品</button>
    <datalist id="skuList">${skuList}</datalist>
    <div class="foot order-foot">
      <div class="order-summary">共 <b class="o-count">0</b> 项 · 总价 <b class="o-grand">¥0.00</b></div>
      <div class="order-btns">
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn primary" onclick="orderSubmit()">提交订单</button>
      </div>
    </div>`, 760);
  orderAddItem();
}

// 客户下单：显示客户名字 + 选择「下单给哪家公司」（只挂一家时不显示下拉）
function orderCustomerBlock() {
  const name = CURRENT_USER ? CURRENT_USER.name : '';
  const comps = ORDER_COMPANIES || [];
  let companyHtml;
  if (comps.length > 1) {
    companyHtml = `<div class="form-grid"><div><label>下单公司</label><select id="o_company">${comps.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div></div>`;
  } else if (comps.length === 1) {
    companyHtml = `<div class="kpi-note mt8">下单公司：<b>${esc(comps[0].name)}</b></div>`;
  } else {
    companyHtml = `<div class="kpi-note mt8" style="color:#d03b3b">您的账号尚未关联公司，请联系公司人员开通后再下单</div>`;
  }
  return `<div class="kpi-note mt8">下单客户：<b>${esc(name)}</b></div>${companyHtml}`;
}

function orderAddItem() {
  const wrap = document.getElementById('o_items');
  const card = document.createElement('div');
  card.className = 'item-card';
  card.dataset.unit = '箱';
  card.innerHTML = `
    <div class="ic-head"><span class="ic-idx"></span><span class="link danger" onclick="this.closest('.item-card').remove();orderTotals()">删除</span></div>
    <div class="ic-row">
      <label>存货编码</label>
      <input class="o_sku" list="skuList" placeholder="输入编码，自动带出名称" oninput="orderBySku(this)" />
    </div>
    <div class="ic-row prod-search">
      <label>产品名称</label>
      <input class="o_prod_name" placeholder="输入名称搜索产品…" autocomplete="off"
             oninput="orderSearchProd(this)" onfocus="orderSearchProd(this)" onblur="orderHideSuggest(this)" />
      <input type="hidden" class="o_prod_id" value="" />
      <div class="o_suggest"></div>
    </div>
    <div class="ic-grid2">
      <div class="ic-row">
        <label>数量（<span class="u_unit">箱</span>）</label>
        <div class="stepper">
          <button type="button" onclick="orderStep(this,-1,'qty')">−</button>
          <input class="o_qty" type="number" value="1" inputmode="numeric" oninput="orderCalc(this)" />
          <button type="button" onclick="orderStep(this,1,'qty')">＋</button>
        </div>
      </div>
      <div class="ic-row">
        <label>赠品（<span class="u_unit">箱</span>）</label>
        <div class="stepper">
          <button type="button" onclick="orderStep(this,-1,'gift')">−</button>
          <input class="o_gift" type="number" value="0" inputmode="numeric" oninput="orderCalc(this)" />
          <button type="button" onclick="orderStep(this,1,'gift')">＋</button>
        </div>
      </div>
    </div>
    <div class="ic-row">
      <label>单价（元/<span class="u_unit">箱</span>）</label>
      <input class="o_price" type="number" step="0.01" inputmode="decimal" value="" placeholder="选择产品后自动带出" oninput="orderCalc(this)" />
    </div>
    <div class="ic-row">
      <label>备注</label>
      <input class="o_remark" placeholder="选填" />
    </div>
    <div class="ic-total">小计 <span class="o_amount">¥0.00</span></div>`;
  wrap.appendChild(card);
  orderCalc(card.querySelector('.o_qty'));
  orderRenumber();
}

// 设置当前明细的单位（同步更新「数量/赠品/单价」后的单位文字）
function setOrderUnit(card, unit) {
  card.dataset.unit = unit || '箱';
  card.querySelectorAll('.u_unit').forEach(s => s.textContent = unit || '箱');
}

// 数量/赠品步进器
function orderStep(btn, delta, field) {
  const card = btn.closest('.item-card');
  const input = card.querySelector(field === 'qty' ? '.o_qty' : '.o_gift');
  input.value = Math.max(0, (Number(input.value) || 0) + delta);
  orderCalc(input);
}

// 输入存货编码 → 带出名称/单价/单位
function orderBySku(el) {
  const card = el.closest('.item-card');
  const p = orderProdBySku(el.value);
  if (p) {
    card.querySelector('.o_prod_name').value = p.name;
    card.querySelector('.o_prod_id').value = String(p.id);
    card.querySelector('.o_price').value = p.dist_price;
    setOrderUnit(card, orderUnit(p));
  }
  orderCalc(el);
}

// 产品名称搜索（每打一个字，实时匹配少量选项）
function orderSearchProd(el) {
  const card = el.closest('.item-card');
  const box = card.querySelector('.o_suggest');
  const q = (el.value || '').trim().toLowerCase();
  if (!q) { box.classList.remove('on'); box.innerHTML = ''; return; }
  const matches = ORDER_PRODUCTS.filter(p =>
    (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q)
  ).slice(0, 12);
  box.innerHTML = matches.length
    ? matches.map(p => `<div class="o-opt" data-id="${p.id}" onmousedown="orderPickProd(this)"><span>${esc(p.name)}</span><span class="muted">${esc(p.sku)}</span></div>`).join('')
    : '<div class="o-opt muted">无匹配产品，请换关键词</div>';
  box.classList.add('on');
}

// 选中某个搜索匹配的产品
function orderPickProd(el) {
  const card = el.closest('.item-card');
  const p = orderProdById(el.dataset.id);
  if (!p) return;
  card.querySelector('.o_prod_name').value = p.name;
  card.querySelector('.o_prod_id').value = String(p.id);
  card.querySelector('.o_sku').value = p.sku;
  card.querySelector('.o_price').value = p.dist_price;
  setOrderUnit(card, orderUnit(p));
  const box = card.querySelector('.o_suggest');
  box.classList.remove('on'); box.innerHTML = '';
  orderCalc(card.querySelector('.o_qty'));
}

// 失焦稍后收起下拉（留出点击选项的时间）
function orderHideSuggest(el) {
  setTimeout(() => {
    const box = el.closest('.item-card') && el.closest('.item-card').querySelector('.o_suggest');
    if (box) box.classList.remove('on');
  }, 180);
}

// 小计 = 数量 × 单价（不含赠品）
function orderCalc(el) {
  const card = el.closest('.item-card');
  const qty = Number(card.querySelector('.o_qty').value) || 0;
  const price = Number(card.querySelector('.o_price').value) || 0;
  card.querySelector('.o_amount').textContent = '¥' + (qty * price).toFixed(2);
  orderTotals();
}

// 汇总所有明细（总价 + 项数）
function orderTotals() {
  let count = 0, total = 0;
  document.querySelectorAll('#o_items .item-card').forEach(card => {
    const qty = Number(card.querySelector('.o_qty').value) || 0;
    const price = Number(card.querySelector('.o_price').value) || 0;
    if (qty > 0) { count++; total += qty * price; }
  });
  const c = document.querySelector('.o-count'), g = document.querySelector('.o-grand');
  if (c) c.textContent = count;
  if (g) g.textContent = '¥' + money(total);
}

// 重新编号 #1 #2 …
function orderRenumber() {
  document.querySelectorAll('#o_items .item-card .ic-idx').forEach((el, i) => el.textContent = '#' + (i + 1));
}

// 选择付款凭证后预览
function orderVoucherPick(input) {
  const f = input.files && input.files[0];
  const box = document.getElementById('o_voucher_preview');
  if (!box) return;
  if (!f) { box.innerHTML = ''; return; }
  const rd = new FileReader();
  rd.onload = () => { box.innerHTML = `<img src="${rd.result}" style="max-width:100%;max-height:140px;border:1px solid var(--border);border-radius:6px;margin-top:6px" />`; };
  rd.readAsDataURL(f);
}

async function orderSubmit() {
  const ship_date = document.getElementById('o_ship').value;
  const items = [];
  const missing = [];
  const lowStock = [];
  let idx = 0;
  document.querySelectorAll('#o_items .item-card').forEach(card => {
    idx++;
    const pid = Number(card.querySelector('.o_prod_id').value);
    const qty = Number(card.querySelector('.o_qty').value) || 0;
    const gift = Number(card.querySelector('.o_gift').value) || 0;
    const price = Number(card.querySelector('.o_price').value) || 0;
    if (!pid) {
      missing.push('第 ' + idx + ' 项缺少存货编码（请选择产品）');
    } else if (qty <= 0) {
      missing.push('第 ' + idx + ' 项缺少数量');
    } else {
      items.push({ product_id: pid, unit: card.dataset.unit || '箱', qty, price, gift, remark: card.querySelector('.o_remark').value });
      // 库存不足预警：订量(含赠品) 超过「可售数量（现存量）」时提示（不阻断下单）
      const p = orderProdById(pid);
      const avail = p ? p.available : null;
      if (avail != null && (qty + gift) > avail) lowStock.push(p.name);
    }
  });
  if (!items.length && !missing.length) missing.push('请至少添加一件产品');
  if (missing.length) { alert('无法提交订单：\n' + missing.join('\n')); return; }
  if (lowStock.length) {
    const ok = confirm('以下货品因可用量不足原因，可能延长送货周期：\n' + lowStock.join('、') + '\n\n确认知晓并仍要下单吗？');
    if (!ok) return;
  }
  // 付款凭证：客户必传、员工选传
  const vinput = document.getElementById('o_voucher');
  let pay_voucher = null;
  if (vinput && vinput.files && vinput.files[0]) {
    const f = vinput.files[0];
    if (f.size > 10 * 1024 * 1024) { toast('付款凭证图片不能超过 10MB'); return; }
    pay_voucher = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => rej(new Error('读取失败')); rd.readAsDataURL(f); });
  }
  if (isCustomerUser() && !pay_voucher) { alert('请先上传付款凭证，再提交订单'); return; }
  let customer_id = null;
  if (isCustomerUser()) {
    if ((ORDER_COMPANIES || []).length === 0) { toast('您的账号尚未关联公司，请联系公司人员'); return; }
    const sel = document.getElementById('o_company');
    customer_id = sel ? Number(sel.value) : ORDER_COMPANIES[0].id;
  }
  try {
    const r = await api('/orders', { method: 'POST', body: { ship_date: ship_date || null, customer_id, items, pay_voucher } });
    closeModal();
    toast('订单 ' + r.order_no + ' 已提交，待审核');
    go('order');
  } catch (e) { toast(e.message); }
}

async function orderDetail(id) {
  const o = await api('/orders/' + id);
  const isCust = isCustomerUser();
  // 员工审核时：标记「库存低于安全库存、需补货」的明细
  const shortage = !isCust ? o.items.filter(it => (Number(it.stock_qty) || 0) < (Number(it.safety_stock) || 0)) : [];
  const shortageNote = shortage.length ? `
    <div class="card mt16" style="border-color:#e34948">
      <div style="color:#d03b3b;font-weight:600;margin-bottom:8px">⚠ 需补货提示：以下 ${shortage.length} 项当前库存低于安全库存，需补货生产后再安排发货</div>
      <table><thead><tr><th>货品</th><th>本单数量</th><th>当前库存</th><th>安全库存</th></tr></thead><tbody>
        ${shortage.map(it => `<tr><td>${esc(it.product_name)}</td><td class="num">${it.qty}</td><td class="num" style="color:#d03b3b">${it.stock_qty}</td><td class="num">${it.safety_stock}</td></tr>`).join('')}
      </tbody></table>
    </div>` : '';

  const img = o.pay_voucher
    ? `<div class="mt8"><img src="${o.pay_voucher}" alt="支付凭证" style="max-width:100%;max-height:260px;border:1px solid var(--border);border-radius:6px" /></div>`
    : '';
  let voucherBlock;
  if (isCust) {
    const canUpload = (o.status === '待审核' || o.status === '待发货');
    voucherBlock = `<div class="mt16"><label style="font-size:12px;color:var(--ink-2)">支付凭证</label>${img || '<div class="kpi-note">未上传</div>'}
      ${canUpload ? `<div class="mt8"><input type="file" accept="image/*" onchange="orderUploadVoucher(${o.id}, this)" /></div>` : ''}</div>`;
  } else {
    voucherBlock = `<div class="mt16"><label style="font-size:12px;color:var(--ink-2)">支付凭证</label>${img || '<div class="kpi-note">客户尚未上传</div>'}</div>`;
  }

  openModal(`
    <h3>订单 ${esc(o.order_no)}</h3>
    <div class="flex mb16" style="flex-wrap:wrap">
      <span class="tag blue">${esc(o.customer_name || '')}</span>
      ${statusTag(o.status)}
      <span class="kpi-note">下单时间：${fmtTime(o.created_at)} · 预期发货：${o.ship_date || '未指定'}</span>
    </div>
    ${shortageNote}
    <div style="overflow-x:auto">
      <table><thead><tr><th>存货编码</th><th>产品</th><th>单位</th><th>数量</th><th>单价</th><th>总价</th><th>赠品</th><th>备注</th></tr></thead>
      <tbody>${o.items.map(it => `<tr><td class="num">${esc(it.sku)}</td><td>${esc(it.product_name)}</td><td>${esc(it.unit)}</td><td class="num">${it.qty}</td><td class="num">${money(it.price)}</td><td class="num">${money(it.amount)}</td><td class="num">${it.gift}</td><td>${esc(it.remark)}</td></tr>`).join('')}</tbody>
      </table>
    </div>
    ${voucherBlock}
    <div class="foot">
      <button class="btn" onclick="closeModal()">关闭</button>
      ${orderActionBtns(o)}
    </div>`, 880);
}

function orderActionBtns(o) {
  if (isCustomerUser()) return '';
  const b = [];
  if (o.status === '待审核') b.push(`<button class="btn primary" onclick="orderStatus(${o.id},'待发货')">审核通过</button>`);
  if (o.status === '待发货') b.push(`<button class="btn primary" onclick="orderStatus(${o.id},'已发货')">确认发货</button>`);
  return b.join('');
}

// 独立「传凭证」弹窗（列表里快速上传）
async function orderVoucher(id) {
  const o = await api('/orders/' + id);
  const preview = o.pay_voucher
    ? `<img src="${o.pay_voucher}" style="max-width:100%;max-height:220px;border:1px solid var(--border);border-radius:6px" />`
    : '<div class="kpi-note">尚未上传支付凭证</div>';
  openModal(`
    <h3>上传支付凭证 · ${esc(o.order_no)}</h3>
    <div class="mb16">${preview}</div>
    <div class="mt8"><input type="file" accept="image/*" onchange="orderUploadVoucher(${o.id}, this)" /></div>
    <div class="foot"><button class="btn" onclick="closeModal()">关闭</button></div>`, 480);
}

async function orderUploadVoucher(id, input) {
  const f = input.files && input.files[0];
  if (!f) return;
  if (f.size > 10 * 1024 * 1024) { toast('图片不能超过 10MB'); return; }
  const data = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => rej(new Error('读取失败')); rd.readAsDataURL(f); });
  try {
    await api('/orders/' + id + '/voucher', { method: 'POST', body: { data } });
    toast('✅ 支付凭证已上传');
    closeModal(); go('order');
  } catch (e) { toast(e.message); }
}

async function orderStatus(id, status) {
  if (!confirm('确定将订单状态变更为「' + status + '」吗？')) return;
  try { await api('/orders/' + id, { method: 'PUT', body: { status } }); closeModal(); toast('已更新为「' + status + '」'); go('order'); }
  catch (e) { toast(e.message); }
}

async function orderDel(id) {
  if (!confirm('确定删除该订单？')) return;
  try { await api('/orders/' + id, { method: 'DELETE' }); toast('已删除'); go('order'); }
  catch (e) { toast(e.message); }
}
