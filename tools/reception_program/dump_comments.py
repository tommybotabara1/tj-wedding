import sys,re,zipfile
from xml.etree import ElementTree as ET
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
z=zipfile.ZipFile(sys.argv[1])
c=ET.fromstring(z.read('word/comments.xml'))
com={}
for e in c.findall(W+'comment'):
    txt='\n'.join(''.join(t.text or '' for t in p.iter(W+'t')) for p in e.findall(W+'p'))
    com[e.get(W+'id')]=(e.get(W+'author'),e.get(W+'date'),txt)
# anchored text
d=ET.fromstring(z.read('word/document.xml'))
body=d.find(W+'body')
open_ids=set();anch={}
for el in body.iter():
    if el.tag==W+'commentRangeStart': open_ids.add(el.get(W+'id')); anch.setdefault(el.get(W+'id'),'')
    elif el.tag==W+'commentRangeEnd': open_ids.discard(el.get(W+'id'))
    elif el.tag==W+'t':
        for i in open_ids: anch[i]+=el.text or ''
for i,(a,dt,t) in com.items():
    print(f'--- #{i} {a} {dt}\nANCHOR: {anch.get(i,"?")[:300]}\nCOMMENT: {t}\n')
