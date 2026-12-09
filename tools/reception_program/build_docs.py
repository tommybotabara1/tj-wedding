# -*- coding: utf-8 -*-
"""Build the five role documents from the updated reception program.

usage: py -I build_docs.py <segs_cls.json> <out_dir>
"""
import json, re, sys, os
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cues import ROWS, FIX, PARTS
from show_cues import CUES

SEGS = json.load(open(sys.argv[1], encoding='utf-8'))
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

ROSE = RGBColor(0x94, 0x5A, 0x52)
RED = RGBColor(0xC0, 0x1E, 0x1E)
GREY = RGBColor(0x6B, 0x63, 0x5C)
INK = RGBColor(0x22, 0x1C, 0x18)
BLUE = RGBColor(0x2B, 0x4A, 0x7A)
SHOW_URL = 'tomyjeyan.com/show-r8m3/'

CREDIT = re.compile(r'^(Song|Music|Piano|Guitar|Violin|Duet|Vocals and Piano|Vocals|Ukulele|Beat Box|Piano Interlude)\s*:')
LABEL = re.compile(r'^(\[?(LED WALL / AVP OPERATOR CUE|LED WALL / AVP OPERATOR|LED WALL CUE \(on [^)]*\)|LED WALL CUE|LED WALL|WALL|LIGHT CUE|LIGHTS|LANTERN CUES|SMOKE CUES|MUSIC CUE|MUSIC|SOUND CUE|DJ / SOUND CUE|DJ CUE – IMPORTANT|DJ CUE|DJ RESPONSIBILITIES|ACTION|END CUE|TECHNICAL CUE|TECHNICAL SEQUENCE|SPECIAL SETUP|STAGE|DANCE FLOOR|PERFORMANCE AREA|PHOTO HUNT CUE|AFTER AVP|LED WALL / AVP OPERATOR)\]?):?\s*')

def lines(seg):
    out = []
    for cat, t in SEGS[seg]['cls']:
        t = t.strip()
        for (si, sub), c in FIX.items():
            if si == seg and sub in t:
                cat = c
                break
        out.append((cat, t))
    return out

def strip_label(t):
    t = t.lstrip('* ').strip()
    m = LABEL.match(t)
    if m:
        rest = t[m.end():].strip()
        return rest
    return t

def bare_label(t):
    """True for header-only lines like 'LIGHTS:' or 'LED WALL CUE:'."""
    return strip_label(t) == '' or t.rstrip(':').strip() in ('Display', 'Responsible for', 'Speakers', 'Order', 'After each speech')

# ---------------------------------------------------------------- styling helpers
def new_doc(landscape=False):
    d = Document()
    sec = d.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    if landscape:
        sec.orientation = WD_ORIENT.LANDSCAPE
        sec.page_width, sec.page_height = Cm(29.7), Cm(21.0)
    for side in ('left_margin', 'right_margin'):
        setattr(sec, side, Cm(1.8 if not landscape else 1.4))
    sec.top_margin = Cm(1.6); sec.bottom_margin = Cm(1.6)
    st = d.styles['Normal']
    st.font.name = 'Calibri'; st.font.size = Pt(11); st.font.color.rgb = INK
    st.element.rPr.rFonts.set(qn('w:eastAsia'), 'Calibri')
    st.paragraph_format.space_after = Pt(4)
    st.paragraph_format.line_spacing = 1.08
    for name, size in (('Heading 1', 16), ('Heading 2', 13), ('Heading 3', 11)):
        h = d.styles[name]
        h.font.name = 'Calibri'; h.font.size = Pt(size); h.font.bold = True
        h.font.color.rgb = ROSE if name != 'Heading 3' else INK
        h.element.rPr.rFonts.set(qn('w:asciiTheme'), 'minorHAnsi') if False else None
        rf = h.element.rPr.find(qn('w:rFonts'))
        if rf is None:
            rf = OxmlElement('w:rFonts'); h.element.rPr.append(rf)
        for a in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
            rf.set(qn(a), 'Calibri')
        for a in ('w:asciiTheme', 'w:hAnsiTheme', 'w:eastAsiaTheme', 'w:cstheme'):
            if rf.get(qn(a)) is not None:
                del rf.attrib[qn(a)]
        h.paragraph_format.space_before = Pt(12 if name != 'Heading 3' else 6)
        h.paragraph_format.space_after = Pt(4)
        h.paragraph_format.keep_with_next = True
    # page numbers in footer
    fp = sec.footer.paragraphs[0]; fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run('Tommy & Jeyan · December 27, 2026 · page '); r.font.size = Pt(8); r.font.color.rgb = GREY
    for code in ('PAGE',):
        r2 = fp.add_run(); r2.font.size = Pt(8); r2.font.color.rgb = GREY
        b = OxmlElement('w:fldChar'); b.set(qn('w:fldCharType'), 'begin'); r2._r.append(b)
        it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = code; r2._r.append(it)
        e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), 'end'); r2._r.append(e)
    return d

