# -*- coding: utf-8 -*-
"""生成《天津天立 CRM 小程序 · 运维维保说明》Word 稿"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BODY_FONT = u'宋体'
HEAD_FONT = u'黑体'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), u'CRM运维维保说明-v1.3.docx')

doc = Document()

# 页面：A4，常规页边距
sec = doc.sections[0]
sec.page_width = Cm(21.0)
sec.page_height = Cm(29.7)
sec.left_margin = Cm(2.6)
sec.right_margin = Cm(2.6)
sec.top_margin = Cm(2.5)
sec.bottom_margin = Cm(2.5)

# 正文默认样式
st = doc.styles['Normal']
st.font.name = BODY_FONT
st.font.size = Pt(12)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY_FONT)
st.paragraph_format.line_spacing = 1.5
st.paragraph_format.space_after = Pt(6)


def set_run_font(run, font=BODY_FONT, size=12, bold=False, color=None):
    run.font.name = font
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), font)
    if color:
        run.font.color.rgb = color


def h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(18)
    p.paragraph_format.space_after = Pt(8)
    r = p.add_run(text)
    set_run_font(r, HEAD_FONT, 15, True)
    return p


def h2(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(text)
    set_run_font(r, HEAD_FONT, 12.5, True)
    return p


def para(text, size=12, bold=False, indent=True, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if indent:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    r = p.add_run(text)
    set_run_font(r, BODY_FONT, size, bold)
    return p


def bullet(text, size=12):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Pt(18)
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(u'· ' + text)
    set_run_font(r, BODY_FONT, size)
    return p


def shade(cell, hexcolor='F2F2F2'):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement('w:shd')
    sh.set(qn('w:val'), 'clear')
    sh.set(qn('w:color'), 'auto')
    sh.set(qn('w:fill'), hexcolor)
    tcPr.append(sh)


def table(headers, rows, widths=None, font_size=10.5):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    layout = OxmlElement('w:tblLayout')
    layout.set(qn('w:type'), 'fixed')
    t._tbl.tblPr.append(layout)
    hdr = t.rows[0].cells
    for i, htxt in enumerate(headers):
        hdr[i].text = ''
        p = hdr[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(htxt)
        set_run_font(r, HEAD_FONT, font_size, True)
        shade(hdr[i])
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.15
            r = p.add_run(str(val))
            set_run_font(r, BODY_FONT, font_size)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t


def page_number_footer():
    footer = sec.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run()
    set_run_font(r, BODY_FONT, 9)
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    p._p.append(fld)


page_number_footer()

# ============ 封面 ============
for _ in range(4):
    doc.add_paragraph()
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run(u'天津天立 · CRM 小程序')
set_run_font(r, HEAD_FONT, 16, False)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(6)
r = p.add_run(u'运维维保说明')
set_run_font(r, HEAD_FONT, 30, True)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(16)
r = p.add_run(u'定期维护 · 巡检 · 应急响应 · 数据保留')
set_run_font(r, BODY_FONT, 12)

for _ in range(8):
    doc.add_paragraph()

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run(u'版本：v1.3（待评审）')
set_run_font(r, BODY_FONT, 11)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run(u'日期：2026 年 12 月 10 日')
set_run_font(r, BODY_FONT, 11)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run(u'编制：项目维护方')
set_run_font(r, BODY_FONT, 11)

doc.add_page_break()

# ============ 1 本文档说明 ============
h1(u'一、本文档说明什么')
para(u'这份文档回答三个问题：系统日常谁来管、出问题时多久能恢复、数据能留多久。内容按你们实际在用的系统写，所有数字都来自当前服务器与数据库的真实状态，不是通用模板。')
para(u'文中「服务方」指负责本系统开发与维护的团队，「贵司」指天津天立。维护动作由服务方执行；贵司需要能随时看到系统状态，入口见第四节。')

# ============ 2 系统现状 ============
h1(u'二、系统现状（2026 年 12 月 7 日实测）')
table(
    [u'项目', u'实际情况'],
    [
        [u'使用范围', u'内部业务系统：客户档案、商品与价格、下单、库存、应收账款；小程序端供业务员与经销商使用'],
        [u'客户档案', u'985 家（含已恢复的 3 家），全部来自 ERP 客商档案'],
        [u'商品', u'489 个；库存记录 127 条；历史订单 41 张、订单明细 352 条'],
        [u'数据库', u'全部表合计 4,578 行，占用 13 MB'],
        [u'上传文件', u'8.2 MB（订单照片、回单等）'],
        [u'服务器', u'2 核 CPU / 1.6 GB 内存 + 2 GB 交换分区 / 40 GB 磁盘（当前用 4.5 GB，12%）'],
        [u'域名与证书', u'tianlidl.cn，HTTPS 证书有效期至 2027 年 3 月 2 日，到期前自动续期'],
        [u'系统运行', u'7×24 小时在线，除维护窗口外不关机'],
    ],
    widths=[3.2, 12.2],
)

# ============ 3 自动保障 ============
h1(u'三、已经在自动运行、不需要人盯的保障')
para(u'下面这些是系统自己按时执行的，不占用维保工时，也会体现在每月月报里。')
table(
    [u'项目', u'频率与时间', u'内容', u'保留时长'],
    [
        [u'每日全量备份', u'每天 03:00', u'数据库 + 上传文件 + 站点程序与配置（含 nginx、服务配置、备份脚本、计划任务）', u'本机保留 14 天'],
        [u'异地备份', u'每天 04:32 自动同步', u'把当日备份上传到阿里云对象存储（独立于服务器）', u'云端保留 30 天'],
        [u'月度快照', u'每月 1 日 03:00 生成，05:30 上传', u'单独留存一份当月数据库快照，供长期追溯', u'本机与云端各保留约 25 个月'],
        [u'恢复演练', u'每月 1 日 04:00', u'自动把备份恢复到临时库，逐个表比对记录条数，结果写入演练日志', u'日志长期留存'],
        [u'运维控制台', u'每 10 分钟刷新', u'汇总上面全部结果；月报、日志可随时查看与下载', u'实时'],
    ],
    widths=[2.8, 3.6, 6.6, 2.4],
)
para(u'说明：备份文件带校验值，恢复前会先校验完整性；月度快照与每日备份分开存放，误删数据时可用月度快照回溯到当月任意一天之前的状态。')

# ============ 4 月度小维护 ============
h1(u'四、月度小维护（每月 1 次）')
para(u'这是维保的固定动作，由服务方执行。动作清单列在下面，执行结果直接反映在状态页上（见下）。')
table(
    [u'序号', u'维护项', u'具体做什么'],
    [
        [u'1', u'备份可用性检查', u'查看最近 30 天备份是否每天都有、校验值是否全部通过；抽查 1 份恢复到临时库，确认能打开'],
        [u'2', u'恢复演练结果核对', u'读每月 1 日的演练日志，确认各表记录条数与线上一致；不一致时判断是时间差还是异常'],
        [u'3', u'服务器健康检查', u'磁盘占用、内存余量、CPU 负载、数据库连接数、证书剩余天数；连续三天超标才需要处理'],
        [u'4', u'错误日志巡检', u'翻最近一个月的服务错误日志，把重复出现的报错归类，能修的当场修，需要改版的进下个版本'],
        [u'5', u'数据增量核对', u'客户、商品、订单、库存四类数据的条数与上月对比，异常增减（比如订单突然归零）主动问询'],
        [u'6', u'出具月报', u'一页纸：本月数据量、备份状态、发现的问题与处理结果、下月建议'],
    ],
    widths=[1.4, 3.8, 10.2],
)
h2(u'贵司怎么看：一个网址，四页签')
para(u'不需要等人发，也不需要懂技术。浏览器打开下面的地址，输一次账号密码（浏览器会记住）：')
p = doc.add_paragraph()
p.paragraph_format.left_indent = Pt(18)
r = p.add_run(u'https://tianlidl.cn/ops/　　账号：tianli　　密码：tianli2026')
set_run_font(r, BODY_FONT, 12, True)
para(u'页面分四页，都能点：')
table(
    [u'页签', u'放什么', u'能做什么'],
    [
        [u'概览', u'一句结论（正常 / 需要注意）与出问题的具体条目；客户、商品、订单、金额；磁盘、内存、负载、证书、近 30 天错误与登录次数', u'不用操作，打开即最新'],
        [u'月报', u'本月月报（按月累计，月底定稿）；下面每天一份当日快照，保留 40 天', u'每行可「查看」在浏览器打开，可「下载」成 Markdown 文本，直接粘进 Word 或微信'],
        [u'日志', u'备份日志、定时任务日志、恢复演练日志、服务错误日志（近 30 天）', u'页面上直接看每个文件最后 200 行；要全文点「下载全文」'],
        [u'备份', u'近 14 天备份份数、校验通过数、最新一份、站点程序备份、月度快照、最近一次演练结论', u'可下载备份清单（时间、大小、文件名）；备份文件本身不提供下载'],
        [u'用户信息表', u'全部客户登录账号与对应的商户、客商编码、联系人、手机、是否已改密码', u'一键导出 CSV，交给内勤存档；服务器每天自动同步一份，与小程序数据同源'],
    ],
    widths=[2.2, 7.6, 5.4])
para(u'备份文件之所以不放在网页上下载：里面是全部客户与订单数据，一旦被下载就无法收回。数据只在服务器与本机、阿里云对象存储各存一份，需要恢复时由服务方按每月演练过的流程操作。')
para(u'页面每 10 分钟由服务器重新生成，打开就是最新的。出问题在群里说一句；平时想确认系统好不好，打开那个网址看一眼就够。服务方休假、出差、夜间，页面照样更新，贵司不需要每月回复或签字。')

# ============ 5 季度巡检 ============
h1(u'五、季度巡检（每季 1 次）')
para(u'季度巡检是比月度更深的检查，重点是「以后会不会出问题」，不是「现在有没有问题」。')
table(
    [u'序号', u'巡检项', u'具体做什么'],
    [
        [u'1', u'整机恢复演练', u'在测试环境按手册从零重建一次：装系统环境、恢复数据库、恢复程序与配置、恢复上传文件，计时并记录卡点'],
        [u'2', u'账号与权限复核', u'列出当前所有可登录账号、角色、关联公司；离职人员账号停用；管理员账号是否过多'],
        [u'3', u'数据质量抽查', u'客户编码重复、商品价格异常、订单状态长期不动、库存为负等，出清单由业务确认'],
        [u'4', u'安全基线检查', u'系统补丁、SSH 登录方式、数据库是否只监听本机、后台入口是否暴露、日志里有无异常登录'],
        [u'5', u'容量趋势评估', u'按最近三个月的数据与图片增速，推算磁盘、内存何时到 70%，提前给出扩容建议'],
        [u'6', u'性能抽查', u'客户列表、下单、库存查询三个高频页面各测一次响应时间，超过 2 秒的找原因'],
    ],
    widths=[1.2, 3.6, 10.6],
)
para(u'巡检结论同样出一页纸，附「需要贵司决策的事项」，比如是否扩容、是否清理历史数据。')

# ============ 6 应急与安全 ============
h1(u'六、应急与安全事件处理')
h2(u'6.1 事件分级')
table(
    [u'级别', u'什么情况算这一级', u'处理原则', u'怎么通知'],
    [
        [u'P1 严重', u'系统打不开、小程序无法登录、下单报错影响正常发货、数据丢失或被篡改', u'立即放下手上其他事，先恢复使用再查原因', u'电话 + 微信群'],
        [u'P2 一般', u'部分功能异常（如导入失败、导出报错、某个页面卡顿），有替代做法', u'当天处理，先给临时做法', u'微信群'],
        [u'P3 轻微', u'显示错别字、样式错位、非关键提示不准确', u'收集起来随下一个版本一并改', u'微信群'],
    ],
    widths=[1.8, 7.2, 4.6, 1.8],
)
h2(u'6.2 处理流程')
for i, s in enumerate([
    u'发现问题：贵司任何人在微信群里说一句「什么功能、什么时候、什么现象」，附一张截图即可，不需要描述技术细节。',
    u'判定级别：服务方回复告知属于哪一级、准备怎么处理。',
    u'止损优先：P1 先恢复使用（回滚版本、重启服务、切到备份数据），再查原因；不在故障当时做耗时分析。',
    u'处理与验证：修复后在测试环境复现原问题并确认消失，再到线上验证一遍。',
    u'书面说明：P1 事件处理完后给一页说明，写清「现象、原因、处理、影响范围、如何避免再发生」。',
    u'复盘归档：进维保记录，同类问题第二次出现必须改成机制（加监控、加校验、加提示），不靠人记住。',
], 1):
    para(u'第 %d 步　%s' % (i, s), indent=False)
h2(u'6.3 安全事件专项')
para(u'涉及账号被盗、数据被批量导出、后台被异常登录、收到勒索或钓鱼信息时，按以下顺序处理：')
bullet(u'先止损：立即停用相关账号、改密码、必要时关闭外网入口，不让损失扩大。')
bullet(u'再取证：保留日志与操作记录，不做删除和覆盖，截图存档。')
bullet(u'随后通报：书面告知影响范围（哪些数据、多少人、是否外泄）。')
bullet(u'最后加固：补漏洞、加登录限制、开启双因素或 IP 白名单。')
para(u'贵司在安全事件中只需要做两件事：第一时间在群里说，以及不要自行重启服务器或删除文件。')

# ============ 7 数据保留 ============
h1(u'七、数据保留（保留两年）')
para(u'按贵司要求，业务数据保留 24 个月。具体落点如下：')
table(
    [u'数据类型', u'保留方式', u'保留时长'],
    [
        [u'客户、商品、价格、库存', u'生产库长期保存，不删除', u'长期'],
        [u'订单与订单明细', u'生产库保存最近 24 个月；更早的转入历史归档表（仍可查询）', u'24 个月在线 + 归档长期'],
        [u'登录日志、操作审计', u'生产库保存 12 个月，之后按月打包归档', u'12 个月在线 + 归档长期'],
        [u'数据库每日备份', u'本机与云端', u'本机 14 天 / 云端 30 天'],
        [u'数据库月度快照', u'本机与云端各一份', u'约 25 个月（覆盖两年要求）'],
        [u'订单照片、回单等文件', u'服务器 uploads 目录，随每日备份', u'长期'],
    ],
    widths=[4.2, 8.2, 3.0],
)
para(u'两年这个口径目前由「月度快照保留 25 个月」实际兜住：任意一天的数据，都能在当月快照或每日备份里找到。若贵司希望更严格的「可按日期点查任意历史时点」，见第八节的归档服务。')

# ============ 8 增值 ============
h1(u'八、数据归档与报表（可选，另行报价）')
para(u'这一节不影响现有维保，属于贵司可选的后续投入。目的是把系统里沉淀的订单与客户数据变成各部门能用的报表。建议分三步走，每步都能单独验收。')
table(
    [u'步骤', u'交付内容', u'贵司得到什么'],
    [
        [u'第一步：归档', u'建立历史归档表与归档任务，订单超过 24 个月自动转入；补一个「按日期查询历史订单」的入口', u'系统跑五年也不变慢，历史数据随时可查'],
        [u'第二步：报表', u'销售分析（按客户/业务员/商品/区域/月份）、客户分级与流失预警、回款与账期分析、库存周转', u'每月自动出表，替代人工汇总'],
        [u'第三步：对外', u'数据接口或共享看板，供财务、仓储、管理层各自查看', u'其他部门不用进 CRM 也能拿数'],
    ],
    widths=[2.6, 8.4, 4.4],
)
para(u'建议先做第一步和第二步的销售分析部分：这两块的数据现在就有（41 张历史订单、352 条明细、985 家客户），做完立刻能看到效果；第三步等其他部门提出具体需求再做。是否做、做哪一步，由贵司决定，涉及费用时另行确认。')

# ============ 9 两个缺口 ============
h1(u'九、目前两个真实的数据缺口')
para(u'这两项不影响系统正常使用，但会影响「用数据做分析」这件事，所以单独列出来，由贵司判断是否要补。')
h2(u'缺口一：客户在商城里的行为没有记录')
para(u'目前能查到的是「谁下了什么单」，查不到「谁看了什么、加购了什么、搜了什么没搜到」。要做客户偏好分析、商品推荐、流失预警，缺的就是这部分数据。')
para(u'补法：新增一张行为记录表和两个上报接口，页面上的浏览、加购、搜索各加一行记录。每天约几百条，存储量可忽略。工作量约 2 个工作日。')
h2(u'缺口二：收款登记功能未启用，付款数据为 0 条')
para(u'系统里有「收款登记」功能，但目前一条记录都没有，实际回款仍在线下台账。这意味着「回款及时率、账期分析、应收账龄」这类报表现在没有数据来源。')
para(u'补法二选一：① 启用收款登记，业务员收到款后在系统里登记（推荐，一次录入多处可用）；② 保留线下台账，每月导入一次汇总。两种做法都能让报表跑起来，区别是数据新鲜度。')

# ============ 10 不含项 ============
h1(u'十、维保不包含的内容')
for s in [
    u'新增功能与需求变更（如新增报表、新增审批流程、改业务规则），按第八节或单独报价。',
    u'贵司自行修改数据造成的错误（如批量改价、误删订单），可协助恢复，但恢复工时单独计。',
    u'微信小程序、阿里云、短信等第三方平台的费用与平台侧故障（如平台升级导致接口变更，协助适配不算新增）。',
    u'贵司网络、电脑、手机等终端问题。',
    u'因未按建议扩容导致的性能问题（容量评估会在季度巡检里提前给出）。',
]:
    bullet(s)

# ============ 11 待确认口径 ============
h1(u'十一、服务方式')
para(u'报障入口：项目微信群。任何人在群里发一句「什么功能、什么时候、什么现象」加一张截图即可，不需要写邮件或走工单。')
para(u'服务范围以第十节「维保不包含」为准：范围内的日常维护、巡检、故障处理与安全事件响应由服务方承担，不按小时计费；范围外的新增功能与需求变更另行确认后再做。')
para(u'系统自身的运行状态由状态页 7×24 小时自动呈现（见第四节），不依赖任何人值守，也不以工时或响应时限作为结算依据。')

# ============ 12 附录 ============
table(
    [u'项目', u'约定'],
    [
        [u'质保期', u'验收合格之日起 3 个月，免费修复合同范围内的软件缺陷'],
        [u'响应时限', u'收到问题报告后 1 个工作日内响应；影响核心业务的问题优先处理，并说明修复方案与预计时间'],
        [u'质保期后', u'如继续委托维护，2,000 元／年（含税），每个服务年度 12 个月'],
        [u'年度维护包含', u'远程运行检查、备份状态检查、故障排查、原有功能维护'],
        [u'不含', u'二次开发、新增功能、界面改版、第三方接口开发、专项数据迁移'],
    ],
    widths=[3.6, 11.8],
)
para(u'以上与合同第七条一致，如有出入以合同为准。')

h1(u'十三、双机主备（2026 年 12 月 10 日上线）')
para(u'生产环境由两台服务器同时支撑：一台主库对外服务，一台备库实时同步。备库平时不接客户流量，主库出事时顶上来。')
table(
    [u'项目', u'现状'],
    [
        [u'主库', u'60.205.144.105，对外提供服务，域名指向这台'],
        [u'备库', u'39.107.100.193，实时同步主库数据，随时可顶班'],
        [u'同步方式', u'PostgreSQL 流复制，经加密隧道传输，数据库端口不对公网开放'],
        [u'数据滞后', u'实测 0 秒（同城网络，正常在 1 秒以内）'],
        [u'备库能否顶班', u'2026-12-10 已完整演练：升主、外网访问、客户登录均通过'],
        [u'切换要多久', u'脚本执行 1 分钟内完成，加上域名解析生效最多 10 分钟'],
        [u'谁来切', u'运维人员手动执行，不做自动切换（跨公网自动切换不可靠）'],
    ],
    widths=[3.6, 11.8],
)
para(u'这套方案解决的是「一台机器整体坏掉」的情况。如果只是服务卡住或数据库卡住，先重启，不需要切换。')

h1(u'十四、监控与告警（三层）')
para(u'出问题不再靠客户打电话。现在三层各管一段，出事会主动通知到人。')
table(
    [u'监控什么', u'谁在盯', u'多久发现', u'通知方式'],
    [
        [u'服务器是否宕机', u'阿里云云监控', u'1 分钟', u'短信 + 邮件'],
        [u'网站是否打得开', u'备库每 2 分钟自检', u'连续 2 次约 4 分钟', u'短信，恢复后再发一条'],
        [u'主备数据是否同步', u'备库每 10 分钟检查', u'10 分钟', u'写入日志，供巡检查看'],
    ],
    widths=[4.4, 4.6, 3.2, 3.2],
)
para(u'另有一个对外运维页（需账号登录），四页签：概览、月报、日志、备份。贵司可随时自己打开看，不必等我们汇报。')

h1(u'十五、回滚与恢复')
para(u'三种回滚，按出错的范围选：')
bullet(u'代码改坏了：回退到上一个版本，重启服务，两分钟。')
bullet(u'数据改错了：用当天凌晨 3 点的备份恢复到临时库，核对无误后替换，半小时内。')
bullet(u'整台机器坏了：把域名指向备库，或直接用快照恢复系统盘。')
para(u'所有备份每天自动校验一次，每月 1 号自动做一次真实恢复演练，结果记在运维页「备份」页签里。演练不是看文件在不在，是真的把库恢复出来比对条数。')

h1(u'十六、附录：术语对照')
table(
    [u'文中说法', u'实际含义'],
    [
        [u'备份', u'把数据库和文件打包存一份副本，服务器坏了能靠它重建'],
        [u'快照', u'某个时间点的完整数据副本，用于找回更早的状态'],
        [u'恢复演练', u'真的拿备份去还原一次，验证备份能不能用，不是看看文件在不在'],
        [u'归档', u'把很久以前的数据挪到单独的表里，不影响日常查询速度，但仍然查得到'],
        [u'P1 / P2 / P3', u'故障严重程度分级，P1 最严重'],
        [u'埋点', u'在页面关键动作上记录一条数据，用于事后分析'],
    ],
    widths=[4.0, 11.4],
)

doc.save(OUT)
print('saved:', OUT)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
