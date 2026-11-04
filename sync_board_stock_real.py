# -*- coding: utf-8 -*-
# 看板同步（9-21）：导入真实现存量 + 库存不足提示文案调整
import io

PROGRESS = '/var/www/crm/docs/progress.md'
INDEX = '/var/www/crm/index.html'

def read(p):
    with io.open(p, 'r', encoding='utf-8') as f:
        return f.read()

def write(p, s):
    with io.open(p, 'w', encoding='utf-8') as f:
        f.write(s)

# ---- progress.md：替换「零、最新进展」段 ----
md = read(PROGRESS)

new_section = '''## 零、最新进展（2026-09-21：导入真实现存量 + 提示文案调整）

**库存模块已接入 ERP 真实「成品现存量」，下单超过现存量时弹「可能延长送货周期」提示。**

- **正式网址**：http://47.94.5.75/app/ （登录即用，手机优先）
- **本阶段（9-21）改动**：
  - 已把 ERP 最新「成品现存量」Excel（醋现存量天立公司明细）导入库存模块：按存货编码匹配，同一编码多批次行自动**求和**结存数量；共导入 **105 条**现存量（合计约 9.8 万箱/桶）
  - 现存量文件不含「安全库存」列 → 安全库存置 0，**可售数量 = 现存量**（提示口径从「库存−安全库存」改为「超过现存量」）
  - 库存不足弹窗文案改为：**「因该品可用量不足原因，可能延长送货周期」**（不阻断下单，客户确认后仍可下单）
  - 3 条非批发货品（华润专供 / 香甜桶醋1.75L / 甜醋1.5L）现存量不在产品目录内，导入时自动跳过

---

'''

start = md.index('## 零、最新进展')
end = md.index('## 一、已完成的工作')
md = md[:start] + new_section + md[end:]
write(PROGRESS, md)

# ---- index.html：在「最近更新（2026-09-15）」前插入新日期块 ----
html = read(INDEX)

new_block = '''  <h2>最近更新（2026-09-21）</h2>
  <div class="card">
    <ul class="list">
      <li>库存模块接入 ERP 真实「成品现存量」：按存货编码匹配、多批次自动求和，共导入 105 条（合计约 9.8 万箱/桶）</li>
      <li>提示口径改为「超过现存量」：库存不足弹窗文案更新为「因该品可用量不足原因，可能延长送货周期」（不阻断下单）</li>
    </ul>
  </div>

'''

anchor = '<h2>最近更新（2026-09-15）</h2>'
html = html.replace(anchor, new_block + anchor)
write(INDEX, html)

print('SYNC OK')
