"""Package the reception LED-wall show (docs/show-r8m3) as an offline folder + zip.

The offline copy runs by double-clicking "START HERE.html" on the booth laptop:
no internet and no web server needed (only the live photo wall needs internet).

usage: py tools/build_show_offline.py [out_dir]
  out_dir defaults to ~/Downloads. Writes "TJ Reception Show (offline)/" and a .zip of it.
"""
import os, shutil, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'docs'
SHOW = 'show-r8m3'
out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / 'Downloads'
pkg = out_dir / 'TJ Reception Show (offline)'

if pkg.exists():
    shutil.rmtree(pkg)
shutil.copytree(ROOT / SHOW, pkg / SHOW)
(pkg / 'images' / 'album').mkdir(parents=True)
for f in sorted((ROOT / 'images' / 'album').glob('album-*.webp')):
    if not f.stem.endswith('-t'):
        shutil.copy2(f, pkg / 'images' / 'album' / f.name)
(pkg / 'images' / 'story').mkdir(parents=True)
shutil.copy2(ROOT / 'images' / 'story' / 'us-met-2.webp', pkg / 'images' / 'story')
(pkg / 'photos' / 'screen').mkdir(parents=True)
shutil.copy2(ROOT / 'photos' / 'screen' / 'qr.svg', pkg / 'photos' / 'screen')

(pkg / 'START HERE.html').write_text('''<!DOCTYPE html><meta charset="utf-8"><title>Tommy & Jeyan show</title>
<meta http-equiv="refresh" content="0; url=show-r8m3/index.html">
<body style="background:#0b0908;color:#f4eddd;font:16px/1.6 Segoe UI,Arial,sans-serif;padding:40px">
<h1 style="font-weight:400">Tommy &amp; Jeyan reception show (offline copy)</h1>
<p>Opening the control page&hellip; If nothing happens, open <a style="color:#d8bc82" href="show-r8m3/index.html">show-r8m3/index.html</a>.</p>
<ol><li>Use Google Chrome.</li><li>Click <b>Open screen window</b>, drag it onto the LED wall display, click it once.</li>
<li>Put the AVP files in <b>show-r8m3/media/</b> (names in media/README.md).</li></ol></body>''', encoding='utf-8')

zpath = out_dir / 'TJ Reception Show (offline).zip'
if zpath.exists():
    zpath.unlink()
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(pkg.rglob('*')):
        if p.is_file():
            z.write(p, Path(pkg.name) / p.relative_to(pkg))
n = sum(1 for p in pkg.rglob('*') if p.is_file())
print(f'{n} files -> {pkg}\nzip -> {zpath} ({zpath.stat().st_size / 1e6:.1f} MB)')
