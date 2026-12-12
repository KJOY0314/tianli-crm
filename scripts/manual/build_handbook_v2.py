# -*- coding: utf-8 -*-
"""岗位操作手册 v2：行文与《CRM使用与维护说明》一致（陈述句、分号串联、对照表格）。"""
import os, json
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.normpath(os.path.join(HERE, '..', '..', 'docs', '交付'))
OUT = os.path.join(OUTDIR, 'CRM岗位操作手册-v2.0.docx')
BODY, HEAD = '宋体', '黑体'
RED = RGBColor(0xCE, 0x20, 0x20)

TEXT = {
 'neiqin': [
  ('01-dash', '（一）工作台',
   ['登录后默认进入工作台，待审核订单、待发货订单、本月订单金额与客户数集中在这一屏。',
    '汇总数字与明细不一致时，由数字进入明细页逐条核对，不在汇总页定位原因。']),
  ('02-cust', '（二）客户档案',
   ['客户模块用于档案维护与检索：顶部搜索框支持客户名称、客户编码、联系人、手机号；列表展示客户等级、归属业务员与累计订货额。',
    '① 新建客户：用于零星新增，逐项填写后保存。',
    '② 导入：ERP 客商档案迁移由此进入。文件格式选「公司 ERP 客商基本档案」，指定 Excel 文件后先执行预检，核对跳过清单（停用客户、编码缺失、编码重复）再确认写入。预检不写库，可重复执行。']),
  ('03-accounts', '（三）客户账号',
   ['账号按「kh + 六位客户编号」批量生成，生成后自动下载 CSV，作为发号清单留存或直接发送客户。',
    '① 批量生成账号：为尚未开通的客户一次性建号；② 导出用户信息表：导出全部账号，用于内勤存档与交接。',
    '行末「复制」得到「账号／初始密码／商户名」三段，可直接粘贴发送，并提示客户首次登录修改密码。']),
  ('04-prod', '（四）产品档案',
   ['产品主体来自 ERP 存货档案，新增与变更以导入为主：选择导入、指定文件、预检、写入，与客户导入流程一致。',
    '① 导入存货档案；② 新增产品：仅零星新品手工建，需先确认 ERP 中不存在同编码，避免重复。图片字段填写图片地址，不上传文件。']),
  ('05-price', '（五）客户专属价格',
   ['价格按「客户专属价 > 分组价 > 等级价 > 产品默认价」四级命中，取第一条命中的价格。',
    '① 导入专属价：一次为多个客户设价，用表格导入最快；单条调整在价格页手工录入，需填写生效期。',
    '价格保存后客户下次打开订货页即生效，不需要重新登录。']),
  ('06-stock', '（六）库存',
   ['库存以流水记账，账面数量由出入库单据累计得出，不直接修改数量。',
    '① 库存流水：账实不符时先查流水，定位做错的一笔，再用单据冲销或补录；② 手工调整：仅用于盘点差异，必须填写原因；③ 待确认回补：订单取消后库存不自动加回，需人工确认后才回补。']),
  ('07-order', '（七）订单',
   ['订单按「待审核 → 待发货 → 已发货 → 已签收」流转，内勤负责审核与发货登记。',
    '① 新增订单：为电话或微信下单的客户代录；② 导入订单：批量录入历史或外部订单；③ 行末「凭证」：上传回单或签收照片；④ 审核与发货：审核通过后进入待发货，填写物流单号后转已发货。',
    '订单取消后库存需在库存页确认回补，两处状态不一致时以库存页为准。']),
  ('08-statement', '（八）对账',
   ['对账按客户与账期生成，金额取自已签收订单的应收，未签收订单不计入。',
    '① 生成本期对账单：选择客户与账期后生成；② 导出 CSV：交付财务或客户核对。对账单与客户台账不一致时，先核对订单签收状态，再核对返利与已回款。']),
  ('09-aftersale', '（九）售后',
   ['售后工单记录退换货与质量反馈，状态为「待审核 → 处理中 → 已关闭」。',
    '① 审核：确认责任与处理方式；② 关闭：处理完毕填写结果。退货入库后由仓储在库存页登记入库，两个动作分开记录。']),
  ('10-announce', '（十）公告',
   ['公告面向经销商端首页展示，用于价格调整、放假安排、政策通知。',
    '① 新增公告：填写标题与正文，保存后即时生效；② 下架：编辑后关闭或删除，历史公告不保留在客户端。']),
 ],
 'ywy': [
  ('01-dash', '（一）工作台',
   ['工作台展示本人名下客户的相关数字：待跟进订单、本月成交额、客户数。',
    '数字与客户端不一致时，先确认客户归属业务员是否为本人，再核对订单状态。']),
  ('02-cust', '（二）客户与代下单',
   ['业务员在客户模块只能看到本人名下的客户，按名称、编码、联系人检索。',
    '① 查看详情：客户详情分「基本信息、订单、对账、账号」四块；② 代下单：在客户详情右上角点「去下单」，以该客户身份建单，不需切换账号；③ 修改归属：客户转交他人时改归属业务员，历史业绩仍记在原业务员名下。']),
  ('03-order', '（三）订单查询',
   ['订单模块可查本人客户的全部订单，支持按状态、客户、日期区间与关键字筛选。',
    '① 详情：查看商品、金额、物流单号与凭证；② 快捷筛选：今天、近 7 天、本月、上月、全部时间。']),
  ('04-visit', '（四）拜访打卡',
   ['拜访记录用于统计业务员到场情况，一次拜访一条记录，含定位与照片。',
    '① 自动定位：进入页面后获取当前位置，定位失败时检查浏览器定位权限；② 拍照：现场拍摄门店或陈列，必填；③ 确认打卡：提交后生成记录，可补填客户与备注。']),
  ('05-stock', '（五）库存查询',
   ['库存模块为只读查询，用于答复客户交期。',
    '① 库存总览：可售数量 = 库存数量 − 已占用量；② 库存流水：查某商品的出入库明细与时间。业务员不改库存，需要调整时由仓储处理。']),
 ],
 'cang': [
  ('01-order', '（一）订单发货',
   ['仓储负责待发货订单的出库与登记，发货以物流单号为凭。',
    '① 筛选待发货：状态选「待发货」，按日期区间缩小范围；② 发货：填写物流公司与单号，保存后订单转「已发货」；③ 凭证：上传出库单或签收单照片，作为后续对账依据。',
    '同一订单分批发货时，按实际出库数量登记，不修改订单原始数量。']),
  ('02-stock', '（二）库存维护',
   ['库存数量由单据累计得出，仓储负责入库、出库与盘点差异登记。',
    '① 库存总览：查看库存数量、安全库存、可售数量与当日初始；② 手工调整：仅盘点差异使用，必须填写原因，调整后流水留痕；③ 期初导入：仅在新品上线或系统切换时使用一次。',
    '低于安全库存的商品在「预警」页集中列出，需按周核对并反馈采购。']),
  ('03-aftersale', '（三）售后收货',
   ['退货到仓后由仓储登记入库，与售后工单一一对应。',
    '① 核对退货：按工单号找到对应商品与数量；② 入库：在库存页登记入库并备注工单号；③ 反馈：在售后工单内注明已收货，由内勤或财务继续处理。']),
 ],
 'cw': [
  ('01-statement', '（一）对账',
   ['对账以已签收订单为应收依据，按客户与账期生成，支持导出核对。',
    '① 生成本期对账单：选择客户与账期，系统汇总应收、已收与余额；② 导出 CSV：交付客户或用于台账；③ 核对差异：先查订单签收状态，再查返利抵扣与已回款登记。',
    '对账单生成后金额不再随订单变动，后续订单进入下一账期。']),
  ('02-rebate', '（二）返利',
   ['返利按政策计算，政策含计算基数、下限、上限与兑现方式。',
    '① 新增政策：填写适用客户或分组、基数、比例、上下限与有效期；② 台账：查看已产生返利与兑现记录；③ 计算：按账期重算，重算不覆盖已兑现记录。',
    '返利在客户端可见，政策调整前需与销售确认口径，避免客户已按旧政策下单。']),
  ('03-order', '（三）订单金额核对',
   ['财务按周抽查订单金额，重点核对专属价与返利抵扣是否正确。',
    '① 筛选：按状态与日期区间导出当期订单；② 核对：比对成交价与价格页命中的档位；③ 差异处理：价格错误由内勤改价后重新下单，不直接改历史订单金额。']),
  ('04-stock', '（四）库存金额核对',
   ['库存数量用于成本核算的期末核对，财务只读不改。',
    '① 库存总览：核对期末数量与盘点表；② 库存流水：查当期出入库合计，与入库单、出库单对账。']),
 ],
}

