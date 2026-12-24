import sys,subprocess,json,base64,re,os
run=sys.argv[1]; out=f'/tmp/pt/{run}'; os.makedirs(out,exist_ok=True)
R='repos/nemonominem/oamaru_ford_t'
js=json.loads(subprocess.run(['gh','api',f'{R}/actions/runs/{run}/jobs?per_page=60'],capture_output=True,text=True,timeout=40).stdout)
from concurrent.futures import ThreadPoolExecutor
def get(j):
    p=f"{out}/{j['name']}.log"
    if j['status']!='completed': return (j['name'],j['status'],'')
    if not os.path.exists(p):
        r=subprocess.run(['gh','api',f"{R}/actions/jobs/{j['id']}/logs"],capture_output=True,text=True,timeout=60); open(p,'w').write(r.stdout)
        cur=None;buf=[]
        for l in r.stdout.splitlines():
            t=l[29:] if re.match(r'\d{4}-',l) else l
            if t.startswith('SHOT-BEGIN '): cur=t[11:].strip();buf=[]
            elif t.startswith('SHOT-END '):
                open(f"{out}/{re.sub('[^A-Za-z0-9.-]+','_',cur)}.jpg",'wb').write(base64.b64decode(''.join(buf)));cur=None
            elif cur: buf.append(t.strip())
    return (j['name'],j['conclusion'],p)
with ThreadPoolExecutor(8) as ex: res=list(ex.map(get,js['jobs']))
for n,s,p in res:
    print('==',n,s)
    if p and n not in('plan',):
        for l in open(p):
            t=l[29:].rstrip()
            if t.startswith('PT ') and (len(sys.argv)<3 or re.search(sys.argv[2],t)): print(t[:int(os.environ.get('W','420'))])
