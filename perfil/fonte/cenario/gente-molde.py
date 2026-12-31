# Esculpe as oito pessoas por campos de distância (metros reais, y para cima, olhando +z), tira a malha,
# simplifica no Blender e grava gente-malha.bin (depois gente-monta.js embute no gente.js).
import sys, struct, json, time, os
import numpy as np, bpy
QUAIS=[int(c) for c in (sys.argv[1] if len(sys.argv)>1 else '01234567')]
AQUI=os.path.dirname(os.path.abspath(__file__))
V=lambda *a: np.array(a,float)
RU=[1.]   # as dobras do pano contam mais na normal do que na forma
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def curva(ch):
    ch=np.array(ch,float); x=ch[:,0]; Y=ch[:,1:]
    d=np.diff(x)[:,None]; s=np.diff(Y,axis=0)/d
    m=np.zeros_like(Y); m[0]=s[0]; m[-1]=s[-1]
    if len(x)>2:
        a,b=s[:-1],s[1:]; m[1:-1]=np.where(a*b>0,2*a*b/(a+b+1e-12*np.sign(a+b+1e-30)),0)
    X=np.linspace(x[0],x[-1],240); i=np.clip(np.searchsorted(x,X)-1,0,len(x)-2)
    h=(x[i+1]-x[i])[:,None]; t=((X-x[i])/(x[i+1]-x[i]))[:,None]
    S=(2*t**3-3*t*t+1)*Y[i]+(t**3-2*t*t+t)*h*m[i]+(3*t*t-2*t**3)*Y[i+1]+(t**3-t*t)*h*m[i+1]
    return lambda q:[np.interp(q,X,S[:,k]) for k in range(Y.shape[1])]
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def elip(P,c,r):
    q=(P-V(*c))/V(*r); k0=np.sqrt((q*q).sum(1))+1e-9; k1=np.sqrt(((q/V(*r))**2).sum(1))+1e-9
    return k0*(k0-1)/k1
def tubo(P,a,b,rs,achata=1.,arco=None):
    a=V(*a);b=V(*b);ab=b-a;t=np.clip((P-a)@ab/(ab@ab),0,1)
    q=P-a-t[:,None]*ab
    if arco is not None: q=q-np.sin(np.pi*t)[:,None]*V(*arco)
    if achata!=1.: q=q*V(1,1,1/achata)
    r=np.interp(t,np.linspace(0,1,len(rs)),rs) if len(rs)<3 else curva(np.c_[np.linspace(0,1,len(rs)),rs])(t)[0]
    return np.sqrt((q*q).sum(1))-r
def loft(P,ch,prega=None):
    f=curva(ch); y=np.clip(P[:,1],ch[0][0],ch[-1][0]); a,b,cz=f(y)
    x=P[:,0]; z=P[:,2]-cz
    if prega is not None:
        m=1+prega(np.arctan2(x,z),P[:,1]); a=a*m; b=b*m
    k0=np.sqrt((x/a)**2+(z/b)**2)+1e-9; k1=np.sqrt((x/a**2)**2+(z/b**2)**2)+1e-9
    d=k0*(k0-1)/k1
    return smax(smax(d,P[:,1]-ch[-1][0],.012),ch[0][0]-P[:,1],.012)

# ---------- esqueleto (igual ao do gente.js)
def osso(sexo):
    om=.170 if sexo=='m' else .148
    s=np.sqrt(.5); ombro=V(om,1.376,-.012); cot=ombro+.28*V(s,-s,0); pul=cot+.245*V(s,-s,0)
    return dict(ombro=ombro,cot=cot,pul=pul,ponta=pul+.18*V(s,-s,0),quad=V(.092,.91,0),joe=V(.094,.485,.012),tor=V(.09,.085,-.012),sexo=sexo)
S2=np.sqrt(.5)
def espelha(P): Q=P.copy(); Q[:,0]=np.abs(Q[:,0]); return Q
def eixo_braco(P,o): d=P-o['ombro']; return d@V(S2,-S2,0)
TM=[(.80,.140,.092,-.004),(.92,.166,.110,-.008),(1.02,.150,.100,0),(1.10,.143,.097,.004),(1.20,.158,.106,.004),(1.30,.172,.112,0),(1.37,.160,.097,-.008),(1.425,.105,.070,-.014),(1.47,.058,.054,-.016)]
TF=[(.80,.150,.098,-.008),(.92,.172,.114,-.012),(1.02,.142,.094,-.002),(1.10,.122,.084,.002),(1.20,.130,.092,.004),(1.28,.142,.099,.004),(1.36,.138,.082,-.008),(1.415,.092,.060,-.014),(1.46,.050,.048,-.016)]
TC=[(.80,.136,.094,-.004),(.92,.154,.106,-.008),(1.02,.142,.097,0),(1.10,.137,.093,.004),(1.20,.140,.097,.004),(1.28,.146,.101,.002),(1.36,.140,.085,-.008),(1.415,.094,.061,-.014),(1.46,.052,.049,-.016)]   # menino
def folga(T,da,reto=None,y0=None,y1=None):
    r=[]
    for (y,a,b,c) in T:
        a+=da;b+=da
        if reto and y<1.25: a=max(a,reto[0]);b=max(b,reto[1])
        r.append((y,a,b,c))
    f=curva(r); ys=np.linspace(y0 or T[0][0],y1 or T[-1][0],12)
    ext=[np.clip(ys,T[0][0],T[-1][0])]; v=f(ext[0])
    return [(ys[i],v[0][i],v[1][i],v[2][i]) for i in range(12)]
def rugas(P,amp=1.):
    x,y,z=P.T; a=np.arctan2(x,z)
    w=np.sin(52*y+2.2*np.sin(2*a+1)+9*x)*np.exp(-((y-1.06)/.09)**2)
    w2=np.sin(30*x+24*y+3*np.sin(11*z+7*y))*np.exp(-((y-1.27)/.12)**2)*.6
    w3=np.sin(6*a+3*np.sin(5*y))*ss(1.05,.86,y)*.55
    return RU[0]*amp*.0050*(w+w2+w3)

