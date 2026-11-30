"""Extract the TJ monogram (dove, heart trail, plane) from the printed reception
program and write docs/show-r8m3/logo.js for the LED-wall show.

The logo is vector art on the program's first page (no raster image), so the
show gets the exact same shapes as the print. Each part becomes its own <path>
so the show can animate it: the letters write in, the dove's wing tips flutter,
and the plane flies the heart loop, rests, takes off and comes round again.

usage: py tools/reception_program/build_logo.py [program.pdf]
  default program: <main checkout>/Final Wedding Print Files/Reception-Program-A4-Updated.pdf
"""
import json, re, sys
from pathlib import Path
import fitz  # PyMuPDF

REPO = Path(__file__).resolve().parents[2]
DEFAULT = Path(r'C:\Users\TJ\Documents\tj-wedding\Final Wedding Print Files\Reception-Program-A4-Updated.pdf')
pdf = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
OUT = REPO / 'docs' / 'show-r8m3' / 'logo.js'

X0, Y0, W, H = 268, 17, 60, 54.5          # logo box on the page (pt)
BOX = fitz.Rect(X0, Y0, X0 + W, Y0 + H)

def n(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.')

def subpaths(dr):
    """Return a list of 'M...' subpath strings in logo coordinates."""
    out, cur, pos = [], [], None
    def mv(p):
        nonlocal cur
        if cur: out.append(''.join(cur))
        cur = [f'M{n(p.x - X0)} {n(p.y - Y0)}']
    for it in dr['items']:
        op = it[0]
        if op == 'l':
            a, b = it[1], it[2]
            if pos is None or abs(pos.x - a.x) > .01 or abs(pos.y - a.y) > .01: mv(a)
            cur.append(f'L{n(b.x - X0)} {n(b.y - Y0)}'); pos = b
        elif op == 'c':
            a, c1, c2, b = it[1:5]
            if pos is None or abs(pos.x - a.x) > .01 or abs(pos.y - a.y) > .01: mv(a)
            cur.append(f'C{n(c1.x - X0)} {n(c1.y - Y0)} {n(c2.x - X0)} {n(c2.y - Y0)} {n(b.x - X0)} {n(b.y - Y0)}'); pos = b
        elif op == 're':
            r = it[1]
            if cur: out.append(''.join(cur)); cur = []
            out.append(f'M{n(r.x0 - X0)} {n(r.y0 - Y0)}h{n(r.width)}v{n(r.height)}h{n(-r.width)}z'); pos = None
        else:
            raise SystemExit(f'unexpected path op {op}')
    if cur: out.append(''.join(cur))
    return out

def bbox_x1(sp):
    xs = [float(v) for v in re.findall(r'-?\d+(?:\.\d+)?', sp)[0::2]]
    return max(xs)

doc = fitz.open(pdf)
page = doc[0]
parts = [d for d in page.get_drawings() if d['type'] == 'f' and BOX.contains(d['rect'])]
if len(parts) != 9:
    raise SystemExit(f'expected 9 logo shapes in {BOX}, found {len(parts)}: the program layout changed?')
parts.sort(key=lambda d: (round(d['rect'].x0, 1), round(d['rect'].y0, 1)))

def colour(d): return tuple(round(c * 255) for c in d['fill'])
GOLD = (180, 130, 76)
shapes = {}
golds = [d for d in parts if colour(d) == GOLD]
pinks = [d for d in parts if colour(d) == (216, 159, 137)]
green = [d for d in parts if colour(d) not in (GOLD, (216, 159, 137))]
assert len(golds) == 6 and len(pinks) == 2 and len(green) == 1, [colour(d) for d in parts]
plane = max(golds, key=lambda d: d['rect'].x0)                  # far right
tj = max(golds, key=lambda d: d['rect'].height)                 # tallest
swoosh = max((d for d in golds if d is not tj), key=lambda d: d['rect'].width)
rest = [d for d in golds if d not in (plane, tj, swoosh)]       # dove + two wing tips
dove = max(rest, key=lambda d: d['rect'].width * d['rect'].height)
wings = sorted((d for d in rest if d is not dove), key=lambda d: d['rect'].y0)

def d_of(dr): return ''.join(subpaths(dr))
# the plane's dotted contrail is part of its shape in the print; it belongs to the trail here
plane_sp = subpaths(plane)
contrail = [sp for sp in plane_sp if bbox_x1(sp) < 52.6]
body = [sp for sp in plane_sp if sp not in contrail]
shapes = {
    'tj': d_of(tj), 'swoosh': d_of(swoosh), 'dove': d_of(dove),
    'w1': d_of(wings[0]), 'w2': d_of(wings[1]),
    'leaf': d_of(green[0]),
    'trail': ''.join(subpaths(pinks[0]) + subpaths(pinks[1]) + contrail),
    'plane': ''.join(body),
}
rules = {k: 'evenodd' for k in shapes}

# The flight: from the swoosh's end, up the tail into the heart, round both
# lobes, back down, along the long trail and up the contrail to the plane's
# resting spot. Hand-traced over the print (logo units).
FLIGHT = ('M42.4 12C43.1 11.7 43.7 11.4 44.3 11C45.2 10.3 45.9 9.3 46.4 8.3'
          'C47.3 7.2 47.8 6 47.3 5.3C46.8 4.8 46.2 5.6 46.1 6.8'
          'C45.9 5.6 45.1 5.3 44.6 5.9C44 6.6 44.9 7.7 46.4 8.3'
          'C45.9 9.3 45.2 10.3 44.3 11C46 10.3 48 9.6 49.8 8.6L54.6 4.7')
PLANE_C = (54.6, 4.7)      # resting centre of the plane body
# Pen strokes that "write" the letters: each is a centre line traced over the
# print, drawn as a thick stroke inside a mask, in calligraphy order. (path, width)
PENS = [
    ('M11.3 22.6C7 21.8 3 20 2.6 16.5C2.3 13 6 10.4 10.5 9.7C15 9 20 9.8 25 11.2'
     'C30 12.5 36 13.4 40 12.6C42 12.2 43.5 11.4 44.6 10.6', 2.4),            # 1 swoosh + T crossbar
    ('M25.2 12.4C24.4 17 23.4 23 22.8 28C22 33 19.4 37.6 15.4 39.6', 2.9),     # 2 T stem
    ('M12.4 28.6C10.6 29.6 9.6 31.4 10.2 33.2C11 34.4 13.4 34 15.6 33C19.6 31 25 26.6 29.6 23.4'
     'C31.4 22.2 33 21.4 34.5 20.6C36.5 19.4 39.5 18.8 42 19.7M35 20.2C34 20.8 33.5 21.6 33.3 22.5'
     'C32.8 28 31.6 36 30.4 42C29.6 46 28.4 49.4 25.6 51.4C23 53 19 52.8 16.4 51.4'
     'C14 50 13.4 47.5 14 45.2C14.6 42.6 17 40.4 20 39.2C22.2 38.4 24.4 38.2 26.2 38.6', 3.5),  # 3 J
]
PLANE_DEG = 40             # turns the print's plane (nose up-right) to face +x

js = f'''/* TJ monogram from the printed reception program (vector art, page 1).
 * Generated by tools/reception_program/build_logo.py: do not edit by hand.
 * TJLogo() returns fresh markup (unique ids, so two slides can show it at once):
 *   <div class="logo"> soft glow (static, blurred) + faint ghost (static) + the animated monogram.
 * The two static layers never change, so the browser paints them once; the ghost keeps the
 * monogram on screen between loops, so the pen always traces over it instead of a blank wall. */
(function () {{
  const P = {json.dumps(shapes, separators=(',', ':'))};
  const FLIGHT = {json.dumps(FLIGHT)};
  const PENS = {json.dumps(PENS)};
  let k = 0;
  // static copy of the letters and dove (not the plane or its trail: only the real plane flies)
  const still = cls => '<svg class="' + cls + '" viewBox="0 0 {W} {H}" aria-hidden="true">' +
    ['swoosh', 'tj', 'dove', 'w1', 'w2', 'leaf'].map(id => '<path fill-rule="evenodd" d="' + P[id] + '"/>').join('') + '</svg>';
  window.TJLogo = function () {{
    const u = 'lg' + (++k);
    const p = id => '<path class="lg-' + id + '" fill-rule="evenodd" d="' + P[id] + '"/>';
    return '<div class="logo" role="img" aria-label="Tommy and Jeyan monogram">' + still('logo-glow') + still('logo-ghost') +
      '<svg class="logo-anim" viewBox="0 0 {W} {H}" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="' + u + 'g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="18" y2="56">' +
          '<stop offset="0" stop-color="#f6e2b4"/><stop offset=".45" stop-color="#e0b97e"/><stop offset="1" stop-color="#b98549"/></linearGradient>' +
        '<linearGradient id="' + u + 's" x1="0" x2="1"><stop offset="0" stop-color="#fff6dc" stop-opacity="0"/><stop offset=".5" stop-color="#fff6dc" stop-opacity=".85"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></linearGradient>' +
        '<mask id="' + u + 'm" maskUnits="userSpaceOnUse" x="-2" y="-2" width="64" height="60">' +
          PENS.map((q, i) => '<path class="lg-pen lg-pen' + (i + 1) + '" d="' + q[0] + '" pathLength="1" fill="none" stroke="#fff" stroke-width="' + q[1] + '" stroke-linecap="round" stroke-linejoin="round"/>').join('') +
          '<rect class="lg-full" x="-2" y="-2" width="64" height="60" fill="#fff"/></mask>' +
        '<mask id="' + u + 'h" maskUnits="userSpaceOnUse" x="-2" y="-2" width="64" height="60">' +
          PENS.map((q, i) => '<path class="lg-glint lg-halo lg-gl' + (i + 1) + '" d="' + q[0] + '" pathLength="1" fill="none" stroke="#666" stroke-width="' + q[1] + '"/>' +
            '<path class="lg-glint lg-core lg-gl' + (i + 1) + '" d="' + q[0] + '" pathLength="1" fill="none" stroke="#fff" stroke-width="' + q[1] + '"/>').join('') + '</mask>' +
        '<mask id="' + u + 't" maskUnits="userSpaceOnUse" x="-2" y="-2" width="64" height="60">' +
          '<path class="lg-draw" d="' + FLIGHT + '" pathLength="1" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path class="lg-erase" d="' + FLIGHT + '" pathLength="1" fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></mask>' +
        '<clipPath id="' + u + 'c"><path d="' + P.tj + '"/><path d="' + P.swoosh + '"/><path d="' + P.dove + '"/></clipPath>' +
      '</defs>' +
      '<g class="lg-art" fill="url(#' + u + 'g)">' +
        '<g mask="url(#' + u + 'm)">' + p('swoosh') + p('tj') + '</g>' +
        '<g class="lg-hi" mask="url(#' + u + 'h)" fill="#fff3d2"><path fill-rule="evenodd" d="' + P.swoosh + '"/><path fill-rule="evenodd" d="' + P.tj + '"/></g>' +
        '<g class="lg-dovein"><g class="lg-dove">' + p('dove') + p('w1') + p('w2') + '<path class="lg-leaf" fill="#b4b98a" fill-rule="evenodd" d="' + P.leaf + '"/></g></g>' +
        '<g clip-path="url(#' + u + 'c)"><g transform="rotate(18)"><rect class="lg-shine" x="-24" y="-20" width="12" height="96" fill="url(#' + u + 's)"/></g></g>' +
        '<path class="lg-trail" fill="#eab3a0" fill-rule="evenodd" mask="url(#' + u + 't)" d="' + P.trail + '"/>' +
        '<g class="lg-fly" style="offset-path:path(\\'' + FLIGHT + '\\')"><g transform="rotate({PLANE_DEG}) translate({-PLANE_C[0]} {-PLANE_C[1]})">' + p('plane') + '</g></g>' +
      '</g></svg></div>';
  }};
}})();
'''
OUT.write_text(js, encoding='utf-8')
print(f'{OUT} ({OUT.stat().st_size // 1024} KB) from {pdf.name}')
