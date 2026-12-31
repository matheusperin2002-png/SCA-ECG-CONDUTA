# Partidas inteiras com cada jogador num celular simulado, ligados por um servico de mensagens local.
# Confere que todos os celulares veem a mesma mesa a cada jogada, com quedas e recarregamentos no meio.
import sys, random, json, subprocess, time, os
from playwright.sync_api import sync_playwright
N = int(sys.argv[1]) if len(sys.argv) > 1 else 2
SEM = int(sys.argv[2]) if len(sys.argv) > 2 else 1
NJ = int(sys.argv[3]) if len(sys.argv) > 3 else 6
PB, PH = 18830 + SEM % 50, 18900 + SEM % 50
FOTO = len(sys.argv) > 4
rnd = random.Random(SEM); erros = []; falhas = []
def falha(m): falhas.append(m); print('FALHA', m, flush=True)
broker = subprocess.Popen(['node', '/home/claude/pato/mq/broker.mjs', str(PB)], stdout=subprocess.PIPE); broker.stdout.readline()
web = subprocess.Popen([sys.executable, '-m', 'http.server', str(PH), '--bind', '127.0.0.1', '-d', '/home/claude/pato/final'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
URL = f'http://127.0.0.1:{PH}/index.html'
INIT = f"window.PATO_SERVICOS=['ws://127.0.0.1:{PB}']"
NOMES = ['Ana', 'Beto', 'Caio', 'Dora', 'Edu', 'Fafá', 'Gil', 'Hugo', 'Iara', 'Juca']
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    rodadas = 0; quedas = 0; recargas = 0
    for g in range(N):
        nj = NJ if g % 2 == 0 else rnd.randint(2, 8)
        ctxs = []; pags = []
        def nova_pag(cod=None):
            ctx = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=1, has_touch=True, is_mobile=True, locale='pt-BR')
            ctx.add_init_script(INIT); pg = ctx.new_page()
            pg.on('pageerror', lambda e: erros.append('pageerror ' + str(e)))
            pg.on('console', lambda m: erros.append('console ' + m.text) if m.type == 'error' and 'ERR_INTERNET_DISCONNECTED' not in m.text and 'WebSocket' not in m.text else None)
            pg.goto(URL + ('#' + cod if cod else ''))
            ctxs.append(ctx); pags.append(pg); return pg
        def espera(f, t=8, msg='espera'):
            fim = time.time() + t
            while time.time() < fim:
                try:
                    if f(): return True
                except Exception: pass
                time.sleep(.08)
            falha(msg); return False
        est = lambda pg: pg.evaluate('PATO.estado()')
        h = nova_pag(); h.click('[data-a=ir-rede]'); h.fill('[data-i=nome]', NOMES[0])
        rod = 5 if g % 3 else 10
        h.click(f'[data-a=rod][data-x="{rod}"]')
        mods = {k: rnd.random() < .5 for k in ['pontos', 'dobrei', 'apostar', 'mosca']}
        if g == 0: mods = {k: False for k in mods}
        for k, v in mods.items():
            if (h.get_attribute(f'[data-a=mod][data-x={k}]', 'aria-pressed') == 'true') != v: h.click(f'[data-a=mod][data-x={k}]')
        h.click('[data-a=cria]'); cod = h.inner_text('.codigo').strip()
        if FOTO and g == 0: h.screenshot(path='/home/claude/pato/teste/fotos/20-sala-so.png')
        for i in range(1, nj):
            pg = nova_pag(cod)
            if pg.input_value('[data-i=cod]') != cod: falha('codigo do link nao veio preenchido')
            pg.fill('[data-i=nome]', NOMES[i]); pg.click('[data-a=entra]')
            espera(lambda: len(h.evaluate('PATO.sala().ids')) == i + 1, 10, f'jogador {i+1} nao entrou na sala')
        if FOTO and g == 0: h.screenshot(path='/home/claude/pato/teste/fotos/21-sala.png'); pags[1].screenshot(path='/home/claude/pato/teste/fotos/22-sala-convidado.png')
        if h.evaluate('PATO.sala().nomes') != NOMES[:nj]: falha('ordem da sala')
        h.click('[data-a=comeca-rede]')
        espera(lambda: all(est(pg) for pg in pags), 8, 'partida nao chegou em todos')
        def iguais(vmin):
            es = [est(pg) for pg in pags]
            return all(e and e['v'] >= vmin for e in es) and len({json.dumps(e, sort_keys=True) for e in es}) == 1
        def digita(pg, v):
            for d in str(v): pg.click(f'.tec [data-a=k][data-x="{d}"]')
        cartas = [0] * nj; passos = 0; fora = -1; volta_em = 0
        while True:
            passos += 1
            if passos > 600: falha('travou'); break
            time.sleep(.48)
            S = est(h)
            if S['fase'] == 'fim': break
            vez = S['vez']; pg = pags[vez]
            # quem esta fora do ar: o anfitriao joga por ele
            if vez == fora and S['fase'] != 'rev':
                espera(lambda: 'fora do ar' in h.inner_text('#app'), 24, 'anfitriao nao viu a queda'); pg = h
            if vez == fora and S['fase'] == 'rev': pg = h
            v0 = S['v']
            if S['fase'] == 'esc':
                # os outros veem a carta mas nao podem escolher
                outro = pags[(vez + 1) % nj]
                if (vez + 1) % nj != fora and outro is not pg and outro.query_selector('.seis button:not([disabled])'): falha('quem nao esta na vez pode escolher')
                pg.click(f'.seis button >> nth={rnd.randint(0,5)}')
            elif S['fase'] == 'pal':
                u = S['pal'][-1] if S['pal'] else None
                r = h.evaluate(f"CARTAS[{S['bar'][S['r']]}].p[{S['q']}].r")
                k = rnd.random()
                if u and not S['obr'] and (k < .33 or u[1] >= 10**15): pg.click('[data-a=duvida]'); pg.wait_for_timeout(380); pg.click('[data-a=conf-sim]')
                elif u and not S['obr'] and S['op']['mosca'] and k < .38: pg.click('[data-a=mosca]'); pg.wait_for_timeout(380); pg.click('[data-a=conf-sim]')
                else:
                    if not pg.query_selector('.tec'): pg.click('[data-a=tec-abre]'); pg.wait_for_timeout(330)
                    mn = u[1] if u else 0
                    alvo = min(10**15, mn + 1 + rnd.randint(0, max(1, r // 3)) if rnd.random() < .8 else mn * 2 + 1)
                    digita(pg, alvo); pg.click('[data-a=tec-ok]')
            elif S['fase'] == 'apo': pg.click('[data-a=ac]' if rnd.random() < .5 else '[data-a=ap]')
            elif S['fase'] == 'apo2': pg.click('[data-a=mt]' if rnd.random() < .5 or S['pal'][-1][1] >= 10**15 else '[data-a=rc]')
            elif S['fase'] == 'rev':
                R = S['res']; r = h.evaluate(f"CARTAS[{S['bar'][S['r']]}].p[{S['q']}].r"); u = S['pal'][-1]
                if not R.get('mosca'):
                    perde = R['contra'] if u[1] > r else R['de']
                    if perde != R['perde'] or R['r'] != r: falha('revelacao')
                    cartas[perde] += R['n']
                    for i, q in enumerate(pags):
                        if i != fora and NOMES[perde] not in q.inner_text('.rev'): falha(f'celular {i} nao mostra quem levou a carta')
                if S['cartas'] != cartas and not R.get('mosca'): falha(f'contagem {S["cartas"]} x {cartas}')
                rodadas += 1
                pg.click('[data-a=nx]')
            vivos = [q for i, q in enumerate(pags) if i != fora]
            def todos():
                es = [est(q) for q in vivos]
                return all(e and e['v'] > v0 for e in es) and len({json.dumps(e, sort_keys=True) for e in es}) == 1
            if not espera(todos, 10, f'celulares diferentes depois de {S["fase"]} (v{v0})'):
                print([ (est(q) or {}).get('v') for q in pags]); break
            # volta de quem caiu
            if fora >= 0 and passos >= volta_em:
                ctxs[fora].set_offline(False); f = fora; fora = -1
                espera(lambda: json.dumps(est(pags[f]), sort_keys=True) == json.dumps(est(h), sort_keys=True), 20, 'quem caiu nao voltou igual')
            x = rnd.random()
            if x < .05:                                    # um convidado recarrega a pagina
                i = rnd.randint(1, nj - 1)
                if i != fora:
                    pags[i].reload(); recargas += 1
                    espera(lambda: json.dumps(est(pags[i]), sort_keys=True) == json.dumps(est(h), sort_keys=True), 12, 'convidado recarregou e nao voltou igual')
            elif x < .08:                                  # o anfitriao recarrega a pagina
                antes = json.dumps(est(h), sort_keys=True); h.reload(); recargas += 1
                espera(lambda: json.dumps(est(h), sort_keys=True) == antes, 12, 'anfitriao recarregou e a mesa mudou')
                espera(lambda: all(json.dumps(est(q), sort_keys=True) == antes for i, q in enumerate(pags) if i != fora), 14, 'convidados perderam a mesa quando o anfitriao recarregou')
            elif x < .11 and fora < 0 and nj > 2 and quedas < 2 * (g + 1):   # um convidado fica sem internet
                fora = rnd.randint(1, nj - 1); ctxs[fora].set_offline(True); quedas += 1; volta_em = passos + rnd.randint(2, 6)
        if fora >= 0: ctxs[fora].set_offline(False); f = fora; fora = -1; espera(lambda: (est(pags[f]) or {}).get('fase') == 'fim', 20, 'quem caiu nao viu o fim')
        espera(lambda: all((est(q) or {}).get('fase') == 'fim' for q in pags), 10, 'fim nao chegou em todos')
        ts = {q.inner_text('.fim h2') for q in pags}
        if len(ts) != 1: falha(f'celulares mostram patos diferentes: {ts}')
        if FOTO and g == 0: pags[1].screenshot(path='/home/claude/pato/teste/fotos/23-fim-convidado.png')
        # jogar de novo: todos voltam para a sala e a partida seguinte comeca
        time.sleep(.5); h.click('[data-a=denovo]')
        espera(lambda: all(q.query_selector('.codigo') for q in pags), 10, 'nem todos voltaram para a sala')
        espera(lambda: len(h.evaluate('PATO.sala().ids')) == nj, 12, 'sala incompleta no jogar de novo')
        time.sleep(.5); h.click('[data-a=comeca-rede]')
        espera(lambda: all((est(q) or {}).get('fase') == 'esc' and est(q)['r'] == 0 for q in pags), 10, 'segunda partida nao comecou em todos')
        print(f'partida {g+1}: {nj} celulares, {rod} rodadas, modulos {[k for k in mods if mods[k]]}, passos {passos}, pato {ts}', flush=True)
        for c in ctxs: c.close()
    b.close()
finally:
    broker.terminate(); web.terminate()
print(f'RESULTADO partidas {N} rodadas {rodadas} recargas {recargas} quedas {quedas} falhas {len(falhas)} erros de pagina {len(erros)}')
for e in erros[:8]: print('ERRO', e[:300])
sys.exit(1 if falhas or erros else 0)
