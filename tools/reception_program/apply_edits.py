"""Apply the Nov 30 comment round to TOMMY & JEYAN PROGRAM.docx as tracked changes.

usage: py -I apply_edits.py <unpacked_dir>
Edits word/document.xml, word/comments.xml, word/commentsExtended.xml in place.
"""
import sys, copy, os
from lxml import etree

D = sys.argv[1]
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
W14 = 'http://schemas.microsoft.com/office/word/2010/wordml'
W15 = 'http://schemas.microsoft.com/office/word/2012/wordml'
XML = 'http://www.w3.org/XML/1998/namespace'
def w(t): return '{%s}%s' % (W, t)

AUTHOR = 'Claude'
DATE = '2026-11-30T00:00:00Z'
_id = [9000]
def nid():
    _id[0] += 1
    return str(_id[0])

doc_path = os.path.join(D, 'word', 'document.xml')
tree = etree.parse(doc_path)
root = tree.getroot()
body = root.find(w('body'))

def ptext(p):
    return ''.join(t.text or '' for t in p.iter(w('t')))

def P(sub, nth=None):
    hits = [p for p in body.iter(w('p')) if sub in ptext(p)]
    if nth is not None:
        return hits[nth]
    assert len(hits) == 1, (sub, len(hits), [ptext(h)[:60] for h in hits])
    return hits[0]

def claude_ins_ancestor(el, p):
    a = el.getparent()
    while a is not None and a is not p:
        if a.tag == w('ins') and a.get(w('author')) == AUTHOR:
            return a
        a = a.getparent()
    return None

def find_t(p, sub):
    ts = [t for t in p.iter(w('t')) if t.text and sub in t.text]
    assert len(ts) == 1, ('find_t', sub, len(ts), ptext(p)[:80])
    return ts[0]

def mk_run(text, rpr):
    r = etree.Element(w('r'))
    if rpr is not None:
        r.append(copy.deepcopy(rpr))
    t = etree.SubElement(r, w('t'))
    t.text = text
    t.set('{%s}space' % XML, 'preserve')
    return r

def wrap(tag, run):
    e = etree.Element(w(tag))
    e.set(w('id'), nid()); e.set(w('author'), AUTHOR); e.set(w('date'), DATE)
    e.append(run)
    return e

def split_run(t, start, end):
    """Split the run holding t into before / middle / after runs; return (middle_run)."""
    r = t.getparent()
    rpr = r.find(w('rPr'))
    s = t.text
    before, mid, after = s[:start], s[start:end], s[end:]
    parent = r.getparent(); idx = parent.index(r)
    new = []
    if before: new.append(mk_run(before, rpr))
    mid_r = mk_run(mid, rpr); new.append(mid_r)
    if after: new.append(mk_run(after, rpr))
    parent.remove(r)
    for k, n in enumerate(new):
        parent.insert(idx + k, n)
    return mid_r, rpr

def delete_all(p):
    """Delete every visible run in p (tracked)."""
    for t in list(p.iter(w('t'))):
        if claude_ins_ancestor(t, p) is not None:
            t.getparent().getparent().remove(t.getparent()); continue
        r = t.getparent()
        t.tag = w('delText')
        parent = r.getparent(); idx = parent.index(r)
        parent.remove(r)
        parent.insert(idx, wrap('del', r))

def append_runs(p, runs):
    """Append inserted runs at the end of paragraph p. runs: list of (text, rpr)."""
    ins = etree.Element(w('ins'))
    ins.set(w('id'), nid()); ins.set(w('author'), AUTHOR); ins.set(w('date'), DATE)
    for text, rpr in runs:
        ins.append(mk_run(text, rpr))
    p.append(ins)


def split_ins_after(ins, child):
    """Split tracked-insertion `ins` right after its direct child `child`; return the empty slot index in ins' parent."""
    assert child.getparent() is ins
    kids = list(ins); k = kids.index(child)
    tail = kids[k+1:]
    parent = ins.getparent(); idx = parent.index(ins)
    if tail:
        b = etree.Element(w('ins'))
        for a, v in ins.attrib.items(): b.set(a, v)
        b.set(w('id'), nid())
        for t in tail: b.append(t)
        parent.insert(idx + 1, b)
    return parent, idx + 1

