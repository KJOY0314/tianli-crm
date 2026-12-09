from openpyxl import load_workbook
from collections import Counter, defaultdict
import re

base = r"C:\Users\Administrator\Desktop\Harness\天津天立"
def rows_of(path, header_row):
    wb = load_workbook(path, data_only=True)
    ws = wb.active
    hdr = [str(ws.cell(header_row, c).value or "").strip() for c in range(1, ws.max_column + 1)]
    rows = []
    for r in range(header_row + 1, ws.max_row + 1):
        vals = [ws.cell(r, c).value for c in range(1, ws.max_column + 1)]
        if any(v not in (None, "") for v in vals):
            rows.append(dict(zip(hdr, vals)))
    return rows

prod = rows_of(base + r"\存货管理档案.xlsx", 5)
sales = rows_of(base + r"\销售明细.xlsx", 6)
stock = rows_of(base + r"\现存量明细.xlsx", 8)

dbp = {}
for line in open(r"C:\Users\Administrator\Desktop\Harness\天津天立\crm-project\docs\db-products.tsv", encoding="utf-8"):
    parts = line.rstrip("\n").split("|")
    if len(parts) >= 5:
        dbp[parts[0]] = parts

dbc_by_code = {}
dbc_by_name = {}
for line in open(r"C:\Users\Administrator\Desktop\Harness\天津天立\crm-project\docs\db-customers.tsv", encoding="utf-8"):
    parts = line.rstrip("\n").split("|")
    if len(parts) >= 2:
        dbc_by_code[parts[0]] = parts
        dbc_by_name[re.sub(r"\s+", "", parts[1])] = parts

psku = {str(r.get("存货编码", "")).strip() for r in prod if str(r.get("存货编码", "")).strip()}
ssku = {str(r.get("存货编码", "")).strip() for r in sales if str(r.get("存货编码", "")).strip()}
stsku = {str(r.get("存货编码", "")).strip() for r in stock if str(r.get("存货编码", "")).strip()}
print("prod skus", len(psku), "db", len(dbp))
print("overlap prod/db", len(psku & set(dbp)))
print("new products", len(psku - set(dbp)), "db-only", len(set(dbp) - psku))
print("sales skus", len(ssku), "in prod", len(ssku & psku), "in db", len(ssku & set(dbp)), "missing", len(ssku - psku))
print("stock skus", len(stsku), "in prod", len(stsku & psku), "in db", len(stsku & set(dbp)), "missing", len(stsku - psku))
print("sales skus missing from product file:", sorted(ssku - psku))
for r in sales:
    if str(r.get("存货编码", "")).strip() in (ssku - psku):
        print("  ", r.get("单据号"), r.get("存货编码"), r.get("存货名称"), r.get("计量单位"), r.get("数量"), r.get("原币含税单价"))


scodes = {str(r.get("客户编码", "")).strip() for r in sales if str(r.get("客户编码", "")).strip()}
snames = {re.sub(r"\s+", "", str(r.get("客户", "")).strip()) for r in sales if str(r.get("客户", "")).strip()}
print("sales customers", len(scodes), "code match", len(scodes & set(dbc_by_code)), "name match", len(snames & set(dbc_by_name)))
print("unmatched codes", sorted(scodes - set(dbc_by_code))[:10])
print("unmatched names", sorted(snames - set(dbc_by_name))[:10])

# group docs
docs = defaultdict(list)
for r in sales:
    docs[str(r.get("单据号", "")).strip()].append(r)
print("docs", len(docs), "multi-line", sum(1 for v in docs.values() if len(v) > 1), "single", sum(1 for v in docs.values() if len(v) == 1))
print("doc statuses sample", [(k, len(v), v[0].get("客户"), v[0].get("单据日期")) for k, v in list(docs.items())[:3]])
print("gift lines", sum(1 for r in sales if str(r.get("是否赠品", "")).strip() == "是"))
print("zero/blank price lines", sum(1 for r in sales if float(r.get("原币含税单价") or 0) <= 0))

# price pairs latest by doc date (and row order)
pairs = {}
for r in sales:
    if str(r.get("是否赠品", "")).strip() == "是": continue
    price = float(r.get("原币含税单价") or 0)
    if price <= 0: continue
    key = (str(r.get("客户编码", "")).strip(), str(r.get("存货编码", "")).strip())
    d = str(r.get("单据日期", ""))
    if key not in pairs or d >= pairs[key][0]:
        pairs[key] = (d, price, r)
print("price pairs", len(pairs), "customers", len({k[0] for k in pairs}), "skus", len({k[1] for k in pairs}))
