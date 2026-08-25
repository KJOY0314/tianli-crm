// 模块：客户（列表 + 详情）
PAGES_MAP['cust'] = () => `
  <div class="toolbar">
    <input placeholder="搜索客户名称 / 联系人 / 电话" oninput="filterTable(this,'custTbl')" style="width:260px" />
    <select><option>全部类型</option><option>经销商</option><option>二级分销商</option></select>
    <select><option>全部标签</option><option>流通</option><option>直供KA</option><option>餐饮</option><option>团购</option><option>终端</option><option>线上</option><option>工业加工</option></select>
    <span class="spacer"></span>
    <button class="btn primary">＋ 新建客户</button>
  </div>
  <div class="card">
    <table id="custTbl">
      <thead><tr><th>客户名称</th><th>类型</th><th>标签</th><th>联系地址</th><th>联系人</th><th>归属业务员</th><th>合作状态</th><th>操作</th></tr></thead>
      <tbody>
        <tr><td class="link" onclick="go('custDetail')">华北总经销 王建国</td><td><span class="tag blue">经销商</span></td><td>流通</td><td>北京市朝阳区XX路88号</td><td>王建国 138****</td><td>张三</td><td><span class="tag good"><span class="dot good"></span>合作中</span></td><td><span class="link" onclick="go('custDetail')">查看</span></td></tr>
        <tr><td class="link" onclick="go('custDetail')">华东分销 李伟</td><td><span class="tag">二级分销商</span></td><td>流通</td><td>上海市闵行区XX路12号</td><td>李伟 139****</td><td>张三</td><td><span class="tag good"><span class="dot good"></span>合作中</span></td><td><span class="link" onclick="go('custDetail')">查看</span></td></tr>
        <tr><td class="link" onclick="go('custDetail')">永辉超市(华北)</td><td><span class="tag blue">经销商</span></td><td>直供KA</td><td>北京市海淀区XX购物中心</td><td>采购部 010-****</td><td>李四</td><td><span class="tag good"><span class="dot good"></span>合作中</span></td><td><span class="link" onclick="go('custDetail')">查看</span></td></tr>
        <tr><td class="link" onclick="go('custDetail')">海底捞(华北区)</td><td><span class="tag blue">经销商</span></td><td>餐饮</td><td>北京市东城区XX门店</td><td>供应链 136****</td><td>李四</td><td><span class="tag good"><span class="dot good"></span>合作中</span></td><td><span class="link" onclick="go('custDetail')">查看</span></td></tr>
        <tr><td class="link" onclick="go('custDetail')">机关团购中心</td><td><span class="tag">二级分销商</span></td><td>团购</td><td>天津市和平区XX路</td><td>刘主任 135****</td><td>王五</td><td><span class="tag warn"><span class="dot warn"></span>潜在</span></td><td><span class="link" onclick="go('custDetail')">查看</span></td></tr>
        <tr><td class="link" onclick="go('custDetail')">家乐福(华东)</td><td><span class="tag blue">经销商</span></td><td>直供KA</td><td>上海市浦东新区XX店</td><td>采购部 021-****</td><td>赵六</td><td><span class="tag serious"><span class="dot serious"></span>暂停</span></td><td><span class="link" onclick="go('custDetail')">查看</span></td></tr>
      </tbody>
    </table>
  </div>
`;

PAGES_MAP['custDetail'] = () => `
  <div class="flex mb16"><button class="btn" onclick="go('cust')">← 返回列表</button><span class="section-title" style="margin:0">华北总经销 王建国</span>
    <span class="tag blue">经销商</span><span class="tag good"><span class="dot good"></span>合作中</span>
  </div>
  <div class="grid cols-3">
    <div class="card tile"><div class="label">累计成交（万元）</div><div class="value">1,280</div><div class="delta flat">合作 6 年</div></div>
    <div class="card tile"><div class="label">应收账款（万元）</div><div class="value">46.2</div><div class="delta warn" style="color:#9c4a1e">账期 30 天</div></div>
    <div class="card tile"><div class="label">近 90 天订单</div><div class="value">23</div><div class="delta up">▲ 返单稳定</div></div>
  </div>
  <div class="card mt16">
    <div class="card-b" style="padding:0 18px">
      <div class="tabs">
        <div class="tab active" onclick="tab(this)">基本信息</div>
        <div class="tab" onclick="tab(this)">资质归档</div>
        <div class="tab" onclick="tab(this)">拜访记录</div>
        <div class="tab" onclick="tab(this)">订单记录</div>
        <div class="tab" onclick="tab(this)">回款记录</div>
      </div>
      <div class="tabpane on" style="padding:8px 0 18px">
        <div class="form-grid">
          <div><label>客户名称</label><input value="华北总经销 王建国" disabled></div>
          <div><label>客户类型</label><select><option>经销商</option><option>二级分销商</option></select></div>
          <div><label>客户标签</label><select><option>流通</option><option>直供KA</option><option>餐饮</option><option>团购</option><option>终端</option><option>线上</option><option>工业加工</option></select></div>
          <div><label>联系人</label><input value="王建国" disabled></div>
          <div><label>电话</label><input value="138-0000-0000" disabled></div>
          <div><label>归属业务员</label><input value="张三" disabled></div>
          <div class="full"><label>联系地址</label><input value="北京市朝阳区XX路88号" disabled></div>
          <div class="full"><label>经营品牌及体量</label><input value="老陈醋系列 · 年采购约 300 万元" disabled></div>
        </div>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <table><tbody>
          <tr><td>营业执照</td><td class="muted">副本.pdf</td><td><span class="tag good">已归档</span></td><td class="link">查看</td></tr>
          <tr><td>食品经营许可证</td><td class="muted">许可证.jpg</td><td><span class="tag good">已归档</span></td><td class="link">查看</td></tr>
          <tr><td>经销合同</td><td class="muted">合同2024-2026.pdf</td><td><span class="tag warn"><span class="dot warn"></span>2026-03 到期</span></td><td class="link">查看</td></tr>
        </tbody></table>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <table><tbody>
          <tr><td>2026-08-18</td><td>张三</td><td>陈列检查，货架位置良好</td><td><span class="tag good">已完成</span></td></tr>
          <tr><td>2026-08-05</td><td>张三</td><td>竞品反馈：XX醋品牌促销力度加大</td><td><span class="tag good">已完成</span></td></tr>
          <tr><td>2026-07-22</td><td>张三</td><td>临期品：有 50 箱临期需处理</td><td><span class="tag good">已完成</span></td></tr>
        </tbody></table>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <table><thead><tr><th>订单号</th><th>金额</th><th>状态</th><th>日期</th></tr></thead><tbody>
          <tr><td>ORD-20240819-03</td><td class="num">¥94,080</td><td><span class="tag warn"><span class="dot warn"></span>待审核</span></td><td>2026-08-19</td></tr>
          <tr><td>ORD-20240810-01</td><td class="num">¥52,000</td><td><span class="tag good">已签收</span></td><td>2026-08-10</td></tr>
        </tbody></table>
      </div>
      <div class="tabpane" style="padding:8px 0 18px">
        <table><thead><tr><th>回款日期</th><th>金额</th><th>方式</th><th>关联订单</th></tr></thead><tbody>
          <tr><td>2026-08-12</td><td class="num">¥52,000</td><td>银行转账</td><td>ORD-20240810-01</td></tr>
        </tbody></table>
      </div>
    </div>
  </div>
`;
