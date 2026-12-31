#!/usr/bin/env python3
"""Monta o Perfil da Virada a partir de src/ e cartas/.

  python3 build.py            valida as cartas, gera cartas/todas.json e as duas saídas em dist/
  python3 build.py --teste    usa cartas/exemplo.json (cartas falsas) e grava em teste/saida/, nunca em dist/

Saídas:
  unico/index.html      um arquivo só, com as bibliotecas dentro e o modo em rede ligado
  artefato/             index.html com .css e .js ao lado, sem rede (a página do claude.ai bloqueia conexões)

ENDERECO_PUBLICO (variável de ambiente ou arquivo endereco.txt): link da versão da internet, mostrado na saída artefato.
"""
import glob, json, os, re, shutil, subprocess, sys

D = os.path.dirname(os.path.abspath(__file__))
TESTE = '--teste' in sys.argv
SAIDA = os.path.join(D, 'teste', 'saida') if TESTE else os.path.join(D, 'dist')
NM = os.path.join(D, 'ferramentas', 'node_modules')
problemas = []

def le(*p):
    with open(os.path.join(*p), encoding='utf-8') as f:
        return f.read()

def grava(caminho, texto):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    with open(caminho, 'w', encoding='utf-8') as f:
        f.write(texto)

# ---------- cartas ----------
def junta_cartas():
    if TESTE:
        lote = json.loads(le(D, 'cartas', 'exemplo.json'))
        return lote
    arquivos = sorted(glob.glob(os.path.join(D, 'cartas', 'lote-*.json')))
    if not arquivos:
        return []
    r = subprocess.run([sys.executable, os.path.join(D, 'cartas', 'valida.py')] + arquivos, capture_output=True, text=True)
    print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else r.stderr)
    if r.returncode:
        for l in r.stdout.splitlines():
            if l.startswith('ERRO'):
                print(l)
        sys.exit('PAROU: cartas com erro')
    cartas, ids = [], set()
    for a in arquivos:
        for c in json.loads(le(a)):
            if c['id'] in ids:
                sys.exit(f"PAROU: id repetido {c['id']} em {a}")
            if c['id'].startswith('tst-') or c.get('tema') == 'teste':
                sys.exit(f"PAROU: carta de teste {c['id']} em {a}")
            ids.add(c['id'])
            c['ac'] = c['ac'] + [a for a in c.pop('ax', []) if a not in c['ac']]  # ax: jeitos de falar que repetem palavra de dica
            cartas.append(c)
    # pares que se ajudam (uma dica cita a resposta da outra): o motor não deixa saírem perto
    por_id = {c['id']: c for c in cartas}
    for a, b in json.loads(le(D, 'cartas', 'longe.json')):
        if a not in por_id or b not in por_id or a == b:
            sys.exit(f'PAROU: par desconhecido em cartas/longe.json: {a} {b}')
        for x, y in ((a, b), (b, a)):
            lg = por_id[x].setdefault('lg', [])
            if y not in lg:
                lg.append(y)
    grava(os.path.join(D, 'cartas', 'todas.json'), json.dumps(cartas, ensure_ascii=False, indent=1))
    return cartas

cartas = junta_cartas()
if len(cartas) < 15:
    sys.exit(f'PAROU: só {len(cartas)} cartas em cartas/lote-*.json; o jogo precisa de 15 ou mais. Para testar sem elas: python3 build.py --teste')
# ---------- respostas que não podem vazar ----------
# Com o próprio Motor.confere: nome sugerido de equipe ou de máquina não pode valer como resposta (o placar mostraria a resposta),
# e o que está em r/ac de uma carta não pode valer em outra. "branco" cabe mesmo nas duas cartas do branco: é o único par aceito.
DOIS_DONOS = [['cm-08', 'cv-20']]
CONFERE = r'''
const fs = require('fs'), path = require('path');
const [D, dois] = [process.argv[1], JSON.parse(process.argv[2])];
const cartas = JSON.parse(fs.readFileSync(0, 'utf8'));
const M = require(path.join(D, 'src', 'motor.js')), R = require(path.join(D, 'src', 'robo.js')), Sala = require(path.join(D, 'src', 'rede.js'));
const ctx = { cartas: Object.fromEntries(cartas.map(c => [c.id, c])) };
const lista = /const EQUIPES = (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(D, 'src', 'jogo.js'), 'utf8'));
if (!lista) { console.log('não achei a lista EQUIPES em src/jogo.js'); process.exit(); }
const equipes = [...lista[1].matchAll(/'((?:[^'\\]|\\.)*)'|"([^"]*)"/g)].map(m => m[1] !== undefined ? m[1] : m[2]);
if (equipes.length < 6) console.log('a lista EQUIPES tem menos de 6 nomes: ' + equipes);
const nomes = equipes.map(n => ['equipe', n]).concat([...new Set(R.NOMES.concat(Sala.nomesDeMaquina([], 99)))].map(n => ['máquina', n]));
for (const [de, n] of nomes) for (const c of cartas) if (M.confere(n, c, ctx)) console.log(`o nome sugerido de ${de} "${n}" vale como resposta de ${c.id} (${c.r})`);
for (const a of cartas) for (const t of new Set([a.r, ...a.ac])) {
  if (!M.confere(t, a, ctx)) console.log(`"${t}" está em ${a.id} e não vale nela`);
  for (const b of cartas) if (b !== a && !dois.some(d => d.includes(a.id) && d.includes(b.id)) && M.confere(t, b, ctx)) console.log(`"${t}", de ${a.id} (${a.r}), vale também em ${b.id} (${b.r})`);
}
'''
r = subprocess.run(['node', '-e', CONFERE, D, json.dumps(DOIS_DONOS)], input=json.dumps(cartas), capture_output=True, text=True)
if r.returncode or r.stdout.strip():
    print(r.stdout + r.stderr)
    sys.exit('PAROU: resposta valendo onde não devia (lista acima)')

