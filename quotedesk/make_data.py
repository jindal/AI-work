"""
make_data.py — generates the fabricated dataset for the "Kill the Quote Spreadsheet" demo.

Story: Sunrise Foods Pvt Ltd (fictional biscuit & snacks maker, Chakan plant, Pune) runs an
annual rate contract RFQ for corrugated packaging: 30 line items, ~Rs 4 crore.
Five vendors reply, each in a messy format that tests one set of edge cases.

Outputs
  data/buyer_data.json                      buyer's own records (item master + last year's prices + questionnaire)
  data/vendor_replies/1_shree_balaji_quote.xlsx   own Excel layout, inches, per 1,000 pcs, rows re-ordered
  data/vendor_replies/2_om_corrutech_quote.pdf    letterhead PDF, footnote discount, 27/30 lines, expired ISO cert
  data/vendor_replies/3_pacific_board_offer.docx  prose letter, USD, GST-inclusive, per MT / per hundred
  data/vendor_replies/4_ganesh_ratecard_photo.jpg angled phone photo, per 100 pcs, pen correction, smudge
  data/vendor_replies/5_sai_packers_email.txt     one-line email: per kg, "rest same as last year", freight extra

Run:  python3 make_data.py
"""
import json, math, random, os
from pathlib import Path

random.seed(7)
OUT = Path(__file__).parent / "data"
VR = OUT / "vendor_replies"
VR.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- 1. item master (30 lines)
# (id, group, description, ply, dims_mm, printed, uom, annual_qty)
G_SHIP, G_INNER, G_TRAY, G_PAD, G_ROLL = "Shipper box", "Inner carton", "Tray / partition", "Layer pad", "Roll / board"
ITEMS = [
    ("L01", G_SHIP, "5-ply RSC shipper, printed 1 colour", 5, (400, 300, 300), True, "box", 180000),
    ("L02", G_SHIP, "5-ply RSC shipper, printed 1 colour", 5, (450, 350, 250), True, "box", 150000),
    ("L03", G_SHIP, "5-ply RSC shipper, plain", 5, (500, 300, 350), False, "box", 90000),
    ("L04", G_SHIP, "5-ply RSC shipper, printed 1 colour", 5, (380, 280, 220), True, "box", 220000),
    ("L05", G_SHIP, "5-ply RSC shipper, plain", 5, (420, 320, 280), False, "box", 120000),
    ("L06", G_SHIP, "3-ply RSC shipper, printed 1 colour", 3, (350, 250, 200), True, "box", 260000),
    ("L07", G_SHIP, "3-ply RSC shipper, plain", 3, (300, 200, 200), False, "box", 200000),
    ("L08", G_SHIP, "7-ply RSC heavy-duty shipper, plain", 7, (600, 400, 400), False, "box", 30000),
    ("L09", G_SHIP, "7-ply RSC heavy-duty shipper, plain", 7, (550, 450, 400), False, "box", 25000),
    ("L10", G_SHIP, "7-ply RSC heavy-duty shipper, printed 1 colour", 7, (500, 400, 350), True, "box", 35000),
    ("L11", G_SHIP, "5-ply RSC export shipper, printed 2 colour", 5, (600, 400, 300), True, "box", 60000),
    ("L12", G_SHIP, "3-ply RSC shipper, printed 1 colour", 3, (320, 240, 180), True, "box", 240000),
    ("L13", G_INNER, "3-ply inner carton, printed 2 colour", 3, (200, 150, 100), True, "box", 600000),
    ("L14", G_INNER, "3-ply inner carton, plain", 3, (180, 120, 90), False, "box", 500000),
    ("L15", G_INNER, "3-ply inner carton, printed 2 colour", 3, (250, 180, 120), True, "box", 450000),
    ("L16", G_INNER, "3-ply inner carton, plain", 3, (160, 110, 80), False, "box", 550000),
    ("L17", G_INNER, "3-ply inner carton, printed 2 colour", 3, (220, 160, 110), True, "box", 400000),
    ("L18", G_INNER, "3-ply inner carton, plain", 3, (140, 100, 70), False, "box", 650000),
    ("L19", G_TRAY, "3-ply die-cut tray", 3, (380, 280, 60), False, "pc", 250000),
    ("L20", G_TRAY, "3-ply die-cut tray", 3, (300, 200, 50), False, "pc", 300000),
    ("L21", G_TRAY, "3-ply partition, 12-cell (fits L01)", 3, (390, 290, 280), False, "pc", 180000),
    ("L22", G_TRAY, "3-ply partition, 24-cell (fits L03)", 3, (490, 290, 330), False, "pc", 90000),
    ("L23", G_PAD, "5-ply pallet layer pad", 5, (1000, 1200, 0), False, "pc", 40000),
    ("L24", G_PAD, "3-ply pallet layer pad", 3, (1000, 1200, 0), False, "pc", 60000),
    ("L25", G_PAD, "5-ply pallet layer pad", 5, (800, 1200, 0), False, "pc", 50000),
    ("L26", G_PAD, "3-ply box pad", 3, (400, 300, 0), False, "pc", 300000),
    ("L27", G_ROLL, "2-ply corrugated roll, 1200 mm width", 2, (1200, 0, 0), False, "kg", 80000),
    ("L28", G_ROLL, "2-ply corrugated roll, 1000 mm width", 2, (1000, 0, 0), False, "kg", 60000),
    ("L29", G_ROLL, "3-ply corrugated board sheet 1000x1500", 3, (1000, 1500, 0), False, "kg", 70000),
    ("L30", G_ROLL, "5-ply corrugated board sheet 1200x1600", 5, (1200, 1600, 0), False, "kg", 50000),
]
PAPER = {2: ("120 GSM, 18 BF", 0.30), 3: ("150/120/150 GSM, 20 BF", 0.55),
         5: ("150/120/120/120/150 GSM, 22 BF", 0.85), 7: ("180/150/150/150/150/150/180 GSM, 24 BF", 1.20)}
