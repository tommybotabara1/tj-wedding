import json,re,sys
P=json.load(open('prog.json',encoding='utf-8'))
head=re.compile(r'^(\d{1,2}[A-C]?\.\s?\S|[IVX]+\.\s|[A-G]\.\s[A-Z]|CUE \d)')
segs=[];cur={'h':'FRONT','lines':[]}
for p in P:
    t=p['t']
    if head.match(t) and (p['bold'] or t.startswith('CUE')) and not p['list']:
        segs.append(cur); cur={'h':t,'lines':[]}
    else: cur['lines'].append(t)
segs.append(cur)
json.dump(segs,open('segs.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
for i,s in enumerate(segs): print(i,s['h'][:70],len(s['lines']))
