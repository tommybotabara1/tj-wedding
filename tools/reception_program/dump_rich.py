import sys,zipfile,json
from lxml import etree
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
def w(t): return '{%s}%s'%(W,t)
d=etree.fromstring(zipfile.ZipFile(sys.argv[1]).read('word/document.xml'))
out=[]
for p in d.find(w('body')).iter(w('p')):
    # accepted view: skip text in w:del (delText not w:t anyway); skip paragraphs whose mark is deleted and empty
    t=''.join(x.text or '' for x in p.iter(w('t'))).strip()
    if not t: continue
    ppr=p.find(w('pPr'))
    lst = ppr is not None and ppr.find(w('numPr')) is not None
    bold = any(r.find(w('rPr')) is not None and r.find(w('rPr')).find(w('b')) is not None and (r.find(w('rPr')).find(w('b')).get(w('val')) in (None,'1','true')) for r in p.iter(w('r')) if r.find(w('t')) is not None)
    out.append({'t':t,'list':lst,'bold':bold})
json.dump(out,open(sys.argv[2],'w',encoding='utf-8'),ensure_ascii=False,indent=0)
print(len(out))