RATE_PER_KG = {2: 38.0, 3: 40.0, 5: 43.0, 7: 46.0}   # fair delivered market rate, Rs/kg, ex-GST


def board_area_m2(group, dims):
    L, W, H = [d / 1000 for d in dims]
    if group in (G_SHIP, G_INNER):          # RSC blank: (2L+2W+glue flap) x (H+W)
        return (2 * L + 2 * W + 0.04) * (H + W)
    if group == G_TRAY:                     # partition: interlocking strips (trays handled separately below)
        return (L * H * 3 + W * H * 4) * 0.9
    if group == G_PAD:
        return L * W
    return None


QTY_SCALE = 0.55   # tunes the annual contract to ~Rs 4 crore
lines = []
for (lid, grp, desc, ply, dims, printed, uom, qty) in ITEMS:
    qty = int(round(qty * QTY_SCALE, -3))
    paper, kg_m2 = PAPER[ply]
    if grp == G_TRAY and "tray" in desc:
        L, W, H = [d / 1000 for d in dims]
        area = (L + 2 * H) * (W + 2 * H)
    else:
        area = board_area_m2(grp, dims)
    weight_g = round(area * kg_m2 * 1000) if area else None
    if uom == "kg":
        fair = RATE_PER_KG[ply]
        size = f"{dims[0]} mm width" if dims[1] == 0 else f"{dims[0]} x {dims[1]} mm"
    else:
        fair = weight_g / 1000 * RATE_PER_KG[ply] + (0.70 if printed else 0) + (0.35 if grp == G_TRAY else 0)
        size = f"{dims[0]} x {dims[1]}" + (f" x {dims[2]}" if dims[2] else "") + " mm"
    lines.append(dict(id=lid, group=grp, description=desc, ply=ply, size=size, dims_mm=dims,
                      paper=paper, printed=printed, approx_weight_g=weight_g, uom=uom,
                      annual_qty=qty, _fair=round(fair, 4)))

# last year: Sai Packers was incumbent on most lines, Balaji on the rest. Prices ~4% lower than today.
SAI_LY = {"L01","L02","L04","L05","L06","L07","L09","L12","L13","L14","L15","L16","L19","L20","L23","L24","L26","L27"}
for ln in lines:
    ln["last_year_vendor"] = "Sai Packers" if ln["id"] in SAI_LY else "Shree Balaji Packaging"
    ln["last_year_price_inr"] = round(ln["_fair"] * random.uniform(0.95, 0.97), 2)
    ln["last_year_basis"] = "delivered Chakan, ex-GST, per " + ln["uom"]

