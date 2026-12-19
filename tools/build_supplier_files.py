"""Build the password-protected supplier files page at docs/files/.

The repo is public, so every file is encrypted before it is committed:
AES-256-GCM with a key from PBKDF2-SHA256 (the password + a random salt).
The page (docs/files/index.html) asks for the password, decrypts the file
list in the browser, and decrypts each file when a supplier taps it.
File names are inside the encrypted list too; on disk they are random ids.

Password: SUPPLIER_FILES_PASSWORD in .env (gitignored). If it is missing,
a new one is generated and written there.

    python tools/build_supplier_files.py            # rebuild with the .env password
    python tools/build_supplier_files.py --env ../../../.env

Edit FILES below to add or remove documents, then rebuild and push.
"""
import argparse
import base64
import json
import os
import secrets
import shutil
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "files"
ITERATIONS = 600_000

SUP = "outputs/TJ Supplier Documents 2026-12-08"
CUE = "outputs/host-cue-cards-2026-12-09"
SEAT = "outputs/find-your-seat-24x24-2026-12-10"

# (group, title, note, [paths relative to the main checkout])
FILES = [
    ("Supplier meeting", "Supplier Meeting Deck", "Presented Dec 16, 2026",
     [f"{SUP}/TJ Supplier Meeting Deck (2026-12-16).pdf"]),

    ("Host", "Host Script", "Full reception script for the host (updated Dec 18)",
     [f"{SUP}/1 - Host Script.pdf", f"{SUP}/1 - Host Script.docx"]),
    ("Host", "Host Cue Cards, A5 for print shop", "With 3 mm bleed",
     [f"{CUE}/Host Cue Cards - A5 with 3mm bleed (print shop).pdf"]),
    ("Host", "Host Cue Cards, A4 2-up", "For an office printer",
     [f"{CUE}/Host Cue Cards - A4 2-up (office printer).pdf"]),
    ("Host", "Host Cue Cards, fronts only", "Easy reading copy",
     [f"{CUE}/Host Cue Cards - fronts only (proofread).pdf"]),

    ("Program & cues", "Lights, Sound, AVP & DJ", "Technical cues per program item",
     [f"{SUP}/2 - Lights, Sound, AVP & DJ.pdf", f"{SUP}/2 - Lights, Sound, AVP & DJ.docx"]),
    ("Program & cues", "Coordinator Run Sheet", "Minute-by-minute flow of the day",
     [f"{SUP}/4 - Coordinator Run Sheet.pdf", f"{SUP}/4 - Coordinator Run Sheet.docx"]),
    ("Program & cues", "Cue Summary Table", "Every cue on one table",
     [f"{SUP}/5 - Cue Summary Table.pdf", f"{SUP}/5 - Cue Summary Table.docx"]),
    ("Program & cues", "Photo & Video Timeline", "For ALCEEO",
     [f"{SUP}/7 - Photo & Video Timeline (ALCEEO).pdf", f"{SUP}/7 - Photo & Video Timeline (ALCEEO).docx"]),

    ("Venue & styling", "Talisay Hall Floor Plan", "Updated Dec 17, 2026: couch centred on the stage",
     [f"{SUP}/8 - Talisay Hall Floor Plan (2026-12-08).pdf", f"{SUP}/8 - Talisay Hall Floor Plan (2026-12-08).jpg"]),
    ("Venue & styling", "Find Your Seat Board, 24 x 24 in", "Seating arrangement, print file (CMYK) sent to Elaine Dec 10",
     [f"{SEAT}/TJ-Find-Your-Seat-FINAL-24x24in-CMYK.pdf", f"{SEAT}/TJ-Find-Your-Seat-FINAL-Preview.png"]),
    ("Venue & styling", "Styling Brief, Tropical Bloom", "Updated Dec 15, 2026",
     [f"{SUP}/9 - Styling Brief, Tropical Bloom (updated 2026-12-15).pdf"]),

    ("Printed programs", "Reception Program, A4", "",
     [f"{SUP}/10 - Reception Program A4 (guitar - Emil).pdf"]),
    ("Printed programs", "Reception Program, A5", "",
     [f"{SUP}/10 - Reception Program A5 (guitar - Emil).pdf"]),
    ("Printed programs", "Reception Program, 2-up A4", "For printing",
     [f"{SUP}/10 - Reception Program 2-up A4 for printing (guitar - Emil).pdf"]),
    ("Printed programs", "Missalette, A4 booklet", "For printing",
     [f"{SUP}/11 - Missalette A4 Booklet for printing (updated pairs).pdf"]),
    ("Printed programs", "Missalette, A5", "Reading copy",
     [f"{SUP}/11 - Missalette A5 reading copy (updated pairs).pdf"]),
]