def replace(p, old, new, rpr_override=None):
    t = find_t(p, old)
    i = t.text.index(old)
    mid_r, rpr = split_run(t, i, i + len(old))
    mt = mid_r.find(w('t')); mt.tag = w('delText')
    parent = mid_r.getparent(); idx = parent.index(mid_r)
    parent.remove(mid_r)
    d = wrap('del', mid_r)
    parent.insert(idx, d)
    if parent.tag == w('ins'):
        parent, idx = split_ins_after(parent, d)
        idx -= 1
    if new:
        parent.insert(idx + 1, wrap('ins', mk_run(new, rpr_override if rpr_override is not None else rpr)))

def insert_after_text(p, anchor, new, rpr_override=None):
    t = find_t(p, anchor)
    i = t.text.index(anchor) + len(anchor)
    r = t.getparent(); rpr = r.find(w('rPr'))
    if i < len(t.text):
        mid_r, rpr = split_run(t, 0, i)
        r = mid_r
    parent = r.getparent(); idx = parent.index(r)
    if parent.tag == w('ins'):
        parent, idx = split_ins_after(parent, r)
        idx -= 1
    parent.insert(idx + 1, wrap('ins', mk_run(new, rpr_override if rpr_override is not None else rpr)))

# ---- run property presets -------------------------------------------------
def rpr(*, b=False, i=False, color=None, hl=None):
    e = etree.Element(w('rPr'))
    if b:
        etree.SubElement(e, w('b')).set(w('val'), '1')
        etree.SubElement(e, w('bCs')).set(w('val'), '1')
    if i:
        etree.SubElement(e, w('i')).set(w('val'), '1')
        etree.SubElement(e, w('iCs')).set(w('val'), '1')
    if color:
        etree.SubElement(e, w('color')).set(w('val'), color)
    if hl:
        etree.SubElement(e, w('highlight')).set(w('val'), hl)
    return e

HOST_LABEL = rpr(b=True, color='ee0000')
PLAIN = rpr()
BOLD = rpr(b=True)
BLANK = rpr(b=True, hl='cyan')    # spots Jeyan still needs to fill in

def new_para(after, runs, template=None, indent=None, keep_num=False):
    """Insert a new tracked paragraph after `after`. runs: list of (text, rpr)."""
    tpl = template if template is not None else after
    p = etree.Element(w('p'))
    old_ppr = tpl.find(w('pPr'))
    ppr = copy.deepcopy(old_ppr) if old_ppr is not None else etree.Element(w('pPr'))
    if not keep_num:
        for n in ppr.findall(w('numPr')):
            ppr.remove(n)
    if indent is not None:
        for n in ppr.findall(w('ind')):
            ppr.remove(n)
        ind = etree.Element(w('ind')); ind.set(w('left'), str(indent))
        # ind must come after spacing / before jc etc.; place after spacing if present
        sp = ppr.find(w('spacing'))
        if sp is not None:
            sp.addnext(ind)
        else:
            rp = ppr.find(w('rPr'))
            if rp is not None: rp.addprevious(ind)
            else: ppr.append(ind)
    prpr = ppr.find(w('rPr'))
    if prpr is None:
        prpr = etree.SubElement(ppr, w('rPr'))
    for k in list(prpr):
        if k.tag in (w('ins'), w('del')):
            prpr.remove(k)
    mark = etree.Element(w('ins'))
    mark.set(w('id'), nid()); mark.set(w('author'), AUTHOR); mark.set(w('date'), DATE)
    prpr.insert(0, mark)
    p.append(ppr)
    ins = etree.SubElement(p, w('ins'))
    ins.set(w('id'), nid()); ins.set(w('author'), AUTHOR); ins.set(w('date'), DATE)
    for text, rp in runs:
        ins.append(mk_run(text, rp))
    after.addnext(p)
    return p

