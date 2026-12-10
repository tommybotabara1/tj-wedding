"""
build_seat_board.py: the 24x24 Find Your Seat board, the VIP name list and the
seat-finder page the board's QR opens, all from the live Guest List sheet.

Read-only on the sheet. 3 VIP tables of 16 and round tables 1-10 of 10, as on
the Talisay Hall floor plan.

Usage: py tools/build_seat_board.py --main <main checkout> --out <folder> [--seats seats.json]
--seats: [[name, table], ...] in seat order, taken from the seating planner
artifact. It overrides the sheet's tables; "Waiting" = not seated, left off.
--seatnums: also print each guest's seat number in a small circle to the right
of the name, names listed in seat order (needs --seats); files get a
"-with-seat-numbers" suffix. Without it, names are listed A-Z.
Guests whose status is still TBC are included when they have a table, and listed.
Needs: pymupdf, segno, zxing-cpp, pillow, fonttools
"""
import argparse, io, json, re, sys, unicodedata
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--main", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--seats")
ap.add_argument("--seatnums", action="store_true")
a = ap.parse_args()
if a.seatnums and not a.seats: raise SystemExit("--seatnums needs --seats (seat order comes from the planner)")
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
tables, pax_total, tbc = {}, 0, []
for r in rows[1:]:
    g = lambda k: nfc(r[H[k]]) if H[k] < len(r) else ""
    t = g("Table Number")
    if g("Status") not in ("Attending", "TBC") or not t or t == "x":
        continue
    if g("Status") == "TBC": tbc.append(g("Name"))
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

def corner_roses(page, br=0.64, bl=0.95):
    """The template's bottom-right rose sprig, redrawn path by path: small in the
    bottom-right corner, and mirrored, larger, in the bottom-left corner. Both
    tucked into their corners so they block nothing."""
    tp = fitz.open(MAIN / "Final Wedding Print Files/Find Your Seat - PENDING/Find-Your-Seat-QR-Poster-18x24-Placeholder.pdf")[0]
    pw, ph = tp.rect.width, tp.rect.height
    W_, H_ = page.rect.width, page.rect.height
    for d in tp.get_drawings():
        r = d["rect"]
        if r.width > 500: continue                   # ground, gold rules, placeholder box
        if not (r.x0 > 800 and r.y0 > 900): continue
        for scale, f in ((br, lambda p: fitz.Point(W_ - (pw - p.x)*br, H_ - (ph - p.y)*br)),
                         (bl, lambda p: fitz.Point((pw - p.x)*bl, H_ - (ph - p.y)*bl))):
            draw_path(page, d, f, scale)

def draw_path(page, d, f, scale):
    """One vector path from the template, its points moved by f."""
    sh = page.new_shape()
    for it in d["items"]:
        if it[0] == "l": sh.draw_line(f(it[1]), f(it[2]))
        elif it[0] == "c": sh.draw_bezier(f(it[1]), f(it[2]), f(it[3]), f(it[4]))
        elif it[0] == "re": sh.draw_quad(fitz.Quad(f(it[1].tl), f(it[1].tr), f(it[1].bl), f(it[1].br)))
        elif it[0] == "qu": sh.draw_quad(fitz.Quad(*(f(q) for q in it[1])))
    sh.finish(fill=d.get("fill"), color=d.get("color"), width=(d.get("width") or 0)*scale,
              closePath=d.get("closePath", False), even_odd=d.get("even_odd", False),
              fill_opacity=d.get("fill_opacity") or 1, stroke_opacity=d.get("stroke_opacity") or 1,
              lineCap=max(d.get("lineCap") or (0,)), lineJoin=d.get("lineJoin") or 0)
    sh.commit()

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
lw = 200
if a.seatnums:      # final layout: no roses; the template's cream ground and double gold rule, monogram top left
    pg.draw_rect(pg.rect, color=None, fill=(0.99945, 0.98265, 0.95839), width=0)
    RULE = (0.627, 0.481, 0.177)
    pg.draw_rect(fitz.Rect(30, 30, W - 30, HT - 30), color=RULE, width=0.65)
    pg.draw_rect(fitz.Rect(34, 34, W - 34, HT - 34), color=RULE, width=0.25)
    lw = 252                                     # bigger monogram, alone in the top-left corner, clear of the VIP 1 heading
    pg.show_pdf_page(fitz.Rect(236 - lw/2, 40, 236 + lw/2, 40 + lw*logo.height/logo.width), mark, 0, clip=logo)
    corner_roses(pg)
