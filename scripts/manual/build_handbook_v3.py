# -*- coding: utf-8 -*-
"""岗位操作手册 v3.0：体例对齐《天立老醋U8C操作手册》（封面字段、文档控制记录、使用对象、版权声明、
「主体——功能：动作」小标题、节点路径 + 编号步骤 + 注意）。"""
import os, json
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.normpath(os.path.join(HERE, '..', '..', 'docs', '交付'))
OUT = os.path.join(OUTDIR, 'CRM订货平台操作手册-v1.0.docx')
BODY, HEAD = '宋体', '黑体'

# (shot_id, 小标题, 步骤列表, 注意事项列表)
OPS = {
 'neiqin': [
  ('01-dash', '内勤——工作台：查看待办', [
     '1、节点路径：登录后默认进入，无需点击。',
     '2、页面上方依次为待审核订单、待发货订单、本月订单金额、本月新增客户四个数字。',
     '3、点击任一数字进入对应明细页，核对具体单据。',
   ], ['汇总数字与明细不一致时，以明细页为准，不在汇总页排查原因。']),
  ('02-cust', '内勤——客户档案：查询／新建／导入', [
     '1、节点路径：左侧菜单→客户。',
     '2、顶部搜索框支持客户名称、客户编码、联系人、手机号四种条件，输入关键字后回车。',
     '3、新建：点击右上角“新建客户”，逐项填写后保存。',
     '4、导入：点击右上角“导入”，文件格式选“公司 ERP 客商基本档案”，选择 Excel 文件后点击“预检”。',
     '5、核对预检结果中的跳过清单（停用客户、编码缺失、编码重复），确认无误后点击“确认写入”。',
   ], ['预检不写入数据库，可重复执行。',
       '导入后客户数少于表格行数，差异均在跳过清单内。']),
  ('03-accounts', '内勤——客户账号：批量生成／导出／复制', [
     '1、节点路径：左侧菜单→客户账号。',
     '2、批量生成：点击“批量生成账号”，系统为尚未开通的客户按“kh＋六位客户编号”建号，生成后自动下载 CSV。',
     '3、导出：点击“导出用户信息表”，得到全部账号清单，用于存档与交接。',
     '4、发放：点击行末“复制”，得到“账号／初始密码／商户名”三段，粘贴发送客户。',
   ], ['提示客户首次登录修改密码，初始密码仅用于首次登录。']),
  ('04-prod', '内勤——产品档案：导入／新增', [
     '1、节点路径：左侧菜单→产品。',
     '2、导入：点击“导入”，选择 ERP 存货档案文件，预检后写入，流程与客户导入一致。',
     '3、新增：点击“新增产品”，仅用于零星新品，录入前先确认 ERP 中无同编码。',
   ], ['图片字段填写图片地址，不上传文件。']),
  ('05-price', '内勤——客户专属价格：导入／手工设价', [
     '1、节点路径：左侧菜单→价格。',
     '2、导入：点击“导入专属价”，一次为多个客户设价。',
     '3、手工：选择客户与产品，填写价格与生效期后保存。',
     '4、确认命中：价格按“客户专属价＞分组价＞等级价＞产品默认价”四级取值，取第一条命中的价格。',
   ], ['保存后客户下次打开订货页即生效，无需重新登录。']),
  ('06-stock', '内勤——库存：查流水／手工调整／待确认回补', [
     '1、节点路径：左侧菜单→库存。',
     '2、查流水：切换至“库存流水”，按商品或单据号查询，定位做错的一笔。',
     '3、调整：点击“手工调整”，填写调整数量与原因后保存，仅用于盘点差异。',
     '4、回补：切换至“待确认回补”，对已取消订单的库存逐条确认。',
   ], ['库存数量由单据累计得出，不直接修改数字；错账用单据冲销或补录。',
       '订单取消后库存不自动加回，须在“待确认回补”确认。']),
  ('07-order', '内勤——订单：新增／审核／发货／凭证', [
     '1、节点路径：左侧菜单→订单。',
     '2、新增：点击“新增订单”，选择客户后录入商品与数量；批量录入用“导入订单”。',
     '3、审核：点击行末“详情”进入单据，核对客户、商品、价格、数量后点击“审核”。',
     '4、发货：审核通过后填写物流公司与单号，保存后订单转为“已发货”。',
     '5、凭证：点击行末“凭证”上传回单或签收照片。',
   ], ['订单状态依次为待审核、待发货、已发货、已签收，回退须走取消。',
       '分批发货按实际出库数量登记，不修改订单原始数量。']),
  ('08-statement', '内勤——对账：生成／导出', [
     '1、节点路径：左侧菜单→对账。',
     '2、选择客户与账期后点击“生成本期对账单”。',
     '3、点击“导出 CSV”交付财务或客户。',
   ], ['应收金额取自已签收订单，未签收订单不计入。',
       '金额不符时先核对签收状态，再核对返利抵扣与已回款。']),
  ('09-aftersale', '内勤——售后：审核／关闭', [
     '1、节点路径：左侧菜单→售后。',
     '2、点击行末“详情”查看工单，确认责任与处理方式后点击“审核”。',
     '3、处理完毕点击“关闭”，填写处理结果。',
   ], ['退货到仓后由仓储在库存页登记入库，与工单分开记录。']),
  ('10-announce', '内勤——公告：新增／下架', [
     '1、节点路径：左侧菜单→公告。',
     '2、点击“新增公告”，填写标题与正文后保存，经销商端首页即时显示。',
     '3、下架：编辑后关闭或删除。',
   ], ['历史公告不在客户端保留，重要通知建议同时留存底稿。']),
 ],
 'ywy': [
  ('01-dash', '业务员——工作台：查看本人指标', [
     '1、节点路径：登录后默认进入。',
     '2、页面展示本人名下客户的待跟进订单、本月成交额与客户数。',
   ], ['数字与客户所见不一致时，先确认客户归属业务员是否为本人。']),
  ('02-cust', '业务员——客户：查询／代下单', [
     '1、节点路径：左侧菜单→客户，列表仅显示本人名下客户。',
     '2、查询：在搜索框输入名称、编码或联系人。',
     '3、查看：点击客户名称进入详情，分“基本信息、订单、对账、账号”四块。',
     '4、代下单：点击右上角“去下单”，以该客户身份建单，无需切换账号。',
   ], ['客户转交他人时修改归属业务员，历史业绩仍记在原业务员名下。']),
  ('03-order', '业务员——订单：查询', [
     '1、节点路径：左侧菜单→订单。',
     '2、按状态、客户、日期区间或关键字筛选，快捷筛选含今天、近 7 天、本月、上月。',
     '3、点击行末“详情”查看商品、金额、物流单号与凭证。',
   ], []),
  ('04-visit', '业务员——拜访：定位／拍照／打卡', [
     '1、节点路径：左侧菜单→拜访。',
     '2、点击“自动定位”获取当前位置，浏览器提示时选择允许。',
     '3、点击“拍照”上传门店或陈列照片。',
     '4、点击“确认打卡”提交，一次拜访生成一条记录。',
   ], ['定位失败时检查浏览器定位权限与网络，不影响其他功能。']),
  ('05-stock', '业务员——库存：查询', [
     '1、节点路径：左侧菜单→库存。',
     '2、查看库存数量、安全库存与可售数量（可售＝库存－占用）。',
     '3、查明细：切换至“库存流水”，按商品查询出入库记录。',
   ], ['业务员只读查询，需调整库存时由仓储处理。']),
 ],
 'cang': [
  ('01-order', '仓储——订单：筛选待发货／发货／凭证', [
     '1、节点路径：左侧菜单→订单。',
     '2、筛选：状态选“待发货”，配合日期区间缩小范围。',
     '3、发货：点击行末“详情”，填写物流公司与单号后保存，订单转为“已发货”。',
     '4、凭证：点击行末“凭证”上传出库单或签收单照片。',
   ], ['同一订单分批发货时，按实际出库数量登记。']),
  ('02-stock', '仓储——库存：总览／手工调整／预警', [
     '1、节点路径：左侧菜单→库存。',
     '2、总览：查看库存数量、安全库存、可售数量与当日初始。',
     '3、调整：点击“手工调整”，填写数量与原因后保存。',
     '4、预警：切换至“预警”，查看低于安全库存的商品。',
   ], ['期初导入仅在新品上线或系统切换时使用一次。',
       '低于安全库存的商品按周核对并反馈采购。']),
  ('03-aftersale', '仓储——售后：退货入库', [
     '1、节点路径：左侧菜单→售后，按工单号找到对应退换货记录。',
     '2、核对退回商品与数量。',
     '3、在库存页登记入库，备注工单号。',
     '4、回到售后工单注明已收货，转内勤或财务继续处理。',
   ], ['入库与工单分开记录，不要只改其一。']),
 ],
 'cw': [
  ('01-statement', '财务——对账：生成／导出／核对差异', [
     '1、节点路径：左侧菜单→对账。',
     '2、选择客户与账期，点击“生成本期对账单”，系统汇总应收、已收与余额。',
     '3、点击“导出 CSV”用于台账或交付客户。',
     '4、差异核对：先查订单签收状态，再查返利抵扣与已回款登记。',
   ], ['对账单生成后金额不再随订单变动，后续订单进入下一账期。']),
  ('02-rebate', '财务——返利：政策／台账／计算', [
     '1、节点路径：左侧菜单→返利。',
     '2、新增政策：填写适用客户或分组、计算基数、比例、上下限与有效期。',
     '3、台账：查看已产生返利与兑现记录。',
     '4、计算：按账期重算，重算不覆盖已兑现记录。',
   ], ['返利在客户端可见，政策调整前与销售确认口径。']),
  ('03-order', '财务——订单：金额抽查', [
     '1、节点路径：左侧菜单→订单。',
     '2、按状态与日期区间筛选当期订单。',
     '3、比对成交价与价格页命中的档位。',
     '4、差异处理：价格错误由内勤改价后重新下单。',
   ], ['不直接修改历史订单金额。']),
  ('04-stock', '财务——库存：期末核对', [
     '1、节点路径：左侧菜单→库存。',
     '2、核对期末数量与盘点表。',
     '3、切换至“库存流水”，核对当期出入库合计与入库单、出库单。',
   ], ['财务只读，不修改库存。']),
 ],
}

