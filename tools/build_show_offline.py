"""Package the reception LED-wall show (docs/show-r8m3) as an offline folder + zip.

The offline copy runs by double-clicking "START HERE.html" on the booth laptop:
no internet and no web server needed (only the live photo wall and phone remote need internet).

usage: py -I tools/build_show_offline.py [out_dir] [--name NAME] [--carry OLD_PACK] [--photo-password PW]
  out_dir  defaults to ~/Downloads.
  --name   folder/zip name, default "TJ Reception Show (offline)".
  --carry  an earlier pack to take the files the public repo can't hold: the songs in
           show-r8m3/media/music/, big videos such as tj-love-story.mp4, and TECHNICIAN.txt.
           It may be the pack being rebuilt: the new copy is built beside it first.
  --photo-password  the guests' photo password, so the live photo game inside the show opens
           without anyone typing it (never put it in the public pages).

The online site's encrypted songs (sound-pack/) and its "Unlock playlist" key button
are left out: offline, the songs sit in media/music/ and play directly.
"""
import argparse, shutil, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'docs'
SHOW = 'show-r8m3'
ap = argparse.ArgumentParser()
ap.add_argument('out_dir', nargs='?', default=str(Path.home() / 'Downloads'))
ap.add_argument('--name', default='TJ Reception Show (offline)')
ap.add_argument('--carry')
ap.add_argument('--photo-password')
args = ap.parse_args()
out_dir = Path(args.out_dir)
pkg = out_dir / args.name
build = out_dir / (args.name + ' (building)')
carry = Path(args.carry) if args.carry else None
if carry and not (carry / SHOW / 'media').is_dir():
    sys.exit(f'--carry: no {SHOW}/media folder in {carry}')

if build.exists():
    shutil.rmtree(build)
shutil.copytree(ROOT / SHOW, build / SHOW, ignore=shutil.ignore_patterns('sound-pack'))
(build / 'images' / 'album').mkdir(parents=True)
for f in sorted((ROOT / 'images' / 'album').glob('album-*.webp')):
    if not f.stem.endswith('-t'):
        shutil.copy2(f, build / 'images' / 'album' / f.name)
(build / 'images' / 'story').mkdir(parents=True)
shutil.copy2(ROOT / 'images' / 'story' / 'us-met-2.webp', build / 'images' / 'story')
(build / 'photos' / 'screen').mkdir(parents=True)
shutil.copy2(ROOT / 'photos' / 'screen' / 'qr.svg', build / 'photos' / 'screen')


def edit(name, old, new):
    p = build / SHOW / name
    s = p.read_text(encoding='utf-8')
    if old not in s:
        sys.exit(f'offline patch failed: {name} no longer contains {old[:60]!r}')
    p.write_text(s.replace(old, new), encoding='utf-8')


# Offline: no key button (the songs are in media/music/). The help guide skips missing buttons.
edit('index.html', '        <button class="btn primary" id="unlock">Unlock playlist…</button>\n        <input type="file" id="keyFile" accept=".txt" />\n', '')
edit('index.html', 'Only the remaining playlist needs TJ Music Key.txt. The local folder is a backup.',
     'The songs are already in this copy. Use Load local music folder only if a song says File missing.')
edit('control.js', "  $('unlock').onclick = ", "  if ($('unlock')) $('unlock').onclick = ")
edit('control.js', "  $('keyFile').onchange = ", "  if ($('keyFile')) $('keyFile').onchange = ")
if args.photo_password:
    import json
    edit('index.html', '<script src="icons.js', '<script>window.TJ_PHOTO_KEY = ' + json.dumps(args.photo_password) + ';</script>\n<script src="icons.js')

carried = 0
if carry:
    for f in sorted((carry / SHOW / 'media').rglob('*')):
        dst = build / SHOW / 'media' / f.relative_to(carry / SHOW / 'media')
        if f.is_file() and not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, dst)
            carried += 1
    if (carry / 'TECHNICIAN.txt').is_file():
        shutil.copy2(carry / 'TECHNICIAN.txt', build / 'TECHNICIAN.txt')
    if (build / SHOW / 'media' / 'music').is_dir():
        readme = build / SHOW / 'media' / 'README.md'
        readme.write_text(readme.read_text(encoding='utf-8').split('# Program music')[0]
                          + 'Music is already included. See TECHNICIAN.txt at the top level.\n', encoding='utf-8')

(build / 'START HERE.html').write_text('''<!DOCTYPE html><meta charset="utf-8"><title>Tommy & Jeyan show</title>
<meta http-equiv="refresh" content="0; url=show-r8m3/index.html">
<body style="background:#0b0908;color:#f4eddd;font:16px/1.6 Segoe UI,Arial,sans-serif;padding:40px">
<h1 style="font-weight:400">Tommy &amp; Jeyan reception show (offline copy)</h1>
<p>Opening the control page&hellip; If nothing happens, open <a style="color:#d8bc82" href="show-r8m3/index.html">show-r8m3/index.html</a>.</p>
<ol><li>Use Google Chrome.</li><li>Click <b>Open screen window</b>, drag it onto the LED wall display, click it once.</li>
<li>Put the AVP files in <b>show-r8m3/media/</b> (names in media/README.md).</li></ol></body>''', encoding='utf-8')

# Report what the show asks for that this copy lacks.
cues = (build / SHOW / 'cues.js').read_text(encoding='utf-8')
import re
music = sorted(set(re.findall(r'"f": "(media/music/[^"]+)"', cues)))
videos = sorted(set(re.findall(r'"src": "(media/[^"]+)"', cues)))
miss_m = [m for m in music if not (build / SHOW / m).is_file()]
miss_v = [v for v in videos if not (build / SHOW / v).is_file()]

if pkg.exists():
    shutil.rmtree(pkg)
build.rename(pkg)

zpath = out_dir / (args.name + '.zip')
if zpath.exists():
    zpath.unlink()
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(pkg.rglob('*')):
        if p.is_file():
            z.write(p, Path(pkg.name) / p.relative_to(pkg))
with zipfile.ZipFile(zpath) as z:
    bad = z.testzip()
n = sum(1 for p in pkg.rglob('*') if p.is_file())
print(f'{n} files -> {pkg}\nzip -> {zpath} ({zpath.stat().st_size / 1e6:.1f} MB), zip check: {"ok" if bad is None else "BAD " + bad}')
print(f'carried from old pack: {carried} files')
print(f'songs: {len(music) - len(miss_m)} of {len(music)} present' + (f'; missing: {", ".join(miss_m)}' if miss_m else ''))
print('videos still to add: ' + (', '.join(miss_v) if miss_v else 'none'))
