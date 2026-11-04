// 模块：库存（每日早间从 ERP 导入，白天下单自动扣减，晚间导出回传 ERP 对账）
let STOCK_ROWS = [];

// 数量格式化：整数不带小数点，小数保留 2 位
function qtyFmt(n) {
  const v = Number(n || 0);
  return Number.isInteger(v) ? v.toLocaleString('zh-CN') : v.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

PAGES_MAP['stock'] = async () => {
  STOCK_ROWS = await api('/stock');
  const cats = [...new Set(STOCK_ROWS.map(s => s.category).filter(Boolean))];
  return `
    <div class="toolbar">
      <input id="stockSearch" placeholder="搜索货品名称 / 存货编码" oninput="stockFilter()" style="width:220px" />
      <select id="stockCat" onchange="stockFilter()">
        <option value="">全部分类</option>
        ${cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
      </select>
      <span class="spacer"></span>
      <button class="btn" onclick="stockExport()">⬇ 导出库存</button>
      <button class="btn primary" onclick="document.getElementById('stockFile').click()">📥 导入库存(ERP)</button>
      <input type="file" id="stockFile" accept=".xlsx,.xls" style="display:none" onchange="stockImport(this)" />
    </div>
    <div class="card">
      <table id="stockTbl">
        <thead><tr><th>存货编码</th><th>货品名称</th><th>分类</th><th>计量单位</th><th>库存数量</th><th>安全库存</th><th>可售数量</th><th>当日初始</th><th>操作</th></tr></thead>
        <tbody>
          ${STOCK_ROWS.map((s, i) => `
            <tr data-idx="${i}">
              <td class="num">${esc(s.sku)}</td>
              <td>${esc(s.name)}</td>
              <td>${esc(s.category)}</td>
              <td>${esc(s.spec)}</td>
              <td class="num" style="${s.quantity < s.safety_stock ? 'color:#d03b3b;font-weight:600' : ''}">${qtyFmt(s.quantity)}</td>
              <td class="num">${qtyFmt(s.safety_stock)}</td>
              <td class="num" style="${s.available < 0 ? 'color:#d03b3b;font-weight:600' : ''}">${qtyFmt(s.available)}</td>
              <td class="num">${qtyFmt(s.initial_qty)}</td>
              <td class="row-actions"><span class="link" onclick="stockEdit(${s.id})">编辑</span></td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${STOCK_ROWS.length ? '' : '<div class="empty">暂无库存数据，请先「导入库存」</div>'}
    </div>
    <div class="kpi-note mt8">每天早上从 ERP 导入<b>现存量</b>；白天下单自动扣减（数量+赠品）；晚上导出剩余库存传回 ERP 对账。<b style="color:#d03b3b">可售数量为负 = 已超卖、需补货</b>。下单超过现存量时客户会收到「可能延长送货周期」提示（不阻断下单）。</div>`;
};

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

// 手动调整库存 / 安全库存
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
