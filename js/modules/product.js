// 模块：产品 SKU 与价格
let PROD_ROWS = [];
let PROD_CATS = [];

function prodCatName(code) {
  if (!code) return '未分类';
  const c = PROD_CATS.find(x => x.code === code);
  if (c) return c.name || c.code;
  const fallback = { vinegar_bulk: '散装醋', gift: '礼盒', derived: '衍生品', material: '物料' };
  return fallback[code] || code;
}

function prodCatOptions(cur, blankLabel) {
  const opts = [`<option value="">${esc(blankLabel || '未分类')}</option>`];
  PROD_CATS.forEach(c => {
    opts.push(`<option value="${esc(c.code)}" ${c.code === cur ? 'selected' : ''}>${esc(c.name || c.code)}</option>`);
  });
  return opts.join('');
}

PAGES_MAP['prod'] = async () => {
  PROD_ROWS = await api('/products');
  PROD_CATS = await api('/products/categories').catch(() => []);
  if (!Array.isArray(PROD_CATS) || !PROD_CATS.length) {
    // 后端 categories 未就绪时，从商品自身分类兜底
    const seen = {};
    PROD_ROWS.forEach(p => { if (p.cat_code && !seen[p.cat_code]) { seen[p.cat_code] = 1; PROD_CATS.push({ code: p.cat_code, name: '' }); } });
  }
  const catOpts = ['<option value="">全部分类</option>'].concat(
    PROD_CATS.map(c => `<option value="${esc(c.code)}">${esc(c.name || c.code)}（${c.sku_count || 0}）</option>`)
  ).join('');
  return `
    <div class="toolbar">
      <input id="prodKw" placeholder="搜索产品名称 / 存货编码" oninput="prodApplyFilter()" style="width:220px" />
      <select id="prodCatFilter" onchange="prodApplyFilter()" style="width:170px">${catOpts}</select>
      <span class="spacer"></span>
      <button class="btn" onclick="xlOpen('product')">导入</button>
      <a class="btn" href="/app/photo.html" target="_blank" rel="noopener">图片收集</a>
      <button class="btn" onclick="prodBatchPrice()">批量调价</button>
      <button class="btn primary" onclick="prodForm(null)">＋ 新增产品</button>
    </div>
    <div class="card">
      <table id="prodTbl">
        <thead><tr><th>产品名称</th><th>存货编码</th><th>分类</th><th>规格 / 单位</th><th>起订量</th><th>价格(元)</th><th>库存</th><th>状态</th><th>标记</th><th>操作</th></tr></thead>
        <tbody>
          ${PROD_ROWS.map(p => {
            const marks = [];
            const spec = String(p.spec || '').trim();
            const unit = String(p.unit || '箱').trim();
            const unitWords = ['瓶', '箱', '桶', '盒', '袋', '个', '件', '组', '罐', '包', '支'];
            const specTxt = spec && spec !== unit && !unitWords.includes(spec) ? spec + ' / ' : '';
            if (p.is_gift) marks.push('赠品');
            if (p.seasonal) marks.push('季节性');
            return `
            <tr data-kw="${esc((p.sku || '') + ' ' + (p.name || '')).toLowerCase()}" data-cat="${esc(p.cat_code || '')}">
              <td>${esc(p.name)}${p.image ? ' <span class="muted">[图]</span>' : ''}</td>
              <td class="num">${esc(p.sku)}</td>
              <td>${esc(prodCatName(p.cat_code) || p.category || '')}</td>
              <td>${esc(specTxt)}${esc(unit)}</td>
              <td class="num">${p.min_order_qty || 1}</td>
              <td class="num">${money(p.dist_price)}<div class="sub">零售 ${money(p.retail_price)}</div></td>
              <td class="num">${p.available == null ? '<span class="muted">未建档</span>' : p.available}</td>
              <td>${statusTag(p.status)}</td>
              <td>${marks.length ? marks.map(m => `<span class="tag blue">${m}</span>`).join(' ') : '<span class="muted">-</span>'}</td>
              <td class="row-actions"><span class="link" onclick="prodForm(${p.id})">编辑</span><span class="link danger" onclick="prodDel(${p.id})">删除</span></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      ${PROD_ROWS.length ? '' : '<div class="empty">暂无产品</div>'}
    </div>
    <div class="kpi-note mt8">注：破损补偿按发货数量 × 比例，瓶装 0.5% / 袋装 2%，季度结束次月货补。</div>`;
};

function prodApplyFilter() {
  const kw = (document.getElementById('prodKw').value || '').trim().toLowerCase();
  const cat = document.getElementById('prodCatFilter').value;
  document.querySelectorAll('#prodTbl tbody tr').forEach(tr => {
    const okKw = !kw || (tr.dataset.kw || '').includes(kw);
    const okCat = !cat || tr.dataset.cat === cat;
    tr.style.display = okKw && okCat ? '' : 'none';
  });
}

function prodForm(id) {
  const p = id ? PROD_ROWS.find(r => r.id === id) : null;
  const v = p || {};
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${p ? '编辑产品' : '新增产品'}</h3>
    <div class="form-grid">
      <div><label>存货编码 *</label><input id="f_sku" value="${esc(v.sku || '')}" /></div>
      <div><label>产品名称 *</label><input id="f_name" value="${esc(v.name || '')}" /></div>
      <div><label>商品分类</label><select id="f_cat_code">${prodCatOptions(v.cat_code || '', '未分类')}</select></div>
      <div><label>旧分类</label><select id="f_cat">${sel(['醋类', '饮品类', '酱油类', '料酒类', '食用油类', '礼盒类', '其他'], v.category || '醋类')}</select></div>
      <div><label>规格</label><input id="f_spec" value="${esc(v.spec || '')}" placeholder="如 500ml 瓶" /></div>
      <div><label>单位</label><input id="f_unit" value="${esc(v.unit || '箱')}" placeholder="箱 / 瓶 / 袋" /></div>
      <div><label>箱规数量</label><input id="f_packqty" type="number" min="1" value="${v.pack_qty || ''}" placeholder="如 12" /></div>
      <div><label>包装说明</label><input id="f_pack" value="${esc(v.packing || '')}" placeholder="如 12 瓶/箱" /></div>
      <div><label>起订量</label><input id="f_minqty" type="number" min="1" value="${v.min_order_qty || 1}" /></div>
      <div><label>经销商价(元)</label><input id="f_dist" type="number" step="0.01" value="${v.dist_price || ''}" /></div>
      <div><label>零售价(元)</label><input id="f_retail" type="number" step="0.01" value="${v.retail_price || ''}" /></div>
      <div><label>库存预警线</label><input id="f_alert" type="number" min="0" value="${v.stock_alert || 0}" /></div>
      <div class="full"><label>图片 URL</label><input id="f_image" value="${esc(v.image || '')}" placeholder="/uploads/xx.jpg 或 https://…" /></div>
      <div><label>状态</label><select id="f_status">${sel(['在售', '下架'], v.status || '在售')}</select></div>
      <div><label>标记</label>
        <div class="flex">
          <label class="inline"><input type="checkbox" id="f_gift" ${v.is_gift ? 'checked' : ''}/> 礼盒/赠品</label>
          <label class="inline"><input type="checkbox" id="f_seasonal" ${v.seasonal ? 'checked' : ''}/> 季节性</label>
        </div>
      </div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="prodSave(${p ? p.id : 'null'})">保存</button>
    </div>`, 720);
}

