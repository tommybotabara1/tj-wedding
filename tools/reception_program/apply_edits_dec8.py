# -*- coding: utf-8 -*-
"""Dec 8 sync round: v2 host script -> v3, as tracked changes (author Claude).

usage: py -I apply_edits_dec8.py <v2.docx> <v3.docx>
"""
import copy, sys, zipfile
from lxml import etree

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
XS = '{http://www.w3.org/XML/1998/namespace}space'
DATE = '2026-12-08T00:00:00Z'
w = lambda t: '{%s}%s' % (W, t)
_id = [9900]

def mark(tag):
    e = etree.Element(w(tag)); e.set(w('id'), str(_id[0])); _id[0] += 1
    e.set(w('author'), 'Claude'); e.set(w('date'), DATE)
    return e

def swap(doc, old, new, nth=0):
    """Replace the whole text of the nth run reading exactly `old`, tracked."""
    hits = [t for t in doc.iter(w('t')) if t.text == old]
    assert len(hits) > nth, old
    run = hits[nth].getparent()
    assert len(run.findall(w('t'))) == 1
    new_run = copy.deepcopy(run)
    new_run.find(w('t')).text = new
    rpr = new_run.find(w('rPr'))
    if rpr is not None:
        for h in rpr.findall(w('highlight')):
            rpr.remove(h)
        for b in (rpr.findall(w('b')) + rpr.findall(w('bCs'))) if old.startswith('[Tommy') else []:
            rpr.remove(b)
    t = run.find(w('t')); t.tag = w('delText'); t.set(XS, 'preserve')
    d = mark('del')
    parent = run.getparent()
    run.addprevious(d); d.append(run)          # nests inside an earlier Claude insertion if there is one
    if parent.tag == w('ins'):
        d.addnext(new_run)                     # already inside an insertion: no second w:ins
    else:
        i = mark('ins'); i.append(new_run); d.addnext(i)

src, dst = sys.argv[1:3]
zin = zipfile.ZipFile(src)
doc = etree.fromstring(zin.read('word/document.xml'))

# who calls GO
sm = [p for p in doc.iter(w('p')) if 'STAGE MANAGER / WEDDING COORDINATOR' in ''.join(t.text or '' for t in p.iter(w('t')))]
assert len(sm) == 1
k = [t for t in doc.iter(w('t')) if t.text == 'Name to follow'].index([t for t in sm[0].iter(w('t')) if t.text == 'Name to follow'][0])
swap(doc, 'Name to follow', 'Rose Ann Villasis (on-the-day coordinator; calls every GO signal). Head coordinator: Elaine M. Botabara', k)
# item 5 guitarist
swap(doc, 'Guitar: Edgardo A. De Dios', 'Guitar: Franco Emil B. de Dios')
# 13A introduction
swap(doc, '[Tommy: how Hershey knows Tommy & Jeyan]', 'Jeyan’s friend and also her hair and makeup stylist')
swap(doc, '. Tonight she is singing a song all about soaring: “Defying Gravity.” Ladies and gentlemen, let’s give a warm welcome to Hershey Gonzales!',
     '. Tonight’s song is all about soaring: “Defying Gravity.” Ladies and gentlemen, let’s give a warm welcome to Hershey Gonzales!')
# AVP names and playback order
swap(doc, 'Travels, Milestones & Wedding Preparations AVP.', 'The Journey: The US Trip AVP.')
swap(doc, 'Travels, Milestones & Wedding Preparations', 'The Journey: The US Trip')
swap(doc, 'Same-Day Edit (ALCEEO)', 'Messages from Afar (family and friends abroad)')
swap(doc, 'Messages from Family & Friends Abroad', 'Same-Day Edit (ALCEEO)')

with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zo:
    for it in zin.infolist():
        data = zin.read(it.filename)
        if it.filename == 'word/document.xml':
            data = etree.tostring(doc, xml_declaration=True, encoding='UTF-8', standalone=True)
        zo.writestr(it, data)
print('wrote', dst)
