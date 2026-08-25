// 模块：财务（应收 / 回款 / 返利 / 破损补偿）
PAGES_MAP['fin'] = () => `
  <div class="grid cols-4 mb16">
    <div class="card tile"><div class="label">应收账款（万元）</div><div class="value">186.4</div><div class="delta flat">账期客户 23 家</div></div>
    <div class="card tile"><div class="label">本月回款（万元）</div><div class="value">142.3</div><div class="delta up">▲ 回款率 75.4%</div></div>
    <div class="card tile"><div class="label">待结算返利（万元）</div><div class="value">18.9</div><div class="delta flat">本季度末结算</div></div>
    <div class="card tile"><div class="label">待货补破损（箱）</div><div class="value">126</div><div class="delta flat">下月货补</div></div>
  </div>
  <div class="card">
    <div class="card-b" style="padding:0 18px">
      <div class="tabs">
        <div class="tab active" onclick="tab(this)">应收账款</div>
        <div class="tab" onclick="tab(this)">回款登记</div>
        <div class="tab" onclick="tab(this)">返利计算</div>
        <div class="tab" onclick="tab(this)">破损补偿</div>
      </div>

      <div class="tabpane on" style="padding:8px 0 18px">
        <table><thead><tr><th>客户</th><th>应收金额</th><th>账期</th><th>账龄</th><th>状态</th></tr></thead><tbody>
          <tr><td>华北总经销 王建国</td><td class="num">¥46,200</td><td>30天</td><td class="num">12 天</td><td><span class="tag good">正常</span></td></tr>
          <tr><td>机关团购中心</td><td class="num">¥36,000</td><td>30天</td><td class="num">33 天</td><td><span class="tag warn"><span class="dot warn"></span>已逾期</span></td></tr>
          <tr><td>海底捞(华北区)</td><td class="num">¥9,360</td><td>月结</td><td class="num">8 天</td><td><span class="tag good">正常</span></td></tr>
          <tr><td>家乐福(华东)</td><td class="num">¥28,500</td><td>月结</td><td class="num">45 天</td><td><span class="tag crit"><span class="dot crit"></span>严重逾期</span></td></tr>
        </tbody></table>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <table><thead><tr><th>回款日期</th><th>客户</th><th>金额</th><th>方式</th><th>关联订单</th></tr></thead><tbody>
          <tr><td class="num">08-18</td><td>华北总经销</td><td class="num">¥52,000</td><td>银行转账</td><td>ORD-20240810-01</td></tr>
          <tr><td class="num">08-16</td><td>永辉超市(华北)</td><td class="num">¥19,360</td><td>承兑汇票</td><td>ORD-20240818-07</td></tr>
        </tbody></table>
        <button class="btn primary mt16">＋ 登记回款</button>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <div class="kpi-note mb16">返利规则（按销售额 + 销售任务指标）待专项沟通，系统预留可配置规则引擎。</div>
        <table><thead><tr><th>客户</th><th>任务指标(万)</th><th>实际完成(万)</th><th>完成率</th><th>预估返利(万)</th></tr></thead><tbody>
          <tr><td>华北总经销</td><td class="num">300</td><td class="num">268</td><td class="num">89%</td><td class="num">待确认</td></tr>
          <tr><td>华东分销</td><td class="num">150</td><td class="num">121</td><td class="num">81%</td><td class="num">待确认</td></tr>
        </tbody></table>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <div class="flex mb16">
          <label>客户：</label>
          <select><option>华北总经销 王建国</option><option>永辉超市(华北)</option><option>海底捞(华北区)</option></select>
          <span class="kpi-note">结算季度：Q3 · 次月货补（瓶装 0.5% / 袋装 2%）</span>
        </div>
        <table><thead><tr><th>存货编码</th><th>存货名称</th><th>单位</th><th>应补数量</th><th>备注</th></tr></thead><tbody>
          <tr><td>0101010047</td><td>老陈醋 480ml</td><td>箱</td><td class="num">34</td><td></td></tr>
          <tr><td>0101010112</td><td>袋装 300ml</td><td>箱</td><td class="num">42</td><td></td></tr>
          <tr><td>0101010229</td><td>果醋饮品 330ml</td><td>箱</td><td class="num">12</td><td></td></tr>
        </tbody></table>
      </div>
    </div>
  </div>
`;
