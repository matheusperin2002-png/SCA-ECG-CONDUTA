#!/usr/bin/env python3
"""Do mapa real (real/mapa.json, metros) para o traçado do jogo: cenario2/traco-real.json e src/traco-real.js.
Mundo do jogo: x = leste, z = -norte, y = altura; 1 unidade = E metros. Trilha = pista externa real, do INÍCIO (oeste, junto do estacionamento),
descendo pelo oeste, alça sul, canto leste, subindo pelo nordeste até a ponta norte, onde fica a chegada."""
import json, math, os
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
E=5.0; LARG=1.45
m=json.load(open(D+'/real/mapa.json'))
volta=m['pista_caminhada'][0]['pontos']; alca=m['pista_caminhada'][1]['pontos']; agua=[tuple(p) for p in m['lago']['contorno']]
# volta: 0 (-42,61) -> norte -> leste -> sul (29,-80) -> oeste (-68,-38) -> 26,27
i_ne=volta.index([29.0,-79.9])
sobe=volta[8:i_ne+1][::-1]+[[-2.5,86.5],[-7.0,92.5],[-10.0,97.3]]   # do canto sudeste ate a ponta norte, com a chegada no gramado antes do Cristo
desce=[volta[26],volta[25],volta[24],volta[23],volta[22],volta[21],volta[20]]
cam=desce+alca[1:]+sobe
cam=[tuple(p) for p in cam]
limpa=[cam[0]]
for p in cam[1:]:
    if math.dist(p,limpa[-1])>3: limpa.append(p)
def reamostra(P,passo):
    out=[P[0]];falta=passo
    for a,b in zip(P,P[1:]):
        L=math.dist(a,b);s=falta
        while s<=L: out.append((a[0]+(b[0]-a[0])*s/L,a[1]+(b[1]-a[1])*s/L)); s+=passo
        falta=s-L
    return out
P=reamostra(limpa,1.0)
def alisa(P,s):
    n=len(P);k=int(3*s);w=[math.exp(-(i*i)/(2*s*s)) for i in range(-k,k+1)];out=[]
    for i in range(n):
        x=y=t=0
        for j,wj in zip(range(-k,k+1),w):
            q=min(max(i+j,0),n-1); r=min(k,i,n-1-i)
            if abs(j)>r: continue
            x+=P[q][0]*wj;y+=P[q][1]*wj;t+=wj
        out.append((x/t,y/t))
    return out
P=alisa(P,8)
def distseg(p,a,b):
    vx,vy=b[0]-a[0],b[1]-a[1];L=vx*vx+vy*vy or 1;t=max(0,min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/L));q=(a[0]+vx*t,a[1]+vy*t);return math.dist(p,q),q
def aguaPerto(p): return min((distseg(p,a,b) for a,b in zip(agua,agua[1:]+agua[:1])),key=lambda r:r[0])
MIN=LARG*E/2+3.0                       # meia trilha + 3 m de grama ate a agua
for volta_ in range(12):
    Q=[]
    for p in P:
        d,q=aguaPerto(p)
        if d<MIN: u=((p[0]-q[0])/d,(p[1]-q[1])/d); p=(p[0]+u[0]*(MIN-d)*.7,p[1]+u[1]*(MIN-d)*.7)
        Q.append(p)
    P=alisa(Q,5)
P=reamostra(P,0.6)
raios=[]
for i in range(8,len(P)-8):
    a,b,c=P[i-8],P[i],P[i+8];A=abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2;raios.append(math.dist(a,b)*math.dist(b,c)*math.dist(a,c)/(4*A) if A>1e-6 else 1e9)
comp=0.6*(len(P)-1)
print('comprimento',round(comp),'m =',round(comp/E,1),'un; raio minimo',round(min(raios)/E,2),'un; agua mais perto',round(min(aguaPerto(p)[0] for p in P),1),'m; caixa',[round(min(p[0] for p in P)),round(max(p[0] for p in P)),round(min(p[1] for p in P)),round(max(p[1] for p in P))])
def suave(a,b,x): t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
n=len(P);out=[]
for i,p in enumerate(P):
    f=i/(n-1); y=0.24+0.14*math.sin(f*math.pi)+0.85*suave(.72,1.0,f)
    out.append([round(p[0]/E,3),round(-p[1]/E,3),round(y,3)])
json.dump({'E':E,'larg':LARG,'pontos':out},open(D+'/cenario2/traco-real.json','w'))
js=open(D+'/cenario2/traco-molde.js').read().replace('/*PONTOS*/',json.dumps(out,separators=(',',':'))).replace('/*LARG*/',str(LARG)).replace('/*E*/',str(E))
open(D+'/src/traco-real.js','w').write(js)