def host(after, *parts, template=None, indent=None):
    runs = [('HOST:', HOST_LABEL)]
    for k, x in enumerate(parts):
        if isinstance(x, tuple):
            runs.append(x)
        else:
            runs.append(((' ' if k == 0 else '') + x, PLAIN))
    return new_para(after, runs, template=template, indent=indent)

# ===========================================================================
# #0 TO NOTE list  -> coordinator notes block under the header
theme = P('Theme: #SoaringWithTJ')
TPL = P('Before the program starts, all technical personnel')
n0 = new_para(theme, [('NOTES FOR THE COORDINATOR', BOLD)], template=TPL)
notes = [
    '1. Use the wands from the church at the reception as well.',
    '2. Money Tree: medal-type ribbon dance (see item 16C, Dance of Blessings).',
    '3. Food for Tommy & Jeyan before the reception starts.',
    '4. Videos from family and friends abroad: deadline November 30, 2026 (see item 19).',
    '5. Take-out boxes and chicha.',
]
last = n0
for s in notes:
    last = new_para(last, [(s, PLAIN)], template=TPL)

# #1 Food for TJ before the reception
intro = P('Before the program starts, all technical personnel')
new_para(intro, [('Prepare food for Tommy & Jeyan so they can eat before the reception starts.', BOLD)])

# #2 LED c/o IBARRA
replace(P('A. LED WALL / AVP PLAYBACK OPERATOR'), 'Name to follow', 'c/o Ibarra')

# #3 photo hunt operators (TJR is cut, so only Kuya AJ's performance overlaps)
g_last = P('Joining the photo contest rehearsal on December 13')
new_para(g_last, [('Operators: Rom D. Fronda Jr. and Axl John R. Mirabueno (Kuya AJ). Kuya AJ performs with the Botabara Cousins (item 20) just before the first vote opens after the SDE (item 22), so agree beforehand who holds the phone then. Both need the control page password.', PLAIN)])

# #4-#16 Principal sponsor descriptions, narrated by the host (JV)
IND = 720
ninang = P('Let us begin with our two lovely Ninang!')
h = host(ninang, 'Mrs. Emalyn E. Lira is a Lounge Manager at PAL. On Jeyan’s very first official business trip, a visit to the domestic lounge catering providers, Ms. Emma was there to guide her, and the two have been close ever since. Ms. Emma gave Jeyan a Guadalupe blanket, because like Jeyan, she is a devotee of Mama Mary. She has been a mother to both Jeyan and Tommy.', indent=IND)
host(h, 'Mrs. Cheryl Imelda V. Capinpin of PAL’s Inflight Procurement Division (IPD) was Jeyan’s first mother at PAL. Jeyan sees her as her second mom in the department, the person she shares her milestones and achievements with.', indent=IND)

sp = [
    ('Patrick M. Santillan', 'Mr. Patrick M. Santillan is the Manager of Flight Support Procurement (FSPD). He became a father figure to Jeyan as she took on new assignments, and she has learned so much from him, step by step. She also says he reminds her of Tommy: someone who knows how to balance work and video games!'),
    ('Benedicto L. Avila', 'Mr. Benedicto L. Avila was the Chairperson of BS Real Estate Management at PLM from 2019 to 2022. He became a father figure to Jeyan, back then the President of JCOR, and to all BS REM students at PLM: a mentor and a role model.'),
    ('Karen Balasan Austria', 'Mrs. Karen Balasan Austria is a Manager at Manulife. In sales, in work and in life balance, Karen became Jeyan’s mentor, friend and coach, and one of the people Jeyan turns to for advice in life and at work.'),
    ('Sheila Mae Chan', 'Mrs. Sheila Mae Chan is the OG, the lady behind “happy lang.” A mentor and an inspiration, and the one who taught Jeyan how to pick Mr. Right. And here he is!'),
    ('Joana M. Di', 'Mr. and Mrs. Diñoso are the academe rockstars! Mrs. Joana Diñoso is the Dean at Benilde, where Jeyan teaches on Saturdays, and Mr. Christian Diñoso is a Chairperson at St. Scholastica’s. Even before Jeyan announced that she was getting married, they were already giving her advice and treating her like their own daughter.'),
]
for key, text in sp:
    host(P(key), text, indent=IND)