# ---------- corpo
def cabeca(o,p):
    m=o['sexo']=='m'; q=p.get('queixo',1.); fz=1. if m else .80
    def f(P0):
        P=espelha(P0)
        d=elip(P,(0,1.637,-.012),(.074,.083,.093))
        d=smin(d,elip(P,(0,1.585,.018),(.057*q,.080,.064)),.035)
        d=smin(d,elip(P,(0,1.527,.060),(.024*q,.018,.021)),.034)
        d=smin(d,elip(P,(.036*q,1.548,.022),(.022*q,.030,.040)),.03)
        d=smin(d,elip(P,(.039,1.592,.048),(.021,.020,.021)),.034)
        d=smin(d,elip(P,(.020,1.640,.070),(.034,.011,.015)),.020)
        d=-smin(-d,elip(P,(.031,1.619,.101),(.019,.013,.020)),.014)
        d=smin(d,tubo(P,(0,1.634,.078),(0,1.590,.103 if m else .0985),[.0065*fz,.0075*fz,.0105*fz]),.010)
        d=smin(d,elip(P,(.010*fz,1.587,.090),(.008*fz,.007*fz,.010*fz)),.007)
        d=smin(d,elip(P,(0,1.560,.076),(.024,.013,.014)),.012)
        d=smin(d,elip(P,(.0775 if not p.get('esconde') else .060,1.603,-.006),(.008,.029,.017)),.006)
        r=.054 if m else .041
        d=smin(d,tubo(P,(0,1.40,-.022),(0,1.56,-.012),[r+.012,r,r+.001]),.03)
        T=TM if m else TF
        tr=smax(loft(P,[(y,a-.004,b-.004,c) for y,a,b,c in T]),1.22-P[:,1],.01)
        return smin(d,tr,.03)
    return f
def braco(o,g=1.,ini=-1.):
    m=o['sexo']=='m'
    rb=[.050,.047,.043,.036] if m else [.041,.038,.034,.029]
    ra=[.036,.041,.036,.027,.024] if m else [.029,.032,.028,.021,.019]
    rb=[r*g for r in rb]; ra=[r*g for r in ra]; e=1. if m else .88
    pu=o['pul']; D=V(S2,-S2,0); F=V(0,0,1.); N=V(S2,S2,0)   # D ao longo do braço, F frente, N para fora
    pt=lambda d,f,n: pu+e*(d*D+f*F+n*N)
    def f(P):
        d=smin(tubo(P,o['ombro'],o['cot'],rb),tubo(P,o['cot'],pu,ra),.02)
        Q=np.c_[(P-pu)@D,(P-pu)@F,(P-pu)@N]/e
        pal=elip(Q,(.050,.004,-.002),(.050,.040,.0155))*e
        d=smin(d,pal,.022)
        for i,(ff,l) in enumerate([(.029,.072),(.010,.080),(-.009,.075),(-.027,.060)]):
            c=.085-abs(i-1.2)*.004
            k1=pt(c,ff,-.002); k2=pt(c+l*.5,ff*1.05,-.008); k3=pt(c+l*.95,ff*1.02,-.026)
            d=smin(d,np.minimum(tubo(P,k1,k2,[.0095*e,.0085*e]),tubo(P,k2,k3,[.0085*e,.0068*e])),.006)
        t1=pt(.022,.030,-.004); t2=pt(.060,.054,-.014); t3=pt(.092,.058,-.024)
        d=smin(d,np.minimum(tubo(P,t1,t2,[.014*e,.0105*e]),tubo(P,t2,t3,[.0105*e,.008*e])),.012)
        return smax(d,ini-eixo_braco(P,o),.004)
    return f
def perna(o,g=1.,corta=.006,topo=9.):
    m=o['sexo']=='m'
    a=[.084,.080,.070,.057,.052] if m else [.086,.078,.066,.053,.047]
    b=[.050,.055,.051,.039,.033] if m else [.045,.050,.046,.034,.028]
    def f(P,corta=corta):
        d=smin(tubo(P,o['quad'],o['joe'],[r*g for r in a]),tubo(P,o['joe'],o['tor'],[r*g for r in b],arco=(0,0,-.018)),.03)
        t=o['tor']
        d=smin(d,elip(P,(t[0],.036,-.036),(.030,.036,.036)),.03)
        d=smin(d,tubo(P,(t[0],.055,.0),(t[0]+.012,.024,.135),[.034,.033,.022],arco=(0,.004,0)),.03)
        d=smin(d,elip(P,(t[0]+.010,.020,.135),(.042,.017,.040)),.02)
        return smax(smax(d,corta-P[:,1],.006),P[:,1]-topo,.004)
    return f
def sola(o,sap):
    t=o['tor']
    def f(P):
        x=P[:,0]-t[0]-.055*np.clip(P[:,2]+.04,0,1); z=P[:,2]
        lar=curva([(-.085,.016),(-.06,.034),(0,.037),(.09,.048),(.15,.046),(.175,.036),(.194,.012)])(z)[0]
        base=np.maximum(np.abs(x)-lar,np.maximum(z-.192,-.088-z))
        if not sap: return smax(base,np.abs(P[:,1]-.008)-.008,.004)
        alt=curva([(-.09,.084),(-.05,.100),(.015,.098),(.055,.078),(.11,.057),(.17,.047),(.20,.026)])(z)[0]
        d=smax(base,P[:,1]-alt+(x/lar)**2*.022,.03)
        if sap==2: d=smin(d,smax(tubo(P,(t[0],.05,-.026),(t[0],.125,-.014),[.043,.041]),P[:,1]-.090-.25*(P[:,2]+.02),.006),.018)
        return smax(d,-P[:,1],.006)
    return f

# ---------- roupa
def manga(o,ate,r0,r1,am=1.):
    def f(P):
        u=eixo_braco(P,o); fim=o['ombro']+ate*V(S2,-S2,0)
        ini=o['ombro']-V(S2,-S2,0)*.02
        n=max(3,int(ate/.09)+1); d=tubo(P,ini,o['ombro']+(ate+.05)*V(S2,-S2,0),list(np.linspace(r0,r1,n)))
        ang=np.arctan2(P[:,2]-o['ombro'][2],(P-o['ombro'])@V(S2,S2,0))
        d=d+RU[0]*am*.0042*np.sin(75*u+1.6*np.sin(ang*2+1))*(np.exp(-((u-.29)/.07)**2)+.6*np.exp(-((u-.02)/.07)**2)+.5*ss(ate-.16,ate,u))
        return smax(d,u-ate,.006)
    return f