FAQ = [
 ('提示账号或密码错误', '账号区分大小写；连续错误 8 次锁定 15 分钟；仍无法登录由管理员重置密码。'),
 ('提示需修改密码但无法保存', '新密码不少于 10 位，且不得与原密码相同。'),
 ('菜单数量与同事不一致', '员工账号共用同一套菜单；若缺少菜单，为账号角色被设为「客户」，由管理员改回。'),
 ('客户无法下单', '先确认商品库存已初始化，再确认客户授信额度是否足够。'),
 ('库存与实物不符', '查库存流水定位错误单据，用单据冲销或补录，不直接修改数量。'),
 ('取消订单后库存未回补', '在库存页「待确认回补」中确认后回补，系统不自动加回。'),
 ('成交价与预期不符', '按「客户专属价 > 分组价 > 等级价 > 默认价」逐级核对命中档位与生效期。'),
 ('对账金额与预期不符', '先核对订单签收状态，再核对返利抵扣与已回款登记。'),
 ('导入后客户数少于表格行数', '查看预检的跳过清单，停用客户、编码缺失或重复均已单独列出。'),
]

doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Cm(21.0), Cm(29.7)
s.left_margin = s.right_margin = Cm(2.0)
s.top_margin = s.bottom_margin = Cm(2.0)
st = doc.styles['Normal']
st.font.name = BODY
st.font.size = Pt(10.5)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY)
st.paragraph_format.line_spacing = 1.4


