// 模块：报表
PAGES_MAP['report'] = () => `
  <div class="filter-pills mb16">
    <span class="pill active">本月</span><span class="pill">本季度</span><span class="pill">本年度</span>
  </div>
  <div class="grid cols-2">
    <div class="card">
      <div class="card-h">业务员本月销售额 <span class="kpi-note">万元</span></div>
      <div class="card-b">
        <div class="bar-row"><span class="nm">张三</span><div class="track"><div class="bar" style="width:88%">68.0</div></div></div>
        <div class="bar-row"><span class="nm">李四</span><div class="track"><div class="bar" style="width:67%">52.0</div></div></div>
        <div class="bar-row"><span class="nm">王五</span><div class="track"><div class="bar" style="width:58%">45.0</div></div></div>
        <div class="bar-row"><span class="nm">赵六</span><div class="track"><div class="bar" style="width:40%">31.0</div></div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-h">产品销量占比 <span class="kpi-note">按箱数</span></div>
      <div class="card-b">${shareChart()}</div>
    </div>
  </div>
  <div class="card mt16">
    <div class="card-h">应收账款账龄分析</div>
    <div class="card-b">
      <table><thead><tr><th>账龄区间</th><th>客户数</th><th>金额（万元）</th><th>占比</th></tr></thead><tbody>
        <tr><td>0 - 30 天</td><td class="num">18</td><td class="num">142.0</td><td class="num">76%</td></tr>
        <tr><td>31 - 60 天</td><td class="num">4</td><td class="num">38.4</td><td class="num">21%</td></tr>
        <tr><td>60 天以上</td><td class="num">1</td><td class="num">6.0</td><td class="num">3%</td></tr>
      </tbody></table>
    </div>
  </div>
`;
