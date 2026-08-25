// 模块：拜访（渠道动销 + 手机定位打卡）
PAGES_MAP['visit'] = () => `
  <div class="grid cols-2">
    <div class="card">
      <div class="card-h">今日拜访计划（张三）</div>
      <div class="card-b">
        <table><thead><tr><th>时间</th><th>客户</th><th>拜访内容</th><th>状态</th></tr></thead><tbody>
          <tr><td class="num">09:30</td><td>华北总经销</td><td>月度对账 + 补货洽谈</td><td><span class="tag good">已完成</span></td></tr>
          <tr><td class="num">11:00</td><td>永辉超市(华北)</td><td>陈列检查</td><td><span class="tag good">已完成</span></td></tr>
          <tr><td class="num">14:00</td><td>海底捞(华北区)</td><td>新品果醋饮品推广</td><td><span class="tag blue">进行中</span></td></tr>
          <tr><td class="num">16:30</td><td>机关团购中心</td><td>团购意向跟进</td><td><span class="tag serious">待打卡</span></td></tr>
        </tbody></table>
        <div class="mt16 flex"><button class="btn primary" onclick="punch()">📍 定位打卡</button><button class="btn ghost">＋ 新增拜访计划</button></div>
      </div>
    </div>
    <div class="card">
      <div class="card-h">手机定位打卡 <span class="kpi-note">业务员在客户现场用手机完成</span></div>
      <div class="card-b">
        <div class="phone">
          <div class="ph-bar">🍶 醋业 CRM · 拜访打卡</div>
          <div class="ph-body">
            <div class="loc-pin">📍</div>
            <div class="loc-status" id="locStatus">请点击下方按钮开始定位</div>
            <div style="text-align:center">
              <button class="btn primary" onclick="locate()">开始定位打卡</button>
            </div>
            <div class="muted mt16" style="font-size:12px" id="locInfo">定位成功后自动记录：业务员 + 时间 + GPS 坐标</div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="card mt16">
    <div class="card-h">拜访记录 <span class="kpi-note">陈列 / 竞品 / 临期品 / 窜货反馈</span></div>
    <div class="card-b">
      <table><thead><tr><th>日期</th><th>业务员</th><th>客户</th><th>陈列</th><th>竞品/临期/窜货</th><th>照片</th><th>状态</th></tr></thead><tbody>
        <tr><td class="num">08-18</td><td>张三</td><td>华北总经销</td><td>货架良好</td><td>XX醋品牌促销力度加大</td><td class="link">📷 3张</td><td><span class="tag good">已完成</span></td></tr>
        <tr><td class="num">08-18</td><td>李四</td><td>永辉超市(华北)</td><td>端架位充足</td><td>发现临期品 30 箱，已提醒</td><td class="link">📷 2张</td><td><span class="tag good">已完成</span></td></tr>
        <tr><td class="num">08-17</td><td>王五</td><td>机关团购中心</td><td>—</td><td>—</td><td class="muted">—</td><td><span class="tag blue">进行中</span></td></tr>
      </tbody></table>
    </div>
  </div>
`;
