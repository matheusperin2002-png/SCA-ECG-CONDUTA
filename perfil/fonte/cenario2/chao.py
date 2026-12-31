"""Pinta o chao visto de cima a partir do mapa real: chao.png (cor) e chao-m.png (R=grama, G=asfalto/piso liso, B=terreno de quadra urbana).
1 pixel = 0,02 unidade = 10 cm. Cobre +-72 unidades (360 m) em volta do lago. Dados: (c) colaboradores do OpenStreetMap (ODbL) e satelite como referencia."""
import json, math, os, random
from PIL import Image, ImageDraw, ImageFilter
A = os.path.dirname(os.path.abspath(__file__)); m = json.load(open(A + '/../real/mapa.json')); E = 5.0; PX = .02; MEIO = 72.; N = int(2 * MEIO / PX); S = 1 / E / PX
f = lambda p: (N / 2 + p[0] * S, N / 2 - p[1] * S); random.seed(5)
C = Image.new('RGB', (N, N), (92, 112, 56)); K = Image.new('RGB', (N, N), (255, 0, 0)); dc, dk = ImageDraw.Draw(C), ImageDraw.Draw(K); O = Image.new('L', (N // 4, N // 4), 0); do = ImageDraw.Draw(O)  # O = ocupado (arvore nao nasce)
GR, PI, URB = (255, 0, 0), (0, 255, 0), (0, 0, 255); o4 = lambda P: [(x / 4, y / 4) for x, y in P]
def poli(P, cor, k, ocupa=0):
    q = [f(p) for p in P]; dc.polygon(q, fill=cor); dk.polygon(q, fill=k)
    if ocupa: do.polygon(o4(q), fill=ocupa)
def linha(P, larg, cor, k, ocupa=0, folga=0):
    q = [f(p) for p in P]; w = max(1, int(round(larg * S)))
    for d, c, e in ((dc, cor, 1), (dk, k, 1)) + (((do, ocupa, 4),) if ocupa else ()):
        z = [(x / e, y / e) for x, y in q]; ww = max(1, int(round((larg + (folga if e == 4 else 0)) * S / e))); d.line(z, fill=c, width=ww, joint='curve')
        for x, y in z: d.ellipse([x - ww / 2, y - ww / 2, x + ww / 2, y + ww / 2], fill=c)
def lado(P, d):
    out = []
    for i, p in enumerate(P):
        a, b = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]; L = math.dist(a, b) or 1; out.append((p[0] - (b[1] - a[1]) / L * d, p[1] + (b[0] - a[0]) / L * d))
    return out
def anda(P, ini, fim, passo):
    """pontos e direcao ao longo da linha"""
    s = 0; alvo = ini; out = []; tot = sum(math.dist(a, b) for a, b in zip(P, P[1:]))
    for a, b in zip(P, P[1:]):
        L = math.dist(a, b)
        while alvo <= s + L and alvo <= tot - fim: t = (alvo - s) / L; out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L)); alvo += passo
        s += L
    return out
area = {a['nome']: a['contorno'] for a in m['areas'] if a.get('contorno')}; ach = lambda t: next(v for k, v in area.items() if t in k)
# quadras da cidade: tudo o que nao e parque, mata ou lote vazio
dk.rectangle([0, 0, N, N], fill=URB); dc.rectangle([0, 0, N, N], fill=(118, 104, 82))
for t in ('mata do morro', 'mata a leste', 'gramado/terreno'): poli(ach(t), (58, 78, 40), GR)
poli(ach('terreno vazio'), (128, 122, 66), GR); poli([(-3.7, 136.6), (123, 37.8), (34.0, -87.0), (-18.8, -148.8), (-54.1, -125), (-78.3, -156.5), (-93.1, -144.2), (-69.9, -105.8), (-93.3, -90.8), (-86, -72), (-128.0, -66.0), (-53.8, 57.9)], (96, 122, 52), GR)
poli([(-9, 146), (-3.7, 136.6), (-50, 62), (-60, 62)], (96, 122, 52), GR)
poli(ach('Andiju'), (124, 116, 104), PI)
# ruas: calcada, meio-fio, asfalto, faixas
R = m['ruas']; larg = lambda r: r['largura_m']
for r in R: linha(r['pontos'], larg(r) + 5.2, (156, 140, 122), PI, 120, 0)
for r in R: linha(r['pontos'], larg(r) + .7, (196, 190, 176), PI)
av = [r for r in R if 'Ivan Ferreira' in r['nome']]; sd = [r for r in R if 'Santos Dumont' in r['nome']]; jc = [r for r in R if 'Campigotto' in r['nome']]
for par in (av, sd, jc):  # canteiro central: preenche entre as pistas
    if len(par) == 2: poli(par[0]['pontos'] + (par[1]['pontos'] if math.dist(par[0]['pontos'][-1], par[1]['pontos'][0]) < math.dist(par[0]['pontos'][-1], par[1]['pontos'][-1]) else par[1]['pontos'][::-1]), (196, 190, 176), PI)