FAQ = [
 ('提示账号或密码错误', '账号区分大小写；连续错误 8 次锁定 15 分钟；仍无法登录由管理员重置密码。'),
 ('提示需修改密码但无法保存', '新密码不少于 10 位，且不得与原密码相同。'),
 ('菜单数量与同事不一致', '员工账号共用同一套菜单；缺少菜单为角色被设为“客户”，由管理员改回。'),
 ('客户无法下单', '先确认商品库存已初始化，再确认客户授信额度是否足够。'),
 ('库存与实物不符', '查库存流水定位错误单据，用单据冲销或补录，不直接修改数量。'),
 ('取消订单后库存未回补', '在库存页“待确认回补”中确认，系统不自动加回。'),
 ('成交价与预期不符', '按“客户专属价＞分组价＞等级价＞默认价”逐级核对命中档位与生效期。'),
 ('对账金额与预期不符', '先核对订单签收状态，再核对返利抵扣与已回款登记。'),
 ('导入后客户数少于表格行数', '查看预检的跳过清单，停用客户、编码缺失或重复均已单独列出。'),
]

doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Cm(21.0), Cm(29.7)
s.left_margin = s.right_margin = Cm(2.2)
s.top_margin = s.bottom_margin = Cm(2.2)
st = doc.styles['Normal']
st.font.name = BODY
st.font.size = Pt(10.5)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY)
st.paragraph_format.line_spacing = 1.45


