"""Make the web copies for tomyjeyan.com/album from the Wedding Studio library.

Reads studio/private/studio.sqlite (read-only). Writes to .tmp/album/media/ (deployed by workers/album):
  p/<id>.jpg   2048 px long edge, for viewing and downloading (no EXIF/GPS)
  t/<id>.jpg   480 px long edge, for the grid
  docs/album/album.json   photos in time order with their part of the day, plus the guest name index

Which photos: wedding-day photos (assets.taken set) that are not removed and not passed over.
A camera original with a supplier edit (private/supplier-pairs.json) is replaced by the edit.
Find your photos: named, not hidden people; faces with skip=0. Faces found on a raw count for its edit.
Two sets that did not come from the photographers (added by tools/album_add_sets.py, Jan 2 2027):
  Francis Valencia's photos sit in their part of the day with c='francis' (the page credits him and gives him his own button);
  the photo booth's photos and 4-second clips are a part of their own, after the day (v/<id>.mp4 + v/<id>.jpg for the clips).
Neither gets Photographer look settings: Francis's are edited already and the booth has studio light.
The photographers' videos are not exported here yet (Tommy picks them later).

Usage: py tools/album_export.py [--limit N] [--workers N]
Safe to re-run: existing files of the same source are skipped.
"""
import argparse, json, shutil, sqlite3, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# The library and the web copies live in the main checkout only; album.json is written to the checkout this runs from.
HOME = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
DATA = HOME / 'studio' / 'private'
OUT = HOME / '.tmp' / 'album' / 'media'
SETS = {'Francis-Valencia-2026-12-27': 'francis', 'Photobooth-2026-12-27': 'booth'}  # source folder -> set

PARTS = [('ready', 'Getting ready', '00:00'), ('gown', 'Jeyan in her gown', '12:00'), ('processional', 'Church arrival and processional', '12:48'),
         ('mass', 'Mass and wedding rites', '13:43'), ('pictorial', 'Church pictorial and exit', '14:57'), ('gallio', 'Vows and photos at Gallio', '15:45'),
         ('entrance', 'Grand entrance and first dances', '17:48'), ('tables', 'Table photos with the couple', '18:42'), ('toasts', 'Toasts, cake, tosses, Dance of Blessings', '19:30'),
         ('messages', 'Messages and tributes', '20:40'), ('party', 'After party', '21:40')]
BOOTH = {'k': 'booth', 'n': 'Photo booth', 's': ''}
DAY = (2026, 12, 27)


def part_of(taken):
    lt = time.localtime(taken)
    hm = f'{lt.tm_hour:02d}:{lt.tm_min:02d}' if (lt.tm_year, lt.tm_mon, lt.tm_mday) == DAY else '23:59'
    key = PARTS[0][0]
    for k, _, start in PARTS:
        if hm >= start: key = k
    return key


def make_clip(job):
    aid, path = job
    clip, still = OUT / 'v' / f'{aid}.mp4', OUT / 'v' / f'{aid}.jpg'
    if not clip.exists(): shutil.copyfile(path, clip)
    if not still.exists():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '1', '-i', path, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', str(still)], check=True)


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


# The Photographer look: fitted Dec 31 2026 on the 258 camera/edit pairs (photographer's edits vs raws).
# Their edits put faces at about 61% brightness (from about 37%), clean the yellow cast out of whites,
# and lift everything else with the faces. Per photo we store [gamma, R, G, B white-balance gains, black point];
# the page applies them (album.js photographerLook). Supplier edits themselves get no settings: they are already edited.
FACE_TARGET = .62
MEDIAN_FIT = (-0.914, 1.842, 0.014)   # median brightness -> where the photographers put it, for photos without faces