# para a página vai só o que o jogo usa (fontes e notas ficam em cartas/todas.json)
enxutas = [{k: c[k] for k in ('id', 'cat', 'r', 'ac', 'd', 'v', 'dif', 'lg') if k in c} for c in cartas]
js_cartas = '// Cartas do jogo, geradas por build.py a partir de cartas/lote-*.json. Formato: r = resposta, ac = também vale, d = [dica, força].\nwindow.CARTAS = [\n' + ',\n'.join(json.dumps(c, ensure_ascii=False) for c in enxutas) + '\n];\n'

# ---------- código ----------
tabuleiro = os.path.join(D, 'src', 'tabuleiro.js')
if not os.path.exists(tabuleiro):
    if not TESTE:
        sys.exit('PAROU: falta src/tabuleiro.js')
    tabuleiro = os.path.join(D, 'teste', 'tabuleiro-falso.js')
    problemas.append('src/tabuleiro.js ainda não existe: usei teste/tabuleiro-falso.js')
if TESTE and '--tab-falso' in sys.argv:
    tabuleiro = os.path.join(D, 'teste', 'tabuleiro-falso.js')
fonte_tab = le(tabuleiro)
usa_three = bool(re.search(r'\bTHREE\b', fonte_tab))

endereco = os.environ.get('ENDERECO_PUBLICO', '').strip()
if not endereco and os.path.exists(os.path.join(D, 'endereco.txt')):
    endereco = le(D, 'endereco.txt').strip()
if endereco and not re.fullmatch(r'https://[^\s"\'<>]+', endereco):
    sys.exit('PAROU: ENDERECO_PUBLICO tem de começar com https://')

def config(rede):
    return 'window.PERFIL_CONFIG = ' + json.dumps({'rede': rede, 'enderecoPublico': '' if rede else endereco}, ensure_ascii=False) + ';'

pagina = le(D, 'src', 'index.html')
for marca in ('<!--SOCIAL-->', '<!--ESTILO-->', '<!--SCRIPTS-->'):
    assert pagina.count(marca) == 1, marca
estilo = le(D, 'src', 'estilo.css')
three = os.path.join(NM, 'three', 'build', 'three.min.js')
mqtt = os.path.join(NM, 'mqtt', 'dist', 'mqtt.min.js')
proprios = ['motor.js', 'robo.js', 'rede.js', 'arte.js']

def embute(nome, texto):
    # </script e <!-- dentro de um script inline quebram a página
    texto = re.sub(r'</(script)', r'<\\/\1', texto, flags=re.I).replace('<!--', '<\\!--')
    return f'<script>\n{texto.rstrip()}\n//# sourceURL={nome}\n</script>'

# saída 1: um arquivo só, com rede
partes = [f'<script>{config(True)}</script>', embute('cartas.js', js_cartas)]
if usa_three:
    partes.append(embute('three.min.js', le(three)))
partes.append(embute('mqtt.min.js', le(mqtt)))
partes += [embute(n, le(D, 'src', n)) for n in proprios]
partes.append(embute('tabuleiro.js', fonte_tab))
partes.append(embute('jogo.js', le(D, 'src', 'jogo.js')))
social = '<meta property="og:title" content="Perfil da Virada">\n<meta property="og:description" content="Adivinhe pelas dicas. Quanto menos dicas, mais casas. Edição caseira para jogar em família.">\n<meta name="robots" content="noindex">'
unico = pagina.replace('<!--SOCIAL-->', social).replace('<!--ESTILO-->', f'<style>\n{estilo}</style>').replace('<!--SCRIPTS-->', '\n'.join(partes))
grava(os.path.join(SAIDA, 'unico', 'index.html'), unico)

# saída 2: arquivos ao lado, sem rede
art = os.path.join(SAIDA, 'artefato')
shutil.rmtree(art, ignore_errors=True)
grava(os.path.join(art, 'estilo.css'), estilo)
grava(os.path.join(art, 'cartas.js'), js_cartas)
nomes = ['cartas.js']
if usa_three:
    shutil.copyfile(three, os.path.join(art, 'three.min.js'))
    nomes.append('three.min.js')
for n in proprios:
    grava(os.path.join(art, n), le(D, 'src', n))
    nomes.append(n)
grava(os.path.join(art, 'tabuleiro.js'), fonte_tab)
grava(os.path.join(art, 'jogo.js'), le(D, 'src', 'jogo.js'))
nomes += ['tabuleiro.js', 'jogo.js']
scripts = [f'<script>{config(False)}</script>'] + [f'<script src="{n}"></script>' for n in nomes]
grava(os.path.join(art, 'index.html'), pagina.replace('<!--SOCIAL-->\n', '').replace('<!--ESTILO-->', '<link rel="stylesheet" href="estilo.css">').replace('<!--SCRIPTS-->', '\n'.join(scripts)))

por_cat = {}
for c in cartas:
    por_cat[c['cat']] = por_cat.get(c['cat'], 0) + 1
print(f"cartas {len(cartas)} {por_cat}, da virada {sum(1 for c in cartas if c['v'])}")
print(f"unico/index.html {len(unico.encode()) // 1024} KB")
print('artefato ' + ', '.join(f"{f} {os.path.getsize(os.path.join(art, f)) // 1024} KB" for f in sorted(os.listdir(art))))
if TESTE:
    print('SAÍDA DE TESTE, com cartas falsas, em', SAIDA)
for p in problemas:
    print('AVISO', p)