def put(p, text, font_name=HEAD, size=10.5, bold=False):
    r = p.add_run(text)
    r.font.name = font_name
    r.font.size = Pt(size)
    r.bold = bold
    r._element.rPr.rFonts.set(qn('w:eastAsia'), font_name)
    return r


def cover_line(text, size=11):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(6)
    put(p, text, HEAD, size)


def h(text, brk=False, size=15):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14 if brk else 8)
    p.paragraph_format.keep_with_next = True
    if brk:
        p.paragraph_format.page_break_before = True
    put(p, text, HEAD, size, True)


def sub(text, brk=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.keep_with_next = True
    if brk:
        p.paragraph_format.page_break_before = True
    put(p, text, HEAD, 11.5, True)


def para(text, size=10.5, indent=0, before=0):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    if before:
        p.paragraph_format.space_before = Pt(before)
    if indent:
        p.paragraph_format.left_indent = Cm(indent)
    put(p, text, BODY, size)


def table(rows, widths, head_row=True):
    t = doc.add_table(rows=0, cols=len(widths))
    t.style = 'Table Grid'
    t.autofit = False
    lay = OxmlElement('w:tblLayout'); lay.set(qn('w:type'), 'fixed'); t._tbl.tblPr.append(lay)
    for data in rows:
        cells = t.add_row().cells
        for i, txt in enumerate(data):
            cells[i].width = Cm(widths[i])
            p = cells[i].paragraphs[0]
            head = head_row and len(t.rows) == 1
            put(p, txt, HEAD if head else BODY, 9, head)
    for i, w in enumerate(widths):
        t.columns[i].width = Cm(w)
    for i, row in enumerate(t.rows):
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement('w:cantSplit'))
        if head_row and i == 0:
            trPr.append(OxmlElement('w:tblHeader'))


