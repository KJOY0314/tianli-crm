# -*- coding: utf-8 -*-
"""生成《天津天立 CRM 后台使用手册》Word + Markdown（同一份内容两个出口）"""
import os
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BODY_FONT = u'宋体'
HEAD_FONT = u'黑体'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DOCX = os.path.join(HERE, u'CRM后台使用手册-v1.0.docx')
OUT_MD = os.path.join(HERE, u'CRM后台使用手册-v1.0.md')

# ---------------- 内容 ----------------
TITLE = u'天津天立 CRM 后台使用手册'
SUB = u'适用范围：老板、管理层、内勤、业务员、仓库　|　版本 v1.0　2026-12-09'

C = []  # ('h1'|'h2'|'p'|'b'|'t', ...)


def h1(t): C.append(('h1', t))
def h2(t): C.append(('h2', t))
def p(t): C.append(('p', t))
def b(t): C.append(('b', t))
def tbl(headers, rows): C.append(('t', headers, rows))


h1(u'一、先看这一页')
p(u'后台网址：https://tianlidl.cn/app/ ，用电脑浏览器打开（手机浏览器也能用，但录入类操作建议用电脑）。')
p(u'登录只要账号和密码：账号由管理员分配，第一次登录必须改密码，改完才能进系统。')
p(u'五个角色看到的东西不一样：老板、管理层看全部；内勤管客户档案、账号、价格、对账；业务员管自己片区的客户、订单、拜访；仓库只管库存与发货。')
tbl([u'你现在要做的事', u'去哪一页'], [
    [u'查今天有多少单、多少待发货', u'工作台'],
    [u'找某个客户、看他还欠多少钱', u'客户 → 点客户名字'],
    [u'把 ERP 的客商/存货导进来', u'客户（或产品）→ 右上角导入'],
    [u'给客户开通登录账号', u'客户账号'],
    [u'录一张订单、审单、发货', u'订单'],
    [u'看某个客户这个月对账单', u'对账'],
    [u'报损、退货', u'售后'],
])

h1(u'二、登录、改密码、忘记密码')
h2(u'第一次登录')
b(u'打开 https://tianlidl.cn/app/ ，输入管理员给的账号和密码。')
b(u'系统会要求先改密码：新密码至少 10 位，不能和原密码一样。改完自动重新登录。')
h2(u'自己改密码')
p(u'进系统后点右上角头像或姓名 → 修改密码 → 输入旧密码和新密码。改完其他设备上的登录会自动失效，需要重新登录。')
h2(u'忘记密码')
p(u'联系内勤或管理员重置。重置后旧密码立即作废，用新密码登录；客户自己忘记密码，也是找内勤重置，或让客户在系统里自助改密。')

h1(u'三、工作台')
p(u'登录后默认进工作台，是每天第一眼看的地方：待处理订单、待发货、本月订单金额、客户数这些汇总都在这里。看到数字不对，先点数字进对应页面核明细，不要在汇总页找原因。')

h1(u'四、客户')
h2(u'查客户')
p(u'客户页支持按名称、编码、联系人、手机号搜索。列表里能看到客户等级、业务员、累计订货额；点客户名字进详情，能看到基本信息、订单、对账、账号四块。')
h2(u'客户等级怎么来的')
p(u'系统按「非取消订单的累计订货额」自动算参考等级：满 5 万为 A，满 1 万为 B，有单但不足 1 万为 C，没有订单的显示未分级。这个等级只是参考，不会自动改动客户档案里人工填的等级。')
h2(u'导入 ERP 客商档案（内勤）')
b(u'客户页右上角「导入」→ 选择文件格式「公司 ERP 客商基本档案」→ 选 Excel。')
b(u'系统自动识别第 5 行表头，必须先「预检」，看清总数、可写入、跳过和问题清单，确认无误再点「确认写入」。')
b(u'规则：名称带「停用」的整行跳过；质保金客户照常导入，会成为独立客户；编码带多余字符（如结尾多一个点或竖线）的整行跳过，需要回 ERP 改干净再导。')
b(u'同一个编码只会有一个客户，重复导入是更新不是新建。')
h2(u'新增/修改客户')
p(u'客户页右上角「新建客户」手填；已有客户直接点名字进详情编辑。批量改档案走导入，不要一条条手改。')

