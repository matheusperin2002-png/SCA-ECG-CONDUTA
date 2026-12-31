"""Area real do Lago Municipal de Laranjeiras do Sul. Uso: python cena.py CAMERA [amostras] [escala] [saida.jpg]   DIA=1 de dia   MASCARA=1 mascara da agua
Terreno, ruas, predios: mapa (OpenStreetMap, ODbL) + satelite como referencia. Trilha, chegada, Cristo e portico sao do jogo."""
import sys, os, json, time
A = os.path.dirname(os.path.abspath(__file__)); V1 = os.path.join(A, '..', 'cenario'); sys.path[:0] = [A, V1]
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from base import *; import base, plantas as pl, obras as ob, predios as pr, mathutils
NOME = sys.argv[1] if len(sys.argv) > 1 else 'geral'; AM = int(sys.argv[2]) if len(sys.argv) > 2 else 24; ESC = float(sys.argv[3]) if len(sys.argv) > 3 else 1.
SAIDA = sys.argv[4] if len(sys.argv) > 4 else None; DIA = bool(os.environ.get('DIA')); t0 = time.time(); diz = lambda *a: print(f'[{time.time()-t0:5.1f}s]', *a, flush=True)
T = json.load(open(A + '/traco.json')); T1 = json.load(open(V1 + '/traco.json')); MAPA = json.load(open(A + '/../real/mapa.json')); CAM = next(c for c in json.load(open(A + '/cameras.json')) if c['nome'] == NOME); sc = bpy.context.scene; E = T['E']
LIN = np.array(T['linha']); FIM = T['chegada']; MO = dict(T1['monumento'], **{k: T['monumento'][k] for k in 'xyz'}); LARG = T['larg']; AG = 0.; CP = np.array(CAM['pos']); PERTO = NOME[:5] == 'perto' or NOME in ('chegada',); base.NEVOA.update(ini=70., k=.0035, maxi=.9) if not DIA else base.NEVOA.update(ini=80., k=.0022, maxi=.8, cor=(.5, .62, .78))
W = lambda P: np.array([[p[0] / E, -p[1] / E] for p in P], float)  # metros do mapa -> (x, z) do jogo

# ================= terreno =================
def chaikin(P, n=1):
    for _ in range(n): Q = np.roll(P, -1, 0); P = np.stack([P * .8 + Q * .2, P * .2 + Q * .8], 1).reshape(-1, 2)
    return P
AGUA = chaikin(W(MAPA['lago']['contorno']), 2); ILHA = chaikin(W(MAPA['ilhas'][0]['contorno']), 2)
def dentro(x, z, P):
    r = np.zeros(x.shape, bool)
    for (ax, az), (bx, bz) in zip(P, np.roll(P, -1, 0)):
        c = (az > z) != (bz > z); r ^= c & (x < (bx - ax) * (z - az) / ((bz - az) if bz != az else 1e-9) + ax)
    return r