MIME = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".jpg": "image/jpeg",
    ".png": "image/png",
}


def main_checkout() -> Path:
    """The folder that holds outputs/ (the main checkout, even from a worktree)."""
    for p in [ROOT, *ROOT.parents]:
        if (p / "outputs").is_dir():
            return p
    raise SystemExit("outputs/ not found above " + str(ROOT))


def load_password(env_path: Path) -> str:
    lines = env_path.read_text(encoding="utf-8").splitlines() if env_path.exists() else []
    for line in lines:
        if line.startswith("SUPPLIER_FILES_PASSWORD="):
            return line.split("=", 1)[1].strip()
    words = ["mango", "lantern", "talisay", "orchid", "sampaguita", "coconut", "monsoon",
             "harbor", "papaya", "jasmine", "sunrise", "breeze", "pearl", "voyage", "coral"]
    pw = "-".join(secrets.choice(words) for _ in range(3)) + "-" + str(secrets.randbelow(9000) + 1000)
    with env_path.open("a", encoding="utf-8") as f:
        f.write(("\n" if lines and lines[-1] else "") + f"SUPPLIER_FILES_PASSWORD={pw}\n")
    print("New password written to", env_path)
    return pw


def main():
    base = main_checkout()
    ap = argparse.ArgumentParser()
    ap.add_argument("--env", type=Path, default=base / ".env")
    args = ap.parse_args()
    password = load_password(args.env)

    salt = secrets.token_bytes(16)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt,
                     iterations=ITERATIONS).derive(password.encode("utf-8"))
    aes = AESGCM(key)

    def seal(data: bytes) -> bytes:
        iv = secrets.token_bytes(12)
        return iv + aes.encrypt(iv, data, None)

    data_dir = OUT / "d"
    if data_dir.exists():
        shutil.rmtree(data_dir)
    data_dir.mkdir(parents=True)

    items = []
    for group, title, note, paths in FILES:
        formats = []
        for rel in paths:
            src = base / rel
            raw = src.read_bytes()
            fid = secrets.token_hex(8)
            (data_dir / f"{fid}.bin").write_bytes(seal(raw))
            ext = src.suffix.lower()
            formats.append({"id": fid, "name": src.name.split(" - ", 1)[-1] if src.name[:1].isdigit() else src.name,
                            "ext": ext[1:].upper(), "mime": MIME[ext], "size": len(raw)})
        items.append({"group": group, "title": title, "note": note, "formats": formats})

    manifest = json.dumps({"updated": "2026-12-19", "items": items}, ensure_ascii=False).encode("utf-8")
    (data_dir / "list.bin").write_bytes(seal(manifest))
    (OUT / "d" / "key.json").write_text(json.dumps({
        "salt": base64.b64encode(salt).decode(), "iterations": ITERATIONS}), encoding="utf-8")

    total = sum(f["size"] for i in items for f in i["formats"])
    print(f"{len(items)} documents, {sum(len(i['formats']) for i in items)} files, "
          f"{total / 1e6:.1f} MB -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