def camisa(o,T,barra,mang,r0,r1,da=.014,reto=None,gola=1.445,am=1.,frente=None,seio=0,decote=0.,sobre=None,fg=.010,ate=9.,ks=.04):
    L=folga(T,da,reto,barra,1.47); mg=manga(o,mang,r0,r1,am) if mang else None
    def f(P0):
        P=espelha(P0); d=loft(P,L)
        if seio: d=smin(d,elip(P,(.060,1.250,.058+da*.6),(.056*seio,.056,.046*seio)),.05)
        if mg: d=smin(d,mg(P),.035)
        if sobre: d=smin(d,smax(sobre(P0)-fg,P0[:,1]-ate,.03),ks)
        d=d+rugas(P0,am)
        d=smax(d,barra+.012*np.cos(2*np.arctan2(P0[:,0],P0[:,2]))-P[:,1],.006)
        # gola: tira o cilindro do pescoço, mais fundo na frente
        g=np.sqrt(P[:,0]**2+(P[:,2]+.012)**2)
        corte=(gola-.018-(.42+decote)*np.clip(P[:,2]+.01,-.05,.2))-P[:,1]
        d=smax(d,-smax(g-.105-decote*.05,corte,.02),.006)
        if frente: d=smax(d,-frente(P0),.006)
        return d
    return f
def calca(o,barra,r_c,r_j,r_b,am=1.,cint=1.0,T=None):
    L=folga(T,.012,None,.80,cint)
    def f(P0):
        P=espelha(P0); fim=o['joe']+(o['tor']-o['joe'])*1.05
        a=tubo(P,o['quad'],o['joe'],[r_c,r_c*.96,(r_c+r_j)/2,r_j]); 
        d=a if barra>.5 else smin(a,tubo(P,o['joe'],fim,[r_j,(r_j+r_b)/2,r_b],arco=(0,0,-.008)),.02)
        y=P[:,1]; ang=np.arctan2(P[:,0]-.092,P[:,2])
        d=d+RU[0]*am*.0045*np.sin(62*y+1.8*np.sin(ang*2))*(np.exp(-((y-.50)/.08)**2)+.9*np.exp(-((y-.86)/.06)**2)+.9*ss(.24,.10,y))
        d=smin(d,loft(P,L),.03)
        return smax(smax(d,barra-y,.006),y-cint,.006)
    return f
def saia(barra,topo,larg,prof,T,n=9,amp=.055,da=.012,cz=0):
    L=folga(T,da,None,.93,topo); L=[(barra,larg,prof,cz),(barra+(.93-barra)*.5,(larg*1.0+L[0][1])*.5,(prof+L[0][2])*.5,cz*.6)]+L
    pr=lambda a,y: amp*ss(.95,barra+.05,y)*(np.sin(n*a+1.1*np.sin(2*a)+2*y)+.45*np.sin((2*n+1)*a+1.3))
    return L,pr
def vestido(o,T,barra,larg,prof,mang,r0,r1,seio,n=9,amp=.055,gola=1.44,decote=.25):
    L,pr=saia(barra,1.02,larg,prof,T,n,amp)
    cima=camisa(o,T,.95,mang,r0,r1,.009,None,gola,.55,None,seio,decote)
    return lambda P: smin(loft(P,L,pr),cima(P),.02)
def ruido(P,f,s=0):
    x,y,z=(P*f).T
    return (np.sin(x+1.7*np.sin(y*.9+s)+s)*np.sin(y*1.1+1.3*np.sin(z+s*2))+np.sin(z*1.05+1.5*np.sin(x*.8+s*3))*np.sin(y+.7*x+s))*.5
def smaxc(a,b): return smax(a,b,.012)
def cranio(P,g): return elip(P,(0,1.637,-.012),(.076,.085,.095))-g+.002
def testa(P,y0=1.665,z0=.052,ore=1.60):
    # região do rosto a deixar livre (negativo dentro)
    x=np.abs(P[:,0]); lin=y0-.5*x*x/.06
    d=np.maximum(P[:,1]-lin,(z0-.030*ss(.03,.075,x))-P[:,2])
    return d