def dpoli(x, z, P):
    """distancia com sinal ao contorno: positiva fora"""
    s = x.shape; x, z = x.ravel(), z.ravel(); d = np.full(x.size, 1e9); B_ = np.roll(P, -1, 0)
    for (ax, az), (bx, bz) in zip(P, B_): vx, vz = bx - ax, bz - az; t = np.clip(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz + 1e-12), 0, 1); d = np.minimum(d, (x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2)
    d = np.sqrt(d); return np.where(dentro(x, z, P), -d, d).reshape(s)
PT = LIN[::3]
def dtrilha(x, z, qual=False):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); s = x.shape; x, z = x.ravel(), z.ravel(); d = np.full(x.size, 99.); y = np.zeros(x.size); m = np.where((abs(x) < 20) & (abs(z - 2) < 27))[0]
    for q in np.array_split(m, max(1, len(m) // 20000)): D2 = (x[q, None] - PT[:, 1]) ** 2 + (z[q, None] - PT[:, 3]) ** 2; k = D2.argmin(1); d[q] = np.sqrt(D2[np.arange(len(q)), k]); y[q] = PT[k, 2]
    d = np.minimum(d, np.hypot(x - FIM['x'], z - FIM['z']) - 1.0); return (d.reshape(s), y.reshape(s)) if qual else d.reshape(s)
def onda(x, z, e, s=0):
    return (np.sin(x * e + 1.3 * np.sin(z * e * .7 + s) + s) * np.cos(z * e * 1.1 + 1.1 * np.sin(x * e * .6 + s * 2)) + .5 * np.sin(x * e * 2.3 + s * 3 + z * e * 1.7) * np.cos(z * e * 2.1 - x * e)) / 1.5
REL = np.array([[p['pos'][0] / E, -p['pos'][1] / E, p['acima_do_lago_m'] / E] for p in MAPA['relevo']['pontos']])
def relevo(x, z):
    n = np.zeros(x.shape); s = np.zeros(x.shape)
    for a, b, h in REL: w = 1 / ((x - a) ** 2 + (z - b) ** 2 + 30.) ** 1.6; n += w * h; s += w
    return n / s * 1.15
def H(x, z):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); sh = x.shape; x, z = x.ravel(), z.ravel(); longe = np.hypot(x, z) > 40; ds = np.full(x.size, 30.); k = ~longe; ds[k] = dpoli(x[k], z[k], AGUA)
    be = .035 * onda(x, z, 2.7); h = np.where(ds + be < 0, -.55 * suave(0, 1.5, -ds) - .04, .04 + .24 * suave(0, .75, ds + be) + .28 * suave(.8, 6, ds)); h += suave(3., 17, ds) * np.maximum(relevo(x, z) - .45, 0) + .03 * onda(x, z, .8, 2) * suave(.6, 2, ds)
    if k.any(): di = -dpoli(x, z, ILHA); h = np.where(di > -.4, np.maximum(h, -.08 + .2 * suave(-.1, .5, di + be)), h)
    d, yt = dtrilha(x, z, True); m = d < 3; h[m] = h[m] + (yt[m] + .125 - h[m]) * suave(2.1, .85, d[m]) * suave(-.1, .35, ds[m])
    q = np.hypot(x - MO['x'], z - MO['z']); h = h + (MO['y'] - h) * suave(4.6, 2.5, q); pr_ = np.hypot(x - FIM['x'], z - FIM['z']); teto_ = FIM['topo'] - .13 + 2. * suave(1.75, 2.6, pr_); h = np.where(pr_ < 2.6, np.minimum(h, teto_), h)  # a praca da chegada fica livre de terra
    r = np.hypot(x, z); h += suave(75, 190, r) * (3 + 2.4 * onda(x, z, .021, 4) + 1. * onda(x, z, .07, 1)); return h.reshape(sh)
def eixo(a, b, fino, ate, cresce):
    v = list(np.arange(a, b, fino)); e = fino; hi = b
    while hi < ate: v.append(hi); e *= cresce; hi += e
    lo, e = a, fino
    while lo > -ate: e *= cresce; lo -= e; v.insert(0, lo)
    return np.array(v)
xs = eixo(-17, 17, .1, 700, 1.045); zs = eixo(-27, 26, .1, 700, 1.045); X, Z = np.meshgrid(xs, zs, indexing='ij'); Y = H(X, Z); DS = np.full(X.shape, 9.); k = abs(X) + abs(Z) < 60; DS[k] = dpoli(X[k], Z[k], AGUA); D = dtrilha(X, Z)
def tex(n, arq, cor=True):
    i = bpy.data.images.load(A + '/' + arq, check_existing=True); i.colorspace_settings.name = 'sRGB' if cor else 'Non-Color'; q = n.ruido(3.5, 3); v = n.no('ShaderNodeVectorMath', {0: n.pos(), 1: (1 / 144, 1 / 144, 0), 2: (.5, .5, 0)}, operation='MULTIPLY_ADD').outputs[0]; return n.no('ShaderNodeTexImage', {0: v}, image=i, extension='EXTEND').outputs[0]
def m_terra(n):
    cor = tex(n, 'chao.png'); k = n.no('ShaderNodeSeparateColor', {0: tex(n, 'chao-m.png', False)}); at = n.no('ShaderNodeSeparateColor', {0: n.cor()}); gr = k.outputs[0]; a, b = n.ruido(.35, 5), n.ruido(3.2, 6)
    g = n.mix(n.faixa(a, .35, .65), (.05, .098, .02), (.09, .14, .032)); g = n.mix(n.faixa(b, .35, .75, 0, .6), g, (.12, .15, .05)); g = n.mix(n.faixa(n.ruido(38, 3), .3, .65, 0, .65), g, (.02, .04, .01)); g = n.mix(n.faixa(n.ruido(95, 2), .45, .7, 0, .5), g, (.11, .165, .04)); g = n.mix(.45, g, n.mix(1., cor, (.8, .85, .75), 'MULTIPLY'))
    li = n.mix(1., cor, n.mix(n.ruido(26, 6), (.72, .72, .72), (1.16, 1.15, 1.12)), 'MULTIPLY'); li = n.mix(n.faixa(n.ruido(.8, 6), .45, .75, 0, .4), li, n.mix(1., li, (.62, .56, .5), 'MULTIPLY'))
    ub = n.mix(n.faixa(n.ruido(.55, 6), .42, .6), n.mix(1., cor, n.mix(n.ruido(11, 6), (.6, .6, .6), (1.2, 1.15, 1.1)), 'MULTIPLY'), g)
    c = n.mix(k.outputs[1], n.mix(k.outputs[2], g, ub), li); te = n.mix(n.ruido(14, 6), (.07, .042, .025), (.17, .1, .058)); u = n.conta('ADD', n.conta('MULTIPLY', n.conta('SUBTRACT', n.ruido(7, 5), .5), .9), at.outputs[0]); c = n.mix(n.faixa(u, .35, .8), c, te)
    mata = n.mix(n.ruido(.16, 9, None, .7), (.012, .03, .014), (.05, .085, .03)); mata = n.mix(n.faixa(n.ruido(.045, 4), .5, .62, 0, .8), mata, (.1, .11, .045)); c = n.mix(at.outputs[2], c, mata)
    bp = n.bump(n.ruido(60, 5), .8, .03, n.bump(n.ruido(2.5, 5), .35, .1)); s = n.bump(n.ruido(80, 4), .15, .006); return n.mist(k.outputs[1], n.pbr(c, .85, Normal=bp, **{'Specular IOR Level': .3}), n.pbr(c, n.faixa(n.ruido(1.1, 4), .35, .7, .78, .5), Normal=s))
p = Peca(); p.poe(np.stack([X, Y, Z], -1).reshape(-1, 3), [grade(len(xs), len(zs))[:, ::-1]], 0, np.stack([np.maximum(suave(.22, .02, DS) * (DS > -.4) * .7, suave(.86, .74, D) * .8), X * 0, suave(66, 74, np.maximum(abs(X), abs(Z)))], -1).reshape(-1, 3)); p.objeto('terreno', [material('terra', m_terra)]); diz('terreno', X.size)

# ================= materiais, trilha e monumento: os mesmos do cenario anterior =================
FONTE = open(V1 + '/cena.py').read().split('\n'); L_ = lambda a: next(i for i, l in enumerate(FONTE) if l.startswith(a))
def roda(a, b): exec(compile('\n'.join(FONTE[L_(a):L_(b)]), 'v1', 'exec'), globals())
roda('def m_folha', 'def m_agua')
AZUL = (.006, .02, .026), (.016, .04, .042)
def m_agua(n):
    q = n.no('ShaderNodeMapping', {0: n.pos(), 3: (1., 1.7, 1.)}).outputs[0]; h = n.conta('ADD', n.conta('MULTIPLY', n.ruido(1.5, 3, q), .8), n.conta('ADD', n.conta('MULTIPLY', n.ruido(5.2, 3, q), .3), n.conta('MULTIPLY', n.ruido(17, 2, q), .07))); a, b = ((.03, .055, .04), (.055, .085, .06)) if DIA else AZUL; return n.pbr(n.mix(n.ruido(.4, 3), a, b), .05, IOR=1.45, Normal=n.bump(h, .22, .05), **{'Specular IOR Level': .6})
x0, z0 = AGUA.min(0) - .4; x1, z1 = AGUA.max(0) + .4; p = Peca(); p.poe([[x0, AG, z0], [x0, AG, z1], [x1, AG, z1], [x1, AG, z0]], np.array([[0, 1, 2, 3]])); p.objeto('agua', [material('agua', m_agua)])
PV = material('painel', lambda n: n.pbr(n.mix(n.faixa(n.ruido(3, 3), .3, .7), (.012, .02, .05), (.02, .035, .085)), .12, **{'Specular IOR Level': .7, 'Coat Weight': .6})); TE2 = material('telhado', lambda n: n.pbr(n.mix(n.faixa(n.ruido(1.3, 7), .46, .74, 0, .6), n.mix(1., n.cor(), n.mix(n.ruido(14, 5), (.8, .8, .8), (1.15, 1.15, 1.15)), 'MULTIPLY'), n.mix(1., n.cor(), (.4, .36, .32), 'MULTIPLY')), .7, Normal=n.bump(n.ruido(50, 4), .3, .01))); RB = material('parede', lambda n: n.pbr(n.mix(n.faixa(n.ruido(1.7, 7), .45, .78, 0, .5), n.cor(), n.mix(1., n.cor(), (.5, .46, .4), 'MULTIPLY')), .82, Normal=n.bump(n.ruido(40, 5), .2, .01)))
if DIA: VI.node_tree.nodes.clear(); n = Nos(VI.node_tree); n.no('ShaderNodeOutputMaterial', {0: n.pbr((.03, .045, .06), .06)})
roda('OCT = ', 'p = Peca(); a = R.uniform(0, PI2, 520)'); diz('trilha')
if DIA:
    for m_ in (GL, LA): m_.node_tree.nodes.clear(); n = Nos(m_.node_tree); n.no('ShaderNodeOutputMaterial', {0: n.pbr((.8, .78, .72), .3)})
antes = set(bpy.data.objects); mx, my, mz = MO['x'], MO['y'], MO['z']; fx, fy, fz = FIM['x'], FIM['topo'], FIM['z']; roda('mx, my, mz = MO', 'for r in (4.15, 5.15)'); KM = .8; piv = mathutils.Vector((mx, -mz, my))
for o in set(bpy.data.objects) - antes: o.scale = (KM,) * 3; o.location = piv + (o.location - piv) * KM
dr = np.array([fx - mx, fz - mz]); dr /= np.linalg.norm(dr); azc = math.atan2(dr[0], dr[1]); p = Peca()
for i in range(5): r = 2.42 + .16 * i; y = my + .1 - .07 * i; p.poe(*caixa((mx + dr[0] * r, y - .5, mz + dr[1] * r), (1.3, .5, .2), azc, .012), 0, (.5, .48, .45))
p.objeto('escada', [LI]); diz('monumento')

# ================= predios do mapa =================
from PIL import Image; Image.MAX_IMAGE_PIXELS = None; OC = np.array(Image.open(A + '/chao-o.png')); KM_ = np.array(Image.open(A + '/chao-m.png').resize((3600, 3600)))
def ocupado(x, z): i = np.clip(((np.asarray(x) + 72) / .08).astype(int), 0, OC.shape[1] - 1); j = np.clip(((np.asarray(z) + 72) / .08).astype(int), 0, OC.shape[0] - 1); return OC[j, i]
def piso(x, z): i = np.clip(((np.asarray(x) + 72) / .04).astype(int), 0, 3599); j = np.clip(((np.asarray(z) + 72) / .04).astype(int), 0, 3599); return KM_[j, i]
hy = lambda P: float(np.mean(H(P[:, 0], P[:, 1]))); rng = np.random.default_rng(31); p = Peca(); cob = []; P2 = min((b['centro'] for b in MAPA['predios'] if 'Garda' not in b.get('nome', '')), key=lambda q: math.dist(q, (79.4, 135.7)))
for i, b in enumerate(MAPA['predios']):
    nm = b.get('nome', ''); P = W(b['contorno']); c = P.mean(0)
    if nm == 'Garda Hotel': HOT = pr.hotel(p, hy(P), E); continue
    if math.dist(b['centro'], P2) < 1: C, u, L, F = pr.quadro(P); pr.predio2(p, C, u, L, F, hy(P), E); continue
    if 'quiosque' in nm or 'deque' in nm or 'constru' in nm: continue
    if 'cobertura solar' in nm: cob.append(pr.cobertura(p, b['contorno'], E, hy(P))); continue
    if len(P) != 4:
        if 'cilindro' in nm: y = hy(P); r = np.linalg.norm(P - c, axis=1).mean(); p.poe(*giro([(r, -1), (r, 2.1), (r * 1.06, 2.12), (r * 1.06, 2.25), (r * .6, 2.5), (0, 2.6)], 40, (c[0], y, c[1])), 0, (.6, .6, .57)); continue
        C, u, L, F = pr.quadro(np.array([P[0], P[2], P[3], P[4]]) if 'Andiju' in nm else P[[0, 1, len(P) // 2, -1]]); 
    else: C, u, L, F = pr.quadro(P)
    d = np.hypot(*(np.array(C) - CP[[0, 2]]))
    if PERTO and d < L / 2 + 2.2: continue
    tp = pr.tipo(b.get('telhado')); pr.comum(p, C, u, max(L, .6), max(F, .6), hy(P), max(b.get('altura_m') or 4, 3.4) / E * pr.VY * rng.uniform(.88, 1.12), tp, rng, d < 45, 'Andiju' not in nm and 'rum' not in nm and (tp == 'branco' or bool(nm) and rng.random() < .6), 'solares' in (b.get('telhado') or ''))
KY = .34; quio = pr.quiosque(p, None, E, KY); p.objeto('predios', [RB, TE2, VI, PV]); diz('predios', len(MAPA['predios']))
# letreiro na ponta do estacionamento, virado para quem estaciona; o verso repete as letras para dar para ler do alto
lx, lz = W([(-14.6, 35.9)])[0]; ly = float(H(lx, lz)); al = math.atan2(-.856, -.517); me = pr.letreiro([LI]); o = poe_obj('letreiro', me, None, (lx, ly, lz)); o.rotation_euler[2] = al
if NOME == 'geral' or NOME == 'aereo': o.rotation_euler[2] = al + math.pi

# ================= camera e filtro do que tapa a trilha =================
m = (LIN[:, 0] >= CAM.get('s0', -9) - 3) & (LIN[:, 0] <= CAM.get('s1', 999) + 3); q = LIN[m][::4]; ALVO = np.concatenate([np.stack([q[:, 1] + q[:, 5] * l, q[:, 2] + h, q[:, 3] - q[:, 4] * l], -1) for l, h in ((0, 1.1), (-.7, .2), (.7, .2))] + [np.array([[fx, fy + h, fz]]) for h in (.1, 1.2)])
JOGO = NOME in ('geral', 'chegada') or PERTO
def livre(P, raio, alto):
    P = np.asarray(P, float).reshape(-1, 3); raio, alto = np.broadcast_to(raio, len(P)), np.broadcast_to(alto, len(P)); ok = np.ones(len(P), bool); d = ALVO - CP; L2 = d[:, 0] ** 2 + d[:, 2] ** 2; L = np.sqrt(L2)
    for i, (x, y, z) in enumerate(P):
        ok[i] = math.dist((x, y + alto[i] / 2, z), CP) > raio[i] + (1.2 if JOGO else 3.4)
        if not JOGO or not ok[i]: continue
        w = np.clip(((x - CP[0]) * d[:, 0] + (z - CP[2]) * d[:, 2]) / L2, 0, 1); di = np.hypot(CP[0] + w * d[:, 0] - x, CP[2] + w * d[:, 2] - z); w2 = np.minimum(1, w + raio[i] / L); ok[i] = not np.any((di < raio[i] + .3 * w) & (CP[1] + w2 * d[:, 1] < y + alto[i]) & (w < 1))
    return ok
def planta(nome, moldes, x, z, esc, raio=0., alto=0., dmin=.75, inclina=0., filtra=True, rasa=.05, teto=150):
    x, z = np.asarray(x, float), np.asarray(z, float); esc = np.broadcast_to(esc, x.shape); d = dtrilha(x, z); ds = np.full(x.shape, 30.); k = np.hypot(x, z) < 40; ds[k] = dpoli(x[k], z[k], AGUA); ok = (d > dmin + raio * esc * .8) & (ds > rasa) & (ocupado(x, z) < teto) & (np.hypot(x - mx, z - mz) > 2.6 + raio * esc); P = np.stack([x, H(x, z) - .01, z], -1)
    if filtra: ok[ok] = livre(P[ok], raio * 1.75 * esc[ok], alto * esc[ok])
    m = len(x); n = ok.sum(); gir = np.stack([R.normal(0, inclina, m), R.uniform(0, PI2, m), R.normal(0, inclina, m)], -1); ql = R.integers(0, len(moldes), m); espalha(nome, moldes, P[ok], gir[ok], esc[ok], ql[ok]); diz(nome, n, 'de', len(x)); return P[ok]
def poe(me, nome, x, z, g=0., s=1., y=None):
    o = poe_obj(nome, me, None, (x, float(H(x, z)) if y is None else y, z)); o.rotation_euler[2] = g; o.scale = (s,) * 3; return o

# ================= luzes =================
def ponto(P, w, cor=(1, .62, .3), r=.1):
    if DIA: return
    l = bpy.data.lights.new('l', 'POINT'); l.energy = w; l.color = cor; l.shadow_soft_size = r; return poe_obj('luz', l, None, P)
def foco(P, alvo, w, cor, ang=50, r=.12):
    if DIA: return
    l = bpy.data.lights.new('f', 'SPOT'); l.energy = w; l.color = cor; l.spot_size = math.radians(ang); l.spot_blend = .6; l.shadow_soft_size = r; o = poe_obj('foco', l, None, P); d = np.array(alvo, float) - P; o.rotation_euler = mathutils.Vector((d[0], -d[2], d[1])).to_track_quat('-Z', 'Y').to_euler(); return o
def pela(s, l): f = lambda k: np.interp(s, LIN[:, 0], LIN[:, k]); return f(1) + f(5) * l, f(3) - f(4) * l, math.atan2(f(4), f(5))
G3, g3 = pr.globo3([FE, GL]); AL, ga = pr.alto([LI, material('refletor', lambda n: n.luz((.85, .92, 1), 16.) if not DIA else n.pbr((.8, .8, .8), .3), 'NONE')]); 
ilx, ilz = ILHA.mean(0); poe(G3, 'g3', ilx, ilz, .6); ponto((ilx, float(H(ilx, ilz)) + 2.25, ilz), 260, (1, .8, .55), .2)
for i, s in enumerate(np.arange(1.5, T['total'] - 3, 5.6)):  # lampioes na beira da trilha, do lado de fora
    for l in ((1.2, -1.2) if i % 2 else (-1.2, 1.2)):
        x, z, g = pela(s, l); y = float(H(x, z))
        if ocupado(x, z) < 200 and dpoli(np.array([x]), np.array([z]), AGUA)[0] > .25 and livre([(x, y, z)], .22, 1.9)[0]: poe(G3, 'g3', x, z, g, .9); ponto((x, y + 2.05, z), 150, (1, .74, .44), .14); break
for x, y in [(40, 50), (72, 12), (30, -66), (-30, -60), (-72, -30), (18, 68), (-46, -110), (88, 66), (52, 100), (118, 42), (10, -92), (-4, 134)]:
    x, z = W([(x, y)])[0]; h = float(H(x, z))
    if livre([(x, h, z)], .1, 3.2)[0]: poe(AL, 'alto', x, z, .7); ponto((x, h + 3.2, z), 420, (.86, .93, 1), .25)
CC = pr.alto([material('concreto', lambda n: n.pbr((.42, .4, .37), .8)), bpy.data.materials['refletor']], 2.1, .28)[0]; nl = 0
import itertools
def anda(P, ini, passo):
    s = 0; alvo = ini
    for a, b in zip(P, P[1:]):
        L = np.linalg.norm(b - a)
        while alvo <= s + L: yield a + (b - a) * (alvo - s) / L, (b - a) / L; alvo += passo
        s += L
LT = material('lataria', lambda n: n.pbr(n.cor(), .22, **{'Coat Weight': .7})); CARRO = [ob.carro(i, [LT, VI if DIA else LI, LA], c) for i, c in enumerate([(.62, .62, .6), (.5, .03, .03), (.05, .06, .08), (.22, .25, .3), (.7, .7, .68), (.04, .1, .25)])]; ncar = 0
for ri, r in enumerate(MAPA['ruas']):
    P = W(r['pontos']); lar = r['largura_m'] / E / 2
    for k, (c, t) in enumerate(anda(P, 3. + ri % 3, 8.2)):
        if max(abs(c)) > 66: continue
        s = -1 if k % 2 else 1; n_ = np.array([-t[1], t[0]]) * s; x, z = c + n_ * (lar + .28); 
        if ocupado(x, z) == 255 or dtrilha(x, z) < 1.1: continue
        h = float(H(x, z))
        if not livre([(x, h, z)], .06, 2.2)[0]: continue
        poe(CC, 'cc', x, z, math.atan2(-n_[0], -n_[1]) + math.pi / 2)
        if np.hypot(x, z) < 52: ponto((x - n_[0] * .4, h + 2.1, z - n_[1] * .4), 130, (1, .86, .66), .2); nl += 1
    for k, (c, t) in enumerate(anda(P, 1.5 + rng.uniform(0, 3), 3.1)):  # carros
        if rng.random() < .6 or max(abs(c)) > 60: continue
        s = 1 if rng.random() < .5 else -1; n_ = np.array([-t[1], t[0]]) * s; x, z = c + n_ * (lar * (.78 if rng.random() < .6 else .4))
        if dtrilha(x, z) < 1.5: continue
        g = math.atan2(t[0] * -s, t[1] * -s) if not r.get('mao_unica') else math.atan2(t[0], t[1]); poe(CARRO[rng.integers(6)], 'carro', x, z, g, .52); ncar += 1
diz('ruas', nl, 'luzes', ncar, 'carros')
E1 = next(a['contorno'] for a in MAPA['areas'] if 'estacionamento' in a['nome']); a, b, c, d = map(np.array, E1); ax = (b - a) / np.linalg.norm(b - a); gg = math.atan2(d[0] - a[0], -(d[1] - a[1]))
for k in range(12):
    for t, s in ((.14, 0), (.86, math.pi)):
        if rng.random() < .55: q = a + (b - a) * (.075 + k * .075) + (d - a) * t; x, z = W([q])[0]; dtrilha(x, z) > 1.5 and poe(CARRO[rng.integers(6)], 'carro', x, z, gg + s, .52)
for q in cob: [ponto(k, 26, (1, .93, .82), .15) for k in q]
for q in quio: ponto(q, 60, (1, .8, .55), .15)
foco((lx - 1.6 * .856, ly + .3, lz - 1.6 * .517), (lx, ly + .35, lz), 60, (1, .95, .9), 100); foco((lx + 1.5 * .856, ly + .25, lz + 1.5 * .517), (lx, ly + .4, lz), 60, (1, .95, .9), 100)
for q in HOT['luz']: ponto(q, 22, (1, .74, .44), .06)
for q in HOT['up']: foco(q, q + np.array([0, 4., 0]) - HOT['v'] * .16, 70, (1, .6, .28), 70, .04)  # luz ambar de baixo para cima nas faixas, como na foto da noite
foco(HOT['frente'] + HOT['v'] * 5.5 + [0, 1.6, 0], HOT['frente'] + [0, HOT['h'] * .6, 0], 170, (1, .9, .78), 80, .3); foco(HOT['topo'] + HOT['v'] * .3 + [0, .1, 0], HOT['topo'] + [0, 1., 0] - HOT['v'] * .5, 26, (1, .6, .28), 90)
mpo, lp = ob.portico([ME, LA, PE], 1.95, .98, .6); zp = fz - .9; yp = float(min(H(fx - 1.95, zp), H(fx + 1.95, zp))) + .02; po = poe_obj('portico', mpo, None, (fx, yp, zp)); [ponto((fx + x, yp + 2., zp + .5), 14, (1, .6, .28), .3) for x in (-1.3, 0, 1.3)]
c0 = np.array([mx, my + (MO['pe'] + MO['anel'] + .12) * KM, mz])
for a, yy, f_, co_ in ((-1.2, 3.6, 105, (1, .9, .76)), (.4, 1.6, 20, (1, .88, .74)), (1.7, 3.2, 90, (.8, .88, 1))): foco(c0 + [math.sin(a) * 3.8, yy, math.cos(a) * 3.8], c0 + [0, 2.1, 0], f_ * 1.2, co_, 44, .25)
for a in (-1.3, -.65, 0, .65, 1.3): x, z = mx + math.sin(a) * 3.5, mz + math.cos(a) * 3.5; foco(np.array([x, float(H(x, z)) + .15, z]), (mx + math.sin(a) * 2, my + .5, mz + math.cos(a) * 2), 70, (1, .84, .68), 110)
if DIA: s = bpy.data.lights.new('sol', 'SUN'); s.energy = 4.6; s.color = (1, .95, .86); s.angle = math.radians(.6); o = poe_obj('sol', s); o.rotation_euler = (math.radians(46), 0, math.radians(38))
else: s = bpy.data.lights.new('lua', 'SUN'); s.energy = 1.0; s.color = (.62, .76, 1); s.angle = math.radians(2.5); o = poe_obj('lua', s); o.rotation_euler = (math.radians(44), 0, math.radians(-38))

# ================= parque: chafariz, alambrados, brinquedos, skate, bancos =================
fo, fz_ = W([MAPA['chafariz']['pos']])[0]; p = Peca(); n = 7000; u = R.uniform(0, 1, n); a = R.uniform(0, PI2, n); v0 = R.uniform(.75, 1.05, n); ab = R.uniform(.02, .13, n); t = u * 2; hh = 1.75 * v0 ** 2 * (t - t * t / 2) * 2; rr = ab * t * 1.9; q = np.stack([fo + np.cos(a) * rr, np.maximum(hh, .02), fz_ + np.sin(a) * rr], -1); V, F = esferas(q, R.uniform(.004, .012, n) * (1 + .5 * (u > .5)), 6, 4); p.poe(V, F); a = R.uniform(0, PI2, 700); r = R.uniform(.1, .75, 700) ** .8; V, F = esferas(np.stack([fo + np.cos(a) * r, a * 0 + .004, fz_ + np.sin(a) * r], -1), R.uniform(.006, .018, 700), 6, 4); p.poe(V, F)
p.objeto('chafariz', [material('jato', lambda n: n.mist(.6, n.no('ShaderNodeBsdfTransparent').outputs[0], n.soma(n.pbr((.85, .92, 1), .15), n.luz((.75, .88, 1), .0 if DIA else .5))))]); [ponto((fo + x, .12, fz_ + z), 34, (.7, .88, 1), .08) for x, z in ((.3, .2), (-.3, .2), (0, -.35))]
TLA = material('tela', lambda n: n.mist(.16, n.no('ShaderNodeBsdfTransparent').outputs[0], n.pbr((.55, .6, .58), .4, Metallic=.5)), nevoa=False); p = Peca()
def cerca(P, h, cor, base_=None):
    P = W(P)
    for a, b in zip(P, np.roll(P, -1, 0)):
        L = np.linalg.norm(b - a); n = max(1, int(L / .62)); q = a + (b - a) * np.linspace(0, 1, n + 1)[:, None]; y = H(q[:, 0], q[:, 1]); up = np.array([0, 1, 0]); G = np.stack([q[:, 0], y, q[:, 1]], -1)
        k = dtrilha(q[:, 0], q[:, 1]) > 1.0
        for i in range(n + 1):
            if k[i]: p.poe(*tubo([G[i], G[i] + up * h], .016, 5), 0, cor)
        for i in range(n):
            if k[i] and k[i + 1]:
                p.poe([G[i], G[i + 1], G[i + 1] + up * h, G[i] + up * h], np.array([[0, 1, 2, 3]]), 1); p.poe(*tubo([G[i] + up * h, G[i + 1] + up * h], .012, 5), 0, cor)
                if base_: p.poe([G[i] - up * .1, G[i + 1] - up * .1, G[i + 1] + up * .14, G[i] + up * .14], np.array([[0, 1, 2, 3]]), 0, base_)
AR = {a['nome']: a['contorno'] for a in MAPA['areas'] if a.get('contorno')}; ach = lambda t: next(v for k, v in AR.items() if t in k)
VD = (.1, .32, .24); cerca(ach('parquinho norte'), .5, VD, (.2, .45, .38)); cerca(ach('quadra 2'), .95, VD, (.5, .12, .07)); cerca(ach('campo de areia'), .8, VD, (.5, .12, .07)); cerca(ach('campo de futebol'), .8, VD, (.2, .45, .38)); cerca(ach('quadra azul'), .8, (.5, .5, .5)); cerca(ach('Quadra de basquete'), .7, (.5, .5, .5))
def meio(P): P = W(P); return P.mean(0), (P[1] - P[0]) / np.linalg.norm(P[1] - P[0]), P
for t in ('quadra 2', 'campo de areia', 'campo de futebol', 'quadra azul', 'Quadra de basquete'):  # traves
    c, u, P = meio(ach(t)); l = [(P[i] + P[(i + 1) % 4]) / 2 for i in range(4)]; i = 0 if np.linalg.norm(P[1] - P[0]) < np.linalg.norm(P[2] - P[1]) else 1
    for e in (l[i], l[i + 2]):
        q = e + (c - e) * .1; s = P[i + 1] - P[i]; s = s / np.linalg.norm(s) * (.36 if 'uadra' in t else .55); y = float(H(*q)); a, b = q - s, q + s; p.poe(*tubo([(a[0], y, a[1]), (a[0], y + .5, a[1]), (b[0], y + .5, b[1]), (b[0], y, b[1])], .02, 6), 0, (.85, .85, .83))
c, u, P = meio(ach('parquinho norte')); y = float(H(*c)); rb = np.random.default_rng(9)  # brinquedos coloridos
CO = [(.75, .08, .05), (.85, .55, .03), (.04, .2, .6), (.06, .42, .15), (.6, .1, .4)]
for k in range(13):
    q = c + u * rb.uniform(-3.2, 3.2) + np.array([-u[1], u[0]]) * rb.uniform(-1.5, 1.5); y = float(H(*q)); g = rb.uniform(0, 3); co = CO[k % 5]; c2 = CO[(k + 2) % 5]; f = np.array([math.sin(g), 0, math.cos(g)]); l = np.array([f[2], 0, -f[0]]); o = np.array([q[0], y, q[1]]); up = np.array([0, 1, 0])
    if k % 3 == 0:  # casinha com escorregador
        for a in (-.2, .2):
            for b in (-.2, .2): p.poe(*tubo([o + f * a + l * b, o + f * a + l * b + up * .95], .02, 6), 0, co)
        p.poe(*caixa(o + up * .5, (.44, .03, .44), g, .005), 0, c2); p.poe(*giro([(.36, .93), (.18, 1.1), (0, 1.2)], 4, o), 0, c2); V = np.stack([o + f * a + l * b + up * e for a, e in ((.2, .52), (.55, .28), (.9, .06), (1.05, .05)) for b in (-.1, .1)]); p.poe(V, np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]]), 0, co)
    elif k % 3 == 1:  # balanco
        for s in (-.4, .4): p.poe(*tubo([o + l * s - f * .2, o + l * s + up * .72, o + l * s + f * .2], .018, 6), 0, co)
        p.poe(*tubo([o - l * .4 + up * .72, o + l * .4 + up * .72], .018, 6), 0, co); [p.poe(*caixa(o + l * s + up * .2, (.13, .02, .07), g, .003), 0, c2) for s in (-.17, .17)]
    else: p.poe(*giro([(0, .1), (.34, .1), (.36, .14), (.3, .16), (0, .16)], 18, o), 0, co); p.poe(*tubo([o, o + up * .36], .025, 6), 0, c2)
c, u, P = meio(ach('Pista de Skate')); y = float(H(*c)); v = np.array([-u[1], u[0]]); CZ = (.5, .49, .46)  # rampas da pista de skate
for a, b, l, w, h, s in ((-2.2, 0, .8, 2.4, .5, 1), (2.2, .2, .8, 2.4, .5, -1), (0, 0, 1.1, .9, .28, 0), (.2, -1.6, .8, .6, .22, 0), (-.4, 1.5, 1.4, .2, .12, 0)):
    q = c + u * a + v * b; n = 9; t = np.linspace(0, 1, n)
    if dtrilha(*q) < 1.0 + max(l, w) / 2: continue
    pf = h * (1 - np.cos(t * math.pi / 2)) if s else h * np.minimum(1, np.minimum(t, 1 - t) * 4); xx = (t - .5) * l * (-s or 1); V = np.array([[q[0] + u[0] * x_ + v[0] * k, y + yy, q[1] + u[1] * x_ + v[1] * k] for x_, h_ in zip(xx, pf) for k in (-w / 2, w / 2) for yy in (h_, -.1)]); F = []
    for i in range(n - 1): o = i * 4; F += [[o, o + 2, o + 6, o + 4], [o, o + 4, o + 5, o + 1], [o + 2, o + 3, o + 7, o + 6]]
    F += [[0, 1, 3, 2], [(n - 1) * 4 + j for j in (0, 2, 3, 1)]]; p.poe(V, np.array(F), 0, CZ)
p.objeto('parque', [LI, TLA], False); BA = ob.banco([LI]); LI_ = Peca(); 
for s in np.arange(4, T['total'] - 4, 7.3):
    x, z, g = pela(s, -1.35)
    if ocupado(x, z) < 150 and livre([(x, float(H(x, z)), z)], .5, .4)[0]: poe(BA, 'banco', x, z, g + math.pi / 2, .8)
diz('parque')

# ================= vegetacao =================
MF = [FO, LI, FO]; COPA = (.06, .12, .026); ARV = [pl.arvore(1, MF, 3.0, 1.5, .34, .075, 150, COPA), pl.arvore(2, MF, 3.3, 1.75, .34, .08, 150, (.075, .135, .03)), pl.arvore(3, MF, 2.8, 1.35, .38, .07, 150, (.05, .105, .028)), pl.arvore(4, MF, 3.4, 1.3, .3, .075, 140, (.045, .095, .03))]; MOI = [pl.arvore(11 + i, MF, 1.5, .62, .36, .06, 100, c) for i, c in enumerate([(.05, .11, .025), (.07, .13, .03), (.04, .09, .03)])]; PAL = [pl.palmeira(i, MF, 3.0 + .4 * i) for i in range(2)]; ARA = [pl.araucaria(i, MF, 5.5 + i) for i in range(2)]; ARB = [pl.arbusto(1, MF, .4), pl.arbusto(2, MF, .36, (.8, .72, .7)), pl.arbusto(3, MF, .42, (.75, .06, .28))]; diz('moldes')
def sorteia(P, n):
    P = W(P); a, b = P.min(0), P.max(0); q = R.uniform(a, b, (n * 4, 2)); q = q[dentro(q[:, 0], q[:, 1], P)][:n]; return q[:, 0], q[:, 1]
def afasta(x, z, d):
    k = []; [k.append(i) for i in range(len(x)) if all((x[i] - x[j]) ** 2 + (z[i] - z[j]) ** 2 > d * d for j in k)]; return x[k], z[k]
x, z = sorteia(ach('mata do morro'), 3000); planta('mata', ARV, x, z, R.uniform(.6, 1.05, len(x)), .9, 3.2, filtra=False)
for i, (t, n, d) in enumerate((('mata a leste', 160, 1.4), ('arvoredo do parque', 40, 1.9), ('bosque do canto', 40, 2.1), ('rvores da R. Bar', 60, 2.0))): x, z = afasta(*sorteia(ach(t), n), d); planta(f'bosque{i}', ARV, x, z, R.uniform(.55, .85, len(x)), 1.0, 3.1, teto=130)
SUL = W(MAPA['pista_caminhada'][0]['pontos']); x, z = [], []  # fila de arvores dos dois lados da trilha e da pista de asfalto
for i in range(1500):
    s_ = R.uniform(-2, T['total'] - 4); l = R.choice([-1, 1]) * R.uniform(1.25, 2.7); q = pela(s_, l) if i % 3 else tuple(SUL[(j := R.integers(16, 20))] + (SUL[j + 1] - SUL[j]) * R.random() + R.normal(0, .9, 2)); x.append(q[0]); z.append(q[1])
x, z = np.array(x), np.array(z); k = (ocupado(x, z) < 85) & (dtrilha(x, z) > 1.15) & (dpoli(x, z, AGUA) > .15); x, z = afasta(x[k], z[k], 1.35); s = R.random(len(x)); k = s < .5; planta('fila', ARV, x[k], z[k], R.uniform(.42, .68, k.sum()), .9, 3.0, dmin=.7, teto=86); planta('fila2', MOI, x[~k], z[~k], R.uniform(.7, 1.15, (~k).sum()), .5, 1.5, teto=86)
x, z = W([(-3, 48), (-11, 25), (-37, 63), (-24, 25), (-9, 40), (-43, 34)]).T; planta('ponta', ARV, x, z, .5, .7, 3, teto=256); x, z = W([(-73, -22), (-66, -46), (-79, 22), (12, 84)]).T; planta('jeriva', PAL, x, z, R.uniform(.75, .95, 4), .5, 3.4, teto=256); x, z = W([(20, -150), (150, -160), (-190, 60)]).T; planta('araucaria', ARA, x, z, .9, 1.4, 6, teto=256)
n = 1500; x, z = R.uniform(-68, 68, n), R.uniform(-68, 68, n); k = piso(x, z)[:, 2] > 110; k &= ~((x > 2) & (x < 42) & (z > -6) & (z < 38)); planta('quintais', ARV + MOI, x[k], z[k], R.uniform(.4, .75, k.sum()), .8, 2.6, teto=100)
x, z = sorteia(ach('terreno vazio'), 26); planta('lote', MOI + ARB, x, z, R.uniform(.5, .9, len(x)), .6, 1.4)
cq = W(json.load(open(A + '/canteiro.json'))) if os.path.exists(A + '/canteiro.json') else np.zeros((0, 2)); cq = cq[np.hypot(*cq.T) < 60]; planta('canteiro', MOI, *cq.T, R.uniform(.6, .9, len(cq)), .4, 1.4, teto=256)
a = np.linspace(0, len(AGUA), 90, endpoint=False).astype(int); q = AGUA[a] + R.normal(0, .12, (90, 2)); planta('arbustos', ARB, *q.T, R.uniform(.45, .85, 90), .35, .6, rasa=.12, teto=85)
n = 900; an = R.uniform(0, PI2, n); r = R.uniform(74, 165, n); planta('longe', ARV, np.cos(an) * r, np.sin(an) * r, R.uniform(1., 1.7, n), 1., 3, filtra=False)
CAS = [ob.casa(i, [RB, TE2, VI], 2.4, 1.9, .95) for i in range(5)]; g38 = math.radians(38); a, b = np.meshgrid(np.arange(-150, 150, 4.6), np.arange(-150, 150, 5.4)); a, b = (a + R.normal(0, .5, a.shape)).ravel(), (b + R.normal(0, .5, a.shape)).ravel(); x, z = a * math.cos(g38) - b * math.sin(g38), a * math.sin(g38) + b * math.cos(g38); r = np.maximum(abs(x), abs(z)); k = (r > 40) & (r < 125) & (R.random(len(x)) < np.where(r > 72, .42, .5)); x, z = x[k], z[k]; r = r[k]
P0 = np.array([W(b['contorno']).mean(0) for b in MAPA['predios']]); k = np.array([np.hypot(*(P0 - (i, j)).T).min() > 3.0 for i, j in zip(x, z)]) & (r > 72) | ((ocupado(x, z) == 0) & (piso(x, z)[:, 2] > 150) & (r <= 72) & np.array([np.hypot(*(P0 - (i, j)).T).min() > 3.6 for i, j in zip(x, z)]))
x, z = x[k], z[k]; Q = np.stack([x, H(x, z) - .05, z], -1); gi = np.stack([x * 0, -g38 + R.integers(0, 4, len(x)) * math.pi / 2, x * 0], -1); espalha('cidade', CAS, Q, gi, R.uniform(.9, 1.25, len(x)), R.integers(0, 5, len(x))); diz('cidade', len(x))
p = Peca(); n = 420; an = R.uniform(0, PI2, n); r = R.uniform(60, 190, n); x, z = np.cos(an) * r, np.sin(an) * r; V, F = esferas(np.stack([x, H(x, z) + R.uniform(1.6, 2.6, n), z], -1), R.uniform(.06, .13, n), 6, 4); p.poe(V, F, 0, (1, .68, .36)); p.objeto('luzinhas', [LA])
if PERTO or NOME in ('hotel', 'foto01', 'letreiro'):
    GRA = [pl.capim(i, MF, .24, 190, h, c) for i, (h, c) in enumerate([(.06, (.085, .165, .034)), (.075, (.11, .19, .04)), (.055, (.075, .145, .038)), (.095, (.13, .19, .058))])]; c = np.array(CAM['alvo']); n = 60000; q = np.stack([R.uniform(-9, 9, n), R.uniform(-9, 9, n)], -1); f = c[[0, 2]] - CP[[0, 2]]; o = CP[[0, 2]] + f / np.linalg.norm(f) * 7; x, z = (q + o).T; k = piso(x, z)[:, 1] < 90; planta('grama', GRA, x[k], z[k], R.uniform(.75, 1.3, k.sum()), .1, filtra=False, dmin=.74, inclina=.08, rasa=.1, teto=256)
diz('pronto')
# ================= ceu, camera e imagem =================
w = bpy.data.worlds.new('ceu'); sc.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); n = Nos(w.node_tree); g = n.no('ShaderNodeTexCoord').outputs['Generated']; s = n.no('ShaderNodeSeparateXYZ', {0: g}); alt_ = n.conta('MAXIMUM', s.outputs[2], 0.)
cz = n.rampa(alt_, [(0, (.5, .27, .17)), (.022, (.36, .24, .2)), (.06, (.16, .17, .24)), (.13, (.055, .1, .2)), (.35, (.016, .038, .105)), (1, (.008, .02, .065))]); nu = n.no('ShaderNodeMapping', {0: g, 3: (1.2, 1.2, 5.)}).outputs[0]; nv = n.faixa(n.ruido(2.2, 8, nu, .6), .5, .78, 0, .5); cz = n.mix(nv, cz, n.mix(1., cz, (1.9, 1.75, 1.6), 'MULTIPLY'))
vo = n.no('ShaderNodeTexVoronoi', {'Vector': g, 'Scale': 190.}); es = n.conta('MULTIPLY', n.faixa(vo.outputs['Distance'], .1, .02), n.conta('POWER', n.no('ShaderNodeSeparateColor', {0: vo.outputs['Color']}).outputs[0], 7.)); es = n.conta('MULTIPLY', es, n.faixa(alt_, .04, .3)); n.no('ShaderNodeOutputWorld', {0: n.soma(n.no('ShaderNodeBackground', {0: cz, 1: .85}).outputs[0], n.no('ShaderNodeBackground', {0: (.8, .9, 1, 1), 1: n.conta('MULTIPLY', es, 2.2)}).outputs[0])})
if DIA:
    n.t.nodes.clear(); g = n.no('ShaderNodeTexCoord').outputs['Generated']; s = n.no('ShaderNodeSeparateXYZ', {0: g}); alt_ = n.conta('MAXIMUM', s.outputs[2], 0.); cz = n.rampa(alt_, [(0, (.62, .74, .86)), (.08, (.42, .6, .84)), (.3, (.17, .36, .72)), (1, (.07, .2, .55))]); nu = n.no('ShaderNodeMapping', {0: g, 3: (1.1, 1.1, 4.)}).outputs[0]; nv = n.conta('MULTIPLY', n.faixa(n.ruido(2.4, 9, nu, .62), .52, .72, 0, .9), n.faixa(alt_, .6, .1)); cz = n.mix(nv, cz, (.92, .93, .95)); n.no('ShaderNodeOutputWorld', {0: n.no('ShaderNodeBackground', {0: cz, 1: 1.05}).outputs[0]})
