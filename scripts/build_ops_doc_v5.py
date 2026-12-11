# -*- coding: utf-8 -*-
"""《天立 CRM 运维维保说明》v5.0 —— 标准技术文档体例（概述／架构／功能／运维／服务／附录）
用法: python scripts/build_ops_doc_v5.py
"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

DOC_NO, VER = 'TLDL-CRM-OPS-2026-005', 'v5.0'

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin, sec.bottom_margin = Cm(2.8), Cm(2.4)
sec.left_margin, sec.right_margin = Cm(3.0), Cm(2.6)

st = doc.styles['Normal']
st.font.name = '宋体'
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
st.paragraph_format.line_spacing = 1.5
st.paragraph_format.space_after = Pt(6)


def _font(run, name='宋体', size=10.5, bold=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)


def h(text, level=1):
    sizes = {1: 15, 2: 12.5, 3: 11}
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16 if level == 1 else 10)
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.keep_with_next = True
    _font(p.add_run(text), '黑体', sizes[level], True)
    return p


def para(text, indent=True, size=10.5, bold=False, after=6, center=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    if indent:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    if center:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _font(p.add_run(text), '宋体', size, bold)
    return p


def bullet(text, size=10.5):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Pt(21)
    p.paragraph_format.first_line_indent = Pt(-10.5)
    p.paragraph_format.space_after = Pt(4)
    _font(p.add_run(text), '宋体', size)
    return p


def caption(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    _font(p.add_run(text), '黑体', 9.5)
    return p


def _borders(t):
    tblPr = t._tbl.tblPr
    b = OxmlElement('w:tblBorders')
    for edge, w in (('top', 12), ('bottom', 12), ('insideH', 4)):
        el = OxmlElement('w:' + edge)
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), str(w))
        el.set(qn('w:color'), '000000')
        b.append(el)
    for edge in ('left', 'right', 'insideV'):
        el = OxmlElement('w:' + edge)
        el.set(qn('w:val'), 'none')
        el.set(qn('w:sz'), '0')
        b.append(el)
    tblPr.append(b)


def table(rows, widths, header=True, size=9.5, center_first=False):
    t = doc.add_table(rows=0, cols=len(widths))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    _borders(t)
    for i, row in enumerate(rows):
        cells = t.add_row().cells
        for j, val in enumerate(row):
            cells[j].text = ''
            p = cells[j].paragraphs[0]
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.25
            if center_first and i > 0 and j == 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            _font(p.add_run(str(val)), '宋体', size, bold=(header and i == 0))
    for i, row in enumerate(t.rows):
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement('w:cantSplit'))
        if header and i == 0:
            trPr.append(OxmlElement('w:tblHeader'))
    t.autofit = False
    layout = OxmlElement('w:tblLayout')
    layout.set(qn('w:type'), 'fixed')
    t._tbl.tblPr.append(layout)
    for j, w in enumerate(widths):
        t.columns[j].width = Cm(w)
        for row in t.rows:
            row.cells[j].width = Cm(w)
    return t


hp = sec.header.paragraphs[0]
hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = hp.add_run('天津市天立独流老醋股份有限公司　经销商订货平台运维维保说明')
_font(r, '宋体', 8.5)
r.font.color.rgb = RGBColor(0x59, 0x59, 0x59)

fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
_font(fp.add_run(f'{DOC_NO}　{VER}　第 '), '宋体', 8.5)
f1 = OxmlElement('w:fldSimple')
f1.set(qn('w:instr'), 'PAGE')
fp._p.append(f1)
_font(fp.add_run(' 页　共 '), '宋体', 8.5)
f2 = OxmlElement('w:fldSimple')
f2.set(qn('w:instr'), 'NUMPAGES')
fp._p.append(f2)
_font(fp.add_run(' 页'), '宋体', 8.5)

# 封面
for _ in range(4):
    doc.add_paragraph()
para('天立独流经销商订货平台（CRM）', indent=False, size=20, bold=True, center=True, after=6)
para('运维维保说明', indent=False, size=20, bold=True, center=True, after=40)
para('Operations & Maintenance Specification', indent=False, size=11, center=True, after=60)
para('甲方：天津市天立独流老醋股份有限公司', indent=False, size=11, center=True, after=4)
para('乙方：北京佳创通程科技有限公司', indent=False, size=11, center=True, after=4)
para(f'文档编号：{DOC_NO}', indent=False, size=11, center=True, after=4)
para(f'版本：{VER}　　编制日期：2026 年 12 月 11 日', indent=False, size=11, center=True, after=4)

doc.add_page_break()

h('文档信息')
table([
    ['项目', '内容'],
    ['文档名称', '天立独流经销商订货平台（CRM）运维维保说明'],
    ['文档编号', DOC_NO],
    ['版本', VER],
    ['适用范围', '天津市天立独流老醋股份有限公司经销商订货平台及其配套运维体系'],
    ['读者对象', '甲方运维对接人、业务管理员（内勤、财务）、乙方服务人员'],
    ['数据基准日', '2026 年 12 月 11 日（文中数据量、时间点均以该日实测为准）'],
    ['编制单位', '北京佳创通程科技有限公司'],
    ['文档状态', '交付版'],
], [3.4, 12.0])

caption('修订记录')
table([
    ['版本', '日期', '修订内容'],
    ['v1.0', '2026-12-07', '首次编制，覆盖备份、巡检、应急响应'],
    ['v2.0', '2026-12-10', '补充双机主备、监控分层、恢复演练结果'],
    ['v3.0', '2026-12-11', '按标准技术文档体例重排'],
    ['v4.0', '2026-12-11', '明确读者对象，精简服务承诺'],
    [VER, '2026-12-11', '补充系统架构、功能模块、部署与运维章节'],
], [2.2, 3.0, 10.2], center_first=True)

caption('目录')
toc = [
    ('一、概述', '编写目的、读者对象、文档范围、约定'),
    ('二、系统概述', '业务定位、技术架构、部署结构、数据规模'),
    ('三、功能模块', '后台管理端、订货端、角色与权限'),
    ('四、运维管理', '自动任务、监控告警、备份恢复、双机切换、控制台'),
    ('五、服务与支持', '服务范围、故障分级、安全事件、服务报告'),
    ('六、交付与验收', '交付物清单、验收方式、当前状态'),
    ('七、数据管理', '保留策略、导出归档、迁移说明'),
    ('八、附录', '术语表、常用操作速查、对接信息'),
]
for a, b in toc:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.left_indent = Pt(12)
    _font(p.add_run(f'{a}　——　{b}'), '宋体', 10)

doc.add_page_break()

h('一、概述')

h('1.1　编写目的', 2)
para('本文档说明天立独流经销商订货平台（以下简称「本系统」）的运行现状、技术构成、功能范围与运维保障方式，作为甲乙双方在交付验收、日常运维、故障处理三方面的共同依据。')
para('全文按「系统是什么、怎么运维、服务边界在哪」的顺序组织，读者可按需查章，不必通读。')

h('1.2　读者对象', 2)
caption('表 1-1　读者与关注章节')
table([
    ['读者', '关注章节', '用途'],
    ['甲方运维对接人', '第二、四、六、七章', '掌握系统构成、备份与切换机制，参与验收'],
    ['业务管理员（内勤、财务）', '第三章、第五章', '了解功能范围与报障方式'],
    ['乙方服务人员', '全文', '作为服务执行与交接依据'],
], [4.4, 4.4, 6.6])

h('1.3　文档范围', 2)
para('覆盖：系统现状、功能模块、运维任务、服务响应、数据保留、交付验收。')
para('不覆盖：源码级技术设计（见《需求与设计说明》）、逐屏操作步骤（见《后台操作手册》）、商务条款（见合同正文）。')
para('文中频次、时间点、数据量均为 2026 年 12 月 11 日实测，可在服务器定时任务与运维控制台核对。未能核实的内容不写入本文档。')

h('1.4　约定', 2)
bullet('称谓：称甲方为「贵司」，乙方为「服务方」。')
bullet('时间：均为北京时间（UTC+8）。')
bullet('标「实测」的数值取自运行环境，非估算。')
bullet('涉及金额以合同与云服务账单为准，文中仅列参考值。')

h('二、系统概述')

h('2.1　业务定位', 2)
para('本系统面向天立独流老醋的经销商渠道，承担三件事：客户与商品档案统一维护、经销商在线下单与订单流转、配套的库存、对账、返利与售后管理。使用方分公司内部（老板、财务、内勤、业务员、仓库）与外部经销商两类，共用一套系统，按角色区分可见范围。')

h('2.2　技术架构', 2)
para('系统采用前后端分离的轻量架构，各层职责如下。')
caption('表 2-1　系统分层')
table([
    ['层次', '构成', '说明'],
    ['访问层', '浏览器（PC／手机）', '不安装客户端，输入网址即可使用；手机端可用，宽表需左右滑动'],
    ['接入层', 'Nginx', '统一入口，负责 HTTPS、静态资源与请求转发'],
    ['应用层', 'Node.js 常驻服务', '提供后台管理与订货端全部接口，按角色鉴权'],
    ['数据层', 'PostgreSQL 18 主备', '主库对外读写，备库实时同步；数据库端口不对公网开放'],
    ['文件层', '服务器本地目录 + 对象存储', '订单照片、回单等上传文件，备份同步至对象存储'],
], [2.6, 5.0, 8.8])
para('架构上刻意保持简单：单体应用加单主库，不引入微服务、消息队列与缓存中间件。以当前数据量（全表 7,615 行、13 MB）与并发水平，该结构足以支撑，且故障定位链短、恢复手段明确。')

h('2.3　部署结构', 2)
para('系统部署在两台同地域、同可用区的云服务器上，构成主备结构。')
caption('表 2-2　部署与容灾')
table([
    ['项目', '配置'],
    ['主库服务器', '2 核 / 2 GB 内存 / 40 GB 云盘，承载应用与数据库，对外提供服务'],
    ['备库服务器', '同规格，实时接收主库数据变更，平时不对外提供服务'],
    ['同步方式', 'PostgreSQL 流复制，经加密隧道传输；实测数据延迟 0 秒'],
    ['切换方式', '主库不可用时由服务方执行切换脚本，备库升为主库；域名解析生效时间取决于缓存，最长十分钟'],
    ['切换演练', '2026-12-10 完成一次完整演练：升主、外网访问、客户登录均正常，演练数据已清理'],
    ['域名与证书', 'tianlidl.cn；HTTPS 证书有效期至 2027 年 3 月 2 日，到期前自动续期'],
], [3.6, 11.8])

h('2.4　数据规模', 2)
caption('表 2-3　数据规模实测')
table([
    ['项目', '数量', '说明'],
    ['客户档案', '985 家', '全部来自 ERP 客商档案导入'],
    ['商品', '489 个', '含价格与规格'],
    ['库存记录', '127 条', '按商品与仓库分别记录'],
    ['订单', '41 张', '含订单明细 352 条'],
    ['数据库容量', '13 MB', '全表合计 7,615 行'],
    ['上传文件', '8.2 MB', '订单照片、回单等'],
], [3.6, 3.6, 8.2], center_first=True)
para('现有规模下，单台 2 核服务器在业务高峰的 CPU 占用低于 20%，磁盘占用 23%，容量与性能均有余量。')

h('三、功能模块')
para('系统分后台管理端与订货端两部分，共 13 个后台模块、5 个订货端页面，按 6 类角色分配权限。')

h('3.1　后台管理端', 2)
caption('表 3-1　后台模块')
table([
    ['模块', '主要功能'],
    ['工作台', '待办与关键数据概览'],
    ['客户', '客户档案维护、ERP 编码对照、区域与业务员归属'],
    ['客户账号', '为经销商开通登录账号、重置密码、绑定可下单公司'],
    ['产品', '商品档案、规格、条码与分类'],
    ['价格', '价格体系与客户专属价'],
    ['库存', '入库、出库、盘点、安全库存与负数预警'],
    ['订单', '下单、审核、发货、状态流转与缺货标记'],
    ['合同', '合同登记与到期提醒'],
    ['对账', '应收对账、账期与回款登记'],
    ['返利', '返利政策与结算'],
    ['售后', '退换货与售后工单'],
    ['公告', '面向经销商的通知发布'],
    ['拜访', '业务员拜访记录与动销跟踪'],
], [3.4, 12.0])

h('3.2　订货端', 2)
para('经销商通过同一网址登录后进入订货端，只见五个页面：首页、订货、我的订单、对账、我的。订货端不显示后台入口，服务端接口同步校验角色，非客户账号调用后台接口一律拒绝。')

h('3.3　角色与权限', 2)
caption('表 3-2　角色可见范围')
table([
    ['角色', '可见模块'],
    ['老板 / 管理层', '全部模块'],
    ['财务', '客户、账号、库存、订单、对账、返利、售后'],
    ['内勤', '客户、账号、产品、价格、库存、订单、对账、售后、公告'],
    ['业务员', '客户、账号、库存、订单、售后、拜访'],
    ['仓库', '订单、库存、售后'],
    ['客户（经销商）', '仅订货端五个页面'],
], [4.0, 11.4])
para('客户增减、账号开通、初始密码重置仅内勤与老板可操作。前端路由与服务端接口同时拦截，不只是隐藏按钮。')

h('四、运维管理')

h('4.1　自动执行的任务', 2)
para('下列任务由服务器定时执行，无需人工值守，执行结果汇总在运维控制台。')
caption('表 4-1　定时任务')
table([
    ['任务', '执行时刻', '内容', '保留'],
    ['每日备份', '每天 03:00', '数据库、上传文件、站点程序与配置', '本机 14 天'],
    ['异地备份', '每天 04:34', '上项同步至对象存储', '云端 30 天'],
    ['本机恢复验证', '每月 1 日 04:00', '用最新备份还原临时库并比对条数', '日志长期'],
    ['云端恢复演练', '每月 1 日 04:20', '从对象存储取回备份并恢复，验证异地副本可用', '日志长期'],
    ['月度快照', '每月 1 日 03:00 生成、05:30 上传', '单独留存当月数据库快照', '本机与云端各 760 天'],
    ['季度巡检报告', '每季度首日 05:00', '汇总当季数据、备份、告警与异常', '长期'],
    ['状态页刷新', '每 10 分钟', '更新概览、月报、日志、备份四页', '实时'],
], [3.0, 4.2, 6.4, 2.4])
para('异地备份的实际触发区间为 04:31 至 04:34，取决于前序备份完成时间，文中统一记为 04:34。')

h('4.2　监控与告警', 2)
para('监控分三层，各管一段，避免出现有监控却没人知道的情况。')
caption('表 4-2　监控分层')
table([
    ['监控对象', '手段', '发现时效', '通知方式'],
    ['服务器宕机', '云平台主机监控', '约 1 分钟', '短信 + 邮件'],
    ['网站不可访问', '备库每分钟自检主库站点', '约 4 分钟', '短信；恢复后再发一条'],
    ['主备同步中断', '备库每 10 分钟比对同步状态', '约 10 分钟', '写入日志，控制台可见'],
], [4.2, 5.6, 3.0, 3.2])
para('短信通道依赖云服务商签名报备，审核完成前告警短信无法送达，此时以邮件为准。该项不影响系统运行。')

h('4.3　备份与恢复', 2)
para('备份分三级：每日备份、月度快照、异地副本。三者互相独立，任一损坏不影响其余两项。')
para('恢复分两种场景：单表误删或误改，从最近一次每日备份中取该表恢复；整机故障，用最近一次整机备份或备库升主。两种场景均已在演练中验证。')

h('4.4　双机切换', 2)
para('主库确认不可用时，由服务方按下列顺序操作，全程有脚本支持，不需要逐条敲命令。')
bullet('一、确认主库确实不可用（排除网络抖动）：从备库连续三次访问主库站点均失败。')
bullet('二、在备库执行切换脚本提升为主库，应用随之指向本地数据库。')
bullet('三、将域名解析改指向备库，等待生效，最长十分钟。')
bullet('四、通知贵司对接人，说明切换时间与影响范围。')
para('原主库恢复后不自动回切，作为备库继续承接同步，避免来回抖动。')

h('4.5　运维控制台', 2)
para('地址 https://tianlidl.cn/ops/ ，账号 tianli，密码由服务方单独提供。控制台每 10 分钟由服务器重新生成，打开即为最新状态，不依赖服务方在线。')
caption('表 4-3　控制台页面')
table([
    ['页面', '内容'],
    ['概览', '总体结论与异常条目、业务数据量、双机状态、服务器资源、近 30 天错误与登录、近 90 天到期事项'],
    ['月报', '本月月报（按日累计）、季度巡检报告、每日快照文件，可在线查看或下载'],
    ['日志', '备份、定时任务、恢复演练、服务错误四类日志，可下载全文'],
    ['备份', '备份份数、最新一份、校验结果、快照与异地副本清单'],
], [3.0, 12.4])

h('五、服务与支持')

h('5.1　服务范围', 2)
para('年度维护包含：现有功能的稳定运行、第四章所列自动任务、月度与季度维护、按 5.2 响应故障、本文档所列恢复能力。')
para('不包含（需要时另行约定工期与费用）：新增功能与界面改版、第三方系统对接、专项数据迁移、贵司自行修改数据造成的修复、云资源与短信等第三方平台费用、贵司网络与终端设备问题、业务增长带来的扩容。')

h('5.2　故障分级与响应', 2)
para('报障统一走项目微信群，附三样信息：哪个功能、发生时间、看到的现象（截图最佳）。该通道同时满足合同 7.1 条的响应要求。')
caption('表 5-1　故障分级')
table([
    ['级别', '判定标准', '响应时间', '恢复目标'],
    ['一级', '整站无法访问、无法登录、下单报错影响全部用户', '2 小时内', '当日恢复'],
    ['二级', '单个模块不可用，或部分用户无法使用', '8 小时内（工作日）', '2 个工作日内'],
    ['三级', '显示异常、操作不便、数据疑问', '3 个工作日内答复', '纳入下个版本或另行约定'],
], [2.0, 7.6, 3.2, 3.0], center_first=True)
para('处理顺序：先在控制台判断是整体故障还是单点问题；一级事件直接介入，必要时启用双机切换；恢复后在群内说明原因与处理结果；同类问题重复出现时纳入版本修复。')

h('5.3　安全事件', 2)
para('发现疑似数据泄露、账号被盗用、页面被篡改，立即在群内发出，并按四步处理：断开受影响账号、保存相关日志、判断影响范围、通知贵司负责人。处置过程中不在群内讨论细节，不自行删除数据。')

h('5.4　服务报告与沟通', 2)
para('月报由系统自动生成，服务方每月复核并在群内说明异常项；季度巡检报告由系统生成，服务方复核后随季度沟通说明。临时故障以群内消息为准，重大事件另出具书面说明。')

h('六、交付与验收')
para('按合同第五条逐项交付、逐项验收，每一项均可在贵司现有环境当场完成。')
caption('表 6-1　交付物与验收方式')
table([
    ['交付物', '包含内容', '验收方式'],
    ['需求与设计', '功能清单、业务流程、页面设计源文件、角色与权限说明', '按确认版本逐项核对，标注已完成与待完成'],
    ['完整源码', '后台管理端、订货端、服务端源码，Git 仓库、依赖锁定文件、数据库初始化脚本', '从交付仓库重新拉取，按文档构建并运行'],
    ['部署与发布资料', '环境说明、部署步骤、回滚方法、备份与恢复说明', '由贵司人员按文档完成一次测试环境部署'],
    ['账号与资源', '域名、云服务器、对象存储归属与续费清单', '贵司以自有账号登录，核对管理员权限与资源归属'],
    ['测试与验收记录', '核心流程测试结果、已知问题、未接通能力说明', '用约定账号走通下单、库存、对账三条主流程'],
    ['运维与售后', '本文档、后台操作手册、常见故障处理', '由内勤独立完成一次日常操作，如新增商品、处理订单、导出数据'],
], [3.0, 7.6, 5.0])
para('当前状态：六项中五项已完成；测试与验收记录待贵司组织验收时补齐签字页。')

h('七、数据管理')

h('7.1　保留策略', 2)
caption('表 7-1　数据保留')
table([
    ['类型', '存放位置', '保留时长', '取用方式'],
    ['每日数据库备份', '本机 + 对象存储', '本机 14 天，云端 30 天', '服务方恢复，或贵司下载'],
    ['月度快照', '本机 + 对象存储', '760 天', '同上，用于追溯两年内任意月份'],
    ['上传文件', '本机 + 对象存储', '随备份同步', '直接取用'],
    ['业务数据', '数据库', '长期', '系统内导出 Excel'],
    ['操作与登录日志', '数据库', '长期', '控制台日志页可查近 30 天'],
], [3.6, 4.0, 4.0, 3.8])

h('7.2　导出与归档', 2)
para('业务数据可在系统内按条件导出 Excel；整库导出由服务方在接到请求后 1 个工作日内提供，格式为 PostgreSQL 备份文件，附恢复说明。导出不额外收费，建议每季度不超过一次。')

h('7.3　迁移说明', 2)
para('贵司需将系统迁移至自有服务器或更换云厂商时，服务方提供一次迁移支持：导出数据、部署至目标环境、校验条数、切换域名。迁移不改变数据结构，迁移后第四章所列运维任务照常运行。')

h('八、附录')

h('A　术语表', 2)
caption('表 A-1　文中技术词对照')
table([
    ['术语', '含义'],
    ['主库 / 备库', '主库对外提供服务；备库实时复制主库数据，主库故障时由备库接管'],
    ['流复制', '数据库层面的实时同步，主库每次写入都会传到备库'],
    ['快照', '整台服务器在某一时刻的完整副本，用于整机回滚'],
    ['对象存储', '云上的文件柜，备份存放于此，服务器损坏不影响其中数据'],
    ['恢复演练', '用备份真实还原一次，验证备份可用，而非仅检查文件是否存在'],
    ['RTO', '从故障发生到系统重新可用的最长时间'],
], [4.0, 11.4])

h('B　常用操作速查', 2)
caption('表 B-1　日常高频操作入口')
table([
    ['要做的事', '在哪里做'],
    ['查看系统是否正常', '控制台概览页顶部的结论区'],
    ['查看备份是否正常', '控制台备份页，看最新一份与校验结果'],
    ['查看本月数据', '控制台月报页，可在线查看或下载'],
    ['新增客户 / 开账号', '后台客户、客户账号模块（内勤、老板）'],
    ['报障', '项目微信群，附功能、时间、截图'],
], [5.0, 10.4])

h('C　对接信息', 2)
caption('表 C-1　系统入口与账号')
table([
    ['用途', '地址 / 账号'],
    ['业务系统（后台与订货端）', 'https://tianlidl.cn/app/'],
    ['运维控制台', 'https://tianlidl.cn/ops/ ，账号 tianli'],
    ['账号分配', '经销商账号由内勤在客户账号模块开通；内部员工账号由服务方按角色创建'],
], [5.0, 10.4])

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(20)
_font(p.add_run('（全文完。文中配置与数据以 2026 年 12 月 11 日实测为准；如与合同表述不一致，以合同为准。）'), '宋体', 9)

out = os.path.join('docs', '交付', 'CRM运维维保说明-v5.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('saved', os.path.abspath(out))
