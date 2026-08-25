// 模块：财务（应收 / 回款 / 返利 / 破损补偿）
let _FIN = { recv: [], pay: [], rebate: [], damage: [] };

PAGES_MAP['fin'] = async () => {
  const [summary, recv, pay, rebate, damage] = await Promise.all([
    api('/finance/summary'), api('/finance/receivables'), api('/finance/payments'), api('/finance/rebates'), api('/finance/damages'),
  ]);
  _FIN = { recv, pay, rebate, damage };
  return `
    <div class="grid cols-4 mb16">
      <div class="card tile"><div class="label">应收账款（万元）</div><div class="value">${money(Number(summary.receivable) / 10000)}</div></div>
      <div class="card tile"><div class="label">本月回款（万元）</div><div class="value">${money(Number(summary.payment) / 10000)}</div></div>
      <div class="card tile"><div class="label">待结算返利（万元）</div><div class="value">${money(Number(summary.rebate) / 10000)}</div></div>
      <div class="card tile"><div class="label">待货补破损（箱）</div><div class="value">${summary.damage}</div></div>
    </div>
    <div class="card">
      <div class="card-b" style="padding:0 18px">
        <div class="tabs">
          <div class="tab active" onclick="tab(this)">应收账款</div>
          <div class="tab" onclick="tab(this)">回款登记</div>
          <div class="tab" onclick="tab(this)">返利计算</div>
          <div class="tab" onclick="tab(this)">破损补偿</div>
        </div>

        <div class="tabpane on" style="padding:8px 0 18px">
          <div class="flex mb8"><button class="btn primary btn-sm" onclick="finRecvForm(null)">＋ 新增应收</button></div>
          <table><thead><tr><th>客户</th><th>应收金额</th><th>账期</th><th>状态</th><th>操作</th></tr></thead><tbody>
            ${recv.map(r => `<tr><td>${esc(r.customer_name)}</td><td class="num">¥${money(r.amount)}</td><td>${esc(r.credit_days)}</td><td>${statusTag(r.status_calc)}</td><td class="row-actions"><span class="link" onclick="finRecvForm(${r.id})">编辑</span><span class="link danger" onclick="finDel('receivables',${r.id})">删除</span></td></tr>`).join('')}
          </tbody></table>
        </div>

        <div class="tabpane" style="padding:8px 0 18px">
          <div class="flex mb8"><button class="btn primary btn-sm" onclick="finPayForm()">＋ 登记回款</button></div>
          <table><thead><tr><th>回款日期</th><th>客户</th><th>金额</th><th>方式</th><th>关联订单</th><th>操作</th></tr></thead><tbody>
            ${pay.map(p => `<tr><td class="num">${p.pay_date}</td><td>${esc(p.customer_name)}</td><td class="num">¥${money(p.amount)}</td><td>${esc(p.method)}</td><td>${esc(p.order_no || '')}</td><td class="row-actions"><span class="link danger" onclick="finDel('payments',${p.id})">删除</span></td></tr>`).join('')}
          </tbody></table>
        </div>

        <div class="tabpane" style="padding:8px 0 18px">
          <div class="kpi-note mb8">返利规则（按销售额 + 销售任务指标）待专项沟通，系统预留可配置规则引擎。</div>
          <table><thead><tr><th>客户</th><th>任务指标(万)</th><th>实际完成(万)</th><th>完成率</th><th>预估返利(万)</th><th>操作</th></tr></thead><tbody>
            ${rebate.map(r => `<tr><td>${esc(r.customer_name)}</td><td class="num">${money(r.target)}</td><td class="num">${money(r.achieved)}</td><td class="num">${Number(r.target) ? Math.round(Number(r.achieved) / Number(r.target) * 100) + '%' : '—'}</td><td class="num">${money(r.rebate_amount)}</td><td class="row-actions"><span class="link" onclick="finRebateForm(${r.id})">编辑</span><span class="link danger" onclick="finDel('rebates',${r.id})">删除</span></td></tr>`).join('')}
          </tbody></table>
        </div>

        <div class="tabpane" style="padding:8px 0 18px">
          <div class="flex mb8"><button class="btn primary btn-sm" onclick="finDamageForm(null)">＋ 新增破损补偿</button></div>
          <table><thead><tr><th>存货编码</th><th>存货名称</th><th>单位</th><th>应补数量</th><th>备注</th><th>操作</th></tr></thead><tbody>
            ${damage.map(d => `<tr><td class="num">${esc(d.sku)}</td><td>${esc(d.product_name)}</td><td>${esc(d.unit)}</td><td class="num">${d.qty}</td><td>${esc(d.remark)}</td><td class="row-actions"><span class="link" onclick="finDamageForm(${d.id})">编辑</span><span class="link danger" onclick="finDel('damages',${d.id})">删除</span></td></tr>`).join('')}
          </tbody></table>
        </div>
      </div>
    </div>`;
};

