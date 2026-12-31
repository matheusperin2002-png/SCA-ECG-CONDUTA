"""Casas, predio, postes, bancos, pedalinhos, Cristo e portico."""
from base import *
def telhado(p, a, b, c, d, mat, base, rng, larg=.12):
    """agua de telha de barro: a-b cumeeira, d-c beiral"""
    a, b, c, d = map(np.array, (a, b, c, d)); w = np.linalg.norm(b - a); h = np.linalg.norm(d - a); nt = max(4, int(w / larg)); nu = nt * 6 + 1; fil = max(4, int(h / .17)); nv = fil * 3 + 1
    u = np.linspace(0, 1, nu)[:, None, None]; v = np.linspace(0, 1, nv)[None, :, None]; P = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v; N = np.cross(d - a, b - a); N = N / np.linalg.norm(N); N = N if N[1] > 0 else -N
    on = np.abs(np.sin(u * nt * math.pi)) * .034 + ((v * fil) % 1) * .022; V = P + N * on
    it = np.minimum((u[:, 0, 0] * nt).astype(int), nt - 1); iv = np.minimum((v[0, :, 0] * fil).astype(int), fil - 1); t = rng.uniform(.62, 1.2, (nt, fil)); m = rng.uniform(0, 1, (nt, fil)) < .12
    cor = np.asarray(base) * (t * np.where(m, .55, 1))[it][:, iv][..., None]; p.poe(V.reshape(-1, 3), grade(nu, nv), mat, cor.reshape(-1, 3))
    p.poe(V.reshape(-1, 3)[[0, (nu - 1) * nv, nu * nv - 1, nv - 1]] - N * .06, np.array([[0, 1, 2, 3]]), 0, (.35, .27, .2))
def janela(p, c, l, h, n, acesa, rng, porta=False):
    """moldura saliente, vidro e travessas; n = direcao da parede (x, z)"""
    ry = math.atan2(n[0], n[1]); q = np.array([math.cos(ry), 0, -math.sin(ry)]); o = np.array([n[0], 0, n[1]]); c = np.asarray(c, float); up = np.array([0, 1, 0]); m = (.32, .24, .17) if porta else (.75, .72, .66)
    for s in (-1, 1): p.poe(*caixa(c + q * s * (l / 2) + o * .015, (.05, h, .07), ry, .008), 0, m)
    for y in (0, h - .03): p.poe(*caixa(c + up * y + o * .02, (l + .1, .05, .1), ry, .008), 0, m)
    cor = np.array([(1, .55, .22), (1, .66, .34), (.95, .75, .5)][rng.integers(3)]) * rng.uniform(.5, 1.1) if acesa else np.array((.004, .006, .01)); g = o * .008
    V = np.array([c - q * l / 2 + g, c + q * l / 2 + g, c + q * l / 2 + up * h + g, c - q * l / 2 + up * h + g]); grad = np.array([.6, .6, 1.1, 1.1])[:, None]
    if porta: p.poe(V, np.array([[0, 1, 2, 3]]), 0, (.2, .11, .06))
    else:
        p.poe(V, np.array([[0, 1, 2, 3]]), 2, cor * grad); p.poe(*caixa(c + o * .012, (.022, h, .03), ry, .004), 0, m); p.poe(*caixa(c + up * h * .55 + o * .012, (l, .02, .03), ry, .004), 0, m)
