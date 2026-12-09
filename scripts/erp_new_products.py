from openpyxl import load_workbook
base = r"C:\Users\Administrator\Desktop\Harness\天津天立"
wb = load_workbook(base + r"\存货管理档案.xlsx", data_only=True)
ws = wb.active
hdr = [str(ws.cell(5, c).value or "").strip() for c in range(1, ws.max_column + 1)]
rows = []
for r in range(6, ws.max_row + 1):
    d = dict(zip(hdr, [ws.cell(r, c).value for c in range(1, ws.max_column + 1)]))
    if str(d.get("存货编码") or "").strip():
        rows.append(d)
db = {l.split("|")[0] for l in open(base + r"\crm-project\docs\db-products.tsv", encoding="utf-8") if "|" in l}
new = [d for d in rows if str(d["存货编码"]).strip() not in db]
print("new", len(new))
for d in new:
    print(d["存货编码"], d["存货名称"], d["主计量单位"], "price", d.get("参考售价"), "cost", d.get("参考成本"))
