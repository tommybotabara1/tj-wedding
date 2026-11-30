import json,re
P=json.load(open('prog.json',encoding='utf-8'))
segs=json.load(open('segs.json',encoding='utf-8'))
# rebuild with list flags
listflag={}
for p in P: listflag.setdefault(p['t'],p['list'])
L=[('tech',r'^(LED WALL|LED WALL /|LED wall|WALL:|AVP OPERATOR|Display|\[GO SIGNAL|\[PLAY AVP|Play (AVP|SDE|compiled|father|mother|the full)|AFTER AVP|PHOTO HUNT CUE|Fade video)'),
   ('lights',r'^(LIGHT|LIGHTS|LANTERN|SMOKE)'),
   ('sound',r'^(MUSIC|SOUND|DJ |DJ:|DJ /|\[DJ|\[FINAL DJ|Music:|Song|Piano|Guitar|Violin|Duet|Beat Box|Ukulele|Vocals)'),
   ('host',r'^(HOST|Host|TOMMY)'),
   ('coord',r'^(ACTION|\[ACTION|END CUE|TECHNICAL|SPECIAL SETUP|STAGE|DANCE FLOOR|PERFORMANCE AREA|PROPS|FORMAT|TIME LIMIT|Order:|Speakers:|Prayer Leader|Performer|Speaker:|Edited|Editor|Photo & Video|By:|Lyrics|Clips|CLIP GUIDELINES|With AVP|\[OPENING PRAYER|A surprise for everyone|Keep this one short|After each speech)')]
def kw(t):
    tl=t.lower()
    if re.search(r'\bled\b|avp|video|screen|display|sde',tl): return 'tech'
    if re.search(r'light|lantern|spotlight|fog|smoke',tl): return 'lights'
    if re.search(r'music|song|piano|dj|sound|track|audio',tl): return 'sound'
    return None
for s in segs:
    cat=None; out=[]
    for t in s['lines']:
        lab=next((c for c,rx in L if re.match(rx,t)),None)
        isl=listflag.get(t,False)
        if lab: cat=lab; c=lab
        elif isl and cat: c=cat
        else: c='host'; cat='host'
        # END CUE / TECHNICAL items: route by keyword
        if c=='coord' and isl:
            k=kw(t); c=k or 'coord'
        out.append([c,t])
    s['cls']=out
json.dump(segs,open('segs_cls.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
for i,s in enumerate(segs):
    if i<9 or i>54: continue
    print('##',i,s['h'][:60])
    for c,t in s['cls']: print('  ',c[:5].ljust(6),t[:110])
