"""
build_seat_board.py: the 24x24 Find Your Seat board, the VIP name list and the
seat-finder page the board's QR opens, all from the live Guest List sheet.

Read-only on the sheet. 3 VIP tables of 16 and round tables 1-10 of 10, as on
the Talisay Hall floor plan.

Usage: py tools/build_seat_board.py --main <main checkout> --out <folder> [--seats seats.json]
--seats: [[name, table], ...] in seat order, taken from the seating planner
artifact. It overrides the sheet's tables; "Waiting" = not seated, left off.
Needs: pymupdf, segno, zxing-cpp, pillow, fonttools
"""
import argparse, io, json, re, sys, unicodedata
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--main", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--seats")
a = ap.parse_args()
MAIN, OUT, ROOT = Path(a.main), Path(a.out), Path(__file__).resolve().parent.parent
sys.path.insert(0, str(MAIN / "tools"))
import fitz, segno, zxingcpp, gws
from PIL import Image
from fontTools.ttLib import TTFont

URL = "https://tomyjeyan.com/seat/"
VIP_CAP, CAP = 16, 10
nfc = lambda s: unicodedata.normalize("NFC", str(s)).strip()

# ---- guests -------------------------------------------------------------
rows = gws._sheets_service().spreadsheets().values().get(
    spreadsheetId=gws.FILE_ID, range="'Guest List'!A1:N400").execute()["values"]
H = {nfc(h): i for i, h in enumerate(rows[0])}
tables, pax_total = {}, 0
for r in rows[1:]:
    g = lambda k: nfc(r[H[k]]) if H[k] < len(r) else ""
    t = g("Table Number")
    if g("Status") != "Attending" or not t or t == "x":
        continue
    name = g("Name")
    show = re.sub(r"\s*\(full name TBA\)", "", name)
    if g("Mr/Ms") == "Fr.":
        show = "Fr. " + show
    people = [show] + ([g("Plus-one name")] if g("Plus-one name") else [])
    pax = int(g("Pax") or 1)
    if pax != len(people):
        raise SystemExit(f"{name}: pax {pax} but {len(people)} name(s)")
    pax_total += pax
    tables.setdefault(t, []).extend(people)
if a.seats:
    seats = [(nfc(n), t) for n, t in json.loads(Path(a.seats).read_text("utf-8"))]
    diff = {n for n, _ in seats} ^ {n for p in tables.values() for n in p}
    if diff or len(seats) != pax_total: raise SystemExit(f"planner and sheet list different people: {diff}")
    tables = {}
    for n, t in seats: tables.setdefault(t, []).append(n)
    print("NOT SEATED, left off:", tables.pop("Waiting", []))
vips = sorted(t for t in tables if t.startswith("VIP"))
nums = sorted((t for t in tables if not t.startswith("VIP")), key=int)
for t, p in tables.items():
    if len(p) > (VIP_CAP if t in vips else CAP):
        raise SystemExit(f"{t} is over capacity: {len(p)}")
label = lambda t: t if t in vips else f"Table {t}"

# ---- drawing helpers ----------------------------------------------------
FD = ROOT / "docs" / "show-r8m3" / "fonts"
def lining(path):
    """Font bytes with lining digits: the default old-style "11" reads as "II"."""
    t = TTFont(path); sub = {}
    for fr in t["GSUB"].table.FeatureList.FeatureRecord if "GSUB" in t else []:
        if fr.FeatureTag == "lnum":
            for li in fr.Feature.LookupListIndex:
                for st in t["GSUB"].table.LookupList.Lookup[li].SubTable:
                    sub.update(getattr(getattr(st, "ExtSubTable", st), "mapping", {}))
    for c in t["cmap"].tables:
        for d in range(48, 58):
            if c.cmap.get(d) in sub: c.cmap[d] = sub[c.cmap[d]]
    if "Cormorant" in path.name and not sub: raise SystemExit("no lining digits in " + path.name)
    b = io.BytesIO(); t.save(b); return b.getvalue()
F = {k: fitz.Font(fontbuffer=lining(FD / f"{v}.ttf")) for k, v in {
    "script": "GreatVibes-Regular", "reg": "CormorantGaramond-Regular",
    "semi": "CormorantGaramond-SemiBold"}.items()}
GREEN, INK, GOLD = (0, .23, .13), (.16, .15, .13), (.72, .58, .33)

def centre(page, text, x, y, size, font="semi", color=INK, maxw=None):
    w = F[font].text_length(text, size)
    if maxw and w > maxw:
        size *= maxw / w; w = maxw
    tw = fitz.TextWriter(page.rect); tw.append((x - w / 2, y), text, font=F[font], fontsize=size)
    tw.write_text(page, color=color)
    return size

# ---- QR -----------------------------------------------------------------
qr = segno.make(URL, error="q", micro=False)
def draw_qr(page, x, y, size):
    m = [list(row) for row in qr.matrix]; n = len(m); u = size / n
    page.draw_rect(fitz.Rect(x - 4*u, y - 4*u, x + size + 4*u, y + size + 4*u), color=GOLD, fill=(1, 1, 1), width=1)
    sh = page.new_shape()
    for j, row in enumerate(m):
        for i, v in enumerate(row):
            if v: sh.draw_rect(fitz.Rect(x + i*u, y + j*u, x + (i+1)*u + .05, y + (j+1)*u + .05))
    sh.finish(fill=INK, color=None, width=0); sh.commit()

