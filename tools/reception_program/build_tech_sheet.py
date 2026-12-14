# -*- coding: utf-8 -*-
"""One document for lights, sound, AVP / LED and the DJ (replaces role docs 2, 3 and 6).

usage: py -I build_tech_sheet.py <out.docx>
The DJ plays in Part 3 only; every Part 1-2 track belongs to the sound operator.
"""
import os, re, sys
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from show_cues import CUES

ROSE, GREY, INK, WHITE = RGBColor(0x94, 0x5A, 0x52), RGBColor(0x5E, 0x57, 0x51), RGBColor(0x22, 0x1C, 0x18), RGBColor(255, 255, 255)
LIVE = 'LIVE. '
# same look as the old DJ Timeline: rose headers, pink bands, color only in the Music column
HEAD, BAND, LINE = '945A52', 'F3E9E4', 'CFC6BE'
BLUE, GREEN, PINK, STONE = 'D9E7F5', 'E6F0E4', 'F4E6DF', 'EEEAE6'
STATUS = {'PLAY MUSIC': BLUE, 'LIVE, then PLAY': BLUE, 'DJ PLAYS': BLUE, 'LOW MUSIC': GREEN, 'LIVE': PINK, 'LIVE + track': PINK,
          'AVP audio': STONE, 'Mics only': STONE, 'Music off': STONE, 'Testing': None}
def status(r):
    n, snd = r[0], r[5]
    if len(r) > 7: return 'Music off' if r[1] == 'Music ends' else 'DJ PLAYS'
    if r[1].startswith('Sound, light'): return 'Testing'
    if n in ('1', '24', '25'): return 'LOW MUSIC'
    if n == '12': return 'LIVE, then PLAY'
    if n in ('13A', '15'): return 'LIVE + track'
    if snd.startswith(LIVE): return 'LIVE'
    if snd.startswith(('AVP audio', 'SDE audio')): return 'AVP audio'
    if snd.startswith('Music off'): return 'Mics only'
    assert snd.startswith('PLAY'), r
    return 'PLAY MUSIC'