total_ly = sum(l["last_year_price_inr"] * l["annual_qty"] for l in lines)
print(f"Last-year annual value: Rs {total_ly/1e7:.2f} crore; tonnage ≈ "
      f"{sum((l['approx_weight_g'] or 1000)*l['annual_qty'] for l in lines)/1e6:,.0f} MT")

QUESTIONNAIRE = [
    dict(id="Q1", text="Do you hold a valid ISO 9001:2015 certificate? Attach a copy.", kind="yes_no_doc"),
    dict(id="Q2", text="Are inks and adhesives food-grade / FSSAI compliant?", kind="yes_no"),
    dict(id="Q3", text="Will you provide a BCT/ECT test report with every batch?", kind="yes_no"),
    dict(id="Q4", text="Monthly corrugation capacity (MT)?", kind="number"),
    dict(id="Q5", text="Standard lead time from PO (days)?", kind="number"),
    dict(id="Q6", text="Do you accept 60-day payment terms?", kind="yes_no"),
    dict(id="Q7", text="Customer rejection / defect rate last financial year (%)?", kind="number"),
    dict(id="Q8", text="Distance of manufacturing plant from Chakan (km)?", kind="number"),
]
QUALITY_RULE = "Cleared quality = valid (unexpired) ISO 9001 certificate AND test report with every batch AND defect rate <= 1%."

buyer = dict(
    company="Sunrise Foods Pvt Ltd", plant="Chakan, Pune (MIDC Phase II)", buyer="Rahul Deshmukh, Category Buyer – Packaging",
    category="Corrugated packaging", event="Annual rate contract FY 2027-28", currency="INR",
    item_master=[{k: v for k, v in l.items() if not k.startswith("_")} for l in lines],
    questionnaire=QUESTIONNAIRE, quality_rule=QUALITY_RULE,
    vendors_invited=["Shree Balaji Packaging", "Om Corrutech", "Pacific Board Solutions", "Ganesh Box Works", "Sai Packers"],
    standard_terms=dict(delivery="Delivered to Chakan plant", payment="60 days from GRN", validity="Till 31-Mar-2028",
                        gst="Quote ex-GST, show GST rate separately"),
)
(OUT / "buyer_data.json").write_text(json.dumps(buyer, indent=1, ensure_ascii=False))

L = {l["id"]: l for l in lines}
def q(lid, factor, spread=0.025):
    return L[lid]["_fair"] * factor * random.uniform(1 - spread, 1 + spread)

# ---------------------------------------------------------------- 2. Shree Balaji — own-format Excel
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

def inch(mm): return f"{mm/25.4:.1f}"
def balaji_name(l):
    d = l["dims_mm"]; ply = l["ply"]
    kind = {G_SHIP: "RSC Box", G_INNER: "Inner Box", G_TRAY: ("Die Cut Tray" if "tray" in l["description"] else "Partition " + ("12 Cell" if "12" in l["description"] else "24 Cell")),
            G_PAD: "Layer Pad", G_ROLL: ("Corr. Roll" if ply == 2 else "Corr. Board")}[l["group"]]
    if l["group"] == G_ROLL:
        sz = f'{inch(d[0])}" deckle' if d[1] == 0 else f'{inch(d[0])}" x {inch(d[1])}"'
    else:
        sz = " x ".join(inch(x) for x in d if x) + '"'
    pr = " (Printed)" if l["printed"] else ""
    return f"{ply} Ply {kind} {sz}{pr}"

