# -*- coding: utf-8 -*-
"""通用 md -> docx（表格/标题/列表/段落），用于交付类文档
用法：python _md2docx.py <src.md> <out.docx> [首列宽,末列宽]
"""
import os, re, sys
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

SRC, OUT = sys.argv[1], sys.argv[2]
BODY, HEAD = u'宋体', u'黑体'
doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Cm(21.0), Cm(29.7)
s.left_margin = s.right_margin = Cm(2.2)
s.top_margin = s.bottom_margin = Cm(2.2)
st = doc.styles['Normal']
st.font.name = BODY
st.font.size = Pt(10.5)
st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY)
st.paragraph_format.line_spacing = 1.35
st.paragraph_format.space_after = Pt(4)


def font(run, name=BODY, size=10.5, bold=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)


def shade(cell):
    el = OxmlElement('w:shd')
    el.set(qn('w:val'), 'clear')
    el.set(qn('w:fill'), 'F2F2F2')
    cell._tc.get_or_add_tcPr().append(el)


def clean(t):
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
    total = 16.6
    if n == 3:
        w = [total * 0.18, total * 0.5, total * 0.32]
    elif n >= 7:
        w = [total / n] * n
    else:
        w = [total / n] * n
    for i, h in enumerate(head):
        c = t.rows[0].cells[i]
        c.width = Cm(w[i]); c.text = ''
        font(c.paragraphs[0].add_run(clean(h)), HEAD, 9, True)
        shade(c)
    for r in body:
        cells = t.add_row().cells
        for i, v in enumerate(r[:n]):
            cells[i].width = Cm(w[i]); cells[i].text = ''
            font(cells[i].paragraphs[0].add_run(clean(v)), BODY, 9)
    for i, row in enumerate(t.rows):
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement('w:cantSplit'))
        if i == 0:
            trPr.append(OxmlElement('w:tblHeader'))
    doc.add_paragraph()


lines = open(SRC, encoding='utf-8').read().split('\n')
i = 0
while i < len(lines):
    ln = lines[i].rstrip()
    if not ln:
        i += 1; continue
    if ln.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].startswith('|'):
            if not re.match(r'^[\s\-:|]+$', lines[i]):
                rows.append([c.strip() for c in lines[i].strip().strip('|').split('|')])
            i += 1
        if rows:
            add_table(rows)
        continue
    if ln.startswith('**') and ln.rstrip().endswith('**'):
        h = doc.add_paragraph()
        h.paragraph_format.space_before = Pt(10)
        h.paragraph_format.space_after = Pt(3)
        h.paragraph_format.keep_with_next = True
        font(h.add_run(ln.strip('*')), HEAD, 11.5, True)
        i += 1; continue
    if ln.startswith('# '):
        par = doc.add_paragraph(); par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        font(par.add_run(clean(ln[2:])), HEAD, 18, True)
    elif ln.startswith('## '):
        par = doc.add_paragraph(); par.paragraph_format.space_before = Pt(10)
        font(par.add_run(clean(ln[3:])), HEAD, 13, True)
    elif ln.startswith('- '):
        par = doc.add_paragraph(style='List Bullet')
        font(par.add_run(clean(ln[2:])), BODY, 10.5)
    elif ln.startswith('> '):
        par = doc.add_paragraph()
        font(par.add_run(clean(ln[2:])), BODY, 10)
    else:
        par = doc.add_paragraph()
        font(par.add_run(clean(ln)), BODY, 10.5)
    i += 1

doc.save(OUT)
print('saved', OUT, 'tables', len(doc.tables))