def casa(seed, mats, w=3.6, d=3., h=1.35):
    rng = np.random.default_rng(seed); p = Peca(); par = (1, 1, 1); acesa = lambda: rng.random() < .62
    base = np.array([(.52, .2, .1), (.45, .17, .09), (.38, .19, .13), (.56, .26, .13)][seed % 4])
    def bloco(cx, cz, w, d, h, eixo):
        p.poe(*caixa((cx, -.6, cz), (w, h + .6, d), 0, .03), 0, par); p.poe(*caixa((cx, -.6, cz), (w + .05, .78, d + .05), 0, .02), 0, (.5, .47, .45))
        e = .3; alt = (d if eixo == 'x' else w) * .28; q = d if eixo == 'x' else w; c = w if eixo == 'x' else d; be = h - e * alt / (q / 2)
        M = (lambda a, y, b: (cx + a, y, cz + b)) if eixo == 'x' else (lambda a, y, b: (cx + b, y, cz + a))
        for s in (-1, 1): telhado(p, M(-c / 2 - e, h + alt, 0), M(c / 2 + e, h + alt, 0), M(c / 2 + e, be, s * (q / 2 + e)), M(-c / 2 - e, be, s * (q / 2 + e)), 1, base, rng)
        x = np.linspace(-c / 2 - e, c / 2 + e, 26); p.poe(*tubo([M(a, h + alt + .02, 0) for a in x], .055 + .012 * (np.arange(26) % 2), 8), 1, base * .9)
        for s in (-1, 1): p.poe([M(s * c / 2, h - .02, -q / 2), M(s * c / 2, h - .02, q / 2), M(s * c / 2, h + alt - .01, 0)], np.array([[0, 1, 2]]), 0, par)
    bloco(0, 0, w, d, h, 'x'); L = seed % 3
    if L: bloco(w * .22 * (1 if L == 1 else -1), d * .5, w * .45, d * .7, h * .98, 'z')
    f = d / 2; livre = -w * .27 if L != 2 else w * .27
    janela(p, (livre + .35, 0, f), .42, .95, (0, 1), False, rng, True); janela(p, (livre - .45, .42, f), .6, .5, (0, 1), acesa(), rng)
    if L: x = w * .22 * (1 if L == 1 else -1); janela(p, (x, .4, d * .85), .8, .55, (0, 1), acesa(), rng)
    else: janela(p, (.9, .42, f), .7, .5, (0, 1), acesa(), rng)
    for s in (-1, 1):
        for z in (-.6, .55): janela(p, (s * w / 2, .42, z), .55, .5, (s, 0), acesa(), rng)
    for x in (-1, .2, 1.1): janela(p, (x, .42, -f), .55, .5, (0, -1), acesa(), rng)
    return p.malha(f'casa{seed}', mats)
def predio(seed, mats, w=3.4, d=3., an=7):
    rng = np.random.default_rng(seed); p = Peca(); H = 1.05; p.poe(*caixa((0, -1, 0), (w, an * H + 1.3, d), 0, .05), 0, (1, 1, 1)); p.poe(*caixa((.3, an * H + .3, 0), (1.2, .8, 1.2), 0, .04), 0, (.9, .9, .9))
    for i in range(an):
        y = i * H; p.poe(*caixa((0, y + H - .04, 0), (w + .12, .08, d + .12), 0, .02), 0, (.62, .6, .58))
        for x in (-1.15, 0, 1.15): janela(p, (x, y + .3, d / 2), .62, .55, (0, 1), rng.random() < .6, rng); janela(p, (x, y + .3, -d / 2), .62, .55, (0, -1), rng.random() < .5, rng)
        for z in (-.8, .8):
            for s in (-1, 1): janela(p, (s * w / 2, y + .3, z), .55, .55, (s, 0), rng.random() < .55, rng)
        p.poe(*caixa((-1.15, y + .06, d / 2 + .25), (1., .06, .5), 0, .01), 0, (.7, .7, .7)); p.poe(*caixa((-1.15, y + .1, d / 2 + .48), (1., .3, .03), 0, .01), 0, (.5, .52, .55))
    return p.malha(f'predio{seed}', mats)
def poste(mats, h=2.25):
    """poste colonial de dois globos. mats = [ferro, globo]"""
    p = Peca(); f = (.02, .03, .028); p.poe(*giro([(0, 0), (.13, 0), (.13, .05), (.1, .08), (.075, .22), (.05, .27), (.035, .32), (.03, .9), (.045, .93), (.03, .97), (.024, h - .2), (.04, h - .16), (.02, h - .1), (.02, h + .08), (0, h + .14)], 14), 0, f); g = []
    for s in (-1, 1):
        u = np.linspace(0, 1, 12); P = np.stack([s * (.3 * np.sin(u * math.pi / 2)), h - .32 + .2 * u ** 2 + .06 * np.sin(u * math.pi * 2), u * 0], -1); p.poe(*tubo(P, .014, 7), 0, f)
        c = np.array([s * .3, h - .02, 0]); p.poe(*giro([(0, -.1), (.05, -.09), (.055, -.07), (.02, -.05)], 12, c), 0, f); p.poe(*esfera(c + [0, .035, 0], .098, 18, 12), 1, (1, 1, 1)); p.poe(*giro([(.03, .12), (.035, .135), (.0, .17)], 10, c), 0, f); g.append(c + [0, .035, 0])
    return p.malha('poste', mats), g