wb = Workbook(); ws = wb.active; ws.title = "Quotation"
navy = PatternFill("solid", fgColor="1F3864"); gold = PatternFill("solid", fgColor="FFE699"); grey = PatternFill("solid", fgColor="F2F2F2")
thin = Side(style="thin", color="999999"); box = Border(left=thin, right=thin, top=thin, bottom=thin)
ws.merge_cells("A1:F1"); ws["A1"] = "SHREE BALAJI PACKAGING PVT. LTD."; ws["A1"].font = Font(size=18, bold=True, color="FFFFFF"); ws["A1"].fill = navy
ws.merge_cells("A2:F2"); ws["A2"] = "Plot 41, Sector 10, PCNTDA Bhosari, Pune 411026  |  GSTIN 27AABCS4412K1Z9  |  sales@shreebalajipack.in"; ws["A2"].font = Font(size=9, italic=True)
ws["A4"] = "Quotation No:"; ws["B4"] = "SBP/Q/2026-27/1142"; ws["D4"] = "Date:"; ws["E4"] = "26-Nov-2026"
ws["A5"] = "Kind Attn:"; ws["B5"] = "Mr. Rahul Deshmukh, Sunrise Foods Pvt Ltd, Chakan"
ws["A6"] = "Ref:"; ws["B6"] = "Your RFQ for annual corrugated requirement FY27-28"
for c in ("A4", "A5", "A6", "D4"): ws[c].font = Font(bold=True)
hdr = ["Sr.", "Description of Goods", "Board Specification", "UOM", "Rate (Rs.)", "Remarks"]
for i, h in enumerate(hdr, 1):
    c = ws.cell(row=8, column=i, value=h); c.font = Font(bold=True); c.fill = gold; c.border = box; c.alignment = Alignment(horizontal="center", wrap_text=True)
# Balaji groups rows by ply, not by buyer's order, and uses its own codes
order = sorted(lines, key=lambda l: (-l["ply"], l["group"], l["id"]))
r = 9; code = 0; section = None
for l in order:
    sec = f"{l['ply']} PLY ITEMS"
    if sec != section:
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=6)
        ws.cell(row=r, column=1, value=sec).font = Font(bold=True, color="1F3864"); ws.cell(row=r, column=1).fill = grey; r += 1; section = sec
    code += 1
    if l["uom"] == "kg":
        uom, rate = "Per Kg", round(q(l["id"], 1.03), 2)
    else:
        uom, rate = "Per 1000 Nos", round(q(l["id"], 1.03) * 1000, -1)
    vals = [f"SB-{code:02d}", balaji_name(l), l["paper"].replace("GSM", "gsm"), uom, rate, ""]
    for i, v in enumerate(vals, 1):
        c = ws.cell(row=r, column=i, value=v); c.border = box
    ws.cell(row=r, column=5).number_format = "#,##0.00"
    r += 1
r += 1
notes = ["Terms & Conditions:", "1. GST @ 18% extra as applicable.", "2. Rates are delivered to your Chakan plant (freight included).",
         "3. Payment: 45 days from date of invoice.", "4. Validity: till 31-Mar-2027, subject to kraft paper price variation beyond +/-5%.",
         "5. Delivery: 10 days from receipt of PO / schedule.", "For SHREE BALAJI PACKAGING PVT. LTD.  —  Authorised Signatory"]
for n in notes:
    ws.cell(row=r, column=1, value=n).font = Font(bold=n.endswith(":"), size=9); r += 1
ws.column_dimensions["A"].width = 8; ws.column_dimensions["B"].width = 44; ws.column_dimensions["C"].width = 34
ws.column_dimensions["D"].width = 14; ws.column_dimensions["E"].width = 13; ws.column_dimensions["F"].width = 12
ws2 = wb.create_sheet("Compliance")
rows = [("Point", "Our Response"),
        ("ISO 9001:2015", "Yes — Cert No. QMS/IN/44871, issued by TÜV India, valid till 30-Sep-2027 (copy on request)"),
        ("Food grade inks / adhesives", "Yes, water based inks, starch adhesive"),
        ("BCT / ECT test report", "Yes, with every batch"),
        ("Monthly capacity", "900 MT"),
        ("Lead time", "10 days"),
        ("Payment terms 60 days", "Not possible. Our standard is 45 days."),
        ("Rejection rate FY25-26", "0.6 %"),
        ("Plant distance from Chakan", "approx. 35 km (Bhosari)")]
for i, row in enumerate(rows, 1):
    for j, v in enumerate(row, 1):
        c = ws2.cell(row=i, column=j, value=v); c.border = box
        if i == 1: c.font = Font(bold=True); c.fill = gold