# (#, moment, length, start signal, lights, sound, screen)
PRE = [
 ('–', 'Sound, light and LED check', 'before 4:15', 'Exact time from Rose Ann. Done by 4:15 PM: the couple has the hall for photos 4:15–4:35.',
  'Test spotlights, lanterns, tunnel, staircase and fog.', 'Test every mic, instrument line, the AVP audio feed and the DJ’s line.', 'S01 Monogram on standby. Test every video with sound.'),
 ('–', 'Guest arrival', '4:40–5:00', 'Talisay Hall doors open, 4:40 PM',
  'Comfortable, warm gold.', 'PLAY the cocktail set (section 3) at background volume. Fade it out completely at the 4:55 five-minute call.', 'S02 Live photo wall.'),
]
P1 = [
 ('1', 'Welcome Remarks', '~5 min', 'Host on stage, 5:00 PM',
  'Ballroom 50–60%, warm gold. Stage spotlight ready.', 'PLAY a soft instrumental under the host. Fade out on “Let the celebration begin!”', 'S03 Welcome title. S04 Photo hunt QR during the host’s challenge.'),
 ('2', 'Entrance of the Entourage', '~12 min', '“Let the celebration begin!”',
  'Tunnel lights ON. Warm spotlights follow each group. Keep the paths visible. Ballroom back to comfortable at the end.', LIVE + '“A Sky Full of Stars”, piano (Sheryl Ann). Host mic.', 'S05 Title. S06–S10 one name card per group, as the host calls it.'),
 ('3', 'Opening Prayer', '~3 min', 'Host calls Anthony Mark Botabara',
  'Soft stage spotlight.', LIVE + 'Soft piano transition, then silence. Prayer mic.', 'S11 Opening Prayer.'),
 ('4', 'AVP: The TJ Love Story', '~5 min', '“…THE TJ LOVE STORY!”',
  'Dim to 10–20%, safety lights on. Restore after.', 'AVP audio only. No house music.', 'S12 Title. S13 PLAY AVP on GO, then fade out.'),
 ('5 · Cue 1', 'Grand Entrance: preparation', '~12 min for all of item 5', '“…let us begin this magical moment.”',
  'Ballroom about 30%. Tunnel ON. Staircase soft. Lanterns and fog ready.', LIVE + '“I See the Light”: piano intro (Sheryl Ann). Guitar (Emil) and duet mics (Teddy and Gem) ready.', 'S14 Lantern visual. Keep it subtle.'),
 ('5 · Cue 2', 'Tommy’s entrance', '', '“…the groom, TOMMY!”',
  'Spotlight on Tommy. Tunnel glows warm.', LIVE + 'Piano continues. Tommy’s handheld mic ready.', 'Hold S14.'),
 ('5 · Cue 2B', 'Tommy’s speech and reveal. SURPRISE: KEEP SECRET', '', 'Tommy starts speaking',
  'Spotlight stays on Tommy. The staircase spotlight waits for his last line, “…JEYAN!”', LIVE + 'Piano softly under the speech. Tommy’s mic live.', 'S15 Civil wedding photo on “On December 27, 2024…”. S16 back to lanterns before his last line.'),
 ('5 · Cue 3', 'Jeyan’s reveal', '', 'Tommy’s last line, “…JEYAN!”',
  'Spotlight at the top of the stairs, then follow Jeyan. Lanterns light top, middle, bottom as she comes down. Keep all steps visible. No fog on the stairs.', LIVE + 'Piano up. Duet enters at the rehearsed point.', 'Hold S16.'),
 ('5 · Cue 4', 'The meeting', '', 'They meet at the center',
  'Spotlights merge. All lanterns warm gold. Champagne-gold floor wash. Start low fog at the meeting point.', LIVE + 'Duet builds to the highlight. Host mic.', 'Hold S16 (names and soft gold visual).'),
 ('5 · Cue 5', 'Walk to the dance floor', '', 'Host leads the applause',
  'Two follow spots to the center of the floor.', LIVE + 'Song continues to the end. Host mic.', 'S17 A Lifetime Begins Today.'),
 ('6', 'Couple’s First Dance', '~6 min', 'Couple in position',
  'Dim, gold and champagne. Spotlight on the couple. Gentle low fog; never enough to make the floor slippery. Brighten slowly at the end.', LIVE + '“I Was Made for Lovin’ You”: two violins (Tommy, then Dr. Sherwin), piano (Sheryl Ann), duet (Ernesto Luis and Janelle).', 'S18 Couple photos. S19 Couple’s names at the end.'),
 ('7', 'AVP: The Journey, The US Trip', '~5 min', '“…THE JOURNEY: THE US TRIP.”',
  'Dim, stage and floor low. Restore after.', 'AVP audio only.', 'S20 Title. S21 PLAY AVP on GO, then fade out.'),
 ('8', 'EL YOU: Soaring with TJ', '~8 min', '“Let us welcome Tommy and Jeyan!”',
  'Warm gold stage. Soft spotlight on the performers.', LIVE + 'Mics for Tommy and Jeyan, instrument lines for the band.', 'S22 Title. S23 Lyrics: step through with the song. Monogram after.'),
 ('9', 'Father & Daughter Dance', '~5 min', 'Both in position, then GO',
  'Dim. Soft spotlight on Jeyan and her father. Gold floor wash.', 'AVP audio: “Fathers and Daughters” is inside the video. Keep a backup track loaded.', 'S24 Title. S25 PLAY AVP on GO.'),
 ('10', 'Mother & Son Dance', '~4 min', 'Both in position, then GO',
  'Dim. Soft spotlight on Tommy and his mother. Gold floor wash.', 'AVP audio: “The Man You’ve Become” is inside the video. Keep a backup track loaded.', 'S26 Title. S27 PLAY AVP on GO.'),
]
P2 = [
 ('11', 'Prayer Before Dinner', '~3 min', 'Host calls Jerelene Joy Halog',
  'Dining level. Spotlight on the prayer leader.', 'Music off. Prayer mic.', 'S28 Dinner & Blessings.'),
 ('12', 'Dinner & Photos with the Couple', '~45 min', '“Dinner is served”',
  'Comfortable dining lighting. Keep the stage lit for table photos.', LIVE + 'Piano for the first half. When Sheryl Ann stops to eat, PLAY the dinner set (section 3), low, because the host calls tables the whole time.', 'S29 Live photo wall.'),
 ('13', 'Flute Serenade: Joy Santiago', '~4 min', 'Host’s intro',
  'Spotlight on the performer.', LIVE + 'Fade the dinner set out at the host’s intro. Flute mic.', 'S30 Title.'),
 ('13A', '“Defying Gravity”: Hershey Gonzales', '~5 min', 'Host’s intro',
  'Spotlight on the performer.', LIVE + 'Vocal mic. PLAY Hershey’s accompaniment track; get the file before the day.', 'S31 Title.'),
 ('14', 'Wedding Toast: Hannah Santioque', '~4 min', 'Host’s intro',
  'Spotlight on Hannah.', 'Music off. Handheld mic.', 'S32 A Toast.'),
 ('15', 'A Song for the Newlyweds: Dr. Ann Jaymee Esparagoza', '~4 min', 'Host’s intro',
  'Spotlight on the singer.', LIVE + 'Vocal mic. If there is an accompaniment track, get the file before the day and PLAY it.', 'S33 Title.'),
 ('16A', 'Cake Slicing & Couple’s Toast', '~4 min', 'Couple at the cake table',
  'Cake table spotlight ON.', LIVE + 'Soft celebratory piano (Sheryl Ann).', 'S34 Title.'),
 ('16B', 'Bouquet Toss, then Paper Airplane Toss', '~6 min', 'Guests gathered on the floor',
  'Festive. Dance floor lights ON.', 'PLAY “Single Ladies” for the bouquet, then “Come Fly with Me” for the airplanes. Short cheer on each catch, then lower for the host.', 'S35 Title.'),
 ('16C', 'Dance of Blessings (Money Tree)', '~8–10 min', 'Host invites the guests',
  'Warm gold on the dance floor.', 'PLAY the three Dance of Blessings songs (section 3) back to back, with no gap.', 'S36 Title.'),
 ('17', '“Grow Old with You”: Victoria Jade Frias', '~4 min', 'Host’s intro',
  'Spotlight on the performer.', LIVE + 'Vocal and piano mics.', 'S37 Title.'),
 ('18', 'Special Messages (5 speakers)', '~12 min', 'Host calls each speaker',
  'Spotlight on each speaker.', 'Music off. Speech mic.', 'S38 Title. S39–S43 each speaker’s name card before their turn.'),
 ('19', 'AVP: Messages from Afar', '~5–10 min', 'End of the host’s intro, then GO',
  'Dim to 10–20%, safety lights on. Restore after.', 'AVP audio only.', 'S44 Title. S45 PLAY AVP on GO. S46 Thank You for Your Love.'),
 ('20', 'Botabara Cousins: “I’m Yours”', '~4 min', 'Host’s intro',
  'Warm spotlight on the group.', LIVE + 'Guitar (Emil), ukulele (Axl John), beatbox mic (Alvin).', 'S47 Title.'),
 ('22', 'Same-Day Edit', '~5 min', 'End of the host’s intro, then GO',
  'Dim to 10–20%. Restore after.', 'SDE audio only.', 'S48 Title. S49 PLAY the SDE on GO (load ALCEEO’s file and test it early). S50 Photo contest screen, voting 1–3.'),
 ('23', 'Messages from the Family & Couple', '~10 min', 'Host calls each speaker',
  'Warm spotlight on each speaker. Restore at the end.', 'Music off. Handheld mics.', 'S51 Title. S52 Father of the Groom. S53 Mother of the Bride. S54 Tommy & Jeyan.'),
 ('24', 'Thank-You: Families, Sponsors & Suppliers', '~4 min', 'Host starts',
  'Warm spotlight on the host.', 'PLAY a soft instrumental under the host.', 'S55 With Gratitude. Photo hunt operators open voting 4–6.'),
 ('24A', 'Photo Hunt Winners (6 moments)', '~8 min', 'Voting closed',
  'Warm spotlight on the host. Ballroom comfortable.', 'PLAY a light upbeat bed. Drumroll before each winner, then a 3–5 second celebration sound. Lower for the host.', 'S56 Photo contest screen: shortlist, then winner, for each moment.'),
 ('25', 'Thank-You from Tommy & Jeyan', '~2 min', 'Host hands over',
  'Spotlight on the couple, warm gold.', 'PLAY a soft bed, faded right down while they speak.', 'S57 A Heartfelt Thank You. S58 Thank You.'),
 ('25A', 'Closing Prayer: Joval Santioque', '~2 min', 'Host asks everyone to rise',
  'Dimmed and warm. Soft spotlight on the prayer leader.', 'Music off. Prayer mic.', 'S59 Closing Prayer.'),
 ('25B', '“Surprise number”. KEEP SECRET', '~3 min', 'Host announces one last performer',
  'Bring up the dance floor as guests gather.', 'PLAY a fun build-up (drumroll, or the intro of “The Final Countdown”) while the host brings everyone to the floor. The “performer” is the guests. Stop on “it’s YOU!” and open the DJ’s line.', 'S60 Teaser. S61 IT’S YOU!'),
]
# Part 3 rows carry a DJ column
P3 = [
 ('26', 'Transition to the Grand After Party', '', '“Welcome to The Grand After Party!”, then Rose Ann’s GO',
  'Romantic gold changes to party lighting. Dance floor ON.', 'House music off. DJ’s line and host mic live.', 'S62 Part 3 title.', 'START on GO: “I Gotta Feeling”.'),
 ('27', 'DJ Party Set', 'until ~9:45', 'Follows the opener',
  'Party effects, matched to the DJ.', 'Watch the overall level. Host mic ready.', 'S63 Party visuals (loop), with couple photos.', 'Play the party set (section 4). Lower the music whenever the host needs the mic.'),
 ('28', 'Final Thank-You & Closing', '~5 min', 'Host takes the mic',
  'Warm gold. Keep the couple and host visible. Floor stays ON.', 'Host mic live.', 'S64 Final thank-you screen.', 'Lower for the host’s last thank-you. Then “(I’ve Had) The Time of My Life”, and “A Sky Full of Stars” as the last song.'),
 ('–', 'Music ends', '10:00 PM', 'Rose Ann confirms the cut-off with Gallio',
  'House lights up for a safe exit.', 'Music off.', 'S01 Monogram, or hold S64.', 'Hard stop.'),
]
SONGS = [
 ('8:30', 'Opener', 'I Gotta Feeling (Black Eyed Peas)'),
 ('8:30', 'Everybody on the floor', 'Uptown Funk (Mark Ronson ft. Bruno Mars) · Don’t Stop ’Til You Get Enough (Michael Jackson) · I Just Might (Bruno Mars) · Dancing in the Moonlight (Toploader)'),
 ('8:45', 'Titos and titas', 'September (Earth, Wind & Fire) · Dancing Queen (ABBA) · I Wanna Dance with Somebody (Whitney Houston) · Love Never Felt So Good (Michael Jackson & Justin Timberlake) · I Want You Back (The Jackson 5) · Don’t Stop Me Now (Queen)'),
 ('9:00', 'Group dances and OPM', 'Otso Otso (Bayani Agbayani) · Macarena (Los del Río) · Sumayaw, Sumunod (VST & Company) · Pantropiko, Salamin Salamin and Blink Twice (BINI)'),
 ('9:15', 'Throwbacks', 'Take On Me (a-ha) · Viva La Vida (Coldplay) · Mr. Blue Sky (Electric Light Orchestra)'),
 ('9:30', 'Today’s hits', 'Golden (HUNTR/X) · Soda Pop (Saja Boys) · APT. (ROSÉ & Bruno Mars) · Levitating (Dua Lipa)'),
 ('9:40', 'Singalong', 'Pasilyo (SunKissed Lola) · Don’t Look Back in Anger (Oasis)'),
 ('9:50', 'Finale, after the host’s closing', '(I’ve Had) The Time of My Life (Bill Medley & Jennifer Warnes) · A Sky Full of Stars (Coldplay), last song'),
]
HOUSE = [
 ('Guest arrival (hall doors 4:40–5:00) and second half of dinner', 'OPM: Palagi (TJ Monterde & KZ Tandingan) · Tingin and Misteryoso (Cup of Joe) · Ikaw at Ako (Johnoy Danao) · Tahanan (Adie) · Marilag (Dionela) · Sundo (Imago) · Bawat Piyesa (Munimuni) · Your Universe (Rico Blanco)'),
 ('', 'English: Risk It All (Bruno Mars) · blue (yung kai) · Man I Need (Olivia Dean) · Kiss Me (Sixpence None the Richer) · Until I Found You (Stephen Sanchez) · Glue Song (beabadoobee) · Put Your Records On (Corinne Bailey Rae) · Here Comes the Sun and In My Life (The Beatles) · Fly Me to the Moon (Frank Sinatra)'),
 ('Tosses (16B)', 'Single Ladies (Beyoncé) · Come Fly with Me (Frank Sinatra)'),
 ('Dance of Blessings (16C)', 'So Easy (To Fall In Love) (Olivia Dean) · Every Summertime (NIKI) · How Deep Is Your Love (Bee Gees)'),
 ('Also have ready', 'Soft instrumentals for items 1, 24 and 25 · upbeat bed, drumroll and celebration sound for 24A · build-up for 25B · accompaniment tracks for 13A and 15 · backup tracks of “A Sky Full of Stars” (piano), “I See the Light”, “Fathers and Daughters” and “The Man You’ve Become”, played only if Rose Ann asks'),
]