cd = bpy.data.cameras.new('cam'); co = poe_obj('cam', cd, None, CAM['pos']); import mathutils
d = np.array(CAM['alvo'], float) - CP; co.rotation_euler = mathutils.Vector((d[0], -d[2], d[1])).to_track_quat('-Z', 'Y').to_euler(); cd.sensor_fit = 'VERTICAL'; cd.angle = math.radians(CAM['fov']); cd.clip_end = 2000; sc.camera = co
r = sc.render; r.engine = 'CYCLES'; r.resolution_x = int(CAM['larg'] * ESC); r.resolution_y = int(CAM['alt'] * ESC); r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('FIOS', 3)); c = sc.cycles; c.device = 'CPU'; c.samples = AM; c.seed = 7; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.max_bounces = 3; c.diffuse_bounces = 1; c.glossy_bounces = 2; c.transmission_bounces = 2; c.sample_clamp_indirect = 3.; c.sample_clamp_direct = 30.; c.use_light_tree = True; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = .4
if os.environ.get('RECORTE'): r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = map(float, os.environ['RECORTE'].split(','))  # prova de um pedaco (fracoes; y de baixo para cima)
if os.environ.get('MASCARA'):  # mascara da agua: tudo preto, agua branca
    for m in bpy.data.materials:
        nt = m.node_tree; k = Nos(nt); nt.links.new(k.luz((1, 1, 1) if m.name == 'agua' else (0, 0, 0), 1.), next(q for q in nt.nodes if q.type == 'OUTPUT_MATERIAL').inputs[0]); m.cycles.emission_sampling = 'NONE'
    for q in [q for q in bpy.data.objects if q.type == 'LIGHT']: bpy.data.objects.remove(q)
    for q in w.node_tree.nodes:
        if q.type == 'BACKGROUND': q.inputs[1].default_value = 0; [w.node_tree.links.remove(e) for e in list(q.inputs[1].links)]
    c.samples = 8; c.use_denoising = False; sc.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'BW'; r.filepath = os.path.join(A, 'img', NOME + '-agua.png'); bpy.ops.render.render(write_still=True); sys.exit()
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = (.35 if DIA else CAM.get('exposicao', 1.12))
tmp = f'/tmp/cena-{NOME}-{os.getpid()}.exr'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = tmp; bpy.ops.render.render(write_still=True); diz('desenhou')
def borra(I, s):
    k = np.exp(-.5 * (np.arange(-int(3 * s), int(3 * s) + 1) / s) ** 2); k /= k.sum(); n = max(I.shape[0], I.shape[1]) + len(k); F = np.fft.rfft(k, n * 2); m = len(k) // 2
    for ax in (0, 1): I = np.moveaxis(I, ax, -1); I = np.fft.irfft(np.fft.rfft(I, n * 2) * F, n * 2)[..., m:m + I.shape[-1]]; I = np.moveaxis(I, -1, ax)
    return I
im = bpy.data.images.load(tmp); W, HH = im.size; px = np.empty(W * HH * 4, 'f'); im.pixels.foreach_get(px); px = px.reshape(HH, W, 4); np.save(tmp[:-4] + '.npy', px.astype('float16')) if os.environ.get('GUARDA') else None
c = px[..., :3]; b = np.minimum(np.maximum(c - .9, 0), 14.); k = HH / 2400; hal = (0 if DIA else 1) * .13 * borra(b, 5 * k) + .1 * borra(b, 18 * k) + .09 * borra(b, 60 * k); c = c + hal * [1, .82, .6]; yy, xx = np.mgrid[-1:1:HH * 1j, -1:1:W * 1j]; c = c * (1 - .16 * np.clip(xx ** 2 + yy ** 2 - .4, 0, 2)[..., None]); c = c * (1 + np.random.default_rng(1).normal(0, .018, c.shape[:2])[..., None]); px[..., :3] = np.maximum(c, 0)
o = bpy.data.images.new('f', W, HH, float_buffer=True); o.pixels.foreach_set(px.ravel()); r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 82; o.save_render(SAIDA or os.path.join(A, CAM['arquivo']), scene=sc); os.remove(tmp); diz('salvou')
