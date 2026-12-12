# -*- coding: utf-8 -*-
"""合并版岗位操作手册：通用章 + 四个岗位章 + 常见问题，一套截图复用。"""
import os, json
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

from build_role_manuals import ROLES, HERE, font, BODY, HEAD, RED

OUTDIR = os.path.normpath(os.path.join(HERE, '..', '..', 'docs', '交付'))
OUT = os.path.join(OUTDIR, 'CRM岗位操作手册-v1.0.docx')

CHAPTERS = [
    ('neiqin', '第二章　内勤'),
    ('ywy', '第三章　业务员'),
    ('cang', '第四章　仓储'),
    ('cw', '第五章　财务'),
]

FAQ = [
    ('提示账号或密码错误', '账号区分大小写；连续错 8 次锁 15 分钟；仍不行由管理员重置。'),
    ('要求改密码但改不了', '新密码要 10 位以上，且不能和旧密码相同。'),
    ('菜单比同事少', '员工账号共用同一套菜单。若确实看不到某项，是账号角色被设成了客户，找管理员改。'),
    ('客户说下不了单', '先查商品库存是否已初始化，再查授信额度够不够。'),
    ('库存对不上', '查库存流水，找到错的那一笔用单据纠正，不要直接改数字。'),
    ('取消订单后库存没加回来', '去库存页的「待确认回补」确认后才回补。'),
    ('价格不对', '价格页确认命中的是哪一档：客户专属价 > 分组价 > 等级价 > 默认价。'),
    ('对账单金额与预期不同', '确认订单是否已签收；未签收不计入已确认金额。'),
    ('导入后客户数不对', '看预检的「跳过」清单：停用、编码带多余字符都会单独列出。'),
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


def center(text, size, bold=True, head=True):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(p.add_run(text), HEAD if head else BODY, size, bold)
    return p


def h1(text):
    p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.page_break_before = True
    font(p.add_run(text), HEAD, 16, True)


def h2(text):
    p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.keep_with_next = True
    font(p.add_run(text), HEAD, 12.5, True)


def para(text, size=10, color=None):
    p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(3)
    font(p.add_run(text), BODY, size, False, color)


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


# 封面
for _ in range(3):
    doc.add_paragraph()
center('天立独流经销商订货平台', 22)
center('岗位操作手册', 20)
doc.add_paragraph()
center('北京佳创通程科技有限公司　2026 年 12 月', 10.5, False, False)
doc.add_paragraph()
center('网址　https://tianlidl.cn/app/', 10.5, False, False)

# 目录
h1('目　录')
toc = [
    '第一章　通用：账号、菜单与分工',
    '第二章　内勤：客户、账号、价格、库存、订单、对账、售后、公告',
    '第三章　业务员：客户、代下单、拜访、库存查询',
    '第四章　仓储：发货、库存、售后收货',
    '第五章　财务：对账、返利、订单核金额',
    '附录　常见问题',
]
for t in toc:
    para(t, 10.5)
doc.add_paragraph()
para('这份手册是一本，按岗位分章。员工账号共用同一套菜单，各岗位只需要看自己那一章，其他章作为交叉参考。')

# 第一章
h1('第一章　通用：账号、菜单与分工')
h2('账号从哪来')
para('账号由管理员在「系统」页创建，一个人一个账号，不要共用。离职当天停用，历史记录留在账号上。')
para('第一次登录必须改密码：至少 10 位，不能和原密码相同。改完自动重新登录，其他设备上的旧登录失效。连续输错 8 次锁 15 分钟。')

h2('菜单怎么分工')
para('员工账号（老板、管理层、内勤、业务员、仓库、财务）登录后看到的是同一套菜单：工作台、客户、客户账号、产品、价格、库存、订单、合同、对账、返利、售后、公告、拜访、系统。')
para('系统没有按岗位隐藏菜单，靠岗位分工：内勤管客户与价格，仓库管库存与发货，财务管对账与返利，业务员管自己片区的客户与拜访。看不到某个菜单只说明账号角色被设成了「客户」。', 10, RED)
para('客户（经销商）账号是另一套：登录后只有首页、订货、我的订单、对账、我的五个页面。')

h2('界面上一共就三种东西')
para('左边是菜单；中间是列表和表单；右上角是当前账号与退出。列表上方那排按钮是这一页能做的事，行末那两个字是这一行的操作（详情、编辑、凭证之类）。')

h2('红框与编号')
para('本手册的截图里，红框里的数字对应下面步骤的①②③。截图取自 2026 年 12 月的线上真实界面，界面改版后需要重新截图。')

# 各岗位章
for role, chap_title in CHAPTERS:
    cfg = ROLES[role]
    h1(chap_title)
    para(cfg['who'])
    for sid, heading, lines in cfg['sections']:
        h2(heading.split('、', 1)[-1] if '、' in heading else heading)
        shot(role, sid)
        for ln in lines:
            marks = ln[:1] in '①②③④'
            para(ln, 10, RED if marks else None)

# 附录
h1('附录　常见问题')
t = doc.add_table(rows=1, cols=2)
t.style = 'Table Grid'
t.autofit = False
lay = OxmlElement('w:tblLayout'); lay.set(qn('w:type'), 'fixed'); t._tbl.tblPr.append(lay)
for i, (w, txt) in enumerate([(4.6, '现象'), (12.4, '原因与处理')]):
    c = t.rows[0].cells[i]; c.width = Cm(w); c.text = ''
    font(c.paragraphs[0].add_run(txt), HEAD, 9, True)
for q, a in FAQ:
    cells = t.add_row().cells
    cells[0].width = Cm(4.6); cells[1].width = Cm(12.4)
    font(cells[0].paragraphs[0].add_run(q), BODY, 9)
    font(cells[1].paragraphs[0].add_run(a), BODY, 9)
for i, row in enumerate(t.rows):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement('w:cantSplit'))
    if i == 0:
        trPr.append(OxmlElement('w:tblHeader'))

doc.save(OUT)
print('saved', OUT)