d = Document()
s = d.sections[0]; s.orientation = WD_ORIENT.LANDSCAPE; s.page_width, s.page_height = Cm(29.7), Cm(21)
s.left_margin = s.right_margin = Cm(1.5); s.top_margin = Cm(1.5); s.bottom_margin = Cm(1.4)
def font(st, size, color=INK, bold=None):
    st.font.name = 'Calibri'; st.font.size = Pt(size); st.font.color.rgb = color
    if bold is not None: st.font.bold = bold
    rf = st.element.get_or_add_rPr().get_or_add_rFonts()
    for a in list(rf.attrib):
        if 'heme' in a: del rf.attrib[a]
    for a in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'): rf.set(qn(a), 'Calibri')
font(d.styles['Normal'], 11); d.styles['Normal'].paragraph_format.space_after = Pt(4)
for n, sz in (('Title', 22), ('Heading 1', 15), ('Heading 2', 12)):
    font(d.styles[n], sz, ROSE, True); pf = d.styles[n].paragraph_format
    pf.space_before = Pt(0 if n == 'Title' else 12); pf.space_after = Pt(4); pf.keep_with_next = True
b = d.styles['Title'].element.pPr.find(qn('w:pBdr'))
if b is not None: d.styles['Title'].element.pPr.remove(b)
f = s.footer.paragraphs[0]; f.alignment = WD_ALIGN_PARAGRAPH.CENTER
def fr(t=None):
    r = f.add_run(t or ''); r.font.size = Pt(8.5); r.font.color.rgb = GREY; return r
