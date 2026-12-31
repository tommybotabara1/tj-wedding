"""Make the web copies for tomyjeyan.com/album from the Wedding Studio library.

Reads studio/private/studio.sqlite (read-only). Writes to .tmp/album/media/ (deployed by workers/album):
  p/<id>.jpg   2048 px long edge, for viewing and downloading (no EXIF/GPS)
  t/<id>.jpg   480 px long edge, for the grid
  docs/album/album.json   photos in time order with their part of the day, plus the guest name index

Which photos: wedding-day photos (assets.taken set) that are not removed and not passed over.
A camera original with a supplier edit (private/supplier-pairs.json) is replaced by the edit.
Find your photos: named, not hidden people; faces with skip=0. Faces found on a raw count for its edit.
Videos are not exported here yet (Tommy picks them later).

Usage: py tools/album_export.py [--limit N] [--workers N]
Safe to re-run: existing files of the same source are skipped.
"""
import argparse, json, sqlite3, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'studio' / 'private'
OUT = ROOT / '.tmp' / 'album' / 'media'
sys.path.insert(0, str(ROOT / 'studio'))

PARTS = [('ready', 'Getting ready', '00:00'), ('gown', 'Jeyan in her gown', '12:00'), ('processional', 'Church arrival and processional', '12:48'),
         ('mass', 'Mass and wedding rites', '13:43'), ('pictorial', 'Church pictorial and exit', '14:57'), ('gallio', 'Vows and photos at Gallio', '15:45'),
         ('entrance', 'Grand entrance and first dances', '17:48'), ('tables', 'Table photos with the couple', '18:42'), ('toasts', 'Toasts, cake, tosses, Dance of Blessings', '19:30'),
         ('messages', 'Messages and tributes', '20:40'), ('party', 'After party', '21:40')]
DAY = (2026, 12, 27)


def part_of(taken):
    lt = time.localtime(taken)
    hm = f'{lt.tm_hour:02d}:{lt.tm_min:02d}' if (lt.tm_year, lt.tm_mon, lt.tm_mday) == DAY else '23:59'
    key = PARTS[0][0]
    for k, _, start in PARTS:
        if hm >= start: key = k
    return key


def make(job):
    from PIL import Image, ImageOps
    aid, path, stamp = job
    big, small = OUT / 'p' / f'{aid}.jpg', OUT / 't' / f'{aid}.jpg'
    if big.exists() and small.exists():
        with Image.open(big) as im: return aid, im.size
    with Image.open(path) as im:
        im.draft('RGB', (2400, 2400))
        im = ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((2048, 2048), Image.LANCZOS)
        im.save(big, 'JPEG', quality=82, optimize=True, progressive=True)
        size = im.size
        im.thumbnail((480, 480), Image.LANCZOS)
        im.save(small, 'JPEG', quality=72, optimize=True, progressive=True)
    return aid, size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=12)
    a = ap.parse_args()
    (OUT / 'p').mkdir(parents=True, exist_ok=True); (OUT / 't').mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(f'file:{DATA / "studio.sqlite"}?mode=ro', uri=True)
    pairs = {int(k): int(v) for k, v in json.loads((DATA / 'supplier-pairs.json').read_text(encoding='utf-8')).items()}
    to_edit = {raw: exp for exp, raw in pairs.items()}
    rows = c.execute("select id,path,stamp,taken,name from assets where removed=0 and kind='photo' and taken is not null and pick!=-1 "
                     "and lower(name) not like '%.nef' and lower(name) not like '%.png' order by taken,id").fetchall()
    keep = [r for r in rows if r[0] not in to_edit]  # the edit row stands in for its raw
    if a.limit: keep = keep[:a.limit]
    print(f'{len(keep):,} photos', flush=True)
    sizes, done, t0 = {}, 0, time.time()
    with ProcessPoolExecutor(a.workers) as ex:
        for aid, size in ex.map(make, [(r[0], r[1], r[2]) for r in keep], chunksize=4):
            sizes[aid] = size; done += 1
            if done % 250 == 0: print(f'{done:,}/{len(keep):,}  {time.time() - t0:.0f}s', flush=True)
    photos = [{'i': r[0], 'p': part_of(r[3]), 't': r[3], 'w': sizes[r[0]][0], 'h': sizes[r[0]][1]} for r in keep]
    shown = {p['i'] for p in photos}
    people = {}
    for pid, name, asset in c.execute("select p.id,p.name,f.asset from faces f join people p on p.id=f.person "
                                      "where f.skip=0 and p.hidden=0 and trim(p.name)!=''"):
        asset = to_edit.get(asset, asset)
        if asset in shown: people.setdefault((pid, name.strip()), set()).add(asset)
    order = {p['i']: n for n, p in enumerate(photos)}
    guests = sorted(({'n': name, 'a': sorted(ids, key=order.get)} for (pid, name), ids in people.items() if ids), key=lambda g: g['n'].lower())
    data = {'parts': [{'k': k, 'n': n, 's': s} for k, n, s in PARTS], 'photos': photos, 'guests': guests, 'videos': []}
    (ROOT / 'docs' / 'album' / 'album.json').write_text(json.dumps(data, separators=(',', ':')), encoding='utf-8')
    # Static-asset headers: the page on tomyjeyan.com draws these photos into a canvas for the looks, so it needs CORS.
    (OUT / '_headers').write_text('/*\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=31536000, immutable\n', encoding='utf-8')
    print(f'Done: {len(photos):,} photos, {len(guests)} guests, {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
