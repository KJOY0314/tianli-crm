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
    _font(p.add_run('· ' + text), '宋体', size)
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

para('本文档包含三件事：系统功能、平时谁以及如何运维、出了问题怎么联系我。目前系统已录入 985 家经销商、489 个商品、41 张订单，本文档以以上数据作为现有数据基础。')

h('一、系统说明')
para('本系统核心功能包括：客户与商品档案、客户专属价格、库存、订货与订单流转、对账与返利、售后工单、公告与拜访记录；内置权限管理，依据用户身份智能管控可视可用功能范围。')
para('后台共 13 个模块，按项目需求敲定，其作用如下：')
table([
    ['模块', '作用'],
    ['客户', '客户档案、区域与业务员归属、与 ERP 编码对应'],
    ['客户账号', '经销商登录账号开通、密码重置、归属公司信息'],
    ['产品 / 价格', '商品、规格、条码，以及客户专属价'],
    ['库存', '入库出库、盘点、安全库存提醒'],
    ['订单', '下单、审核、发货、状态跟踪，缺货商品单独标出'],
    ['对账 / 返利', '应收账款、账期、返利政策与结算'],
    ['售后', '退换货与售后工单'],
    ['公告 / 拜访', '经销商通知；业务员拜访与动销记录'],
], [4.2, 11.0])
para('客户订货端共五个页面：首页、订货、我的订单、对账、我的。部分表格内容较宽，需右滑查看。')

h('二、系统自动完成的工作')
para('备份、上传云端、恢复验证、巡检报告均由服务器定时任务执行，无需人工值守：')
bullet('每日凌晨备份一次，同时上传云端。本地保留 14 天，云端保留 30 天。')
bullet('每月 1 日生成当月快照，保留两年；同日用最近备份做一次实际还原，验证备份可用。')
bullet('每季度首日生成巡检报告。')
para('以上结果汇总在运维页：https://tianlidl.cn/ops/ ，账号 tianli，密码由服务方单独提供。页面每次打开即为最新，不依赖服务方在线。')

h('三、需要人工执行的事项')
para('每月，约半小时：')
bullet('打开运维页备份页，确认最近 30 天备份齐全、校验全部通过。')
bullet('查看概览页有无黄色提示，如有则点击查看，并将截图发至项目群。')
bullet('抽取一张订单，确认客户提交的订单在内勤端可见、状态可推进。')
bullet('查看月报页，核对本月数据与上月相比有无明显异常。')
para('每季，约一小时：')
bullet('查阅季度巡检报告，确认数据量、备份、告警三项正常。')
bullet('核对一次账号清单，离职人员账号及时停用。')

h('四、故障处理与联系方式')
para('在项目微信群中说明即可，需包含三项信息：功能名称、发生时间、现象描述，附截图更佳。')
table([
    ['什么情况', '响应时间', '恢复时间'],
    ['整站打不开、无法登录、下单报错，全员受影响', '2 小时内', '当天恢复'],
    ['单个模块不可用，或部分人员无法使用', '工作日 8 小时内', '2 个工作日内'],
    ['显示异常、操作不便、数据有疑问', '3 个工作日内答复', '排入下个版本或另行商定'],
], [8.6, 3.6, 3.4])
para('遇一级故障，服务方先判断是整体故障还是单点问题；必要时由备用服务器接管，切换约一分钟完成，域名解析生效最长十分钟。恢复后在群内说明原因与处理结果。')
para('如发现数据可能泄露、账号被盗用、页面被篡改，请立即在群内告知。服务方将停用受影响账号、留存日志、判断影响范围，并通知贵司负责人；过程不在群内讨论细节，也不自行删除数据。')

h('五、数据保留')
table([
    ['类型', '存放位置', '保留时长'],
    ['每日备份', '服务器本地 + 云端', '本地 14 天，云端 30 天'],
    ['月度快照', '服务器本地 + 云端', '两年'],
    ['上传的图片文件', '服务器本地 + 云端', '随备份同步'],
    ['业务数据', '数据库', '长期，系统内可导出 Excel'],
    ['操作与登录日志', '数据库', '长期，运维页可查近 30 天'],
], [4.4, 6.6, 4.6])
para('数据丢失分两类：单表误删或改错，从最近备份中恢复对应表；整台服务器故障，由备用服务器接管——备用服务器实时同步，不是静态备份。两类场景均已实际演练。')
para('需整体迁移数据（如迁至贵司自有服务器）时，提出后 1 个工作日内提供备份文件与恢复说明，不额外收费，建议每季度不超过一次。')

h('六、费用与服务范围')
para('人员维护 2,000 元／年，云资源参考 2,800 元／年，合计 4,800 元／年，按合同第七条结算。云资源实际支出以阿里云账单为准。')
para('包含：现有功能稳定运行、上述自动任务、月度与季度维护、按第四节响应故障、本文档所列恢复能力。')
para('不包含，需另行商定工期与费用：新增功能与界面改版、第三方系统对接、专项数据迁移、贵司自行修改数据造成的修复、云资源与短信等第三方平台费用、贵司网络与终端设备问题、业务增长带来的扩容。')

h('七、常见问题')
table([
    ['问题', '回答'],
    ['是否支持手机访问', '支持，用浏览器打开同一网址即可。表格较宽处需左右滑动，不影响下单。'],
    ['是否支持在线支付', '不支持。当前流程为下单、发货、线下收款、系统登记对账，未接入支付。'],
    ['更换服务器时数据能否迁移', '可以。整库导出为备份文件，在新服务器恢复，域名重新指向即可，服务方协助完成一次。'],
    ['新增功能如何提出', '在项目群提出，服务方评估后提供工期与费用，确认后执行，不计入年度维护。'],
], [5.0, 10.2])

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(16)
_font(p.add_run('本文档内容如与系统实际运行不符，以实际状态为准，由服务方负责更新。'), '宋体', 10)

out = os.path.join('docs', '交付', 'CRM使用与维护说明-v8.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('saved', os.path.abspath(out))