for r in R: linha(r['pontos'], larg(r), (104, 98, 92), PI, 255)
def dseg(p, P):
    b = 1e9
    for a, c in zip(P, P[1:]):
        vx, vy = c[0] - a[0], c[1] - a[1]; t = max(0, min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy or 1))); b = min(b, math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vy * t))
    return b
MED = []
for par in (av, sd):  # ilha de grama do canteiro, interrompida nos cruzamentos
    outras = [r for r in R if r not in par]; A0, B0 = par[0]['pontos'], par[1]['pontos']; run = []
    for x, y, tx, ty in anda(A0, 0, 0, 1.5) + [(1e6, 1e6, 0, 0)]:
        ok = x < 1e5 and min(dseg((x, y), r['pontos']) - larg(r) / 2 for r in outras) > 5
        if ok: q = min((dseg((x, y), [a, b]), a, b) for a, b in zip(B0, B0[1:])); dd = q[0]; a, b = q[1], q[2]; vx, vy = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy))); mx, my = (x + a[0] + vx * t) / 2, (y + a[1] + vy * t) / 2; run.append((mx, my, dd - 7.8))
        elif run:
            w = max(.6, sum(q[2] for q in run) / len(run))
            if len(run) > 6: linha([q[:2] for q in run], w + .5, (200, 195, 182), PI); linha([q[:2] for q in run], w, (92, 116, 52), GR); MED += [q[:2] for q in run[2::6]] if w > 1.0 else []
            run = []
rot = (-68, 57); q = f(rot)
for rr, c, k in ((8.2, (104, 98, 92), PI), (2.9, (205, 200, 188), PI), (2.4, (92, 116, 52), GR)): w = rr * S; [d.ellipse([q[0] - w, q[1] - w, q[0] + w, q[1] + w], fill=e) for d, e in ((dc, c), (dk, k))]
for r in R:
    if r['tipo'].startswith('rua') or 'pista' in r['tipo']:
        tr = [2, 2] if 'rua' in r['tipo'] else [2.5, 4]
        for x, y, tx, ty in anda(r['pontos'], 6, 6, sum(tr) * 1.4):
            if min([dseg((x, y), o['pontos']) for o in R if o is not r] + [99]) > 7: linha([(x - tx * 1.2, y - ty * 1.2), (x + tx * 1.2, y + ty * 1.2)], .16, (226, 186, 70) if 'rua' in r['tipo'] else (228, 226, 216), PI)
for r in R:  # faixas de pedestre nos cruzamentos com a Nereu Ramos e a Barao
    if 'Nereu' in r['nome'] or 'Bar' in r['nome']:
        for o in R:
            if o is r: continue
            for x, y, tx, ty in anda(o['pontos'], 0, 0, .5):
                d = dseg((x, y), r['pontos'])
                if abs(d - larg(r) / 2 - 2.6) < .26 and math.hypot(x, y) < 330:
                    for k in range(-4, 5):
                        u = k * larg(o) / 9.4; linha([(x - ty * u - tx * 1.1, y + tx * u - ty * 1.1), (x - ty * u + tx * 1.1, y + tx * u + ty * 1.1)], .42, (222, 220, 210), PI)
                    break
# parque
for t in m['trilhas_internas']: linha(t['pontos'], t['largura_m'], (168, 160, 146), PI, 90)
v = m['pista_caminhada'][0]['pontos']; sul = v[v.index([29.0, -79.9]):v.index([-68.0, -37.6]) + 1]
linha(sul, 3.3, (226, 224, 216), PI, 200, 2); linha(sul, 2.9, (92, 80, 76), PI)
nor = v[v.index([-42.4, 60.9]):v.index([5.4, 74.2]) + 1]; linha(nor, 3.3, (226, 224, 216), PI, 200, 2); linha(nor, 2.9, (92, 80, 76), PI)
q = ach('parquinho norte'); poli(q, (52, 120, 74), PI, 200)
q = ach('playground'); poli(q, (100, 126, 56), GR)
def quadra(P, cor, dentro, linhas=(232, 232, 226), borda=1.2):
    poli(P, cor, PI, 220); cx, cy = sum(p[0] for p in P) / 4, sum(p[1] for p in P) / 4; L = min(math.dist(P[0], P[1]), math.dist(P[1], P[2])); e = 1 - 2 * borda / L * 1.4; q = [(cx + (p[0] - cx) * e, cy + (p[1] - cy) * e) for p in P]; poli(q, dentro, PI); linha(q + q[:1], .14, linhas, PI)
    a, b, c, d = q; mm = lambda a, b, t=.5: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    if math.dist(a, b) > math.dist(b, c): a, b, c, d = b, c, d, a
    linha([mm(b, c), mm(d, a)], .14, linhas, PI); r = 1.8 * S; w = f((cx, cy)); dc.ellipse([w[0] - r, w[1] - r, w[0] + r, w[1] + r], outline=linhas, width=3)
    for u, w_ in (((a, b), (d, c)), ((d, c), (a, b))):
        g = mm(*u); h = mm(*w_); t = 4.5 / math.dist(g, h); p0, p1 = mm(u[0], u[1], .28), mm(u[0], u[1], .72); dx, dy = (h[0] - g[0]) * t, (h[1] - g[1]) * t; linha([p0, (p0[0] + dx, p0[1] + dy), (p1[0] + dx, p1[1] + dy), p1], .14, linhas, PI)
