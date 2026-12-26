# -*- coding: utf-8 -*-
"""Screen cues for the LED wall show. Single source for the web show (cues.js) and the
technical booth script. Each cue: id, row (program item number), label (operator list),
kind, and kind-specific fields.

kinds: standby | title | qr | names | reveal | video | lyrics | photowall | photos | party
"""
import json

SPONSOR_NINANG = ['Mrs. Emalyn E. Lira', 'Mrs. Cheryl Imelda V. Capinpin']
SPONSOR_PAIRS = [
    ['Mr. Patrick M. Santillan', 'Mrs. Ethel S. Santillan'],
    ['Mr. Benedicto L. Avila', 'Mrs. Luz S. Avila'],
    ['Mr. Joshua De Jesus Austria', 'Mrs. Karen Balasan Austria'],
    ['Mr. Jefferson Chan', 'Mrs. Sheila Mae Chan'],
    ['Mr. Christian Dino V. Diñoso', 'Mrs. Joana M. Diñoso'],
    ['Mr. René Ernst Tiefenauer Mueller', 'Mrs. Raquel Reyes Mueller'],
    ['Mr. Denley Cyder A. Mirabueno', 'Mrs. Grace Chua-Mirabueno'],
    ['Mr. Andrew Paul I. Montinola', 'Mrs. Analiza C. Chiapoco'],
    ['Mr. Godofredo P. Baja Jr.', 'Ms. Rosa Maria Q. Gonzales'],
]
GROOMSMEN = [
    ['Franco Emil B. de Dios', 'Gemela Marian A. David'],
    ['Rom D. Fronda Jr.', 'Abigail Cayabyab-Fereras'],
    ['Axl John R. Mirabueno', 'Ceijas-Lyn Y. Tagana'],
    ['Vaunn C. Maribao', 'Josett A. Romano'],
    ['Piolo G. Barletta', 'Vanessa Laureen A. Trinidad'],
    ['Betlee T. Barraquias', 'Marielle Joy K. Serania'],
    ['Jason S. Deichmann', 'Micca Ricka Raphaella T. Cantos'],
    ['Michael Ryan F. Somosot', 'Denise M. Beltran'],
    ['Julian Christopher A. Lopez', 'Michelle A. Alaras'],
    ['Travis Keinn T. Climacosa', 'Louise C. Litonjua'],
]

def T(id, row, label, title, sub=None, kicker=None, **kw):
    d = dict(id=id, row=row, label=label, kind='title', title=title)
    if sub: d['sub'] = sub
    if kicker: d['kicker'] = kicker
    d.update(kw)
    return d

def V(id, row, label, title, src, note, music=None):
    # music: the song under the AVP, shown on the placeholder card as `avpmusic` ('' = song not
    # chosen yet, "Song to follow"; None = no music line, for how-to and same-day videos).
    # Kept apart from a cue's `music` list (M(), songs the booth laptop plays).
    d = dict(id=id, row=row, label=label, kind='video', title=title, src=src, note=note)
    if music is not None: d['avpmusic'] = music
    return d

def M(*songs):
    """Songs the booth laptop plays with a cue (Dec 15, 2026: program music moved into the show).
    Each song is (title, file under media/music/). The files are not in the public repo: they
    go into the offline pack, or the operator loads them with "Load song file"."""
    return [dict(t=t, f='media/music/' + f) for t, f in songs]

SOFT = M(('Soft instrumental (song to choose)', 'soft-instrumental.mp3'))
DINNER = M(('Palagi – TJ Monterde & KZ Tandingan', 'dinner-01-palagi.mp3'), ('Tingin – Cup of Joe', 'dinner-02-tingin.mp3'),
           ('Misteryoso – Cup of Joe', 'dinner-03-misteryoso.mp3'), ('Ikaw at Ako – Johnoy Danao', 'dinner-04-ikaw-at-ako.mp3'),
           ('Tahanan – Adie', 'dinner-05-tahanan.mp3'), ('Marilag – Dionela', 'dinner-06-marilag.mp3'), ('Sundo – Imago', 'dinner-07-sundo.mp3'),
           ('Bawat Piyesa – Munimuni', 'dinner-08-bawat-piyesa.mp3'), ('Your Universe – Rico Blanco', 'dinner-09-your-universe.mp3'),
           ('Risk It All – Bruno Mars', 'dinner-10-risk-it-all.mp3'), ('blue – yung kai', 'dinner-11-blue.mp3'), ('Man I Need – Olivia Dean', 'dinner-12-man-i-need.mp3'),
           ('Kiss Me – Sixpence None the Richer', 'dinner-13-kiss-me.mp3'), ('Until I Found You – Stephen Sanchez', 'dinner-14-until-i-found-you.mp3'),
           ('Glue Song – beabadoobee', 'dinner-15-glue-song.mp3'), ('Put Your Records On – Corinne Bailey Rae', 'dinner-16-put-your-records-on.mp3'),
           ('Here Comes the Sun – The Beatles', 'dinner-17-here-comes-the-sun.mp3'), ('In My Life – The Beatles', 'dinner-18-in-my-life.mp3'),
           ('Fly Me to the Moon – Frank Sinatra', 'dinner-19-fly-me-to-the-moon.mp3'))

