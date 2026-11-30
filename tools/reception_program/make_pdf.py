"""All-slides review PDF: one page per still (captured by capture.py), captioned with the cue number and label."""
import io, json, os, sys
import fitz
from PIL import Image, ImageDraw, ImageFont
stills, cuesjs, out = sys.argv[1:4]
cues = json.loads(open(cuesjs, encoding='utf-8').read().split('=', 1)[1].rsplit(';', 1)[0])
font = ImageFont.truetype(r'C:\Windows\Fonts\segoeui.ttf', 22)
doc = fitz.open()
for c in cues:
    steps = [0]
    if c['kind'] == 'lyrics':  # every stanza that was captured (capture.py takes the first; extra ones can be added)
        steps += sorted(int(f.rsplit('-', 1)[1][:-4]) for f in os.listdir(stills) if f.startswith(f"S{c['n']:02d}-"))
    for st in steps:
        fn = os.path.join(stills, f"S{c['n']:02d}{'-' + str(st) if st else ''}.png")
        im = Image.open(fn).convert('RGB').resize((1600, 900), Image.LANCZOS)
        page = Image.new('RGB', (1600, 960), (11, 9, 8))
        page.paste(im, (0, 60))
        cap = f"S{c['n']:02d} · {c['label']}" + (f' (lyrics slide {st})' if st else '')
        ImageDraw.Draw(page).text((24, 16), cap, font=font, fill=(216, 188, 130))
        buf = io.BytesIO(); page.save(buf, 'JPEG', quality=86)
        p = doc.new_page(width=1152, height=691.2)
        p.insert_image(p.rect, stream=buf.getvalue())
doc.save(out, deflate=True)
print(len(doc), 'pages ->', out)