PESSOAS=[]
def pessoa(**k): PESSOAS.append(k)
def monta(i):
    C=[]  # camadas: nome,cor,f,bbox,h,tris,espelha,peso,cobre,tom
    def cam(nome,cor,f,bb,h,tris,esp=False,peso='corpo',cobre=True,tom=None): C.append(dict(nome=nome,cor=cor,f=f,bb=bb,h=h,tris=tris,esp=esp,peso=peso,cobre=cobre,tom=tom))
    BT=((-.42,.74,-.22),(.42,1.52,.24)); BB=((.02,.70,-.13),(.62,1.47,.13)); BP=((.0,-.01,-.16),(.24,1.0,.22)); BC=((-.12,1.22,-.15),(.12,1.76,.15))
    BL=((-.30,.05,-.20),(.30,1.03,.22)); BS=((.0,-.01,-.12),(.20,.12,.23)); BH=((-.20,1.10,-.26),(.20,1.84,.17))
    sexo='fmfmfmfc'[i]; o=osso(sexo); T=dict(f=TF,m=TM,c=TC)[sexo]   # c = criança: traços e braços finos
    g=[1,1,1.04,1.02,.98,1.06,.98,.98][i]
    cam('cab','pele',cabeca(o,dict(esconde=i in(0,4),queixo=[.83,1.06,.93,1.04,.86,1.07,.84,.93][i])),BC,.0045,1000,peso='cab',cobre=False)
    cam('braco','pele',braco(o,g,[.13,.34,.42,.17,.10,.15,.13,.11][i]),BB,.0052,[520,420,400,500,520,520,480,520][i],True,'braco',False)
    if i in(0,2,4,5,6,7): cam('perna','pele',perna(o,g*(.90 if i==7 else 1),.006 if i==0 else (.056 if i in(2,6) else .074),[.30,0,.50,0,.72,.60,.62,.60][i]),BP,.0065,[330,0,300,0,440,360,360,360][i],True,'perna',False)
    fr=lambda larg,y0=0.: (lambda P: np.maximum(np.abs(P[:,0])-larg-.10*np.clip(P[:,1]-1.18,0,.3)-.10*np.clip(1.0-P[:,1],0,.3), .0-P[:,2]))
    fio=lambda fr_,s=0: (lambda P: .86+.22*ruido(P*V(1,.25,1),fr_,s))
    if i==0:
        cam('vest','branco',vestido(o,T,.115,.235,.205,.13,.046,.050,1.,10,.06),BL[0:1]+((.30,1.50,.24),),.009,1300,peso='saia')
        C[-1]['bb']=((-.32,.08,-.24),(.32,1.50,.26))
        base=camisa(o,T,.95,.30,.050,.060,.020,None,1.456,.8,None,1.,sobre=C[-1]['f'],fg=.010,ks=.012)
        def xale(P):
            x,y,z=P.T; ax=np.abs(x); u=eixo_braco(espelha(P),o)
            d=base(P)-RU[0]*.0040*np.sin(9*np.arctan2(x,z-.02)+26*y+2*np.sin(20*y))
            fre=ss(-.03,.05,z)
            lim=fre*(1.04+1.05*np.clip(ax-.055,0,1)+1.2*np.clip(.055-ax,0,1))+(1-fre)*(1.02+.85*ax)
            lim=np.where(ax>.20,-9,lim)+0*y
            d=smax(d,lim-y,.008); d=smax(d,u-.205-.02*np.sin(6*y),.008)
            abre=np.maximum(ax-.020-.16*np.clip(1.42-y,0,.5),-z+.0)
            return smax(d,-abre,.010)
        cam('xale','cor',xale,((-.48,.98,-.20),(.48,1.54,.24)),.0075,1000,peso='roupa')
        cam('faixa','cor',lambda P,vf=C[0+[c['nome'] for c in C].index('vest')]['f']: smax(vf(P)-.008+RU[0]*.0022*np.sin(130*P[:,1]+4*P[:,0]),np.abs(P[:,1]-1.052)-.036,.008),((-.2,.98,-.16),(.2,1.13,.16)),.007,240,peso='tronco')
        def cabelo(P):
            d=smaxc(cranio(P,.016),-testa(P,1.690,.050)); 
            q=P.copy(); q[:,0]+=.012*np.sin(26*P[:,1])
            m=loft(q,[(1.17,.050,.022,-.100),(1.26,.088,.036,-.106),(1.38,.096,.044,-.098),(1.48,.092,.058,-.070),(1.58,.092,.078,-.045),(1.66,.088,.090,-.022),(1.70,.070,.080,-.018)])
            m=smax(m,-testa(P,1.75,.030),.02)
            return smin(d,m,.03)+.0045*np.sin(np.arctan2(P[:,0],-P[:,2])*17+14*P[:,1])*ss(1.72,1.62,P[:,1])
        cam('cabelo','cabelo',cabelo,BH,.007,800,peso='cabelo',tom=fio(120))
        cam('sola','sapato',sola(o,False),BS,.006,90,True,'perna',False)
    if i==1:
        cam('camisa','branco',camisa(o,T,.90,.40,.055,.046,.013,(.160,.112)),((-.62,.86,-.2),(.62,1.52,.2)),.0085,1100,peso='roupa')
        CM=C[-1]['f']
        CA=calca(o,.045,.092,.064,.062,1.,.98,T)
        cam('calca','claro',CA,((-.24,.02,-.18),(.24,1.0,.2)),.0085,900,peso='perna2')
        cam('colete','cor',lambda P,f=camisa(o,T,.875,0,0,0,.024,(.172,.124),1.47,.7,lambda P: np.maximum(np.abs(P[:,0])-.004-.42*np.clip(P[:,1]-1.20,0,.3),-P[:,2]),sobre=lambda P:np.minimum(CA(P),np.maximum(CM(P),np.abs(P[:,0])-.140-.12*np.clip(1.25-P[:,1],0,.4))),fg=.012,ks=.03): smax(smax(f(P),np.abs(P[:,0])-.150-.22*np.clip(1.40-P[:,1],0,.4),.012),-(np.sqrt((np.abs(P[:,0])-.215)**2+(P[:,1]-1.355)**2*.55)-.075),.008),((-.25,.84,-.2),(.25,1.5,.2)),.0075,700,peso='tronco')
        def cabelo(P):
            d=smaxc(cranio(P,.013+.010*ss(1.66,1.74,P[:,1])+.006*ss(-.02,.08,P[:,2])),-testa(P,1.683,.040))
            return smax(d,1.565+.35*np.clip(P[:,2]+.09,0,.1)-P[:,1],.01)+.003*ruido(P,110)
        cam('cabelo','cabelo',cabelo,BH,.0055,480,peso='cab',tom=fio(150))
        barba=cabeca(o,dict(queixo=1.06))
        def fbarba(P):
            x,y,z=P.T; ax=np.abs(x)
            d=barba(P)-.0032
            cima=1.571-.10*np.clip(ax-.02,0,.03)+.55*np.clip(ax-.045,0,.05)+.25*np.clip(.04-z,0,.05)
            d=smax(d,y-cima,.003); d=smax(d,1.508+.35*np.clip(.055-z,0,.08)-y,.004); d=smax(d,.0-z,.003)
            d=smax(d,-elip(P,(0,1.558,.095),(.020,.0085,.03)),.003)
            return smax(d,-elip(P,(0,1.588,.108),(.019,.0145,.03)),.003)
        cam('barba','cabelo',fbarba,((-.09,1.49,-.01),(.09,1.62,.13)),.0038,360,peso='cab',tom=lambda P:.95+0*P[:,0])
        cam('sapato','sapato',sola(o,1 if i==2 else 2),BS,.006,170,True,'perna')
    if i==2:
        cam('vest','branco',vestido(o,folga(T,.012),.33,.205,.185,.0,0,0,1.1,8,.05),((-.3,.28,-.24),(.3,1.50,.25)),.009,900,peso='saia')
        cam('casaco','cor',camisa(o,T,.80,.475,.053,.041,.026,(.186,.150),1.480,1.,fr(.028),1.1,sobre=C[-1]['f'],fg=.012),((-.62,.76,-.22),(.62,1.52,.22)),.0085,1300,peso='roupa')
        def cabelo(P):
            d=smaxc(cranio(P,.022),-testa(P,1.684,.046))
            d=smin(d,elip(P,(0,1.695,-.105),(.046,.042,.040)),.012)
            return smax(d,1.555+.2*np.clip(P[:,2]+.09,0,.1)-P[:,1],.012)+.0045*ruido(P,75,1)
        cam('cabelo','cabelo',cabelo,BH,.006,620,peso='cab',tom=fio(110,2))
        cam('sapato','sapato',sola(o,1 if i==2 else 2),BS,.006,170,True,'perna')
        def oculos(P0):
            P=espelha(P0); q=P-V(.031,1.612,.097)
            r=np.sqrt((q[:,0]/1.12)**2+q[:,1]**2); d=np.sqrt((r-.0195)**2+(q[:,2]+.16*q[:,0])**2)-.0026
            d=np.minimum(d,tubo(P,(0,1.616,.099),(.010,1.616,.098),[.0026,.0026]))
            return np.minimum(d,tubo(P,(.052,1.616,.090),(.080,1.612,.0),[.0026,.0026]))
        cam('oculos','escuro',oculos,((-.1,1.58,-.01),(.1,1.65,.112)),.0032,420,peso='cab',cobre=False)
    if i==3:
        barr=lambda T:[(y,a+.010*np.exp(-((y-1.06)/.12)**2),b+.030*np.exp(-((y-1.06)/.12)**2),c+.022*np.exp(-((y-1.06)/.12)**2)) for y,a,b,c in T]
        cam('camisa','cor',camisa(o,barr(T),.85,.235,.057,.066,.018,(.184,.140),1.462,1.,sobre=lambda P:CA(P),fg=.012),((-.5,.80,-.2),(.5,1.52,.24)),.0085,1200,peso='roupa')
        cam('gola','cor',lambda P: smax(np.abs(np.sqrt((P[:,0]/1.05)**2+(P[:,2]+.010-.35*(1.46-P[:,1]))**2)-.071-.25*(1.485-P[:,1]))-.006,np.maximum(np.abs(P[:,1]-1.466+.45*np.clip(P[:,2],0,.1))-.020,-(np.maximum(np.abs(P[:,0])-.012-.5*np.clip(P[:,1]-1.42,0,.1),-P[:,2]))),.004),((-.12,1.38,-.12),(.12,1.5,.14)),.0055,260,peso='tronco')
        CA=calca(o,.045,.094,.067,.065,1.1,.98,barr(T))
        cam('calca','branco',CA,((-.24,.02,-.18),(.24,1.0,.22)),.0085,900,peso='perna2')
        cam('cabelo','cabelo',lambda P: smax(smaxc(cranio(P,.012),-testa(P,1.75,.012)),1.560-P[:,1],.01)+.003*ruido(P,100),BH,.006,300,peso='cab',tom=fio(140))
        cam('bigode','cabelo',lambda P: tubo(espelha(P),(0,1.572,.093),(.030,1.560,.074),[.0085,.0085,.004]),((-.045,1.54,.05),(.045,1.59,.12)),.0035,120,peso='cab')
        def chapeu(P0):
            P=P0-V(0,1.690,-.010); c,s=np.cos(.10),np.sin(.10); P=np.c_[P[:,0],P[:,1]*c+P[:,2]*s,P[:,2]*c-P[:,1]*s]
            r=np.sqrt((P[:,0]/.87)**2+P[:,2]**2); a=np.arctan2(P[:,0],P[:,2])
            aba=np.abs(P[:,1]-.10*np.clip(np.abs(P[:,0])-.09,0,1)*1.2+.12*np.clip(P[:,2]-.10,0,1))-.0045
            aba=smax(aba,r-.172,.006)
            copa=smax(r-.106+.10*np.clip(P[:,1],0,.2),np.maximum(P[:,1]-.100+.022*np.exp(-(P[:,0]/.026)**2),-P[:,1]-.004),.022)
            return smin(aba,copa,.010)
        cam('chapeu','palha',chapeu,((-.19,1.62,-.21),(.19,1.86,.19)),.006,700,peso='cab',tom=lambda P:.96+.05*np.sin(P[:,1]*500))
        def fita(P0):
            P=P0-V(0,1.690,-.010); c,s=np.cos(.10),np.sin(.10); P=np.c_[P[:,0],P[:,1]*c+P[:,2]*s,P[:,2]*c-P[:,1]*s]
            r=np.sqrt((P[:,0]/.87)**2+P[:,2]**2); return smax(r-.1095+.10*np.clip(P[:,1],0,.2),np.abs(P[:,1]-.021)-.0135,.004)
        cam('fita','cor',fita,((-.13,1.67,-.15),(.13,1.76,.13)),.006,200,peso='cab')
        cam('sapato','sapato',sola(o,1 if i==2 else 2),BS,.006,170,True,'perna')
    if i==4:
        cam('blusa','cor',camisa(o,T,.89,.15,.047,.060,.016,(.166,.120),1.44,.9,None,1.02,.15,sobre=lambda P:CA(P),fg=.010),((-.4,.86,-.2),(.4,1.50,.2)),.008,1050,peso='roupa')
        CA=calca(o,.60,.098,.088,.08,1.,1.0,T)
        cam('short','branco',CA,((-.24,.56,-.18),(.24,1.02,.2)),.008,560,peso='perna2')
        def cabelo(P):
            d=smaxc(cranio(P,.020),-testa(P,1.690,.045))
            v=elip(P,(0,1.655,-.050),(.142,.135,.118)); v=smin(v,elip(P,(0,1.52,-.075),(.150,.125,.085)),.05)
            v=smax(v,-testa(P,1.735,.012),.03)
            return smin(d,v,.03)+.013*ruido(P,62,.5)+.005*ruido(P,130,2)
        cam('cabelo','cabelo',cabelo,((-.22,1.34,-.24),(.22,1.86,.14)),.007,1300,peso='cabelo',tom=lambda P:np.clip(.80-.42*ruido(P,62,.5)-.15*ruido(P,130,2),.4,1.2))
        cam('sapato','sapato',sola(o,1 if i==2 else 2),BS,.006,170,True,'perna')
    if i==5:
        cam('camiseta','branco',camisa(o,T,.90,.12,.054,.060,.012,(.162,.114),1.446,.8,sobre=lambda P:CA(P),fg=.005),((-.4,.86,-.2),(.4,1.52,.2)),.0085,560,peso='roupa')
        C5=C[-1]['f']
        cam('camisa','cor',camisa(o,T,.83,.215,.060,.070,.024,(.190,.144),1.474,1.1,fr(.040),sobre=lambda P:np.minimum(CA(P),C5(P)),fg=.012),((-.5,.78,-.22),(.5,1.52,.22)),.008,1250,peso='roupa')
        CA=calca(o,.47,.100,.086,.08,1.1,.98,T)
        cam('bermuda','branco',CA,((-.24,.43,-.18),(.24,1.0,.2)),.008,650,peso='perna2')
        cam('cabelo','cabelo',lambda P: smax(smaxc(cranio(P,.004+.016*ss(1.655,1.70,P[:,1])),-testa(P,1.688,.036)),1.585-P[:,1],.01)+.0025*ruido(P,190),BH,.0055,480,peso='cab',tom=lambda P:.9+.2*ruido(P,190))
        cam('sapato','sapato',sola(o,1 if i==2 else 2),BS,.006,170,True,'perna')
    if i==6:   # moça de cabelo preso: blusa da cor do peão, saia clara rodada até o joelho
        L6,p6=saia(.47,1.045,.222,.200,T,8,.055,.012)
        cam('saia','claro',lambda P: loft(P,L6,p6),((-.32,.42,-.26),(.32,1.08,.26)),.0085,800,peso='saia')
        SA=C[-1]['f']
        cam('blusa','cor',camisa(o,T,.965,.225,.044,.060,.017,(.140,.104),1.45,1.,None,1.,.12,sobre=SA,fg=.010,ks=.03),((-.44,.92,-.2),(.44,1.51,.2)),.008,1200,peso='roupa')
        def cabelo(P):
            y,z=P[:,1],P[:,2]
            d=smaxc(cranio(P,.012+.004*ss(1.66,1.74,y)),-testa(P,1.692,.040))
            d=smax(d,1.560+.55*np.clip(z+.09,0,.12)-y,.012)
            d=d+.0026*np.sin(np.arctan2(P[:,0],y-1.70)*15)*ss(.05,-.03,z)   # penteado para trás
            q=P.copy(); q[:,0]=q[:,0]+.010*np.sin(17*y+1)
            r=tubo(q,(0,1.700,-.118),(0,1.470,-.158),[.020,.037,.040,.032,.010],1.,(0,.022,-.050))
            r=r+.0040*np.sin(np.arctan2(q[:,0],-(z+.15))*8+20*y)
            return smin(d,r,.014)
        cam('cabelo','cabelo',cabelo,((-.12,1.42,-.27),(.12,1.80,.14)),.006,860,peso='cab',tom=fio(120,1))
        cam('laco','cor',lambda P: np.sqrt((np.sqrt(P[:,0]**2+((P[:,1]-1.706)*.94-(P[:,2]+.122)*.34)**2)-.0215)**2+((P[:,1]-1.706)*.34+(P[:,2]+.122)*.94)**2)-.0085,((-.05,1.66,-.17),(.05,1.75,-.07)),.0045,160,peso='cab')
        cam('sapato','sapato',sola(o,1),BS,.006,170,True,'perna')
    if i==7:   # menino de uns 12 anos: camiseta e boné da cor do peão, bermuda jeans
        cam('camiseta','cor',camisa(o,T,.865,.165,.048,.066,.018,(.164,.118),1.448,1.,sobre=lambda P:CA(P),fg=.011),((-.4,.82,-.2),(.4,1.52,.2)),.008,1050,peso='roupa')
        CA=calca(o,.46,.096,.086,.082,1.1,.98,T)
        cam('bermuda','claro',CA,((-.24,.42,-.18),(.24,1.0,.2)),.008,650,peso='perna2')
        cam('cabelo','cabelo',lambda P: smax(smaxc(cranio(P,.011),-testa(P,1.672,.040)),1.572+.15*np.clip(P[:,2]+.09,0,.1)-P[:,1],.01)+.003*ruido(P,120),BH,.0055,380,peso='cab',tom=fio(140,1))
        def bone(P):
            x,y,z=P.T
            copa=smax(cranio(P,.021),1.667+.10*z-y,.006)
            ab=np.abs(y-(1.683-.20*(z-.08)-2.6*x*x))-.0042
            ab=smax(ab,smax((np.sqrt((x/.080)**2+((z-.070)/.118)**2)-1)*.085,.045-z,.004),.004)
            return smin(smin(copa,ab,.007),elip(P,(0,1.7435,-.012),(.011,.006,.011)),.003)
        cam('bone','cor',bone,((-.12,1.62,-.14),(.12,1.79,.21)),.0055,760,peso='cab')
        cam('sapato','sapato',sola(o,2),BS,.006,170,True,'perna')
    if i in(4,5,7):
        so=sola(o,False); cam('solado','branco',lambda P: smax(so(P*V(1,.75,1))-.003,-P[:,1],.004),BS,.006,90,True,'perna')
    # traços do rosto
    olh=lambda P: elip(P,(.0305,1.6160,.0735),(.0140,.0068,.0115))
    def tom_olho(P):
        x=np.abs(P[:,0])-.0305; return np.sqrt(x*x+(P[:,1]-1.6165)**2)
    cam('olho','olho',olh,((.010,1.60,.05),(.05,1.635,.09)),.0022,60,True,'cab',False,None)
    cam('iris','escuro',lambda P: elip(P,(.0300,1.6162,.0795),(.0064,.0062,.0066)),((.02,1.605,.06),(.04,1.628,.09)),.0018,40,True,'cab',False)
    gs=1.35 if sexo=='m' else 1.0
    CB=C[0]['f']; largb=.0225 if sexo=='m' else .0205; gb=.0062 if sexo=='m' else .0074
    def fsobr(P):
        x=np.abs(P[:,0]); t=np.clip((x-.0125)/.038,0,1); yc=1.6380+.0050*np.sin(np.pi*(t*.85+.12))-.0040*t
        return np.maximum(CB(P)-.0024,np.maximum(np.abs(P[:,1]-yc)-.0030*gs*(1-.55*t),np.abs(x-.0315)-.0190))
    cam('sobr','sobr',fsobr,((.008,1.62,.04),(.058,1.655,.11)),.0021,80,True,'cab',False)
    ymeio=lambda x: 1.5580+9.*x*x
    def fboca(P):
        x=np.abs(P[:,0]); k=np.clip(1-(x/largb)**2,0,1)**.7
        return np.maximum(CB(P)-.0016,np.maximum(np.abs(P[:,1]-ymeio(x)+.0008)-gb*k,x-largb))
    cam('boca','boca',fboca,((-.034,1.54,.05),(.034,1.58,.11)),.0021,150,False,'cab',False)
    cam('riso','boca',lambda P: np.maximum(CB(P)-.0022,np.maximum(np.abs(P[:,1]-ymeio(P[:,0]))-.0009,np.abs(P[:,0])-largb*1.12)),((-.034,1.545,.05),(.034,1.58,.11)),.0016,70,False,'cab',False,lambda P:.42+0*P[:,0])
    if i==7:   # cabeça de criança: um pouco maior que a de adulto, crescendo a partir do pescoço
        K=.13; inv=lambda P: np.c_[P[:,0],P[:,1]-1.49,P[:,2]+.010]/(1+K*ss(1.45,1.56,P[:,1]))[:,None]+V(0,1.49,-.010)
        for c in C:
            if c['peso']!='cab': continue
            c['f']=lambda P,f=c['f']: f(inv(P))*(1+K*ss(1.45,1.56,P[:,1])); c['inv']=inv
            if c['tom']: c['tom']=lambda P,f=c['tom']: f(inv(P))
            c['bb']=tuple(tuple((q-m)*(1+K)+m if k!=1 or q>m else q for k,(q,m) in enumerate(zip(b,(0,1.49,-.010)))) for b in c['bb'])
    return o,C

