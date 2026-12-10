# -*- coding: utf-8 -*-
"""把 CRM运维维保说明-v1.6.md 渲染成 Word（沿用 v1.3 的版式）"""
import os, re
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'CRM运维维保说明-v1.6.md')
OUT = os.path.join(HERE, 'CRM运维维保说明-v1.6.docx')
BODY_FONT, HEAD_FONT, MONO = u'宋体', u'黑体', u'Consolas'

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.4)
sec.top_margin = sec.bottom_margin = Cm(2.4)

st = doc.styles['Normal']
st.font.name = BODY_FONT
st.font.size = Pt(11)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY_FONT)
st.paragraph_format.line_spacing = 1.45
st.paragraph_format.space_after = Pt(5)


def run_font(run, font=BODY_FONT, size=11, bold=False):
    run.font.name = font
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), font)


def title(text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(10)
    run_font(p.add_run(text), HEAD_FONT, 18, True)


def h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.space_after = Pt(6)
    run_font(p.add_run(text), HEAD_FONT, 14, True)


def h2(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    run_font(p.add_run(text), HEAD_FONT, 12, True)


def para(text, indent=True, size=11, mono=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(5)
    if indent and not mono:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    run_font(p.add_run(text), MONO if mono else BODY_FONT, 10 if mono else size)
    return p


def bullet(text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Pt(18)
    p.paragraph_format.space_after = Pt(3)
    run_font(p.add_run(u'· ' + text))


def shade(cell, hexcolor='F2F2F2'):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement('w:shd')
    sh.set(qn('w:val'), 'clear')
    sh.set(qn('w:color'), 'auto')
    sh.set(qn('w:fill'), hexcolor)
    tcPr.append(sh)


def add_table(headers, rows):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = True
    hdr = t.rows[0].cells
    for i, htxt in enumerate(headers):
        hdr[i].text = ''
        p = hdr[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        run_font(p.add_run(htxt), HEAD_FONT, 10, True)
        shade(hdr[i])
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.15
            run_font(p.add_run(val), BODY_FONT, 10)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


lines = open(SRC, encoding='utf-8').read().split('\n')
i = 0
in_fence = False
while i < len(lines):
    ln = lines[i].rstrip()
    if ln.startswith('```'):
        in_fence = not in_fence
        i += 1
        continue
    if in_fence:
        if ln.strip():
            para(ln, indent=False, mono=True)
        i += 1
        continue
    if ln.startswith('---') or ln.startswith('type:') or ln.startswith('status:'):
        i += 1
        continue
    if not ln.strip():
        i += 1
        continue
    if ln.startswith('# '):
        title(ln[2:].strip())
    elif ln.startswith('### '):
        h2(ln[4:].strip())
    elif ln.startswith('## '):
        h1(ln[3:].strip())
    elif ln.startswith('|'):
        block = []
        while i < len(lines) and lines[i].startswith('|'):
            block.append(lines[i])
            i += 1
        cells = [[c.strip() for c in row.strip().strip('|').split('|')] for row in block]
        cells = [c for c in cells if not all(re.fullmatch(r':?-{2,}:?', x or '-') for x in c)]
        if cells:
            add_table(cells[0], cells[1:])
        continue
    elif ln.startswith('- '):
        bullet(ln[2:].strip())
    elif re.match(r'^\d+\.\s', ln):
        para(re.sub(r'^\d+\.\s', '', ln), indent=False)
    else:
        para(ln)
    i += 1

doc.save(OUT)
print('saved:', OUT)