fr('Tommy & Jeyan · December 27, 2026 · Lights, Sound, AVP & DJ · page ')
for k in ('begin', None, 'end'):
    r = fr()
    if k: e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), k)
    else: e = OxmlElement('w:instrText'); e.text = 'PAGE'
    r._r.append(e)

def shade(c, h):
    e = OxmlElement('w:shd'); e.set(qn('w:val'), 'clear'); e.set(qn('w:color'), 'auto'); e.set(qn('w:fill'), h); c._tc.get_or_add_tcPr().append(e)
KEYS = r'PLAY|START|SURPRISE: KEEP SECRET|KEEP SECRET|\bGO\b|S\d\d(?:–S\d\d)?'
def put(c, text, size=10, bold=False, color=None, italic=False, new=False):
    p = c.add_paragraph() if new else c.paragraphs[0]; p.paragraph_format.space_after = Pt(1)
    for part in re.split('(' + KEYS + ')', text):
        if not part: continue
        r = p.add_run(part); r.font.size = Pt(size); r.italic = italic
        r.bold = bold or bool(re.fullmatch(KEYS, part))
        if color is not None: r.font.color.rgb = color
        elif 'SECRET' in part: r.font.color.rgb = ROSE
def borders(t, color):
    b = OxmlElement('w:tblBorders')
    for side in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        e = OxmlElement('w:' + side)
        for k, v in (('val', 'single'), ('sz', '4'), ('space', '0'), ('color', color)): e.set(qn('w:' + k), v)
        b.append(e)
    t._tbl.tblPr.find(qn('w:tblLayout')).addprevious(b)