# ---------- malha: redes de superfície
def campo(f,P):
    r=np.empty(len(P)); n=400000
    for i in range(0,len(P),n): r[i:i+n]=f(P[i:i+n])
    return r
def malha(f,bb,h):
    lo=V(*bb[0])-h*2; hi=V(*bb[1])+h*2; n=np.ceil((hi-lo)/h).astype(int)+1
    ax=[lo[k]+h*np.arange(n[k]) for k in range(3)]
    G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3); v=campo(f,G).reshape(n)
    s=v<0; c=[slice(None,-1),slice(1,None)]
    tot=sum(s[c[a],c[b],c[d]].astype(int) for a in(0,1) for b in(0,1) for d in(0,1)); viva=(tot>0)&(tot<8)
    idx=-np.ones(viva.shape,int); I=np.argwhere(viva); idx[viva]=np.arange(len(I))
    ac=np.zeros((len(I),3)); ct=np.zeros(len(I))
    def val(d): return v[I[:,0]+d[0],I[:,1]+d[1],I[:,2]+d[2]]
    for e in range(3):
        o=[k for k in range(3) if k!=e]
        for a in(0,1):
            for b in(0,1):
                p=[0,0,0]; p[o[0]]=a;p[o[1]]=b; q=p[:]; q[e]=1
                x,y=val(p),val(q); m=(x<0)!=(y<0); t=np.where(m,x/(x-y+1e-30),0)
                w=np.zeros((len(I),3)); w[:]=p; w[:,e]=t; ac+=w*m[:,None]; ct+=m
    Vt=lo+h*(I+ac/ct[:,None])
    F=[]
    for e in range(3):
        o1,o2=(e+1)%3,(e+2)%3
        A=s[tuple(slice(None,-1) if k==e else slice(1,-1) for k in range(3))]; B=s[tuple(slice(1,None) if k==e else slice(1,-1) for k in range(3))]
        E=np.argwhere(A!=B); sg=A[A!=B]
        if not len(E): continue
        E=E+1; E[:,e]-=1
        def cel(a,b): Q=E.copy(); Q[:,o1]-=a; Q[:,o2]-=b; return idx[Q[:,0],Q[:,1],Q[:,2]]
        q=np.c_[cel(1,1),cel(0,1),cel(0,0),cel(1,0)]; q=np.where(sg[:,None],q,q[:,::-1]); F.append(q)
    F=np.concatenate(F); F=F[(F>=0).all(1)]
    return Vt,np.r_[F[:,[0,1,2]],F[:,[0,2,3]]]
