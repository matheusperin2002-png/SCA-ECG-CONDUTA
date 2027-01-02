#!/usr/bin/env python3
"""Monta o jogo a partir de src/.

  python3 build.py        grava as duas saídas em dist/

Saídas:
  unico/index.html      um arquivo só, com as bibliotecas e a fonte dentro e a sala entre celulares ligada
  artefato/             index.html com .css e .js ao lado, sem rede (a página do claude.ai bloqueia conexões)

ENDERECO_PUBLICO (variável de ambiente ou arquivo endereco.txt): link da versão da internet, mostrado na saída artefato.
A versão (versao.txt) sobe sozinha quando o código muda: um celular com a página antiga é avisado para atualizar.
"""
import base64, hashlib, json, os, re, shutil, subprocess, sys

D = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(D, 'dist')
NM = os.path.join(D, 'node_modules')
PROPRIOS = ['tema.js', 'motor.js', 'robo.js', 'rede.js', 'fotos.js', 'arte.js', 'peoes.js', 'visual.js', 'mesa.js', 'cartao.js', 'banco.js', 'emocao.js', 'campeao.js', 'capa.js', 'jogo.js']
SO_ARTEFATO = ['sala-claude.js']                               # a sala da página privada do claude.ai: vai antes de jogo.js, e não entra no link público
PROPRIOS = [n for n in PROPRIOS if n != 'peoes.js' or os.path.exists(os.path.join(D, 'src', n))]      # sem os personagens, as peças antigas

def le(*p):
    with open(os.path.join(*p), encoding='utf-8') as f:
        return f.read()
def grava(caminho, texto):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    with open(caminho, 'w', encoding='utf-8') as f:
        f.write(texto)

for n in PROPRIOS + SO_ARTEFATO:
    r = subprocess.run(['node', '--check', os.path.join(D, 'src', n)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'PAROU: {n} com erro\n{r.stderr}')

fontes = {n: le(D, 'src', n) for n in PROPRIOS + SO_ARTEFATO}
pagina, estilo = le(D, 'src', 'index.html'), le(D, 'src', 'estilo.css') + le(D, 'src', 'banco.css') + le(D, 'src', 'cartao.css')
marca = hashlib.sha256((json.dumps(fontes, sort_keys=True) + pagina + estilo).encode()).hexdigest()[:12]
arq_v = os.path.join(D, 'versao.txt')
versao, antes = (le(arq_v).split() + ['', ''])[:2] if os.path.exists(arq_v) else ('0', '')
if antes != marca:
    versao = str(int(versao) + 1)
    grava(arq_v, f'{versao} {marca}\n')

endereco = os.environ.get('ENDERECO_PUBLICO', '').strip()
if not endereco and os.path.exists(os.path.join(D, 'endereco.txt')):
    endereco = le(D, 'endereco.txt').strip()
if endereco and not re.fullmatch(r'https://[^\s"\'<>]+', endereco):
    sys.exit('PAROU: ENDERECO_PUBLICO tem de começar com https://')

NOME = re.search(r"^\s*nome: '([^']+)'", fontes['tema.js'], re.M).group(1)
for m in ('<!--SOCIAL-->', '<!--ESTILO-->', '<!--SCRIPTS-->'):
    assert pagina.count(m) == 1, m
pagina = pagina.replace('<!--NOME-->', NOME)
with open(os.path.join(NM, '@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2'), 'rb') as f:
    fonte = base64.b64encode(f.read()).decode()
estilo = '@font-face { font-family: "Overpass Variable"; font-style: normal; font-display: swap; font-weight: 100 900; src: url(data:font/woff2;base64,' + fonte + ') format("woff2"); }\n' + estilo

sala = os.environ.get('ENDERECO_SALA', '').strip()             # link da cópia privada, para o convite: só por aqui, nunca num arquivo do repositório
if sala and not re.fullmatch(r'https://[^\s"\'<>]+', sala):
    sys.exit('PAROU: ENDERECO_SALA tem de começar com https://')
def config(rede):
    return 'window.DONOS_CONFIG = ' + json.dumps({'rede': rede, 'versao': int(versao), 'enderecoPublico': '' if rede else endereco, **({'enderecoSala': sala} if sala and not rede else {})}, ensure_ascii=False) + ';'
def embute(nome, texto):  # </script e <!-- dentro de um script inline quebram a página
    texto = re.sub(r'</(script)', r'<\\/\1', texto, flags=re.I).replace('<!--', '<\\!--')
    return f'<script>\n{texto.rstrip()}\n//# sourceURL={nome}\n</script>'

three = os.path.join(NM, 'three', 'build', 'three.min.js')
mqtt = os.path.join(NM, 'mqtt', 'dist', 'mqtt.min.js')

# saída 1: um arquivo só, com rede
partes = [f'<script>{config(True)}</script>', embute('three.min.js', le(three)), embute('mqtt.min.js', le(mqtt))] + [embute(n, fontes[n]) for n in PROPRIOS]
social = f'<meta property="og:title" content="{NOME}">\n<meta property="og:description" content="Compre, construa, cobre aluguel e negocie com a família. Jogo caseiro, sem fins comerciais.">\n<meta name="robots" content="noindex">'
unico = pagina.replace('<!--SOCIAL-->', social).replace('<!--ESTILO-->', f'<style>\n{estilo}</style>').replace('<!--SCRIPTS-->', '\n'.join(partes))
grava(os.path.join(SAIDA, 'unico', 'index.html'), unico)

# saída 2: arquivos ao lado, sem a internet comum (a sala é a da própria página, se ela tiver uma: sala-claude.js)
art = os.path.join(SAIDA, 'artefato')
shutil.rmtree(art, ignore_errors=True)
grava(os.path.join(art, 'estilo.css'), estilo)
shutil.copyfile(three, os.path.join(art, 'three.min.js'))
DO_ARTEFATO = PROPRIOS[:-1] + SO_ARTEFATO + PROPRIOS[-1:]
for n in DO_ARTEFATO:
    grava(os.path.join(art, n), fontes[n])
scripts = [f'<script>{config(False)}</script>'] + [f'<script src="{n}"></script>' for n in ['three.min.js'] + DO_ARTEFATO]
# a página do claude.ai pede esta descrição logo depois do título
busca = ('<meta name="claude:search" content="Jogo de tabuleiro caseiro em português, no estilo dos jogos de comprar, alugar e negociar propriedades. '
         'De 2 a 10 participantes, cada um no seu celular, todos num aparelho só ou contra a máquina, com dados, leilão, obras, hipoteca, propostas e cartas. '
         'Tabuleiro azul de 64 casas visto de cima, com cidades do Paraná, lojas, empresas e usinas, e peças em 3D.">')
pagina = pagina.replace('</title>', '</title>\n' + busca, 1)
grava(os.path.join(art, 'index.html'), pagina.replace('<!--SOCIAL-->\n', '').replace('<!--ESTILO-->', '<link rel="stylesheet" href="estilo.css">').replace('<!--SCRIPTS-->', '\n'.join(scripts)))
print(f'versão {versao}, unico/index.html {len(unico.encode()) // 1024} KB, artefato {sum(os.path.getsize(os.path.join(art, f)) for f in os.listdir(art)) // 1024} KB')