mueller = P('Ernst Tiefenauer Mueller')
host(mueller, 'Mr. and Mrs. Mueller are two different worlds made one. Together, they prove that love is greater than any difference.', indent=IND)

mirab = P('Denley Cyder A. Mirabueno')
host(mirab, 'Mr. and Mrs. Mirabueno prove that second chances are meant for the people who make them count: a season for forgiving, and for loving. Together, they remind us that it is never too late to begin again.', indent=IND)

# #14 the last two pairs are not couples
mont = P('Andrew Paul I. Montinola')
host(mont.getprevious(), 'And our last two pairs of Principal Sponsors are not couples, but each of them means so much to Jeyan.', indent=IND)
host(mont, 'On Jeyan’s very first day of work, squeezed in between everything, Mr. Montinola and Mrs. Chiapoco were already asking Jeyan about her plans and her dreams, and they have been cheering her on ever since.', indent=IND)

baja = P('Godofredo P. Baja Jr.')
host(baja, 'Mr. Baja and Ms. Gonzales are our real estate power duo, the god and goddess of real estate! They are Jeyan’s mentors and her go-to people in real estate.', indent=IND)

# #18 Travis & Louise
travis = P('Travis Keinn T. Climacosa')
host(travis, 'And Travis and Louise, the two who took Tommy and Jeyan from zero to one! Thank you to both of you.', indent=IND)

# #19 Hannah trivia
insert_after_text(P('Next, we have Joval and Hannah Santioque'), 'biggest days of your life.', ' Fun fact: Hannah, together with her team, led Jeyan’s debut!')

# #21 first dance host line: travels and milestones
insert_after_text(P('May this dance be the beginning of countless beautiful moments'), 'a lifetime of ', 'travels together, of reaching one milestone after another, of ')

# #22 THE JOURNEY = US trip
insert_after_text(P('watch and celebrate'), 'THE JOURNEY', ': THE US TRIP')

# #24 dinner flow
dh = P('And now, dinner is served!')
replace(dh, 'We will call each table to the buffet in turn, starting with our principal sponsors and families.',
        'When we call your table number, please come up to the stage for a photo with Tommy and Jeyan, then proceed to the buffet. We will start with our principal sponsors and families.')
replace(P('Host calls tables to the buffet in order'),
        'Host calls tables to the buffet in order: principal sponsors and family tables first, then by table number.',
        'Host calls each table by number (principal sponsors and family tables first). That table comes up to the stage for a photo with Tommy & Jeyan, then lines up at the buffet.')
eat = P('Tommy & Jeyan eat first')
replace(eat, 'Tommy & Jeyan eat first (about 15 minutes) before starting photo rounds at the tables.',
        'After every table has been called, Tommy & Jeyan eat, then go around the room for a photo with each table.')

# Tommy (Nov 30, via the print-materials session): Hershey Gonzales sings "Defying Gravity" right after the flute
flute_act = P('ACTION: Flute performance.')
flute_head = P('13. FLUTE SERENADE')
flute_perf = P('Performer: Joycelyn F. Santiago')
flute_led = P('LED WALL: Display FLUTE SERENADE')
flute_lights = flute_led.getnext()
while 'LIGHTS' not in ptext(flute_lights):
    flute_lights = flute_lights.getnext()
