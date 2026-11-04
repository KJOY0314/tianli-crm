# -*- coding: utf-8 -*-
# 同步看板：客户登录账号开通（方案一）已上线（2026-08-27）
import io

def main():
    # 1) progress.md
    p = '/var/www/crm/docs/progress.md'
    s = io.open(p, encoding='utf-8').read()
    s = s.replace(
        '**数据安全落地 + 权限隔离补全 + 订单二次确认。**',
        '**客户登录账号开通 + 数据安全 + 权限隔离 + 订单二次确认。**'
    )
    old = '- **本阶段（8-27）改动**：\n  - 订单状态流转（审核 / 发货 / 签收）新增「二次确认」，避免管理员误操作'
    new = '- **本阶段（8-27）改动**：\n  - 客户登录账号：员工在客户档案里可一键「开通账号」，客户登录后仅能自助下单、查看自己的订单（角色固定「客户」、自动绑定客户档案、可随时重置密码）\n  - 订单状态流转（审核 / 发货 / 签收）新增「二次确认」，避免管理员误操作'
    if old in s:
        s = s.replace(old, new)
    io.open(p, 'w', encoding='utf-8').write(s)

    # 2) index.html 最近更新
    p2 = '/var/www/crm/index.html'
    s2 = io.open(p2, encoding='utf-8').read()
    old2 = '      <li>订单状态（审核 / 发货 / 签收）新增「二次确认」，防止管理员误操作</li>'
    new2 = '      <li>客户登录账号上线：客户档案可一键「开通账号」，客户登录后仅能自助下单、查看自己的订单（角色固定「客户」，可重置密码）</li>\n' + old2
    if old2 in s2:
        s2 = s2.replace(old2, new2)
    io.open(p2, 'w', encoding='utf-8').write(s2)
    print('OK dashboard synced')

if __name__ == '__main__':
    main()