def center(text, size, bold=True):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font = p.add_run(text); font.font.name = HEAD; font.font.size = Pt(size); font.bold = bold
    font._element.rPr.rFonts.set(qn('w:eastAsia'), HEAD)


def ch(text, brk=True):
    p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.keep_with_next = True
    if brk:
        p.paragraph_format.page_break_before = True
    r = p.add_run(text); r.font.name = HEAD; r.font.size = Pt(16); r.bold = True
    r._element.rPr.rFonts.set(qn('w:eastAsia'), HEAD)


def sub(text):
    p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text); r.font.name = HEAD; r.font.size = Pt(12); r.bold = True
    r._element.rPr.rFonts.set(qn('w:eastAsia'), HEAD)


def para(text, size=10, color=None):
    p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(3)
    r = p.add_run(text); r.font.name = BODY; r.font.size = Pt(size)
    r._element.rPr.rFonts.set(qn('w:eastAsia'), BODY)
    if color is not None:
        r.font.color.rgb = color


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
            r = p.add_run(txt); r.font.name = HEAD if head_row and len(t.rows) == 1 else BODY
            r.font.size = Pt(9); r.bold = (head_row and len(t.rows) == 1)
            r._element.rPr.rFonts.set(qn('w:eastAsia'), HEAD)
    for i, w in enumerate(widths):
        t.columns[i].width = Cm(w)
    for i, row in enumerate(t.rows):
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement('w:cantSplit'))
        if head_row and i == 0:
            trPr.append(OxmlElement('w:tblHeader'))


def shot(role, sid, width=Cm(13.6)):
    man = {m['id']: m for m in json.load(open(os.path.join(HERE, 'shots', role, 'manifest.json'), encoding='utf-8'))}
    item = man.get(sid)
    if not item:
        return
    img = item['file'].replace('.png', '-m.png')
    if not os.path.exists(img):
        img = item['file']
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(img, width=width)


for _ in range(3):
    doc.add_paragraph()
center('天立独流经销商订货平台（CRM）', 20)
center('岗位操作手册', 18)
doc.add_paragraph()
center('北京佳创通程科技有限公司　2026 年 12 月', 10.5, False)
doc.add_paragraph()
center('访问地址　https://tianlidl.cn/app/', 10.5, False)

ch('目　录')
for t in ['一、通用说明', '二、内勤', '三、业务员', '四、仓储', '五、财务', '六、常见问题']:
    para(t, 10.5)

ch('一、通用说明')
sub('（一）账号与登录')
para('账号由管理员在系统页创建，一人一号，不共用；人员离职当日停用，历史操作记录保留在原账号下。')
para('首次登录须修改密码，密码不少于 10 位且不得与原密码相同；修改后自动重新登录，其他设备上的旧登录同时失效。连续输入错误 8 次，账号锁定 15 分钟。')
sub('（二）菜单与分工')
para('员工账号（老板、管理层、内勤、业务员、仓库、财务）登录后可见同一套菜单，共十四项。系统未按岗位隐藏菜单，日常以分工区分职责：')
table([
    ['岗位', '主要使用的模块'],
    ['内勤', '客户、客户账号、产品、价格、库存、订单、对账、售后、公告'],
    ['业务员', '客户、订单、库存、拜访'],
    ['仓储', '订单、库存、售后'],
    ['财务', '对账、返利、订单、库存'],
    ['管理员', '系统（账号、角色、参数）'],
], [3.4, 13.6])
para('菜单缺少某一项，说明账号角色被设为「客户」而非员工，由管理员改回。经销商账号为另一套界面，仅首页、订货、我的订单、对账、我的五个页面。', 10, RED)
sub('（三）界面构成')
para('左侧为菜单，中部为列表与表单，右上角为当前账号与退出。列表上方为该页可执行的操作，行末文字为该行记录的操作（详情、编辑、凭证等）。')
sub('（四）文中标记')
para('截图取自 2026 年 12 月的线上界面，红框内数字对应各节带圈编号的步骤；界面改版后需重新截图。')

for role, title in [('neiqin', '二、内勤'), ('ywy', '三、业务员'), ('cang', '四、仓储'), ('cw', '五、财务')]:
    ch(title)
    for sid, heading, paras in TEXT[role]:
        sub(heading)
        shot(role, sid)
        for ln in paras:
            para(ln, 10, RED if ln[:1] in '①②③④' else None)

ch('六、常见问题')
table([['现象', '处理']] + [list(x) for x in FAQ], [5.4, 11.6])

doc.save(OUT)
print('saved', OUT)