def LY(id, row, label, song, by, key, bg='lanterns'):
    return dict(id=id, row=row, label=label, kind='lyrics', song=song, by=by, lyrics=key, bg=bg)

CUES = [
    dict(id='standby', row='Pre', label='Standby – monogram', kind='standby'),
    dict(id='arrival-wall', row='Pre', label='Arrival – live photo wall (foyer 3:00, hall 4:40–5:00)', kind='photowall'),
    T('welcome', '1', 'Welcome title', 'Tommy & Jeyan', sub='December 27, 2026', kicker='The Celebration of Light & Love', music=SOFT),
    dict(V('photogame', '1', 'Photo game how-to video (28 s, host cues it)', 'How the photo hunt works', 'media/photo-game.mp4',
           'Plays when the host says “let’s watch this short video”. When it ends, press Next for the QR.'), insert=True),
    dict(id='photohunt', row='1', label='Photo hunt QR (host’s challenge)', kind='qr', title='Join our photo hunt',
         url='tomyjeyan.com/photos',
         moments=['Here Comes the Bride', 'The Grand Entrance', 'The First Dance', 'Happy Tears', 'Showstopper', 'Groufie with the Newlyweds']),
    # Dec 22: Light the Lanterns, the photo card game at /photos/card/ (reached from the same QR)
    dict(V('lanternsgame', '1', 'Light the Lanterns how-to video (27 s, host cues it)', 'How Light the Lanterns works', 'media/light-the-lanterns.mp4',
           'Plays when the host introduces the photo card game. When it ends, press Next for its QR.'), insert=True),
    dict(id='lanterns', row='1', label='Light the Lanterns QR (photo card game)', kind='qr', title='Light the Lanterns',
         url='tomyjeyan.com/photos', kicker='Same QR on your table',
         steps=['Tap “Light the Lanterns”', 'Type your name to get your card', 'Snap what each square asks for', 'First five to light a row win, plus the most lanterns lit'], insert=True),
    T('entourage', '2', 'Wedding Entourage title', 'Wedding Entourage', sub='“A Sky Full of Stars” · piano by Sheryl Ann B. de Dios · guitar by Edgardo A. de Dios'),
    dict(id='ent-sponsors', row='2A', label='Names – Principal Sponsors (ninangs + couples)', kind='names', title='Principal Sponsors',
         names=[[n] for n in SPONSOR_NINANG] + SPONSOR_PAIRS, dense=True),
    dict(id='ent-gm', row='2B', label='Names – Groomsmen & Bridesmaids', kind='names', title='Groomsmen & Bridesmaids', names=GROOMSMEN),
    dict(id='ent-honor', row='2C', label='Names – Best Men & Maids of Honor', kind='names', title='Best Men & Maids of Honor',
         names=[['Joval C. Santioque', 'Hannah C. Santioque'], ['Teddy M. Botabara', 'Dimples Jenna S. Collera']]),
    dict(id='ent-bearers', row='2D', label='Names – Bearers & Flower Girls', kind='names', title='Bearers & Flower Girls',
         names=[['Bea Bianca B. Botabara', 'Flower Girl'], ['Ernesto Luis B. de Dios', 'Coin Bearer'],
                ['Nina Ysabelle B. Botabara', 'Flower Girl'], ['Alvin P. Botabara', 'Bible Bearer'], ['Seansean B. Aspra', 'Ring Bearer']], roles=True),
    dict(id='ent-parents', row='2E', label='Names – Parents', kind='names', title='Parents of the Groom & Bride',
         names=[['Dr. Sherwin Tommy P. Botabara', 'Mrs. Elaine M. Botabara'], ['Engr. Joel M. Santioque', 'Mrs. Olivia C. Santioque']],
         captions=['Parents of the Groom', 'Parents of the Bride']),
    T('prayer', '3', 'Opening Prayer', 'Opening Prayer', sub='Anthony Mark P. Botabara'),
    T('lovestory-title', '4', 'TJ Love Story – title', 'The TJ Love Story'),
    V('lovestory', '4', 'TJ Love Story – AVP', 'The TJ Love Story', 'media/tj-love-story.mp4', 'Edited by Tommy & Jeyan', music=''),
    dict(id='entrance', row='5', label='Grand entrance – lantern visual', kind='standby', variant='entrance'),
    dict(id='reveal', row='5 · 2B', label='Civil wedding reveal (on “On December 27, 2024…”)', kind='reveal',
         photo='../images/story/us-met-2.webp', date='December 27, 2024', note='SURPRISE – only on Tommy’s line'),
    dict(id='entrance-2', row='5 · 2B', label='Back to lantern visual (before Tommy’s last line)', kind='standby', variant='entrance'),
    T('lifetime', '5 · 5', 'A Lifetime Begins Today', 'Tommy & Jeyan', sub='A lifetime begins today'),
    dict(id='firstdance', row='6', label='First dance – monogram (lantern visual)', kind='standby', variant='entrance'),
    T('names-after-dance', '6', 'Couple’s names', 'Tommy & Jeyan'),
    T('journey-title', '7', 'The Journey – title', 'The Journey', sub='The US Trip'),
    V('journey', '7', 'The Journey – AVP', 'The Journey: The US Trip', 'media/the-journey.mp4', 'Editor Axl John R. Mirabueno · Photo & video Joval Santioque · Music Franco Emil B. de Dios', music='Original score · Franco Emil B. de Dios'),
    T('elyou', '8', 'EL YOU – title', 'EL YOU', sub='Soaring with TJ', kicker='An original song by Tommy & Jeyan', credit='Music by Franco Emil de Dios & Janelle Bantuan'),
    dict(LY('lyrics-elyou', '8', 'Lyrics – EL YOU', 'EL YOU: Soaring with TJ', 'Tommy & Jeyan', 'el-you'),
         music=[{'t': 'EL YOU · Final, with vocals · 7:32', 'f': 'media/soaring/el-you-final.mp3', 'manual': True},
                {'t': 'EL YOU · Minus one, no vocals · 7:32', 'f': 'media/soaring/el-you-minus-one.mp3', 'manual': True}]),
    T('fd-title', '9', 'Father & Daughter – title', 'Father & Daughter Dance', sub='“Fathers and Daughters” · Michael Bolton'),
    V('fd', '9', 'Father & Daughter – AVP', 'Father & Daughter Dance', 'media/father-daughter.mp4', 'AVP made by Tommy · plays with the song', music='“Fathers and Daughters” · Michael Bolton'),
    T('ms-title', '10', 'Mother & Son – title', 'Mother & Son Dance', sub='“The Man You’ve Become” · Molly Pasutti'),
    V('ms', '10', 'Mother & Son – AVP', 'Mother & Son Dance', 'media/mother-son.mp4', 'AVP made by Tommy · plays with the song', music='“The Man You’ve Become” · Molly Pasutti'),
    T('dinner-prayer', '11', 'Dinner & Blessings', 'Dinner & Blessings', sub='Prayer before dinner · Jerelene Joy Halog'),
    dict(id='dinner-wall', row='12', label='Dinner – live photo wall (playlist after the piano)', kind='photowall',
         music=DINNER + [{'t': 'KUYA JV SINGS · Ikaw – Yeng Constantino, karaoke, male key · 4:31', 'f': 'media/music/ikaw-karaoke.mp3', 'manual': True}]),
    dict(T('flute', '13', 'Flute Serenade', 'Flute Serenade', sub='Joy Santiago'),
         music=[{'t': 'I Will Be Here · Steven Curtis Chapman, with singing · 4:24', 'f': 'media/music/i-will-be-here.mp3', 'manual': True}]),
    dict(T('defying', '13A', 'Defying Gravity – Hershey Gonzales', 'Defying Gravity', sub='Hershey Gonzales'),
         music=[{'t': 'Defying Gravity · Instrumental with backing vocals · 3:33', 'f': 'media/music/defying-gravity.mp3', 'manual': True}]),
    T('toast', '14', 'A Toast', 'A Toast to Tommy & Jeyan', sub='Hannah C. Santioque'),
    dict(T('song-newlyweds', '15', 'A Song for the Newlyweds', 'A Song for the Newlyweds', sub='Dr. Ann Jaymee H. Esparagoza'),
         music=[{'t': 'Till I Met You · Karaoke, no vocals · 4:06', 'f': 'media/music/till-i-met-you.mp3', 'manual': True}]),
    T('cake', '16A', 'Cake Slicing & Toast', 'Cake Slicing', sub='& the couple’s toast', music=M(('Cake-slicing song (to choose)', 'cake-slicing.mp3'))),
    dict(id='toss', row='16B', label='Bouquet & Paper Airplane Toss', kind='title', title='Next to Board', sub='Bouquet toss & paper airplane toss', variant='boarding',
         music=M(('Single Ladies – Beyoncé', 'toss-1-single-ladies.mp3'), ('Come Fly with Me – Frank Sinatra', 'toss-2-come-fly-with-me.mp3'))),
    T('blessings', '16C', 'Dance of Blessings', 'Dance of Blessings', music=M(('So Easy (To Fall In Love) – Olivia Dean', 'blessings-1-so-easy.mp3'),
      ('Every Summertime – NIKI', 'blessings-2-every-summertime.mp3'), ('How Deep Is Your Love – Bee Gees', 'blessings-3-how-deep-is-your-love.mp3'))),
    T('forever', '17', 'A Song for Forever – title', 'A Song for Forever', sub='“Grow Old with You” · Victoria Jade Frias'),
    T('speeches', '18', 'Special Messages – title', 'Special Messages', sub='from the people who walk beside them'),
] + [
    dict(id='spk-%d' % i, row='18', label='Speaker – ' + n, kind='title', title=n.replace(' Climacosa', '\u00a0Climacosa').replace(' Maribao', '\u00a0Maribao'),
         kicker='Special message', variant='speaker')  # no-break spaces: the two-name slide breaks after "&"
    # Dec 22: Ninang Karen and Tazz & Vaunn (together, one turn) replace Jaimini and Louise
    for i, n in enumerate(['Julian Christopher Lopez', 'Paulo Luis Reyes', 'Dimples Jenna Collera', 'Karen Balasan Austria',
                           'Travis Climacosa & Vaunn Maribao'], 1)
] + [
    T('afar-title', '19', 'Messages from Afar – title (MAY NOT HAPPEN)', 'Messages from Afar', sub='Love knows no distance', kicker='For Tommy & Jeyan'),
    V('afar', '19', 'Messages from Afar – AVP (MAY NOT HAPPEN)', 'Messages from Afar', 'media/messages-from-afar.mp4', 'Compiled by Tommy', music=''),
    T('afar-thanks', '19', 'Thank You for Your Love', 'Tommy & Jeyan', sub='Thank you for your love'),
    T('cousins', '20', 'Botabara Cousins', 'Botabara Cousins', sub='“I’m Yours” · Jason Mraz'),
    # Dec 18, 2026 (photo & video meeting): item 23, the parents' messages, now comes BEFORE the
    # Same-Day Edit (item 22). Item numbers stay the same so the printed cue cards still match.
    T('family', '23', 'Messages from the Family – title', 'Messages from the Family'),
    dict(id='fog', row='23', label='Father of the Groom', kind='title', title='Dr. Sherwin Tommy P. Botabara', kicker='Father of the Groom', variant='speaker'),
    dict(id='mob', row='23', label='Mother of the Bride', kind='title', title='Mrs. Olivia C. Santioque', kicker='Mother of the Bride', variant='speaker'),
    T('couple-msg', '23', 'A Message from Tommy & Jeyan', 'A Message from', sub='Tommy & Jeyan'),
    T('sde-title', '22', 'Same-Day Edit – title', 'Same-Day Edit', sub='by ALCEEO'),
    V('sde', '22', 'Same-Day Edit – video (load on the day)', 'Same-Day Edit', 'media/sde.mp4', 'Load the file from ALCEEO on the day'),
    dict(id='vote-1', row='22', label='Photo contest screen – voting 1–3', kind='photowall', note='Open voting for moments 1–3 below, or on the photo control phone', vote='1-3'),
    dict(id='vote-2', row='24', label='Photo contest screen – voting 4–6 (host opens it first)', kind='photowall',
         note='Open voting for moments 4–6 below, or on the photo control phone', vote='4-6', insert=True),
    dict(id='gratitude', row='24', label='With Gratitude', kind='title', title='With Gratitude', sub='Thank you to our families, sponsors & suppliers', variant='credits', music=SOFT),
    dict(id='winners', row='24A', label='Photo contest screen – winners', kind='photowall', note='Close voting below, then reveal each moment (or on the photo control phone)',
         music=M(('Upbeat bed (to choose)', 'winners-upbeat-bed.mp3'), ('Drumroll', 'winners-drumroll.mp3'), ('Celebration sound (3–5 s)', 'winners-celebration.mp3'))),
    # Dec 25: the film made from guests' uploads (tools/guest_film). With no file, the wall shows the monogram.
    dict(id='guest-film', row='24A', label='Guests’ film – ONLY ON GO (load on the day)', kind='video', title='Through Your Eyes', src='media/guest-film.mp4',
         note='Load guest-film.mp4, only if the runner says GO. If NO, skip this cue: the wall shows the monogram', monogramIfMissing=True, insert=True),
    T('thanks-tj', '25', 'A Heartfelt Thank You', 'A Heartfelt Thank You', sub='from Tommy & Jeyan', music=SOFT),
    T('thanks', '25', 'Thank You', 'Thank You'),
    T('closing-prayer', '25A', 'Closing Prayer', 'Closing Prayer', sub='Joval C. Santioque'),
    dict(id='surprise', row='25B', label='Surprise number (teaser)', kind='title', title='One last surprise number…', variant='surprise'),
    dict(id='surprise-you', row='25B', label='Surprise number – IT’S YOU!', kind='title', title='It’s you!', sub='Everyone, to the dance floor', variant='surprise'),
    dict(id='party-title', row='26', label='Part 3 – The Grand After Party', kind='title', title='The Grand After Party', kicker='Part 3', sub='Cheers. Music. Dance.', variant='party'),
    dict(id='party', row='27', label='Party visuals (loop)', kind='party'),
    dict(id='final', row='28', label='Final thank-you screen', kind='title', title='Thank you for celebrating with us', sub='Tommy & Jeyan', variant='final'),
]

