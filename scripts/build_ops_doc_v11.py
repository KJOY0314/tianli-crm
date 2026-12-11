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
para('天立独流经销商订货平台（CRM）', indent=False, size=19, bold=True, center=True, after=4)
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

para('本文档面向天立员工、经销商，简要说明 CRM 平台的系统架构、使用与维护操作。目前系统已录入 985 家经销商、489 个商品、41 张订单，本文档以以上数据作为现有数据基础。')

h('一、系统说明')
para('本系统核心功能包括：客户与商品档案、客户专属价格、库存、订货与订单流转、对账与返利、售后工单、公告与拜访记录等；内置权限管理，依据用户身份智能管控可视可用功能范围。')
para('依据项目需求，划分如下功能模块：')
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

h('二、日常运维与巡检')
para('运维与巡检由乙方按合同约定频次执行，不需要贵司报障；甲方只需配合提供必要信息。')

para('（一）乙方按计划执行')
bullet('月度小维护：每月 1 次，远程约 2 小时。点检首页、下单、订单查询、后台登录是否正常；核对当日订单、客户、商品的写入与备份结果；检查后端错误日志与访问日志，处理异常峰值；检查数据库体积、磁盘与日志占用，超限清理或提出扩容建议；排查异常登录，按贵司名单停用离职人员账号；出具当次维护记录。')
bullet('季度巡检：每季 1 次，远程约 4 小时。统计 CPU、内存、磁盘、数据库连接与慢查询趋势；复核月度还原演练结果；检查系统补丁、开放端口、弱口令与证书有效期；测试主要接口与页面响应时间，超过 1 秒的列入优化建议；抽查重复客户、异常金额、长期未处理单据；出具巡检报告。')
bullet('年度复盘：每年 1 次，出具年度运行报告，含全年故障统计、容量趋势与下一年度建议。')
para('维护记录、巡检报告与年度报告以文件形式交付贵司对接人，不需要贵司登录运维页核对。运维页 https://tianlidl.cn/ops/ （账号 tianli，密码由乙方单独提供）供贵司随时自行查看实时状态，页面每次打开即为最新。')

para('（二）甲方配合事项')
bullet('提供账号开通与停用名单、业务流程变更信息。')
bullet('妥善保管登录口令，不转发至业务群。')
bullet('按时续费域名、服务器、短信与微信认证等第三方服务。')
bullet('指定唯一的报障对接人，故障与需求统一由此人提出。')

para('（三）发现异常时的处置')
table([
    ['检查项', '异常表现', '处置措施'],
    ['备份完整性', '某天缺备份，或校验未通过', '当天补做一次备份；连续两日失败，排查磁盘空间与定时任务'],
    ['备份可用性', '月度还原演练条数不一致', '比对差异表，确认是否为演练之后的新增数据；非预期差异按数据修复流程处理'],
    ['磁盘占用', '超过 80%', '清理 14 天前的本机备份与历史日志；仍不足则提出扩容'],
    ['证书有效期', '剩余不足 15 天', '检查自动续期任务与续期日志，必要时手动续期'],
    ['服务状态', '运维页显示服务非运行', '登录服务器查看服务日志，重启并定位原因'],
    ['数据同步', '备库差额持续增长', '检查两机网络与复制状态，必要时重建备库'],
], [4.0, 5.4, 5.8])

