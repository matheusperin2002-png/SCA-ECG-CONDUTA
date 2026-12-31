"""Plantas: cada funcao devolve uma malha pronta para instanciar. mats = [folha, casca, fruta]"""
from base import *
def _tom(rng, n, base, var=.25):
    return np.clip(np.asarray(base) * (1 + rng.normal(0, var, (n, 1))) * (1 + rng.normal(0, .08, (n, 3))), 0, 1)
def _pufe(rng, C, rc, n, tam, base, p, achat=.8, larg=.5, claro=1.5):
    """n folhas em volta de cada centro C, mais na casca do que no miolo"""
    m = len(C); D = rng.normal(size=(m * n, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    r = rng.uniform(.25, 1, (m * n, 1)) ** .5 * np.repeat(np.broadcast_to(rc, (m,)), n)[:, None]
    P = np.repeat(C, n, 0) + D * r * [1, achat, 1]; N = D * .8 + [0, .55, 0] + rng.normal(0, .45, D.shape)
    V, F = folhas(P, N, tam, larg, rng); c = _tom(rng, len(P), base); alt = D[:, 1:2] * .5 + .5
    p.poe(V, F, 0, np.repeat(c * (.65 + (claro - .65) * alt ** 1.5), 4, 0))
def arvore(seed, mats, alt=3.6, copa=1.25, tronco=.38, folha=.075, n=150, base=(.055, .115, .028), fruta=0, floc=26):
    rng = np.random.default_rng(seed); p = Peca(); h0 = alt * tronco; cas = (.16, .115, .08); tips = []
    topo = np.array([rng.normal(0, .1), h0, rng.normal(0, .1)]); t = np.linspace(0, 1, 7)[:, None]
    P = topo * t + np.stack([np.sin(t[:, 0] * 3) * .05, t[:, 0] * 0, np.cos(t[:, 0] * 2.3) * .04 - .04], -1); r0 = alt * .032
    p.poe(*tubo(P, r0 * np.array([1.7, 1.2, 1.02, .95, .9, .88, .8]), 9), 1, cas); cy = h0 + (alt - h0) * .48; ry = (alt - h0) * .52
    k = 7
    for i in range(k):
        a = i / k * PI2 + rng.uniform(-.3, .3); e = rng.uniform(-.05, 1.25); q = np.array([math.cos(a) * math.cos(e) * copa * .72, cy - h0 + math.sin(e) * ry * .8, math.sin(a) * math.cos(e) * copa * .72]) * rng.uniform(.8, 1.05)
        u = np.linspace(0, 1, 6)[:, None]; B_ = topo + q * u + np.array([0, 1, 0]) * np.sin(u * math.pi) * .1 * alt * .3; p.poe(*tubo(B_, r0 * np.linspace(.6, .16, 6), 6), 1, cas)
        for j in range(floc // k):
            s = B_[rng.integers(2, 6)]; g = rng.normal(size=3); g[1] = abs(g[1]) * .8; g = g / np.linalg.norm(g) * copa * rng.uniform(.3, .55); e2 = s + g
            p.poe(*tubo(np.stack([s, s + g * .5 + rng.normal(0, .03, 3), e2]), [r0 * .22, r0 * .14, r0 * .06], 4), 1, cas); tips.append(e2)
    C = np.array(tips); _pufe(rng, C, copa * rng.uniform(.26, .42, len(C)), n * 4, folha, base, p)
    if fruta:
        D = rng.normal(size=(fruta, 3)); D[:, 1] = D[:, 1] * .6 - .1; D /= np.linalg.norm(D, axis=1)[:, None]; c = C[rng.integers(0, len(C), fruta)]
        V, F = esferas(c + D * copa * .33, rng.uniform(.042, .055, fruta), 8, 6); p.poe(V, F, 2, (.95, .33, .02))
    return p.malha(f'arvore{seed}', mats)
def araucaria(seed, mats, alt=9.):
    rng = np.random.default_rng(seed); p = Peca(); cas = (.13, .1, .08); h = np.linspace(0, alt * .95, 9); p.poe(*tubo(np.stack([np.sin(h * .3) * .08, h, np.cos(h * .4) * .06], -1), np.linspace(.2, .08, 9), 9), 1, cas)
    tuf = []
    for an, (f, L, sob) in enumerate([(.62, 1.5, .1), (.7, 2.2, .35), (.78, 2.35, .5), (.85, 2.0, .6), (.91, 1.5, .7), (.96, .9, .8)]):
        m = 8
        for i in range(m):
            a = (i + rng.uniform(-.25, .25) + an * .5) / m * PI2; l = L * rng.uniform(.8, 1.1); u = np.linspace(0, 1, 7); d = np.array([math.cos(a), 0, math.sin(a)])
            B_ = d * (u * l)[:, None] + np.array([0, 1, 0]) * (alt * f - .25 * np.sin(u * math.pi) * l * .4 + sob * l * u ** 2.2 * .55)[:, None]; p.poe(*tubo(B_, np.linspace(.05, .02, 7), 5), 1, cas)
            tuf += [B_[-1], B_[-2] + rng.normal(0, .07, 3)] + [B_[-1] + rng.normal(0, .16, 3) + [0, .04, 0] for _ in range(3)]
    _pufe(rng, np.array(tuf), .27, 170, .13, (.035, .085, .035), p, .6, .22); return p.malha(f'arauc{seed}', mats)
def palmeira(seed, mats, alt=3.4, nf=20, L=1.35):
    rng = np.random.default_rng(seed); p = Peca(); m = 108; u = np.linspace(0, 1, m); cur = rng.uniform(.1, .35); an = np.arange(m) % 4; ra = .043 + .02 * (1 - u) + .03 * np.exp(-u * 16) + .0055 * (an == 3) - .003 * (an == 0)
    P = np.stack([cur * u ** 2, alt * u, .1 * np.sin(u * 2)], -1); p.poe(*tubo(P, ra, 12), 1, np.tile(np.array([.17, .145, .115]) * (np.array([.5, .95, 1.08, 1.15])[an] * rng.uniform(.8, 1.15, m))[:, None], (12, 1))); p.poe(*tubo(np.stack([P[-1] + [0, y, 0] for y in (-.34, -.2, -.05, .06)]), [.046, .058, .05, .02], 10), 1, (.12, .2, .05)); topo = P[-1]
    for i in range(nf):
        a = i * 2.39996 + rng.uniform(-.2, .2); el = 1.25 - 1.55 * (i / nf) + rng.uniform(-.1, .1); l = L * rng.uniform(.85, 1.1); q = 34; w = np.linspace(0, 1, q); ang = el - 1.5 * w ** 1.35
        dx = np.cumsum(np.cos(ang)) / q * l; dy = np.cumsum(np.sin(ang)) / q * l; d = np.array([math.cos(a), 0, math.sin(a)]); lado = np.array([-math.sin(a), 0, math.cos(a)])
        S = topo + d * dx[:, None] + np.array([0, 1, 0]) * dy[:, None]; p.poe(*tubo(S[::3], np.linspace(.018, .005, len(S[::3])), 4), 0, (.12, .17, .04))
        T = np.gradient(S, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; ll = l * .3 * np.sin(np.clip(w * .92 + .1, 0, 1) * math.pi) ** .6
        for sg in (-1, 1):
            b = S[2:]; t = T[2:]; k = ll[2:, None]; dir = lado * sg * .8 + t * .6 + rng.normal(0, .05, b.shape); m = b + dir * k * .55 + [0, .02, 0]; e = b + dir * k - np.array([0, 1, 0]) * k * .38; wd = t * .017
            V = np.stack([b - wd, b + wd, m + wd * 1.1, m - wd * 1.1, e], 1).reshape(-1, 3); o = np.arange(len(b))[:, None] * 5
            p.poe(V, [o + [0, 1, 2, 3], o + [3, 2, 4]], 0, np.repeat(_tom(rng, len(b), (.06, .135, .03), .15), 5, 0))
    return p.malha(f'palmeira{seed}', mats)
def arbusto(seed, mats, r=.38, cor=None, n=1500, flor=170):
    rng = np.random.default_rng(seed); p = Peca(); C = rng.normal(0, .35, (9, 3)) * r; C[:, 1] = abs(C[:, 1]) + r * .5; _pufe(rng, C, r * .55, n // 9, .055, (.05, .1, .028), p, .8)
    if cor:
        D = rng.normal(size=(flor, 3)); D[:, 1] = abs(D[:, 1]); D /= np.linalg.norm(D, axis=1)[:, None]; P = C[rng.integers(0, 9, flor)] + D * r * .56
        for k in range(3): V, F = folhas(P + rng.normal(0, .006, P.shape), D + rng.normal(0, .5, D.shape), .062, .85, rng); p.poe(V, F, 0, np.repeat(_tom(rng, flor, cor, .15), 4, 0))
    return p.malha(f'arbusto{seed}', mats)
def canteiro(seed, mats, cor, r=.3, n=46):
    rng = np.random.default_rng(seed); p = Peca(); a = rng.uniform(0, PI2, n); q = np.sqrt(rng.uniform(0, 1, n)) * r; b = np.stack([np.cos(a) * q, rng.uniform(.07, .15, n), np.sin(a) * q], -1)
    _pufe(rng, b * [1, .55, 1], .055, 9, .06, (.05, .11, .03), p)
    for k in range(6):
        f = k / 6 * PI2; d = np.stack([np.cos(f + a), a * 0 + .25, np.sin(f + a)], -1); V, F = folhas(b + d * .016, np.array([0, 1, 0]) + d * -.4 + rng.normal(0, .12, d.shape), .036, .75, rng); p.poe(V, F, 0, np.repeat(_tom(rng, n, cor, .12), 4, 0))
    V, F = esferas(b + [0, .008, 0], .007, 5, 4); p.poe(V, F, 0, (.8, .5, .05)); return p.malha(f'canteiro{seed}', mats)
def capim(seed, mats, r=.22, n=170, h=.075, base=(.075, .14, .03), abre=.5, larg=.0065):
    rng = np.random.default_rng(seed); p = Peca(); a = rng.uniform(0, PI2, n); q = np.sqrt(rng.uniform(0, 1, n)) * r; b = np.stack([np.cos(a) * q, a * 0 - .01, np.sin(a) * q], -1)
    f = rng.uniform(0, PI2, n); d = np.stack([np.cos(f), f * 0, np.sin(f)], -1); w = np.stack([-np.sin(f), f * 0, np.cos(f)], -1) * larg; H = h * rng.uniform(.5, 1.3, n)[:, None]; up = np.array([0, 1, 0]); i = abre * rng.uniform(.2, 1, (n, 1))
    m = b + up * H * .6 + d * H * i * .35; e = b + up * H + d * H * i; V = np.stack([b - w, b + w, m + w * .8, m - w * .8, e], 1).reshape(-1, 3); o = np.arange(n)[:, None] * 5
    c = _tom(rng, n, base, .22); p.poe(V, [o + [0, 1, 2, 3], o + [3, 2, 4]], 0, (np.repeat(c, 5, 0).reshape(n, 5, 3) * np.array([.45, .45, .9, .9, 1.35])[None, :, None]).reshape(-1, 3)); return p.malha(f'capim{seed}', mats)
