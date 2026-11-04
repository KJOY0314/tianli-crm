# -*- coding: utf-8 -*-
# 同步看板：拜访打卡升级（定位 + 现场拍照 + 打卡记录按日期）已上线（2026-08-27）
import io

def main():
    # 1) progress.md
    p = '/var/www/crm/docs/progress.md'
    s = io.open(p, encoding='utf-8').read()
    s = s.replace(
        '**客户登录账号开通 + 数据安全 + 权限隔离 + 订单二次确认。**',
        '**拜访打卡升级 + 客户登录账号 + 数据安全 + 权限隔离。**'
    )
    old = '- **本阶段（8-27）改动**：\n  - 客户登录账号：'
    new = '- **本阶段（8-27）改动**：\n  - 拜访打卡升级：业务员用手机现场「定位 + 拍照 + 确认打卡」，打卡后按日期查看自己的打卡记录，每天每次打卡的每张照片都留存、可点开看大图\n  - 客户登录账号：'
    if old in s:
        s = s.replace(old, new)
    io.open(p, 'w', encoding='utf-8').write(s)

    # 2) index.html 最近更新
    p2 = '/var/www/crm/index.html'
    s2 = io.open(p2, encoding='utf-8').read()
    old2 = '      <li>客户登录账号上线：'
    new2 = '      <li>拜访打卡升级：手机现场「定位 + 拍照 + 确认打卡」，打卡后按日期查看自己的记录，每天每次打卡的照片都留存、可看大图</li>\n' + old2
    if old2 in s2:
        s2 = s2.replace(old2, new2)
    io.open(p2, 'w', encoding='utf-8').write(s2)
    print('OK dashboard synced')

if __name__ == '__main__':
    main()
