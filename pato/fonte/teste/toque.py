# Toques repetidos e rapidos: nenhum pode acertar o botao que aparece em seguida no mesmo lugar.
import sys
from playwright.sync_api import sync_playwright
falhas=[]
def falha(m): falhas.append(m); print('FALHA',m)
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h in ((360,640),(375,667),(390,780),(393,851),(412,915),(430,932)):
        ctx=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,locale='pt-BR'); pg=ctx.new_page()
        erros=[]; pg.on('pageerror',lambda e:erros.append(str(e)))
        pg.goto('file:///home/claude/pato/final/index.html'); pg.click('[data-a=ir-mesa]'); pg.click('[data-a=comeca-mesa]')
        est=lambda: pg.evaluate('PATO.estado()')
        def toca(sel,n,dt=90):
            bx=pg.locator(sel).bounding_box(); x,y=bx['x']+bx['width']/2,bx['y']+bx['height']/2
            for i in range(n): pg.touchscreen.tap(x,y); pg.wait_for_timeout(dt)
        pg.wait_for_timeout(500)
        # 3 toques no numero da pergunta: nao pode digitar nada no teclado
        toca('.seis button >> nth=4',3); pg.wait_for_timeout(200)
        S=est()
        if S['fase']!='pal' or S['pal']: falha(f'{w}: numero da pergunta')
        if pg.inner_text('.visor b').strip()!='seu palpite': falha(f'{w}: toque extra digitou "{pg.inner_text(".visor b")}"')
        pg.wait_for_timeout(500)
        pg.click('.tec [data-a=k][data-x="7"]')
        # 3 toques em Confirmar: so um palpite, e sem abrir nem confirmar a duvida do proximo
        toca('[data-a=tec-ok]',3,160); pg.wait_for_timeout(300)
        S=est()
        if S['fase']!='pal' or len(S['pal'])!=1: falha(f'{w}: confirmar repetido mudou a mesa: {S["fase"]} {S["pal"]}')
        pg.wait_for_timeout(500)
        if pg.query_selector('[data-a=conf-sim]'): pg.click('[data-a=conf-nao]'); pg.wait_for_timeout(100)
        # 2 toques em "Nem a pato!" e depois 2 toques na confirmacao: tem de parar na revelacao
        toca('[data-a=duvida]',2,120); pg.wait_for_timeout(450)
        if est()['fase']!='pal': falha(f'{w}: toque duplo em Nem a pato confirmou sozinho')
        if not pg.query_selector('[data-a=conf-sim]'): pg.click('[data-a=duvida]'); pg.wait_for_timeout(450)
        toca('[data-a=conf-sim]',2,90); pg.wait_for_timeout(200)
        S=est()
        if S['fase']!='rev' or S['r']!=0: falha(f'{w}: toque duplo pulou a revelacao ({S["fase"]}, rodada {S["r"]+1})')
        # mais toques em cima de "Proxima rodada" no primeiro segundo: continua na revelacao
        bx=pg.locator('[data-a=nx]').bounding_box()
        for i in range(3): pg.touchscreen.tap(bx['x']+bx['width']/2,bx['y']+bx['height']/2); pg.wait_for_timeout(200)
        if est()['fase']!='rev': falha(f'{w}: Proxima rodada aceitou toque cedo demais')
        pg.wait_for_timeout(1000); pg.click('[data-a=nx]'); pg.wait_for_timeout(100)
        if est()['fase']!='esc' or est()['r']!=1: falha(f'{w}: Proxima rodada nao andou depois da espera')
        if erros: falha(f'{w}: erro de pagina {erros[:2]}')
        ctx.close()
    b.close()
print('RESULTADO toques falhas',len(falhas)); sys.exit(1 if falhas else 0)