async function prodSave(id) {
  const body = {
    sku: document.getElementById('f_sku').value.trim(),
    name: document.getElementById('f_name').value.trim(),
    category: document.getElementById('f_cat').value,
    cat_code: document.getElementById('f_cat_code').value,
    spec: document.getElementById('f_spec').value.trim(),
    unit: document.getElementById('f_unit').value.trim() || '箱',
    pack_qty: Number(document.getElementById('f_packqty').value) || 1,
    packing: document.getElementById('f_pack').value.trim(),
    min_order_qty: Number(document.getElementById('f_minqty').value) || 1,
    dist_price: Number(document.getElementById('f_dist').value) || 0,
    retail_price: Number(document.getElementById('f_retail').value) || 0,
    stock_alert: Number(document.getElementById('f_alert').value) || 0,
    image: document.getElementById('f_image').value.trim(),
    is_gift: document.getElementById('f_gift').checked,
    seasonal: document.getElementById('f_seasonal').checked,
    status: document.getElementById('f_status').value,
  };
  if (!body.sku || !body.name) { toast('存货编码和产品名称不能为空'); return; }
  try {
    await api(id ? '/products/' + id : '/products', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('prod');
  } catch (e) { toast(e.message); }
}

async function prodDel(id) {
  if (!confirm('确定删除该产品？')) return;
  try { await api('/products/' + id, { method: 'DELETE' }); toast('已删除'); go('prod'); }
  catch (e) { toast(e.message); }
}

// ---------------- 批量调价 ----------------
function prodBatchPrice() {
  const catOpts = ['<option value="">全部产品</option>'].concat(
    PROD_CATS.map(c => `<option value="${esc(c.code)}">${esc(c.name || c.code)}</option>`)
  ).join('');
  openModal(`
    <h3>批量调价</h3>
    <div class="form-grid">
      <div><label>调价范围</label><select id="bp_cat">${catOpts}</select></div>
      <div><label>调价方式</label><select id="bp_mode" onchange="prodBatchMode()">
        <option value="percent">按百分比</option>
        <option value="fixed">设为固定价</option>
      </select></div>
      <div id="bp_pct_box"><label>涨降幅（%）</label><input id="bp_pct" type="number" step="0.01" value="0" placeholder="正数上涨，负数下降" /></div>
      <div id="bp_fixed_box" style="display:none"><label>固定经销商价（元）</label><input id="bp_price" type="number" step="0.01" min="0" /></div>
    </div>
    <div class="hint mt8" id="bp_hint">按分类或全部 SKU 统一调整经销商价，提交前请确认变化范围。</div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="prodBatchSave()">执行调价</button>
    </div>`);
}

function prodBatchMode() {
  const mode = document.getElementById('bp_mode').value;
  document.getElementById('bp_pct_box').style.display = mode === 'percent' ? '' : 'none';
  document.getElementById('bp_fixed_box').style.display = mode === 'fixed' ? '' : 'none';
}

async function prodBatchSave() {
  const mode = document.getElementById('bp_mode').value;
  const cat = document.getElementById('bp_cat').value;
  let body;
  if (mode === 'percent') {
    const pct = Number(document.getElementById('bp_pct').value);
    if (!pct) { toast('请填写非 0 的调价百分比'); return; }
    body = {
      mode: 'percent',
      raise_percent: pct,
      cat_code: cat || '',
      items: cat ? [] : PROD_ROWS.map(p => ({ product_id: p.id })),
    };
  } else {
    const price = Number(document.getElementById('bp_price').value);
    if (!(price >= 0) || document.getElementById('bp_price').value === '') { toast('请填写固定经销商价'); return; }
    const items = PROD_ROWS.filter(p => !cat || p.cat_code === cat).map(p => ({ product_id: p.id, dist_price: price }));
    if (!items.length) { toast('该范围内没有产品'); return; }
    body = { mode: 'set', items };
  }
  try {
    const r = await api('/products/batch-price', { method: 'POST', body });
    closeModal();
    toast(`已更新 ${r.updated || 0} 个 SKU`);
    go('prod');
  } catch (e) { toast(e.message); }
}
