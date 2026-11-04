// 模块：工作台（真实数据）

// 品牌横幅（图片存在就用图，不存在走 CSS 渐变兜底）
function brandBannerHTML(kind) {
  const isMall = kind === 'mall';
  const img = isMall ? 'assets/banner-mall.jpg' : 'assets/banner-home.jpg';
  const cls = isMall ? 'm-brand-banner' : 'brand-banner';
  const kicker = isMall ? '天立独流老醋' : '天津市天立独流老醋股份有限公司';
  const title = isMall ? '三百年老醋，一瓶一味' : '天立独流老醋 · 经销商订货平台';
  const sub = isMall ? '下单 · 对账 · 返利 · 售后，手机上一次办完'
    : '在线下单 · 价格专享 · 对账返利 · 售后报损，一处办完';
  const seal = '<span class="bb-seal">天<br>立</span>';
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

PAGES_MAP['dash'] = async () => {
  const [d, trend, share] = await Promise.all([
    api('/dashboard'),
    api('/reports/trend'),
    api('/reports/share'),
  ]);
  const t = d.tiles;
  const trendRows = trend.map(r => ({ label: r.month.slice(5) + '月', value: r.amount }));
  const todoTag = { '审核': ['warn', '待审核'], '发货': ['blue', '待发货'], '合同': ['warn', '合同到期'], '回款': ['warn', '回款提醒'] };
  const todos = d.todos.map(x => {
    const tag = todoTag[x.type] || ['', ''];
    const dot = (x.type === '合同' || x.type === '回款') ? `<span class="dot ${tag[0]}"></span>` : '';
    return `<tr><td><span class="tag ${tag[0]}">${dot}${tag[1]}</span></td><td>${esc(x.text)}</td></tr>`;
  }).join('');
  const visits = d.visits.map(v => `<tr><td>${esc(v.salesperson_name || '')}</td><td>${esc(v.customer_name || '')} · ${esc(v.content)}</td><td>${statusTag(v.status)}</td></tr>`).join('');

  return `
    ${brandBannerHTML('desk')}
    <div class="grid cols-4 mb16">
      <div class="card tile"><div class="label">本月销售额（万元）</div><div class="value">${money(Number(t.sales) / 10000)}</div></div>
      <div class="card tile"><div class="label">本月回款（万元）</div><div class="value">${money(Number(t.payment) / 10000)}</div></div>
      <div class="card tile"><div class="label">本月新开发客户</div><div class="value">${t.newCust}</div></div>
      <div class="card tile"><div class="label">今日待办拜访</div><div class="value">${t.todoVisits}</div></div>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-h">近 6 个月销售额趋势 <span class="kpi-note">单位：元</span></div>
        <div class="card-b">${lineChart(trendRows)}</div>
      </div>
      <div class="card">
        <div class="card-h">产品销量占比 <span class="kpi-note">按箱数</span></div>
        <div class="card-b">${shareChart(share)}</div>
      </div>
    </div>

    <div class="grid cols-2 mt16">
      <div class="card">
        <div class="card-h">待办事项</div>
        <div class="card-b">${todos ? `<table><tbody>${todos}</tbody></table>` : '<div class="empty">暂无待办</div>'}</div>
      </div>
      <div class="card">
        <div class="card-h">团队拜访动态</div>
        <div class="card-b">${visits ? `<table><tbody>${visits}</tbody></table>` : '<div class="empty">暂无拜访</div>'}</div>
      </div>
    </div>`;
};
