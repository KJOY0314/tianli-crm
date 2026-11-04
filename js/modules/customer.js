// 模块：客户（列表 + 详情 + 增删改）
let CUSTOMER_ROWS = [];

PAGES_MAP['cust'] = async () => {
  CUSTOMER_ROWS = await api('/customers');
  const canMg = isCustManager();
  return `
    <div class="toolbar">
      <input placeholder="搜索客户名称 / 联系人 / 电话" oninput="filterTable(this,'custTbl')" style="width:260px" />
      <span class="spacer"></span>
      ${canMg ? '<button class="btn primary" onclick="custCreate()">＋ 新建客户</button>' : '<span class="kpi-note">仅内勤可增删客户</span>'}
    </div>
    <div class="card">
      <div style="overflow-x:auto"><table id="custTbl">
        <thead><tr><th>客户名称</th><th>等级</th><th>类型</th><th>标签</th><th>结算</th><th>授信（额度 / 已用 / 可用）</th><th>联系地址</th><th>联系人</th><th>归属业务员</th><th>登录账号</th><th>合作状态</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          ${CUSTOMER_ROWS.map(c => `
            <tr>
              <td class="link" onclick="go('custDetail', ${c.id})">${esc(c.name)}</td>
              <td><span class="tag blue">${esc(c.level || 'C')}</span></td>
              <td><span class="tag ${c.ctype === '经销商' ? 'blue' : ''}">${esc(c.ctype)}</span></td>
              <td>${esc(c.tag)}</td>
              <td>${(c.settle_mode || '现款') === '赊销' ? '<span class="tag warn">赊销</span>' : '<span class="tag">现款</span>'}</td>
              <td>${custCreditCell(c)}</td>
              <td>${esc(c.address)}</td>
              <td>${esc(c.contact)}</td>
              <td>${esc(c.salesperson_name || '')}</td>
              <td>${c.login_username ? esc(c.login_username) : '<span class="muted">未开通</span>'}</td>
              <td>${statusTag(c.status)}</td>
              <td>${custLockTag(c.order_locked)}</td>
              <td class="row-actions">
                <span class="link" onclick="go('custDetail', ${c.id})">查看</span>
                ${canMg ? `<span class="link" onclick="custCredit(${c.id})">授信</span><span class="link" onclick="custEdit(${c.id})">编辑</span><span class="link" onclick="custAccount(${c.id})">${c.login_username ? '重置密码' : '开通账号'}</span><span class="link danger" onclick="custDel(${c.id})">删除</span>` : ''}
              </td>
            </tr>`).join('')}
        </tbody>
      </table></div>
      ${CUSTOMER_ROWS.length ? '' : '<div class="empty">暂无客户</div>'}
    </div>`;
};

