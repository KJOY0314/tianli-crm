// 模块：工作台（真实数据）

// 品牌横幅（图片存在就用图，不存在走 CSS 渐变兜底）
function brandBannerHTML(kind) {
  const isMall = kind === 'mall';
  const img = isMall ? 'assets/banner-mall.jpg' : 'assets/banner-home.jpg';
  const cls = isMall ? 'm-brand-banner' : 'brand-banner';
  const kicker = isMall ? '天立独流老醋' : '天津市天立独流老醋股份有限公司';
  const title = isMall ? '三百年老醋 · 一瓶一味' : '天立独流老醋 · 经销商订货平台';
  const sub = isMall ? '下单 · 对账 · 返利 · 售后，手机上一次办完'
    : '在线下单 · 价格专享 · 对账返利 · 售后报损，一处办完';
  const seal = '<img class="bb-logo" src="assets/logo-badge.png" alt="天立独流老醋">';
  return '<div class="' + cls + '">'
    + '<img class="bb-img" src="' + img + '" alt="" onload="this.parentNode.classList.add(\'has-img\')" onerror="this.remove()">'
    + '<div class="bb-inner">'
    + '<div class="bb-kicker">' + kicker + '</div>'
    + '<div class="bb-title">' + title + '</div>'
    + '<div class="bb-sub">' + sub + '</div>'
    + (isMall ? '' : seal)
    + '</div>'
    + '</div>';
}

function kpiCard(label, value, unit, delta) {
  const d = delta
    ? `<div class="delta ${delta.dir}">${delta.dir === 'up' ? '▲' : '▼'} ${delta.text}</div>`
    : '';
  return `<div class="card tile">
    <div class="label">${label}</div>
    <div class="value">${value}${unit ? `<small>${unit}</small>` : ''}</div>
    ${d}
  </div>`;
}

function todoRow(x) {
  const map = {
    '审核': ['▤', '待审核', 'warn'],
    '发货': ['▥', '待发货', 'blue'],
    '合同': ['▭', '合同到期', 'crit'],
    '回款': ['¥', '回款提醒', 'crit'],
  };
  const m = map[x.type] || ['·', x.type || '待办', 'gray'];
  return `<div class="ws-row">
    <span class="ws-ic t-${m[2]}">${m[0]}</span>
    <span class="ws-txt">${esc(x.text)}</span>
    <span class="ws-side"><span class="tag ${m[2]}">${m[1]}</span></span>
  </div>`;
}

function visitRow(v) {
  const name = v.salesperson_name || '—';
  const initial = name.length > 1 ? name.slice(1, 2) : name.slice(0, 1);
  return `<div class="ws-row">
    <span class="ws-av">${esc(initial)}</span>
    <span class="ws-txt"><b>${esc(name)}</b><i>${esc(v.customer_name || '')}${v.content ? ' · ' + esc(v.content) : ''}</i></span>
    <span class="ws-side">${statusTag(v.status)}</span>
  </div>`;
}

PAGES_MAP['dash'] = async () => {
  const [d, trend, share] = await Promise.all([
    api('/dashboard'),
    api('/reports/trend'),
    api('/reports/share'),
  ]);
  const t = d.tiles;
  const trendRows = trend.map(r => ({ label: r.month.slice(5) + '月', value: r.amount }));

  // 环比：用最近两个月算
  let delta = null;
  if (trendRows.length >= 2) {
    const cur = Number(trendRows[trendRows.length - 1].value) || 0;
    const prev = Number(trendRows[trendRows.length - 2].value) || 0;
    if (prev > 0) {
      const pct = Math.round((cur - prev) / prev * 100);
      delta = { dir: pct >= 0 ? 'up' : 'down', text: `环比 ${Math.abs(pct)}%` };
    }
  }

  const todos = d.todos.map(todoRow).join('');
  const visits = d.visits.map(visitRow).join('');

  return `
    ${brandBannerHTML('desk')}
    <div class="grid cols-4 mb16">
      ${kpiCard('本月销售额', money(Number(t.sales) / 10000), '万元', delta)}
      ${kpiCard('本月回款', money(Number(t.payment) / 10000), '万元')}
      ${kpiCard('本月新开发客户', t.newCust, '家')}
      ${kpiCard('今日待办拜访', t.todoVisits, '个')}
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-h">销售额趋势<span class="kpi-note">近 6 个月 · 元</span></div>
        <div class="card-b">${lineChart(trendRows)}</div>
      </div>
      <div class="card">
        <div class="card-h">产品销量占比<span class="kpi-note">按箱数</span></div>
        <div class="card-b">${shareChart(share)}</div>
      </div>
    </div>

    <div class="grid cols-2 mt16">
      <div class="card">
        <div class="card-h">待办事项<span class="kpi-note">${d.todos.length} 项</span></div>
        <div class="card-b ws-list">${todos || '<div class="empty">暂无待办</div>'}</div>
      </div>
      <div class="card">
        <div class="card-h">团队拜访动态<span class="kpi-note">最近 ${d.visits.length} 条</span></div>
        <div class="card-b ws-list">${visits || '<div class="empty">暂无拜访</div>'}</div>
      </div>
    </div>`;
};
