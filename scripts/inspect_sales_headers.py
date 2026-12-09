import sys
from openpyxl import load_workbook

p = sys.argv[1]
wb = load_workbook(p, data_only=True)
ws = wb.active
hdr = [ws.cell(6, c).value for c in range(1, ws.max_column + 1)]
for i, h in enumerate(hdr, 1):
    print(f"{i}\t{h}")
print("\n--- sample row 7 ---")
for i, h in enumerate(hdr, 1):
    print(f"{i}\t{h}\t{ws.cell(7, i).value!r}")
print("\nrows", ws.max_row, "cols", ws.max_column)
