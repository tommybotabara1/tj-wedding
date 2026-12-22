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
from datetime import date
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "files"
ITERATIONS = 600_000

SUP = "outputs/TJ Supplier Documents 2026-12-08"
CUE = "outputs/host-cue-cards-2026-12-09"
PATCH = "outputs/host-cue-card-patches-2026-12-17"
PATCH22 = "outputs/host-cue-card-patches-2026-12-22"
INSERT = "outputs/missalette-holy-family-insert-2026-12-22"
SEAT = "outputs/find-your-seat-24x24-2026-12-22"
BOOKS = "outputs/TJ Coordinator Manual and Master Guide 2026-12-11/Supplier copy (no payments)"
OUT_LAYOUT = "outputs/talisay-layouts-email-2026-12-09"
POSTER = "outputs/guest-guide-poster-2026-12-19"
LOGO = "outputs/TJ-logo-for-AVP-2026-12-20"

# (group, title, note, [paths relative to the main checkout])
FILES = [
    ("Supplier meeting", "Supplier Meeting Deck", "Presented Dec 16, 2026",
     [f"{SUP}/TJ Supplier Meeting Deck (2026-12-16).pdf"]),

    # Mama Elaine's two books. Supplier copies: payments and the budget are
    # taken out by _build/strip_payments.py beside the originals.
    ("Coordinator books", "Coordinator Manual", "Mama Elaine's binder for the on-the-day coordinators",
     [f"{BOOKS}/TJ Coordinator Manual.pdf", f"{BOOKS}/TJ Coordinator Manual.docx"]),
    ("Coordinator books", "Master Guide", "Mama Elaine's guide to the whole wedding",
     [f"{BOOKS}/TJ Master Guide.pdf", f"{BOOKS}/TJ Master Guide.docx"]),

    ("Program", "Reception Program", "The full program, Parts 1 to 3",
     [f"{SUP}/10 - Reception Program A4 (guitar - Emil).pdf"]),
    ("Program", "Missalette", "The full Mass booklet (updated Dec 22: readings for the Feast of the Holy Family)",
     [f"{SUP}/11 - Missalette A5 reading copy (updated pairs).pdf"]),
    ("Program", "Missalette Readings Insert", "Holy Family readings for the printed booklets: A4, 2 per sheet, both sides, cut in half",
     [f"{INSERT}/Missalette insert - A4 sheet, 2 per page, cut in half.pdf", f"{INSERT}/Missalette insert - Holy Family readings (A5, print both sides).pdf"]),

    ("Host", "Host Script", "Full reception script for the host (updated Dec 22)",
     [f"{SUP}/1 - Host Script.pdf", f"{SUP}/1 - Host Script.docx"]),
    ("Host", "Host Cue Cards, A5 for print shop", "With 3 mm bleed",
     [f"{CUE}/Host Cue Cards - A5 with 3mm bleed (print shop).pdf"]),
    ("Host", "Host Cue Cards, A4 2-up", "For an office printer",
     [f"{CUE}/Host Cue Cards - A4 2-up (office printer).pdf"]),
    ("Host", "Host Cue Cards, fronts only", "Easy reading copy",
     [f"{CUE}/Host Cue Cards - fronts only (proofread).pdf"]),
    ("Host", "Cue Card Patches, Dec 17", "Replacement cards, A4 single-sided at 100%",
     [f"{PATCH}/Cue card patches - A4 (print single-sided at 100%).pdf"]),
    ("Host", "New Cue Card 36A", "A5 with 3 mm bleed, for the print shop",
     [f"{PATCH}/New card 36A - A5 with 3mm bleed (print shop).pdf"]),
    ("Host", "Cue Card Patches, Dec 22", "Cards 2 and 37 to 39: Light the Lanterns and the new item 18 speakers. A4 single-sided at 100%",
     [f"{PATCH22}/Cue card patches Dec 22 - A4 (print single-sided at 100%).pdf"]),
    ("Host", "New Cue Cards 2A and 39A", "Front and back, A5 with 3 mm bleed or A4 double-sided",
     [f"{PATCH22}/New card 2A and 39A - A5 with 3mm bleed (print shop).pdf", f"{PATCH22}/New card 2A and 39A - A4 double-sided (office printer).pdf"]),

    ("Sound, lights & cues", "Music, Program & Cues, all in one", "Everything for the sound and LED booth in one PDF",
     ["outputs/TJ Music and Cues for Uncle Dong 2026-12-14/TJ Reception - Music, Program & Cues (all in one).pdf"]),
    ("Sound, lights & cues", "Lights, Sound, AVP & DJ", "Technical cues per program item",
     [f"{SUP}/2 - Lights, Sound, AVP & DJ.pdf", f"{SUP}/2 - Lights, Sound, AVP & DJ.docx"]),
    ("Sound, lights & cues", "Coordinator Run Sheet", "Minute-by-minute flow of the day",
     [f"{SUP}/4 - Coordinator Run Sheet.pdf", f"{SUP}/4 - Coordinator Run Sheet.docx"]),
    ("Sound, lights & cues", "Cue Summary Table", "Every cue on one table",
     [f"{SUP}/5 - Cue Summary Table.pdf", f"{SUP}/5 - Cue Summary Table.docx"]),
    ("Sound, lights & cues", "Photo & Video Timeline", "For ALCEEO",
     [f"{SUP}/7 - Photo & Video Timeline (ALCEEO).pdf", f"{SUP}/7 - Photo & Video Timeline (ALCEEO).docx"]),
    ("Sound, lights & cues", "TJ Logo, animated", "Gold monogram on black, 1920 x 1080 and 4K",
     [f"{LOGO}/TJ-logo-animated-on-black-1920x1080.mp4", f"{LOGO}/TJ-logo-animated-on-black-3840x2160.mp4"]),
    ("Sound, lights & cues", "TJ Logo, still", "Gold monogram, transparent background",
     [f"{LOGO}/TJ-logo-gold-glow.png", f"{LOGO}/TJ-logo-gold-glow.svg"]),

    ("Venue & styling", "Talisay Hall Floor Plan", "Updated Dec 17, 2026: couch centred on the stage",
     [f"{SUP}/8 - Talisay Hall Floor Plan (2026-12-08).pdf", f"{SUP}/8 - Talisay Hall Floor Plan (2026-12-08).jpg"]),
    ("Venue & styling", "Outside Talisay Hall", "Foyer, walkway and lawn layout with mockups",
     [f"{OUT_LAYOUT}/Talisay Layouts - Hall and Outside Proposal.pdf"]),
    ("Venue & styling", "Styling Brief, Tropical Bloom", "Updated Dec 22, 2026",
     [f"{SUP}/9 - Styling Brief, Tropical Bloom (updated 2026-12-22).pdf"]),
    ("Venue & styling", "Dance Floor, 16 x 16 ft", "Final design (CMYK print file and preview)",
     ["outputs/dance-floor-16x16/TJ-Dance-Floor-FINAL-V6-16x16ft-CMYK.pdf", "outputs/dance-floor-16x16/TJ-Dance-Floor-FINAL-V6-Preview.png"]),
    ("Venue & styling", "Gallio Requirements", "Work permit, manpower and equipment of every supplier, VIP parking",
     ["outputs/TJ Gallio Requirements 2026-12-15/TJ Wedding - Gallio Requirements (Dec 27, 2026).xlsx"]),
    ("Venue & styling", "Gallio Venue Rules", "Signed by Tommy, Dec 21, 2026",
     ["outputs/gallio-venue-rules-signed-2026-12-21/Gallio Venue Rules and Guidelines - signed Tommy Botabara.pdf"]),

    ("Seating & guests", "Find Your Seat Board, 24 x 24 in", "Updated Dec 22, 2026 (print file, CMYK, and preview)",
     [f"{SEAT}/TJ-Find-Your-Seat-FINAL-24x24in-CMYK.pdf", f"{SEAT}/TJ-Find-Your-Seat-FINAL-Preview.png"]),
    ("Seating & guests", "Seat Chart with Seat Numbers", "For the coordinators, updated Dec 22",
     [f"{SEAT}/Find-Your-Seat-24x24-with-seat-numbers.pdf"]),
    ("Seating & guests", "VIP Table Names", "Names for the VIP tables",
     [f"{SEAT}/VIP-Tables-Names.pdf"]),
    ("Seating & guests", "Table Name Cards", "A4, 4 per page (updated Dec 22)",
     ["outputs/TJ-Name-Cards-2026-12-20/TJ-Name-Cards-A4-4-per-page-v4.pdf"]),
    ("Seating & guests", "Guest Guide 1, Schedule & Venues", "Shared with guests",
     [f"{POSTER}/1-Schedule-and-Venues.png"]),
    ("Seating & guests", "Guest Guide 2, Attire", "Shared with guests",
     [f"{POSTER}/2-Attire-Guide.png"]),
    ("Seating & guests", "Guest Guide 3, Links & QR Codes", "Shared with guests",
     [f"{POSTER}/3-Links-and-QR-Codes.png"]),
]

MIME = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".mp4": "video/mp4",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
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

    manifest = json.dumps({"updated": date.today().isoformat(), "items": items}, ensure_ascii=False).encode("utf-8")
    (data_dir / "list.bin").write_bytes(seal(manifest))
    (OUT / "d" / "key.json").write_text(json.dumps({
        "salt": base64.b64encode(salt).decode(), "iterations": ITERATIONS}), encoding="utf-8")

    total = sum(f["size"] for i in items for f in i["formats"])
    print(f"{len(items)} documents, {sum(len(i['formats']) for i in items)} files, "
          f"{total / 1e6:.1f} MB -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