def flag(row, tag):
    e = OxmlElement(tag); e.set(qn('w:val'), 'true'); row._tr.get_or_add_trPr().append(e)
def table(heads, widths, rows, size=10, boldcols=(0,), greycols=(), musiccol=None):
    # a row given as a plain string becomes a pink band across the table
    t = d.add_table(rows=1, cols=len(heads)); t.style = 'Table Grid'; t.alignment = WD_TABLE_ALIGNMENT.CENTER; t.autofit = False
    borders(t, LINE)
    for g, w in zip(t._tbl.tblGrid.findall(qn('w:gridCol')), widths): g.set(qn('w:w'), str(int(w * 567)))
    flag(t.rows[0], 'w:cantSplit'); flag(t.rows[0], 'w:tblHeader')
    for i, h in enumerate(heads):
        c = t.rows[0].cells[i]; c.width = Cm(widths[i]); shade(c, HEAD)
        for j, ln in enumerate(h.split('\n')): put(c, ln, size if j == 0 else size - 1, j == 0, WHITE, new=j > 0); c.paragraphs[-1].paragraph_format.keep_with_next = True
    for row in rows:
        r = t.add_row(); flag(r, 'w:cantSplit')
        if isinstance(row, str):
            c = r.cells[0].merge(r.cells[-1]); shade(c, BAND); put(c, row, size, True, ROSE); c.paragraphs[0].paragraph_format.keep_with_next = True
            continue
        for i, v in enumerate(row):
            c = r.cells[i]; c.width = Cm(widths[i])
            if isinstance(v, tuple):
                put(c, v[0], size, True); put(c, 'Start: ' + v[1], size - 1, color=GREY, italic=True, new=True)
            elif i == musiccol:
                if STATUS[v]: shade(c, STATUS[v])
                put(c, v, size - 0.5, True)
            else: put(c, v, size, i in boldcols, GREY if i in greycols else None)
    d.add_paragraph().paragraph_format.space_after = Pt(0)
    return t
