"""Cenario noturno do lago. Uso: python cena.py CAMERA [amostras=48] [escala=1.0] [saida.jpg]  (MASCARA=1 na frente desenha a mascara da agua)
Tudo em coordenadas do jogo; base.py converte para o Blender. Cada camera esconde so o que taparia a trilha NELA."""
import sys, os, json, time
A = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, A)
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from base import *; import plantas as pl, obras as ob
NOME = sys.argv[1] if len(sys.argv) > 1 else 'geral'; AM = int(sys.argv[2]) if len(sys.argv) > 2 else 48; ESC = float(sys.argv[3]) if len(sys.argv) > 3 else 1.
SAIDA = sys.argv[4] if len(sys.argv) > 4 else None; t0 = time.time(); diz = lambda *a: print(f'[{time.time()-t0:5.1f}s]', *a, flush=True)
T = json.load(open(A + '/traco.json')); CAM = next(c for c in json.load(open(A + '/cameras.json')) if c['nome'] == NOME); sc = bpy.context.scene
LIN = np.array(T['linha']); G = T['terreno']; HG = np.array(G['h']).reshape(G['nz'], G['nx']); BE = np.array(T['beira']); FIM = T['chegada']; MO = T['monumento']; LARG = T['larg']; AG = 0.

# ================= terreno =================
def beira(x, z):
    a = (np.arctan2(x, z) % PI2) / PI2 * 720; i = np.floor(a).astype(int) % 720; f = a - np.floor(a); return BE[i] * (1 - f) + BE[(i + 1) % 720] * f
