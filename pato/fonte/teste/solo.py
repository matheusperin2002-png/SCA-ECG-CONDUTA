# Uma pessoa contra a maquina, partidas inteiras pela tela, com juiz a parte.
import sys,random,json
from playwright.sync_api import sync_playwright
N=int(sys.argv[1]);SEM=int(sys.argv[2]);rnd=random.Random(SEM);falhas=[];erros=[];fotos=set();rodadas=0
def falha(m): falhas.append(m);print('FALHA',m)
with sync_playwright() as p:
    b=p.chromium.launch()
    for g in range(N):
        w,h=rnd.choice([(390,780),(360,640),(430,932)])
        ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True,locale='pt-BR');pg=ctx.new_page()
        pg.on('pageerror',lambda e:erros.append(str(e)));pg.on('console',lambda m:erros.append(m.text) if m.type=='error' else None)
        pg.goto('file:///home/claude/pato/final/index.html')
        def foto(n):
            if SEM==1 and n not in fotos: fotos.add(n);pg.wait_for_timeout(450);pg.screenshot(path=f'/home/claude/pato/teste/fotos/solo-{n}.png')
        foto('0inicio');pg.click('[data-a=ir-solo]');nr=5 if g==0 else rnd.randint(1,5);nv=rnd.randint(0,2)
        if g%2==0: pg.fill('[data-i=nome]','Ana')
        pg.click(f'[data-a=robos][data-x="{nr}"]');pg.click(f'[data-a=nivel][data-x="{nv}"]');pg.click('[data-a=rod][data-x="5"]')
        mods={k:rnd.random()<.5 for k in ['pontos','dobrei','apostar','mosca']}
        for k,v in mods.items():
            if (pg.get_attribute(f'[data-a=mod][data-x={k}]','aria-pressed')=='true')!=v: pg.click(f'[data-a=mod][data-x={k}]')
        foto('1config');pg.click('[data-a=comeca-solo]')
        est=lambda:pg.evaluate('PATO.estado()');cartas=[0]*(nr+1);k=0;feitas=0;mosca=False
        while True:
            k+=1
            if k>1500: falha('travou');break
            pg.wait_for_timeout(470);S=est();v=S['v']
            if S['fase']=='fim': break
            if S['fase']=='rev':
                R=S['res'];r=pg.evaluate(f"CARTAS[{S['bar'][S['r']]}].p[{S['q']}].r");u=S['pal'][-1]
                if R.get('mosca'): mosca=not R['certo']
                else:
                    pe=u[0] if u[1]>r else R['de']
                    if pe!=R['perde'] or R['r']!=r: falha('quem perde')
                    cartas[pe]+=R['n']
                    if S['jog'][pe] not in pg.inner_text('.veredito'): falha('texto do veredito')
                if cartas!=S['cartas']: falha('contagem')
                foto('5revelacao');rodadas+=1;feitas+=1;pg.wait_for_timeout(1250);pg.click('[data-a=nx]');continue
            if S['vez']!=0:
                if pg.query_selector('.seis button:not([disabled]),.tec,[data-a=duvida],[data-a=ac],[data-a=mt]'): falha('pessoa pode jogar na vez da maquina')
                if pg.query_selector('.grito'): foto('4grito')
                else: foto('2pensando')
                if rnd.random()<.03:                       # sai, volta e recarrega no meio da vez da maquina
                    pg.reload();pg.click('[data-a=continuar-solo]');continue
                if rnd.random()<.03: pg.click('[data-a=menu]');pg.wait_for_timeout(300);a=est()['v'];pg.wait_for_timeout(2600);(est()['v']!=a and falha('andou com o menu aberto'));pg.click('.folha .liso');continue
                if rnd.random()<.7:
                    try: pg.click('[data-a=ja]',timeout=1500)
                    except Exception: pass
                else:
                    t=0
                    while est()['v']==v and t<100: pg.wait_for_timeout(100);t+=1
                    if t>=100: falha('maquina nao jogou sozinha')
                continue
            foto('3minha-vez');pg.wait_for_timeout(480)
            if S['fase']=='esc': pg.click(f'.seis button >> nth={rnd.randint(0,5)}')
            elif S['fase']=='apo': pg.click(rnd.choice(['[data-a=ac]','[data-a=ap]']))
            elif S['fase']=='apo2': pg.click(rnd.choice(['[data-a=mt]','[data-a=rc]']))
            else:
                u=S['pal'][-1] if S['pal'] else None
                if u and not S['obr'] and rnd.random()<.4: pg.click('[data-a=duvida]');pg.wait_for_timeout(380);pg.click('[data-a=conf-sim]')
                elif u and not S['obr'] and mods['mosca'] and rnd.random()<.05: pg.click('[data-a=mosca]');pg.wait_for_timeout(380);pg.click('[data-a=conf-sim]')
                else:
                    if not pg.query_selector('.tec'): pg.click('[data-a=tec-abre]');pg.wait_for_timeout(330)
                    if u: pg.click('[data-a=rap][data-x="1"]')
                    else: pg.click('.tec [data-a=k][data-x="9"]')
                    pg.click('[data-a=tec-ok]')
            if est()['v']==v: falha('minha jogada nao entrou em '+S['fase'])
        S=est()
        if S['fase']=='fim':
            foto('6fim')
            if not mosca and feitas!=5: falha(f'rodadas {feitas}')
            pg.click('[data-a=denovo]');T=est()
            if T['fase']!='esc' or T['jog']!=S['jog'] or T.get('nivel')!=nv: falha('jogar de novo')
            pg.click('[data-a=menu]');pg.click('.folha [data-a=sair]');pg.wait_for_timeout(300)
            if not pg.query_selector('[data-a=continuar-solo]'): falha('partida nao ficou guardada')
        ctx.close();print(f'partida {g+1}: {nr} maquinas, nivel {nv}, {[k for k in mods if mods[k]]}, cartas {cartas}',flush=True)
    b.close()
print(f'RESULTADO solo partidas {N} rodadas {rodadas} falhas {len(falhas)} erros {len(erros)}',erros[:3]);sys.exit(1 if falhas or erros else 0)