def look_settings(job):
    import numpy as np
    from PIL import Image
    aid, boxes = job
    with Image.open(OUT / 't' / f'{aid}.jpg') as im: a = np.asarray(im.convert('RGB'), dtype=np.float32) / 255
    luma = lambda x: 0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2]
    L = luma(a); mx = a.max(-1); mn = a.min(-1)
    m = (L > np.percentile(L, 70)) & ((mx - mn) < .18) & (mx < .98)
    if m.sum() < 200: m = L >= np.percentile(L, 80)
    if m.sum() < 50: g = np.ones(3)
    else:
        mean = a[m].mean(0); g = 1 + (mean.mean() / np.maximum(mean, 1e-3) - 1) * .75
        if g.max() > 1.25: g = g / g.max()
    w = np.clip(a * g, 0, 1); H, W = w.shape[:2]; vals = []
    for x, y, bw, bh in boxes:  # face boxes: x and width are fractions of the width, y and height of the height
        x0, y0, x1, y1 = max(0, int(x * W)), max(0, int(y * H)), min(W, int((x + bw) * W)), min(H, int((y + bh) * H))
        if x1 - x0 > 3 and y1 - y0 > 3: vals.append(float(np.median(luma(w[y0:y1, x0:x1]))))
    if vals: cur, target = float(np.median(vals)), FACE_TARGET
    else: cur = float(np.median(luma(w))); target = float(np.polyval(MEDIAN_FIT, cur))
    target = min(.9, max(.05, target))
    gam = min(1.6, max(.35, float(np.log(target) / np.log(min(.97, max(.03, cur))))))
    lo = float(np.percentile(luma(np.power(w, gam)), 1))
    return aid, [round(gam, 3), *[round(float(v), 3) for v in g], round(lo, 3)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=12)
    a = ap.parse_args()
    (OUT / 'p').mkdir(parents=True, exist_ok=True); (OUT / 't').mkdir(parents=True, exist_ok=True)
    (OUT / 'v').mkdir(exist_ok=True)
    c = sqlite3.connect(f'file:{DATA / "studio.sqlite"}?mode=ro', uri=True)
    pairs = {int(k): int(v) for k, v in json.loads((DATA / 'supplier-pairs.json').read_text(encoding='utf-8')).items()}
    to_edit = {raw: exp for exp, raw in pairs.items()}
    sets = {i: SETS[Path(src).name] for i, src in c.execute('select id,source from assets') if Path(src).name in SETS}
    rows = [r for r in c.execute("select id,path,stamp,taken,name from assets where removed=0 and kind='photo' and taken is not null and pick!=-1 "
                                 "and lower(name) not like '%.nef' order by taken,id") if r[0] in sets or not r[4].lower().endswith('.png')]
    clips = [r for r in c.execute("select id,path,taken from assets where removed=0 and kind='video' and pick!=-1 order by taken,id") if sets.get(r[0]) == 'booth']
    for r in clips: make_clip(r[:2])
    keep = [r for r in rows if r[0] not in to_edit]  # the edit row stands in for its raw
    if a.limit: keep = keep[:a.limit]
    print(f'{len(keep):,} photos', flush=True)
    sizes, done, t0 = {}, 0, time.time()
    with ProcessPoolExecutor(a.workers) as ex:
        for aid, size in ex.map(make, [(r[0], r[1], r[2]) for r in keep], chunksize=4):
            sizes[aid] = size; done += 1
            if done % 250 == 0: print(f'{done:,}/{len(keep):,}  {time.time() - t0:.0f}s', flush=True)
    photos = [{'i': r[0], 'p': 'booth' if sets.get(r[0]) == 'booth' else part_of(r[3]), 't': r[3], 'w': sizes[r[0]][0], 'h': sizes[r[0]][1],
               **({'c': 'francis'} if sets.get(r[0]) == 'francis' else {})} for r in keep]
    photos.sort(key=lambda p: p['p'] == 'booth')  # the booth comes after the day
    faces = {}
    for asset, x, y, bw, bh in c.execute('select asset,x,y,w,h from faces'): faces.setdefault(asset, []).append((x, y, bw, bh))
    jobs = [(p['i'], faces.get(p['i'], [])) for p in photos if p['i'] not in pairs and p['i'] not in sets]
    with ProcessPoolExecutor(a.workers) as ex:
        looks = dict(ex.map(look_settings, jobs, chunksize=16))
    for p in photos:
        if p['i'] in looks: p['k'] = looks[p['i']]
    print(f'Photographer look settings for {len(looks):,} photos', flush=True)
    shown = {p['i'] for p in photos}
    people = {}
    for pid, name, asset in c.execute("select p.id,p.name,f.asset from faces f join people p on p.id=f.person "
                                      "where f.skip=0 and p.hidden=0 and trim(p.name)!=''"):
        asset = to_edit.get(asset, asset)
        if asset in shown: people.setdefault((pid, name.strip()), set()).add(asset)
    order = {p['i']: n for n, p in enumerate(photos)}
    guests = sorted(({'n': name, 'a': sorted(ids, key=order.get)} for (pid, name), ids in people.items() if ids), key=lambda g: g['n'].lower())
    data = {'parts': [{'k': k, 'n': n, 's': s} for k, n, s in PARTS] + [BOOTH], 'photos': photos, 'guests': guests,
            'videos': [{'i': r[0], 'p': 'booth', 't': r[2]} for r in clips]}
    (ROOT / 'docs' / 'album' / 'album.json').write_text(json.dumps(data, separators=(',', ':')), encoding='utf-8')
    # Static-asset headers: the page on tomyjeyan.com draws these photos into a canvas for the looks, so it needs CORS.
    (OUT / '_headers').write_text('/*\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=31536000, immutable\n', encoding='utf-8')
    print(f'Done: {len(photos):,} photos, {len(guests)} guests, {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