PT = LIN[::3]
def dtrilha(x, z):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); s = x.shape; x, z = x.ravel(), z.ravel(); d = np.full(x.size, 99.); m = np.where((abs(x - 1.2) < 14) & (abs(z + 1) < 15))[0]
    for q in np.array_split(m, max(1, len(m) // 20000)): d[q] = np.sqrt(((x[q, None] - PT[:, 1]) ** 2 + (z[q, None] - PT[:, 3]) ** 2).min(1))
    d = np.minimum(d, np.hypot(x - FIM['x'], z - FIM['z']) - 1.0); return d.reshape(s)
def onda(x, z, e, s=0):
    return (np.sin(x * e + 1.3 * np.sin(z * e * .7 + s) + s) * np.cos(z * e * 1.1 + 1.1 * np.sin(x * e * .6 + s * 2)) + .5 * np.sin(x * e * 2.3 + s * 3 + z * e * 1.7) * np.cos(z * e * 2.1 - x * e)) / 1.5
def H(x, z, d=None):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); i = np.clip((x - G['x0']) / G['d'], 0, G['nx'] - 1.001); j = np.clip((z - G['z0']) / G['d'], 0, G['nz'] - 1.001); a, b = i.astype(int), j.astype(int); f, g = i - a, j - b
    h = (HG[b, a] * (1 - f) + HG[b, a + 1] * f) * (1 - g) + (HG[b + 1, a] * (1 - f) + HG[b + 1, a + 1] * f) * g; d = dtrilha(x, z) if d is None else d
    r = np.hypot(x, z); be = beira(x, z) + .05 * onda(x, z, 3.1); h = np.where(r < be + .02, -.75 * suave(0, 1.6, be - r) - .03, np.maximum(h, .035))
    h = h + .14 * suave(1.0, .72, d) * (r > be) + .05 * onda(x, z, .9, 2) * suave(.9, 2.2, d) * suave(0, .8, r - be) + .015 * onda(x, z, 4.3, 1) * suave(.8, 1.2, d) * suave(0, .5, r - be)
    k = (d < 1.3) & (np.hypot(x - FIM['x'], z - FIM['z']) > 2.2)  # o chao nunca sobe por cima da pedra
    if k.any():
        a, b = x[k], z[k]; yt = np.concatenate([PT[((u[:, None] - PT[:, 1]) ** 2 + (v[:, None] - PT[:, 3]) ** 2).argmin(1), 2] for u, v in zip(np.array_split(a, len(a) // 20000 + 1), np.array_split(b, len(b) // 20000 + 1))]); h = np.array(h); h[k] = np.minimum(h[k], yt + .13 + .5 * suave(.8, 1.3, d[k]))
    q = np.hypot(x - MO['x'], z - MO['z']); h = h + (MO['y'] - h) * suave(5.6, 3.05, q)
    R_ = np.hypot(x, z + 10); dz = -z + abs(x) * .05; h = h + 5 * suave(23.4, 31, dz) + .13 * np.clip(dz - 23, 0, 60); mor = 9 * suave(95, 190, R_) + 9 * suave(150, 360, R_); h = h + mor * (.75 + .4 * onda(x, z, .021, 4) + .16 * onda(x, z, .07, 1)); return h
def eixo(a, b, fino, ate, cresce=1.09):
    v = list(np.arange(a, b, fino)); e = fino; hi = b
    while hi < ate: v.append(hi); e *= cresce; hi += e
    lo, e = a, fino
    while lo > -ate: e *= cresce; lo -= e; v.insert(0, lo)
    return np.array(v)
xs = eixo(-13, 15.5, .11, 420, 1.05); zs = eixo(-22, 14, .11, 420, 1.035); X, Z = np.meshgrid(xs, zs, indexing='ij'); D = dtrilha(X, Z); Y = H(X, Z, D); rr = np.hypot(X, Z); be = beira(X, Z)
umido = suave(.42, .05, rr - be) * (rr > be - .3); RUAS = [(-19.2, .075, 0), (-24.8, .06, 1.2), (-30.4, .05, 2.1), (-36.2, .055, .4), (-42.2, .045, 3.), (-48.5, .05, 1.), (-55.5, .04, 2.), (-62.5, .045, .6), (-70., .04, 1.6)]; NR = len(RUAS)
rua_z = lambda k, x: RUAS[k][0] + 1.1 * np.sin(x * RUAS[k][1] + RUAS[k][2]) - .0015 * x * x
rua = np.max([suave(.95, .75, abs(Z - rua_z(k, X))) for k in range(NR)], 0); 
for xv in (-15., 13.5): rua = np.maximum(rua, suave(.85, .65, abs(X - xv - 1.2 * np.sin(Z * .2))) * (Z < -17))
rua *= (abs(X) < 60); pisado = suave(.88, .73, D)
def m_terra(n):
    c = n.cor(); s = n.no('ShaderNodeSeparateColor', {0: c}); a, b = n.ruido(.35, 5), n.ruido(3.2, 6); g = n.mix(n.faixa(a, .35, .65), (.038, .084, .018), (.07, .122, .028)); g = n.mix(n.faixa(b, .35, .75, 0, .6), g, (.092, .128, .04)); g = n.mix(n.faixa(n.ruido(38, 3), .3, .65, 0, .75), g, (.012, .028, .007)); g = n.mix(n.faixa(n.ruido(95, 2), .45, .7, 0, .5), g, (.09, .14, .035))
    te = n.mix(n.ruido(14, 6), (.05, .03, .018), (.13, .078, .045)); asf = n.mix(n.ruido(30, 5), (.035, .036, .04), (.075, .073, .072)); q = n.conta('ADD', n.conta('MULTIPLY', n.conta('SUBTRACT', n.ruido(7, 5), .5), .9), s.outputs[0]); f = n.faixa(q, .3, .75)
    c = n.mix(f, g, te); c = n.mix(s.outputs[1], c, asf); mata = n.mix(n.ruido(.12, 9, None, .7), (.006, .016, .01), (.03, .052, .022)); c = n.mix(s.outputs[2], c, mata); b = n.bump(n.ruido(60, 5), .8, .03, n.bump(n.ruido(2.5, 5), .35, .1)); return n.pbr(c, n.faixa(f, 0, 1, .85, .42), Normal=b, **{'Specular IOR Level': .3})
p = Peca(); p.poe(np.stack([X, Y, Z], -1).reshape(-1, 3), [grade(len(xs), len(zs))[:, ::-1]], 0, np.stack([np.maximum(umido, pisado * .75), rua, suave(62, 80, np.hypot(X, Z + 10))], -1).reshape(-1, 3)); p.objeto('terreno', [material('terra', m_terra)]); diz('terreno', X.size)

# ================= materiais =================
def m_folha(n):
    c = n.mix(n.conta('MULTIPLY', n.sorte(), .55), n.cor(), n.mix(1., n.cor(), (1.5, 1.15, .75), 'MULTIPLY')); t = n.no('ShaderNodeBsdfTranslucent', {0: n.mix(1., c, (1.5, 1.6, .7), 'MULTIPLY')}).outputs[0]; return n.mist(.3, n.pbr(c, .42, **{'Specular IOR Level': .35}), t)
def m_pedra(n):
    b = n.ruido(26, 6); c = n.mix(1., n.cor(), n.mix(n.faixa(b, .3, .7), (.72, .7, .68), (1.2, 1.18, 1.14)), 'MULTIPLY'); m = n.ruido(.9, 4); c = n.mix(n.faixa(m, .45, .68, 0, .45), c, n.mix(1., c, (.6, .57, .55), 'MULTIPLY')); return n.pbr(c, n.faixa(m, .42, .66, .62, .24), Normal=n.bump(n.ruido(70, 5), .28, .006), **{'Specular IOR Level': .5})
def m_liso(n): return n.pbr(n.mix(1., n.cor(), n.mix(n.ruido(9, 6), (.75, .74, .72), (1.12, 1.12, 1.1)), 'MULTIPLY'), .5, Normal=n.bump(n.ruido(45, 4), .12, .005))
def m_reboco(n):
    pal = n.no('ShaderNodeAttribute', attribute_name='tom', attribute_type='INSTANCER').outputs['Color']; c = n.mix(1., n.cor(), pal, 'MULTIPLY'); suj = n.ruido(1.7, 7, n.obj()); return n.pbr(n.mix(n.faixa(suj, .42, .75, 0, .55), c, n.mix(1., c, (.45, .42, .38), 'MULTIPLY')), .82, Normal=n.bump(n.ruido(40, 5, n.obj()), .2, .01))
def m_telha(n): v = n.sorte(); c = n.mix(1., n.cor(), n.rampa(v, [(0, (.36, .42, .5)), (.3, (.62, .5, .44)), (.65, (1.05, .85, .7)), (1, (.8, .95, 1.1))]), 'MULTIPLY'); return n.pbr(n.mix(n.faixa(n.ruido(2.4, 7), .48, .75, 0, .7), c, (.05, .045, .038)), .72, Normal=n.bump(n.ruido(50, 4), .3, .01))
FO, PE, LI, RE, TE = material('folha', m_folha), material('pedra', m_pedra), material('liso', m_liso), material('reboco', m_reboco), material('telha', m_telha)
VI = material('vidro', lambda n: n.soma(n.luz(n.cor(), 6.5), n.pbr((.01, .012, .016), .08)), 'NONE'); GL = material('globo', lambda n: n.luz((1, .7, .38), 11.), 'NONE'); LA = material('lampada', lambda n: n.luz(n.cor(), 13.), 'NONE')
FE = material('ferro', lambda n: n.pbr(n.cor(), .38, Metallic=.6)); ME = material('metal', lambda n: n.pbr(n.mix(1., n.cor(), n.mix(n.ruido(12, 5), (.6, .6, .6), (1.1, 1.1, 1.1)), 'MULTIPLY'), .34, Metallic=.75)); BR = material('casco', lambda n: n.pbr(n.mix(n.faixa(n.ruido(3, 5), .5, .8, 0, .25), (.82, .82, .8), (.5, .5, .46)), .22, **{'Coat Weight': .5}))
CR = material('cristo', lambda n: n.pbr(n.mix(n.faixa(n.ruido(4, 8), .4, .8, 0, .45), (.62, .61, .58), (.36, .345, .31)), .75, Normal=n.bump(n.ruido(60, 5), .2, .008)))
def m_agua(n):
    q = n.no('ShaderNodeMapping', {0: n.pos(), 3: (1., 1.7, 1.)}).outputs[0]; h = n.conta('ADD', n.conta('MULTIPLY', n.ruido(1.5, 3, q), 1.), n.conta('ADD', n.conta('MULTIPLY', n.ruido(5.2, 3, q), .34), n.conta('MULTIPLY', n.ruido(17, 2, q), .07))); return n.pbr(n.mix(n.ruido(.4, 3), (.003, .014, .022), (.008, .028, .034)), .045, IOR=1.45, Normal=n.bump(h, .32, .075), **{'Specular IOR Level': .62})
a = np.linspace(0, PI2, 180, endpoint=False); rb = beira(np.sin(a), np.cos(a)) + .3; q = np.linspace(0, 1, 30); p = Peca(); p.poe(np.stack([np.outer(np.sin(a) * rb, q), np.full((180, 30), AG), np.outer(np.cos(a) * rb, q)], -1).reshape(-1, 3), [grade(180, 30, True)]); p.objeto('agua', [material('agua', m_agua)])

# ================= trilha de pedra =================
OCT = np.array([(1, .72), (.8, 1), (-.8, 1), (-1, .72), (-1, -.72), (-.8, -1), (.8, -1), (1, -.72)], float)
def na_trilha(s, l, h):
    f = lambda k: np.interp(s, LIN[:, 0], LIN[:, k]); return np.stack([f(1) + f(5) * l, f(2) + h, f(3) - f(4) * l], -1)
def pedras(p, mapa, u, v, a, b, cor, alt=.0, fundo=.09, gira=.05, sobe=.006, mat=0):
    """N pedras almofadadas; mapa(u, v, h) leva ao mundo"""
    n = len(u); g = R.normal(0, gira, n); c, s = np.cos(g)[:, None], np.sin(g)[:, None]; ex, ey = OCT[None, :, 0] * a[:, None], OCT[None, :, 1] * b[:, None]; ex = ex * (1 + R.normal(0, .05, ex.shape)); ey = ey * (1 + R.normal(0, .05, ey.shape)); px, py = ex * c - ey * s, ex * s + ey * c; hh = R.normal(0, sobe, n)[:, None]; tx, ty = R.normal(0, .035, (2, n, 1)); V = []
    for e, h in ((1, -fundo), (1, -.014), (.93, -.004), (.8, 0)): V.append(mapa(u[:, None] + px * e, v[:, None] + py * e, alt + h + hh + (px * tx + py * ty) * (h > -.05)))
    V.append(mapa(u[:, None], v[:, None], alt + hh + .001)); V = np.concatenate(V, 1); i = np.arange(8); k = (i + 1) % 8; o = np.arange(n)[:, None, None] * 33
    F = [(np.concatenate([np.stack([i + r * 8, k + r * 8, k + r * 8 + 8, i + r * 8 + 8], -1) for r in range(3)])[None] + o).reshape(-1, 4), (np.stack([i + 24, k + 24, i * 0 + 32], -1)[None] + o).reshape(-1, 3)]; p.poe(V.reshape(-1, 3), F, mat, np.repeat(cor, 33, 0))
def tons(n):
    c = np.array([(.36, .345, .325), (.3, .29, .285), (.42, .39, .35), (.33, .28, .24), (.25, .25, .26), (.46, .44, .41)])[R.choice(6, n, p=[.3, .22, .18, .1, .1, .1])]; return c * R.uniform(.82, 1.15, (n, 1))
S0, S1 = -T['saida'], T['total'] - T['raioMirante'] + .12; p = Peca(); u, v, a, b = [], [], [], []; s = S0
while s < S1:
    pas = R.uniform(.082, .1); w = np.clip(R.normal(.135, .018, 14), .09, .18); w = w[:np.searchsorted(np.cumsum(w), 1.2) + 1]; w *= 1.215 / w.sum(); c = np.cumsum(w) - w / 2 - .6075; u += [s + pas / 2 + .012 * np.sin(c * 4 + s)]; v += [c]; a += [np.full(len(w), pas / 2 - .0055)]; b += [w / 2 - .0055]; s += pas
u, v, a, b = map(np.concatenate, (u, v, a, b)); pedras(p, na_trilha, u, v, a, b, tons(len(u)), .2); diz('pedras', len(u))
for l in (-.665, .665):  # guias
    s = np.arange(S0, S1, .34); m = len(s); pedras(p, na_trilha, s + .17, np.full(m, l), np.full(m, .164), np.full(m, .052), np.tile([.5, .48, .45], (m, 1)) * R.uniform(.8, 1.1, (m, 1)), .235, .3, .006, .003)
q0 = LIN[0]; sai = lambda u, v, h: np.stack([q0[1] + (-q0[4] * np.cos(u / rad) + q0[5] * np.sin(u / rad)) * v, q0[2] + h * np.ones_like(u), q0[3] + (-q0[5] * np.cos(u / rad) - q0[4] * np.sin(u / rad)) * v], -1)  # cabeceira redonda da saida
for i, r in enumerate(np.arange(.06, .6, .112)): n = max(1, int(math.pi * r / .125)); rad = r; co = tons(n); pedras(p, sai, ((np.arange(n) + .5) / n - .5) * math.pi * r, np.full(n, r), np.full(n, math.pi * r / n / 2 - .005), np.full(n, .051), co, .2)
rad = .665; n = 7; pedras(p, sai, ((np.arange(n) + .5) / n - .5) * math.pi * rad, np.full(n, rad), np.full(n, math.pi * rad / n / 2 - .003), np.full(n, .052), np.tile([.5, .48, .45], (n, 1)) * R.uniform(.85, 1.1, (n, 1)), .235, .3, .004, .003); p.poe(*giro([(0, .168), (.68, .168), (.7, -.3)], 48, (q0[1], q0[2], q0[3])), 0, (.13, .105, .08)); ss = np.arange(S0 - .02, S1 + .1, .1); ll = np.linspace(-.66, .66, 5); p.poe(na_trilha(*np.meshgrid(ss, ll, indexing='ij'), np.full((len(ss), 5), .178)).reshape(-1, 3), [grade(len(ss), 5)[:, ::-1]], 0, (.13, .105, .08))
fx, fy, fz = FIM['x'], FIM['topo'], FIM['z']; polar = lambda u, v, h: np.stack([fx + np.sin(u / np.maximum(rad, .1)) * v, fy + h * np.ones_like(u), fz + np.cos(u / np.maximum(rad, .1)) * v], -1)  # praca redonda da chegada
rad = 0
for i, r in enumerate(np.arange(.1, 1.5, .115)):
    n = max(5, int(PI2 * r / .125)); rad = r; k = np.arange(n) / n * PI2 * r + i * .05; co = tons(n) * (np.array([1.35, 1.3, 1.2]) if i % 5 == 4 or i < 2 else 1); pedras(p, polar, k, np.full(n, r), np.full(n, PI2 * r / n / 2 - .005), np.full(n, .052), co, 0)
rad = 1.6; n = 34; pedras(p, polar, np.arange(n) / n * PI2 * rad, np.full(n, rad), np.full(n, PI2 * rad / n / 2 - .004), np.full(n, .075), np.tile([.55, .52, .47], (n, 1)), .015, .5, 0, .002); p.poe(*giro([(0, -.02), (1.6, -.02), (1.62, -.5)], 64, (fx, fy, fz)), 0, (.14, .11, .085)); p.objeto('trilha', [PE])
p = Peca(); a = R.uniform(0, PI2, 520); r = beira(np.sin(a), np.cos(a)) + R.normal(.03, .07, 520); V, F = esfera((0, 0, 0), 1, 12, 8)  # pedras da margem
for x, z in zip(np.sin(a) * r, np.cos(a) * r):
    e = R.gamma(3, .021) + .025; w = V * (1 + .16 * np.sin(V @ R.normal(0, 2.2, 3) + R.uniform(0, 6))[:, None] + .08 * np.sin(V @ R.normal(0, 5, 3))[:, None]) * [e * R.uniform(.8, 1.5), e * .72, e]; g = R.uniform(0, PI2); w = np.stack([w[:, 0] * np.cos(g) + w[:, 2] * np.sin(g), w[:, 1], -w[:, 0] * np.sin(g) + w[:, 2] * np.cos(g)], -1); p.poe(w + [x, .015, z], F, 0, np.array([.17, .16, .15]) * R.uniform(.6, 1.5))
p.objeto('margem', [PE])

# ================= monumento =================
mx, my, mz = MO['x'], MO['y'], MO['z']; p = Peca(); verm = (.42, .055, .04)
p.poe(*giro([(3.02, -.5), (3.02, .02), (2.98, .12), (2.9, .16), (2.86, .22), (2.26, .84), (2.2, .86)], 128, (mx, my, mz)), 0, verm); p.poe(*giro([(2.2, .84), (2.34, .85), (2.36, .88), (2.36, .95), (2.33, .98), (2.12, .99), (2.1, 1.0), (2.1, 1.08), (2.07, 1.1), (1.86, 1.11), (1.84, 1.13), (1.84, 1.19), (1.8, 1.21), (0, 1.23)], 128, (mx, my, mz)), 0, (.075, .068, .065)); p.poe(*giro([(.95, 1.2), (.9, 1.25), (.6, 1.36), (.42, 1.44), (.3, 1.47), (0, 1.47)], 48, (mx, my, mz)), 0, (.7, .68, .64))
for i in range(8):  # engrenagens douradas na parede inclinada
    n = 22 * 8; a = np.arange(n) / n * PI2; f = (np.arange(n) % 8); r = .335 + .06 * suave(0, 1, np.interp(f, [0, 1, 2, 3, 4, 5, 6, 7], [0, .1, 1, 1, 1, .9, 0, 0])); az = i / 8 * PI2 + .3; N = np.array([.62, .6]) / np.hypot(.62, .6); rd = np.array([math.sin(az), 0, math.cos(az)]); no = rd * N[0] + np.array([0, N[1], 0]); la = np.array([math.cos(az), 0, -math.sin(az)]); up = np.cross(no, la); up *= np.sign(up[1]); c = np.array([mx, my + .53, mz]) + rd * 2.56
    V = np.concatenate([c + (la * np.cos(a)[:, None] + up * np.sin(a)[:, None]) * (r * e)[:, None] + no * h for e, h in ((1, 0), (1, .05), (.95, .065), (.62, .065), (.58, .045), (.24, .045), (.2, .07), (.001, .075))]).reshape(8, n, 3).transpose(1, 0, 2).reshape(-1, 3); p.poe(V, [grade(n, 8, True)], 1, (.9, .66, .24))
p.objeto('base', [LI, ME]); p = Peca(); ce = np.array([mx, my + MO['pe'] + MO['anel'] + .12, mz])
for g, R1 in ((.5, MO['anel']), (.5 + math.pi / 2, MO['anel'] - .012)):  # aneis de concreto
    n = 120; a = np.arange(n) / n * PI2; pf = [(R1 - .3, -.2), (R1 - .28, -.225), (R1 - .02, -.225), (R1, -.2), (R1, .2), (R1 - .02, .225), (R1 - .28, .225), (R1 - .3, .2)]; k = len(pf); d = np.array([math.cos(g), 0, math.sin(g)]); e = np.array([-math.sin(g), 0, math.cos(g)])
    V = np.stack([ce + (d * np.cos(a)[:, None] + np.array([0, 1, 0]) * np.sin(a)[:, None]) * r + e * w for r, w in pf], 1).reshape(-1, 3); j = np.repeat(np.where(np.arange(n) % 5 == 0, .6, 1.) * R.uniform(.9, 1.08, n), k)[:, None]; i, q = np.meshgrid(np.arange(n), np.arange(k), indexing='ij'); p.poe(V, np.stack([i * k + q, (i + 1) % n * k + q, (i + 1) % n * k + (q + 1) % k, i * k + (q + 1) % k], -1).reshape(-1, 4), 0, np.array([.27, .165, .115]) * j)
p.objeto('aneis', [LI]); c = ob.cristo(CR, MO['corpo']); c.location = (mx, -mz, ce[1] + MO['anel'] - .04); p = Peca(); dr = np.array([fx - mx, fz - mz]); dr /= np.linalg.norm(dr); azc = math.atan2(dr[0], dr[1])
for r in (4.15, 5.15):  # muretas brancas e escada
    m = int(PI2 * r / .3)
    for i in range(m):
        a = i / m * PI2
        if abs((a - azc + math.pi) % PI2 - math.pi) * r < .62: continue
        x, z = mx + math.sin(a) * r, mz + math.cos(a) * r; y = float(H(x, z)); p.poe(*caixa((x, y - .3, z), (.31, .44, .1), a, .012), 0, (.74, .73, .7)); p.poe(*caixa((x, y + .13, z), (.33, .045, .15), a, .012), 0, (.78, .77, .74))
for i in range(11): r = 5.1 - i * .195; p.poe(*caixa((mx + dr[0] * r, float(H(mx + dr[0] * r, mz + dr[1] * r)) - .3, mz + dr[1] * r), (1.05, .34, .27), azc, .012), 0, (.5, .48, .45))
p.objeto('mureta', [LI]); diz('monumento')

# ================= camera e filtro do que tapa a trilha =================
CP = np.array(CAM['pos']); m = (LIN[:, 0] >= CAM.get('s0', -9) - 3) & (LIN[:, 0] <= CAM.get('s1', 999) + 3); q = LIN[m][::3]; ALVO = np.concatenate([np.stack([q[:, 1] + q[:, 5] * l, q[:, 2] + h, q[:, 3] - q[:, 4] * l], -1) for l, h in ((0, 1.15), (-.7, .2), (.7, .2))] + [np.array([[fx, fy + h, fz]]) for h in (.1, 1.2)])
ALVO0 = np.stack([q[:, 1], q[:, 2] + 1.15, q[:, 3]], -1); ALVO0 = np.concatenate([ALVO0, ALVO0 - [0, 1.0, 0]])
def livre(P, raio, alto, ALVO=ALVO):
    """True para o que nao fica entre a camera e a trilha"""
    P = np.asarray(P, float).reshape(-1, 3); raio, alto = np.broadcast_to(raio, len(P)), np.broadcast_to(alto, len(P)); ok = np.ones(len(P), bool); d = ALVO - CP; L2 = d[:, 0] ** 2 + d[:, 2] ** 2; L = np.sqrt(L2)
    for i, (x, y, z) in enumerate(P):
        w = np.clip(((x - CP[0]) * d[:, 0] + (z - CP[2]) * d[:, 2]) / L2, 0, 1); di = np.hypot(CP[0] + w * d[:, 0] - x, CP[2] + w * d[:, 2] - z); w2 = np.minimum(1, w + raio[i] / L); ok[i] = not np.any((di < raio[i] + .3 * w) & (CP[1] + w2 * d[:, 1] < y + alto[i]) & (w < 1)) and math.dist((x, y + alto[i] / 2, z), CP) > raio[i] + 1.2
    return ok
def planta(nome, moldes, x, z, esc, raio=0., alto=0., dmin=0., inclina=0., filtra=True, rasa=0.):
    x, z = np.asarray(x, float), np.asarray(z, float); esc = np.broadcast_to(esc, x.shape); d = dtrilha(x, z); ok = (d > dmin + raio * esc) & (np.hypot(x, z) > beira(x, z) + rasa); ok &= (np.hypot(x - mx, z - mz) > 3.2); P = np.stack([x, H(x, z, d) - .01, z], -1)
    if filtra: ok[ok] = livre(P[ok], raio * esc[ok], alto * esc[ok])
    m = len(x); n = ok.sum(); gir = np.stack([R.normal(0, inclina, m), R.uniform(0, PI2, m), R.normal(0, inclina, m)], -1); ql = R.integers(0, len(moldes), m)  # sorteia antes de filtrar: a cena e a mesma em todas as cameras
    espalha(nome, moldes, P[ok], gir[ok], esc[ok], ql[ok]); diz(nome, n, 'de', len(x)); return P[ok]

# ================= luzes =================
def ponto(P, w, cor=(1, .62, .3), r=.1):
    l = bpy.data.lights.new('l', 'POINT'); l.energy = w; l.color = cor; l.shadow_soft_size = r; return poe_obj('luz', l, None, P)
def foco(P, alvo, w, cor, ang=50, r=.12):
    l = bpy.data.lights.new('f', 'SPOT'); l.energy = w; l.color = cor; l.spot_size = math.radians(ang); l.spot_blend = .6; l.shadow_soft_size = r; o = poe_obj('foco', l, None, P); d = np.array(alvo, float) - P
    import mathutils; o.rotation_euler = mathutils.Vector((d[0], -d[2], d[1])).to_track_quat('-Z', 'Y').to_euler(); return o
mp, glo = ob.poste([FE, GL]); PO = [(q['x'], q['y'], q['z'], q['ry']) for q in T['postes']]
for x, z, g in [(12.9, 3.6, .3), (13.1, -3.4, 0), (11.4, -9.3, .8), (7.9, 10.6, .9), (2.2, 12.1, 1.5), (-4.6, 11.7, 1.2), (-9.7, 5.4, .4), (2.6, -12.7, .6), (-5.4, -10.6, 1)]: PO.append((x, float(H(x, z)), z, g))
topos = []; some = []
for x, y, z, g in PO:
    o = poe_obj('poste', mp, None, (x, y, z)); o.rotation_euler[2] = g; o.hide_render = not livre([(x, y, z)], .3, 2.4, ALVO0)[0] or (NOME[:5] == 'perto' and math.hypot(x - CP[0], z - CP[2]) < 4.7); topos.append((x, y + 2.2, z)); some.append(o.hide_render)
    if o.hide_render: o.hide_render = False; o.visible_camera = False; o.visible_shadow = False
    ponto((x, y + 2.27, z), 210, r=.16)
p = Peca(); LB = []; cor_f = np.array([(1, .62, .25), (1, .3, .12), (1, .8, .5), (.4, .7, 1), (.45, 1, .5)])  # cordoes de luz entre postes proximos do lago
ordem = sorted(range(len(T['postes'])), key=lambda i: i)
for i, j in zip(ordem[:-1], ordem[1:]):
    a, b = np.array(topos[i]), np.array(topos[j]); L = np.linalg.norm(a - b)
    if L > 7.5 or (NOME[:5] == 'perto' and (some[i] or some[j])): continue
    u = np.linspace(0, 1, int(L / .05)); P = a + (b - a) * u[:, None] - np.array([0, 1, 0]) * (4 * u * (1 - u) * .085 * L)[:, None]; q = P[::6][1:-1]
    if (~livre(q - [0, .06, 0], .03, .1, ALVO0)).mean() > .02: continue
    p.poe(*tubo(P[::3], .006, 5), 0, (.01, .01, .01)); V, F = esferas(q - [0, .045, 0], .024, 8, 6); p.poe(V, F, 1, (1, .66, .3)); ponto((a + b) / 2 - np.array([0, .7, 0]), 30, r=.5)
p.poe(*esferas(np.stack([(x := R.uniform(-110, 110, 170)), H(x, (z := R.uniform(-170, -64, 170))) + R.uniform(1.5, 3.2, 170), z], -1), R.uniform(.07, .16, 170), 6, 4), 1, (1, .6, .26))  # luzes do interior, ao longe
if p.n: p.objeto('cordao', [FE, LA])
mpo, lp = ob.portico([ME, LA, PE], 1.95, .98, .6); zp = fz - 1.25; yp = float(min(H(fx - 1.95, zp), H(fx + 1.95, zp))) + .02; o = poe_obj('portico', mpo, None, (fx, yp, zp)); 
for x in (-1.3, 0, 1.3): ponto((fx + x, yp + 2.0, zp + .5), 14, (1, .6, .28), .3)
c0 = np.array([mx, ce[1], mz])
for a, yy, f_, co_ in ((-1.5, 4.3, 105, (1, .9, .76)), (.4, 1.6, 9, (1, .88, .74)), (1.9, 3.4, 80, (.7, .82, 1))): foco(c0 + [math.sin(a) * 4.2, yy, math.cos(a) * 4.2], c0 + [0, 2.6, 0], f_, co_, 40, .25)
for a in (-1.0, .75): foco(c0 + [math.sin(a) * 1.9, -1.45, math.cos(a) * 1.9], c0 + [0, -.3, 0], 34 if a < 0 else 14, (1, .78, .54), 80)
for a in (-1.3, -.65, 0, .65, 1.3): x, z = mx + math.sin(a) * 4.4, mz + math.cos(a) * 4.4; foco(np.array([x, float(H(x, z)) + .15, z]), (mx + math.sin(a) * 2.5, my + .5, mz + math.cos(a) * 2.5), 95, (1, .84, .68), 110)
ponto((-3.5, 6.5, 16.), 210, (1, .8, .56), 1.2); ponto((6., 6.5, 15.5), 210, (1, .8, .56), 1.2)  # claridade suave no gramado da frente
ponto((9.8, 7.5, 2.5), 150, (1, .8, .56), .9); ponto((10.6, 8., -4.), 110, (1, .8, .56), .9)
lua = bpy.data.lights.new('lua', 'SUN'); lua.energy = .85; lua.color = (.62, .76, 1); lua.angle = math.radians(2.5); o = poe_obj('lua', lua); o.rotation_euler = (math.radians(48), math.radians(-8), math.radians(-38))

# ================= vegetacao =================
MF = [FO, LI, material('fruta', lambda n: n.pbr(n.cor(), .35, **{'Subsurface Weight': .1}))]; perto = NOME != 'geral'
ARV = [pl.arvore(1, MF), pl.arvore(2, MF, 4.2, 1.45, .36, .08, 150, (.045, .1, .03)), pl.arvore(3, MF, 3.1, 1.25, .42, .07, 150, (.075, .125, .025)), pl.arvore(4, MF, 3.8, 1.1, .33, .075, 140, (.05, .1, .04))]; LAR = [pl.arvore(11 + i, MF, 1.75, .66, .32, .062, 105, (.045, .115, .025), 55) for i in range(3)]; ARA = [pl.araucaria(i, MF, 8.5 + i) for i in range(2)]; PAL = [pl.palmeira(i, MF, 3.0 + .5 * i) for i in range(3)]
AZ = [pl.arbusto(1, MF, .36, (.75, .06, .28)), pl.arbusto(2, MF, .4, (.8, .16, .4)), pl.arbusto(3, MF, .36, (.8, .72, .7)), pl.arbusto(4, MF, .4)]; CA = [pl.canteiro(i, MF, c) for i, c in enumerate([(.85, .3, .03), (.85, .8, .72), (.85, .6, .04), (.6, .08, .4), (.75, .05, .05)])]; diz('moldes')
PALM = [(-10.6, 1.2), (13.6, .6), (-10.2, 8.6), (11.2, 9.2), (1.7, -13.6), (9.2, -13.4), (-9.6, -6.6), (13.3, -7.4), (.6, -4.4 - 6.6)]; planta('palmeiras', PAL, *np.array(PALM).T, R.uniform(.9, 1.15, len(PALM)), 1.1, 3.6, 0, .03)
L = np.array([(-3.2, -11.2), (-6.4, -11.4), (-9, -9.6), (.2, -12.6), (8.9, .8), (8.6, -2.8), (7.7, 3.7), (6.9, -8.9 + .6), (4.2, -9.6), (12.6, -.9), (13, 5.6), (-10.6, -1.8), (-10.8, 4.0), (-8.6, 8.8), (9.7, 7.8), (12.4, -6.1), (-12.2, -4.2), (-12.6, 6.6), (14.4, 3)]); planta('laranjeiras', LAR, *L.T, R.uniform(.88, 1.15, len(L)), .62, 1.75, .1, .04)
def solto(n, x0, x1, z0, z1, d, evita_rua=True):
    P = []; k = 0
    while len(P) < n and k < n * 60:
        k += 1; x, z = R.uniform(x0, x1), R.uniform(z0, z1)
        if evita_rua and (min(abs(z - rua_z(i, x)) for i in range(NR)) < 1.7 or any(abs(x - v - 1.2 * math.sin(z * .2)) < 1.5 for v in (-15, 13.5)) and z < -17): continue
        if all((x - a) ** 2 + (z - b) ** 2 > d * d for a, b in P): P.append((x, z))
    return np.array(P).reshape(-1, 2)
# casas nas ruas, com lotes irregulares
CASAS = [ob.casa(i, [RE, TE, VI]) for i in range(9)]; PR = ob.predio(3, [RE, TE, VI]); PR2 = ob.predio(5, [RE, TE, VI], 3., 3.4, 5); CP_, CR_, CE_, CI_, CT_ = [], [], [], [], []
TOM = np.array([(.8, .7, .5), (.82, .82, .8), (.26, .5, .74), (.86, .6, .12), (.7, .27, .26), (.24, .6, .5), (.8, .76, .66), (.62, .4, .25)]); esq = lambda x, z: any(abs(x - v - 1.2 * math.sin(z * .2)) < 2.7 for v in (-15, 13.5)); fora = lambda x, z: math.hypot(x - mx, z - mz) < 7.2 or (abs(x - mx - .3) < 5.2 and z > -46); p = Peca(); muros = Peca(); it = ic = -1; RU2 = np.random.default_rng(77); acima = np.zeros(400, int) - 1
for k in range(NR):  # uma fileira por quadra, de frente para a rua; muro, portao e calcada
    x = -47. + RU2.uniform(0, 2); 
    while x < 49:
        lote = RU2.uniform(4.0, 5.1); xc = x + lote / 2; e = RU2.uniform(.74, .86); m = int(RU2.choice([q for q in range(9) if q != it])); t = int(RU2.choice([q for q in range(8) if q != ic and q != acima[int(xc * 2) + 150]], p=None)); Lx = m % 3 > 0; z = rua_z(k, xc) - 1.55 - (.85 if Lx else .5) * 3 * e - RU2.uniform(0, .12 if Lx else .5); x += lote
        if esq(xc, z) or fora(xc, z) or RU2.random() < .06: continue
        it, ic = m, t; acima[int(xc * 2) + 148:int(xc * 2) + 153] = t; CP_.append((xc, z)); CR_.append(RU2.normal(0, .03) - 1.1 * RUAS[k][1] * math.cos(xc * RUAS[k][1] + RUAS[k][2])); CE_.append(e); CI_.append(m); CT_.append(TOM[t] * RU2.uniform(.88, 1.06, 3))
        if k > 5: continue
        cm = TOM[int(RU2.integers(8))] * .85; hm = RU2.uniform(.3, .46); xs_ = np.arange(xc - lote / 2 + .06, xc + lote / 2 - .02, .3); gate = xc + (.55 if m % 3 == 2 else -.55) * RU2.uniform(.4, 1.1); tipo = RU2.random()
        for xa, xb in zip(xs_[:-1], xs_[1:]):
            c_ = (xa + xb) / 2; zz_ = rua_z(k, c_) - 1.4; y = float(H(c_, zz_)); g_ = -math.atan2(rua_z(k, xb) - rua_z(k, xa), xb - xa)
            if abs(c_ - gate) < .42: muros.poe(*caixa((c_, y + .03, zz_), (.31, .4, .02), g_, .004), 1, (.05, .055, .06)) if tipo < .7 else None; continue
            if tipo > .86: continue
            muros.poe(*caixa((c_, y - .3, zz_), (xb - xa + .02, hm * (1 if tipo < .5 else .45) + .3, .07), g_, .008), 0, cm); muros.poe(*caixa((c_, y + hm * (1 if tipo < .5 else .45), zz_), (xb - xa + .02, .03, .1), g_, .006), 0, (.55, .53, .5))
            if tipo >= .5:
                for w_ in (-.1, 0, .1): muros.poe(*caixa((c_ + w_, y + .16, zz_), (.014, .28, .014), g_, .002), 1, (.6, .6, .6))
    for s in (-1, 1):  # calcada com meio-fio
        for xa, xb in ((-60, -16.6), (-13.4, 11.9), (15.1, 60)):
            u = np.arange(xa, xb, .5); ps = []
            for w_, h_ in ((.88, -.1), (.88, .06), (1.34, .065), (1.36, -.1)): zz_ = rua_z(k, u) + s * w_; ps.append(np.stack([u, H(u, zz_) + h_, zz_], -1))
            if k < 7: muros.poe(np.stack(ps, 1).reshape(-1, 3), [grade(len(u), 4)[:, ::1]], 0, (.34, .33, .31))
muros.objeto('muros', [LI, FE], False)
CP_ = np.array(CP_); e = np.array(CE_); hy = H(*CP_.T); tira = np.array([all(math.hypot(a - x, (b - z)) > 3.1 for x, z in ((17.9, -22.6), (23.4, -28.4), (-20.6, -28.2))) for a, b in CP_]); CP_ = CP_[tira]; e = e[tira]; hy = hy[tira]; CR_, CI_, CT_ = np.array(CR_)[tira], np.array(CI_)[tira], np.array(CT_)[tira]; espalha('casas', CASAS, np.stack([CP_[:, 0], hy + .05, CP_[:, 1]], -1), np.stack([hy * 0, CR_, hy * 0], -1), np.stack([e, e * R.uniform(.95, 1.12, len(e)), e], -1), np.array(CI_), np.array(CT_))
LAT = material('lataria', lambda n: n.pbr(n.cor(), .25, **{'Coat Weight': .8})); ESC_ = material('vidrocarro', lambda n: n.pbr(n.cor(), .08))
for i, (k, x, s, g, co_) in enumerate([(0, -8.2, -1, 0, (.55, .02, .02)), (0, 17.2, 1, 1, (.7, .7, .72)), (0, -20.4, -1, 0, (.03, .08, .25)), (1, -4.4, -1, 1, (.62, .62, .6)), (1, 18.6, -1, 0, (.03, .03, .035)), (2, -9.5, 1, 1, (.6, .42, .05)), (1, -19.5, 1, 0, (.75, .75, .75))]):
    z = float(rua_z(k, x)) + s * .52; o = poe_obj('carro', ob.carro(i, [LAT, ESC_, LA], co_), None, (x, float(H(x, z)) + .015, z)); o.rotation_euler[2] = math.pi / 2 + g * math.pi - 1.1 * RUAS[k][1] * math.cos(x * RUAS[k][1] + RUAS[k][2]); o.scale = (.92,) * 3
for x, z, m, g, t in [(17.9, -22.6, PR, -.12, 0), (23.4, -28.4, PR2, .1, 1), (-20.6, -28.2, PR2, .15, 2)]: espalha('predio', [m], [(x, float(H(x, z)), z)], [(0, g, 0)], np.array([.8]), 0, TOM[[t]])
p = Peca()
for k in range(NR):
    for x in np.arange(-44, 48, 6.2):
        z = rua_z(k, x) + 1.05; y = float(H(x, z)); p.poe(*tubo([(x, y, z), (x, y + 2.7, z), (x, y + 2.95, z - .12), (x, y + 3., z - .5)], .028, 6), 0, (.2, .2, .2)); V, F = esfera((x, y + 2.96, z - .5), (.07, .04, .13), 8, 6); p.poe(V, F, 1, (1, .6, .24))
        if abs(x) < 30 and k < 5: ponto((x, y + 2.8, z - .5), 50, (1, .8, .58), .12)
p.objeto('luzrua', [FE, LA]); longe = lambda P, d: np.array([np.hypot(*(CP_ - q).T).min() > d for q in P], bool); diz('cidade', len(CP_))
V_ = solto(330, -46, 48, -62, -13.4, 1.9); V_ = V_[longe(V_, 2.7) & (np.hypot(V_[:, 0] - mx, V_[:, 1] - mz) > 6.4) & ~((abs(V_[:, 0] - fx) < 3.6) & (V_[:, 1] > -16))]; V_ = np.concatenate([V_, [(3.2, -22.8), (5.4, -24.2), (7.9, -22.9), (4.3, -26.4), (6.9, -26.6), (1.4, -23.6), (9.7, -21.8), (3.6, -29), (6., -30.2), (8.4, -28.6), (4.8, -33), (7.2, -33.6), (2.6, -32.4), (9.4, -32), (5.8, -38.6), (3.4, -39.4), (8., -39.6)]]); planta('arvores', ARV, *V_.T, R.uniform(.6, 1.0, len(V_)), 1.35, 3.8, .3, .04)
LADO = [(sx * (21.5 + 1.2 * math.sin(z_ * .7 + sx)), z_, -sx * math.pi / 2 + .1 * math.sin(z_ * 3)) for sx in (-1, 1) for z_ in (-11.5, -6.6, -1.9, 2.9, 7.8, 12.6, 17.5)] + [(sx * 29.5, z_, -sx * math.pi / 2) for sx in (-1, 1) for z_ in (-9.5, -4.4, .6, 5.4, 10.4, 15.2)]; LADO = np.array(LADO); hy = H(LADO[:, 0], LADO[:, 1]); q_ = np.arange(len(LADO))  # casas dos lados do parque, fundo das cameras de perto
espalha('casasl', CASAS, np.stack([LADO[:, 0], hy + .05, LADO[:, 1]], -1), np.stack([hy * 0, LADO[:, 2], hy * 0], -1), hy * 0 + .8, (q_ * 4 + 1) % 9, TOM[(q_ * 3 + 2) % 8])
p = Peca()
for sx in (-1, 1):
    for z_ in (-9, -4.2, .5, 5.3, 10.2, 15): x = sx * 18.6; y = float(H(x, z_)); p.poe(*tubo([(x, y, z_), (x, y + 2.7, z_), (x - sx * .1, y + 2.95, z_), (x - sx * .5, y + 3., z_)], .028, 6), 0, (.2, .2, .2)); V, F = esfera((x - sx * .5, y + 2.96, z_), (.13, .04, .07), 8, 6); p.poe(V, F, 1, (1, .6, .24)); ponto((x - sx * .5, y + 2.8, z_), 50, (1, .8, .58), .12)
P_ = np.stack([(x := np.concatenate([R.uniform(-90, -34, 70), R.uniform(34, 90, 70)])), H(x, (z := R.uniform(-40, 40, 140))) + R.uniform(1., 3., 140), z], -1); p.poe(*esferas(P_, R.uniform(.05, .11, 140), 6, 4), 1, (1, .6, .26)); p.objeto('luzlado', [FE, LA])
V_ = np.concatenate([solto(34, -40, -14.6, -13, 22, 2.2, False), solto(34, 16.4, 42, -13, 22, 2.2, False), solto(150, -95, -33, -45, 45, 2.5, False), solto(150, 33, 95, -45, 45, 2.5, False)]); V_ = V_[np.array([np.hypot(*(LADO[:, :2] - q).T).min() > 2.6 for q in V_])]; planta('arvores2', ARV, *V_.T, R.uniform(.8, 1.15, len(V_)), 1.4, 3.8, .5, .04)
V_ = np.concatenate([solto(12, -44, 46, -66, -34, 6.), [(9.6, -24.5), (2.4, -26), (-16.5, -13.2), (-19.5, -8), (18.6, -12), (21.6, -7), (-25, -12)]]); planta('araucarias', ARA, *V_.T, R.uniform(.75, 1.1, len(V_)), 2., 9., .5, .02); V_ = solto(1100, -130, 130, -170, -62, 2., False); planta('mata', ARV * 3 + ARA[:1], *V_.T, R.uniform(.8, 1.3, len(V_)), filtra=False)
AZP = [(fx + math.cos(a) * r, fz + math.sin(a) * r) for r, a in [(2.3, .4), (2.4, 2.8), (2.55, 3.3), (2.5, -.1)]] + [(mx + math.sin(a) * r, mz + math.cos(a) * r) for r in (3.65, 4.6, 5.6) for a in np.arange(-2.2, 2.2, .52 / r * 1.9) if abs(a - azc) * r > .95]; AZP += [(x + R.normal(0, .3), z + R.normal(0, .3)) for x, z in L for _ in range(1)] + [tuple(q) for q in solto(66, -14, 16, -14, 17, 1.3, False)]
planta('azaleias', AZ, *np.array(AZP).T, R.uniform(.7, 1.1, len(AZP)), .6, .85, .97, .05)
def afasta(x, z, e):  # empurra a flor para fora da trilha ate dar folga; no aperto (entre voltas, beira da agua) encolhe
    x, z, e = np.array(x, float), np.array(z, float), np.array(e, float); q = .02
    for k in range(60):
        d = dtrilha(x, z); f_ = 1.0 + .36 * e - d; ru = f_ > 0; 
        if not ru.any(): break
        gx, gz = dtrilha(x + q, z) - dtrilha(x - q, z), dtrilha(x, z + q) - dtrilha(x, z - q); L_ = np.hypot(gx, gz) + 1e-6; x = x + ru * gx / L_ * np.clip(f_, 0, .08); z = z + ru * gz / L_ * np.clip(f_, 0, .08); agua_ = np.hypot(x, z) < beira(x, z) + .1 + .2 * e; x, z = np.where(agua_, x * 1.02, x), np.where(agua_, z * 1.02, z); e = np.where(ru & (k > 14), np.maximum(e * .95, .3), e)
    return x, z, e
f = np.array(T['flores']); x, z, e = afasta(f[:, 0], f[:, 2], R.uniform(.7, 1., len(f))); planta('canteiros', CA, x, z, e, .3, .2, .97, .05)
ex = np.array([na_trilha(s, l, 0)[[0, 2]] for s in np.arange(0, 80, .42) for l in (-1.05,) if (s % 7) < 3.4]); planta('canteiros2', CA, *afasta(*ex.T, R.uniform(.75, 1.05, len(ex))), .3, .2, .97, .05); ex = np.array([(cx + R.normal(0, .42), cz + R.normal(0, .3)) for cx, cz in [(-6.6, 13.4), (-3.4, 14.6), (3.4, 14.3), (6.3, 13.1), (8.4, 14.8), (-8.4, 11.8), (1.4, 16.2), (5.2, 16.4), (-1.8, 16.6)] for _ in range(11)]); planta('canteiros3', CA, *ex.T, R.uniform(.75, 1.05, len(ex)), .3, .2, .97, .05)
BA = [(-9.75, .6, 1.5), (-9.3, -5.6, .9), (12.3, 1.5, -1.6), (12.2, -4.6, -1.35), (.6, 11.5, 3.1), (8.9, 9.1, -2.5), (-1.2, -10.4, 0), (8.6, -.9, 1.6), (3.7, 13.9, 3.0), (-5.0, 13.4, -2.8)]
for x, z, g in BA:
    y = float(H(x, z))
    if dtrilha(x, z) > 1.35 and livre([(x, y, z)], .5, .5)[0]: poe_obj('banco', bpy.data.meshes.get('banco') or ob.banco([LI]), None, (x, y, z)).rotation_euler[2] = g
# grama: tufos em toda a area vista de perto; capim alto na margem
GR = [pl.capim(i, MF, .24, 190, h, c) for i, (h, c) in enumerate([(.06, (.075, .155, .031)), (.075, (.105, .185, .038)), (.055, (.065, .135, .035)), (.095, (.125, .185, .055))])]; n = 74000; x, z = R.uniform(-15.5, 18, n), R.uniform(-17.5, 20, n); planta('grama', GR, x, z, R.uniform(.75, 1.3, n), .1, filtra=False, dmin=.74, inclina=.08, rasa=.24)
JU = [pl.capim(20 + i, MF, .1, 46, .3 + .08 * i, (.085, .13, .035), .55, .008) for i in range(3)]; a = np.concatenate([R.normal(c, .09, 9) for c in R.uniform(0, PI2, 34)]); r = beira(np.sin(a), np.cos(a)) + R.normal(-.02, .06, len(a)); x, z = np.sin(a) * r, np.cos(a) * r; P = np.stack([x, x * 0 - .03, z], -1); k = livre(P, .15, .42); espalha('juncos', JU, P[k], np.stack([a * 0, a * 7, a * 0], -1)[k], R.uniform(.7, 1.1, len(a))[k], R.integers(0, 3, len(a))[k])
cis = bpy.data.collections.new('cisnes'); sc.collection.children.link(cis); ob.cisne([BR, LI], cis)
for x, z, g in [(-2.1, -1.4, 2.3), (1.9, .6, -.7), (.2, 3.4, .5)]:
    o = bpy.data.objects.new('ped', None); o.instance_type = 'COLLECTION'; o.instance_collection = cis; o.location = (x, -z, AG - .02); o.rotation_euler[2] = g; o.scale = (.92,) * 3; sc.collection.objects.link(o)
cis_l = bpy.context.view_layer.layer_collection.children['cisnes']; cis_l.exclude = True; diz('pronto')

# ================= ceu, camera e imagem =================
w = bpy.data.worlds.new('ceu'); sc.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); n = Nos(w.node_tree); g = n.no('ShaderNodeTexCoord').outputs['Generated']; s = n.no('ShaderNodeSeparateXYZ', {0: g}); alt_ = n.conta('MAXIMUM', s.outputs[2], 0.)
cz = n.rampa(alt_, [(0, (.5, .27, .17)), (.022, (.36, .24, .2)), (.06, (.16, .17, .24)), (.13, (.055, .1, .2)), (.35, (.016, .038, .105)), (1, (.008, .02, .065))]); nu = n.no('ShaderNodeMapping', {0: g, 3: (1.2, 1.2, 5.)}).outputs[0]; nv = n.faixa(n.ruido(2.2, 8, nu, .6), .5, .78, 0, .5); cz = n.mix(nv, cz, n.mix(1., cz, (1.9, 1.75, 1.6), 'MULTIPLY'))
vo = n.no('ShaderNodeTexVoronoi', {'Vector': g, 'Scale': 190.}); es = n.conta('MULTIPLY', n.faixa(vo.outputs['Distance'], .1, .02), n.conta('POWER', n.no('ShaderNodeSeparateColor', {0: vo.outputs['Color']}).outputs[0], 7.)); es = n.conta('MULTIPLY', es, n.faixa(alt_, .04, .3)); n.no('ShaderNodeOutputWorld', {0: n.soma(n.no('ShaderNodeBackground', {0: cz, 1: .72}).outputs[0], n.no('ShaderNodeBackground', {0: (.8, .9, 1, 1), 1: n.conta('MULTIPLY', es, 2.2)}).outputs[0])})
cd = bpy.data.cameras.new('cam'); co = poe_obj('cam', cd, None, CAM['pos']); import mathutils
d = np.array(CAM['alvo'], float) - CP; co.rotation_euler = mathutils.Vector((d[0], -d[2], d[1])).to_track_quat('-Z', 'Y').to_euler(); cd.sensor_fit = 'VERTICAL'; cd.angle = math.radians(CAM['fov']); cd.clip_end = 2000; sc.camera = co
r = sc.render; r.engine = 'CYCLES'; r.resolution_x = int(CAM['larg'] * ESC); r.resolution_y = int(CAM['alt'] * ESC); r.threads_mode = 'FIXED'; r.threads = 3; c = sc.cycles; c.device = 'CPU'; c.samples = AM; c.seed = 7; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.max_bounces = 3; c.diffuse_bounces = 1; c.glossy_bounces = 2; c.transmission_bounces = 2; c.sample_clamp_indirect = 3.; c.sample_clamp_direct = 30.; c.use_light_tree = True; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = .4
if os.environ.get('RECORTE'): r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = map(float, os.environ['RECORTE'].split(','))  # prova de um pedaco (fracoes; y de baixo para cima)
if os.environ.get('MASCARA'):  # mascara da agua: tudo preto, agua branca
    for m in bpy.data.materials:
        nt = m.node_tree; k = Nos(nt); nt.links.new(k.luz((1, 1, 1) if m.name == 'agua' else (0, 0, 0), 1.), next(q for q in nt.nodes if q.type == 'OUTPUT_MATERIAL').inputs[0]); m.cycles.emission_sampling = 'NONE'
    for q in [q for q in bpy.data.objects if q.type == 'LIGHT']: bpy.data.objects.remove(q)
    for q in w.node_tree.nodes:
        if q.type == 'BACKGROUND': q.inputs[1].default_value = 0; [w.node_tree.links.remove(e) for e in list(q.inputs[1].links)]
    c.samples = 8; c.use_denoising = False; sc.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'BW'; r.filepath = os.path.join(A, 'img', NOME + '-agua.png'); bpy.ops.render.render(write_still=True); sys.exit()
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = CAM.get('exposicao', 1.45)
tmp = f'/tmp/cena-{NOME}-{os.getpid()}.exr'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = tmp; bpy.ops.render.render(write_still=True); diz('desenhou')
def borra(I, s):
    k = np.exp(-.5 * (np.arange(-int(3 * s), int(3 * s) + 1) / s) ** 2); k /= k.sum(); n = max(I.shape[0], I.shape[1]) + len(k); F = np.fft.rfft(k, n * 2); m = len(k) // 2
    for ax in (0, 1): I = np.moveaxis(I, ax, -1); I = np.fft.irfft(np.fft.rfft(I, n * 2) * F, n * 2)[..., m:m + I.shape[-1]]; I = np.moveaxis(I, -1, ax)
    return I
im = bpy.data.images.load(tmp); W, HH = im.size; px = np.empty(W * HH * 4, 'f'); im.pixels.foreach_get(px); px = px.reshape(HH, W, 4); np.save(tmp[:-4] + '.npy', px.astype('float16')) if os.environ.get('GUARDA') else None
c = px[..., :3]; b = np.minimum(np.maximum(c - .9, 0), 14.); k = HH / 2400; hal = .13 * borra(b, 5 * k) + .1 * borra(b, 18 * k) + .09 * borra(b, 60 * k); c = c + hal * [1, .82, .6]; yy, xx = np.mgrid[-1:1:HH * 1j, -1:1:W * 1j]; c = c * (1 - .16 * np.clip(xx ** 2 + yy ** 2 - .4, 0, 2)[..., None]); c = c * (1 + np.random.default_rng(1).normal(0, .018, c.shape[:2])[..., None]); px[..., :3] = np.maximum(c, 0)
o = bpy.data.images.new('f', W, HH, float_buffer=True); o.pixels.foreach_set(px.ravel()); r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 82; o.save_render(SAIDA or os.path.join(A, CAM['arquivo']), scene=sc); os.remove(tmp); diz('salvou')