# ---- board (24x24 in) ---------------------------------------------------
src = fitz.open(MAIN / "Final Wedding Print Files/Find Your Seat - PENDING/Find-Your-Seat-QR-Poster-18x24-Placeholder.pdf")
TW, TH = src[0].rect.width, src[0].rect.height
k = TW / 720                                  # template measured on a 720-wide preview
base = fitz.open(); base.insert_pdf(src)
base[0].add_redact_annot(fitz.Rect(205*k, 60*k, 515*k, 850*k), fill=False)
base[0].apply_redactions(graphics=1)          # only art wholly inside the box goes
mark = fitz.open(); mark.insert_pdf(src)      # monogram source without the placeholder wording
mark[0].add_redact_annot(mark[0].rect, fill=False)
mark[0].apply_redactions(images=0, graphics=0)
logo = fitz.Rect(285*k, 68*k, 435*k, 203*k)
W = HT = 1728
s = HT / TH
doc = fitz.open(); pg = doc.new_page(width=W, height=HT)
# The 18x24 frame cut down the middle: corners keep their shape, only the plain
# centre strip (two straight border lines) stretches to make it square.
c0, c1 = .45*TW, .55*TW
pg.show_pdf_page(fitz.Rect(c0*s - 2, 0, W - (TW - c1)*s + 2, HT), base, 0, clip=fitz.Rect(c0, 0, c1, TH), keep_proportion=False)
pg.show_pdf_page(fitz.Rect(0, 0, c0*s, HT), base, 0, clip=fitz.Rect(0, 0, c0, TH))
pg.show_pdf_page(fitz.Rect(W - (TW - c1)*s, 0, W, HT), base, 0, clip=fitz.Rect(c1, 0, TW, TH))
lw = 200; pg.show_pdf_page(fitz.Rect(1540 - lw/2, 62, 1540 + lw/2, 62 + lw*logo.height/logo.width), mark, 0, clip=logo)
centre(pg, "Find Your Seat", W/2, 166, 104, "script", GREEN)
centre(pg, "TOMMY & JEYAN  ·  DECEMBER 27, 2026", W/2, 228, 23, "semi", GREEN)
centre(pg, "Gallio Events Hall  ·  Talisay Hall, Aseana City, Parañaque", W/2, 258, 23, "semi", GREEN)
draw_qr(pg, W/2 - 108, 1392, 216)           # below the names; the corner roses need the sides
centre(pg, "Scan to search your name", W/2, 1669, 23, "semi", GREEN)

SIZE, LEAD, smallest = 21.5, 24, 99
def block(t, x, y, colw):
    global smallest
    centre(pg, label(t), x, y, 31, "semi", GREEN)
    pg.draw_line((x - 39, y + 10), (x + 39, y + 10), color=GOLD, width=1)
    for i, n in enumerate(sorted(tables[t], key=lambda n: n.removeprefix("Fr. ").casefold())):
        smallest = min(smallest, centre(pg, n, x, y + 35 + i*LEAD, SIZE, "semi", INK, colw - 14))
if len(nums) > 10: raise SystemExit("layout holds 10 round tables")
L, R = 62, W - 62
for i, t in enumerate(vips): block(t, W/2 + (i - 1)*440, 312, 440)
cw = (R - L) / 5
for i, t in enumerate(nums): block(t, L + cw*(i % 5 + .5), 761 + 304*(i//5), cw)
board = OUT / "Find-Your-Seat-24x24.pdf"
doc.subset_fonts(); doc.save(board, garbage=4, deflate=True)
pm = pg.get_pixmap(dpi=300); jpg = OUT / "Find-Your-Seat-24x24-300dpi.jpg"
im = Image.frombytes("RGB", (pm.width, pm.height), pm.samples); im.save(jpg, quality=93, dpi=(300, 300))
got = [b.text for b in zxingcpp.read_barcodes(im.resize((im.width//3, im.height//3)))]
if got != [URL]: raise SystemExit(f"QR check failed: {got}")

# ---- VIP names (A4), couples side by side --------------------------------
v = fitz.open(); p = v.new_page(width=842, height=595)
centre(p, "VIP Tables", 421, 70, 44, "script", GREEN)
centre(p, "Tommy & Jeyan  ·  3 tables of 16  ·  couples listed together", 421, 94, 14, "semi", GREEN)
for c, t in enumerate(vips):
    x = 42 + c*256
    centre(p, f"{t}  ({len(tables[t])})", x + 123, 134, 21, "semi", GREEN)
    for i in range(VIP_CAP):
        n = tables[t][i] if i < len(tables[t]) else "(open seat)"
        tw = fitz.TextWriter(p.rect); tw.append((x, 164 + i*25), f"{i+1}.", font=F["semi"], fontsize=15)
        tw.append((x + 24, 164 + i*25), n, font=F["semi"], fontsize=15); tw.write_text(p, color=INK if i < len(tables[t]) else GOLD)
v.subset_fonts(); v.save(OUT / "VIP-Tables-Names.pdf", garbage=4, deflate=True)

# ---- page data ----------------------------------------------------------
f = ROOT / "docs/seat/index.html"
data = sorted([n, label(t), i] for t in tables for i, n in enumerate(tables[t], 1))
if f.exists() and a.seats:  # seat numbers need the planner's seat order
    page = re.sub(r"(/\*seats:start\*/).*?(/\*seats:end\*/)",
                  lambda m: m[1] + json.dumps(data, ensure_ascii=False) + m[2], f.read_text("utf-8"), flags=re.S)
    f.write_text(page, "utf-8", newline="\n")
sys.stdout.reconfigure(encoding="utf-8")
print({label(t): len(tables[t]) for t in vips + nums})
print("names", len(data), "pax", pax_total, "smallest pt", round(smallest, 1), "QR", got)
