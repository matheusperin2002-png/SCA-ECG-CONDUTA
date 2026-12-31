# Anfitriao e convidado saem pelo menu e voltam pelo inicio: a partida tem de continuar igual. E nomes iguais ganham numero.
import sys, json, subprocess, time
from playwright.sync_api import sync_playwright
PB,PH=18871,18872; falhas=[]
def falha(m): falhas.append(m); print('FALHA',m)
broker=subprocess.Popen(['node','/home/claude/pato/mq/broker.mjs',str(PB)],stdout=subprocess.PIPE); broker.stdout.readline()
web=subprocess.Popen([sys.executable,'-m','http.server',str(PH),'--bind','127.0.0.1','-d','/home/claude/pato/final'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(.8)
URL=f'http://127.0.0.1:{PH}/index.html'
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pags=[]; erros=[]
    def nova(cod=None):
        ctx=b.new_context(viewport={'width':390,'height':780},has_touch=True,is_mobile=True,locale='pt-BR'); ctx.add_init_script(f"window.PATO_SERVICOS=['ws://127.0.0.1:{PB}']")
        pg=ctx.new_page(); pg.on('pageerror',lambda e:erros.append(str(e))); pg.goto(URL+('#'+cod if cod else '')); pags.append(pg); return pg
    def espera(f,t=10,msg='espera'):
        fim=time.time()+t
        while time.time()<fim:
            try:
                if f(): return True
            except Exception: pass
            time.sleep(.1)
        falha(msg); return False
    est=lambda pg: pg.evaluate('PATO.estado()'); J=lambda x: json.dumps(x,sort_keys=True)
    h=nova(); h.click('[data-a=ir-rede]'); h.fill('[data-i=nome]','Ana'); h.click('[data-a=cria]'); cod=h.inner_text('.codigo').strip()
    for i in (1,2):
        pg=nova(cod); pg.fill('[data-i=nome]','Ana' if i==1 else 'Beto'); pg.click('[data-a=entra]'); espera(lambda: len(h.evaluate('PATO.sala().ids'))==i+1,10,'nao entrou')
    nomes=h.evaluate('PATO.sala().nomes'); print('nomes na sala:',nomes)
    if len(set(nomes))!=3: falha('nomes iguais sem numero')
    h.click('[data-a=comeca-rede]'); espera(lambda: all(est(q) for q in pags),8,'nao comecou'); time.sleep(.5)
    S=est(h); pags[S['vez']].click('.seis button >> nth=1'); espera(lambda: all(est(q)['fase']=='pal' for q in pags),8,'pergunta'); time.sleep(.5)
    antes=J(est(h))
    # anfitriao sai pelo menu
    h.click('[data-a=menu]'); print('menu do anfitriao:',h.inner_text('.folha [data-a=sair]')); h.click('.folha [data-a=sair]')
    if not h.query_selector('[data-a=volta-rede]'): falha('anfitriao saiu e nao tem como voltar')
    espera(lambda: 'fora do ar' in pags[1].inner_text('#app'),14,'convidado nao viu o anfitriao sair')
    h.click('[data-a=volta-rede]'); espera(lambda: J(est(h))==antes,8,'anfitriao voltou com a mesa diferente')
    espera(lambda: 'fora do ar' not in pags[1].inner_text('#app') and J(est(pags[1]))==antes,12,'convidado nao viu o anfitriao voltar')
    # convidado sai pelo menu e volta
    c=pags[2]; c.click('[data-a=menu]'); c.click('.folha [data-a=sair]')
    if not c.query_selector('[data-a=volta-rede]'): falha('convidado saiu e nao tem como voltar')
    time.sleep(.6); c.click('[data-a=volta-rede]'); espera(lambda: J(est(c))==antes,10,'convidado voltou com a mesa diferente')
    # a partida segue: quem esta na vez palpita
    time.sleep(.6); S=est(h); pg=pags[S['vez']]
    for d in '15': pg.click(f'.tec [data-a=k][data-x="{d}"]')
    pg.click('[data-a=tec-ok]'); espera(lambda: all(len(est(q)['pal'])==1 for q in pags),8,'palpite depois das voltas nao chegou em todos')
    print('erros de pagina:',erros[:3]); b.close()
finally:
    broker.terminate(); web.terminate()
print('RESULTADO sair e voltar falhas',len(falhas)); sys.exit(1 if falhas else 0)