async function finCustomerSelect(selId, cur) {
  const customers = await api('/customers');
  return customers.map(x => `<option value="${x.id}" ${Number(cur) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
}

async function finRecvForm(id) {
  const r = id ? _FIN.recv.find(x => x.id === id) : null;
  const v = r || {};
  const opts = await finCustomerSelect('r_customer', v.customer_id);
  openModal(`
    <h3>${r ? '编辑应收' : '新增应收'}</h3>
    <div class="form-grid">
      <div class="full"><label>客户 *</label><select id="r_customer">${opts}</select></div>
      <div><label>应收金额 *</label><input id="r_amount" type="number" step="0.01" value="${v.amount || ''}" /></div>
      <div><label>账期</label><input id="r_days" value="${esc(v.credit_days || '30天')}" /></div>
      <div><label>到期日</label><input id="r_due" type="date" value="${v.due_date || ''}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="finRecvSave(${r ? r.id : 'null'})">保存</button>
    </div>`);
}

async function finRecvSave(id) {
  const body = {
    customer_id: Number(document.getElementById('r_customer').value),
    amount: Number(document.getElementById('r_amount').value),
    credit_days: document.getElementById('r_days').value.trim(),
    due_date: document.getElementById('r_due').value || null,
  };
  if (!body.customer_id || !body.amount) { toast('请选择客户并填写金额'); return; }
  try {
    await api(id ? '/finance/receivables/' + id : '/finance/receivables', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('fin');
  } catch (e) { toast(e.message); }
}

async function finPayForm() {
  const customers = await api('/customers');
  const opts = customers.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
  openModal(`
    <h3>登记回款</h3>
    <div class="form-grid">
      <div><label>客户 *</label><select id="p_customer">${opts}</select></div>
      <div><label>金额 *</label><input id="p_amount" type="number" step="0.01" /></div>
      <div><label>方式</label><select id="p_method"><option>银行转账</option><option>承兑汇票</option><option>现金</option></select></div>
      <div><label>回款日期</label><input id="p_date" type="date" value="${today()}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="finPaySave()">保存</button>
    </div>`);
}

async function finPaySave() {
  const body = {
    customer_id: Number(document.getElementById('p_customer').value),
    amount: Number(document.getElementById('p_amount').value),
    method: document.getElementById('p_method').value,
    pay_date: document.getElementById('p_date').value,
  };
  if (!body.customer_id || !body.amount) { toast('请选择客户并填写金额'); return; }
  try {
    await api('/finance/payments', { method: 'POST', body });
    closeModal(); toast('已登记回款'); go('fin');
  } catch (e) { toast(e.message); }
}

async function finRebateForm(id) {
  const r = id ? _FIN.rebate.find(x => x.id === id) : null;
  if (!r) return;
  openModal(`
    <h3>编辑返利 - ${esc(r.customer_name)}</h3>
    <div class="form-grid">
      <div><label>季度</label><input id="rb_quarter" value="${esc(r.quarter)}" /></div>
      <div><label>任务指标(万)</label><input id="rb_target" type="number" step="0.01" value="${r.target}" /></div>
      <div><label>实际完成(万)</label><input id="rb_achieved" type="number" step="0.01" value="${r.achieved}" /></div>
      <div><label>预估返利(万)</label><input id="rb_amount" type="number" step="0.01" value="${r.rebate_amount}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="finRebateSave(${r.id})">保存</button>
    </div>`);
}

async function finRebateSave(id) {
  const body = {
    quarter: document.getElementById('rb_quarter').value,
    target: Number(document.getElementById('rb_target').value) || 0,
    achieved: Number(document.getElementById('rb_achieved').value) || 0,
    rebate_amount: Number(document.getElementById('rb_amount').value) || 0,
  };
  try {
    await api('/finance/rebates/' + id, { method: 'PUT', body });
    closeModal(); toast('已保存'); go('fin');
  } catch (e) { toast(e.message); }
}

async function finDamageForm(id) {
  const d = id ? _FIN.damage.find(x => x.id === id) : null;
  const v = d || {};
  const opts = await finCustomerSelect('d_customer', v.customer_id);
  openModal(`
    <h3>${d ? '编辑破损补偿' : '新增破损补偿'}</h3>
    <div class="form-grid">
      <div class="full"><label>客户 *</label><select id="d_customer">${opts}</select></div>
      <div><label>存货编码</label><input id="d_sku" value="${esc(v.sku || '')}" /></div>
      <div><label>存货名称</label><input id="d_name" value="${esc(v.product_name || '')}" /></div>
      <div><label>单位</label><input id="d_unit" value="${esc(v.unit || '箱')}" /></div>
      <div><label>应补数量</label><input id="d_qty" type="number" value="${v.qty || 0}" /></div>
      <div><label>备注</label><input id="d_remark" value="${esc(v.remark || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="finDamageSave(${d ? d.id : 'null'})">保存</button>
    </div>`);
}

async function finDamageSave(id) {
  const body = {
    customer_id: Number(document.getElementById('d_customer').value),
    sku: document.getElementById('d_sku').value.trim(),
    product_name: document.getElementById('d_name').value.trim(),
    unit: document.getElementById('d_unit').value.trim(),
    qty: Number(document.getElementById('d_qty').value) || 0,
    remark: document.getElementById('d_remark').value.trim(),
  };
  if (!body.customer_id) { toast('请选择客户'); return; }
  try {
    await api(id ? '/finance/damages/' + id : '/finance/damages', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('fin');
  } catch (e) { toast(e.message); }
}

async function finDel(kind, id) {
  if (!confirm('确定删除该记录？')) return;
  try { await api('/finance/' + kind + '/' + id, { method: 'DELETE' }); toast('已删除'); go('fin'); }
  catch (e) { toast(e.message); }
}
