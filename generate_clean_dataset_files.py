import pandas as pd
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils.dataframe import dataframe_to_rows
from openpyxl.utils import get_column_letter

# 1. Read input dataset
df = pd.read_csv('PROJECT_DATASET.csv')

# 2. Create formatted Excel file (.xlsx)
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Sentinel AI Telemetry Data"

# Enable gridlines
ws.views.sheetView[0].showGridLines = True

# Styling definitions
header_fill = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
data_font = Font(name="Calibri", size=10)
thin_border = Border(
    left=Side(style='thin', color='D9D9D9'),
    right=Side(style='thin', color='D9D9D9'),
    top=Side(style='thin', color='D9D9D9'),
    bottom=Side(style='thin', color='D9D9D9')
)
alt_fill = PatternFill(start_color="F2F5F9", end_color="F2F5F9", fill_type="solid")

# Write rows
for r_idx, row in enumerate(dataframe_to_rows(df, index=False, header=True), 1):
    ws.append(row)
    for c_idx in range(1, len(row) + 1):
        cell = ws.cell(row=r_idx, column=c_idx)
        cell.border = thin_border
        if r_idx == 1:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        else:
            cell.font = data_font
            cell.alignment = Alignment(horizontal="right", vertical="center")
            if r_idx % 2 == 0:
                cell.fill = alt_fill

# Auto-adjust column widths with extra padding
for col in ws.columns:
    max_len = max(len(str(cell.value or '')) for cell in col)
    col_letter = get_column_letter(col[0].column)
    ws.column_dimensions[col_letter].width = max(max_len + 5, 15)

ws.row_dimensions[1].height = 26

wb.save('PROJECT_DATASET.xlsx')
print("Successfully generated PROJECT_DATASET.xlsx")

# 3. Create CSV with space after commas
with open('PROJECT_DATASET.csv', 'r') as infile:
    lines = infile.readlines()

with open('PROJECT_DATASET_SPACED.csv', 'w') as outfile:
    for line in lines:
        parts = line.strip().split(',')
        outfile.write(', '.join(parts) + '\n')

print("Successfully generated PROJECT_DATASET_SPACED.csv")

# 4. Create Tabular Text File (.txt) with wide column gaps
df.to_string('PROJECT_DATASET_TABULAR.txt', index=False)
print("Successfully generated PROJECT_DATASET_TABULAR.txt")