x = new_para(flute_act, [('13A. SPECIAL MUSICAL NUMBER – DEFYING GRAVITY', rpr(b=True))], template=flute_head)
x = new_para(x, [('Performer: Hershey Gonzales', PLAIN)], template=flute_perf)
x = new_para(x, [('Song: “Defying Gravity” – Stephen Schwartz', PLAIN)], template=flute_perf)
x = new_para(x, [('LED WALL: Display DEFYING GRAVITY – HERSHEY GONZALES.', PLAIN)], template=flute_led)
x = new_para(x, [('LIGHTS: Spotlight on performer.', PLAIN)], template=flute_lights)
x = host(x, 'Our next performer is Hershey Gonzales, ', ('[Tommy: how Hershey knows Tommy & Jeyan]', BLANK),
         ('. Tonight she is singing a song all about soaring: “Defying Gravity.” Ladies and gentlemen, let’s give a warm welcome to Hershey Gonzales!', PLAIN),
         template=P('Please welcome the Blue Note'))
new_para(x, [('ACTION: Song performance.', PLAIN)], template=flute_act)

# #25 / #26 ten paper airplanes, unmarried guests of legal age
replace(P('PROPS: The bouquet'), 'plus 2–3 large paper airplanes or foam gliders', 'plus 10 paper airplanes')
replace(P('May we invite all the single ladies to the dance floor'), 'all the single ladies to the dance floor',
        'all the single ladies of legal age, everyone who is not yet married, to the dance floor')
replace(P('Instead of a garter, our couple has something'), 'All the single men, please come to the dance floor.',
        'All the gentlemen of legal age who are not yet married, please come to the dance floor.')

# #27 Money Tree = ribbon dance (medal type)
dob = P('LED WALL: Display DANCE OF BLESSINGS')
new_para(dob, [('FORMAT: Money Tree, done as a ribbon dance (medal type).', PLAIN)])

# #28 overseas clip guidelines
clips = P('Clips collected and compiled by: Tommy')
new_para(clips, [('CLIP GUIDELINES: From everyone who can’t attend (in absentia). Maximum 2 minutes each, landscape, sent by email. Deadline: November 30, 2026.', PLAIN)])

# Tommy (Dec 1, via the print-materials session): closing prayer led by Joval C. Santioque,
# the last item of Part 2 on the printed program. It goes right after item 25 and before the
# bluff, because JV's outro after the bluff hands straight to the DJ. Modelled on 3. OPENING PRAYER.
x = new_para(P('Ballroom lights return to warm gold.'), [('25A. CLOSING PRAYER', rpr(b=True))], template=P('3. OPENING PRAYER'))
x = new_para(x, [('LED WALL: Display CLOSING PRAYER.', PLAIN)], template=P('LED WALL: Display OPENING PRAYER.'))
x = new_para(x, [('LIGHTS: Ballroom lights dimmed and warm. Soft spotlight on the prayer leader.', PLAIN)], template=P('LIGHTS: Soft stage spotlight'))
x = new_para(x, [('MUSIC: Off during the prayer.', PLAIN)], template=P('MUSIC: Soft instrumental transition, then fade (Auntie Sheryl)'))
x = new_para(x, [('Prayer Leader: Joval C. Santioque', PLAIN)], template=P('Prayer Leader: Anthony Mark P. Botabara'))
x = host(x, 'Before we close this part of our celebration, let us once more give thanks to the One who brought Tommy and Jeyan together and blessed this evening. May I invite everyone to please rise and join us in prayer. To lead us in our closing prayer, let us welcome Joval C. Santioque.',
         template=P('HOST: Before we continue with our celebration, let us pause'))
x = new_para(x, [('[CLOSING PRAYER]', PLAIN)], template=P('[OPENING PRAYER]'))
host(x, 'Thank you, Joval, for leading us in prayer.', template=P('HOST: Thank you, Sir Anthony'))