else:
    pg.show_pdf_page(fitz.Rect(c0*s - 2, 0, W - (TW - c1)*s + 2, HT), base, 0, clip=fitz.Rect(c0, 0, c1, TH), keep_proportion=False)
    pg.show_pdf_page(fitz.Rect(0, 0, c0*s, HT), base, 0, clip=fitz.Rect(0, 0, c0, TH))
    pg.show_pdf_page(fitz.Rect(W - (TW - c1)*s, 0, W, HT), base, 0, clip=fitz.Rect(c1, 0, TW, TH))
    pg.show_pdf_page(fitz.Rect(1540 - lw/2, 62, 1540 + lw/2, 62 + lw*logo.height/logo.width), mark, 0, clip=logo)
centre(pg, "Find Your Seat", W/2, 166, 104, "script", GREEN)
centre(pg, "TOMMY & JEYAN  ·  DECEMBER 27, 2026", W/2, 228, 23, "semi", GREEN)
centre(pg, "Gallio Events Hall  ·  Talisay Hall, Aseana City, Parañaque", W/2, 258, 23, "semi", GREEN)
def floor_plan(page, x0, y0, width, height, roses=(1555, 1500)):
    """A simple seat key, not the venue layout: VIP 1-3 side by side on top,
    then the round tables in numbered rows of two (1 2 / 3 4 / ... / 9 10),
    every chair numbered as on the board and the seat page. Tables are as large
    as the box allows, keeping the bottom-right table clear of the corner roses."""
    import math
    hexc = lambda c: "#%02x%02x%02x" % tuple(round(v * 255) for v in c)
    Au = hexc(GOLD)
    GAP = 18                                      # clear space between tables, in points
    room = min(height, roses[1] - y0)             # the right-hand column must end above the roses
    g = min((room - 6 - 5*GAP) / (166.4 + 5*105), (width/2 - GAP) / 105)
    c = GAP
    vy = 3 + 83.2*g
    VIPS = {f"VIP {n}": (width*(2*n - 1)/6, vy) for n in (1, 2, 3)}
    top = 3 + 166.4*g + GAP + 52.5*g
    RNDS = {t: (width*(1 if t % 2 else 3)/4, top + ((t - 1)//2)*(105*g + GAP)) for t in range(1, 11)}
    seats_at = []
    for t, (x, y) in VIPS.items():
        seats_at += [(x + 21*g*(1 if i < 8 else -1), y + (-74.9 + (i if i < 8 else 15 - i)*21.4)*g, 8.3*g, i + 1, t) for i in range(16)]
    for t, (x, y) in RNDS.items():
        seats_at += [(x + 43*g*math.sin(i*math.pi/5), y - 43*g*math.cos(i*math.pi/5), 9.5*g, i + 1, str(t)) for i in range(10)]
    XL, XR, YT, YB = 0, width, 0, top + 4*(105*g + GAP) + 52.5*g + 3
    k = 1                                         # laid out directly in board points
    ox, oy = x0, y0
    VW = 10.5*g
    h = ""
    for t, (x, y) in VIPS.items():
        h += f'<rect fill="#f1e4c6" stroke="{Au}" stroke-width="2" x="{x-VW:.1f}" y="{y-86*g:.1f}" width="{2*VW:.1f}" height="{172*g:.1f}" rx="3"/>'
    for t, (x, y) in RNDS.items():
        h += f'<circle fill="#f1e4c6" stroke="{Au}" stroke-width="2" cx="{x}" cy="{y:.1f}" r="{31*g:.1f}"/>'
    h += "".join(f'<circle fill="#fffdf8" stroke="{Au}" stroke-width="1.4" cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}"/>'
                 for x, y, r, _, _ in seats_at)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{XL:.1f} {YT:.1f} {XR-XL:.1f} {YB-YT:.1f}" '
           f'width="{XR-XL:.1f}" height="{YB-YT:.1f}">{h}</svg>')
    img = fitz.open(stream=svg.encode(), filetype="svg"); pdf = fitz.open("pdf", img.convert_to_pdf())
    page.show_pdf_page(fitz.Rect(ox, oy, ox + (XR - XL)*k, oy + (YB - YT)*k), pdf, 0)
    B = lambda x, y: (ox + (x - XL)*k, oy + (y - YT)*k)
    def lab(s, x, y, size, color=INK):
        X, Yb = B(x, y); centre(page, s, X, Yb + size*0.32, size, "semi", color)
    for t, (x, y) in VIPS.items():               # VIP names read along the table, as on the seat page
        X, Yb = B(x, y); sz = 17
        tw = fitz.TextWriter(page.rect); w = F["semi"].text_length(t, sz)
        tw.append((X - w/2, Yb + sz*0.32), t, font=F["semi"], fontsize=sz)
        tw.write_text(page, color=INK, morph=(fitz.Point(X, Yb), fitz.Matrix(-90)))
    for t, (x, y) in RNDS.items(): lab(str(t), x, y, 28)
    for x, y, r, num, t in seats_at: lab(str(num), x, y, r * k * (8.5/8.3 if t.startswith("VIP") else 1), INK)
    print(f"floor plan: scale {k:.2f} pt/unit, tables x{g:.2f}, clearance {c} units, "
          f"{(XR-XL)*k:.0f} x {(YB-YT)*k:.0f} pt at ({ox:.0f}, {oy:.0f})")

if not a.seatnums:
    draw_qr(pg, W/2 - 108, 1392, 216)           # below the names; the corner roses need the sides
    centre(pg, "Scan to search your name", W/2, 1669, 23, "semi", GREEN)

SIZE, LEAD, smallest = 21.5, 24, 99
seatno = {(t, n): i for t in tables for i, n in enumerate(tables[t], 1)}
SR, SGAP = 8, 6                               # seat-number circle radius and gap after the name
def named_seat(n, num, x, y, maxw):
    """Name centred with a small gold circle holding the seat number to its right."""
    size, w = SIZE, F["semi"].text_length(n, SIZE)
    room = maxw - SGAP - 2*SR
    if w > room: size *= room / w; w = room
    x0 = x - (w + SGAP + 2*SR) / 2
    tw = fitz.TextWriter(pg.rect); tw.append((x0, y), n, font=F["semi"], fontsize=size); tw.write_text(pg, color=INK)
    cx, cy = x0 + w + SGAP + SR, y - 0.31*SIZE
    pg.draw_circle((cx, cy), SR, color=GOLD, width=1)
    centre(pg, str(num), cx, cy + 3.6 if num < 10 else cy + 3.2, 11.5 if num < 10 else 10, "semi", GREEN)
    return size
def block(t, x, y, colw):
    global smallest
    centre(pg, label(t), x, y, 31, "semi", GREEN)
    pg.draw_line((x - 39, y + 10), (x + 39, y + 10), color=GOLD, width=1)
    order = tables[t] if a.seatnums else sorted(tables[t], key=lambda n: n.removeprefix("Fr. ").casefold())
    for i, n in enumerate(order):                # seat order when numbers are shown, else A-Z
        yy = y + 35 + i*LEAD
        sz = named_seat(n, seatno[t, n], x, yy, colw - 14) if a.seatnums else centre(pg, n, x, yy, SIZE, "semi", INK, colw - 14)
        smallest = min(smallest, sz)
if len(nums) > 10: raise SystemExit("layout holds 10 round tables")
if a.seatnums:      # names on the left, packed to their widest name so the plan gets the most room
    need = lambda ts: max(F["semi"].text_length(n, SIZE) for t in ts for n in tables[t]) + SGAP + 2*SR + 16
    rows4 = [nums[i:i + 4] for i in range(0, len(nums), 4)]
    first = lambda r: 0 if len(r) == 4 else (4 - len(r)) // 2      # a short last row uses the middle columns
    colw = [need([r[c - first(r)] for r in rows4 if 0 <= c - first(r) < len(r)]) for c in range(4)]
    L, GAP = 44, 4                                   # each column already has 8 pt either side of its widest name
    R = L + sum(colw) + 3*GAP
    vw = (R - L) / 3
    for i, t in enumerate(vips): block(t, L + vw*(i + .5), 312, vw)
    colx = [L + sum(colw[:c]) + GAP*c + colw[c]/2 for c in range(4)]
    for ri, r in enumerate(rows4):                  # Tables 9, 10 sit under Tables 6/2 and 7/3
        for j, t in enumerate(r):
            c = first(r) + j; block(t, colx[c], 761 + 304*ri, colw[c])
    # QR top right, where the monogram used to be; the upright plan fills the column right of the names
    QS = 240
    draw_qr(pg, 1512 - QS/2, 80, QS)
    centre(pg, "Scan to search your name", 1512, 80 + QS + 56, 22, "semi", GREEN)
    px0 = R + 16                                     # plan fills the column: names' edge to the gold rule
    floor_plan(pg, px0, 404, 1684 - px0, 1680 - 404)  # under the QR caption, down to the bottom rule, clear of the roses
    print(f"names end at x {R:.0f}")
else:
    L, R = 62, W - 62
    for i, t in enumerate(vips): block(t, W/2 + (i - 1)*440, 312, 440)
    cw = (R - L) / 5
    for i, t in enumerate(nums): block(t, L + cw*(i % 5 + .5), 761 + 304*(i//5), cw)
SUF = "-with-seat-numbers" if a.seatnums else ""
board = OUT / f"Find-Your-Seat-24x24{SUF}.pdf"
doc.subset_fonts(); doc.save(board, garbage=4, deflate=True)
pm = pg.get_pixmap(dpi=300); jpg = OUT / f"Find-Your-Seat-24x24{SUF}-300dpi.jpg"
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
if tbc: print("ON THE BOARD BUT STILL TBC:", tbc)
