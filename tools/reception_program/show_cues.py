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
    # music: the song under the AVP, shown on the placeholder card. '' = song not chosen yet
    # ("Song to follow"); None = no music line (how-to and same-day videos).
    d = dict(id=id, row=row, label=label, kind='video', title=title, src=src, note=note)
    if music is not None: d['music'] = music
    return d

def LY(id, row, label, song, by, key, bg='lanterns'):
    return dict(id=id, row=row, label=label, kind='lyrics', song=song, by=by, lyrics=key, bg=bg)

CUES = [
    dict(id='standby', row='Pre', label='Standby – monogram', kind='standby'),
    dict(id='arrival-wall', row='Pre', label='Arrival – live photo wall (3:30–5:00)', kind='photowall'),
    T('welcome', '1', 'Welcome title', 'Tommy & Jeyan', sub='December 27, 2026', kicker='The Celebration of Light & Love'),
    dict(V('photogame', '1', 'Photo game how-to video (28 s, host cues it)', 'How the photo hunt works', 'media/photo-game.mp4',
           'Plays when the host says “let’s watch this short video”. When it ends, press Next for the QR.'), insert=True),
    dict(id='photohunt', row='1', label='Photo hunt QR (host’s challenge)', kind='qr', title='Join our photo hunt',
         url='tomyjeyan.com/photos',
         moments=['Here Comes the Bride', 'The Grand Entrance', 'The First Dance', 'Happy Tears', 'Showstopper', 'Groufie with the Newlyweds']),
    T('entourage', '2', 'Wedding Entourage title', 'Wedding Entourage', sub='“A Sky Full of Stars” · piano by Sheryl Ann B. de Dios'),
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
    dict(id='firstdance', row='6', label='First dance – couple photos', kind='photos', title='', set='album'),
    T('names-after-dance', '6', 'Couple’s names', 'Tommy & Jeyan'),
    T('journey-title', '7', 'The Journey – title', 'The Journey', sub='The US Trip'),
    V('journey', '7', 'The Journey – AVP', 'The Journey: The US Trip', 'media/the-journey.mp4', 'Editor Axl John R. Mirabueno · Photo & video Joval Santioque · Music Franco Emil B. de Dios', music='Original score · Franco Emil B. de Dios'),
    T('elyou', '8', 'EL YOU – title', 'EL YOU', sub='Soaring with TJ', kicker='An original song by Tommy & Jeyan', credit='Music by Franco Emil de Dios & Janelle Bantuan'),
    LY('lyrics-elyou', '8', 'Lyrics – EL YOU', 'EL YOU: Soaring with TJ', 'Tommy & Jeyan', 'el-you'),
    T('fd-title', '9', 'Father & Daughter – title', 'Father & Daughter Dance', sub='“Fathers and Daughters” · Michael Bolton'),
    V('fd', '9', 'Father & Daughter – AVP', 'Father & Daughter Dance', 'media/father-daughter.mp4', 'AVP made by Tommy · plays with the song', music='“Fathers and Daughters” · Michael Bolton'),
    T('ms-title', '10', 'Mother & Son – title', 'Mother & Son Dance', sub='“The Man You’ve Become” · Molly Pasutti'),
    V('ms', '10', 'Mother & Son – AVP', 'Mother & Son Dance', 'media/mother-son.mp4', 'AVP made by Tommy · plays with the song', music='“The Man You’ve Become” · Molly Pasutti'),
    T('dinner-prayer', '11', 'Dinner & Blessings', 'Dinner & Blessings', sub='Prayer before dinner · Jerelene Joy Halog'),
    dict(id='dinner-wall', row='12', label='Dinner – live photo wall', kind='photowall'),
    T('flute', '13', 'Flute Serenade', 'Flute Serenade', sub='Joy Santiago'),
    T('defying', '13A', 'Defying Gravity – Hershey Gonzales', 'Defying Gravity', sub='Hershey Gonzales'),
    T('toast', '14', 'A Toast', 'A Toast to Tommy & Jeyan', sub='Hannah C. Santioque'),
    T('song-newlyweds', '15', 'A Song for the Newlyweds', 'A Song for the Newlyweds', sub='Dr. Ann Jaymee H. Esparagoza'),
    T('cake', '16A', 'Cake Slicing & Toast', 'Cake Slicing', sub='& the couple’s toast'),
    dict(id='toss', row='16B', label='Bouquet & Paper Airplane Toss', kind='title', title='Next to Board', sub='Bouquet toss & paper airplane toss', variant='boarding'),
    T('blessings', '16C', 'Dance of Blessings', 'Dance of Blessings'),
    T('forever', '17', 'A Song for Forever – title', 'A Song for Forever', sub='“Grow Old with You” · Victoria Jade Frias'),
    T('speeches', '18', 'Special Messages – title', 'Special Messages', sub='from the people who walk beside them'),
] + [
    dict(id='spk-%d' % i, row='18', label='Speaker – ' + n, kind='title', title=n, kicker='Special message', variant='speaker')
    for i, n in enumerate(['Julian Christopher Lopez', 'Paulo Luis Reyes', 'Dimples Jenna Collera', 'Jaimini Jahaziel R. Bituaran', 'Louise Litonjua'], 1)
] + [
    T('afar-title', '19', 'Messages from Afar – title', 'Messages from Afar', sub='Love knows no distance', kicker='For Tommy & Jeyan'),
    V('afar', '19', 'Messages from Afar – AVP', 'Messages from Afar', 'media/messages-from-afar.mp4', 'Compiled by Tommy', music=''),
    T('afar-thanks', '19', 'Thank You for Your Love', 'Tommy & Jeyan', sub='Thank you for your love'),
    T('cousins', '20', 'Botabara Cousins', 'Botabara Cousins', sub='“I’m Yours” · Jason Mraz'),
    T('sde-title', '22', 'Same-Day Edit – title', 'Same-Day Edit', sub='by ALCEEO'),
    V('sde', '22', 'Same-Day Edit – video (load on the day)', 'Same-Day Edit', 'media/sde.mp4', 'Load the file from ALCEEO on the day'),
    dict(id='vote-1', row='22', label='Photo contest screen – voting 1–3', kind='photowall', note='Operator opens voting for moments 1–3 on the control phone'),
    T('family', '23', 'Messages from the Family – title', 'Messages from the Family'),
    dict(id='fog', row='23', label='Father of the Groom', kind='title', title='Dr. Sherwin Tommy P. Botabara', kicker='Father of the Groom', variant='speaker'),
    dict(id='mob', row='23', label='Mother of the Bride', kind='title', title='Mrs. Olivia C. Santioque', kicker='Mother of the Bride', variant='speaker'),
    T('couple-msg', '23', 'A Message from Tommy & Jeyan', 'A Message from', sub='Tommy & Jeyan'),
    dict(id='gratitude', row='24', label='With Gratitude', kind='title', title='With Gratitude', sub='Thank you to our families, sponsors & suppliers', variant='credits'),
    dict(id='winners', row='24A', label='Photo contest screen – winners', kind='photowall', note='Operator closes voting, then reveals each moment'),
    T('thanks-tj', '25', 'A Heartfelt Thank You', 'A Heartfelt Thank You', sub='from Tommy & Jeyan'),
    T('thanks', '25', 'Thank You', 'Thank You'),
    T('closing-prayer', '25A', 'Closing Prayer', 'Closing Prayer', sub='Joval C. Santioque'),
    dict(id='surprise', row='25B', label='Surprise number (teaser)', kind='title', title='One last surprise number…', variant='surprise'),
    dict(id='surprise-you', row='25B', label='Surprise number – IT’S YOU!', kind='title', title='It’s you!', sub='Everyone, to the dance floor', variant='surprise'),
    dict(id='party-title', row='26', label='Part 3 – The Grand After Party', kind='title', title='The Grand After Party', kicker='Part 3', sub='Cheers. Music. Dance.', variant='party'),
    dict(id='party', row='27', label='Party visuals (loop)', kind='party'),
    dict(id='final', row='28', label='Final thank-you screen', kind='title', title='Thank you for celebrating with us', sub='Tommy & Jeyan', variant='final'),
]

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

if __name__ == '__main__':
    import sys
    out = sys.argv[1]
    with open(out, 'w', encoding='utf-8') as f:
        f.write('/* Generated from show_cues.py. Edit the cue list there, or edit here by hand. */\n')
        f.write('window.TJ_CUES = ' + json.dumps(CUES, ensure_ascii=False, indent=1) + ';\n')
    print(len(CUES), 'cues ->', out)