# #30 bluffed surprise number -> proper segment (25B now that the closing prayer is 25A)
bluff = P('surprise number kunwari')
outro = P('Tawag audience by HOST JV')
delete_all(bluff)
append_runs(bluff, [('25B. “SURPRISE NUMBER” (A BLUFF, NOT ON THE PRINTED PROGRAM)', rpr(b=True, i=True, color='ee0000'))])
delete_all(outro)
append_runs(outro, [('ACTION: The host announces one last surprise number, then gets every guest up onto the dance floor with a quick, impromptu gimmick, so everyone is already on the floor when the party starts. JV then gives his outro and hands over to the DJ.', rpr(b=True, i=True, color='ee0000'))])
h1 = host(outro, 'Ladies and gentlemen, before we end this part of the program, we have one last surprise number, and it needs all of you! Everyone, please leave your seats and come to the dance floor. Yes, everyone! Lolos and lolas, titos and titas, all of you!', template=P('Now, the moment our guests have been waiting for'))
h2 = host(h1, 'Are we all here? Because the surprise number is… YOU! Ladies and gentlemen, you are already on the dance floor, so let’s keep you there!', template=P('Now, the moment our guests have been waiting for'))
host(h2, 'Thank you all for being such a wonderful crowd tonight! I’m JV Cruz, and it has been my honor to be your host as we celebrated Tommy and Jeyan. Once again, congratulations to our newlyweds! But don’t go back to your seats just yet, because the party is only getting started!', template=P('Now, the moment our guests have been waiting for'))

tree.write(doc_path, xml_declaration=True, encoding='UTF-8', standalone=True)

# ===========================================================================
# Comments: resolve the ones addressed, reply on the ones still waiting on Jeyan
cpath = os.path.join(D, 'word', 'comments.xml')
xpath = os.path.join(D, 'word', 'commentsExtended.xml')
ct = etree.parse(cpath); cr = ct.getroot()
xt = etree.parse(xpath); xr = xt.getroot()

def last_para_id(cid):
    c = [e for e in cr.findall(w('comment')) if e.get(w('id')) == str(cid)][0]
    return c.findall(w('p'))[-1].get('{%s}paraId' % W14)

RESOLVE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 30]
ex_by_pid = {e.get('{%s}paraId' % W15): e for e in xr}
for cid in RESOLVE:
    ex_by_pid[last_para_id(cid)].set('{%s}done' % W15, '1')

REPLIES = {}
next_cid = max(int(e.get(w('id'))) for e in cr.findall(w('comment'))) + 1
pid_n = [0x3000]
for parent_cid, text in REPLIES.items():
    cid = str(next_cid); next_cid += 1
    pid_n[0] += 1; pid = '%08X' % pid_n[0]
    c = etree.SubElement(cr, w('comment'))
    c.set(w('author'), AUTHOR); c.set(w('id'), cid); c.set(w('date'), DATE); c.set(w('initials'), 'C')
    p = etree.SubElement(c, w('p')); p.set('{%s}paraId' % W14, pid)
    r = etree.SubElement(p, w('r')); t = etree.SubElement(r, w('t')); t.text = text
    t.set('{%s}space' % XML, 'preserve')
    ex = etree.SubElement(xr, '{%s}commentEx' % W15)
    ex.set('{%s}paraId' % W15, pid)
    ex.set('{%s}paraIdParent' % W15, last_para_id(parent_cid))
    ex.set('{%s}done' % W15, '0')
    # anchor the reply next to the parent's markers in the document
    start = [e for e in root.iter(w('commentRangeStart')) if e.get(w('id')) == str(parent_cid)][0]
    end = [e for e in root.iter(w('commentRangeEnd')) if e.get(w('id')) == str(parent_cid)][0]
    s2 = etree.Element(w('commentRangeStart')); s2.set(w('id'), cid); start.addnext(s2)
    e2 = etree.Element(w('commentRangeEnd')); e2.set(w('id'), cid)
    ref_run = end.getnext()  # the parent's commentReference run
    ref_run.addnext(e2)
    rr = etree.Element(w('r')); cref = etree.SubElement(rr, w('commentReference')); cref.set(w('id'), cid)
    e2.addnext(rr)

ct.write(cpath, xml_declaration=True, encoding='UTF-8', standalone=True)
xt.write(xpath, xml_declaration=True, encoding='UTF-8', standalone=True)
tree.write(doc_path, xml_declaration=True, encoding='UTF-8', standalone=True)
print('ok')