quadra(ach('quadra 2'), (40, 78, 60), (32, 92, 70)); poli(ach('campo de areia'), (188, 146, 104), (60, 0, 160), 220)
q = ach('campo de futebol'); poli(q, (104, 140, 56), GR, 200); cx, cy = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4; i = [(cx + (p[0] - cx) * .86, cy + (p[1] - cy) * .86) for p in q]; linha(i + i[:1], .18, (220, 226, 206), GR); linha([((i[0][0] + i[1][0]) / 2, (i[0][1] + i[1][1]) / 2), ((i[2][0] + i[3][0]) / 2, (i[2][1] + i[3][1]) / 2)], .18, (220, 226, 206), GR)
poli(ach('Pista de Skate'), (164, 160, 148), PI, 230); quadra(ach('quadra azul'), (104, 82, 150), (74, 84, 168)); poli(ach('Quadra de v'), (206, 168, 122), (40, 0, 120), 220); quadra(ach('Quadra de basquete'), (150, 146, 132), (134, 142, 128)); poli(ach('playground 2'), (204, 164, 118), (40, 0, 120), 220)
# estacionamento na peninsula
P = ach('estacionamento'); poli(P, (96, 90, 86), PI, 230); a, b, c, d = P  # a-b lado norte, d-c lado sul
poli([a, d, (-57, 48), (-46, 66)], (100, 94, 90), PI, 230)
e = lambda s, t: (a[0] + (b[0] - a[0]) * s + (d[0] - a[0]) * t, a[1] + (b[1] - a[1]) * s + (d[1] - a[1]) * t)
for k in range(6): linha([e(.1 + k * .15, .5), e(.16 + k * .15, .5)], .18, (222, 176, 60), PI)
for k in range(13):
    for t0, t1 in ((.03, .25), (.75, .97)): linha([e(.04 + k * .075, t0), e(.04 + k * .075, t1)], .12, (216, 212, 200), PI)
for k in range(7): linha([e(-.12, .14 + k * .115), e(-.05, .14 + k * .115)], .5, (224, 222, 212), PI)
poli([(-37.5, -45.5), (-31.4, -50.2), (-20.5, -36.0), (-26.6, -31.0)], (150, 158, 132), PI, 230)  # piso do quiosque
for h in m['ilhas']: poli(h['contorno'], (104, 128, 60), GR)
linha([(-9.5, 100), (-4, 117)], 5.5, (170, 164, 150), PI, 230)
for b in m['predios']:  # quintal cimentado em volta de cada predio, e a pegada
    P = b['contorno']; cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    if 'parque' in b.get('nome', '') or 'solar' in b.get('nome', ''): do.polygon(o4([f(p) for p in P]), fill=255); continue
    g = random.uniform(1.1, 1.32); c0 = random.choice([(150, 138, 120), (138, 128, 112), (142, 118, 92), (126, 122, 74)]); poli([(cx + (p[0] - cx) * g, cy + (p[1] - cy) * g) for p in P], c0, URB if c0[1] < 125 else PI, 140); do.polygon(o4([f(p) for p in P]), fill=255)
for t in m['lago']['contorno'],: do.polygon(o4([f(p) for p in t]), fill=60)
C = C.filter(ImageFilter.GaussianBlur(.8)); K = K.filter(ImageFilter.GaussianBlur(1.6)); C.save(A + '/chao.png'); K.save(A + '/chao-m.png'); O.save(A + '/chao-o.png'); json.dump(MED, open(A + '/canteiro.json', 'w')); C.resize((1500, 1500)).crop((400, 380, 1100, 1130)).save('/tmp/chao.png'); print(N, len(MED))