def banco(mats):
    p = Peca(); m = (.3, .15, .07)
    for z in (-.12, -.04, .04, .12): p.poe(*caixa((0, .24, z), (.95, .025, .065), 0, .008), 0, m)
    for y in (.33, .42): p.poe(*caixa((0, y, -.17 - (y - .3) * .2), (.95, .065, .022), 0, .008), 0, m)
    for x in (-.38, .38): p.poe(*tubo([(x, 0, .13), (x, .22, .12), (x, .235, -.12), (x, .5, -.2)], .016, 7), 0, (.02, .02, .02)); p.poe(*tubo([(x, 0, -.18), (x, .23, -.1)], .016, 7), 0, (.02, .02, .02))
    return p.malha('banco', mats)
def _funde(o, vox, it=5):
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox; m.use_smooth_shade = True; s = o.modifiers.new('s', 'SMOOTH'); s.iterations = it; s.factor = .5; return o
def cisne(mats, col=None):
    """pedalinho: casco e pescoco fundidos num corpo so; bico, olhos e banco por cima"""
    p = Peca(); n = 22; u = np.linspace(0, 1, 16); a = np.arange(n) / n * PI2
    rx = .44 * np.sin(np.clip(u * .93 + .07, 0, 1) * math.pi) ** .55 + .01; z = (u - .5) * 1.55; ry = .24 * np.sin(np.clip(u * .9 + .1, 0, 1) * math.pi) ** .5; y0 = .1 + .16 * np.maximum(0, .35 - u) * 2.4
    V = np.stack([np.cos(a)[:, None] * rx, y0 + np.sin(a)[:, None] * ry, np.broadcast_to(z, (n, 16))], -1).reshape(-1, 3); p.poe(V, [grade(n, 16, True), np.arange(n)[None] * 16, np.arange(n)[::-1][None] * 16 + 15], 0)
    for s in (-1, 1): v, f = esfera((s * .36, .27, -.08), (.09, .19, .52), 14, 10); p.poe(v, f, 0)
    t = np.linspace(0, 1, 22); P = np.stack([t * 0, .15 + 1.08 * t + .07 * np.sin(t * math.pi), .6 + .2 * np.sin(t * math.pi * 1.55 + .2) - .1 * t], -1); p.poe(*tubo(P, .125 - .062 * suave(0, .7, t), 14), 0); c = P[-1]
    p.poe(*esfera(c + [0, .01, .05], (.082, .085, .125), 14, 10), 0); o = _funde(p.objeto('cisne', [mats[0]], True, col), .022, 4)
    q = Peca(); q.poe(*tubo([c + [0, 0, .14], c + [0, -.01, .2], c + [0, -.035, .27]], [.045, .036, .012], 10), 0, (.95, .3, .03)); q.poe(*esferas([c + [s * .068, .03, .1] for s in (-1, 1)], .017), 0, (.01, .01, .01)); q.poe(*caixa((0, .3, -.12), (.5, .1, .62), 0, .04), 0, (.05, .18, .38)); q.poe(*caixa((0, .36, -.42), (.5, .28, .07), 0, .03), 0, (.05, .18, .38))
    return o, q.objeto('cisne-b', [mats[1]], True, col)
