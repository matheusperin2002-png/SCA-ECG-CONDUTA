#!/usr/bin/env python3
"""Monta o Perfil da Virada a partir de src/ e cartas/.

  python3 build.py            valida as cartas, gera cartas/todas.json e as duas saídas em dist/
  python3 build.py --teste    usa cartas/exemplo.json (cartas falsas) e grava em teste/saida/, nunca em dist/

Saídas:
  unico/index.html      um arquivo só, com as bibliotecas dentro e o modo em rede ligado
  artefato/             index.html com .css e .js ao lado, sem rede (a página do claude.ai bloqueia conexões)

ENDERECO_PUBLICO (variável de ambiente ou arquivo endereco.txt): link da versão da internet, mostrado na saída artefato.
"""
import base64, glob, json, os, re, shutil, subprocess, sys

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
# e o que está em r/ac de uma carta não pode valer em outra. "branco" cabe mesmo nas duas cartas do branco: e "dinossauro", nas duas do dinossauro (a categoria separa): são os únicos pares aceitos.
DOIS_DONOS = [['cm-08', 'cv-20'], ['dg-18', 'cv-23'], ['pm-36', 'b1-di-06'], ['cm-17', 'b1-cd-05'], ['cm-12', 'b2-m3-07'], ['cv-09', 'b2-m1-03']]
CONFERE = r'''
const fs = require('fs'), path = require('path');
const [D, dois] = [process.argv[1], JSON.parse(process.argv[2])];
const cartas = JSON.parse(fs.readFileSync(0, 'utf8'));
const M = require(path.join(D, 'src', 'motor.js')), R = require(path.join(D, 'src', 'robo.js')), Sala = require(path.join(D, 'src', 'rede.js'));
const ctx = { cartas: Object.fromEntries(cartas.map(c => [c.id, c])) };
const lista = /const EQUIPES = (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(D, 'src', 'jogo.js'), 'utf8'));
if (!lista) { console.log('não achei a lista EQUIPES em src/jogo.js'); process.exit(); }
const equipes = [...lista[1].matchAll(/'((?:[^'\\]|\\.)*)'|"([^"]*)"/g)].map(m => m[1] !== undefined ? m[1] : m[2]);
if (equipes.length < 8) console.log('a lista EQUIPES tem menos de 8 nomes: ' + equipes);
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

# segunda casa das imagens do cenário, se as que estão ao lado da página não abrirem: a pasta crua no GitHub, ou ENDERECO_CENARIO
cenario_fora = os.environ.get('ENDERECO_CENARIO', '').strip()
gh = re.search(r'github\.com/([^/?#]+/[^/?#]+)/blob/([^?#]*/)', endereco)
if not cenario_fora and gh:
    cenario_fora = f'https://raw.githubusercontent.com/{gh.group(1)}/{gh.group(2)}'
if cenario_fora and not re.fullmatch(r'https://[^\s"\'<>]+/', cenario_fora):
    sys.exit('PAROU: ENDERECO_CENARIO tem de começar com https:// e terminar com /')

def config(rede):
    c = {'rede': rede, 'enderecoPublico': '' if rede else endereco}
    if cenario_fora and rede:
        c['cenario'] = cenario_fora
    if os.environ.get('SEM_FOTO'):  # desliga o tabuleiro fotografado
        c['foto'] = False
    return 'window.PERFIL_CONFIG = ' + json.dumps(c, ensure_ascii=False) + ';'

NOME_JOGO = re.search(r"^const NOME = '([^']+)';", le(D, 'src', 'jogo.js'), re.M).group(1)  # o nome mora em src/jogo.js
pagina = le(D, 'src', 'index.html').replace('<!--NOME-->', NOME_JOGO)
for marca in ('<!--SOCIAL-->', '<!--ESTILO-->', '<!--SCRIPTS-->'):
    assert pagina.count(marca) == 1, marca
estilo = le(D, 'src', 'estilo.css')
three = os.path.join(NM, 'three', 'build', 'three.min.js')
mqtt = os.path.join(NM, 'mqtt', 'dist', 'mqtt.min.js')
proprios = ['motor.js', 'robo.js', 'rede.js', 'arte.js']
# foto da capa dentro da própria página: aparece junto com o título e não depende de outra pasta
with open(os.path.join(D, 'capa', 'lago.jpg'), 'rb') as f:
    js_capa = 'window.PERFIL_CAPA = "data:image/jpeg;base64,' + base64.b64encode(f.read()).decode() + '";'

def embute(nome, texto):
    # </script e <!-- dentro de um script inline quebram a página
    texto = re.sub(r'</(script)', r'<\\/\1', texto, flags=re.I).replace('<!--', '<\\!--')
    return f'<script>\n{texto.rstrip()}\n//# sourceURL={nome}\n</script>'

# ---------- cenário fotografado ----------
# As imagens vão como arquivos ao lado (cenario/img/); as câmeras e as pessoinhas vão dentro do código.
# Sem imagem da câmera geral, PERFIL_CENARIO fica null e o tabuleiro é o 3D de sempre.
# CENARIO=1 volta ao cenário anterior (lago redondo). O normal é o da área real, em cenario2/, com a trilha no contorno do mapa.
REAL = os.environ.get('CENARIO', '2') != '1' and os.path.exists(os.path.join(D, 'cenario2', 'cameras.json')) and os.path.exists(os.path.join(D, 'src', 'traco-real.js'))
CEN = os.path.join(D, 'cenario2' if REAL else 'cenario')
# No site as imagens da área real ficam em cenario/lago2/ (lago1 tinha o 2027 no pórtico): com nome novo, nenhum celular mistura a foto guardada do cenário antigo com a câmera nova.
# Se redesenhar depois de publicar, troque o número.
PASTA_IMG = lambda a: a.replace('img/', 'lago2/', 1) if REAL else a
def monta_cenario():
    caminho = os.path.join(CEN, 'cameras.json')
    gente = os.path.join(D, 'cenario', 'gente.js')
    if not os.path.exists(caminho) or not os.path.exists(gente):
        return None, [], ''
    try:
        lista = json.loads(le(caminho))
    except ValueError as e:
        problemas.append(f'cenario/cameras.json com erro ({e}): o tabuleiro fica no 3D')
        return None, [], ''
    tem = lambda a: bool(a) and os.path.isfile(os.path.join(CEN, a)) and os.path.getsize(os.path.join(CEN, a)) > 200
    def medida(caminho):  # largura e altura de um JPEG ou PNG
        with open(caminho, 'rb') as f:
            d = f.read()
        if d[:4] == b'\x89PNG':
            return int.from_bytes(d[16:20], 'big'), int.from_bytes(d[20:24], 'big')
        i = 2
        while d[:2] == b'\xff\xd8' and i + 9 < len(d):
            if d[i] != 0xff:
                break
            if d[i + 1] in (0xc0, 0xc1, 0xc2):
                return int.from_bytes(d[i + 7:i + 9], 'big'), int.from_bytes(d[i + 5:i + 7], 'big')
            i += 2 + int.from_bytes(d[i + 2:i + 4], 'big')
        return 0, 0
    def combina(c, a):  # imagem de outra proporção é de uma câmera antiga: as casas ficariam fora da trilha
        l, h = medida(os.path.join(CEN, a))
        return l > 0 and h > 0 and abs(l / h - c['larg'] / c['alt']) < 0.012
    cams, arquivos = [], []
    for c in lista:
        if c.get('fora'):  # imagem só para mostrar, não é câmera do jogo
            continue
        if not tem(c.get('arquivo')):
            problemas.append(f"cenário: falta a imagem {c.get('arquivo')} (câmera {c.get('nome')})")
            continue
        if not combina(c, c['arquivo']):
            problemas.append(f"cenário: a imagem {c['arquivo']} não tem a proporção da câmera {c['nome']}; ficou de fora")
            continue
        if os.path.getmtime(os.path.join(CEN, c['arquivo'])) < os.path.getmtime(caminho) - 5:
            problemas.append(f"cenário: {c['arquivo']} é mais velha que cameras.json; confira se é da câmera nova")
        if tem(c.get('agua')) and not combina(c, c['agua']):
            c = dict(c, agua='')
        c = {k: c[k] for k in ('nome', 'arquivo', 'pos', 'alvo', 'fov', 'larg', 'alt', 's0', 's1', 'agua', 'ceu') if c.get(k) not in (None, '')}
        if c.get('agua') and not tem(c['agua']):
            problemas.append(f"cenário: falta a máscara {c['agua']}; a água fica parada")
        if not tem(c.get('agua')):
            c.pop('agua', None)
        arquivos += [a for a in (c['arquivo'], c.get('agua')) if a]
        for k in ('arquivo', 'agua'):
            if c.get(k):
                c[k] = PASTA_IMG(c[k])
        cams.append(c)
    if not any(c['nome'] == 'geral' for c in cams):
        return None, [], ''
    return dict({'cameras': cams}, **({'traco': 'real'} if REAL else {})), arquivos, le(gente)

def copia_cenario(destino):
    shutil.rmtree(os.path.join(destino, 'cenario'), ignore_errors=True)
    for a in arquivos_cenario:
        alvo = os.path.join(destino, 'cenario', PASTA_IMG(a))
        os.makedirs(os.path.dirname(alvo), exist_ok=True)
        shutil.copyfile(os.path.join(CEN, a), alvo)
    if cenario:
        grava(os.path.join(destino, 'cenario', 'cameras.json'), json.dumps(cenario['cameras'], ensure_ascii=False, indent=1))

cenario, arquivos_cenario, js_gente = monta_cenario()
js_cenario = '// Câmeras do cenário fotografado, de cenario/cameras.json. null = sem cenário: vale o tabuleiro 3D.\nwindow.PERFIL_CENARIO = ' + json.dumps(cenario, ensure_ascii=False) + ';\n'
vista_foto = le(D, 'src', 'vista-foto.js') if usa_three else ''
if vista_foto and cenario and REAL:
    vista_foto = le(D, 'src', 'traco-real.js') + '\n' + vista_foto
assert not vista_foto or vista_foto.count('/* fim da rede */') == 1, 'marcas de rede em vista-foto.js'

# saída 1: um arquivo só, com rede
partes = [f'<script>{config(True)}</script>', embute('capa.js', js_capa), embute('cartas.js', js_cartas)]
if usa_three:
    partes.append(embute('three.min.js', le(three)))
partes.append(embute('mqtt.min.js', le(mqtt)))
partes += [embute(n, le(D, 'src', n)) for n in proprios]
if vista_foto:
    partes.append(embute('cenario.js', js_cenario))
    if js_gente:
        partes.append(embute('gente.js', js_gente))
    partes.append(embute('vista-foto.js', vista_foto))
partes.append(embute('tabuleiro.js', fonte_tab))
partes.append(embute('jogo.js', le(D, 'src', 'jogo.js')))
social = '<meta property="og:title" content="' + NOME_JOGO + '">\n<meta property="og:description" content="Adivinhe pelas dicas. Quanto menos dicas, mais casas. Edição caseira para jogar em família.">\n<meta name="robots" content="noindex">'
unico = pagina.replace('<!--SOCIAL-->', social).replace('<!--ESTILO-->', f'<style>\n{estilo}</style>').replace('<!--SCRIPTS-->', '\n'.join(partes))
grava(os.path.join(SAIDA, 'unico', 'index.html'), unico)
copia_cenario(os.path.join(SAIDA, 'unico'))

# saída 2: arquivos ao lado, sem rede
art = os.path.join(SAIDA, 'artefato')
shutil.rmtree(art, ignore_errors=True)
grava(os.path.join(art, 'estilo.css'), estilo)
grava(os.path.join(art, 'cartas.js'), js_cartas)
grava(os.path.join(art, 'capa.js'), js_capa)
nomes = ['capa.js', 'cartas.js']
if usa_three:
    shutil.copyfile(three, os.path.join(art, 'three.min.js'))
    nomes.append('three.min.js')
for n in proprios:
    grava(os.path.join(art, n), le(D, 'src', n))
    nomes.append(n)
if vista_foto:
    for n, texto in (('cenario.js', js_cenario), ('gente.js', js_gente), ('vistafoto.js', re.sub(r'(?s)/\* rede: .*?/\* fim da rede \*/', '', vista_foto))):
        if texto:
            grava(os.path.join(art, n), texto)
            nomes.append(n)
    copia_cenario(art)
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
print('artefato ' + ', '.join(f"{f} {os.path.getsize(os.path.join(art, f)) // 1024} KB" for f in sorted(os.listdir(art)) if f != 'cenario'))
print(f"cenário: {len(cenario['cameras']) if cenario else 0} câmeras, {sum(os.path.getsize(os.path.join(CEN, a)) for a in arquivos_cenario) // 1024} KB de imagens")
if TESTE:
    print('SAÍDA DE TESTE, com cartas falsas, em', SAIDA)
for p in problemas:
    print('AVISO', p)