def shot(role, sid, width=Cm(13.2)):
    man = {m['id']: m for m in json.load(open(os.path.join(HERE, 'shots', role, 'manifest.json'), encoding='utf-8'))}
    item = man.get(sid)
    if not item:
        return
    img = item['file'].replace('.png', '-m.png')
    if not os.path.exists(img):
        img = item['file']
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    p.add_run().add_picture(img, width=width)


# 封面（体例同 U8C：单位、项目、手册名、建立日期、修改日期、版本编号）
for _ in range(2):
    doc.add_paragraph()
cover_line('天津市天立独流老醋股份有限公司', 12)
doc.add_paragraph()
cover_line('天立老醋 CRM 项目', 13)
cover_line('经销商订货平台操作手册', 17)

for _ in range(9):
    doc.add_paragraph()
h('文档使用对象', brk=False, size=13)
para('1、天津市天立独流老醋股份有限公司相关业务人员及主管；')
para('2、经销商业务人员，按第二章至第五章对应岗位章节查阅；')
para('3、北京佳创通程科技有限公司项目实施与服务人员。')

# （一）系统登录与权限
h('（一）系统登录与权限', brk=True)
sub('系统登录：登录／改密', brk=False)
shot('neiqin', '01-dash')
para('1、在浏览器地址栏输入 https://tianlidl.cn/app/ ，回车打开登录页。')
para('2、输入账号与密码，点击“登录”。')
para('3、首次登录须修改密码，密码不少于 10 位且不得与原密码相同；修改后自动重新登录。')
para('4、退出：点击左下角“退出”，回到登录页。')
para('注意：', before=8)
para('1、连续输入错误 8 次，账号锁定 15 分钟。')
para('2、账号由管理员在“系统”页创建，一人一号，不共用；人员离职当日停用。')

sub('菜单与分工：权限说明')
para('员工账号（老板、管理层、内勤、业务员、仓库、财务）登录后可见同一套菜单，共十四项；系统未按岗位隐藏菜单，日常以分工区分职责：')
table([
    ['岗位', '主要使用的模块'],
    ['内勤', '客户、客户账号、产品、价格、库存、订单、对账、售后、公告'],
    ['业务员', '客户、订单、库存、拜访'],
    ['仓储', '订单、库存、售后'],
    ['财务', '对账、返利、订单、库存'],
    ['管理员', '系统（账号、角色、参数）'],
], [3.2, 13.8])
para('注意：', before=8)
para('1、菜单缺少某一项，说明账号角色被设为“客户”，由管理员改回。')
para('2、经销商账号为另一套界面，仅有首页、订货、我的订单、对账、我的五个页面。')

# 岗位章
for role, title in [('neiqin', '（二）内勤作业'), ('ywy', '（三）业务员作业'),
                    ('cang', '（四）仓储作业'), ('cw', '（五）财务作业')]:
    h(title)
    for i, (sid, name, steps, notes) in enumerate(OPS[role]):
        sub(name, brk=(i > 0 and False))
        shot(role, sid)
        for ln in steps:
            para(ln)
        for j, ln in enumerate(notes):
            para(('注意：' if j == 0 else '') + ln, before=8 if j == 0 else 0)

# 常见问题
h('（六）常见问题')
table([['现象', '处理']] + [list(x) for x in FAQ], [5.2, 11.8])

# 末尾不留空段落（否则会多出一页只有空行）
last = doc.paragraphs[-1] if doc.paragraphs else None
if last is not None and not last.text.strip():
    pPr = last._p.get_or_add_pPr()
    rPr = OxmlElement('w:rPr')
    sz = OxmlElement('w:sz'); sz.set(qn('w:val'), '2'); rPr.append(sz)
    pPr.append(rPr)
    last.paragraph_format.space_before = Pt(0)
    last.paragraph_format.space_after = Pt(0)

doc.save(OUT)
print('saved', OUT)