PAGES_MAP['custDetail'] = async (id) => {
  const c = await api('/customers/' + id);
  const canMg = isCustManager();
  return `
    <div class="flex mb16"><button class="btn" onclick="go('cust')">← 返回列表</button><span class="section-title" style="margin:0">${esc(c.name)}</span>
      <span class="tag ${c.ctype === '经销商' ? 'blue' : ''}">${esc(c.ctype)}</span>${statusTag(c.status)}
      <span class="spacer"></span>
      ${canMg ? `<button class="btn" onclick="custAccount(${c.id})">${c.login_username ? '重置登录密码' : '开通登录账号'}</button>` : ''}
    </div>
    <div class="grid cols-3">
      <div class="card tile"><div class="label">累计成交（万元）</div><div class="value">${money(c.accumulated)}</div></div>
      <div class="card tile"><div class="label">应收账款（万元）</div><div class="value">${money(c.receivable)}</div></div>
      <div class="card tile"><div class="label">近 90 天订单</div><div class="value">${c.orders.length}</div></div>
    </div>
    ${custCreditCardHTML(c, canMg)}
    <div class="card mt16">
      <div class="card-b" style="padding:0 18px">
        <div class="tabs">
          <div class="tab active" onclick="tab(this)">基本信息</div>
          <div class="tab" onclick="tab(this)">资质归档</div>
          <div class="tab" onclick="tab(this)">拜访记录</div>
          <div class="tab" onclick="tab(this)">订单记录</div>
          <div class="tab" onclick="tab(this)">回款记录</div>
        </div>
        <div class="tabpane on" style="padding:8px 0 18px">
          <div class="form-grid">
            <div><label>客户名称</label><input value="${esc(c.name)}" disabled></div>
            <div><label>统一社会信用代码</label><input value="${esc(c.code)}" disabled></div>
            <div><label>客户类型</label><input value="${esc(c.ctype)}" disabled></div>
            <div><label>客户标签</label><input value="${esc(c.tag)}" disabled></div>
            <div><label>联系人</label><input value="${esc(c.contact)}" disabled></div>
            <div><label>电话</label><input value="${esc(c.phone)}" disabled></div>
            <div><label>归属业务员</label><input value="${esc(c.salesperson_name || '')}" disabled></div>
            <div><label>登录账号</label><input value="${esc(c.login_username || '未开通')}" disabled></div>
            <div class="full"><label>联系地址</label><input value="${esc(c.address)}" disabled></div>
            <div class="full"><label>经营品牌及体量</label><input value="${esc(c.brand_scale)}" disabled></div>
          </div>
        </div>
        <div class="tabpane" style="padding:8px 0 18px">
          ${c.files.length ? `<table><tbody>${c.files.map(f => `<tr><td>${esc(f.fname)}</td><td class="muted">${esc(f.ftype)}</td><td>${statusTag(f.status)}</td><td class="muted">${esc(f.note)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无资质附件</div>'}
        </div>
        <div class="tabpane" style="padding:8px 0 18px">
          ${c.visits.length ? `<table><tbody>${c.visits.map(v => `<tr><td>${v.visit_date}</td><td>${esc(v.salesperson_name || '')}</td><td>${esc(v.content)}</td><td>${statusTag(v.status)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无拜访记录</div>'}
        </div>
        <div class="tabpane" style="padding:8px 0 18px">
          ${c.orders.length ? `<table><thead><tr><th>订单号</th><th>金额</th><th>状态</th><th>日期</th></tr></thead><tbody>${c.orders.map(o => `<tr><td>${esc(o.order_no)}</td><td class="num">¥${money(o.total)}</td><td>${statusTag(o.status)}</td><td>${o.order_date}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无订单</div>'}
        </div>
        <div class="tabpane" style="padding:8px 0 18px">
          ${c.payments.length ? `<table><thead><tr><th>回款日期</th><th>金额</th><th>方式</th></tr></thead><tbody>${c.payments.map(p => `<tr><td>${p.pay_date}</td><td class="num">¥${money(p.amount)}</td><td>${esc(p.method)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无回款</div>'}
        </div>
      </div>
    </div>`;
};

function custCreate() { custForm(null); }
function custEdit(id) { custForm(CUSTOMER_ROWS.find(r => r.id === id)); }

async function custForm(c) {
  const users = await api('/users');
  const sales = users.filter(u => u.role === '业务员');
  const v = c || {};
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${c ? '编辑客户' : '新建客户'}</h3>
    <div class="form-grid">
      <div><label>客户名称 *</label><input id="f_name" value="${esc(v.name || '')}" /></div>
      <div><label>客户类型</label><select id="f_ctype">${sel(['经销商', '二级分销商'], v.ctype || '经销商')}</select></div>
      <div><label>客户标签</label><select id="f_tag">${sel(['流通', '直供KA', '餐饮', '团购', '终端', '线上', '工业加工'], v.tag || '流通')}</select></div>
      <div><label>归属业务员</label><select id="f_sales">${sales.map(u => `<option value="${u.id}" ${Number(v.salesperson_id) === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>
      <div><label>联系人</label><input id="f_contact" value="${esc(v.contact || '')}" /></div>
      <div><label>电话</label><input id="f_phone" value="${esc(v.phone || '')}" /></div>
      <div><label>合作状态</label><select id="f_status">${sel(['合作中', '潜在', '暂停'], v.status || '合作中')}</select></div>
      <div><label>客户等级</label><select id="f_level">${sel(['A', 'B', 'C'], v.level || 'C')}</select></div>
      <div><label>结算方式</label><select id="f_settle">${sel(['现款', '赊销'], v.settle_mode || '现款')}</select></div>
      <div><label>授信额度（元）</label><input id="f_credit_limit" type="number" min="0" step="0.01" value="${v.credit_limit != null ? v.credit_limit : 0}" /></div>
      <div><label>账期（天）</label><input id="f_credit_days" type="number" min="0" value="${v.credit_days != null ? v.credit_days : 0}" /></div>
      <div><label>返利分组</label><input id="f_rebate_group" value="${esc(v.rebate_group || '')}" /></div>
      <div class="full"><label>联系地址</label><input id="f_address" value="${esc(v.address || '')}" /></div>
      <div class="full"><label>经营品牌及体量</label><input id="f_brand" value="${esc(v.brand_scale || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="custSave(${c ? c.id : 'null'})">保存</button>
    </div>`);
}

async function custSave(id) {
  const body = {
    name: document.getElementById('f_name').value.trim(),
    ctype: document.getElementById('f_ctype').value,
    tag: document.getElementById('f_tag').value,
    salesperson_id: Number(document.getElementById('f_sales').value) || null,
    contact: document.getElementById('f_contact').value.trim(),
    phone: document.getElementById('f_phone').value.trim(),
    status: document.getElementById('f_status').value,
    level: document.getElementById('f_level').value,
    settle_mode: document.getElementById('f_settle').value,
    credit_limit: Number(document.getElementById('f_credit_limit').value) || 0,
    credit_days: Number(document.getElementById('f_credit_days').value) || 0,
    rebate_group: document.getElementById('f_rebate_group').value.trim(),
    address: document.getElementById('f_address').value.trim(),
    brand_scale: document.getElementById('f_brand').value.trim(),
  };
  if (!body.name) { toast('请填写客户名称'); return; }
  try {
    await api(id ? '/customers/' + id : '/customers', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('cust');
  } catch (e) { toast(e.message); }
}

async function custDel(id) {
  if (!confirm('确定删除该客户？其关联的合同、订单等也会一并删除。')) return;
  try { await api('/customers/' + id, { method: 'DELETE' }); toast('已删除'); go('cust'); }
  catch (e) { toast(e.message); }
}

// 开通 / 重置客户登录账号（角色固定「客户」，自动绑定本客户档案）
async function custAccount(id) {
  let c = CUSTOMER_ROWS.find(r => r.id === id);
  if (!c) c = await api('/customers/' + id);
  const isReset = !!c.login_username;
  openModal(`
    <h3>${isReset ? '重置客户登录密码' : '开通客户登录账号'}</h3>
    <div class="kpi-note mb8">客户「${esc(c.name)}」登录后仅可自助下单、查看自己的订单。</div>
    <div class="form-grid">
      <div><label>登录账号 *</label><input id="a_username" value="${esc(c.login_username || '')}" ${isReset ? 'disabled' : ''} /></div>
      <div><label>密码 *</label><input id="a_password" type="password" placeholder="至少 6 位" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="custAccountSave(${id})">${isReset ? '重置密码' : '开通账号'}</button>
    </div>`);
}

async function custAccountSave(id) {
  const username = document.getElementById('a_username').value.trim();
  const password = document.getElementById('a_password').value;
  if (!username || !password) { toast('请填写账号和密码'); return; }
  if (password.length < 6) { toast('密码至少 6 位'); return; }
  try {
    const r = await api('/customers/' + id + '/account', { method: 'POST', body: { username, password } });
    closeModal();
    toast(r.created ? '已开通，客户可用「' + r.username + '」登录' : '密码已重置');
    go('cust');
  } catch (e) { toast(e.message); }
}

// ---------- 授信 ----------
function custLocked(v) {
  return v === true || v === 1 || String(v) === 'true' || String(v) === '1';
}

function custCreditState(c) {
  const st = (c && c.credit) || {};
  const limit = Number(st.credit_limit != null ? st.credit_limit : (c && c.credit_limit) || 0);
  const used = Number(st.credit_used != null ? st.credit_used : (c && c.credit_used) || 0);
  return {
    limit,
    used,
    left: limit - used,
    days: Number(st.credit_days != null ? st.credit_days : (c && c.credit_days) || 0),
    settle: st.settle_mode || (c && c.settle_mode) || '现款',
    locked: st.order_locked != null ? st.order_locked : (c && c.order_locked)
  };
}

function custLockTag(v) {
  return custLocked(v) ? '<span class="tag crit">已锁单</span>' : '<span class="tag good">正常</span>';
}

function custCreditCell(c) {
  const st = custCreditState(c);
  return `<div>¥${money(st.limit)}</div>
    <div class="muted">已用 ¥${money(st.used)} · 可用 ¥${money(st.left)}</div>`;
}

function custCreditCardHTML(c, canMg) {
  const st = custCreditState(c);
  return `<div class="card mt16" id="custCreditBox">
    <div class="card-h">授信与账期 <span class="spacer"></span>
      ${canMg ? `<button class="btn btn-sm" onclick="custCredit(${c.id}, 'detail')">编辑授信</button>` : ''}
    </div>
    <div class="card-b">
      <div class="grid cols-4">
        <div class="tile"><div class="label">授信额度</div><div class="value">¥${money(st.limit)}</div></div>
        <div class="tile"><div class="label">已用授信</div><div class="value">¥${money(st.used)}</div></div>
        <div class="tile"><div class="label">可用授信</div><div class="value">¥${money(st.left)}</div></div>
        <div class="tile"><div class="label">账期</div><div class="value">${st.days} 天</div></div>
      </div>
      <div class="flex mt8" style="flex-wrap:wrap;gap:12px">
        <span class="muted">结算方式</span>${st.settle === '赊销' ? '<span class="tag warn">赊销</span>' : '<span class="tag">现款</span>'}
        <span class="muted">返利分组</span><b>${esc(c.rebate_group || '—')}</b>
        <span class="muted">订单状态</span>${custLockTag(st.locked)}
        <span class="spacer"></span>
        ${canMg ? `<button class="btn btn-sm" onclick="custCreditLedger(${c.id}, 'custLedgerBox')">查看授信台账</button>
          <button class="btn btn-sm" onclick="custRecalc(${c.id})">重算授信</button>
          ${custLocked(st.locked)
            ? `<button class="btn btn-sm" onclick="custLockDo(${c.id}, false, 'detail')">解锁</button>`
            : `<button class="btn btn-sm danger" onclick="custLockDo(${c.id}, true, 'detail')">锁单</button>`}` : ''}
      </div>
      <div id="custLedgerBox"></div>
    </div>
  </div>`;
}

async function custCredit(id, from) {
  try {
    const c = await api('/customers/' + id);
    const st = custCreditState(c);
    openModal(`<div class="section-title">授信设置 · ${esc(c.name || '')}</div>
      <div class="grid cols-3 mb8">
        <div class="tile"><div class="label">授信额度</div><div class="value">¥${money(st.limit)}</div></div>
        <div class="tile"><div class="label">已用</div><div class="value">¥${money(st.used)}</div></div>
        <div class="tile"><div class="label">可用</div><div class="value">¥${money(st.left)}</div></div>
      </div>
      <div class="form-grid">
        <div class="field"><label>授信额度（元）</label><input id="cc_limit" type="number" min="0" step="0.01" value="${st.limit}"></div>
        <div class="field"><label>账期（天）</label><input id="cc_days" type="number" min="0" value="${st.days}"></div>
        <div class="field"><label>结算方式</label>
          <select id="cc_settle"><option value="现款" ${st.settle !== '赊销' ? 'selected' : ''}>现款</option><option value="赊销" ${st.settle === '赊销' ? 'selected' : ''}>赊销</option></select>
        </div>
        <div class="field"><label>订单锁定</label>
          <select id="cc_locked"><option value="0" ${custLocked(st.locked) ? '' : 'selected'}>正常</option><option value="1" ${custLocked(st.locked) ? 'selected' : ''}>锁单</option></select>
        </div>
      </div>
      <div class="hint">授信额度用于赊销下单占用；锁单后该客户无法新增订单。修改后可在台账查看占用与释放记录。</div>
      <div class="flex mt16" style="flex-wrap:wrap;gap:8px">
        <button class="btn btn-sm" onclick="custCreditLedger(${id}, 'cc_ledger')">刷新台账</button>
        <button class="btn btn-sm" onclick="custRecalc(${id})">重算授信</button>
        <span class="spacer"></span>
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn primary" onclick="custCreditSave(${id}, '${from || 'list'}')">保存</button>
      </div>
      <div id="cc_ledger"></div>`, 680);
    custCreditLedger(id, 'cc_ledger');
  } catch (e) {
    toast(e.message);
  }
}

async function custCreditSave(id, from) {
  try {
    const body = {
      credit_limit: Number(document.getElementById('cc_limit').value) || 0,
      credit_days: Number(document.getElementById('cc_days').value) || 0,
      settle_mode: document.getElementById('cc_settle').value,
      order_locked: document.getElementById('cc_locked').value === '1'
    };
    const r = await api('/customers/' + id + '/credit', { method: 'PUT', body });
    toast(r.note || '授信已更新');
    closeModal();
    go(from === 'detail' ? 'custDetail' : 'cust', from === 'detail' ? id : undefined);
  } catch (e) {
    toast(e.message);
  }
}

async function custLockDo(id, lock, from) {
  const tip = lock ? '确定锁定该客户？锁单后无法新增订单。' : '确定解锁该客户？';
  if (!confirm(tip)) return;
  try {
    await api('/customers/' + id + (lock ? '/lock' : '/unlock'), { method: 'POST', body: { reason: '' } });
    toast(lock ? '已锁单' : '已解锁');
    closeModal();
    if (from === 'detail') go('custDetail', id);
    else go('cust');
  } catch (e) {
    toast(e.message);
  }
}

async function custRecalc(id) {
  if (!confirm('按当前未结订单与回款重算授信占用？')) return;
  try {
    const r = await api('/customers/' + id + '/credit-recalc', { method: 'POST', body: {} });
    toast(r.note || '授信已重算');
    go('custDetail', id);
  } catch (e) {
    toast(e.message);
  }
}

async function custCreditLedger(id, boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  box.innerHTML = '<div class="loading">台账加载中…</div>';
  try {
    const rows = await api('/customers/' + id + '/credit-ledger');
    const typeMap = { occupy: '占用', release: '释放', payment: '回款', adjust: '调整' };
    const list = Array.isArray(rows) ? rows : (rows.items || []);
    box.innerHTML = `<div class="section-title mt16">授信台账</div>
      <div style="overflow-x:auto"><table>
        <thead><tr><th>时间</th><th>类型</th><th>金额</th><th>余额</th><th>订单号</th><th>备注</th></tr></thead>
        <tbody>${list.map(l => `<tr>
          <td>${l.created_at ? String(l.created_at).replace('T', ' ').slice(0, 16) : ''}</td>
          <td>${esc(typeMap[l.type] || l.type || '')}</td>
          <td class="num">${Number(l.amount) < 0 ? '' : '+'}¥${money(Math.abs(Number(l.amount) || 0))}</td>
          <td class="num">¥${money(l.balance_after)}</td>
          <td>${esc(l.order_no || '')}</td>
          <td>${esc(l.note || '')}</td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">暂无台账记录</div></td></tr>'}</tbody>
      </table></div>`;
  } catch (e) {
    box.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}