def heading(text, level, brk=False):
    h = d.add_heading(text, level); h.paragraph_format.page_break_before = brk
    return h
def callout(text):
    t = d.add_table(rows=1, cols=1); t.style = 'Table Grid'; t.alignment = WD_TABLE_ALIGNMENT.CENTER; t.autofit = False; borders(t, HEAD)
    t._tbl.tblGrid.find(qn('w:gridCol')).set(qn('w:w'), str(int(26.7 * 567)))
    c = t.rows[0].cells[0]; c.width = Cm(26.7); shade(c, BAND); put(c, text, 12, True, ROSE)
    pf = c.paragraphs[0].paragraph_format; pf.alignment = WD_ALIGN_PARAGRAPH.CENTER; pf.space_before = pf.space_after = Pt(4)
    d.add_paragraph().paragraph_format.space_after = Pt(0)
def bullets(items):
    for i in items:
        p = d.add_paragraph(style='List Bullet'); p.paragraph_format.space_after = Pt(2); p.add_run(i)

def center(text, style=None, size=None, bold=False, color=None):
    p = d.add_paragraph(style=style); p.alignment = WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.space_after = Pt(3); r = p.add_run(text)
    if size: r.font.size = Pt(size); r.bold = bold
    if color is not None: r.font.color.rgb = color
