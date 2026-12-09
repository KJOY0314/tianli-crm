import sys
from openpyxl import load_workbook
from collections import Counter, defaultdict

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
    return hdr, rows

ph, prod = rows_of(base + r"\存货管理档案.xlsx", 5)
print("PRODUCT headers:", ph)
print("PRODUCT rows:", len(prod))
for key in ["参考售价", "最低售价", "参考成本"]:
    vals = [float(r[key] or 0) for r in prod if str(r.get("存货编码", "")).strip()]
    print(key, ">0:", sum(1 for v in vals if v > 0), "zero/blank:", sum(1 for v in vals if v <= 0))
print("封存:", Counter(str(r.get("是否封存", "")).strip() for r in prod))
print("资产:", Counter(str(r.get("资产", "")).strip() for r in prod))
print("零售:", Counter(str(r.get("是否零售", "")).strip() for r in prod))
print("units:", Counter(str(r.get("主计量单位", "")).strip() for r in prod).most_common(10))
print("sample no price:", [(r.get("存货编码"), r.get("存货名称"), r.get("参考售价"), r.get("最低售价")) for r in prod if float(r.get("参考售价") or 0) <= 0][:8])

sh, sales = rows_of(base + r"\销售明细.xlsx", 6)
print("\nSALES rows:", len(sales))
print("distinct docs:", len({str(r.get("单据号", "")).strip() for r in sales if str(r.get("单据号", "")).strip()}))
print("distinct customers:", len({str(r.get("客户编码", "")).strip() for r in sales if str(r.get("客户编码", "")).strip()}))
print("distinct skus:", len({str(r.get("存货编码", "")).strip() for r in sales if str(r.get("存货编码", "")).strip()}))
print("gift:", Counter(str(r.get("是否赠品", "")).strip() for r in sales))
print("dates:", min(str(r.get("单据日期", "")) for r in sales), max(str(r.get("单据日期", "")) for r in sales))
print("amount:", round(sum(float(r.get("原币价税合计") or 0) for r in sales), 2))
print("qty units:", Counter(str(r.get("计量单位", "")).strip() for r in sales).most_common(8))
print("lines with no doc:", sum(1 for r in sales if not str(r.get("单据号", "")).strip()))
print("lines with no cust code:", sum(1 for r in sales if not str(r.get("客户编码", "")).strip()))
print("lines with no sku:", sum(1 for r in sales if not str(r.get("存货编码", "")).strip()))

kh, stock = rows_of(base + r"\现存量明细.xlsx", 8)
print("\nSTOCK rows:", len(stock), "distinct skus:", len({str(r.get("存货编码", "")).strip() for r in stock if str(r.get("存货编码", "")).strip()}))
print("qty sum:", round(sum(float(r.get("结存数量") or 0) for r in stock), 2))
