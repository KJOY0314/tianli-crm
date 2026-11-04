# -*- coding: utf-8 -*-
# 看板同步（9-15 二）：库存模块 + 订单流程重构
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

new_section = '''## 零、最新进展（2026-09-15 · 二：库存模块 + 订单流程重构）

**新增「库存」模块，订单改为「下单即扣库存、审核通过后客户再付款传凭证」。**

- **正式网址**：http://47.94.5.75/app/ （登录即用，手机优先）
- **本阶段（9-15 二）改动**：
  - 新增「库存」模块：存货编码 / 货品名称 / 分类 / 计量单位 / 库存数量 / 安全库存 / 可售数量 / 当日初始，支持分类筛选 + 名称/编码模糊搜索，可手动调整
  - 库存每日流程：早上从 ERP 导入库存（Excel）→ 白天下单自动做加减 → 晚上导出剩余库存（Excel）传回 ERP 对账，次日再导入（导入/导出格式待 ERP 模板确认后微调）
  - 下单即扣库存：提交订单立刻扣减库存（数量+赠品），删除订单自动回补；库存不足时下单前弹「确认知晓会晚发货」提示（不阻断下单，客户仍可下单）
  - 订单流程重构：客户下单 → 公司审核（审核时可见「需补货」提示：当前库存低于安全库存）→ 审核通过 → 客户付款并上传支付凭证 → 员工确认后发货
  - 支付凭证改为「审核通过后」才上传（替换上一版「下单前置上传凭证」）
  - 安全库存（应急发货冗余量）不对客户展示；客户账户无法访问库存模块

---

'''

start = md.index('## 零、最新进展')
end = md.index('## 一、已完成的工作')
md = md[:start] + new_section + md[end:]
write(PROGRESS, md)

# ---- index.html：在「最近更新」列表顶部插入新条目 ----
html = read(INDEX)

new_lis = '''      <li>新增「库存」模块：ERP 早导入 / 下单扣减 / 晚导出对账，分类筛选+模糊搜索，安全库存不对客户展示</li>
      <li>下单即扣库存、删单回补；库存不足下单前弹「确认知晓会晚发货」提示（不阻断下单）</li>
      <li>订单流程重构：审核通过后客户才付款上传支付凭证；员工审核时可见「需补货」提示（库存低于安全库存）</li>'''

anchor = '最近更新（2026-09-15）</h2>'
pos = html.index(anchor)
ulpos = html.index('<ul class="list">', pos)
ins = ulpos + len('<ul class="list">')
html = html[:ins] + '\n' + new_lis + html[ins:]
write(INDEX, html)

print('SYNC OK')
