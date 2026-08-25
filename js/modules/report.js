// 模块：报表（真实数据聚合）
PAGES_MAP['report'] = async () => {
  const [sales, aging, share, trend] = await Promise.all([
    api('/reports/salesperson'), api('/reports/aging'), api('/reports/share'), api('/reports/trend'),
  ]);
  const max = Math.max(...sales.map(s => Number(s.amount)), 1);
  const bars = sales.map(s => `<div class="bar-row"><span class="nm">${esc(s.name)}</span><div class="track"><div class="bar" style="width:${Math.round(Number(s.amount) / max * 100)}%">${(Number(s.amount) / 10000).toFixed(1)}万</div></div></div>`).join('');
  const agingRows = aging.map(a => `<tr><td>${esc(a.bucket)}</td><td class="num">${a.cnt}</td><td class="num">${(Number(a.amount) / 10000).toFixed(1)}</td></tr>`).join('');
  const trendRows = trend.map(r => ({ label: r.month.slice(5) + '月', value: r.amount }));

  return `
    <div class="filter-pills mb16"><span class="pill active">本月</span></div>
    <div class="grid cols-2">
      <div class="card">
        <div class="card-h">业务员本月销售额 <span class="kpi-note">万元</span></div>
        <div class="card-b">${bars || '<div class="empty">暂无数据</div>'}</div>
      </div>
      <div class="card">
        <div class="card-h">产品销量占比 <span class="kpi-note">按箱数</span></div>
        <div class="card-b">${shareChart(share)}</div>
      </div>
    </div>
    <div class="card mt16">
      <div class="card-h">近 6 个月销售额趋势 <span class="kpi-note">单位：元</span></div>
      <div class="card-b">${lineChart(trendRows)}</div>
    </div>
    <div class="card mt16">
      <div class="card-h">应收账款账龄分析</div>
      <div class="card-b">
        <table><thead><tr><th>账龄区间</th><th>客户数</th><th>金额（万元）</th></tr></thead><tbody>${agingRows}</tbody></table>
      </div>
    </div>`;
};
