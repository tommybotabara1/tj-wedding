# -*- coding: utf-8 -*-
"""Dec 9: host script v3 -> v4, names for sound, lights, effects and DJ (tracked changes, author Claude).

usage: py -I apply_edits_dec9.py <v3.docx> <v4.docx>
"""
import os, sys, zipfile
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, 'apply_edits_dec8.py'), encoding='utf-8').read().split('src, dst = ')[0])  # swap(), w()
DATE = '2026-12-09T00:00:00Z'; _id[0] = 9950
zin = zipfile.ZipFile(sys.argv[1])
doc = etree.fromstring(zin.read('word/document.xml'))
for head, name in (('SOUND OPERATOR', 'Tropical Bloom; plays all music before Part 3'), ('LIGHTING OPERATOR', 'Tropical Bloom'),
                   ('SPECIAL EFFECTS OPERATOR', 'Tropical Bloom'), ('DJ – PART 3', 'Albert Cifra; Part 3 only')):
    ps = [p for p in doc.iter(w('p')) if head in ''.join(t.text or '' for t in p.iter(w('t'))) and 'Name to follow' in ''.join(t.text or '' for t in p.iter(w('t')))]
    assert len(ps) == 1, (head, len(ps))
    t = [t for t in ps[0].iter(w('t')) if 'Name to follow' in (t.text or '')][0]
    swap(doc, t.text, t.text.replace('Name to follow', name), [x for x in doc.iter(w('t')) if x.text == t.text].index(t))
with zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_DEFLATED) as zo:
    for it in zin.infolist():
        zo.writestr(it, etree.tostring(doc, xml_declaration=True, encoding='UTF-8', standalone=True) if it.filename == 'word/document.xml' else zin.read(it.filename))
print('wrote', sys.argv[2])