def cover(d, role, lines_):
    p = d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run('TOMMY & JEYAN'); r.bold = True; r.font.size = Pt(22); r.font.color.rgb = ROSE
    p = d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run('Wedding Reception · ' + role); r.bold = True; r.font.size = Pt(15)
    p = d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run('December 27, 2026 · Gallio Events Hall · Reception 5:00 PM – 10:00 PM'); r.font.size = Pt(10); r.font.color.rgb = GREY
    for ln in lines_:
        p = d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(ln); r.font.size = Pt(10); r.font.color.rgb = GREY; r.italic = True

def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement('w:shd'); sh.set(qn('w:val'), 'clear'); sh.set(qn('w:color'), 'auto'); sh.set(qn('w:fill'), hexcolor)
    tcPr.append(sh)

def part_band(d, seg):
    name, time = PARTS[seg]
    t = d.add_table(rows=1, cols=1); t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.rows[0].cells[0]; shade(c, '945A52')
    p = c.paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(name + '   ·   ' + time); r.bold = True; r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF); r.font.size = Pt(12)
    d.add_paragraph()

def para(d, text, *, bold_label=None, italic=False, color=None, size=None, indent=None, bullet=False):
    p = d.add_paragraph(style='List Bullet' if bullet else None)
    if indent is not None:
        p.paragraph_format.left_indent = Cm(indent)
    if bold_label:
        r = p.add_run(bold_label + ' '); r.bold = True; r.font.color.rgb = RED if bold_label.startswith('HOST') else BLUE
        if size: r.font.size = Pt(size)
    r = p.add_run(text); r.italic = italic
    if color: r.font.color.rgb = color
    if size: r.font.size = Pt(size)
    return p

def row_heading(d, row):
    d.add_heading(('%s. ' % row['n'] if not row['n'].startswith('5 ') else row['n'] + ' · ') + row['title'], level=2)

def walk_rows(d, fn):
    for row in ROWS:
        if row.get('part') is not None:
            part_band(d, row['part'])
        fn(d, row)

def labelled(d, label, items, color=None):
    items = [i for i in items if i]
    if not items:
        return
    p = d.add_paragraph(); p.paragraph_format.space_after = Pt(1); p.paragraph_format.keep_with_next = True
    r = p.add_run(label); r.bold = True; r.font.size = Pt(10); r.font.color.rgb = color or GREY
    for i in items:
        q = d.add_paragraph(style='List Bullet'); q.paragraph_format.space_after = Pt(1)
        rr = q.add_run(i); rr.font.size = Pt(10.5)

def cat_items(row, cats):
    out = []
    for s in row['seg']:
        for c, t in lines(s):
            if c in cats and not bare_label(t):
                out.append(strip_label(t))
    return out

def credits(row):
    out = []
    for s in row['seg']:
        for c, t in lines(s):
            if CREDIT.match(t) or re.match(r'^(Prayer Leader|Performer|Speaker|Edited by|Editor|Photo & Video|By|Lyrics|Music & Chords|Clips collected)', t):
                out.append(t)
    return out

def screen_cues_for(row):
    n = row['n']
    key = n.split(' ')[0]
    sub = None
    if n.startswith('5 '):
        sub = n.split('Cue ')[1]
    out = []
    for c in CUES:
        r = c['row']
        base = r.split(' ')[0]
        if key == '2':
            ok = base in ('2', '2A', '2B', '2C', '2D', '2E')
        elif sub:
            ok = (r == '5 · ' + sub) or (sub == '1' and r == '5')
        else:
            ok = base == key
        if ok:
            out.append('S%02d  %s' % (c['n'], c['label']))
    return out

