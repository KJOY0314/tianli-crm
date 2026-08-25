// 模块：订单
PAGES_MAP['order'] = () => `
  <div class="toolbar">
    <input placeholder="搜索订单号 / 客户" style="width:220px" />
    <select><option>全部状态</option><option>待审核</option><option>待发货</option><option>已发货</option><option>已签收</option><option>退货</option></select>
    <select><option>全部类型</option><option>正常销售</option><option>促销</option><option>样品</option><option>退货</option></select>
    <span class="spacer"></span>
    <button class="btn primary" onclick="document.getElementById('orderModal').classList.add('on')">＋ 新建订单</button>
  </div>
  <div class="card">
    <table>
      <thead><tr><th>订单号</th><th>客户</th><th>类型</th><th>产品</th><th>数量</th><th>金额</th><th>业务员</th><th>状态</th><th>日期</th></tr></thead>
      <tbody>
        <tr><td class="link">ORD-20240819-03</td><td>华北总经销</td><td>正常</td><td>老陈醋 500ml</td><td class="num">980 箱</td><td class="num">¥94,080</td><td>张三</td><td><span class="tag warn"><span class="dot warn"></span>待审核</span></td><td class="num">08-19</td></tr>
        <tr><td class="link">ORD-20240818-07</td><td>永辉超市(华北)</td><td>正常</td><td>果醋饮品 330ml</td><td class="num">220 箱</td><td class="num">¥19,360</td><td>李四</td><td><span class="tag blue">待发货</span></td><td class="num">08-18</td></tr>
        <tr><td class="link">ORD-20240815-02</td><td>海底捞(华北区)</td><td>正常</td><td>米醋 500ml</td><td class="num">120 箱</td><td class="num">¥9,360</td><td>李四</td><td><span class="tag serious"><span class="dot serious"></span>已发货</span></td><td class="num">08-15</td></tr>
        <tr><td class="link">ORD-20240810-01</td><td>华北总经销</td><td>正常</td><td>老陈醋 1L</td><td class="num">400 箱</td><td class="num">¥52,000</td><td>张三</td><td><span class="tag good">已签收</span></td><td class="num">08-10</td></tr>
        <tr><td class="link">ORD-20240808-05</td><td>家乐福(华东)</td><td>退货</td><td>袋装 300ml</td><td class="num">-30 箱</td><td class="num">-¥1,350</td><td>赵六</td><td><span class="tag crit"><span class="dot crit"></span>退货</span></td><td class="num">08-08</td></tr>
      </tbody>
    </table>
  </div>
`;