center('TOMMY & JEYAN', 'Title')
center('Wedding Reception · Lights, Sound, AVP & DJ', size=15, bold=True)
center('December 27, 2026 · Gallio Events Hall · Reception 5:00 PM – 10:00 PM (foyer from 3:00 PM, Talisay Hall doors 4:40 PM)', size=10.5, color=GREY)
callout('DJ Albert Cifra plays in Part 3 only. Tropical Bloom’s sound operator plays all music before that.')
heading('1. Who handles what', 1)
table(('Area', 'In charge', 'What they do'), (5.2, 6.6, 14.9), [
 ('Lights and effects', 'Tropical Bloom', 'Ballroom, stage, tunnel, staircase, lanterns, spotlights, dance floor and fog.'),
 ('Sound', 'Tropical Bloom', 'All mics, live performers and AVP audio, plus ALL music before Part 3: cocktails, dinner, tosses, Dance of Blessings and background music.'),
 ('AVP and LED wall', 'Ibarra, with on-the-day coordinator Rose Ann Villasis', 'Ibarra’s operator runs the videos and screens. Rose Ann gives the GO for each one.'),
 ('DJ', 'Albert Cifra', 'PART 3 ONLY, from 8:30 PM (possibly closer to 9:00) until 10:00 PM.'),
 ('GO signals', 'Rose Ann Villasis', 'Calls every GO for every team. Head coordinator: Elaine M. Botabara. Host: JV Cruz.'),
 ('Photo hunt voting', 'Rom D. Fronda Jr. and Axl John R. Mirabueno', 'Run the photo contest from a phone (items 22, 24 and 24A). Rom holds the phone while Axl performs in item 20.'),
], size=10.5, boldcols=(0, 1))
heading('Rules for everyone', 2)
bullets(['Wait for Rose Ann’s GO before every video, song and big lighting change.',
 'Never play music over a live performer, a speech, a prayer or an AVP.',
 'Lower the music as soon as the host lifts the mic.',
 'Clean versions only. There are lolos, lolas and kids in the room.',
 'Items 5 (Cue 2B) and 25B are surprises. Please do not mention them to guests.'])
heading('2. Cue sheet', 1, brk=True)
d.add_paragraph('Lengths are estimates. S-numbers are the screen cues in the LED show. There is no item 21.')
g = d.add_paragraph(); g.paragraph_format.space_after = Pt(6)
def chip(text, fill=None):
    x = g.add_run(text); x.font.size = Pt(10); x.bold = bool(fill)
    if fill is None: x.font.color.rgb = GREY; return
    e = OxmlElement('w:shd'); e.set(qn('w:val'), 'clear'); e.set(qn('w:color'), 'auto'); e.set(qn('w:fill'), fill); x._r.get_or_add_rPr().append(e)
chip('Colors of the “Music” column:  ')
for txt, fill, note in (('PLAY MUSIC', BLUE, 'press play'), ('LOW MUSIC', GREEN, 'soft, under the host'), ('LIVE', PINK, 'performers (and their track) only'), ('AVP audio / Mics only', STONE, 'no other music')):
    chip('\u00a0' + txt.replace(' ', '\u00a0') + '\u00a0', fill); chip(' ' + note + '    ')
H = ('#', 'Moment', 'Length', 'Music', 'Lights & effects\nTropical Bloom', 'Sound\nTropical Bloom', 'AVP / LED wall\nIbarra + Rose Ann Villasis')
mk = lambda rows: [(r[0].replace('–', '').replace('Cue ', 'Cue '), (r[1], r[3]), r[2], status(r), r[4], r[5].removeprefix(LIVE)) + tuple(r[6:]) for r in rows]
W = (1.4, 4.8, 1.9, 2.2, 5.4, 5.8, 5.2)
look = dict(greycols=(2,), musiccol=3)
table(H, W, ['BEFORE THE PROGRAM  ·  3:00 PM – 5:00 PM  (hall closed for the couple’s photos 4:15–4:35)'] + mk(PRE) + ['PART 1 – THE CELEBRATION OF LIGHT & LOVE  ·  5:00 PM – 6:30 PM'] + mk(P1)
      + ['PART 2 – DINNER, TOASTS, TRADITIONS & TRIBUTES  ·  6:30 PM – 8:30 PM  (may run 20–30 min over)'] + mk(P2), **look)
