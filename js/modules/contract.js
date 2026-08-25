// 模块：经销合同
PAGES_MAP['contract'] = () => `
  <div class="toolbar">
    <input placeholder="搜索客户 / 合同编号" style="width:240px" />
    <select><option>全部状态</option><option>有效</option><option>即将到期</option><option>已到期</option></select>
    <span class="spacer"></span>
    <button class="btn primary">＋ 新建合同</button>
  </div>
  <div class="card">
    <table>
      <thead><tr><th>客户</th><th>合同编号</th><th>合同名称</th><th>有效期起</th><th>有效期止</th><th>状态</th><th>操作</th></tr></thead>
      <tbody>
        <tr><td>华北总经销 王建国</td><td>HT-2024-001</td><td>华北区经销合同</td><td class="num">2024-01-01</td><td class="num">2026-12-31</td><td><span class="tag good">有效</span></td><td class="link">查看</td></tr>
        <tr><td>华东分销 李伟</td><td>HT-2024-002</td><td>华东区分销合同</td><td class="num">2024-09-20</td><td class="num">2026-09-19</td><td><span class="tag warn"><span class="dot warn"></span>30天到期</span></td><td class="link">查看</td></tr>
        <tr><td>永辉超市(华北)</td><td>HT-2025-003</td><td>KA 直供合同</td><td class="num">2025-01-01</td><td class="num">2026-12-31</td><td><span class="tag good">有效</span></td><td class="link">查看</td></tr>
        <tr><td>家乐福(华东)</td><td>HT-2023-004</td><td>KA 直供合同</td><td class="num">2023-06-01</td><td class="num">2026-05-31</td><td><span class="tag crit"><span class="dot crit"></span>已到期</span></td><td class="link">查看</td></tr>
      </tbody>
    </table>
  </div>
`;