ws2.column_dimensions["A"].width = 30; ws2.column_dimensions["B"].width = 80
wb.save(VR / "1_shree_balaji_quote.xlsx")

# ---------------------------------------------------------------- 3. Om Corrutech — PDF, footnote discount, 27/30, expired cert
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

ss = getSampleStyleSheet()
small = ParagraphStyle("s", parent=ss["Normal"], fontSize=7.5, leading=9)
norm = ParagraphStyle("n", parent=ss["Normal"], fontSize=9, leading=11)

def om_letterhead(c, doc):
    c.saveState()
    c.setFillColor(colors.HexColor("#8B1A1A")); c.rect(0, A4[1] - 28 * mm, A4[0], 28 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white); c.setFont("Helvetica-Bold", 20); c.drawString(18 * mm, A4[1] - 15 * mm, "OM CORRUTECH")
    c.setFont("Helvetica", 8.5); c.drawString(18 * mm, A4[1] - 21 * mm, "Manufacturers of Corrugated Boxes & Sheets  |  Gat No. 212, Sinnar MIDC, Nashik 422113  |  GSTIN 27AAFFO2290C1ZR")
    c.setFillColor(colors.grey); c.setFont("Helvetica", 7); c.drawString(18 * mm, 10 * mm, "Om Corrutech · +91 253 255 0188 · quotes@omcorrutech.com")
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc.page}")
    c.restoreState()

doc = SimpleDocTemplate(str(VR / "2_om_corrutech_quote.pdf"), pagesize=A4, topMargin=36 * mm, bottomMargin=18 * mm, leftMargin=18 * mm, rightMargin=18 * mm)
story = [Paragraph("<b>QUOTATION</b> &nbsp; Ref: OC/SF/2026/389 &nbsp;&nbsp; Date: 28.11.2026", norm), Spacer(1, 4),
         Paragraph("To: The Purchase Dept., Sunrise Foods Pvt Ltd, Chakan, Pune. &nbsp; Kind Attn: Mr. Rahul Deshmukh", norm), Spacer(1, 4),
         Paragraph("Sub: Your enquiry for annual corrugated packaging requirement. We are pleased to quote our best rates as under:", norm), Spacer(1, 6)]
OM_REGRET = {"L08", "L22"}; OM_SILENT_SKIP = {"L28"}
data = [["Your\nItem", "Description", "Size", "Ply / Spec", "Rate (Rs.)", "Unit"]]
for l in lines:
    if l["id"] in OM_REGRET or l["id"] in OM_SILENT_SKIP: continue
    rate = round(q(l["id"], 1.00), 2)
    data.append([str(int(l["id"][1:])), l["description"].replace("RSC ", "").replace(", printed", " – printed"), l["size"], f"{l['ply']} ply, {l['paper'].split(',')[1].strip()}", f"{rate:,.2f}", {"box": "per box", "pc": "per pc", "kg": "per kg"}[l["uom"]] + ("*" if l["id"] == "L01" else "")])
