"""Builds the sample files. Harbour Cafe is made up. Needs openpyxl, python-docx, reportlab and LibreOffice."""
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
import docx
from docx.shared import Pt, RGBColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor

out = Path(__file__).resolve().parent.parent / "samples"
out.mkdir(exist_ok=True)

# 1. A quote. One line is mistyped, and the VAT was worked out on something else.
c = canvas.Canvas(str(out / "quote-harbour-cafe.pdf"), pagesize=A4, invariant=1)
c.setTitle("Quote for Harbour Cafe"); c.setAuthor("Old Port")
W, H = A4
ink, soft = HexColor("#1d2733"), HexColor("#66717e")
c.setFillColor(ink); c.setFont("Helvetica-Bold", 22); c.drawString(56, H - 84, "Quote")
c.setFont("Helvetica", 10); c.setFillColor(soft)
c.drawString(56, H - 104, "Old Port, for Harbour Cafe"); c.drawString(56, H - 119, "Quote 2027-014, valid until Friday, 30 January 2027")
y = H - 170
xs = [56, 330, 430, 539]
c.setFont("Helvetica-Bold", 9.5); c.setFillColor(ink)
c.drawString(xs[0], y, "Item"); c.drawRightString(xs[1], y, "Hours"); c.drawRightString(xs[2], y, "Rate (AED)"); c.drawRightString(xs[3], y, "Amount (AED)")
c.setStrokeColor(HexColor("#c9d0d8")); c.line(56, y - 8, 539, y - 8)
rows = [("Brand refresh", "24", "350.00", "8,400.00"), ("Website design", "36", "350.00", "12,600.00"), ("Website build", "48", "300.00", "14,400.00"), ("Menu photography", "12", "400.00", "4,800.00"), ("Launch campaign", "15", "480.00", "7,400.00")]
c.setFont("Helvetica", 10)
for i, r in enumerate(rows):
    yy = y - 28 - i * 24
    c.setFillColor(ink); c.drawString(xs[0], yy, r[0])
    for x, t in zip(xs[1:], r[1:]): c.drawRightString(x, yy, t)
c.line(56, y - 28 - 4 * 24 - 12, 539, y - 28 - 4 * 24 - 12)
for i, (a, b, bold) in enumerate([("Subtotal", "47,400.00", 0), ("VAT 5%", "2,730.00", 0), ("Total", "50,130.00", 1)]):
    yy = y - 28 - 5 * 24 - 8 - i * 22
    c.setFont("Helvetica-Bold" if bold else "Helvetica", 10); c.drawString(360, yy, a); c.drawRightString(xs[3], yy, b)
c.setFont("Helvetica", 10); c.setFillColor(soft)
c.drawString(56, y - 270, "Work starts on Monday, 11 January 2027. Half is due at the start: 50% of 50,130 = 25,065.")
c.save()

# 2. A budget. The total stops one row early, and one amount is text.
wb = Workbook(); ws = wb.active; ws.title = "Budget 2027"
head = ["Item", "Q1", "Q2", "Q3", "Q4", "Year"]
data = [("Rent", 24000, 24000, 24000, 24000), ("Staff", 61500, 63000, 63000, 66200), ("Coffee and food", 18400, 19750, 17900, 22300), ("Marketing", 6000, 4500, 4500, "9,000"), ("Repairs", 1200, 800, 2100, 950), ("Insurance", 3400, 0, 0, 0)]
ws.append(["Harbour Cafe, costs in AED"]); ws.append([]); ws.append(head)
for i, r in enumerate(data, 4): ws.append([*r, f"=SUM(B{i}:E{i})"])
ws.append(["Total", *[f"=SUM({k}4:{k}8)" for k in "BCDEF"]])
for cell in ws[3]: cell.font = Font(bold=True, color="FFFFFF"); cell.fill = PatternFill("solid", fgColor="1D2733")
for cell in ws[10]: cell.font = Font(bold=True)
ws["A1"].font = Font(bold=True, size=14)
for row in ws.iter_rows(min_row=4, max_row=10, min_col=2, max_col=6):
    for cell in row: cell.number_format = "#,##0"
ws["E7"].alignment = Alignment(horizontal="right")
ws.column_dimensions["A"].width = 22
wb.properties.creator = "Old Port"; wb.properties.title = "Harbour Cafe budget"
with tempfile.TemporaryDirectory() as tmp:  # LibreOffice works the formulas out, as Excel would
    wb.save(Path(tmp) / "budget-2027.xlsx")
    subprocess.run(["soffice", "--headless", "--convert-to", "xlsx", "--outdir", str(out), str(Path(tmp) / "budget-2027.xlsx")], check=True, capture_output=True)

# 3. A report, the way chatbots like to write them.
d = docx.Document()
st = d.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(11)
d.core_properties.author = "Old Port"; d.core_properties.comments = ""; d.core_properties.title = "Harbour Cafe, third quarter"; d.core_properties.created = d.core_properties.modified = datetime(2026, 10, 5)
h = d.add_heading("Harbour Cafe: third quarter", 0)
d.add_paragraph("Review meeting: Tuesday, 14 October 2026")
d.add_heading("What happened", 1)
d.add_paragraph("Online orders grew 12% from 1,350 in the second quarter to 1,480 in the third. Of the guests we asked, 156 of 240 (62%) said they would come back within a month. Conversion on the new menu page rose 5% from 20% to 25%.")
d.add_heading("Sales by branch", 1)
rows = [("Branch", "July", "August", "September", "Total"), ("Marina", "41,000", "42,500", "44,500", "128,000"), ("Creek", "30,000", "31,000", "29,000", "90,000"), ("Airport Road", "20,000", "21,000", "25,000", "66,000"), ("Total", "91,000", "94,500", "98,500", "248,000")]
t = d.add_table(rows=len(rows), cols=5); t.style = "Light Grid Accent 1"
for i, r in enumerate(rows):
    for j, v in enumerate(r): t.cell(i, j).text = v
d.add_heading("Where orders came from", 1)
d.add_paragraph("The mix was 45% walk-in, 30% delivery apps, 20% website and 10% phone.")
d.add_heading("Next steps", 1)
d.add_paragraph("There are four things to fix before winter:")
for s in ("Speed up the checkout on phones", "Add the Arabic menu", "Replace the photos that do not load"): d.add_paragraph(s, style="List Number")
d.save(out / "q3-report.docx")
