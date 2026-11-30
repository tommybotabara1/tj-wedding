import subprocess, sys, os, json, re
from concurrent.futures import ThreadPoolExecutor
CH=r"C:\Program Files\Google\Chrome\Application\chrome.exe"
out=sys.argv[1]; base=sys.argv[2]
cues=json.loads(open(sys.argv[3],encoding='utf-8').read().split('=',1)[1].rsplit(';',1)[0])

jobs=[]
for c in cues:
    steps=[0]
    if c['kind']=='lyrics': steps=[0,1]
    for st in steps:
        jobs.append((c['n'],st,f"{base}/screen.html?cue={c['n']}&step={st}&still"))
def shot(j):
    n,st,url=j
    fn=os.path.join(out,f"S{n:02d}{'-'+str(st) if st else ''}.png")
    prof=os.path.join(out,f"_p{n}_{st}")
    subprocess.run([CH,'--headless=new','--disable-gpu','--hide-scrollbars','--mute-audio',f'--user-data-dir={prof}','--window-size=1920,1080','--virtual-time-budget=5000',f'--screenshot={fn}',url],capture_output=True,timeout=90)
    return fn
with ThreadPoolExecutor(6) as ex:
    res=list(ex.map(shot,jobs))
print(len(res),'shots')
