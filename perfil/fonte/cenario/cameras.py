"""Procura cameras de perto por tentativa: enquadra o trecho com folga e deixa a pessoinha grande. NAO mexe em cameras.json (que vale como esta): grava /tmp/cams1.json para comparar.
Uso: echo '[-2.7,6.5,15.3,24.3,33.6,43,52,61,70.2,79,85.5]' | python cameras.py     FAIXA='[50,115]' limita o rumo (graus)
Na versao final: perto-1 usou FAIXA=[50,115]; perto-10 teve o alvo erguido em 0,35."""
import json, numpy as np, sys
import os; A=os.path.dirname(os.path.abspath(__file__))+'/'; T=json.load(open(A+'traco.json')); L=np.array(T['linha']); G=T['terreno']
def base(pos,alvo):
    f=alvo-pos; f/=np.linalg.norm(f); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); return f,r,np.cross(r,f)
def proj(P,pos,alvo,fov,asp):
    f,r,u=base(pos,alvo); d=P-pos; z=d@f; k=np.tan(np.radians(fov)/2); return d@r/z/k/asp, d@u/z/k, z
def pts(a,b,l,h):
    m=L[(L[:,0]>=a)&(L[:,0]<=b)][::4]; return np.stack([m[:,1]+m[:,5]*l,m[:,2]+h,m[:,3]-m[:,4]*l],-1)
asp=880/1200; N=int(8); tot=T['total']; ov=1.5; fim=84.6
F=52
def nota(p,a,b,Ps):
    az,el,D,cx,cz,cy=p; f=np.array([np.sin(az)*np.cos(el),-np.sin(el),-np.cos(az)*np.cos(el)]); c=np.array([cx,cy,cz]); pos=c-f*D
    x,y,z=proj(Ps[0],pos,c,F,asp); x2,y2,_=proj(Ps[1],pos,c,F,asp); pe=proj(Ps[2],pos,c,F,asp); ca=proj(Ps[3],pos,c,F,asp)
    if z.min()<1: return 1e3,None
    tam=(ca[1]-pe[1])/2; ex=np.maximum(np.abs(x)-.86,0).max()*6+np.maximum(np.abs(x2)-1.0,0).mean()*11+np.maximum(tam.max()-1/4.7,0)*14; ey=np.maximum(-.90-y,0).max()*6+np.maximum(ca[1]-.80,0).max()*6
    cen=np.abs(pe[0]).mean()
    alt=pos[1]
    n=ex+ey-tam.mean()*9-tam.min()*9+.35*cen+.9*max(0,np.sin(abs(az)-0)*0+ (1-np.cos(az))*.75)+ .02*max(0,alt-9)**2+ (3 if pos[1]<2.6 else 0)
    # nao olhar por cima de outra volta e tudo bem; horizonte: queremos fundo
    n+=.9*abs(el-np.radians(33))
    return n,(pos,c,tam,x,y,ca[1])
R=np.random.default_rng(3); cams=json.load(open(A+'cameras.json')); g=cams[0]; ch=cams[-1]
FAIXA=json.loads(__import__('os').environ.get('FAIXA','null'))
def caso(a,b):
    Ps=[np.concatenate([pts(a,b,l,.2) for l in (-.72,.72)]),np.concatenate([pts(a,b,l,.2) for l in (-1.5,1.5)]),pts(a,b,0,.2),pts(a,b,0,1.15)]
    m=pts(a,b,0,.2); c=m.mean(0); t=m[-1]-m[0]; best=(1e9,None,None)
    for k in range(260):
        az0=np.arctan2(t[0],-t[2])+(np.pi if R.random()<.5 else 0)+R.normal(0,.5); az0=(az0+np.pi)%(2*np.pi)-np.pi
        if abs(az0)>2.0 or (FAIXA and not FAIXA[0]<np.degrees(az0)<FAIXA[1]): continue
        p=np.array([az0,np.radians(R.uniform(26,48)),R.uniform(6,14),c[0],c[2],c[1]]); n,_=nota(p,a,b,Ps); s=np.array([.35,.12,1.5,1.,1.,.4])
        for i in range(260):
            q=p+R.normal(size=6)*s*(.985**i+.02); 
            if not (np.radians(24)<q[1]<np.radians(52)) or (FAIXA and not FAIXA[0]<np.degrees(q[0])<FAIXA[1]): continue
            v,_=nota(q,a,b,Ps)
            if v<n: n,p=v,q
        if n<best[0]: best=(n,p,nota(p,a,b,Ps)[1])
    return best
cortes=np.array(json.loads(sys.stdin.read()) if not sys.stdin.isatty() else [])
out=[g]
for i,(a,b) in enumerate(zip(cortes[:-1],cortes[1:])):
    a2,b2=max(-2.7,a-ov/2),min(tot-.4,b+ov/2); n,p,(pos,c,tam,x,y,_)=caso(a2,b2)
    print(i+1,round(a2,1),round(b2,1),'nota',round(n,2),'az',round(np.degrees(p[0])),'el',round(np.degrees(p[1])),'D',round(p[2],1),'pos',pos.round(2),'tam 1/',(1/tam.max()).round(1),(1/tam.mean()).round(1),(1/tam.min()).round(1),'x',x.min().round(2),x.max().round(2),'y',y.min().round(2),y.max().round(2),flush=True)
    out.append(dict(nome=f'perto-{i+1}',arquivo=f'img/perto-{i+1}.jpg',pos=[round(float(v),3) for v in pos],alvo=[round(float(v),3) for v in c],fov=F,larg=880,alt=1200,s0=round(float(a2),2),s1=round(float(b2),2),agua=''))
ch.update(larg=880,alt=1200); out.append(ch); json.dump(out,open('/tmp/cams1.json','w'),indent=1)