h1(u'五、客户账号（给客户开登录）')
p(u'客户要自己上小程序下单，就得有账号。一客户一账号，账号格式固定为 kh + 六位客户编号，例如 kh000423。')
h2(u'批量生成（推荐）')
b(u'客户账号页 → 工具栏「批量生成账号」→ 选规则「按客户编号 kh+6 位」→ 填初始密码 → 生成。')
b(u'生成后自动下载一份 CSV（账号、商户名、关联公司、联系人、手机），这份表就是发给客户的清单，也可在内勤处存档。')
h2(u'把账号发给客户')
b(u'列表每行右侧有「复制」，复制到的内容是「账号 / 初始密码　商户名」，直接粘到微信发给客户即可。')
b(u'同一条微信里要提醒两件事：网址 https://tianlidl.cn/app/ ；第一次登录要改密码。')
h2(u'重置密码与停用')
p(u'客户忘记密码：点该行「重置」设新密码，旧密码立即失效。客户不再合作：停用账号，别删，历史订单还要挂在上面。')
h2(u'导出用户信息表')
b(u'客户账号页 → 「导出用户信息表」，得到全部账号的 Excel/CSV，可直接交给内勤存档。')
b(u'服务器每天还会自动同步一份最新账号表到运维页，需要时去 https://tianlidl.cn/ops/ 的「备份」页签下载。')

h1(u'六、产品与价格')
h2(u'产品')
p(u'产品页可以搜索、筛选、编辑产品的名称、规格、单位、装箱数、是否赠品、是否季节性。产品档案的主体来自 ERP 存货档案导入，不要在系统里手工建重复产品。')
h2(u'价格')
p(u'价格体系页按客户或客户分组维护批发价、最低价。客户下单时看到的是他被授权的那一档价格；改了价格，客户下次打开小程序就生效。')

h1(u'七、库存')
p(u'库存页显示每个产品的现有库存和出入库流水。发货、报损、退货都会自动产生流水，不要手工改数字；账实不符时，先查流水找到是哪一笔做错了，再用冲销单据纠正，留下痕迹。')

h1(u'八、订单（每天用得最多）')
h2(u'订单从哪来')
b(u'客户在小程序自己下单，订单直接进后台，状态是「待审核」。')
b(u'业务员代下单：订单页「新建订单」→ 选客户 → 加产品、改数量 → 提交。')
h2(u'一张订单的四个状态')
tbl([u'状态', u'含义', u'谁能推进'], [
    [u'待审核', u'刚提交，还没人认', u'内勤/管理层点「审核」'],
    [u'待发货', u'审核通过，等仓库发货', u'仓库点「发货」'],
    [u'已发货', u'货已出库，等客户确认收货', u'客户在小程序确认，或内勤代点「签收」'],
    [u'已签收', u'完成，进入对账', u'—'],
])
p(u'需要撤销时点「取消」，取消的单不计入客户累计订货额和等级计算。')
h2(u'改单与凭证')
b(u'还没发货时点「改单」可以改数量、加产品；已发货的不能改，只能走售后或退单流程。')
b(u'「凭证」用于上传收款截图、发货单据照片，方便以后对账时有据可查。')

h1(u'九、对账与返利')
p(u'对账页按客户和月份生成对账单：本月订单、退货、应收、已收。给客户发对账单前先确认这笔订单状态已是「已签收」，未签收的单不算进已确认金额。')
p(u'返利页维护返利政策和计提结果。注意：收款登记功能目前未启用，实际回款仍在线下核对，对账单上的「已收」需要人工确认后再算差额。')

h1(u'十、售后、公告、拜访')
b(u'售后：客户在小程序报损或退货后进售后页，按「受理 → 处理 → 完成」推进，处理结果会写到客户的对账里。')
b(u'公告：发给全体客户或指定客户分组，客户在小程序首页看到。发布前自己用客户账号看一眼排版。')
b(u'拜访（渠道动销）：业务员记录拜访对象、时间、结果，管理层按周看覆盖率。')

h1(u'十一、系统管理')
p(u'系统页管的是账号和权限：给员工建账号、分配角色、停用离职账号。员工账号和客户账号是两套，别混着建。离职人员必须当天停用，他的登录会立刻失效。')

h1(u'十二、客户用的那一端（小程序）')
p(u'客户用微信打开小程序，登录后能看商品、下单、查订单、看对账单和个人信息。给客户培训时按《经销商操作手册》讲，重点三件事：登录、下单、查订单状态。')

h1(u'十三、运维页（出问题时先看这里）')
p(u'https://tianlidl.cn/ops/ ，账号 tianli，密码向管理员索取。四个页签：')
tbl([u'页签', u'看什么'], [
    [u'概览', u'今天有没有异常、业务数据量、服务器磁盘内存、证书剩余天数'],
    [u'月报', u'本月累计数据；点「查看」看内容，点「下载」导出文本，可直接贴进 Word 或微信'],
    [u'日志', u'备份日志、定时任务、恢复演练、服务错误，可看最新 200 行、可下载全文'],
    [u'备份', u'备份份数与校验结果、最近一次恢复演练结论、备份清单与账号表下载'],
])
p(u'备份文件本身不在页面上提供下载——里面有全部客户数据，需要整包恢复时找运维人员处理。')

