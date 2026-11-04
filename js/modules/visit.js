// 模块：渠道动销（拜访 + 手机定位打卡 + 现场照片水印）
let VISIT_ROWS = [];

// 当前这次打卡的临时状态
let PUNCH_STATE = { lat: '', lng: '', locText: '', photos: [] };

PAGES_MAP['visit'] = async () => {
  const [punches, visits] = await Promise.all([
    api('/visits/punches?mine=1'),
    api('/visits'),
  ]);
  VISIT_ROWS = visits;
  const plan = visits.filter(v => v.visit_date === today());

  // 我的打卡记录（按日期分组）
  const groups = groupPunches(punches);
  const recordsHtml = groups.length
    ? groups.map(g => `
        <div class="punch-day">
          <div class="punch-day-h">📅 ${g.date} <span class="kpi-note">共 ${g.items.length} 次打卡</span></div>
          ${g.items.map(punchItem).join('')}
        </div>`).join('')
    : '<div class="empty">暂无打卡记录，填写客户并拍照打卡后会显示在这里</div>';

  return `
    <div class="card">
      <div class="card-h">拜访打卡 <span class="kpi-note">手动填客户 + 现场拍照（自动加水印）</span></div>
      <div class="card-b">
        <div class="field">
          <label>拜访客户 *</label>
          <input id="punch_customer" placeholder="手动输入拜访客户名称" />
        </div>
        <div class="field">
          <label>当前位置（用于照片水印）</label>
          <div class="loc-status" id="locStatus" style="text-align:left;margin-bottom:4px">尚未获取位置</div>
          <div class="muted" id="locCoord" style="font-size:12px;min-height:16px"></div>
          <button class="btn btn-sm mt8" onclick="getLoc()">🛰 自动定位</button>
          <input id="punch_location" class="mt8" placeholder="定位失败时可手动填写位置（如：XX市XX路XX店）" oninput="PUNCH_STATE.locText=this.value.trim()" />
        </div>
        <div class="field">
          <label>现场照片（仅拍照，自动加「位置 + 时间」水印）</label>
          <div class="photo-grid" id="photoGrid"></div>
          <input type="file" id="punchCamera" accept="image/*" capture="environment" style="display:none" onchange="onPunchFiles(this)" />
          <div class="mt8">
            <button class="btn" onclick="document.getElementById('punchCamera').click()">📷 拍照</button>
          </div>
        </div>
        <div class="field">
          <label>备注（可选）</label>
          <input id="punch_note" placeholder="如：陈列检查、新品推广、对账…" />
        </div>
        <button class="btn primary btn-block" onclick="doPunch()">✅ 确认打卡</button>
        <div class="muted mt8" style="font-size:12px">打卡将记录：业务员 + 时间 + 位置 + 现场照片（右下角自动加水印）+ 备注</div>
      </div>
    </div>

    <div class="card mt16">
      <div class="card-h">我的打卡记录 <span class="kpi-note">按日期划分，点击照片可看大图</span></div>
      <div class="card-b">${recordsHtml}</div>
    </div>

    <div class="grid cols-2 mt16">
      <div class="card">
        <div class="card-h">今日拜访计划</div>
        <div class="card-b">
          ${plan.length ? `<table><thead><tr><th>时间</th><th>客户</th><th>拜访内容</th><th>状态</th></tr></thead><tbody>${plan.map(v => `<tr><td class="num">${esc(v.vtime || '')}</td><td>${esc(v.customer_name || '')}</td><td>${esc(v.content)}</td><td>${statusTag(v.status)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">今日暂无拜访计划</div>'}
          <div class="mt16 flex"><button class="btn primary" onclick="visitForm(null)">＋ 新增拜访计划</button></div>
        </div>
      </div>
      <div class="card">
        <div class="card-h">拜访记录 <span class="kpi-note">陈列 / 竞品 / 临期品 / 窜货反馈</span></div>
        <div class="card-b">
          ${visits.length ? `<table><thead><tr><th>日期</th><th>业务员</th><th>客户</th><th>陈列</th><th>反馈</th><th>状态</th><th>操作</th></tr></thead><tbody>${visits.map(v => `<tr><td class="num">${v.visit_date}</td><td>${esc(v.salesperson_name || '')}</td><td>${esc(v.customer_name || '')}</td><td>${esc(v.display || '—')}</td><td>${esc(v.feedback || '—')}</td><td>${statusTag(v.status)}</td><td class="row-actions"><span class="link" onclick="visitForm(${v.id})">编辑</span><span class="link danger" onclick="visitDel(${v.id})">删除</span></td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无拜访记录</div>'}
        </div>
      </div>
    </div>`;
};

// ===== 打卡：定位 / 拍照（水印）/ 提交 =====
function getLoc() {
  const st = document.getElementById('locStatus');
  const coord = document.getElementById('locCoord');
  if (!navigator.geolocation) {
    st.textContent = '此设备/浏览器不支持定位，可在下方手动填写位置';
    st.style.color = '#c0392b';
    return;
  }
  st.textContent = '定位中…';
  st.style.color = '';
  navigator.geolocation.getCurrentPosition(
    pos => {
      PUNCH_STATE.lat = String(pos.coords.latitude);
      PUNCH_STATE.lng = String(pos.coords.longitude);
      PUNCH_STATE.locText = PUNCH_STATE.lat + ', ' + PUNCH_STATE.lng;
      st.textContent = '✅ 已获取位置';
      st.style.color = '#006300';
      coord.textContent = '纬度 ' + PUNCH_STATE.lat + ' · 经度 ' + PUNCH_STATE.lng
        + (pos.coords.accuracy ? ' · 精度 ±' + Math.round(pos.coords.accuracy) + 'm' : '');
    },
    err => {
      st.textContent = '定位失败：' + locErr(err);
      st.style.color = '#c0392b';
      coord.textContent = '（可在下方手动填写位置，或直接打卡）';
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

function locErr(e) {
  switch (e.code) {
    case e.PERMISSION_DENIED: return '请允许定位权限';
    case e.POSITION_UNAVAILABLE: return '无法获取位置信息';
    case e.TIMEOUT: return '定位超时';
    default: return '定位失败';
  }
}

function readFileAsDataURL(f) {
  return new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => res(rd.result);
    rd.onerror = () => rej(new Error('读取失败'));
    rd.readAsDataURL(f);
  });
}

function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('图片加载失败'));
    im.src = src;
  });
}

// 读取 JPEG EXIF 方向（iPhone 拍照方向修正用，1~8）
function exifOrientation(dataUrl) {
  try {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const s = atob(b64);
    if (s.length < 6 || s.charCodeAt(0) !== 0xFF || s.charCodeAt(1) !== 0xD8) return 1;
    let off = 2;
    while (off + 4 <= s.length) {
      if (s.charCodeAt(off) !== 0xFF) { off++; continue; }
      const marker = s.charCodeAt(off + 1);
      const segLen = (s.charCodeAt(off + 2) << 8) | s.charCodeAt(off + 3);
      if (marker === 0xE1 && s.slice(off + 4, off + 10) === 'Exif\x00\x00') {
        let p = off + 10;
        const little = s.charCodeAt(p) === 0x49; // 'I'
        const u16 = i => little ? s.charCodeAt(i) | (s.charCodeAt(i + 1) << 8) : (s.charCodeAt(i) << 8) | s.charCodeAt(i + 1);
        const u32 = i => little ? (s.charCodeAt(i) | (s.charCodeAt(i + 1) << 8) | (s.charCodeAt(i + 2) << 16) | (s.charCodeAt(i + 3) << 24))
                                : ((s.charCodeAt(i) << 24) | (s.charCodeAt(i + 1) << 16) | (s.charCodeAt(i + 2) << 8) | s.charCodeAt(i + 3));
        const tiff = p;
        const ifd = u32(tiff + 4);
        let t = tiff + ifd;
        if (t + 2 > s.length) return 1;
        const n = u16(t); t += 2;
        for (let k = 0; k < n && t + 12 <= s.length; k++) {
          if (u16(t) === 0x0112) { // Orientation 标签
            const type = u16(t + 2), count = u32(t + 4);
            if (count > 0) return type === 3 ? u16(t + 8) : u32(t + 8);
          }
          t += 12;
        }
        return 1;
      }
      if (marker === 0xDA) break; // 图像数据开始
      off += 2 + segLen;
    }
    return 1;
  } catch (e) { return 1; }
}

// 给照片右下角加「位置 + 时间」水印，返回新的 dataURL
async function addPunchWatermark(dataUrl) {
  const orientation = exifOrientation(dataUrl);
  const img = await loadImg(dataUrl);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const swap = orientation >= 5 && orientation <= 8;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext('2d');
  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
    case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
    case 6: ctx.transform(0, 1, -1, 0, h, 0); break;
    case 7: ctx.transform(0, -1, -1, 0, h, w); break;
    case 8: ctx.transform(0, -1, 1, 0, 0, w); break;
  }
  ctx.drawImage(img, 0, 0, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // 水印文字：位置 + 拍摄时间
  const now = new Date();
  const timeText = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
    + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const locText = PUNCH_STATE.locText || '';
  const W = canvas.width, H = canvas.height;
  const pad = Math.max(10, Math.round(W * 0.02));
  const fs = Math.max(14, Math.round(W * 0.032));
  ctx.font = fs + 'px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  const lines = [];
  if (locText) lines.push(locText);
  lines.push(timeText);
  const lh = fs + 6;
  let maxW = 0;
  lines.forEach(t => { maxW = Math.max(maxW, ctx.measureText(t).width); });
  const boxW = maxW + pad * 2;
  const boxH = lines.length * lh + pad;
  const bx = W - boxW - pad;
  const by = H - boxH - pad;
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  lines.forEach((t, i) => ctx.fillText(t, W - pad * 2, by + pad + fs + i * lh));

  const mime = (dataUrl.split(';')[0] || 'image/jpeg').split(':')[1] || 'image/jpeg';
  return canvas.toDataURL(mime, mime === 'image/png' ? undefined : 0.88);
}

async function onPunchFiles(input) {
  const files = Array.from(input.files || []);
  input.value = '';
  if (!files.length) return;
  for (const f of files) {
    if (f.size > 10 * 1024 * 1024) { toast('图片不能超过 10MB'); continue; }
    try {
      toast('正在添加水印…');
      const raw = await readFileAsDataURL(f);
      const marked = await addPunchWatermark(raw);
      const r = await api('/visits/photo', { method: 'POST', body: { data: marked } });
      PUNCH_STATE.photos.push({ url: r.url });
      renderPunchPhotos();
    } catch (e) { toast('上传失败：' + e.message); }
  }
}

function renderPunchPhotos() {
  const grid = document.getElementById('photoGrid');
  if (!grid) return;
  const thumbs = PUNCH_STATE.photos.map((p, i) =>
    `<div class="photo-thumb"><img src="${p.url}" alt="现场照片" /><span class="photo-del" onclick="removePunchPhoto(${i})">✕</span></div>`).join('');
  grid.innerHTML = thumbs + `
    <div class="photo-add" onclick="document.getElementById('punchCamera').click()" title="拍照">📷</div>`;
}

function removePunchPhoto(i) {
  PUNCH_STATE.photos.splice(i, 1);
  renderPunchPhotos();
}

async function doPunch() {
  const cname = document.getElementById('punch_customer').value.trim();
  if (!cname) { toast('请填写拜访客户名称'); return; }
  const note = document.getElementById('punch_note').value.trim();
  const location = PUNCH_STATE.locText || document.getElementById('punch_location').value.trim() || '';
  if (!PUNCH_STATE.photos.length) {
    if (!confirm('还没有上传现场照片，确定要打卡吗？（建议拍照证明工作情况）')) return;
  }
  try {
    await api('/visits/punches', { method: 'POST', body: {
      customer_name: cname,
      location,
      lat: PUNCH_STATE.lat,
      lng: PUNCH_STATE.lng,
      photos: PUNCH_STATE.photos.map(p => p.url).join(','),
      note,
    }});
    toast('✅ 打卡成功');
    PUNCH_STATE = { lat: '', lng: '', locText: '', photos: [] };
    go('visit');
  } catch (e) { toast(e.message); }
}

// ===== 打卡记录渲染 =====
function groupPunches(punches) {
  const map = {};
  punches.forEach(p => {
    const d = p.punch_date || '—';
    (map[d] = map[d] || []).push(p);
  });
  return Object.keys(map).sort((a, b) => (a < b ? 1 : -1)).map(d => ({ date: d, items: map[d] }));
}

function punchItem(p) {
  const photos = (p.photos || '').split(',').filter(Boolean);
  const photoHtml = photos.length
    ? `<div class="punch-photos">${photos.map(u => `<img src="${u}" alt="现场照片" onclick="viewPhoto('${u}')" />`).join('')}</div>`
    : '';
  const loc = p.location
    ? `<span>📍 ${esc(p.location)}</span>`
    : ((p.lat && p.lng) ? `<span>📍 ${p.lat}, ${p.lng}</span>` : '<span>📍 未获取定位</span>');
  return `
    <div class="punch-item">
      <div class="punch-head"><b>${esc(p.customer_name || '未填写客户')}</b><span class="kpi-note">${esc(p.punch_time_str || '')}</span></div>
      <div class="punch-meta">${loc} · ${esc(p.salesperson_name || '')}</div>
      ${p.note ? `<div class="punch-note">备注：${esc(p.note)}</div>` : ''}
      ${photoHtml}
    </div>`;
}

function viewPhoto(url) {
  openModal(`<h3>现场照片</h3><img src="${url}" alt="现场照片" style="max-width:100%;border-radius:8px" />`, 480);
}

// ===== 拜访计划 / 记录（原有） =====
async function visitForm(id) {
  const v = id ? VISIT_ROWS.find(r => r.id === id) : null;
  const customers = await api('/customers');
  const vv = v || {};
  const sel = (list, cur) => list.map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  openModal(`
    <h3>${v ? '编辑拜访' : '新增拜访计划'}</h3>
    <div class="form-grid">
      <div><label>客户 *</label><select id="v_customer">${customers.map(x => `<option value="${x.id}" ${Number(vv.customer_id) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div><label>日期</label><input id="v_date" type="date" value="${vv.visit_date || today()}" /></div>
      <div><label>时间</label><input id="v_time" value="${esc(vv.vtime || '')}" placeholder="如 09:30" /></div>
      <div><label>状态</label><select id="v_status">${sel(['待打卡', '进行中', '已完成'], vv.status || '待打卡')}</select></div>
      <div class="full"><label>拜访内容</label><input id="v_content" value="${esc(vv.content || '')}" /></div>
      <div class="full"><label>陈列情况</label><input id="v_display" value="${esc(vv.display || '')}" /></div>
      <div class="full"><label>竞品/临期/窜货反馈</label><input id="v_feedback" value="${esc(vv.feedback || '')}" /></div>
    </div>
    <div class="foot">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="visitSave(${v ? v.id : 'null'})">保存</button>
    </div>`);
}

async function visitSave(id) {
  const body = {
    customer_id: Number(document.getElementById('v_customer').value),
    visit_date: document.getElementById('v_date').value,
    vtime: document.getElementById('v_time').value.trim(),
    content: document.getElementById('v_content').value.trim(),
    display: document.getElementById('v_display').value.trim(),
    feedback: document.getElementById('v_feedback').value.trim(),
    status: document.getElementById('v_status').value,
  };
  if (!body.customer_id) { toast('请选择客户'); return; }
  try {
    await api(id ? '/visits/' + id : '/visits', { method: id ? 'PUT' : 'POST', body });
    closeModal(); toast('已保存'); go('visit');
  } catch (e) { toast(e.message); }
}

async function visitDel(id) {
  if (!confirm('确定删除该拜访记录？')) return;
  try { await api('/visits/' + id, { method: 'DELETE' }); toast('已删除'); go('visit'); }
  catch (e) { toast(e.message); }
}
