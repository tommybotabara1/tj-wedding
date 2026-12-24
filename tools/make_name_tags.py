"""Make a print-and-cut PDF of small swallowtail name tags (2 x 0.5 in).

    python tools/make_name_tags.py names.txt Montserrat_600SemiBold.ttf out.pdf [--paper a4] [--max-size 25]

names.txt has one name per line. Keep it out of git (use .tmp/): the repo is
public. Fonts: `npm pack @expo-google-fonts/great-vibes` (or montserrat). Print at 100% scale.
Needs reportlab and fonttools (pip). Leftover places on the last sheet are filled with blank spare tags.
"""
import argparse
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont as FontFile
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4, letter
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

W, H = 2 * inch, 0.5 * inch
NOTCH = 0.17 * inch                       # depth of the V cut
RADIUS = 0.06 * inch                      # rounded corners at the string end
HOLE_X, HOLE_R = 0.2 * inch, 0.0625 * inch  # 1/8 in punch
TEXT_L, TEXT_R = 0.38 * inch, W - NOTCH - 0.07 * inch
EDGE = 0.055 * inch                      # clear space between ink and the long cut lines
COLS, ROWS = 3, 11
GAP_X, GAP_Y = 0.25 * inch, 0.25 * inch
INK, CUT = HexColor("#1d1b19"), HexColor("#a8a29a")


def ink_box(font, name):
    """Real drawn bounds of a name in em units; script swashes pass the advance width."""
    glyphs, cmap, em = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
    x, boxes = 0, []
    for ch in name:
        if ord(ch) not in cmap:
            raise SystemExit(f"font has no {ch!r} (in {name})")
        g = cmap[ord(ch)]
        pen = BoundsPen(glyphs)
        glyphs[g].draw(pen)
        if pen.bounds:
            a, b, c, d = pen.bounds
            boxes.append((a + x, b, c + x, d))
        x += glyphs[g].width
    lo, hi = zip(*boxes), zip(*boxes)
    lo, hi = [min(v) for v in lo], [max(v) for v in hi]
    return lo[0] / em, lo[1] / em, hi[2] / em, hi[3] / em


def tag(c, x, y, name, size, box, base):
    c.setStrokeColor(CUT)
    c.setLineWidth(0.4)
    p = c.beginPath()
    p.moveTo(x + RADIUS, y)
    p.lineTo(x + W, y)
    p.lineTo(x + W - NOTCH, y + H / 2)
    p.lineTo(x + W, y + H)
    p.lineTo(x + RADIUS, y + H)
    p.arcTo(x, y + H - 2 * RADIUS, x + 2 * RADIUS, y + H, 90, 90)
    p.lineTo(x, y + RADIUS)
    p.arcTo(x, y, x + 2 * RADIUS, y + 2 * RADIUS, 180, 90)
    p.close()
    c.drawPath(p)
    c.circle(x + HOLE_X, y + H / 2, HOLE_R)
    if name:
        c.setFillColor(INK)
        c.setFont("Tag", size)
        # Same baseline on every tag; each name centred on its ink.
        c.drawString(x + (TEXT_L + TEXT_R) / 2 - size * (box[0] + box[2]) / 2, y + base, name)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("names", type=Path)
    ap.add_argument("font", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--paper", choices=["letter", "a4"], default="letter")
    ap.add_argument("--max-size", type=float, default=17, help="largest font size in pt (script fonts need about 25)")
    a = ap.parse_args()
    names = [n.strip() for n in a.names.read_text(encoding="utf-8").splitlines() if n.strip()]
    if not names:
        ap.error("no names in the file")
    pdfmetrics.registerFont(TTFont("Tag", str(a.font)))
    font = FontFile(a.font)
    boxes = {n: ink_box(font, n) for n in names}
    low, high = min(b[1] for b in boxes.values()), max(b[3] for b in boxes.values())
    widest = max(b[2] - b[0] for b in boxes.values())
    # One size for the whole set, so that every name clears the cut lines.
    size = min(a.max_size, (TEXT_R - TEXT_L) / widest, (H - 2 * EDGE) / (high - low))
    # Centre on the capitals (0.7 em), moved only if a tail or swash needs room.
    base = min(max(H / 2 - 0.35 * size, EDGE - low * size), H - EDGE - high * size)

    paper = {"letter": letter, "a4": A4}[a.paper]
    label = {"letter": "Letter (8.5 x 11 in)", "a4": "A4"}[a.paper]
    pw, ph = paper
    left = (pw - COLS * W - (COLS - 1) * GAP_X) / 2
    top = ph - (ph - ROWS * H - (ROWS - 1) * GAP_Y) / 2
    per = COLS * ROWS
    c = canvas.Canvas(str(a.out), pagesize=paper)
    c.setTitle("Name tags, 2 x 0.5 in")
    for start in range(0, len(names), per):
        page = names[start:start + per]
        page += [""] * (per - len(page))
        for i, name in enumerate(page):
            row, col = divmod(i, COLS)
            tag(c, left + col * (W + GAP_X), top - H - row * (H + GAP_Y), name, size, boxes.get(name), base)
        c.setFillColor(CUT)
        c.setFont("Helvetica", 7)
        c.drawCentredString(pw / 2, 0.55 * inch,
                            f"Print at 100% / Actual size on {label}. Each tag should measure 2 in x 0.5 in.")
        c.showPage()
    c.save()
    print(f"{len(names)} names, {size:.1f} pt, {a.out}")


if __name__ == "__main__":
    main()