h('三、故障处理流程')
para('在项目微信群中说明即可，需包含三项信息：功能名称、发生时间、现象描述，附截图更佳。')
para('常见故障类型与处理方式：')
table([
    ['级别', '定义', '处理方式', '响应时限', '恢复目标'],
    ['P1 严重', '整站打不开、无法下单、后台无法登录，或存在数据丢失风险', '乙方立即介入，判断是整体故障还是单点问题；必要时由备用服务器接管，切换约一分钟完成，域名解析生效最长十分钟', '30 分钟内', '4 小时内'],
    ['P2 一般', '单个模块报错，主流程仍可走', '远程排查并修复；短时间无法修复时先临时关闭该模块，避免影响其他功能', '4 小时内', '1 个工作日内'],
    ['P3 轻微', '显示错位、文案问题、使用疑问', '记录后评估，排入版本计划；涉及数据口径的先与贵司确认', '1 个工作日内', '下个维护窗口'],
], [2.2, 4.4, 6.4, 2.4, 2.2])
para('服务时间：工作日 9:00–18:00，非工作时间仅受理 P1。P1 事件结束后 24 小时内提供事件说明，写明发生了什么、影响多久、如何避免再次发生。响应时限与恢复目标以合同第五条为准。')
para('恢复后在群内说明原因与处理结果。故障处置期间不对外发布未确认的信息。')
para('如发现数据可能泄露、账号被盗用、页面被篡改，请立即在群内告知。乙方将停用受影响账号、留存日志、判断影响范围，并通知贵司负责人；过程不在群内讨论细节，也不自行删除数据。')

h('四、数据管理')
table([
    ['类型', '存放位置', '保留时长'],
    ['每日备份', '服务器本地 + 云端', '本地 14 天，云端 30 天'],
    ['月度快照', '服务器本地 + 云端', '两年'],
    ['上传的图片文件', '服务器本地 + 云端', '随备份同步'],
    ['业务数据', '数据库', '长期，系统内可导出 Excel'],
    ['操作与登录日志', '数据库', '长期，运维页可查近 30 天'],
], [4.4, 6.6, 4.6])
para('误操作后的恢复，按情况区分处理：')
bullet('记录被删除或改错，且之后没有新的写入：用最近备份恢复该表，或只把受影响的记录覆盖回去。')
bullet('表中被插入错误数据，之后又有正常业务写入：不对整表做回滚，否则会把之后的正确数据一并覆盖。做法是定位到该条记录，用备份中该记录的原值覆盖，其余记录保持不动。')
bullet('错误记录已经参与后续业务（如已生成订单、已进入对账）：先与贵司确认口径，再决定是改记录还是补一笔冲销。')
bullet('影响范围无法判断：乙方先将当前数据库导出一份留存，再动手处理。')
para('整台服务器故障时，由备用服务器接管——备用服务器实时同步，不是静态备份。上述场景均已实际演练。')
para('需整体迁移数据（如迁至贵司自有服务器）时，提出后 1 个工作日内提供备份文件与恢复说明，不额外收费，建议每季度不超过一次。')

h('五、服务范围')
para('乙方负责现有功能的稳定运行、上述自动任务、月度与季度巡检、按第三节响应故障，以及本文档所列的恢复能力。费用与结算方式以合同为准。')
para('不包含，需另行商定工期与费用：新增功能与界面改版、第三方系统对接、专项数据迁移、贵司自行修改数据造成的修复、云资源与短信等第三方平台费用、贵司网络与终端设备问题、业务增长带来的扩容。')

h('六、常见问题')
table([
    ['问题', '回答'],
    ['是否支持手机访问', '支持，用浏览器打开同一网址即可。表格较宽处需左右滑动，不影响下单。'],
    ['是否支持在线支付', '不支持。当前流程为下单、发货、线下收款、系统登记对账，未接入支付。'],
    ['更换服务器时数据能否迁移', '可以。整库导出为备份文件，在新服务器恢复，域名重新指向即可，乙方协助完成一次。'],
    ['新增功能如何提出', '在项目群提出，乙方评估后提供工期与费用，确认后执行，不计入年度维护。'],
], [5.0, 10.2])

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(16)
_font(p.add_run('本文档内容如与系统实际运行不符，以实际状态为准，由乙方负责更新。'), '宋体', 10)

out = os.path.join('docs', '交付', 'CRM使用与维护说明-v11.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('saved', os.path.abspath(out))