heading('Part 3 cues, with the DJ', 2, brk=True)
table(H + ('DJ\nAlbert Cifra',), (1.2, 4.5, 1.8, 2.0, 4.1, 3.5, 4.0, 5.6), ['PART 3 – THE GRAND AFTER PARTY  ·  8:30 PM – 10:00 PM  (may start closer to 9:00)'] + mk(P3), **look)
heading('3. Music before Part 3 (Tropical Bloom sound)', 1)
d.add_paragraph('Please load these before the day and keep the arrival and dinner music at background volume.')
table(('When', 'Songs'), (5.7, 21.0), HOUSE, size=10.5)
heading('4. DJ party set (Albert Cifra, Part 3 only)', 1, True)
callout('The songs in this document are just suggestions. You still have creative freedom as the DJ.')
d.add_paragraph('They come from Tommy & Jeyan’s own playlists. There are more songs here than you need, so you can read the crowd.')
table(('Around', 'Block', 'Songs'), (2.0, 5.2, 19.5), SONGS, size=10.5, boldcols=(0, 1))
bullets(['Before 4:15 PM: set up, test your line into the house system, and agree with Rose Ann on the GO signal. The couple has the hall for photos 4:15–4:35 and guests come in at 4:40.',
 'If Part 2 runs late: keep the opener, the group dances, the singalong and the finale, and shorten the rest.',
 'Please skip explicit versions and songs about breakups or cheating. Guest requests are fine if they are clean and upbeat.',
 'Save “A Sky Full of Stars” for the very end. It is also the song that opens the entourage.'])
heading('5. AVP and LED wall (Ibarra and Rose Ann Villasis)', 1, True)
bullets(['Everything on the LED wall is in one show: tomyjeyan.com/show-r8m3/. Open the control page on the booth laptop ONLY, because a second open copy can change the wall.',
 'Click “Open screen window”, drag that window to the LED wall and press F11. Keep the offline copy on the same laptop in case the internet drops.',
 'Next: NEXT button, space bar or right arrow. Back: left arrow. B: black screen. M: monogram.',
 'The photo wall and photo contest screens need internet.'])
heading('Videos, in order', 2)
table(('Item', 'Video', 'Screen cue', 'Made by'), (2.4, 11.5, 4.0, 8.8), [
 ('4', 'The TJ Love Story', 'S13', 'Tommy & Jeyan'), ('7', 'The Journey: The US Trip', 'S21', 'Axl John R. Mirabueno'),
 ('9', 'Father & Daughter Dance', 'S25', 'Tommy'), ('10', 'Mother & Son Dance', 'S27', 'Tommy'),
 ('19', 'Messages from Afar', 'S45', 'Tommy'), ('22', 'Same-Day Edit', 'S49, use “Load file”', 'ALCEEO, handed over on the day')], size=10.5)
heading('For every video', 2)
bullets(['The host introduces it. Rose Ann checks that lights and sound are ready, then gives the GO.',
 'Ibarra’s operator plays it full screen, watches it to the end, fades out and moves to the next screen.',
 'Test every video with sound before the reception, and keep a backup copy of each.'])
heading('6. Please confirm before the day', 1)
table(('Team', 'To confirm'), (5.7, 21.0), [
 ('Tropical Bloom', 'Low-lying fog and its operator · two follow spotlights · enough mics and instrument lines for the live numbers · lanterns that can light in three groups (top, middle, bottom) · names of the lighting and sound operators'),
 ('Ibarra', 'Name of the LED operator · LED wall resolution · audio cable from the booth laptop to the sound system'),
 ('Albert Cifra', 'Arrival time · equipment and power needed · where the DJ booth goes (not yet on the floor plan)'),
 ('Rose Ann Villasis', 'Sound check times · how GO signals will be given (radio, headset or hand signal) · when ALCEEO hands over the Same-Day Edit · exact music cut-off with Gallio')], size=10.5)

used = set()
for r in PRE + P1 + P2 + P3:
    for a, z in re.findall(r'S(\d\d)(?:–S(\d\d))?', r[6]): used |= set(range(int(a), int(z or a) + 1))
numbered = {c['n'] for c in CUES if isinstance(c['n'], int)}  # inserted cues (S03A) ride with their parent
missing = numbered - used
assert not missing and max(used) == len(numbered), missing
d.settings.element.find(qn('w:zoom')).set(qn('w:percent'), '100')
d.core_properties.title = 'Lights, Sound, AVP & DJ'; d.core_properties.author = 'Tommy & Jeyan'
d.save(sys.argv[1]); print('saved; all', len(CUES), 'screen cues covered; items', len(P1 + P2 + P3))