# ================================================================ 1. HOST SCRIPT
def build_host():
    d = new_doc()
    cover(d, 'Host Script', ['Host: JV Cruz', 'HOST lines are yours to read. Italic grey lines are stage directions: what is happening around you, not lines to read.'])
    def fn(d, row):
        row_heading(d, row)
        cr = credits(row)
        if cr:
            para(d, ' · '.join(cr), italic=True, color=GREY, size=9.5)
        for s in row['seg']:
            if SEGS[s]['h'].startswith(('A. ', 'B. ', 'C. ', 'D. ', 'E. ')) and s in (12, 13, 14, 15, 16):
                d.add_heading(SEGS[s]['h'].title().replace('&', '&'), level=3)
            for c, t in lines(s):
                if CREDIT.match(t) or re.match(r'^(Prayer Leader|Performer|Speaker|Edited by|Editor|Photo & Video|By|Lyrics|Music & Chords|Clips collected)', t):
                    continue
                if c == 'host':
                    m = re.match(r'^(HOST(?: AFTER AVP| \(after AVP\)| \(close\))?|Host)\s*:\s*', t)
                    if m:
                        para(d, t[m.end():], bold_label='HOST:')
                    elif re.match(r'^(Mr\.|Mrs\.|Ms\.|Dr\.|Engr\.)|^[A-Z][a-z]+ [A-Z]\. |^[A-Z][a-z].* & [A-Z]', t) and len(t) < 90 and not t.endswith(('!', '.', '”')):
                        para(d, t, indent=0.8, size=11).runs[0].bold = True
                    elif t.startswith('('):
                        para(d, t, italic=True, color=GREY)
                    else:
                        para(d, t)
                elif c == 'tommy':
                    m = re.match(r'^TOMMY\s*:\s*', t)
                    if m:
                        para(d, t[m.end():], bold_label='TOMMY:', italic=True, color=BLUE)
                    else:
                        para(d, t, italic=True, color=GREY)
                elif c == 'coord':
                    if bare_label(t):
                        continue
                    para(d, '▸ ' + strip_label(t), italic=True, color=GREY, size=10)
                elif c == 'couple':
                    if t.startswith('SUGGESTED'):
                        para(d, '▸ Tommy & Jeyan give their short thank-you message (about 1 minute).', italic=True, color=GREY, size=10)
    walk_rows(d, fn)
    d.save(os.path.join(OUT, '1 - Host Script.docx'))

# ================================================================ 2. LIGHTS & SOUND
def team_section(d, seg, title):
    d.add_heading(title, level=2)
    for c, t in lines(seg):
        if bare_label(t):
            continue
        q = d.add_paragraph(style='List Bullet'); q.add_run(strip_label(t)).font.size = Pt(10.5)

def build_ls():
    d = new_doc()
    cover(d, 'Lights, Sound & Effects', ['For the lighting operator, sound operator, special effects (fog) technician and DJ.',
                                          'Each cue lists what the host says just before it, then the lighting and sound for that moment.',
                                          'On-the-day coordinator Rose Ann Villasis calls every GO signal.'])
    d.add_heading('Your teams', level=1)
    team_section(d, 3, 'Sound operator'); team_section(d, 4, 'Lighting operator')
    team_section(d, 5, 'Special effects operator (fog)'); team_section(d, 6, 'DJ – Part 3 and music support')
    d.add_heading('Cues', level=1)
    def fn(d, row):
        row_heading(d, row)
        cr = [c for c in credits(row) if CREDIT.match(c)]
        if cr:
            para(d, ' · '.join(cr), italic=True, color=GREY, size=9.5)
        para(d, row['h'], bold_label='HOST:', size=10)
        labelled(d, 'LIGHTS & EFFECTS', cat_items(row, ('lights',)), ROSE)
        snd = [i for i in cat_items(row, ('sound',)) if not CREDIT.match(i)]
        labelled(d, 'SOUND & MUSIC', snd or [row['s']], BLUE)
        labelled(d, 'ON STAGE', cat_items(row, ('coord',))[:6])
    walk_rows(d, fn)
    d.add_heading('DJ cue sheet – Part 3', level=1)
    for c, t in lines(58):
        q = d.add_paragraph(style='List Bullet'); q.add_run(t)
    d.add_heading('Rehearsal checklist', level=1)
    take = False
    for c, t in lines(59):
        if t in ('STAGE & SOUND', 'DANCE FLOOR & LIGHTING'):
            take = True; d.add_heading(t.title(), level=3); continue
        if t in ('LED WALL & AVP', 'FINAL COORDINATION'):
            take = False; continue
        if take:
            q = d.add_paragraph(style='List Bullet'); q.add_run(t)
    d.save(os.path.join(OUT, '2 - Lights, Sound & Effects.docx'))

