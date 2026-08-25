// 模块：产品 SKU 与价格
let PROD_ROWS = [];

PAGES_MAP['prod'] = async () => {
  PROD_ROWS = await api('/products');
  return `
    <div class="toolbar">
      <input placeholder="搜索产品名称 / 存货编码" oninput="filterTable(this,'prodTbl')" style="width:240px" />
      <span class="spacer"></span>
      <button class="btn primary" onclick="prodForm(null)">＋ 新增产品</button>
    </div>
    <div class="card">
      <table id="prodTbl">
        <thead><tr><th>存货编码</th><th>产品名称</th><th>分类</th><th>规格</th><th>箱规</th><th>经销商价(元/箱)</th><th>商超价(元/箱)</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          ${PROD_ROWS.map(p => `
            <tr>
              <td class="num">${esc(p.sku)}</td>
              <td>${esc(p.name)}</td>
              <td>${esc(p.category)}</td>
              <td>${esc(p.spec)}</td>
              <td>${esc(p.packing)}</td>
              <td class="num">${money(p.dist_price)}</td>
              <td class="num">${money(p.retail_price)}</td>
              <td>${statusTag(p.status)}</td>
              <td class="row-actions"><span class="link" onclick="prodForm(${p.id})">编辑</span><span class="link danger" onclick="prodDel(${p.id})">删除</span></td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${PROD_ROWS.length ? '' : '<div class="empty">暂无产品</div>'}
    </div>
    <div class="kpi-note mt8">注：破损补偿按发货数量 × 比例，瓶装 0.5% / 袋装 2%，季度结束次月货补。</div>`;
};

function prodForm(id) {
  const p = id ? PROD_ROWS.find(r => r.id === id) : null;
  const v = p || {};
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${p ? '编辑产品' : '新增产品'}</h3>
    <div class="form-grid">
      <div><label>存货编码 *</label><input id="f_sku" value="${esc(v.sku || '')}" /></div>
      <div><label>产品名称 *</label><input id="f_name" value="${esc(v.name || '')}" /></div>
      <div><label>分类</label><select id="f_cat">${sel(['醋类', '饮品类'], v.category || '醋类')}</select></div>
      <div><label>规格</label><input id="f_spec" value="${esc(v.spec || '')}" placeholder="如 500ml 瓶" /></div>
      <div><label>箱规</label><input id="f_pack" value="${esc(v.packing || '')}" placeholder="如 12 瓶/箱" /></div>
      <div><label>经销商价(元/箱)</label><input id="f_dist" type="number" step="0.01" value="${v.dist_price || ''}" /></div>
      <div><label>商超价(元/箱)</label><input id="f_retail" type="number" step="0.01" value="${v.retail_price || ''}" /></div>
      <div><label>状态</label><select id="f_status">${sel(['在售', '下架'], v.status || '在售')}</select></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="prodSave(${p ? p.id : 'null'})">保存</button>
    </div>`);
}

async function prodSave(id) {
  const body = {
    sku: document.getElementById('f_sku').value.trim(),
    name: document.getElementById('f_name').value.trim(),
    category: document.getElementById('f_cat').value,
    spec: document.getElementById('f_spec').value.trim(),
    packing: document.getElementById('f_pack').value.trim(),
    dist_price: Number(document.getElementById('f_dist').value) || 0,
    retail_price: Number(document.getElementById('f_retail').value) || 0,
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
