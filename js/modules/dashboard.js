// 模块：工作台
PAGES_MAP['dash'] = () => `
  <div class="grid cols-4 mb16">
    <div class="card tile"><div class="label">本月销售额（万元）</div><div class="value">188.6</div><div class="delta up">▲ 较上月 +9.3%</div></div>
    <div class="card tile"><div class="label">本月回款（万元）</div><div class="value">142.3</div><div class="delta up">▲ 回款率 75.4%</div></div>
    <div class="card tile"><div class="label">新开发客户</div><div class="value">12</div><div class="delta up">▲ 本月目标 15</div></div>
    <div class="card tile"><div class="label">待办拜访</div><div class="value">8</div><div class="delta flat">今日 3 家</div></div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <div class="card-h">近 6 个月销售额趋势 <span class="kpi-note">单位：万元</span></div>
      <div class="card-b">${lineChart()}</div>
    </div>
    <div class="card">
      <div class="card-h">产品销量占比 <span class="kpi-note">按箱数</span></div>
      <div class="card-b">${shareChart()}</div>
    </div>
  </div>

  <div class="grid cols-2 mt16">
    <div class="card">
      <div class="card-h">待办事项</div>
      <div class="card-b">
        <table>
          <tbody>
            <tr><td><span class="tag crit"><span class="dot crit"></span>待审核</span></td><td>订单 ORD-20240819-03（华北总经销 · ¥94,080）</td><td class="muted num">今天 10:20</td></tr>
            <tr><td><span class="tag warn"><span class="dot warn"></span>合同到期</span></td><td>华东分销 李伟 · 经销合同将于 30 天后到期</td><td class="muted num">今天</td></tr>
            <tr><td><span class="tag blue">待发货</span></td><td>订单 ORD-20240818-07（永辉超市 · 220 箱）</td><td class="muted num">昨天</td></tr>
            <tr><td><span class="tag warn"><span class="dot warn"></span>回款提醒</span></td><td>机关团购中心 · 应收 ¥36,000 已到期 3 天</td><td class="muted num">3 天前</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <div class="card">
      <div class="card-h">团队拜访动态</div>
      <div class="card-b">
        <table>
          <tbody>
            <tr><td>张三</td><td>华北总经销 · 陈列检查</td><td><span class="tag good">已完成</span></td></tr>
            <tr><td>李四</td><td>永辉超市(华北) · 临期品反馈</td><td><span class="tag good">已完成</span></td></tr>
            <tr><td>王五</td><td>机关团购中心 · 团购洽谈</td><td><span class="tag blue">进行中</span></td></tr>
            <tr><td>赵六</td><td>家乐福 · 促销活动登记</td><td><span class="tag serious">待打卡</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
`;
