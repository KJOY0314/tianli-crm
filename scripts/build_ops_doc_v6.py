# -*- coding: utf-8 -*-
"""《天立独流经销商订货平台 使用与维护说明》v6.0 —— 产品说明书体例，公对公语气
用法: python scripts/build_ops_doc_v6.py
"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin, sec.bottom_margin = Cm(2.6), Cm(2.4)
sec.left_margin, sec.right_margin = Cm(3.0), Cm(2.8)

st = doc.styles['Normal']
st.font.name = '宋体'
st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
st.paragraph_format.line_spacing = 1.6
st.paragraph_format.space_after = Pt(7)


def _font(run, name='宋体', size=11, bold=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)


def h(text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(18 if level == 1 else 12)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.keep_with_next = True
    _font(p.add_run(text), '黑体', 14 if level == 1 else 12, True)
    return p


def para(text, indent=True, size=11, bold=False, after=7, center=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    if indent:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    if center:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _font(p.add_run(text), '宋体', size, bold)
    return p


def bullet(text, size=11):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Pt(22)
    p.paragraph_format.first_line_indent = Pt(-11)
    p.paragraph_format.space_after = Pt(4)
    _font(p.add_run(text), '宋体', size)
    return p


def table(rows, widths, size=10, center_first=False, header=True):
    t = doc.add_table(rows=0, cols=len(widths))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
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
    for i, row in enumerate(rows):
        cells = t.add_row().cells
        for j, val in enumerate(row):
            cells[j].text = ''
            p = cells[j].paragraphs[0]
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.line_spacing = 1.3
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
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    return t


fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
_font(fp.add_run('第 '), '宋体', 9)
f1 = OxmlElement('w:fldSimple')
f1.set(qn('w:instr'), 'PAGE')
fp._p.append(f1)
_font(fp.add_run(' 页'), '宋体', 9)

# 标题区（不用封面页）
para('天立独流经销商订货平台', indent=False, size=19, bold=True, center=True, after=4)
para('使用与维护说明', indent=False, size=19, bold=True, center=True, after=10)
para('北京佳创通程科技有限公司　2026 年 12 月', indent=False, size=10.5, center=True, after=4)
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(10)
pPr = p._p.get_or_add_pPr()
pBdr = OxmlElement('w:pBdr')
bottom = OxmlElement('w:bottom')
bottom.set(qn('w:val'), 'single')
bottom.set(qn('w:sz'), '8')
bottom.set(qn('w:color'), '000000')
pBdr.append(bottom)
pPr.append(pBdr)

para('这份说明讲三件事：系统能做什么、平时谁管、出了问题怎么找我们。文中写的数字和时点，都是 2026 年 12 月 11 日从服务器上读出来的，没有估算。')

h('一、这套系统是干什么的')
para('给经销商在线下单用，顺带把客户档案、商品价格、库存、对账、返利和售后管起来。公司内部按岗位分权限，经销商登录后只看到订货那几页。')
para('后台有 13 个模块，日常用得多的是下面这些：')
table([
    ['模块', '干什么用'],
    ['客户', '客户档案、区域与业务员归属、和 ERP 编码对上'],
    ['客户账号', '给经销商开登录账号、重置密码'],
    ['产品 / 价格', '商品、规格、条码，以及客户专属价'],
    ['库存', '入库出库、盘点、安全库存提醒'],
    ['订单', '下单、审核、发货、状态跟踪；缺货的商品会标出来'],
    ['对账 / 返利', '应收账款、账期、返利政策与结算'],
    ['售后', '退换货与售后工单'],
    ['公告 / 拜访', '发给经销商的通知；业务员拜访与动销记录'],
], [4.2, 11.0])
para('订货端五个页面：首页、订货、我的订单、对账、我的。手机上也能用，表格宽的地方需要左右滑一下。')

h('二、现在系统里有什么')
table([
    ['项目', '数量'],
    ['客户档案', '985 家（来自 ERP 客商档案）'],
    ['商品', '489 个'],
    ['库存记录', '127 条'],
    ['订单', '41 张，明细 352 条'],
    ['数据库', '13 MB，全表 7,615 行'],
    ['上传文件', '8.2 MB（订单照片、回单）'],
], [5.0, 10.2])
para('服务器是两台同规格的云主机（2 核 2G、40G 盘），一台对外服务，一台实时同步数据。目前 CPU 占用不到 20%，磁盘用了 23%，还有余量。')

h('三、这些事系统自己做，不用人管')
table([
    ['什么时候', '做什么', '留多久'],
    ['每天 03:00', '备份数据库、上传文件、站点程序与配置', '本机 14 天'],
    ['每天 04:34', '把备份再传一份到云端', '云端 30 天'],
    ['每月 1 日 03:00', '做一份当月快照', '本机与云端各两年'],
    ['每月 1 日 04:00', '拿最近的备份真的还原一次，看能不能用', '日志长期'],
    ['每月 1 日 04:20', '从云端取备份再还原一次，验证异地那份是好的', '日志长期'],
    ['每季度头一天', '出一份季度巡检报告', '长期'],
    ['每 10 分钟', '刷新运维页上的数据', '实时'],
], [4.0, 8.4, 3.4])
para('这些结果都能在一个网页上看到：https://tianlidl.cn/ops/ ，账号 tianli，密码我们单独发。页面每 10 分钟自己更新，打开就是最新的，不需要我们在线。')

h('四、需要人做的事不多')
para('每月，半小时左右：')
bullet('打开运维页的备份页，看最近 30 天的备份是不是每天都齐、校验是不是都过。')
bullet('看概览页有没有黄色提示，有就点进去，把截图发到项目群。')
bullet('抽一张单子，确认客户下的单内勤这边能看到、能往下推。')
bullet('看月报页，本月数据跟上月比有没有明显不对的地方。')
para('每季，一小时左右：')
bullet('看季度巡检报告，确认数据量、备份、告警三项没有异常。')
bullet('核对一次账号清单，离职的人把账号停掉。')

h('五、出问题怎么找我们')
para('直接在项目微信群里说，讲清三件事：哪个功能、什么时候、看到什么现象，能截图就截图。这样我们定位最快。')
table([
    ['什么情况', '我们多久回应', '多久能好'],
    ['整站打不开、登录不了、下单报错，所有人都受影响', '2 小时内回应', '当天恢复'],
    ['某个模块用不了，或者一部分人用不了', '工作日 8 小时内回应', '2 个工作日内'],
    ['显示不对、操作别扭、数据有疑问', '3 个工作日内答复', '排进下个版本或另行商量'],
], [8.6, 3.6, 3.4])
para('遇到一级情况，我们会先判断是整体故障还是单点问题；必要时把备用服务器顶上来，切换脚本一分钟跑完，域名生效最多十分钟。恢复之后在群里说明原因和处理结果。')
para('如果发现数据可能泄露、账号被盗用、页面被人改过，请立刻在群里喊，我们会断掉受影响的账号、留存日志、判断影响范围，然后通知贵司负责人。这个过程不在群里讨论细节，也不自行删数据。')

h('六、数据在哪儿，会不会丢')
table([
    ['类型', '放在哪', '留多久'],
    ['每日备份', '服务器本地 + 云端', '本地 14 天，云端 30 天'],
    ['月度快照', '服务器本地 + 云端', '两年'],
    ['上传的图片文件', '服务器本地 + 云端', '跟着备份走'],
    ['业务数据', '数据库', '长期，系统里可以导出 Excel'],
    ['操作与登录日志', '数据库', '长期，运维页能查近 30 天'],
], [4.4, 6.6, 4.6])
para('丢数据分两种情况处理：单张表误删或改错，从最近一次每日备份里把那几张表拿出来恢复；整台机器坏了，用整机备份或者把备用服务器升上来。两种办法都实际演练过，不是纸面流程。')
para('要把数据整体拿走（比如迁到贵司自己的服务器），跟我们说一声，1 个工作日内提供备份文件，并附恢复说明。这项不额外收费，建议一季度不超过一次。')

h('七、一年多少钱，包含什么')
para('人员维护 2,000 元，云资源参考 2,800 元，合计 4,800 元／年，按合同第七条结算。云资源实际花多少以阿里云账单为准。')
para('包含：现有功能稳定运行、上面那些自动任务、每月每季的维护、按第五节响应故障、本文档写的恢复能力。')
para('不包含，需要时单独商量工期和费用：新增功能与界面改版、跟第三方系统对接、专项数据迁移、贵司自己改数据造成的修复、云资源和短信等第三方平台费用、贵司网络和电脑手机的问题、业务涨上来之后的扩容。')

h('八、几个常问的问题')
table([
    ['问题', '回答'],
    ['手机能用吗', '能，用浏览器打开同一个网址。表格宽的地方要左右滑，不影响下单。'],
    ['能在线付款吗', '不能。现在是下单、发货、线下收款、系统里登记对账，没有接支付。'],
    ['以后想换服务器，数据能带走吗', '能。整库导出成备份文件，在新服务器上恢复，域名改个指向就行，我们协助做一次。'],
    ['经销商忘了密码怎么办', '内勤在客户账号模块里重置，重置后的初始密码对方登录时会要求改掉。'],
    ['想加个功能怎么办', '在群里说，我们评估后给工期和费用，确认了再做，不混进年度维护里。'],
    ['运维页谁能看', '只给贵司对接运维的人。上面是统计数据，不含客户明细。'],
], [5.0, 10.2])

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(16)
_font(p.add_run('以上内容与系统实际运行有出入的地方，以实际为准，我们随时改。'), '宋体', 10)

out = os.path.join('docs', '交付', 'CRM使用与维护说明-v6.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('saved', os.path.abspath(out))
