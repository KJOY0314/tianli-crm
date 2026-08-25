// 模块：产品
PAGES_MAP['prod'] = () => `
  <div class="toolbar">
    <input placeholder="搜索产品名称 / 存货编码" style="width:240px" />
    <select><option>全部分类</option><option>醋类</option><option>饮品类</option></select>
    <span class="spacer"></span>
    <button class="btn primary">＋ 新增产品</button>
  </div>
  <div class="card">
    <table>
      <thead><tr><th>存货编码</th><th>产品名称</th><th>分类</th><th>规格</th><th>箱规</th><th>经销商价(元/箱)</th><th>商超价(元/箱)</th><th>状态</th></tr></thead>
      <tbody>
        <tr><td class="num">0101010047</td><td>老陈醋 500ml</td><td>醋类</td><td>500ml 瓶</td><td>12 瓶/箱</td><td class="num">96.00</td><td class="num">112.00</td><td><span class="tag good">在售</span></td></tr>
        <tr><td class="num">0101010114</td><td>老陈醋 1L</td><td>醋类</td><td>1L 瓶</td><td>12 瓶/箱</td><td class="num">150.00</td><td class="num">176.00</td><td><span class="tag good">在售</span></td></tr>
        <tr><td class="num">0101010229</td><td>米醋 500ml</td><td>醋类</td><td>500ml 瓶</td><td>12 瓶/箱</td><td class="num">78.00</td><td class="num">92.00</td><td><span class="tag good">在售</span></td></tr>
        <tr><td class="num">0101010112</td><td>袋装 300ml</td><td>醋类</td><td>300ml 袋</td><td>20 袋/箱</td><td class="num">45.00</td><td class="num">54.00</td><td><span class="tag good">在售</span></td></tr>
        <tr><td class="num">0101020014</td><td>果醋饮品 330ml</td><td>饮品类</td><td>330ml 瓶</td><td>24 瓶/箱</td><td class="num">88.00</td><td class="num">104.00</td><td><span class="tag good">在售</span></td></tr>
        <tr><td class="num">0101010227</td><td>米醋 2L 桶装</td><td>醋类</td><td>2L 桶</td><td>6 桶/箱</td><td class="num">120.00</td><td class="num">140.00</td><td><span class="tag serious"><span class="dot serious"></span>下架</span></td></tr>
      </tbody>
    </table>
  </div>
  <div class="kpi-note mt8">注：破损补偿按发货数量 × 比例，瓶装 0.5% / 袋装 2%，季度结束次月货补。</div>
`;
