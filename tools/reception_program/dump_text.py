import sys,zipfile
from xml.etree import ElementTree as ET
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
d=ET.fromstring(zipfile.ZipFile(sys.argv[1]).read('word/document.xml'))
body=d.find(W+'body')
n=0
for p in body.iter(W+'p'):
    s=''.join(t.text or '' for t in p.iter(W+'t'))
    dl=''.join(t.text or '' for t in p.iter(W+'delText'))
    cs=[c.get(W+'id') for c in p.iter(W+'commentRangeStart')]
    if s.strip() or cs:
        print(f'{n:4} {"[C"+",".join(cs)+"] " if cs else ""}{s}' + (f'   <<DEL:{dl[:60]}>>' if dl else ''))
    n+=1