t = Table(data, colWidths=[12 * mm, 62 * mm, 32 * mm, 26 * mm, 20 * mm, 18 * mm], repeatRows=1)
t.setStyle(TableStyle([("FONT", (0, 0), (-1, -1), "Helvetica", 7.5), ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 7.5),
                       ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F3E3E3")), ("GRID", (0, 0), (-1, -1), 0.3, colors.grey),
                       ("ALIGN", (4, 1), (4, -1), "RIGHT"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
story += [t, Spacer(1, 6),
          Paragraph("<b>Note:</b> Item Nos. 8 and 22 — we regret, presently not in our manufacturing range.", norm), Spacer(1, 4),
          Paragraph("<b>Terms:</b> Prices are exclusive of GST (18%). Freight inclusive up to your Chakan plant. Payment: 60 days accepted. "
                    "Delivery: 12 days from PO. Offer valid for 90 days.", norm), Spacer(1, 4),
          Paragraph("<b>Questionnaire:</b> ISO 9001 – Yes (certificate enclosed). Food-grade inks – Yes. BCT test report – Yes, every batch. "
                    "Capacity – 1,200 MT per month. Rejection rate last year – 0.8%. Plant distance from Chakan – approx. 210 km.", norm), Spacer(1, 10),
          Paragraph("Thanking you and assuring you of our best services, &nbsp; For OM CORRUTECH — (Sd/-) V. K. Patil, Partner", norm), Spacer(1, 14),
          Paragraph("* A special discount of 4% on total invoice value shall be extended provided the annual order value placed on us exceeds "
                    "Rs. 1,00,00,000/- (Rupees One Crore only). Discount not applicable on partial award below this value.", small),
          PageBreak()]
cert = Table([["CERTIFICATE OF REGISTRATION"], ["This is to certify that the Quality Management System of"], ["OM CORRUTECH"],
              ["Gat No. 212, Sinnar MIDC, Nashik 422113, Maharashtra, India"], ["has been assessed and found to conform to the requirements of"],
              ["ISO 9001:2015"], ["Scope: Manufacture and supply of corrugated boxes and sheets"],
              ["Certificate No: IQC-2209-QM-7731"], ["Original approval: 15 March 2022     Valid until: 14 March 2025"],
              ["Issued by: InterQual Certification Services Pvt Ltd (accredited)"]], colWidths=[160 * mm])
cert.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("FONT", (0, 0), (-1, -1), "Times-Roman", 11),
                          ("FONT", (0, 0), (0, 0), "Times-Bold", 18), ("FONT", (0, 2), (0, 2), "Times-Bold", 16), ("FONT", (0, 5), (0, 5), "Times-Bold", 20),
                          ("TOPPADDING", (0, 0), (-1, -1), 9), ("BOX", (0, 0), (-1, -1), 2, colors.HexColor("#1B4F72")),
                          ("INNERGRID", (0, 0), (-1, -1), 0, colors.white)]))
story += [Paragraph("<b>Enclosure: ISO certificate</b>", norm), Spacer(1, 8), cert]
doc.build(story, onFirstPage=om_letterhead, onLaterPages=om_letterhead)

# ---------------------------------------------------------------- 4. Pacific Board — prose Word letter, USD, GST-inclusive
from docx import Document
from docx.shared import Pt
FX = 84.5
def usd_incl(lid, factor=0.97):  # vendor's USD price incl 18% GST
    return q(lid, factor) * 1.18 / FX
d = Document()
st = d.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(11)
d.add_paragraph("PACIFIC BOARD SOLUTIONS LLP").runs[0].bold = True
d.add_paragraph("Survey No. 88, GIDC Phase 3, Vapi, Gujarat 396195 · exports@pacificboard.co")
d.add_paragraph("30 November 2026")
d.add_paragraph("To,\nMr. Rahul Deshmukh\nCategory Buyer – Packaging, Sunrise Foods Pvt Ltd, Chakan")
d.add_paragraph("Subject: Our offer against your RFQ for corrugated packaging (annual contract)")
d.add_paragraph("Dear Mr. Deshmukh,")
d.add_paragraph("Thank you for inviting us. As you may know, a large part of our business is export, so we maintain our price list in US dollars "
                "and request you to kindly convert at the prevailing rate on the date of invoice. All prices below are inclusive of GST at 18% "
                "and include freight on a CIF Chakan basis.")
def p_items(ids, unit="per piece"):
    parts = []
    for lid in ids:
        l = L[lid]; parts.append(f"item {int(lid[1:])} ({l['size']}) at USD {usd_incl(lid):.3f} {unit}")
    return ", ".join(parts[:-1]) + " and " + parts[-1]
d.add_paragraph("For the five-ply shipper cartons, we quote " + p_items(["L01", "L02", "L03", "L04", "L05", "L11"]) + ". "
                "Three-ply shippers are offered as follows: " + p_items(["L06", "L07", "L12"]) + ". For the heavy-duty seven-ply boxes, "
                + p_items(["L08", "L09", "L10"]) + ".")