h1(u'十四、常见问题')
tbl([u'现象', u'原因与处理'], [
    [u'提示「账号或密码错误」', u'注意账号区分大小写；连续错 8 次会锁 15 分钟，等一会儿再试，或让内勤重置'],
    [u'登录后要求改密码，改不了', u'新密码要 10 位以上且不能和旧密码一样'],
    [u'提示「该登录账号已被占用」', u'账号已被别人建过，先在客户账号页搜一下，别重复建'],
    [u'导入后客户数不对', u'看预检里的「跳过」清单：停用、质保金、编码带多余字符都会单独列出'],
    [u'客户说登录不了', u'先确认账号是否被停用、密码是否被重置过；再让客户确认网址和大小写'],
    [u'小程序打不开或白屏', u'先看运维页「概览」有没有异常，再看客户手机网络/微信版本，最后让客户重进小程序'],
    [u'数字和 ERP 对不上', u'确认导入时间与批次，ERP 改过的数据需要重新导入才会同步'],
])

h1(u'十五、每天/每周要做的')
h2(u'每天')
b(u'上班先看工作台：待审核、待发货各多少单。')
b(u'下单当天审完，别让单子压在待审核里等客户催。')
b(u'发货后当天点「发货」，客户才能看到物流状态。')
h2(u'每周')
b(u'看一遍待补手机号/待确认的客户档案，补齐联系人和地址。')
b(u'核对本周对账单，把「已收」和线下收款记录对一遍。')
h2(u'每月')
b(u'1 号之后看一次运维页「月报」，下载存档；异常项当月处理完。')

# ---------------- 渲染 Word ----------------
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.6)
sec.top_margin = sec.bottom_margin = Cm(2.5)

st = doc.styles['Normal']
st.font.name = BODY_FONT
st.font.size = Pt(12)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY_FONT)
st.paragraph_format.line_spacing = 1.5
st.paragraph_format.space_after = Pt(6)


def font(run, name=BODY_FONT, size=12, bold=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)


def shade(cell, color='F2F2F2'):
    el = OxmlElement('w:shd')
    el.set(qn('w:val'), 'clear')
    el.set(qn('w:fill'), color)
    cell._tc.get_or_add_tcPr().append(el)


def table(headers, rows):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    tblPr = t._tbl.tblPr
    layout = OxmlElement('w:tblLayout')
    layout.set(qn('w:type'), 'fixed')
    tblPr.append(layout)
    total = 15.4
    w = [total * 0.32] + [total * 0.68 / (len(headers) - 1)] * (len(headers) - 1)
    for i, htxt in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.width = Cm(w[i])
        cell.text = ''
        r = cell.paragraphs[0].add_run(htxt)
        font(r, HEAD_FONT, 10.5, True)
        shade(cell)
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].width = Cm(w[i])
            cells[i].text = ''
            font(cells[i].paragraphs[0].add_run(v), BODY_FONT, 10.5)
    doc.add_paragraph()


# 封面标题
tp = doc.add_paragraph()
tp.alignment = WD_ALIGN_PARAGRAPH.CENTER
font(tp.add_run(TITLE), HEAD_FONT, 22, True)
sp = doc.add_paragraph()
sp.alignment = WD_ALIGN_PARAGRAPH.CENTER
font(sp.add_run(SUB), BODY_FONT, 10.5)
doc.add_paragraph()

for item in C:
    if item[0] == 'h1':
        par = doc.add_paragraph()
        par.paragraph_format.space_before = Pt(14)
        par.paragraph_format.space_after = Pt(8)
        font(par.add_run(item[1]), HEAD_FONT, 15, True)
    elif item[0] == 'h2':
        par = doc.add_paragraph()
        par.paragraph_format.space_before = Pt(8)
        font(par.add_run(item[1]), HEAD_FONT, 12.5, True)
    elif item[0] == 'p':
        par = doc.add_paragraph()
        par.paragraph_format.first_line_indent = Cm(0.74)
        font(par.add_run(item[1]), BODY_FONT, 12)
    elif item[0] == 'b':
        par = doc.add_paragraph(style='List Bullet')
        font(par.add_run(item[1]), BODY_FONT, 12)
    elif item[0] == 't':
        table(item[1], item[2])

doc.save(OUT_DOCX)

# ---------------- 渲染 Markdown ----------------
lines = ['# ' + TITLE, '', SUB, '']
for item in C:
    if item[0] == 'h1':
        lines += ['## ' + item[1], '']
    elif item[0] == 'h2':
        lines += ['### ' + item[1], '']
    elif item[0] == 'p':
        lines += [item[1], '']
    elif item[0] == 'b':
        lines += ['- ' + item[1]]
    elif item[0] == 't':
        h, rows = item[1], item[2]
        lines.append('| ' + ' | '.join(h) + ' |')
        lines.append('|' + '---|' * len(h))
        for r in rows:
            lines.append('| ' + ' | '.join(r) + ' |')
        lines.append('')
    if item[0] == 'b' and len(lines) >= 2 and lines[-2].startswith('- ') is False:
        pass
open(OUT_MD, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines).replace('\n\n\n', '\n\n'))

print('docx:', OUT_DOCX)
print('md  :', OUT_MD)
print('blocks:', len(C))
