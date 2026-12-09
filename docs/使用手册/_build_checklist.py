# -*- coding: utf-8 -*-
"""把 交付清单-20261209.md 转成可递交的 Word（轻量 markdown -> docx）"""
import os, re
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # docs/
SRC = os.path.join(ROOT, u'交付清单-20261209.md')
OUT = os.path.join(ROOT, u'交付清单-20261209.docx')
BODY, HEAD = u'宋体', u'黑体'

doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Cm(21.0), Cm(29.7)
s.left_margin = s.right_margin = Cm(2.4)
s.top_margin = s.bottom_margin = Cm(2.4)
st = doc.styles['Normal']
st.font.name = BODY
st.font.size = Pt(11)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY)
st.paragraph_format.line_spacing = 1.4
st.paragraph_format.space_after = Pt(4)


def font(run, name=BODY, size=11, bold=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)


def shade(cell):
    el = OxmlElement('w:shd')
    el.set(qn('w:val'), 'clear')
    el.set(qn('w:fill'), 'F2F2F2')
    cell._tc.get_or_add_tcPr().append(el)


def strip_md(t):
    t = re.sub(r'\*\*(.+?)\*\*', r'\1', t)
    return t.replace('`', '').strip()


def add_table(rows):
    head, body = rows[0], rows[1:]
    n = len(head)
    t = doc.add_table(rows=1, cols=n)
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    lay = OxmlElement('w:tblLayout'); lay.set(qn('w:type'), 'fixed')
    t._tbl.tblPr.append(lay)
    widths = [3.3, 9.0, 3.9][:n] if n == 3 else [15.6 / n] * n
    tot = 15.6
    mult = tot / sum(widths)
    widths = [w * mult for w in widths]
    for i, h in enumerate(head):
        c = t.rows[0].cells[i]
        c.width = Cm(widths[i]); c.text = ''
        font(c.paragraphs[0].add_run(strip_md(h)), HEAD, 10, True)
        shade(c)
    for r in body:
        cells = t.add_row().cells
        for i, v in enumerate(r):
            cells[i].width = Cm(widths[i]); cells[i].text = ''
            font(cells[i].paragraphs[0].add_run(strip_md(v)), BODY, 10)
    doc.add_paragraph()


lines = open(SRC, encoding='utf-8').read().split('\n')
i = 0
title_done = False
while i < len(lines):
    ln = lines[i].rstrip()
    if not ln:
        i += 1; continue
    if ln.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].startswith('|'):
            cells = [c for c in lines[i].strip().strip('|').split('|')]
            if not re.match(r'^[\s\-:|]+$', lines[i]):
                rows.append([c.strip() for c in cells])
            i += 1
        if rows:
            add_table(rows)
        continue
    if ln.startswith('# '):
        par = doc.add_paragraph(); par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        font(par.add_run(strip_md(ln[2:])), HEAD, 19, True)
        title_done = True
    elif ln.startswith('## '):
        par = doc.add_paragraph()
        par.paragraph_format.space_before = Pt(12)
        font(par.add_run(strip_md(ln[3:])), HEAD, 13.5, True)
    elif ln.startswith('- '):
        par = doc.add_paragraph(style='List Bullet')
        font(par.add_run(strip_md(ln[2:])), BODY, 11)
    else:
        par = doc.add_paragraph()
        font(par.add_run(strip_md(ln)), BODY, 11)
    i += 1

doc.save(OUT)
print('saved', OUT, 'paras', len(doc.paragraphs), 'tables', len(doc.tables))