def cristo(mat, h=2.25):
    k = h / 2.25; p = Peca(); n = 160; zz = np.linspace(0, 1.8, 46); a = np.arange(n) / n * PI2
    rx = np.interp(zz, [0, .3, .8, 1.1, 1.4, 1.6, 1.7, 1.8], [.30, .265, .23, .225, .26, .3, .22, .085]); rz = np.interp(zz, [0, .3, .8, 1.1, 1.4, 1.6, 1.7, 1.8], [.24, .215, .185, .18, .175, .16, .125, .08])
    am = .15 * suave(1.6, .55, zz) + .05; dob = (.75 - 1.7 * np.abs(np.sin(a[:, None] * 6.5 + np.sin(zz * 2.2) * 1.1 + zz * .5)) ** .8) * .75 + np.sin(a[:, None] * 4 + 1 + zz * 1.9) * .4 + np.sin(a[:, None] * 19 + zz) * .15; fa = 1 + am * dob
    manto = .06 * suave(.0, .35, np.sin(a[:, None] - zz * 1.9 - .4)) * suave(1.7, 1.2, zz); X = np.cos(a)[:, None] * (rx * fa + manto); Z = np.sin(a)[:, None] * (rz * fa + manto); p.poe(np.stack([X, np.broadcast_to(zz, X.shape), Z], -1).reshape(-1, 3), [grade(n, 46, True), np.arange(n)[None] * 46, np.arange(n)[::-1][None] * 46 + 45])
    for s in (-1, 1):
        m = 24; x = np.linspace(.12, .86, m); c = 36; b = np.arange(c) / c * PI2; cima = np.interp(x, [.12, .4, .86], [.12, .1, .075]); baixo = np.interp(x, [.12, .35, .7, .86], [.2, .2, .2, .16]); pr = np.interp(x, [.12, .5, .86], [.13, .105, .085]); se = np.sin(b)[:, None]
        Y = 1.585 + np.where(se > 0, se * cima, se * baixo * (1 + .2 * np.sin(x * 34))); Z = np.cos(b)[:, None] * pr * (1 + .2 * np.sin(x * 30 + b[:, None] * 2)); p.poe(np.stack([np.broadcast_to(x * s, Y.shape), Y, Z], -1).reshape(-1, 3), [grade(c, m, True), np.arange(c)[None] * m, np.arange(c)[::-1][None] * m + m - 1])
        p.poe(*esfera((s * .95, 1.6, .01), (.13, .032, .05), 14, 9)); p.poe(*esfera((s * .93, 1.625, .05), (.05, .02, .02), 8, 6))
        p.poe(*esfera((s * .1, .02, .24), (.06, .045, .1), 10, 7))
    p.poe(*esfera((0, 1.99, .02), (.098, .135, .115), 20, 14)); p.poe(*esfera((0, 2.02, -.025), (.118, .14, .12), 20, 14)); p.poe(*esfera((0, 1.86, -.05), (.125, .13, .09), 16, 10)); p.poe(*esfera((0, 1.89, .09), (.05, .075, .05), 12, 8)); p.poe(*esfera((0, 1.985, .14), (.018, .034, .028), 8, 6)); [p.poe(*esfera((s * .04, 2.02, .128), (.032, .012, .016), 8, 6)) for s in (-1, 1)]
    p.V = [v * k for v in p.V]; return _funde(p.objeto('cristo', [mat]), .0105 * k, 1)
