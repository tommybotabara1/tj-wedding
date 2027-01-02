"""Add Francis Valencia's photos and the photo booth files to the Wedding Studio library, and tag faces in them.

Run once from anywhere (safe to re-run): py tools/album_add_sets.py
Then tools/album_export.py makes the web copies and album.json.
- A backup of the library is made first (studio/private/studio-before-sets.sqlite).
- Each file gets the time it was taken as its file date, which is what the studio sorts by.
- New faces are matched to people already named (same likeness rule as the studio's own face search, KEEP_NAMED).
  Nobody already tagged is touched and piles are not remade; faces that match no one stay unnamed for the People tab.
"""
import datetime, json, os, sqlite3, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
HOME = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=HERE, text=True).strip()).parent
DATA = HOME / 'studio' / 'private'
FRANCIS, BOOTH = HOME / 'outputs' / 'Francis-Valencia-2026-12-27', HOME / 'outputs' / 'Photobooth-2026-12-27'
ZIP = Path.home() / 'Downloads' / 'OneDrive_2026-12-31.zip'
MANILA = datetime.timezone(datetime.timedelta(hours=8))
KINDS = {'.jpg': 'photo', '.png': 'photo', '.mp4': 'video'}


def unpack():
    from PIL import Image
    FRANCIS.mkdir(exist_ok=True)
    out = []
    with zipfile.ZipFile(ZIP) as z:
        for i in z.infolist():
            name = Path(i.filename).name
            if not name.lower().endswith('.jpg'): continue
            f = FRANCIS / name
            if not f.exists(): f.write_bytes(z.read(i))
            with Image.open(f) as im: t = im.getexif().get_ifd(0x8769)[36867]
            stamp(f, datetime.datetime.strptime(t, '%Y:%m:%d %H:%M:%S').replace(tzinfo=MANILA).timestamp())
            out.append(f)
    return out


def booth():
    out = []
    for k, v in json.loads((BOOTH / '_done.json').read_text(encoding='utf-8')).items():
        f = BOOTH / k; stamp(f, v['t'] / 1000); out.append(f)
    return out


def stamp(f, t):
    if abs(f.stat().st_mtime - t) > 1: os.utime(f, (t, t))


def main():
    sys.path.insert(0, str(HOME / 'studio')); sys.argv = ['faces_index', str(DATA)]
    import numpy as np, faces_index as fi
    db = sqlite3.connect(DATA / 'studio.sqlite', timeout=30)
    bak = DATA / 'studio-before-sets.sqlite'
    if not bak.exists():
        with sqlite3.connect(bak) as b: db.backup(b)
    for src, files in ((FRANCIS, unpack()), (BOOTH, booth())):
        db.execute('insert or ignore into sources values(?)', (str(src),))
        for f in files:
            s = f.stat()
            db.execute('insert into assets(path,name,kind,source,size,stamp,taken) values(?,?,?,?,?,?,?) on conflict(path) do nothing',
                       (str(f), f.name, KINDS[f.suffix.lower()], str(src), s.st_size, s.st_mtime_ns, int(s.st_mtime)))
        print(src.name, len(files), 'files', flush=True)
    db.commit()
    people = {}
    for p, e in db.execute("select f.person,f.emb from faces f join people p on p.id=f.person where f.skip=0 and (p.name!='' or p.hidden=1)"):
        people.setdefault(p, []).append(np.frombuffer(e, np.float32))
    ids = list(people); cent = fi.unit(np.stack([np.mean(people[p], 0) for p in ids]))
    todo = db.execute("select id,path from assets where source in (?,?) and kind='photo' and id not in (select asset from face_scanned)", (str(FRANCIS), str(BOOTH))).fetchall()
    n = named = 0
    with ThreadPoolExecutor(4) as ex:
        for aid, found in ex.map(lambda a: fi.scan_one(*a), todo):
            for x, y, w, h, score, emb, jpg in found or []:
                sims = cent @ np.frombuffer(emb, np.float32); b = int(sims.argmax()); who = ids[b] if sims[b] >= fi.KEEP_NAMED else None
                fid = db.execute('insert into faces(asset,x,y,w,h,score,emb,person) values(?,?,?,?,?,?,?,?)', (aid, x, y, w, h, score, emb, who)).lastrowid
                (fi.CROPS / f'{fid}.jpg').write_bytes(jpg); n += 1; named += who is not None
            db.execute('insert or replace into face_scanned values(?,?)', (aid, -1 if found is None else len(found)))
    db.commit()
    print(f'{len(todo)} photos checked, {n} faces, {named} matched to named people')


if __name__ == '__main__':
    main()