d.add_paragraph("Inner cartons, being high-volume, carry our sharpest pricing: " + p_items(["L13", "L14", "L15", "L16", "L17", "L18"]) + ".")
part_txt = ", ".join(f"item {int(x[1:])} at USD {usd_incl(x)*100:.2f} per hundred pieces" for x in ["L21", "L22"])
d.add_paragraph("Die-cut trays: " + p_items(["L19", "L20"]) + ". Partitions are priced per hundred: " + part_txt + ". Layer pads: "
                + p_items(["L23", "L24", "L25", "L26"]) + ".")
d.add_paragraph("For reels and board, the 2-ply rolls are USD %.0f per MT for item 27 and USD %.0f per MT for item 28, while the board sheets are "
                "USD %.0f per MT for item 29 and USD %.0f per MT for item 30." % tuple(usd_incl(x) * 1000 for x in ["L27", "L28", "L29", "L30"]))
d.add_paragraph("On your questionnaire: we are ISO 9001:2015 certified (certificate PBS-QMS-1182, valid till June 2028), all our inks are "
                "water-based and food-safe, and every batch is shipped with its BCT and ECT test report. Our monthly capacity is about 2,500 MT. "
                "Standard lead time is 21 days because we plan production in weekly campaigns. We accept 60-day payment terms. Our rejection rate "
                "last year was 0.5%. Our plant is roughly 640 km from Chakan.")
d.add_paragraph("This offer is valid for 60 days. We look forward to a long association.")
d.add_paragraph("Warm regards,\nNeha Shah\nHead – Domestic Sales, Pacific Board Solutions LLP")
d.save(VR / "3_pacific_board_offer.docx")

# ---------------------------------------------------------------- 5. Ganesh — printed rate card, photographed at an angle
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = "/usr/share/fonts/truetype/dejavu/"
fB = ImageFont.truetype(F + "DejaVuSans-Bold.ttf", 34); fR = ImageFont.truetype(F + "DejaVuSans.ttf", 22)
fS = ImageFont.truetype(F + "DejaVuSansCondensed.ttf", 21); fH = ImageFont.truetype(F + "DejaVuSans-Oblique.ttf", 26)
W_, H_ = 1240, 1754
card = Image.new("RGB", (W_, H_), (250, 248, 240)); dr = ImageDraw.Draw(card)
dr.text((60, 50), "GANESH BOX WORKS", font=fB, fill=(20, 20, 20))
dr.text((60, 95), "Plot 7, Kharabwadi Road, Chakan 410501 · Mob 98220 41557", font=fS, fill=(40, 40, 40))
dr.text((60, 140), "RATE LIST for: Sunrise Foods Pvt Ltd (Chakan)          Date: 27/11/26", font=fR, fill=(20, 20, 20))
cols = [60, 120, 600, 880, 1100]
y = 190
dr.rectangle([50, y, 1190, y + 38], fill=(225, 225, 225))
for x, h in zip(cols, ["No", "Item", "Size (mm)", "Rate Rs", "Per"]): dr.text((x, y + 7), h, font=fR, fill=(0, 0, 0))
y += 44
GANESH_PER100 = {"L13", "L14", "L15", "L16", "L17", "L18", "L21", "L22"}
ganesh_rows = {}
for l in lines:
    lid = l["id"]
    if l["uom"] == "kg": rate, per = q(lid, 0.92), "Kg"
    elif lid in GANESH_PER100: rate, per = q(lid, 0.92) * 100, "100 Pc"
    else: rate, per = q(lid, 0.92), "Pc"
    ganesh_rows[lid] = (rate, per)
    short = l["description"].replace("RSC shipper", "box").replace(", printed 1 colour", " ptd").replace(", printed 2 colour", " ptd 2C").replace(", plain", "").replace("heavy-duty ", "").replace("corrugated ", "").split(" (fits")[0]
    dr.text((cols[0], y), str(int(lid[1:])), font=fS, fill=(30, 30, 30))
    dr.text((cols[1], y), short[:34], font=fS, fill=(30, 30, 30))
    dr.text((cols[2], y), l["size"].replace(" mm", ""), font=fS, fill=(30, 30, 30))
    dr.text((cols[3], y), f"{rate:,.2f}", font=fS, fill=(30, 30, 30))
    dr.text((cols[4], y), per, font=fS, fill=(30, 30, 30))
    if lid == "L06":   # pen correction: printed rate struck through, new rate written beside
        new = rate * 0.95; ganesh_rows[lid] = (new, per)
        dr.line([cols[3] - 4, y + 12, cols[3] + 95, y + 10], fill=(20, 40, 150), width=4)
        dr.text((cols[3] + 100, y - 4), f"{new:.2f}", font=fH, fill=(20, 40, 150))
    if lid == "L19":   # coffee-ring smudge over the rate
        sm = Image.new("L", (W_, H_), 0); sd = ImageDraw.Draw(sm)
        sd.ellipse([cols[3] - 30, y - 30, cols[3] + 120, y + 55], fill=150)
        sm = sm.filter(ImageFilter.GaussianBlur(14))
        card = Image.composite(Image.new("RGB", (W_, H_), (150, 120, 85)), card, sm); dr = ImageDraw.Draw(card)
    dr.line([50, y + 34, 1190, y + 34], fill=(200, 200, 200), width=1)
    y += 40
