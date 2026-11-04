# -*- coding: utf-8 -*-
# 修正看板：权限模型从「按职级分权」改为「员工全权 + 客户受限」（2026-08-27 二次调整）
import io

def main():
    # 1) index.html
    p = '/var/www/crm/index.html'
    s = io.open(p, encoding='utf-8').read()
    old = '      <li>权限隔离补全：后端对客户/产品/合同/财务/订单状态等「写操作」加角色校验（业务员仅看自己名下、不可审核发货；财务/产品/合同仅授权角色可改），前端同步隐藏无权按钮</li>'
    new = '      <li>权限模型调整：员工不分职级、全部权限（老板/总监/经理/业务员/内勤均可看全部模块、做全部操作）；仅「客户」账户受限（只能下单、看自己的订单）</li>'
    if old in s:
        s = s.replace(old, new)
    io.open(p, 'w', encoding='utf-8').write(s)

    # 2) progress.md
    p2 = '/var/www/crm/docs/progress.md'
    s2 = io.open(p2, encoding='utf-8').read()
    old2 = '  - 权限隔离补全：后端对客户 / 产品 / 合同 / 财务 / 订单状态等「写操作」加角色校验，业务员只能看自己名下数据、不能审核发货或改他人数据，前端同步隐藏无权按钮'
    new2 = '  - 权限模型调整：员工不分职级、全部权限（5 类员工均可看全部模块、做全部操作）；仅「客户」账户受限（只能下单、看自己的订单）'
    if old2 in s2:
        s2 = s2.replace(old2, new2)
    io.open(p2, 'w', encoding='utf-8').write(s2)
    print('OK dashboard corrected')

if __name__ == '__main__':
    main()
