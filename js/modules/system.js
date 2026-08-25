// 模块：系统管理
PAGES_MAP['sys'] = () => `
  <div class="grid cols-2">
    <div class="card">
      <div class="card-h">用户与角色</div>
      <div class="card-b">
        <table><thead><tr><th>姓名</th><th>角色</th><th>数据范围</th><th>状态</th></tr></thead><tbody>
          <tr><td>老板</td><td>管理层</td><td>全公司</td><td><span class="tag good">启用</span></td></tr>
          <tr><td>陈总</td><td>销售总监</td><td>全公司</td><td><span class="tag good">启用</span></td></tr>
          <tr><td>刘经理</td><td>销售经理</td><td>本团队</td><td><span class="tag good">启用</span></td></tr>
          <tr><td>张三</td><td>业务员</td><td>自己名下客户</td><td><span class="tag good">启用</span></td></tr>
          <tr><td>李四</td><td>业务员</td><td>自己名下客户</td><td><span class="tag good">启用</span></td></tr>
          <tr><td>小周</td><td>销售内勤</td><td>订单/财务事务</td><td><span class="tag good">启用</span></td></tr>
        </tbody></table>
      </div>
    </div>
    <div class="card">
      <div class="card-h">权限说明 <span class="kpi-note">待专项确认</span></div>
      <div class="card-b">
        <table><thead><tr><th>角色</th><th>可见模块</th><th>数据范围</th></tr></thead><tbody>
          <tr><td>老板 / 总监</td><td>全部（含报表）</td><td>全公司</td></tr>
          <tr><td>销售经理</td><td>客户/订单/拜访/报表</td><td>本团队</td></tr>
          <tr><td>业务员</td><td>客户/订单/拜访</td><td>自己名下客户</td></tr>
          <tr><td>销售内勤</td><td>订单/财务</td><td>全公司（事务）</td></tr>
        </tbody></table>
        <div class="kpi-note mt16">数据备份：每日自动备份 · 操作日志：全量记录。</div>
      </div>
    </div>
  </div>
`;
