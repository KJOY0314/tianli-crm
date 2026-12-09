# -*- coding: utf-8 -*-
import io, os
from docx import Document
from docx.shared import Cm

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), u'CRM运维维保说明-v1.1.docx')
d = Document(P)
out = []
out.append('段落数 %d / 表格数 %d' % (len(d.paragraphs), len(d.tables)))
ti = 0
for p in d.paragraphs:
    t = p.text.strip()
    if t and (p.runs and p.runs[0].bold and p.runs[0].font.size and p.runs[0].font.size.pt >= 12):
        out.append('[H] %s' % t)
for i, tb in enumerate(d.tables, 1):
    w = sum((c.width.cm if c.width else 0) for c in tb.rows[0].cells)
    out.append('表%d: %d行 x %d列, 总宽 %.1fcm, 首行=%s' % (i, len(tb.rows), len(tb.columns), w, ' | '.join(c.text for c in tb.rows[0].cells)))
# 最长单元格文字，检查是否有超长挤爆
mx = 0
for tb in d.tables:
    for r in tb.rows:
        for c in r.cells:
            mx = max(mx, len(c.text))
out.append('最长单元格字符数 %d' % mx)
io.open('_docx_check.txt', 'w', encoding='utf-8').write('\n'.join(out))
print('ok')