# Dec 25, 2026: Rom speaks right after Ninang Karen (S42A).
CUES.insert([c['id'] for c in CUES].index('spk-5'), dict(id='spk-6', row='18', label='Speaker – Rom D. Fronda Jr.', kind='title',
             title='Rom D. Fronda Jr.', kicker='Special message', variant='speaker', insert=True))

ids = [c['id'] for c in CUES]
assert len(ids) == len(set(ids))
# Cue numbers stay fixed once printed: a cue added later carries insert=True and takes the
# number before it plus a letter (S03A), so the cues after it keep their numbers.
i = extra = 0
for c in CUES:
    if c.pop('insert', False):
        letter = 'ABCDEFGH'[extra]; extra += 1
        c['n'], c['sn'] = '%d%s' % (i, letter), 'S%02d%s' % (i, letter)
    else:
        i += 1; extra = 0
        c['n'], c['sn'] = i, 'S%02d' % i
# Cues taken out after printing. Removed only here, after numbering, so S39 is followed by S41
# and every later cue keeps its printed number. S40 (Paulo Luis Reyes) came out Dec 24, 2026.
# S44-S46 (Messages from Afar) came out Dec 25, 2026: it is not happening.
REMOVED = {'spk-2', 'afar-title', 'afar', 'afar-thanks'}
CUES = [c for c in CUES if c['id'] not in REMOVED]

if __name__ == '__main__':
    import sys
    out = sys.argv[1]
    with open(out, 'w', encoding='utf-8') as f:
        f.write('/* Generated from show_cues.py. Edit the cue list there, or edit here by hand. */\n')
        f.write('window.TJ_CUES = ' + json.dumps(CUES, ensure_ascii=False, indent=1) + ';\n')
    print(len(CUES), 'cues ->', out)
