# Joga partidas inteiras pela tela, num celular simulado, e confere cada rodada com um juiz a parte.
import sys, random, json
from playwright.sync_api import sync_playwright
N = int(sys.argv[1]) if len(sys.argv) > 1 else 3
SEM = int(sys.argv[2]) if len(sys.argv) > 2 else 1
NJ = int(sys.argv[3]) if len(sys.argv) > 3 else 6
FOTO = len(sys.argv) > 4
rnd = random.Random(SEM); erros = []; falhas = []; fotos = set()
def falha(m): falhas.append(m); print('FALHA', m)
with sync_playwright() as p:
    b = p.chromium.launch()
    rodadas = 0
    for g in range(N):
        ctx = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='pt-BR')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: erros.append('pageerror ' + str(e)))
        pg.on('console', lambda m: erros.append('console ' + m.text) if m.type == 'error' else None)
        pg.goto('file:///home/claude/pato/final/index.html')
        def foto(nome):
            if FOTO and nome not in fotos:
                fotos.add(nome); pg.screenshot(path=f'/home/claude/pato/teste/fotos/{nome}.png', full_page=True)
        foto('01-inicio')
        pg.click('[data-a=ir-mesa]')
        nj = NJ if g % 3 == 0 else rnd.randint(2, 10)
        while int(pg.inner_text('.passo b').split()[0]) < nj: pg.click('[data-a=mais]')
        while int(pg.inner_text('.passo b').split()[0]) > nj: pg.click('[data-a=menos]')
        nomes = ['Ana', 'Beto', 'Caio', 'Dora', 'Edu', 'Fafá', 'Gil', 'Hugo', 'Iara', 'Juca'][:nj]
        for i, n in enumerate(nomes):
            if rnd.random() < .8: pg.fill(f'[data-i=n{i}]', n)
            else: pg.fill(f'[data-i=n{i}]', ''); nomes[i] = f'Jogador {i+1}'
        rod = rnd.choice([5, 10, 15, 20]) if g else 10
        pg.click(f'[data-a=rod][data-x="{rod}"]')
        mods = {k: (rnd.random() < .5 if g else False) for k in ['pontos', 'dobrei', 'apostar', 'mosca']}
        if g == 1: mods = {k: True for k in mods}
        for k, v in mods.items():
            if (pg.get_attribute(f'[data-a=mod][data-x={k}]', 'aria-pressed') == 'true') != v: pg.click(f'[data-a=mod][data-x={k}]')
        foto('02-config')
        pg.click('[data-a=comeca-mesa]')
        est = lambda: pg.evaluate('PATO.estado()')
        resp = lambda c, q: pg.evaluate(f'CARTAS[{c}].p[{q}].r')
        def digita(v):
            s = str(v)
            for d in s: pg.click(f'.tec [data-a=k][data-x="{d}"]')
        J = {'cartas': [0] * nj, 'rod': 0, 'mosca': -1}
        passos = 0
        while True:
            passos += 1
            if passos > 4000: falha('travou'); break
            pg.wait_for_timeout(480)
            S = est(); v0 = S['v']
            if S['jog'] != nomes: falha(f'nomes {S["jog"]} x {nomes}')
            if S['fase'] == 'fim': break
            vez = S['jog'][S['vez']]
            if S['fase'] == 'esc':
                foto('03-tema')
                if vez not in pg.inner_text('.tema'): falha('tema sem o nome da vez')
                pg.click(f'.seis button >> nth={rnd.randint(0,5)}')
            elif S['fase'] == 'pal':
                u = S['pal'][-1] if S['pal'] else None
                r = resp(S['bar'][S['r']], S['q'])
                teclado = pg.query_selector('.tec') is not None
                if not u or S['obr']:
                    if not teclado: falha('faltou o teclado')
                    foto('04-primeiro-palpite' if not u else '09-recuou')
                k = rnd.random()
                if u and not S['obr'] and (k < .3 or u[1] >= 10**15):
                    foto('06-vez'); pg.click('[data-a=duvida]'); pg.wait_for_timeout(380); foto('07-confirma'); 
                    if rnd.random() < .15: pg.click('[data-a=conf-nao]'); continue
                    pg.click('[data-a=conf-sim]')
                elif u and not S['obr'] and S['op']['mosca'] and (k < .36 or (u[1] == r and k < .8)):
                    pg.click('[data-a=mosca]'); pg.wait_for_timeout(380); foto('07b-mosca'); pg.click('[data-a=conf-sim]')
                else:
                    if not teclado: pg.click('[data-a=tec-abre]'); pg.wait_for_timeout(330)
                    mn = u[1] if u else 0
                    modo = rnd.random()
                    if u and modo < .2: pg.click('.rap [data-a=rap][data-x="1"]'); alvo = mn + 1
                    elif u and modo < .32 and mn * 2 <= 10**15 and pg.query_selector('.rap [data-a=rap][data-x="2"]'): pg.click('.rap [data-a=rap][data-x="2"]'); alvo = mn * 2
                    elif modo < .45 and pg.query_selector('[data-a=mult]') and mn < 5 * 10**8:
                        # numero com virgula e multiplicador
                        m = rnd.choice([10**3, 10**6, 10**9]); base = rnd.randint(1, 999); dec = rnd.randint(0, 9)
                        alvo = base * m + dec * m // 10
                        if alvo <= mn: alvo = None
                        else:
                            pg.click(f'[data-a=mult][data-x="{m}"]'); digita(base); pg.click('[data-a=virg]'); digita(dec)
                    else:
                        if u and r > mn and rnd.random() < .25: alvo = r
                        else: alvo = mn + 1 + rnd.randint(0, max(1, r // 4)) if rnd.random() < .8 else mn * rnd.randint(2, 4) + 1
                        alvo = min(alvo, 10**15)
                        if alvo <= mn: continue
                        digita(alvo)
                    if alvo is None:
                        if pg.is_enabled('[data-a=tec-ok]'): falha('aceitou palpite baixo')
                        # apaga e tenta de novo na proxima volta
                        for _ in range(8): pg.click('[data-a=kb]')
                        if pg.query_selector('[data-a=tec-fecha]'): pg.click('[data-a=tec-fecha]')
                        continue
                    visor = pg.inner_text('.visor b').replace('.', '').strip()
                    if visor != str(alvo): falha(f'visor {visor} x {alvo}')
                    foto('05-teclado')
                    # palpite baixo nao pode passar
                    if not pg.is_enabled('[data-a=tec-ok]'): falha(f'nao aceitou {alvo} > {mn}')
                    pg.click('[data-a=tec-ok]')
                    S2 = est()
                    if S2['pal'][-1][1] != alvo or S2['pal'][-1][0] != S['vez']: falha('palpite gravado errado')
            elif S['fase'] == 'apo':
                foto('08-apostar'); pg.click('[data-a=ac]' if rnd.random() < .5 else '[data-a=ap]')
            elif S['fase'] == 'apo2':
                foto('08b-manter'); u = S['pal'][-1]
                pg.click('[data-a=mt]' if rnd.random() < .5 or u[1] >= 10**15 else '[data-a=rc]')
            elif S['fase'] == 'rev':
                R = S['res']; r = resp(S['bar'][S['r']], S['q']); u = S['pal'][-1]
                txt = pg.inner_text('.rev'); 
                if R['r'] != r or R['g'] != u[1]: falha('revelacao numeros')
                if R.get('mosca'):
                    if R['certo'] != (u[1] == r): falha('mosca')
                    if not R['certo']: J['mosca'] = R['de']
                    foto('10b-mosca-rev')
                else:
                    perde = R['contra'] if u[1] > r else R['de']
                    if R['perde'] != perde: falha('quem perde')
                    if R['contra'] != u[0] or R['de'] != (u[0] + 1) % nj: falha('quem duvidou')
                    J['cartas'][perde] += R['n']
                    if S['jog'][perde] not in txt: falha('tela nao diz quem ficou com a carta')
                    if ('Passou!' in txt) != (u[1] > r): falha('tela passou/nao passou')
                    foto('10-passou' if u[1] > r else '11-nao-passou')
                pg.wait_for_timeout(1000)
                mostrado = pg.inner_text('#conta').replace('.', '').strip()
                if mostrado != str(r): falha(f'resposta na tela {mostrado} x {r}')
                if S['cartas'] != J['cartas']: falha(f'contagem {S["cartas"]} x {J["cartas"]}')
                J['rod'] += 1; rodadas += 1
                pg.click('[data-a=nx]')
                S2 = est()
                if S2['fase'] == 'esc' and S2['ini'] != R['de']: falha('quem comeca a proxima')
            if est()['v'] == v0 and S['fase'] != 'pal': falha(f'nao andou em {S["fase"]}')
            # recarrega a pagina no meio de vez em quando: a partida precisa voltar igual
            if rnd.random() < .01:
                antes = est(); pg.reload(); pg.click('[data-a=continuar]')
                if json.dumps(est(), sort_keys=True) != json.dumps(antes, sort_keys=True): falha('recarregar mudou a partida')
            # desfazer de vez em quando
            if rnd.random() < .02 and est()['fase'] in ('pal', 'apo', 'apo2'):
                pg.click('[data-a=menu]'); foto('12-menu')
                if pg.query_selector('[data-a=desfaz]'):
                    pg.click('[data-a=desfaz]')
                    if est()['fase'] == 'rev': falha('desfez errado')
                else: pg.click('.folha [data-a=fecha]')
                # o juiz nao acompanha o desfazer de uma revelacao porque so se desfaz antes dela
        S = est()
        if S['fase'] == 'fim':
            foto('13-fim')
            if J['mosca'] < 0 and J['rod'] != rod: falha(f'rodadas {J["rod"]} x {rod}')
            if S['cartas'] != J['cartas']: falha('contagem final')
            txt = pg.inner_text('.fim')
            if J['mosca'] >= 0: esp = [J['mosca']]
            elif not mods['pontos']:
                m = max(J['cartas']); c = [i for i in range(nj) if J['cartas'][i] == m]
                liq = [max(0, S['pp'][i] - S['dob'][i]) for i in range(nj)]; m2 = max(liq[i] for i in c); esp = [i for i in c if liq[i] == m2]
                if m == 0: esp = []
            else: esp = None
            if esp is not None:
                for i in range(nj):
                    titulo = pg.inner_text('.fim h2')
                    if (nomes[i] in titulo) != (i in esp) and len(set(nomes)) == nj and not any(nomes[i] in n and n != nomes[i] for n in nomes): falha(f'pato da mesa: {titulo} x {[nomes[k] for k in esp]}')
            pg.wait_for_timeout(480); pg.click('[data-a=denovo]')
            if est()['fase'] != 'esc' or est()['r'] != 0: falha('jogar de novo')
        ctx.close()
        print(f'partida {g+1}: {nj} jogadores, {rod} rodadas, modulos {[k for k in mods if mods[k]]}, passos {passos}')
    b.close()
print(f'RESULTADO partidas {N} rodadas {rodadas} falhas {len(falhas)} erros de pagina {len(erros)}')
for e in erros[:8]: print('ERRO', e[:300])
sys.exit(1 if falhas or erros else 0)