# ================================================================ 3. TECHNICAL BOOTH
def build_tech():
    d = new_doc()
    cover(d, 'Technical Booth – LED Wall, AVPs & Photo Hunt', ['For the LED wall / AVP playback operator and the photo hunt operators.', 'On-the-day coordinator Rose Ann Villasis calls every GO signal.'])
    d.add_heading('Your teams', level=1)
    team_section(d, 2, 'LED wall / AVP playback operator (c/o Ibarra)')
    team_section(d, 8, 'Photo hunt / contest operators')
    d.add_heading('The screen show (runs from the website)', level=1)
    for t in [
        'All LED wall visuals are in one show: ' + SHOW_URL + ' (and the same show as an offline folder on the booth laptop, in case the internet drops).',
        'On the booth laptop, open the control page, click “Open screen window”, drag that window onto the LED wall display and press F11 for full screen.',
        'Advance with the NEXT button, the space bar or the right arrow. Back with the left arrow. B = black screen, M = monogram (standby). Each cue below lists its screen cue number (S01, S02…).',
        'Videos (AVPs) play inside the show. Until the final files are in, each AVP shows a placeholder card. Any AVP can also be loaded from a file on the laptop with “Load file” next to the cue (use this for the SDE on the day).',
        'The live photo wall and the photo contest screens need internet: they show tomyjeyan.com/photos/screen inside the show. The photo hunt operator runs voting from tomyjeyan.com/photos/control on a phone.',
    ]:
        q = d.add_paragraph(style='List Bullet'); q.add_run(t)
    d.add_heading('Cues', level=1)
    def fn(d, row):
        row_heading(d, row)
        para(d, row['h'], bold_label='HOST:', size=10)
        labelled(d, 'SCREEN CUES', screen_cues_for(row), ROSE)
        labelled(d, 'LED WALL / AVP', cat_items(row, ('tech',)), BLUE)
    walk_rows(d, fn)
    d.add_heading('All screen cues in order', level=1)
    t = d.add_table(rows=1, cols=3); t.style = 'Light Grid Accent 2'
    for i, h in enumerate(('Cue', 'Item', 'What shows')):
        t.rows[0].cells[i].text = h
    for c in CUES:
        cells = t.add_row().cells
        cells[0].text = 'S%02d' % c['n']; cells[1].text = c['row']; cells[2].text = c['label']
    d.add_heading('AVP playback checklist', level=1)
    for c, t2 in lines(57):
        q = d.add_paragraph(style='List Bullet'); q.add_run(t2)
    d.add_heading('Rehearsal checklist – LED wall & AVP', level=1)
    take = False
    for c, t2 in lines(59):
        if t2 == 'LED WALL & AVP':
            take = True; continue
        if t2 == 'STAGE & SOUND':
            break
        if take:
            q = d.add_paragraph(style='List Bullet'); q.add_run(t2)
    d.save(os.path.join(OUT, '3 - Technical Booth (LED, AVP & Photo Hunt).docx'))