def grad(f,P,e):
    g=np.stack([campo(f,P+np.eye(3)[k]*e)-campo(f,P-np.eye(3)[k]*e) for k in range(3)],1)
    return g/(np.linalg.norm(g,axis=1)[:,None]+1e-12)
def simplifica(Vt,F,alvo):
    if len(F)<=alvo: return Vt,F
    me=bpy.data.meshes.new('m'); me.from_pydata(Vt.tolist(),[],F.tolist()); me.update()
    ob=bpy.data.objects.new('m',me); bpy.context.collection.objects.link(ob)
    md=ob.modifiers.new('d','DECIMATE'); md.ratio=alvo/len(F); md.use_collapse_triangulate=True
    ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2=ev.to_mesh()
    v=np.empty(len(m2.vertices)*3); m2.vertices.foreach_get('co',v); m2.calc_loop_triangles()
    t=np.empty(len(m2.loop_triangles)*3,int); m2.loop_triangles.foreach_get('vertices',t)
    ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return v.reshape(-1,3),t.reshape(-1,3)

# ---------- pesos: 0 quadril 1 cintura 2 peito 3 cabeça 4-6 perna E 7-9 perna D 10-12 braço E 13-15 braço D
def pesos(P,o,modo):
    W=np.zeros((len(P),16)); x,y,z=P.T
    if modo=='cab':
        k=ss(1.47,1.56,y); W[:,3]=k; W[:,2]=1-k; return W
    a=ss(.94,1.08,y); b=ss(1.10,1.26,y); c=ss(1.45,1.55,y)
    T=np.zeros((len(P),16)); T[:,0]=1-a; T[:,1]=a*(1-b); T[:,2]=a*b*(1-c); T[:,3]=a*b*c
    if modo=='cabelo':
        k=ss(1.30,1.50,y); W[:,3]=k; W[:,2]=1-k; return W
    if modo=='tronco':
        T[:,2]+=T[:,3]; T[:,3]=0; return T
    if modo in('braco','roupa'):
        for s,j in((1,10),(-1,13)):
            Q=P*V(s,1,1); d=Q-o['ombro']; u=d@V(S2,-S2,0); r=np.linalg.norm(d-u[:,None]*V(S2,-S2,0),axis=1)
            nn=d@V(S2,S2,0); ab=ss(.0,-.05,nn); w=ss(-.045,.075,u)*(1-ss(.085-.032*ab,.135-.050*ab,r-.22*np.clip(u,0,1))) if modo=='roupa' else np.where(x*s>0,ss(-.05,.06,u),0)
            k=ss(.24,.32,u); m=ss(.505,.545,u)
            T*= (1-w)[:,None]; T[:,j]+=w*(1-k); T[:,j+1]+=w*k*(1-m); T[:,j+2]+=w*k*m
        return T
    if modo in('perna','perna2'):
        l=ss(.98,.83,y) if modo=='perna2' else 1-ss(.86,.98,y); L=ss(-.025,.025,x); k=ss(.55,.42,y); f=ss(.125,.07,y) if modo=='perna' else 0*y
        for s,j in((L,4),(1-L,7)):
            w=l*s; T[:,j]=w*(1-k); T[:,j+1]=w*k*(1-f); T[:,j+2]=w*k*f
        T[:,:4]*=(1-l)[:,None]; return T
    if modo=='saia':
        Tb=pesos(P,o,'roupa'); t=.62*ss(1.0,.45,y); L=ss(-.13,.13,x)
        Tb*=(1-t)[:,None]; Tb[:,4]+=t*L; Tb[:,7]+=t*(1-L); return Tb
