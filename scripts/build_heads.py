# How far down each headshot the top of the head is, so the site can line them all up. Writes data/photos/tops.json (only measures what is missing);
# delete that file to measure everything again. Then run build_photos.py.
import json
# where the head is in a headshot: reads the PNG's transparency. Returns top of head, chin-ish (narrowest row under the head) and centre, as fractions
import zlib,struct,urllib.request as u
def alpha(b):
    w=h=0;i=8;d=b'';ct=0;tr=None
    while i<len(b):
        n,t=struct.unpack('>I4s',b[i:i+8]);x=b[i+8:i+8+n];i+=12+n
        if t==b'IHDR': w,h,bd,ct,_,_,il=struct.unpack('>IIBBBBB',x)
        elif t==b'IDAT': d+=x
        elif t==b'tRNS': tr=x
    if ct not in(3,4,6) or bd!=8 or il: return None
    bpp={3:1,4:2,6:4}[ct];r=zlib.decompress(d);s=w*bpp;p=bytearray(s);A=[]
    for y in range(h):
        f=r[y*(s+1)];l=bytearray(r[y*(s+1)+1:(y+1)*(s+1)])
        if f==1:
            for k in range(bpp,s): l[k]=(l[k]+l[k-bpp])&255
        elif f==2: l=bytearray((a+c)&255 for a,c in zip(l,p))
        elif f==3:
            for k in range(s): l[k]=(l[k]+(((l[k-bpp] if k>=bpp else 0)+p[k])>>1))&255
        elif f==4:
            for k in range(s):
                a=l[k-bpp] if k>=bpp else 0;c=p[k-bpp] if k>=bpp else 0;q=a+p[k]-c;pa,pb,pc=abs(q-a),abs(q-p[k]),abs(q-c)
                l[k]=(l[k]+(a if pa<=pb and pa<=pc else p[k] if pb<=pc else c))&255
        p=l;A.append(bytes(l[bpp-1::bpp]) if ct!=3 else bytes((tr[v] if tr and v<len(tr) else 255) for v in l))
    return w,h,A
def head(b):
    q=alpha(b)
    if not q: return None
    w,h,A=q;rows=[[k for k in (next((i for i,v in enumerate(a) if v>128),-1),w-1-next((i for i,v in enumerate(reversed(a)) if v>128),w)) ] if max(a)>128 else None for a in A]
    top=next((y for y,r in enumerate(rows) if r and r[1]-r[0]>=w*.02),None)
    if top is None: return None
    W=[(r[1]-r[0]+1)/w if r else 0 for r in rows]
    a=top+int(h*.12);b2=min(h-1,top+int(h*.45));wid=max(W[a:b2]) ; m=max(range(a,b2),key=lambda y:W[y]); 
    end=min(h,top+int(h*.72)); neck=min(range(top+int(h*.36),end),key=lambda y:(W[y],y)) if top+int(h*.36)<end else h-1
    c=sorted((rows[y][0]+rows[y][1])/2/w for y in range(top+int(h*.08),top+int(h*.35)) if rows[y])
    return [round(top/h,3),round(neck/h,3),round(c[len(c)//2],3),round(sorted(W[top+int(h*.12):top+int(h*.38)])[int(h*.13)],3),w,h]
def get(url):
    try: return head(u.urlopen(u.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=15).read())
    except Exception as e: return str(e)[:40]
from concurrent.futures import ProcessPoolExecutor as PP,ThreadPoolExecutor as T
TM=dict(zip('ATL BOS CLE NOP CHI DAL DEN GSW HOU LAC LAL MIA MIL MIN BKN NYK ORL IND PHI PHX POR SAC SAS OKC TOR UTA MEM WAS DET CHA'.split(),range(1610612737,1610612767)))
def chunk(J):
    with T(5) as p: return list(zip([j[0] for j in J],p.map(lambda j:get(j[1]),J)))
if __name__=='__main__':
    L=lambda p:(lambda t:json.loads(t[t.index('{'):t.rindex('}')+1]))(open(p,encoding='utf8').read())
    S=L('site/seasons.js'); D=L('data/preview/data.js'); M=json.load(open('data/photos/nba_ids.json')); g=json.load(open('data/photos/dated.json'))
    F='data/photos/tops.json'
    try: out=json.load(open(F))
    except Exception: out={}
    J=[]
    for i in {*S['players'],*(p['id'] for p in D['players'])}:
        if i in S['bare']: continue
        J.append((i,f'https://cdn.nba.com/headshots/nba/latest/260x190/{S["photos"][i]}.png' if i in S['photos'] else f'https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/{i}.png&w=200&h=145'))
    for k,v in g.items():
        if v[0]==200: y,tm,i=k.split('|'); J.append((k,f'https://cdn.nba.com/headshots/nba/{TM[tm]}/{int(y)-1}/260x190/{M[i]}.png'))
    J=[j for j in J if not isinstance(out.get(j[0]),list)]; print(len(J),'to measure',flush=True)
    C=[J[i:i+100] for i in range(0,len(J),100)]
    with PP(4) as p:
        for r in p.map(chunk,C): out.update(r); json.dump(out,open(F,'w'))
    print('done',len(out),'failed',[(k,v) for k,v in out.items() if not isinstance(v,list)][:12],flush=True)
