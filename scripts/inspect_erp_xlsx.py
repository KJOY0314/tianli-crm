"""Inspect ERP-exported workbooks used for CRM import design.

Usage: python inspect_erp_xlsx.py <workbook.xlsx> [<workbook2.xlsx> ...]
"""
import sys
from pathlib import Path
from openpyxl import load_workbook


def fmt(v):
    if v is None:
        return ""
    s = str(v).replace("\n", "\\n").strip()
    return s if len(s) <= 60 else s[:57] + "..."


def main(paths):
    for raw in paths:
        p = Path(raw)
        print("=" * 90)
        print(p.name, p.stat().st_size, "bytes")
        wb = load_workbook(p, data_only=True, read_only=False)
        print("sheets:", wb.sheetnames)
        for ws in wb.worksheets:
            print("-" * 80)
            print(f"[{ws.title}] rows={ws.max_row} cols={ws.max_column} state={ws.sheet_state}")
            print("merged:", [str(r) for r in ws.merged_cells.ranges][:12])
            for r in range(1, min(ws.max_row, 12) + 1):
                vals = [fmt(ws.cell(r, c).value) for c in range(1, min(ws.max_column, 18) + 1)]
                if any(vals):
                    print(f"r{r}: " + " | ".join(vals))
            print()


if __name__ == "__main__":
    main(sys.argv[1:])