CORES=['pele','branco','claro','cor','cabelo','sapato','olho','sobr','boca','escuro','palha']
def oct8(n):
    n=n/np.abs(n).sum(1)[:,None]; a=n[:,:2].copy(); m=n[:,2]<0
    s=np.where(a>=0,1,-1); a[m]=((1-np.abs(n[:,[1,0]]))*s)[m]
    return np.clip(np.round(a*127),-127,127).astype(np.int8)
def faz(i):
    t0=time.time(); o,C=monta(i); saida=[]
    for c in C:
        if c['esp']:
            f0=c['f']; c['g']=lambda P,f0=f0: f0(espelha(P))
        else: c['g']=c['f']
    cob=[c for c in C if c['cobre']]
    VT=[];FT=[];NT=[];TT=[];RT=[];WT=[];b=0
    for c in C:
        v,f=malha(c['f'],c['bb'],c['h'])
        if not len(f): print('VAZIA',c['nome']); continue
        esc=np.zeros(len(v),bool)
        for k in cob:
            if k is c: continue
            e1=campo(k['g'],v)<-.010
            if c['peso']=='roupa' and k['peso'] in('tronco','roupa'): e1&=~((np.abs(v[:,0])>.095)&(v[:,1]>1.12))
            esc|=e1
        f=f[~esc[f].all(1)]; us=np.unique(f); mp=-np.ones(len(v),int); mp[us]=np.arange(len(us)); v=v[us]; f=mp[f]
        v,f=simplifica(v,f,int(c['tris']*(.86 if c['tris']>250 else 1)))
        us=np.unique(f); mp=-np.ones(len(v),int); mp[us]=np.arange(len(us)); v=v[us]; f=mp[f]
        RU[0]=1.9; n=grad(c['f'],v,min(.006,c['h']*.8)); RU[0]=1.; d=campo(c['f'],v); v=v-n*np.clip(d,-.004,.004)[:,None]
        # triângulos apontando para fora
        fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); vi=(fn*n[f].sum(1)).sum(1)<0
        if vi.mean()>.5: f=f[:,::-1].copy()
        if c['esp']:
            v=np.r_[v,v*V(-1,1,1)]; n=np.r_[n,n*V(-1,1,1)]; f=np.r_[f,f[:,::-1]+len(v)//2]
        # oclusão: quanto o campo de tudo demora a abrir na direção da normal
        oc=np.zeros(len(v))
        todos=[k for k in C if k['nome'] not in('olho','iris','sobr','boca','riso','oculos')]
        for dist,w in((.012,.9),(.030,.8),(.065,.6),(.13,.35)):
            m=np.min([campo(k['g'],v+n*dist) for k in todos],0); oc+=w*np.clip((dist-m)/dist,0,1.6)*.5
        ao=np.clip(1-.62*oc,.18,1)*(1-.16*ss(.25,-.9,n[:,1]))
        if c['nome'] in('olho','sobr','boca','riso','iris'): ao=ao*0+.88
        tom=c['tom'](v) if c['tom'] else 1.
        if c['nome']=='olho': tom=tom_olho_(v)
        if c['nome']=='cab':  # rosado leve nas faces, sombra na órbita
            u=c['inv'](v) if 'inv' in c else v; x=np.abs(u[:,0]); tom=1-.10*np.exp(-(((x-.031)/.017)**2+((u[:,1]-1.622)/.012)**2))*(u[:,2]>.04)
        if c['nome']=='cab': ao=ao**.55
        VT.append(v);FT.append(f+b);NT.append(n);TT.append(np.clip(ao*tom,0,1.3));RT.append(np.full(len(v),CORES.index(c['cor'])))
        WT.append(pesos(v,o,c['peso'])); b+=len(v); print(i,c['nome'],len(f),end=' | ')
    v,f,n,t,r,W=[np.concatenate(q) for q in(VT,FT,NT,TT,RT,WT)]
    print('\n==',i,'tri',len(f),'vert',len(v),'%.1fs'%(time.time()-t0),flush=True)
    # ordem dos triângulos boa para comprimir: por região e Morton
    cen=v[f].mean(1); q=np.clip((cen-V(-.7,0,-.3))/V(1.4,1.9,.7)*255,0,255).astype(np.int64)
    mo=sum(((q[:,k]>>bt)&1)<<(3*bt+k) for k in range(3) for bt in range(8)); f=f[np.lexsort((mo,r[f[:,0]]))]
    ordem=np.full(len(v),-1); prox=0; nv=[]
    for tri in f:
        for a in tri:
            if ordem[a]<0: ordem[a]=prox; prox+=1; nv.append(a)
    f=ordem[f]; nv=np.array(nv); v,n,t,r,W=v[nv],n[nv],t[nv],r[nv],W[nv]
    top=np.argsort(-W,axis=1)[:,:3]; w=np.take_along_axis(W,top,1); w/=w.sum(1)[:,None]
    pq=np.round((v-V(-.7,-.02,-.35))/1.95*16383).astype(int).clip(0,16383)
    ombro=o['ombro']; cab=dict(nv=len(v),nf=len(f),sexo=o['sexo'],ombro=[float(ombro[0]),float(ombro[1]),float(ombro[2])],alt=float(v[:,1].max()))
    B=bytearray()
    zz=lambda a: ((a<<1)^(a>>31)).astype(np.uint32)
    def plano16(a): u=zz(a.astype(np.int32)); B.extend((u&255).astype(np.uint8).tobytes()); B.extend((u>>8).astype(np.uint8).tobytes())
    for k in range(3): plano16(np.diff(pq[:,k],prepend=0))
    oc=oct8(n).astype(int)
    for k in range(2): B.extend(np.diff(oc[:,k],prepend=0).astype(np.int8).tobytes())
    tq=np.round(np.clip(t,0,1.27)*200).astype(int); B.extend((np.diff(tq,prepend=0)&255).astype(np.uint8).tobytes())
    B.extend(r.astype(np.uint8).tobytes())
    for k in range(3): B.extend(top[:,k].astype(np.uint8).tobytes())
    for k in range(2): B.extend(np.round(w[:,k]*63).astype(np.uint8).tobytes())
    # índices: distância até o maior já visto
    pl=f.reshape(-1); mx=np.maximum.accumulate(np.r_[-1,pl])[:-1]+1; plano16((mx-pl))
    return cab,bytes(B)
def tom_olho_(v):
    x=np.abs(v[:,0])-.0305; r=np.sqrt(x*x+(v[:,1]-1.6165)**2); return 0*r+.66
if __name__=='__main__':
    for i in QUAIS:
        cab,B=faz(i); open(f'{AQUI}/gente-malha-{i}.bin','wb').write(B); json.dump(cab,open(f'{AQUI}/gente-malha-{i}.json','w'))
