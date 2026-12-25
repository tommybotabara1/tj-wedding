"""Encrypt a program song for the online LED show (docs/show-r8m3/sound-pack/).

The show decrypts these with the key in TJ Music Key.txt, which the photo server (secret SONGS_KEY)
gives to a laptop that has the photo control password. The plain song goes
to docs/show-r8m3/media/music/ (gitignored), where build_show_offline.py picks it up.

usage: py tools/encrypt_show_song.py KEY_FILE SONG.mp3 NAME.mp3
  NAME.mp3  the file name used in cues.js ("f": "media/music/NAME.mp3")
"""
import os, shutil, sys
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

key_file, song, name = sys.argv[1:]
show = Path(__file__).resolve().parent.parent / 'docs' / 'show-r8m3'
key = bytes.fromhex(Path(key_file).read_text().strip())
path = 'media/music/' + name  # also authenticated, so a song can't be swapped for another
data = Path(song).read_bytes()
iv = os.urandom(12)
out = show / 'sound-pack' / (Path(name).stem + '.bin')
out.write_bytes(iv + AESGCM(key).encrypt(iv, data, path.encode()))
blob = out.read_bytes()
assert AESGCM(key).decrypt(blob[:12], blob[12:], path.encode()) == data
(show / 'media' / 'music').mkdir(exist_ok=True)
shutil.copy2(song, show / path)
print(f'{out.name}: {out.stat().st_size / 1e6:.1f} MB, decrypts back correctly')
