#!/usr/bin/env python3
"""Prova que os testes de burla pegam o defeito: estraga a trava de propósito, numa cópia em /tmp, e confere que o teste FALHA."""
import os, shutil, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
M = [
 ('origem não conferida', 'src/motor.js', "  if (S.eq[quem].tipo !== origem) return 'origem';\n", ''),
 ('versão não conferida', 'src/motor.js', "  if (a.v !== S.v) return 'velha';\n", ''),
 ('assento não conferido', 'src/motor.js', "  if (!lista.includes(quem)) return 'vez';\n", ''),
 ('ficha azul na própria vez', 'src/motor.js', 'S.fichas[i] > 0 && i !== S.vez && i !== S.med', 'S.fichas[i] > 0 && i !== S.med'),
 ('assumir sem ausência confirmada', 'src/motor.js', "return ctx && Array.isArray(ctx.ausentes) && ctx.ausentes.includes(a.alvo) ? '' : 'presente';", "return '';"),
 ('rede acredita no assento da mensagem', 'src/rede.js', "    const quem = Sala.assento(P, id);\n", "    const quem = a.quem !== undefined ? a.quem : Sala.assento(P, id);\n"),
 ('convidado troca gente por máquina', 'src/motor.js', "if (S.oral || S.anf < 0 || quem !== S.anf) return 'anfitriao';", "if (S.oral || S.anf < 0) return 'anfitriao';"),
 ('piloto sem ausência confirmada', 'src/motor.js', "tem(ctx && ctx.ausentes) ? '' : 'presente'", "''"),
 ('piloto dá palpite', 'src/robo.js', "? faz(S.vez, (!piloto(S.vez) && palpite(S, S.vez, ctx)) || { t: 'passar' })", "? faz(S.vez, palpite(S, S.vez, ctx) || { t: 'passar' })"),
 ('jogada de outro mandato', 'src/rede.js', " || (a.m || 0) !== (P.m || 0)", ''),
 ('impostor com id copiado', 'src/rede.js', "if (donos.get(q.id) === p.peer) pares.set(q.id, q);", "pares.set(q.id, q);"),
]
def prova(m):
    nome, arq, de, para = m
    t = tempfile.mkdtemp(prefix='mutante-')
    for p in ('src', 'teste', 'cartas'): shutil.copytree(os.path.join(D, p), os.path.join(t, p), ignore=shutil.ignore_patterns('saida', 'fotos', '__pycache__'))
    f = os.path.join(t, arq); s = open(f, encoding='utf-8').read()
    assert s.count(de) == 1, (nome, s.count(de))
    open(f, 'w', encoding='utf-8').write(s.replace(de, para))
    r = subprocess.run(['node', os.path.join(t, 'teste', 'burla.js')], capture_output=True, text=True)
    shutil.rmtree(t)
    pegou = r.returncode != 0 and 'FALHA' in r.stdout
    print(('pegou     ' if pegou else 'NÃO PEGOU ') + nome + (' (' + next((l for l in r.stdout.splitlines() if l.startswith('FALHA ')), '')[:110] + ')' if pegou else ' ' + (r.stdout + r.stderr)[-200:]), flush=True)
    return pegou
with ThreadPoolExecutor(3) as ex: ruins = list(ex.map(prova, M)).count(False)
print('MUTANTES OK' if not ruins else f'FALHAS {ruins}')
raise SystemExit(1 if ruins else 0)
