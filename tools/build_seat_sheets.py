"""Pictures that open on the seat page (docs/seat/): the actual reception program, and the
EL YOU lyrics sheet drawn with the program's own art (roses, frame, monogram, hearts, fonts).

Run again after docs/guest-files/reception-program.pdf or the lyrics in
docs/show-r8m3/lyrics.js change, then bump the ?v= on both links in docs/seat/index.html:
    py tools/build_seat_sheets.py
"""
import io, pathlib, re

import fitz
from PIL import Image

root = pathlib.Path(__file__).resolve().parents[1]; out = root/'docs/seat'
src = fitz.open(root/'docs/guest-files/reception-program.pdf')
W, H = src[0].rect.width, src[0].rect.height
def art():  # the program with its words removed
    d = fitz.open(root/'docs/guest-files/reception-program.pdf'); p = d[0]
    p.add_redact_annot(p.rect, fill=False); p.apply_redactions(images=0, graphics=0, text=0); return d
A = art()
F = {k: fitz.Font(fontfile=str(root/f'docs/show-r8m3/fonts/{v}.ttf')) for k,v in dict(sc='GreatVibes-Regular',li='CormorantGaramond-Light',rg='CormorantGaramond-Regular',sb='CormorantGaramond-SemiBold',it='CormorantGaramond-Italic').items()}
hexc = lambda n: ((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)
GREEN, HEAD, INK, GOLD = hexc(0x043923), hexc(0x163422), hexc(0x2b2824), hexc(0xa8873f)

lyr = (root/'docs/show-r8m3/lyrics.js').read_text(encoding='utf-8'); lyr = lyr[lyr.index('text: `')+7:lyr.rindex('`')]
st = []
for s in re.split(r'\n\s*\n', lyr.strip()):
    L = s.strip().split('\n'); st.append((re.sub(r' \(\d\)','',L[0][2:]) == 'Chorus', [re.sub(r'^[JTB]: ','',x).strip() for x in L[1:]]))
SZ, LEAD, GAP, X, IND = 25, 33, 25, 58, 20
def wrap(t, f):
    ws, rows, cur = t.split(), [], ''
    for w in ws:
        n = (cur+' '+w).strip()
        if cur and f.text_length(n, SZ) > W-2*X-(IND if rows else 0): rows.append(cur); cur = w
        else: cur = n
    rows.append(cur)
    if len(rows) == 2 and ' ' not in rows[1]:  # no single word left alone
        a = rows[0].split(); rows = [' '.join(a[:-2]), ' '.join(a[-2:]+[rows[1]])]
    return rows
top = 322; y = top; rowsout = []
for cho, L in st:
    f = F['sb' if cho else 'rg']
    for t in L:
        for i, r in enumerate(wrap(t, f)): rowsout.append((X+(IND if i else 0), y, r, cho)); y += LEAD
    y += GAP
PH = y - LEAD - GAP + 175
doc = fitz.open(); p = doc.new_page(width=W, height=PH)
p.draw_rect(p.rect, color=None, fill=hexc(0xfffbf4))
def strip(y0, y1, at, x0=0, x1=W): p.show_pdf_page(fitz.Rect(x0, at, x1, at+y1-y0), A, 0, clip=fitz.Rect(x0,y0,x1,y1))
strip(0, 100, 0); strip(H-80, H, PH-80); strip(135, 155, 262, 200, 395)
p.draw_rect(fitz.Rect(120,PH-81,W-120,PH-20), color=None, fill=hexc(0xfffbf4))
g = [d for d in src[0].get_drawings()[1:3]]
for d in g:
    for x in (d['rect'].x0, d['rect'].x1): p.draw_line((x,98),(x,PH-78), color=d['color'], width=d['width'])
def mid(t, f, s, yy, c, tr=0):
    w = f.text_length(t, s)+tr*(len(t)-1); xx = (W-w)/2; tw = fitz.TextWriter(p.rect)
    for chh in t: tw.append((xx,yy), chh, font=f, fontsize=s); xx += f.text_length(chh, s)+tr
    tw.write_text(p, color=c)
def line(t, f, s, x, yy, c):
    tw = fitz.TextWriter(p.rect); tw.append((x,yy), t, font=f, fontsize=s); tw.write_text(p, color=c)
mid('EL YOU', F['li'], 50, 134, GREEN, 7)
line('Soaring with TJ', F['sc'], 44, (W-F['sc'].text_length('Soaring with TJ',44))/2, 184, GREEN)
for i,t in enumerate(['Lyrics: Tommy & Jeyan','Music & Chords: Franco Emil B. de Dios & Janelle E. Bantuan']):
    line(t, F['it'], 19, (W-F['it'].text_length(t,19))/2, 219+i*25, INK)
for x,yy,t,cho in rowsout: line(t, F['sb' if cho else 'rg'], SZ, x, yy, HEAD if cho else INK)
tg = '#SoaringWithTJ   #ToMyJeyan'; line(tg, F['sc'], 24, (W-F['sc'].text_length(tg,24))/2, PH-62, GOLD)
# every word of the LED show's lyrics must be on the sheet
want = ' '.join(t for _, L in st for t in L).split(); got = ' '.join(t for *_, t, _ in rowsout).split()
assert want == got, 'the sheet and docs/show-r8m3/lyrics.js differ'
def save(page, width, name):
    k = width/page.rect.width
    im = Image.open(io.BytesIO(page.get_pixmap(matrix=fitz.Matrix(k,k)).tobytes('png'))).convert('RGB')
    im.save(out/name, quality=88, method=6); print(name, im.size, (out/name).stat().st_size//1024, 'KB')
save(src[0], 1860, 'program.webp'); save(p, 1190, 'el-you.webp')
