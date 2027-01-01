"""Make the Our suppliers section of tomyjeyan.com/album from the supplier photo folders.

Reads outputs/Supplier-photos-2026-12-31/<supplier>/[<section>/]NN_<source>_<id>.jpg (the edited set Tommy chose).
Writes p/<id>.jpg (2048 px) and t/<id>.jpg (480 px) next to the album's own media, and docs/album/suppliers.json.
Ids start at 900000 so they never meet the studio's ids. Folders named "TO CHECK..." stay out.
Media is cached for a year: if a photo's edit changes, give it a new id.

Usage: py tools/album_suppliers.py [--src DIR] [--media DIR] [--json FILE]
"""
import argparse, hashlib, json, re, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
# folder number: (link name, name shown, what they did, cover file)
WHO = {
    '01': ('jv-cruz', 'JV Cruz', 'Host', 'onedrive_1766'),
    '02': ('ibarras', 'Casa Ibarra', 'Catering, LED wall, bridal car, cake and bar', 'official_2137'),
    '03': ('tropical-bloom', 'Tropical Blooms Florist', 'Styling, flowers, dance floor, lights and sound', 'official_5123'),
    '04': ('albert-cifra', 'Albert Cifra', 'DJ', 'official_3049'),
    '05': ('alceeo', 'ALCEEO', 'Photo and video', 'official_1954'),
    '06': ('coordinators', 'Alore Event Management', 'On-the-day coordination', 'official_8087'),
    '07': ('yang-ella-bridal', 'Yang Ella Bridal', "Jeyan's gown", 'official_6526'),
    '08': ('rp-collection', 'R&P Collection', "Tommy's suit, veil and sleeves, entourage", 'official_170'),
    '09': ('fr-carlo', 'Fr. Carlo del Rosario', 'Officiating priest', 'official_292'),
    '10': ('memory-station', 'The Memory Station', 'Photobooth and selfie mirror', 'official_310'),
    '11': ('brewery-station', 'The Brewery Station', 'Coffee cart', 'official_2152'),
    '12': ('hershey-trixie', 'Hershey Gonzales', 'Hair and makeup', 'official_929'),
    '13': ('church', 'Shrine of St. Thérèse and Little Way FS', 'Church and church flowers', 'official_281'),
    '14': ('gallio', 'Gallio Events Hall', 'Venue', 'official_8177'),
    '15': ('rings', 'QT Gift Shop, Ongpin', 'Gold wedding bands', 'official_106'),
    '16': ('printing', 'EV Printing and Rico', 'Program, name cards and prenup posters', 'official_2155'),
}
# Order on the page (Tommy, Jan 2027): church first, coordinators last.
ORDER = ['church', 'fr-carlo', 'gallio', 'tropical-bloom', 'alceeo', 'hershey-trixie', 'jv-cruz', 'memory-station', 'brewery-station',
         'ibarras', 'albert-cifra', 'yang-ella-bridal', 'rp-collection', 'rings', 'printing', 'coordinators']
# Photos in a supplier's folder that are not their work: the engagement ring on its own is not from the Ongpin jeweller.
SKIP = {('rings', 'official_849')}
# Photos shown as a crop of just the supplier's work (the gold bands, without the engagement ring): x0, y0, x1, y1 as fractions.
# Crops get ids 990000 + the studio id and live next to suppliers.json (docs/album/p and t), not with the album's media.
CROP = {('rings', 'official_106'): (.443, .42, 1, .975), ('rings', 'official_850'): (.352, .0, 1, .53),
        ('rings', 'official_854'): (.555, .522, 1, .905), ('rings', 'official_855'): (.497, .25, 1, .664)}
# The bridal car's plate number is blurred on the website copies: x0, y0, x1, y1 as fractions of the photo.
BLUR = {'video-still_9134_1': (.415, .77, .535, .855), 'video-still_9139_4': (.71, .665, .835, .805)}


def number(src, n):
    if src == 'video-still': a, s = n.split('_'); return 1000000 + int(a) * 10 + int(s)
    return {'official': 900000, 'onedrive': 910000, 'photobooth': 920000, 'guest': 930000}[src] + int(n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', type=Path, default=ROOT / 'outputs' / 'Supplier-photos-2026-12-31')
    ap.add_argument('--media', type=Path, default=ROOT / '.tmp' / 'album' / 'media')
    ap.add_argument('--json', type=Path, default=ROOT / 'docs' / 'album' / 'suppliers.json')
    ap.add_argument('--fresh', action='store_true', help='remake copies that already exist')
    a = ap.parse_args(); t0 = time.time()
    for d in 'pt':
        for r in (a.media, a.json.parent): (r / d).mkdir(parents=True, exist_ok=True)
    seen, jobs, out = {}, {}, []
    for top in sorted(p for p in a.src.iterdir() if p.is_dir()):
        slug, name, role, cover = WHO[top.name[:2]]
        s = {'k': slug, 'n': name, 'r': role, 'c': 0, 'g': []}
        for d in [top] + sorted(p for p in top.iterdir() if p.is_dir()):
            if d.name.upper().startswith('TO CHECK'): continue
            ids = []
            for f in sorted(d.glob('*.jpg')):
                src, n = re.match(r'\d+_([a-z-]+)_(.+)\.jpg$', f.name).groups()
                if (slug, f'{src}_{n}') in SKIP: continue
                crop = CROP.get((slug, f'{src}_{n}'))
                if crop:
                    i = 990000 + int(n); jobs[i] = (f, None, crop); ids.append(i)
                    if f'{src}_{n}' == cover: s['c'] = i
                    continue
                i = number(src, n); h = hashlib.md5(f.read_bytes()).hexdigest()
                if seen.setdefault(i, h) != h: i += 50000; assert seen.setdefault(i, h) == h, f
                jobs[i] = (f, BLUR.get(f'{src}_{n}'), None); ids.append(i)
                if f'{src}_{n}' == cover: s['c'] = i
            if ids: s['g'].append({'n': '' if d == top else re.sub(r'^\d+ ', '', d.name), 'a': ids})
        if len(s['g']) == 1: s['g'][0]['n'] = ''
        assert s['c'], f'no cover for {name}'
        out.append(s)
    out.sort(key=lambda s: ORDER.index(s['k']))

    def make(kv):
        i, (f, box, crop) = kv
        root = a.json.parent if crop else a.media
        big, small = root / 'p' / f'{i}.jpg', root / 't' / f'{i}.jpg'
        if not a.fresh and big.exists() and small.exists() and small.stat().st_mtime > f.stat().st_mtime: return
        with Image.open(f) as im:
            im = im.convert('RGB')
            if crop:
                W, H = im.size; im = im.crop([round(v * (W if n % 2 == 0 else H)) for n, v in enumerate(crop)])
                k = 1600 / max(im.size)
                if k > 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
            im.thumbnail((2048, 2048), Image.LANCZOS)
            if box:
                W, H = im.size; b = [round(v * (W if n % 2 == 0 else H)) for n, v in enumerate(box)]
                im.paste(im.crop(b).filter(ImageFilter.GaussianBlur((b[3] - b[1]) / 3)), b)
            im.save(big, 'JPEG', quality=82, optimize=True, progressive=True)
            im.thumbnail((480, 480), Image.LANCZOS)
            im.save(small, 'JPEG', quality=72, optimize=True, progressive=True)
    with ThreadPoolExecutor(8) as ex: list(ex.map(make, jobs.items()))
    a.json.write_text(json.dumps({'suppliers': out}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    print(f'{len(out)} suppliers, {len(jobs)} photos, {sum(len(g["a"]) for s in out for g in s["g"])} places, {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
