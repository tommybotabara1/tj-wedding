# Reception program pipeline (Nov 30, 2026)

Source: Jeyan's Drive copy of the host script, `TOMMY & JEYAN PROGRAM.docx`
(in her Google Drive; view-only for the connector, so download it. The file ID is kept out of this public repo.)

Run everything from one working folder (e.g. the session scratchpad):

1. `original.docx` = the downloaded Drive file.
2. Unzip it to `work/`, then `py -I apply_edits.py work` applies the comment round as
   tracked changes (author "Claude") and resolves the addressed comments; zip `work/` back
   to `out.docx` in the original member order. Validate with the docx skill's validate.py
   `--original original.docx --author Claude`.
3. `py -I dump_rich.py out.docx prog.json`, `py -I segs.py`, `py -I classify.py` -> `segs_cls.json`
   (the program split into segments, every line tagged host / lights / sound / tech / coord).
4. `py -I show_cues.py ../../docs/show-r8m3/cues.js` regenerates the LED wall cue list.
5. `py -I build_docs.py segs_cls.json <out_dir>` builds the five role documents.
   `cues.py` holds the hand-written summaries and line fixes; its `seg=` indices point at
   segs_cls.json, so re-check them if the program gains or loses a section.
6. `py -I capture.py <dir> file:///C:/.../docs/show-r8m3 <cues.js>` screenshots every screen cue
   with headless Chrome. Use the file:// address, not the preview server: six Chromes at once
   overload the one-request-at-a-time dev server and some shots come out blank.
   `py -I make_pdf.py <dir> <cues.js> "TJ Reception Show - all slides.pdf"` turns them into the review PDF.
7. `py tools/reception_program/build_logo.py` re-extracts the TJ monogram (dove, heart trail,
   plane) from page 1 of the printed reception program (it is vector art there) into
   `docs/show-r8m3/logo.js`. The show animates it: the letters write in, the plane flies the heart
   loop, rests and takes off again (11 s loop). Fonts match the printed programs: Cormorant Garamond
   and Great Vibes (script, for the names and the #SoaringWithTJ / #ToMyJeyan hashtags), served
   from `docs/show-r8m3/fonts/` so the show needs no internet for them.

The offline show package is built by `tools/build_show_offline.py`.