y += 20
for note in ["GST extra.  Ex-works Chakan (transport by party).", "Payment 30 days.  Lead time 5 days.",
             "ISO - under process.  Test report on request.", "Capacity 150 MT / month.  Rejection < 3%.", "— Prakash Kale"]:
    dr.text((70, y), note, font=fH, fill=(20, 40, 150)); y += 40
# photograph it: put on a table, perspective-skew, light gradient, slight blur
bg = Image.new("RGB", (1700, 2200), (120, 85, 55))
bgd = ImageDraw.Draw(bg)
for i in range(0, 2200, 9): bgd.line([0, i, 1700, i + random.randint(-6, 6)], fill=(110 + random.randint(-12, 12), 78, 50), width=4)
card_r = card.rotate(-1.5, expand=True, fillcolor=(0, 0, 0))
mask = Image.new("L", card.size, 255).rotate(-1.5, expand=True, fillcolor=0)
bg.paste(card_r, (150, 130), mask)
w, h = bg.size
coeffs = None
def find_coeffs(pa, pb):
    import numpy as np
    m = []
    for p1, p2 in zip(pa, pb):
        m.append([p1[0], p1[1], 1, 0, 0, 0, -p2[0] * p1[0], -p2[0] * p1[1]])
        m.append([0, 0, 0, p1[0], p1[1], 1, -p2[1] * p1[0], -p2[1] * p1[1]])
    A = np.array(m, dtype=float); B = np.array(pb).reshape(8)
    return np.linalg.solve(A, B).tolist()
coeffs = find_coeffs([(0, 0), (w, 0), (w, h), (0, h)], [(-40, 20), (w + 90, -20), (w - 10, h + 10), (60, h - 40)])
photo = bg.transform((w, h), Image.PERSPECTIVE, coeffs, Image.BICUBIC)
shade = Image.linear_gradient("L").resize((w, h)).rotate(35, expand=False)
photo = Image.composite(photo, Image.blend(photo, Image.new("RGB", (w, h), (30, 25, 20)), 0.45), shade.point(lambda v: 255 - v // 3))
photo = photo.filter(ImageFilter.GaussianBlur(1.1)).resize((1275, 1650))
photo.save(VR / "4_ganesh_ratecard_photo.jpg", quality=80)

# ---------------------------------------------------------------- 6. Sai Packers — one-line email
(VR / "5_sai_packers_email.txt").write_text(
"""From: Suresh Iyer <suresh.saipackers@gmail.com>
To: Rahul Deshmukh <rahul.d@sunrisefoods.in>
Date: Mon, 1 Dec 2026 21:47:12 +0530
Subject: Re: RFQ - Corrugated packaging annual contract FY27-28

Rahul ji,

₹42/kg for the 5-ply, 38 for the 3-ply, rest same as last year, freight extra.

Will send the questionnaire separately.

Regards,
Suresh
Sai Packers, Talegaon

Sent from my iPhone
""")

# answer key for our own sanity checks (NOT used by the app; the app must extract everything itself)
key = {l["id"]: dict(fair=round(l["_fair"], 2), ganesh=round(ganesh_rows[l["id"]][0], 2), ganesh_per=ganesh_rows[l["id"]][1]) for l in lines}
print("Files written to", VR)