# ================================================================ 4. COORDINATOR
def build_coord():
    d = new_doc()
    cover(d, 'Coordinator & Stage Manager Run Sheet', ['Every cue for every team, in program order. Rose Ann Villasis calls every GO signal.', 'Head coordinator: Elaine M. Botabara'])
    d.add_heading('Notes for the coordinator', level=1)
    for t in ['Use the wands from the church at the reception as well.',
              'Money Tree: medal-type ribbon dance (item 16C, Dance of Blessings).',
              'Food for Tommy & Jeyan before the reception starts.',
              'Videos from family and friends abroad: deadline November 30, 2026 (item 19).',
              'Take-out boxes and chicha.',
              'Two groomsmen and bridesmaid pairs differ from church on purpose. Church: Axl & Louise (veil sponsors), Travis & Ceijas-Lyn. Reception: Axl & Ceijas-Lyn, Travis & Louise. The walking order also differs: follow this run sheet at the reception and the missalette at church.',
              'Part 2 has about 18 segments plus a 150-person buffet, so it may run 20–30 minutes over. Tommy & Jeyan are keeping every segment. Plan for Part 3 possibly starting later, and help keep speeches to the 2-minute limit (item 18).',
              'The civil wedding reveal (item 5, cue 2B) and the “surprise number” (item 25B) are surprises: keep them off the printed program.']:
        q = d.add_paragraph(style='List Bullet'); q.add_run(t)
    d.add_heading('Teams', level=1)
    for seg, title in ((7, 'Stage manager / on-the-day coordinator: Rose Ann Villasis'), (2, 'LED wall / AVP playback: Ibarra, with Rose Ann Villasis'), (3, 'Sound: Tropical Bloom (all music before Part 3)'), (4, 'Lighting: Tropical Bloom'),
                       (5, 'Special effects (fog): Tropical Bloom'), (6, 'DJ: Albert Cifra (Part 3 only)'), (8, 'Photo hunt operators')):
        team_section(d, seg, title)
    d.add_heading('Run sheet', level=1)
    def fn(d, row):
        row_heading(d, row)
        cr = credits(row)
        if cr:
            para(d, ' · '.join(cr), italic=True, color=GREY, size=9.5)
        para(d, row['c'], bold_label='STANDBY:', size=10.5)
        para(d, row['h'], bold_label='HOST:', size=10)
        labelled(d, 'STAGE & ACTIONS', [i for i in cat_items(row, ('coord',)) if not re.match(r'^(Prayer Leader|Performer|Speaker|Edited|Editor|Photo & Video|By:|Lyrics|Music & Chords|Clips collected)', i)])
        labelled(d, 'SCREEN', screen_cues_for(row), ROSE)
        labelled(d, 'LIGHTS & EFFECTS', [row['l']], ROSE)
        labelled(d, 'SOUND', [row['s']], BLUE)
    walk_rows(d, fn)
    d.add_heading('Final rehearsal & safety checklist', level=1)
    for c, t in lines(59):
        if t.isupper() and len(t) < 30:
            d.add_heading(t.title(), level=3)
        else:
            q = d.add_paragraph(style='List Bullet'); q.add_run(t)
    d.save(os.path.join(OUT, '4 - Coordinator Run Sheet.docx'))

# ================================================================ 5. SUMMARY TABLE
def build_table():
    d = new_doc(landscape=True)
    p = d.add_paragraph(); r = p.add_run('TOMMY & JEYAN · Reception Cue Summary'); r.bold = True; r.font.size = Pt(16); r.font.color.rgb = ROSE
    p = d.add_paragraph(); r = p.add_run('December 27, 2026 · Gallio Events Hall · One row per cue. Host column is a summary; the full lines are in the Host Script. S-numbers are screen show cues.')
    r.font.size = Pt(9); r.font.color.rgb = GREY
    cols = ('#', 'Segment', 'Host (summary)', 'Lights & effects', 'Sound & music', 'Technical (screen)', 'Coordinator')
    widths = (Cm(1.3), Cm(3.4), Cm(4.6), Cm(3.9), Cm(3.9), Cm(4.4), Cm(5.4))
    t = d.add_table(rows=1, cols=len(cols)); t.style = 'Table Grid'; t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    hdr = t.rows[0]
    trPr = hdr._tr.get_or_add_trPr(); th = OxmlElement('w:tblHeader'); th.set(qn('w:val'), 'true'); trPr.append(th)
    for i, h in enumerate(cols):
        c = hdr.cells[i]; c.width = widths[i]; shade(c, '945A52')
        rr = c.paragraphs[0].add_run(h); rr.bold = True; rr.font.size = Pt(9); rr.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    for row in ROWS:
        if row.get('part') is not None:
            name, time = PARTS[row['part']]
            cells = t.add_row().cells
            m = cells[0].merge(cells[-1]); shade(m, 'F1E4DF')
            rr = m.paragraphs[0].add_run(name + '  ·  ' + time); rr.bold = True; rr.font.size = Pt(9.5); rr.font.color.rgb = ROSE
        cells = t.add_row().cells
        sc = [s.split('  ')[0] for s in screen_cues_for(row)]
        tech = row['t'] + ((' [' + ', '.join(sc) + ']') if sc else '')
        vals = (row['n'], row['title'], row['h'], row['l'], row['s'], tech, row['c'])
        for i, v in enumerate(vals):
            cells[i].width = widths[i]
            rr = cells[i].paragraphs[0].add_run(v); rr.font.size = Pt(8.5)
            if i in (0, 1):
                rr.bold = True
    d.save(os.path.join(OUT, '5 - Cue Summary Table.docx'))

build_host(); build_ls(); build_tech(); build_coord(); build_table()
print('done ->', OUT)