TRACOS = {'2': [(0, .76), (.04, .9), (.16, .99), (.3, 1), (.44, .95), (.53, .83), (.53, .7), (.46, .56), (.3, .36), (.12, .15), (0, .02), (.28, .0), (.56, .0)], '0': [(.29 + .29 * math.sin(i / 24 * PI2), .5 + .5 * math.cos(i / 24 * PI2)) for i in range(25)], '7': [(0, 1), (.28, 1), (.56, 1), (.46, .75), (.33, .45), (.24, .2), (.19, 0)]}
TRACOS['O'] = TRACOS['0']; TRACOS['L'] = [(.03, 1), (.03, .5), (.03, .04), (.07, 0), (.3, 0), (.54, 0)]; TRACOS['A'] = [[(0, 0), (.145, .5), (.27, .96), (.29, 1), (.31, .96), (.435, .5), (.58, 0)], [(.13, .33), (.29, .33), (.45, .33)]]
TRACOS['G'] = [(.29 + .29 * math.sin(t), .5 + .5 * math.cos(t)) for t in np.linspace(.95, -PI2 + 1.75, 24)] + [(.58, .46), (.45, .46), (.33, .46)]
PLACA = 'LAGO'  # quatro letras em cima do arco da chegada; tem de haver o desenho de cada uma em TRACOS
def reamostra(P, passo):
    P = np.asarray(P, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s = np.linspace(0, d[-1], max(2, int(round(d[-1] / passo)) + 1)); return np.stack([np.interp(s, d, P[:, i]) for i in range(P.shape[1])], -1)
def portico(mats, meia=1.95, alt=2.15, dig=.86):
    """arco de lampadas com a PLACA em cima. mats = [metal, lampada, pedra]"""
    p = Peca(); L = []; a = np.linspace(0, math.pi, 60); arco = lambda e, z: np.stack([-np.cos(a) * (meia + e), alt + np.sin(a) * (.62 + e), a * 0 + z], -1); me = (.5, .33, .12)
    for e in (-.09, .09):
        for z in (-.09, .09): p.poe(*tubo(np.concatenate([[(-meia - e, 0, z)], arco(e, z), [(meia + e, 0, z)]]), .02, 7), 0, me)
    A, B_ = arco(-.09, .09), arco(.09, .09)
    for i in range(0, 58, 2): p.poe(*tubo([A[i], B_[i + 2]], .009, 5), 0, me); p.poe(*tubo([A[i] - [0, 0, .18], A[i]], .009, 5), 0, me)
    for s in (-1, 1): p.poe(*giro([(.0, -.8), (.3, -.8), (.3, .1), (.24, .14), (.21, .5), (.25, .54), (.25, .6), (0, .62)], 24, (s * meia, 0, 0)), 2, (.75, .71, .64)); L.append(reamostra([(s * meia, .66, .12), (s * meia, alt, .12)], .1))
    L.append(reamostra(arco(0, .12), .1)); x = -(4 * .58 * dig + 3 * .2 * dig) / 2
    for c in PLACA:
        for q in (TRACOS[c] if isinstance(TRACOS[c][0], list) else [TRACOS[c]]):
            q = np.array(q) * dig; f = reamostra(np.concatenate([q[:1] + (q[:1] - q[1:2]) * .01, q]), .03); y0 = alt + .62 + .11; P = np.stack([f[:, 0] + x, f[:, 1] + y0, f[:, 0] * 0], -1)
            v, g = tubo(P, .085, 12); v[:, 2] *= .55; p.poe(v, g, 0, (.55, .1, .04)); L.append(reamostra(P + [0, 0, .055], .085))
        x += .78 * dig
    L = np.concatenate(L); V, F = esferas(L, .026, 8, 6); p.poe(V, F, 1, (1, .72, .36)); return p.malha('portico', mats), L

def carro(seed, mats, cor):
    """carro pequeno estacionado, frente em +z. mats = [lataria, vidro escuro, lampada]"""
    p = Peca(); n = 26; a = np.arange(n) / n * PI2; sq = lambda v, e: np.sign(v) * np.abs(v) ** e
    def casco(zz, meia, y0, y1, e=.42):
        V = np.stack([np.stack([sq(np.cos(a), e) * m, (b + t) / 2 + sq(np.sin(a), e) * (t - b) / 2, a * 0 + z], -1) for z, m, b, t in zip(zz, meia, y0, y1)], 1).reshape(-1, 3); k = len(zz)
        return V, [grade(n, k, True), np.arange(n)[None] * k, np.arange(n)[::-1][None] * k + k - 1]
    z = np.array([-.88, -.86, -.78, -.5, 0, .5, .74, .85, .88]); p.poe(*casco(z, [.24, .29, .325, .335, .335, .33, .31, .27, .2], [.15, .12, .1, .1, .1, .1, .1, .12, .15], [.3, .345, .37, .375, .375, .355, .325, .28, .24]), 0, cor)
    z = np.array([-.8, -.6, -.4, 0, .2, .46]); p.poe(*casco(z, [.24, .255, .265, .27, .265, .24], [.3] * 6, [.36, .5, .565, .575, .55, .35], .5), 1, (.012, .014, .018)); z = np.array([-.52, -.4, 0, .13]); p.poe(*casco(z, [.2, .235, .24, .2], [.5] * 4, [.548, .582, .592, .572], .5), 0, cor)
    for zc in (-.55, .56):
        for s in (-1, 1):
            t = np.array([[s * .25, .12, zc], [s * .33, .12, zc], [s * .342, .12, zc]]); p.poe(*tubo(t, [.12, .12, .1], 20), 1, (.012, .012, .012)); p.poe(*tubo(t + [s * .006, 0, 0], [.07, .07, .055], 14), 0, (.45, .45, .47))
    for s in (-1, 1): p.poe(*esfera((s * .21, .27, .83), (.06, .03, .03), 8, 6), 0, (.85, .85, .8)); p.poe(*esfera((s * .24, .3, -.85), (.05, .035, .03), 8, 6), 2, (.35, .012, .006))
    return p.malha(f'carro{seed}', mats)
