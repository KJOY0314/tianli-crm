// 模块：库存（每日早间从 ERP 导入，白天下单自动扣减，晚间导出回传 ERP 对账）
let STOCK_ROWS = [];
let STOCK_ALERTS = [];
let STOCK_MOVES = [];
let STOCK_INIT_ROWS = [];
let STOCK_PENDING = [];   // 回滚回补待确认

// 数量格式化：整数不带小数点，小数保留 2 位
function qtyFmt(n) {
  const v = Number(n || 0);
  return Number.isInteger(v) ? v.toLocaleString('zh-CN') : v.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

function stockTime(t) {
  if (!t) return '-';
  return String(t).replace('T', ' ').slice(0, 16);
}

function stockLogQty(n) {
  const v = Number(n || 0);
  return (v > 0 ? '+' : '') + qtyFmt(v);
}

PAGES_MAP['stock'] = async () => {
  const [rows, alerts, pending] = await Promise.all([
    api('/stock'),
    api('/stock/alerts').catch(() => []),
    api('/stock/rollback-pending').catch(() => []),
  ]);
  STOCK_ROWS = rows || [];
  STOCK_PENDING = Array.isArray(pending) ? pending : [];
  STOCK_ALERTS = Array.isArray(alerts) ? alerts : (alerts.items || []);
  STOCK_MOVES = [];   // 每次进入页面重新加载流水，避免重新进入时卡在“加载中”
  const cats = [...new Set(STOCK_ROWS.map(s => s.category).filter(Boolean))];
  const totalQty = STOCK_ROWS.reduce((a, s) => a + Number(s.quantity || 0), 0);
  const productOpts = STOCK_ROWS.map(s => `<option value="${s.product_id}">${esc(s.sku)} ${esc(s.name)}</option>`).join('');
  return `
    ${STOCK_PENDING.length ? `
    <div class="card mb16" style="border-left:3px solid #c8a15a;background:#fffaf0">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <b>待确认回补 ${STOCK_PENDING.length} 条</b>
        <span class="muted">导入批次回滚后，原订单占用的库存不会自动退回，需要确认后才入账。</span>
        <span class="spacer"></span>
        <button class="btn" onclick="stockPendingList()">查看并处理</button>
      </div>
    </div>` : ''}
    <div class="grid cols-3 mb16">
      <div class="tile"><div class="label">SKU 数</div><div class="value">${STOCK_ROWS.length}</div></div>
      <div class="tile"><div class="label">预警数</div><div class="value" style="${STOCK_ALERTS.length ? 'color:#d03b3b' : ''}">${STOCK_ALERTS.length}</div></div>
      <div class="tile"><div class="label">库存总量</div><div class="value">${qtyFmt(totalQty)}</div></div>
    </div>
    <div class="tabs">
      <div class="tab active" onclick="stockTab(this,'overview')">库存总览</div>
      <div class="tab" onclick="stockTab(this,'moves')">库存流水</div>
      <div class="tab" onclick="stockTab(this,'alerts')">预警（${STOCK_ALERTS.length}）</div>
      <div class="tab" onclick="stockTab(this,'initial')">期初导入</div>
    </div>

    <div class="tabpane on" id="stockPane_overview">
      <div class="toolbar">
        <input id="stockSearch" placeholder="搜索货品名称 / 存货编码" oninput="stockFilter()" style="width:220px" />
        <select id="stockCat" onchange="stockFilter()">
          <option value="">全部分类</option>
          ${cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
        </select>
        <span class="spacer"></span>
        <button class="btn" onclick="stockAdjust()">手工调整</button>
        <button class="btn" onclick="stockExport()">⬇ 导出库存</button>
        <button class="btn primary" onclick="document.getElementById('stockFile').click()">📥 导入库存(ERP)</button>
        <input type="file" id="stockFile" accept=".xlsx,.xls" style="display:none" onchange="stockImport(this)" />
      </div>
      <div class="card">
        <table id="stockTbl">
          <thead><tr><th>货品名称</th><th>存货编码</th><th>分类</th><th>计量单位</th><th>库存数量</th><th>安全库存</th><th>可售数量</th><th>当日初始</th><th>操作</th></tr></thead>
          <tbody>
            ${STOCK_ROWS.map((s, i) => `
              <tr data-idx="${i}">
                <td>${esc(s.name)}</td>
                <td class="num">${esc(s.sku)}</td>
                <td>${esc(s.category)}</td>
                <td>${esc(s.spec)}</td>
                <td class="num" style="${s.quantity < s.safety_stock ? 'color:#d03b3b;font-weight:600' : ''}">${qtyFmt(s.quantity)}</td>
                <td class="num">${qtyFmt(s.safety_stock)}</td>
                <td class="num" style="${s.available < 0 ? 'color:#d03b3b;font-weight:600' : ''}">${qtyFmt(s.available)}</td>
                <td class="num">${qtyFmt(s.initial_qty)}</td>
                <td class="row-actions">
                  <span class="link" onclick="stockAdjust(${s.product_id})">调库存</span>
                  <span class="link" onclick="stockEdit(${s.id})">编辑</span>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
        ${STOCK_ROWS.length ? '' : '<div class="empty">暂无库存数据，请先「导入库存」</div>'}
      </div>
      <div class="kpi-note mt8">每天早上从 ERP 导入<b>现存量</b>；白天下单自动扣减（数量+赠品）；晚上导出剩余库存传回 ERP 对账。<b style="color:#d03b3b">可售数量为负 = 已超卖、需补货</b>。下单超过现存量时客户会收到「可能延长送货周期」提示（不阻断下单）。</div>
    </div>

    <div class="tabpane" id="stockPane_moves">
      <div class="toolbar">
        <select id="mvProd" style="width:200px"><option value="">全部商品</option>${productOpts}</select>
        <select id="mvType">
          <option value="">全部类型</option>
          <option>订单扣减</option><option>回补</option><option>合同</option>
          <option>售后补发</option><option>手工调整</option><option>期初导入</option>
        </select>
        <input id="mvFrom" type="date" />
        <input id="mvTo" type="date" />
        <input id="mvQ" placeholder="搜索商品/备注" style="width:170px" />
        <button class="btn" onclick="stockLoadMoves()">查询</button>
        <span class="spacer"></span>
        <span class="muted">最近 200 条</span>
      </div>
      <div class="card" id="stockMovesBox"><div class="loading">加载中…</div></div>
    </div>

    <div class="tabpane" id="stockPane_alerts">
      <div class="card">
        <table>
          <thead><tr><th>货品名称</th><th>存货编码</th><th>分类</th><th>单位</th><th>库存</th><th>安全库存</th><th>预警线</th><th>可售</th><th>预警原因</th><th>操作</th></tr></thead>
          <tbody>
            ${STOCK_ALERTS.map(a => `
              <tr>
                <td>${esc(a.name)}</td>
                <td class="num">${esc(a.sku)}</td>
                <td>${esc(a.category || '')}</td>
                <td>${esc(a.unit || a.spec || '')}</td>
                <td class="num">${qtyFmt(a.quantity)}</td>
                <td class="num">${qtyFmt(a.safety_stock)}</td>
                <td class="num">${qtyFmt(a.stock_alert)}</td>
                <td class="num" style="color:#d03b3b">${qtyFmt(a.available)}</td>
                <td><span class="tag warn">${esc(a.alert_reason || '低于安全库存')}</span></td>
                <td class="row-actions"><span class="link" onclick="stockAdjust(${a.id})">补货调整</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
        ${STOCK_ALERTS.length ? '' : '<div class="empty">暂无预警，库存充足</div>'}
      </div>
    </div>

    <div class="tabpane" id="stockPane_initial">
      <div class="card">
        <div class="card-h">期初库存导入</div>
        <div class="card-b">
          <div class="muted mb8">粘贴格式：每行 <b>存货编码,数量,安全库存</b>（逗号或制表符分隔，安全库存可省略）。</div>
          <textarea id="initPaste" rows="4" style="width:100%" placeholder="TL001,120,10&#10;TL002,80"></textarea>
          <div class="mt8">
            <button class="btn" onclick="stockInitParse()">解析粘贴内容</button>
            <button class="btn" onclick="stockInitAddRow()">＋ 添加一行</button>
          </div>
        </div>
      </div>
      <div class="card mt16">
        <div class="card-h">待导入明细 <span class="muted" id="initCount">0</span></div>
        <div class="card-b" id="stockInitBox"></div>
        <div class="card-b" style="text-align:right"><button class="btn primary" onclick="stockInitSave()">提交期初库存</button></div>
      </div>
    </div>`;
};

function stockTab(el, name) {
  tab(el);
  if (name === 'moves' && !STOCK_MOVES.length) stockLoadMoves();
  if (name === 'initial') stockInitRender();
}

// 文本 + 分类过滤
function stockFilter() {
  const text = (document.getElementById('stockSearch').value || '').trim();
  const cat = document.getElementById('stockCat').value;
  document.querySelectorAll('#stockTbl tbody tr').forEach(tr => {
    const s = STOCK_ROWS[Number(tr.dataset.idx)];
    if (!s) return;
    const okCat = !cat || s.category === cat;
    const okText = !text || (s.name || '').includes(text) || (s.sku || '').includes(text);
    tr.style.display = (okCat && okText) ? '' : 'none';
  });
}

// ---------------- 库存流水 ----------------
async function stockLoadMoves() {
  const box = document.getElementById('stockMovesBox');
  if (!box) return;
  box.innerHTML = '<div class="loading">加载中…</div>';
  const qs = [];
  const pid = document.getElementById('mvProd').value;
  const type = document.getElementById('mvType').value;
  const from = document.getElementById('mvFrom').value;
  const to = document.getElementById('mvTo').value;
  const kw = (document.getElementById('mvQ').value || '').trim();
  if (pid) qs.push('product_id=' + encodeURIComponent(pid));
  if (type) qs.push('type=' + encodeURIComponent(type));
  if (from) qs.push('from=' + encodeURIComponent(from));
  if (to) qs.push('to=' + encodeURIComponent(to));
  if (kw) qs.push('q=' + encodeURIComponent(kw));
  try {
    STOCK_MOVES = await api('/stock/moves' + (qs.length ? '?' + qs.join('&') : ''));
    if (!Array.isArray(STOCK_MOVES)) STOCK_MOVES = STOCK_MOVES.items || [];
    box.innerHTML = `
      <table>
        <thead><tr><th>时间</th><th>商品</th><th>类型</th><th>数量</th><th>调整前</th><th>调整后</th><th>关联</th><th>备注</th><th>操作人</th></tr></thead>
        <tbody>
          ${STOCK_MOVES.map(m => `
            <tr>
              <td class="num">${esc(stockTime(m.created_at))}</td>
              <td>${esc(m.sku || '')} ${esc(m.product_name || '')}</td>
              <td>${esc(m.type || '')}</td>
              <td class="num" style="color:${Number(m.qty) >= 0 ? '#1a7f37' : '#d03b3b'}">${stockLogQty(m.qty)}</td>
              <td class="num">${qtyFmt(m.before_qty)}</td>
              <td class="num">${qtyFmt(m.after_qty)}</td>
              <td>${esc(m.ref_type || '')}${m.ref_id ? ' #' + m.ref_id : ''}</td>
              <td>${esc(m.note || '')}</td>
              <td>${esc(m.operator_name || '')}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${STOCK_MOVES.length ? '' : '<div class="empty">没有符合条件的流水</div>'}`;
  } catch (e) {
    box.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

// ---------------- 手工调整（正负数量） ----------------
function stockAdjust(productId) {
  const selId = productId || (STOCK_ROWS[0] && STOCK_ROWS[0].product_id);
  const cur = STOCK_ROWS.find(s => s.product_id === selId || s.id === selId);
  openModal(`
    <h3>手工调整库存</h3>
    <div class="kpi-note mb8">${cur ? '当前库存 ' + qtyFmt(cur.quantity) + ' · ' + esc(cur.sku || '') + ' ' + esc(cur.name || '') : ''}</div>
    <div class="form-grid">
      <div class="full"><label>商品</label>
        <select id="adj_pid">
          ${STOCK_ROWS.map(s => `<option value="${s.product_id}" ${s.product_id === selId ? 'selected' : ''}>${esc(s.sku)} ${esc(s.name)}</option>`).join('')}
        </select>
      </div>
      <div><label>调整数量（正入负出）*</label><input id="adj_delta" type="number" step="1" placeholder="如 10 或 -5" /></div>
      <div><label>备注</label><input id="adj_note" placeholder="如 盘盈 / 破损报废" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="stockAdjustSave()">提交</button>
    </div>`);
}

async function stockAdjustSave() {
  const body = {
    product_id: Number(document.getElementById('adj_pid').value),
    delta: Number(document.getElementById('adj_delta').value),
    note: document.getElementById('adj_note').value.trim(),
  };
  if (!body.product_id) { toast('请选择商品'); return; }
  if (!body.delta) { toast('调整数量不能为 0'); return; }
  try {
    const r = await api('/stock/adjust', { method: 'POST', body });
    closeModal();
    toast('库存已调整' + (r.after_qty != null ? '，现有 ' + qtyFmt(r.after_qty) : ''));
    go('stock');
  } catch (e) { toast(e.message); }
}

// 修改库存数量 / 安全库存（绝对值）
function stockEdit(id) {
  const s = STOCK_ROWS.find(x => x.id === id);
  if (!s) return;
  openModal(`
    <h3>调整库存 · ${esc(s.name)}</h3>
    <div class="kpi-note mb8">存货编码 ${esc(s.sku)} · 计量单位 ${esc(s.spec || '箱')}</div>
    <div class="form-grid">
      <div><label>库存数量</label><input id="st_qty" type="number" step="1" value="${s.quantity}" /></div>
      <div><label>安全库存（冗余量）</label><input id="st_safety" type="number" step="1" value="${s.safety_stock}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="stockSave(${id})">保存</button>
    </div>`);
}

async function stockSave(id) {
  const quantity = Number(document.getElementById('st_qty').value) || 0;
  const safety_stock = Number(document.getElementById('st_safety').value) || 0;
  try {
    await api('/stock/' + id, { method: 'PUT', body: { quantity, safety_stock } });
    closeModal(); toast('已保存'); go('stock');
  } catch (e) { toast(e.message); }
}

// ---------------- 期初导入 ----------------
function stockInitAddRow(productId, quantity, safety) {
  const pid = Number(productId) || (STOCK_ROWS[0] && STOCK_ROWS[0].product_id);
  if (!pid) { toast('没有可导入的产品'); return; }
  STOCK_INIT_ROWS.push({ product_id: pid, quantity: Number(quantity) || 0, safety_stock: Number(safety) || 0 });
  stockInitRender();
}

function stockInitParse() {
  const text = document.getElementById('initPaste').value || '';
  const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (!lines.length) { toast('请先粘贴内容'); return; }
  let ok = 0, fail = 0;
  lines.forEach(line => {
    const parts = line.split(/[,\t，]/).map(x => x.trim());
    const key = parts[0] || '';
    const qty = Number(parts[1]);
    if (!key || !Number.isFinite(qty)) { fail++; return; }
    const p = STOCK_ROWS.find(s => String(s.sku) === key || String(s.name) === key);
    if (!p) { fail++; return; }
    STOCK_INIT_ROWS.push({ product_id: p.product_id, quantity: qty, safety_stock: Number(parts[2]) || 0 });
    ok++;
  });
  document.getElementById('initPaste').value = '';
  toast(`已解析 ${ok} 行${fail ? '，' + fail + ' 行未匹配' : ''}`);
  stockInitRender();
}

function stockInitRender() {
  const box = document.getElementById('stockInitBox');
  if (!box) return;
  const cnt = document.getElementById('initCount');
  if (cnt) cnt.textContent = STOCK_INIT_ROWS.length + ' 行';
  if (!STOCK_INIT_ROWS.length) {
    box.innerHTML = '<div class="empty">暂未添加明细，可粘贴或逐行添加</div>';
    return;
  }
  box.innerHTML = `
    <table>
      <thead><tr><th>商品</th><th>期初数量</th><th>安全库存</th><th>操作</th></tr></thead>
      <tbody>
        ${STOCK_INIT_ROWS.map((it, i) => `
          <tr>
            <td>
              <select onchange="stockInitSet(${i},'product_id',this.value)">
                ${STOCK_ROWS.map(s => `<option value="${s.product_id}" ${s.product_id === it.product_id ? 'selected' : ''}>${esc(s.sku)} ${esc(s.name)}</option>`).join('')}
              </select>
            </td>
            <td><input type="number" value="${it.quantity}" onchange="stockInitSet(${i},'quantity',this.value)" style="width:100px" /></td>
            <td><input type="number" value="${it.safety_stock}" onchange="stockInitSet(${i},'safety_stock',this.value)" style="width:100px" /></td>
            <td class="row-actions"><span class="link danger" onclick="stockInitDel(${i})">删除</span></td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

function stockInitSet(i, field, val) {
  if (!STOCK_INIT_ROWS[i]) return;
  STOCK_INIT_ROWS[i][field] = Number(val) || 0;
}

function stockInitDel(i) {
  STOCK_INIT_ROWS.splice(i, 1);
  stockInitRender();
}

async function stockInitSave() {
  if (!STOCK_INIT_ROWS.length) { toast('请先添加期初明细'); return; }
  if (!confirm(`确认导入 ${STOCK_INIT_ROWS.length} 条期初库存？导入后库存数量将被覆盖。`)) return;
  try {
    const r = await api('/stock/initial', { method: 'POST', body: { items: STOCK_INIT_ROWS } });
    toast('✅ 已导入期初库存 ' + (r.count || 0) + ' 条');
    STOCK_INIT_ROWS = [];
    go('stock');
  } catch (e) { toast(e.message); }
}

// 导入库存（ERP 每日早间）
async function stockImport(input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  toast('正在导入库存，请稍候…');
  try {
    const data = await new Promise((res, rej) => {
      const rd = new FileReader();
      rd.onload = () => res(rd.result);
      rd.onerror = () => rej(new Error('读取文件失败'));
      rd.readAsDataURL(f);
    });
    const r = await api('/import/stock', { method: 'POST', body: { data } });
    toast('✅ 已导入库存 ' + r.count + ' 条' + (r.skipped ? '（跳过 ' + r.skipped + ' 条未匹配）' : ''));
    go('stock');
  } catch (e) { toast(e.message); }
}

// 导出库存（晚间回传 ERP 对账）
function stockExport() {
  if (!STOCK_ROWS.length) { toast('没有可导出的库存'); return; }
  const rows = STOCK_ROWS.map(s => ({
    '存货编码': s.sku,
    '存货名称': s.name,
    '计量单位': s.spec,
    '库存数量': s.quantity,
    '安全库存': s.safety_stock,
  }));
  downloadCSV('库存_' + today() + '.csv', rows);
  toast('已导出库存 ' + rows.length + ' 条');
}

// ---------------- 回滚回补：待确认列表 ----------------
async function stockPendingList() {
  STOCK_PENDING = await api('/stock/rollback-pending');
  const rows = STOCK_PENDING.map(x => `
    <tr>
      <td>${esc(x.product_name || '')}</td>
      <td class="num">${esc(x.sku || '')}</td>
      <td class="num">${qtyFmt(x.qty)}</td>
      <td class="muted">${esc(x.order_no || '')}</td>
      <td class="muted">${stockTime(x.created_at)}</td>
      <td>
        <a class="link" onclick="stockPendingDecide(${x.id}, true)">确认回补</a>
        <a class="link" href="javascript:;" style="color:#8a8a8a" onclick="stockPendingDecide(${x.id}, false)">不补</a>
      </td>
    </tr>`).join('');
  openModal(`
    <h3>待确认回补</h3>
    <p class="muted">确认后按正数入账，库存流水会留一条「回滚回补」记录；不补则标记为已驳回，库存不变。</p>
    <div class="card"><table>
      <thead><tr><th>货品</th><th>存货编码</th><th>数量</th><th>原订单</th><th>产生时间</th><th>操作</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="empty">没有待确认的回补</td></tr>'}</tbody>
    </table></div>
    <div class="modal-actions"><button class="btn" onclick="closeModal()">关闭</button></div>
  `, 720);
}

async function stockPendingDecide(id, approve) {
  try {
    await api('/stock/rollback-pending/' + id + '/decide', { method: 'POST', body: { approve } });
    toast(approve ? '已确认回补，库存已更新' : '已标记为不补');
    closeModal();
    go('stock');
  } catch (e) { toast(e.message || '操作失败', 'err'); }
}
