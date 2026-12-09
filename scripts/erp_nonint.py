from openpyxl import load_workbook
base = r"C:\Users\Administrator\Desktop\Harness\天津天立"
wb = load_workbook(base + r"\销售明细.xlsx", data_only=True)
ws = wb.active
hdr = [str(ws.cell(6, c).value or "").strip() for c in range(1, ws.max_column + 1)]
rows = []
for r in range(7, ws.max_row + 1):
    d = dict(zip(hdr, [ws.cell(r, c).value for c in range(1, ws.max_column + 1)]))
    if str(d.get("单据号") or "").strip():
        rows.append(d)
non = [d for d in rows if abs(float(d.get("数量") or 0) - round(float(d.get("数量") or 0))) > 1e-9]
print("non-integer qty lines", len(non))
for d in non:
    print(d.get("单据号"), d.get("存货编码"), d.get("存货名称"), d.get("计量单位"), d.get("数量"), d.get("原币含税单价"), d.get("原币价税合计"))
