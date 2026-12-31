#!/usr/bin/env python3
# Junta as cartas e monta o jogo num arquivo so (menos coisa para falhar ao abrir).
import json, re, os, sys, hashlib
D = '/home/claude/pato'
problemas = []
cartas = []
for n in range(1, 11):
    f = f'{D}/cartas/lote{n}.json'
    if not os.path.exists(f):
        problemas.append(f'falta lote{n}'); continue
    lote = json.load(open(f, encoding='utf-8'))
    if len(lote) != 5: problemas.append(f'lote{n}: {len(lote)} cartas')
    for c in lote:
        if len(c['perguntas']) != 6: problemas.append(f"lote{n} {c['tema']}: {len(c['perguntas'])} perguntas")
        ps = []
        for p in c['perguntas']:
            q, r, u = p['q'].strip(), p['r'], p['u'].strip()
            onde = f"lote{n} {c['tema']}: {q[:50]}"
            if not isinstance(r, int) or isinstance(r, bool): problemas.append(onde + f' -> r nao inteiro ({r!r})'); continue
            if r < 5: problemas.append(onde + f' -> r pequeno ({r})')
            if r > 10**15: problemas.append(onde + f' -> r maior que o teto ({r})')
            if len(p.get('nota', '')) > 100: problemas.append(onde + ' -> nota longa')
            if len(q) > 230: problemas.append(onde + f' -> pergunta longa ({len(q)})')
            if not u: problemas.append(onde + ' -> sem unidade')
            # resposta que e um ano do calendario: mostra sem ponto de milhar
            ano = bool(re.fullmatch(r'\(?ano\)?(\s*\(.*\))?|ano d\.\s?c\.?', u, flags=re.I)) and 500 <= r <= 2100
            if ano: u = 'ano'
            u = re.sub(r'^\((.*)\)$', r'\1', u)   # '(nº do artigo)' -> 'nº do artigo'
            d = {'q': q, 'r': r, 'u': u, 'n': p.get('nota', '').strip(), 'f': p.get('fonte', '').strip(), 'd': str(p.get('data', '')).strip()}
            if ano: d['a'] = 1
            ps.append(d)
        h = int(hashlib.md5(c['tema'].encode()).hexdigest(), 16)
        cartas.append({'t': c['tema'].strip(), 'e': c['emoji'].strip(), 'pt': [1, 2, 2, 3, 1, 2][h % 6], 'p': ps})
temas = [c['t'] for c in cartas]
if len(set(temas)) != len(temas): problemas.append('tema repetido')
qs = [p['q'] for c in cartas for p in c['p']]
if len(set(qs)) != len(qs): problemas.append('pergunta repetida: ' + '; '.join(sorted({q for q in qs if qs.count(q) > 1})))
json.dump(cartas, open(f'{D}/cartas/todas.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def js(nome):
    t = open(nome, encoding='utf-8').read()
    assert '</script' not in t.lower(), nome
    return t.strip()
dados = 'const CARTAS=' + json.dumps(cartas, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + ';'
partes = [dados, js(f'{D}/src/motor.js'), js(f'{D}/src/robo.js'), js(f'{D}/mq/node_modules/mqtt/dist/mqtt.min.js'), js(f'{D}/src/rede.js'), js(f'{D}/src/jogo.js')]
h = open(f'{D}/src/index.html', encoding='utf-8').read()
assert h.count('<!--SCRIPTS-->') == 1
h = h.replace('<!--SCRIPTS-->', '\n'.join('<script>' + p + '</script>' for p in partes))
os.makedirs(f'{D}/final', exist_ok=True)
open(f'{D}/final/index.html', 'w', encoding='utf-8').write(h)
print(f'cartas {len(cartas)} perguntas {len(qs)} arquivo {len(h.encode())//1024} KB')
for p in problemas: print('PROBLEMA', p)
sys.exit(1 if problemas and '--estrito' in sys.argv else 0)
