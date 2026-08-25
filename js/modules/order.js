// 模块：订单（不扣库存）+ 明细
let ORDER_ROWS = [];
let ORDER_PRODUCTS = [];

PAGES_MAP['order'] = async () => {
  ORDER_ROWS = await api('/orders');
  return `
    <div class="toolbar">
      <input placeholder="搜索订单号 / 客户" oninput="filterTable(this,'ordTbl')" style="width:220px" />
      <span class="spacer"></span>
      <button class="btn primary" onclick="orderCreate()">＋ 新建订单</button>
    </div>
    <div class="card">
      <table id="ordTbl">
        <thead><tr><th>订单号</th><th>客户</th><th>类型</th><th>产品</th><th>数量</th><th>金额</th><th>业务员</th><th>状态</th><th>日期</th><th>操作</th></tr></thead>
        <tbody>
          ${ORDER_ROWS.map(o => `
            <tr>
              <td class="link" onclick="orderDetail(${o.id})">${esc(o.order_no)}</td>
              <td>${esc(o.customer_name)}</td>
              <td>${esc(o.otype)}</td>
              <td>${esc(o.product_name || '')}${o.item_count > 1 ? ' 等' + o.item_count + '项' : ''}</td>
              <td class="num">${o.total_qty}</td>
              <td class="num">¥${money(o.total_amount)}</td>
              <td>${esc(o.salesperson_name || '')}</td>
              <td>${statusTag(o.status)}</td>
              <td class="num">${o.order_date}</td>
              <td class="row-actions">${orderActions(o)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${ORDER_ROWS.length ? '' : '<div class="empty">暂无订单</div>'}
    </div>`;
};

function orderActions(o) {
  const b = [`<span class="link" onclick="orderDetail(${o.id})">查看</span>`];
  if (o.status === '待审核') b.push(`<span class="link" onclick="orderStatus(${o.id},'待发货')">审核</span>`);
  if (o.status === '待发货') b.push(`<span class="link" onclick="orderStatus(${o.id},'已发货')">发货</span>`);
  if (o.status === '已发货') b.push(`<span class="link" onclick="orderStatus(${o.id},'已签收')">签收</span>`);
  b.push(`<span class="link danger" onclick="orderDel(${o.id})">删除</span>`);
  return b.join('');
}

async function orderCreate() {
  const [customers, users, products] = await Promise.all([api('/customers'), api('/users'), api('/products')]);
  ORDER_PRODUCTS = products;
  const sales = users.filter(u => u.role === '业务员');
  openModal(`
    <h3>新建订单</h3>
    <div class="form-grid">
      <div><label>客户 *</label><select id="o_customer">${customers.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>
      <div><label>订单类型</label><select id="o_type"><option>正常销售</option><option>促销</option><option>样品</option></select></div>
      <div><label>业务员</label><select id="o_sales">${sales.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></div>
      <div><label>订单日期</label><input id="o_date" type="date" value="${today()}" /></div>
    </div>
    <div class="mt16" style="display:flex;justify-content:space-between;align-items:center">
      <span class="kpi-note">订单明细</span>
      <button class="btn ghost btn-sm" onclick="orderAddItem()">＋ 添加明细行</button>
    </div>
    <div class="mt8" style="overflow-x:auto">
      <table><thead><tr><th>产品</th><th>数量(箱)</th><th>含税单价</th><th>价税合计</th><th>赠品</th><th>备注</th><th></th></tr></thead>
      <tbody id="o_items"></tbody></table>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="orderSubmit()">提交订单</button>
    </div>`, 780);
  orderAddItem();
}

function orderAddItem() {
  const tb = document.getElementById('o_items');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><select class="o_prod" onchange="orderItemChange(this)">${ORDER_PRODUCTS.map(p => `<option value="${p.id}" data-price="${p.dist_price}">${esc(p.name)}</option>`).join('')}</select></td>
    <td><input class="o_qty" type="number" value="1" oninput="orderItemChange(this)" style="width:70px" /></td>
    <td><input class="o_price" type="number" step="0.01" value="${ORDER_PRODUCTS[0] ? ORDER_PRODUCTS[0].dist_price : 0}" style="width:80px" /></td>
    <td class="o_amount num"></td>
    <td><input class="o_gift" type="number" value="0" style="width:60px" /></td>
    <td><input class="o_remark" style="width:100px" /></td>
    <td><span class="link danger" onclick="this.closest('tr').remove()">删除</span></td>`;
  tb.appendChild(tr);
  orderItemChange(tr.querySelector('.o_qty'));
}

function orderItemChange(el) {
  const tr = el.closest('tr');
  if (el.classList.contains('o_prod')) {
    const opt = el.selectedOptions[0];
    if (opt) tr.querySelector('.o_price').value = opt.dataset.price;
  }
  const qty = Number(tr.querySelector('.o_qty').value) || 0;
  const price = Number(tr.querySelector('.o_price').value) || 0;
  tr.querySelector('.o_amount').textContent = (qty * price).toFixed(2);
}

async function orderSubmit() {
  const customer_id = Number(document.getElementById('o_customer').value);
  const items = [];
  document.querySelectorAll('#o_items tr').forEach(tr => {
    const pid = Number(tr.querySelector('.o_prod').value);
    const qty = Number(tr.querySelector('.o_qty').value) || 0;
    const price = Number(tr.querySelector('.o_price').value) || 0;
    if (pid && qty) items.push({ product_id: pid, unit: '箱', qty, price, gift: Number(tr.querySelector('.o_gift').value) || 0, remark: tr.querySelector('.o_remark').value });
  });
  if (!customer_id) { toast('请选择客户'); return; }
  if (!items.length) { toast('请至少添加一条明细'); return; }
  const body = { customer_id, otype: document.getElementById('o_type').value, salesperson_id: Number(document.getElementById('o_sales').value) || null, remark: '', order_date: document.getElementById('o_date').value, items };
  try {
    const r = await api('/orders', { method: 'POST', body });
    closeModal(); toast('订单 ' + r.order_no + ' 已提交，待审核'); go('order');
  } catch (e) { toast(e.message); }
}

async function orderDetail(id) {
  const o = await api('/orders/' + id);
  openModal(`
    <h3>订单 ${esc(o.order_no)}</h3>
    <div class="flex mb16">
      <span class="tag blue">${esc(o.customer_name)}</span>
      <span class="tag">${esc(o.otype)}</span>
      ${statusTag(o.status)}
      <span class="kpi-note">业务员：${esc(o.salesperson_name || '')} · 日期：${o.order_date}</span>
    </div>
    <div style="overflow-x:auto">
      <table><thead><tr><th>存货编码</th><th>产品</th><th>单位</th><th>数量</th><th>含税单价</th><th>价税合计</th><th>赠品</th><th>备注</th></tr></thead>
      <tbody>${o.items.map(it => `<tr><td class="num">${esc(it.sku)}</td><td>${esc(it.product_name)}</td><td>${esc(it.unit)}</td><td class="num">${it.qty}</td><td class="num">${money(it.price)}</td><td class="num">${money(it.amount)}</td><td class="num">${it.gift}</td><td>${esc(it.remark)}</td></tr>`).join('')}</tbody>
      </table>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">关闭</button>
      ${orderActionBtns(o)}
    </div>`, 780);
}

function orderActionBtns(o) {
  const b = [];
  if (o.status === '待审核') b.push(`<button class="btn primary" onclick="orderStatus(${o.id},'待发货');closeModal()">审核通过</button>`);
  if (o.status === '待发货') b.push(`<button class="btn primary" onclick="orderStatus(${o.id},'已发货');closeModal()">确认发货</button>`);
  if (o.status === '已发货') b.push(`<button class="btn primary" onclick="orderStatus(${o.id},'已签收');closeModal()">确认签收</button>`);
  return b.join('');
}

async function orderStatus(id, status) {
  try { await api('/orders/' + id, { method: 'PUT', body: { status } }); toast('已更新为「' + status + '」'); go('order'); }
  catch (e) { toast(e.message); }
}

async function orderDel(id) {
  if (!confirm('确定删除该订单？')) return;
  try { await api('/orders/' + id, { method: 'DELETE' }); toast('已删除'); go('order'); }
  catch (e) { toast(e.message); }
}
