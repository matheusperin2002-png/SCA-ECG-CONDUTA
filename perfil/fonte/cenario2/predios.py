"""Predios da area real, em coordenadas do jogo. Medidas do mapa; fachadas pelas fotos (hotel, letreiro, coberturas, quiosque) ou volumes plausiveis (casas)."""
from base import *
import obras as ob
VY = 1.3  # altura um pouco exagerada, para a cidade nao sumir ao lado das pessoinhas
def quadro(P):
    """contorno de 4 pontos -> centro, direcao do lado maior, comprimento, fundo"""
    P = np.asarray(P, float); a, b = P[1] - P[0], P[2] - P[1]; c = P.mean(0); la, lb = np.linalg.norm(a), np.linalg.norm(b)
    return (c, a / la, la, lb) if la >= lb else (c, b / lb, lb, la)
def zinco(p, a, b, c, d, mat, cor, rng, passo=.16):
    """agua de fibrocimento ou metal ondulado: a-b cumeeira, d-c beiral"""
    a, b, c, d = map(np.array, (a, b, c, d)); L = np.linalg.norm(b - a); n = max(6, int(L / passo) * 2); u = np.linspace(0, 1, n + 1)[:, None]; N = np.cross(d - a, b - a); N /= np.linalg.norm(N); N = N if N[1] > 0 else -N; on = (np.arange(n + 1) % 2)[:, None] * .02 * N
    S = [a * (1 - u) + b * u + on, (a * (1 - u) + b * u) * .5 + (d * (1 - u) + c * u) * .5 + on, d * (1 - u) + c * u + on]; V = np.stack(S, 1).reshape(-1, 3); fx = np.repeat(rng.uniform(.82, 1.12, n // 8 + 1), 8)[:n + 1] if n >= 8 else np.ones(n + 1); fx = np.resize(fx, n + 1); p.poe(V, grade(n + 1, 3), mat, (np.asarray(cor)[None] * fx[:, None]).repeat(3, 0))
CLARO = [(.62, .58, .5), (.66, .62, .52), (.55, .5, .42), (.6, .45, .32), (.5, .56, .5), (.52, .56, .62), (.68, .66, .62), (.62, .5, .3), (.45, .3, .24)]
TEL = {'telha': (.42, .17, .085), 'cinza': (.3, .285, .26), 'branco': (.56, .56, .54), 'marrom': (.24, .15, .1), 'azul': (.24, .3, .36)}
def tipo(t):
    t = t or ''; return 'telha' if 'telha' in t else 'branco' if 'branco' in t else 'marrom' if 'marrom' in t else 'azul' if 'azul' in t else 'cinza'
def comum(p, C, u, L, W, y0, h, tp, rng, perto=True, comercio=False, solar=False):
    """casa ou galpao retangular. materiais: 0 parede, 1 telhado, 2 vidro, 3 painel solar"""
    u = np.array([u[0], 0, u[1]]); v = np.array([-u[2], 0, u[0]]); c = np.array([C[0], y0, C[1]]); up = np.array([0, 1, 0]); ry = math.atan2(-u[2], u[0]); cor = np.array(CLARO[rng.integers(len(CLARO))]) * rng.uniform(.8, 1.1); ct = np.array(TEL[tp]) * rng.uniform(.75, 1.2)
    p.poe(*caixa(c - up * .8, (L, h + .8, W), ry, .02), 0, cor); p.poe(*caixa(c - up * .8, (L + .04, .92, W + .04), ry, .02), 0, cor * .45)
    e = .1 if tp != 'telha' else .16; alt = W * (.24 if tp == 'telha' else .1); na = 1 if W < 4.4 else int(math.ceil(W / 3.6))
    for k in range(na):
        w = W / na; o = c + v * ((k + .5) * w - W / 2) + up * h; al = w * (.24 if tp == 'telha' else .11); x = u * (L / 2 + e)
        for s in (-1, 1):
            q = v * s * (w / 2 + (e if (k == 0 and s < 0) or (k == na - 1 and s > 0) else 0)); de = up * (-al * e / (w / 2)); A, B_, C_, D = o - x + up * al, o + x + up * al, o + x + q + de, o - x + q + de
            if tp == 'telha': ob.telhado(p, A, B_, C_, D, 1, ct, rng, .13 if perto else .3)
            else: zinco(p, A, B_, C_, D, 1, ct, rng, .16 if perto else .4)
            p.poe([o + u * s * L / 2 - v * w / 2, o + u * s * L / 2 + v * w / 2, o + u * s * L / 2 + up * al], np.array([[0, 1, 2]]), 0, cor)
        if solar and L > 2:
            for s in (-1, 1)[:1]: q = v * s; a0 = o + up * (al + .035) + q * w * .08; a1 = o + up * (al * .2 + .035) + q * w * .42; f_ = u * L * .36; painel(p, a0 - f_, a0 + f_, a1 + f_, a1 - f_, 3)
    if comercio:  # platibanda e letreiro liso na frente
        s = 1 if v[2] > 0 else -1; p.poe(*caixa(c + v * s * (W / 2 + .03) + up * (h - .12), (L + .06, .42, .08), ry, .01), 0, np.array([(.5, .06, .05), (.08, .16, .4), (.6, .6, .56), (.62, .42, .06), (.1, .32, .16)][rng.integers(5)]))
    lit = lambda: rng.random() < .5; hh = min(h * .55, .62); yb = c + up * h * .3; and_ = 2 if h > 1.6 else 1
    for a in range(and_):
        y = up * (h / and_ * a)
        for d, tam, n in ((v, L, v), (-v, L, -v), (u, W, u), (-u, W, -u)):
            m = max(1, int(tam / 1.15)); fu = W / 2 if tam == L and abs(d @ v) > .5 else L / 2; t = u if abs(d @ v) > .5 else v
            for i in range(m):
                if rng.random() < .18: continue
                porta = i == m // 2 and d is v and a == 0; q = c + y + d * fu + t * ((i + .5) / m - .5) * tam; ob.janela(p, q + up * (0 if porta else h / and_ * .36), .34 if porta else min(.55, tam / m * .5), h / and_ * (.72 if porta else .4), (d[0], d[2]), lit(), rng, porta)
def painel(p, a, b, c, d, mat, nu=0):
    """superficie de paineis solares com moldura clara: a-b em cima, d-c embaixo"""
    a, b, c, d = map(lambda q: np.asarray(q, float), (a, b, c, d)); L, W = np.linalg.norm(b - a), np.linalg.norm(d - a); nu = nu or max(2, int(L / .3)); nv = max(1, int(round(W / .42))); N = np.cross(d - a, b - a); N /= np.linalg.norm(N); N = N if N[1] > 0 else -N
    M = lambda s, t: (a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + c * s) * t
    p.poe([M(0, 0), M(1, 0), M(1, 1), M(0, 1)], np.array([[0, 1, 2, 3]]), 0, (.5, .51, .52)); i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); i, j = i.ravel(), j.ravel(); g, k = .035 / nu * nu / max(nu, 1), .05 / max(nv, 1); g = .06 / nu; V = np.stack([M(s[:, None], t[:, None]) + N * .012 for s, t in ((i / nu + g, j / nv + k), ((i + 1) / nu - g, j / nv + k), ((i + 1) / nu - g, (j + 1) / nv - k), (i / nu + g, (j + 1) / nv - k))], 1).reshape(-1, 3); p.poe(V, np.arange(len(V)).reshape(-1, 4), mat, (.012, .022, .055))
def hotel(p, H0, E, dia=False):
    """Garda Hotel, medido na foto: terreo aberto e tres andares; faixas lisas cor de laranja entre tres grupos de sacadas recuadas
    (uma, duas e duas), peitoril branco, janelinhas quadradas entre elas, casa de maquinas branca e torre laranja no telhado"""
    M = lambda x, y: np.array([x / E, 0, -y / E]); up = np.array([0, 1, 0]); a, b = M(68.7, 110.3), M(91.3, 93.3); u = (b - a) / np.linalg.norm(b - a); v = np.array([-u[2], 0, u[0]]); v = v if v[2] > 0 else -v  # v aponta para o lago
    L = np.linalg.norm(b - a); W = 12.2 / E; h = 13 / E * VY; ry = math.atan2(-u[2], u[0]); y0 = H0; LJ, CR, BR, ES = (.78, .3, .085), (.7, .6, .4), (.8, .79, .76), (.05, .05, .055); rng = np.random.default_rng(4); re = .26
    A = a + up * y0; P = lambda x, y, d=0.: A + u * x * L + up * y * h + v * d; bl = lambda x0, x1, y0_, y1_, d0, d1, cor, q=.004: p.poe(*caixa(P((x0 + x1) / 2, y0_, (d0 + d1) / 2), ((x1 - x0) * L, (y1_ - y0_) * h, abs(d1 - d0)), ry, q), 0, cor)
    T_, F_ = .245, .222; bl(0, 1, T_, 1, -W, -re, (.66, .62, .55)); bl(.03, .97, -.3, T_, -W, -.75, (.5, .44, .36)); bl(0, 1, T_ - .035, T_, -W, .02, BR)
    bl(-.004, 0, T_, 1, -W, 0, CR); bl(1, 1.004, T_, 1, -W, 0, LJ); bl(0, 1, T_, 1, -W - .02, -W, LJ); topo3 = T_ + 3 * F_; bl(0, 1, topo3, 1., -W, 0, LJ); bl(-.008, 1.008, .985, 1.005, -W - .04, .05, LJ); bl(-.006, 1.006, .955, .966, -.02, .025, BR)
    grupos = [(.055, .195, 1), (.3, .562, 2), (.685, .935, 2)]; x = 0
    for g0, g1, n in grupos + [(1, 1, 0)]: bl(x, g0, T_, topo3, -re, 0, LJ); x = g1
    for k in range(3):
        y = T_ + k * F_
        for g0, g1, n in grupos:
            bl(g0, g1, y, y + .05, -re, .035, BR); bl(g0, g1, y + F_ - .012, y + F_, -re, -.02, BR)
            for i in range(n):
                q0 = g0 + (g1 - g0) * i / n; q1 = g0 + (g1 - g0) * (i + 1) / n; c = (q0 + q1) / 2; ob.janela(p, P(c, y + .052, -re + .012), (q1 - q0) * L * .74, F_ * h * .64, (v[0], v[2]), rng.random() < .55, rng)
                if i: bl(q0 - .004, q0 + .004, y, y + F_, -re, 0, BR)
            for yy in (.075, .095): bl(g0, g1, y + yy, y + yy + .0035, .005, .017, ES, .001)
            for q in np.linspace(g0 + .004, g1 - .004, 5 * n + 1): bl(q - .0009, q + .0009, y + .05, y + .097, .005, .016, ES, .001)
        for x in (.222, .272, .597, .65, .965): bl(x - .016, x + .016, y + .098, y + .166, 0, .014, BR); p.poe([P(x + s * .0105, y + t, .0165) for s, t in ((-1, .11), (1, .11), (1, .154), (-1, .154))], np.array([[0, 1, 2, 3]]), 2, np.array((1, .62, .3)) * .7 if rng.random() < .35 else (.004, .006, .01))
        for s in (-.32, .02, .32): ob.janela(p, P(-.0045, y + .07, -W / 2 + s * W), .36, F_ * h * .5, (-u[0], -u[2]), rng.random() < .5, rng)
        for x in np.linspace(.08, .92, 8): ob.janela(p, P(x, y + .07, -W - .022), .36, F_ * h * .5, (-v[0], -v[2]), rng.random() < .5, rng)
    for x in (.03, .25, .43, .62, .81, .97): p.poe(*tubo([P(x, -.1, -.1), P(x, T_ - .03, -.1)], .055, 10), 0, BR)
    for x in np.linspace(.14, .86, 5): ob.janela(p, P(x, .012, -.735), .8, T_ * h * .74, (v[0], v[2]), True, rng)
    bl(.36, .74, 1., 1.09, -W * .8, -W * .25, BR); bl(.53, .77, 1., 1.25, -W * .72, -W * .28, LJ); bl(.528, .531, 1., 1.25, -W * .72, -W * .28, BR); bl(.525, .775, 1.245, 1.262, -W * .73, -W * .27, LJ)
    q = [M(89.5, 110.3), M(106.1, 130.2), M(115.1, 123.0), M(98.4, 103.0)]; cc = sum(q) / 4; d = q[1] - q[0]; l2 = np.linalg.norm(d); d /= l2; w2 = np.linalg.norm(q[2] - q[1]); p.poe(*caixa(cc + up * (y0 - 1), (l2, h * .5 + 1, w2), math.atan2(-d[2], d[0]), .02), 0, CR); p.poe(*caixa(cc + up * (y0 + h * .5), (l2 + .08, .07, w2 + .08), math.atan2(-d[2], d[0]), .01), 0, (.5, .49, .46))
    return dict(frente=P(.5, 0), u=u, v=v, L=L, h=h, topo=P(.65, 1.0, -W * .2), luz=[P(x, .2, -.4) for x in (.14, .34, .52, .72, .9)], up=[P(x, T_ + .02, .2) for x in (.025, .247, .623, .955)], P=P)
def predio2(p, C, u, L, W, y0, E):
    """predio de tijolo e bege, quatro andares com o ultimo recuado, atras e a esquerda do hotel (visto em duas fotos)"""
    u = np.array([u[0], 0, u[1]]); v = np.array([-u[2], 0, u[0]]); v = v if v[2] > 0 else -v; up = np.array([0, 1, 0]); ry = math.atan2(-u[2], u[0]); c = np.array([C[0], y0, C[1]]); rng = np.random.default_rng(12); TJ, BG = (.36, .12, .07), (.6, .52, .4); ha = 3.1 / E * VY; L, W = min(L, 4.6), min(max(W, 2.2), 3.)
    p.poe(*caixa(c - up, (L, 3 * ha + 1, W), ry, .02), 0, BG); p.poe(*caixa(c + up * 3 * ha, (L * .62, ha, W * .8), ry, .02), 0, BG); p.poe(*caixa(c + up * 4 * ha, (L * .7, .09, W * .9), ry, .01), 0, TJ); p.poe(*caixa(c + up * (3 * ha - .03), (L + .06, .1, W + .06), ry, .01), 0, BG)
    for x in (-.5, -.02, .5): p.poe(*caixa(c + u * x * L - up * .5, (.34, ha * (3.35 if x else 4.1) + .5, W + .12), ry, .01), 0, TJ)
    for k in range(4):
        for x in (-.36, -.2, .16, .34) if k < 3 else (-.17, .17): q = c + u * x * L + up * k * ha; d = W / 2 if k < 3 else W * .4; ob.janela(p, q + v * (d + .01) + up * ha * .2, .42, ha * .55, (v[0], v[2]), rng.random() < .5, rng); p.poe(*caixa(q + v * (d + .1), (.6, ha * .3, .2), ry, .01), 0, (.62, .6, .56))
def cobertura(p, P, E, Hf, alto=3.5):
    """cobertura solar do estacionamento: placa inclinada sobre postes no eixo"""
    Q = np.asarray(P, float); C, u, L, W = quadro(Q); U = np.array([u[0], 0, -u[1]]); V = np.array([-U[2], 0, U[0]]); c = np.array([C[0], 0, -C[1]]) / E; L, W = L / E, W / E * 1.12; y = Hf + alto / E * VY; up = np.array([0, 1, 0]); a = c + up * (y + .17); b = c + up * (y - .06); l = U * L / 2; w = V * W / 2
    painel(p, a - l - w, a + l - w, b + l + w, b - l + w, 3, 24); p.poe([a - l - w - up * .03, a + l - w - up * .03, b + l + w - up * .03, b - l + w - up * .03], np.array([[0, 1, 2, 3]]), 0, (.3, .31, .32))
    for s in np.linspace(-.44, .44, 7): o = c + U * s * L; p.poe(*tubo([o + up * (Hf - .3), o + up * (y + .03)], .035, 8), 0, (.55, .56, .57)); p.poe(*tubo([o - w * .9 + up * (y + .13), o + w * .9 + up * (y - .08)], .022, 6), 0, (.55, .56, .57)); p.poe(*giro([(0, 0), (.09, 0), (.09, .07), (0, .07)], 10, o + up * Hf), 0, (.6, .59, .56))
    return [c + U * s * L + up * (y - .16) for s in (-.33, 0, .33)]
def quiosque(p, q, E, y):
    """quiosque do parque: telhado de quatro aguas de telha, estrutura verde, e o deque coberto sobre pilares na agua com guarda-corpo branco"""
    up = np.array([0, 1, 0]); out = []; M = lambda P: np.array([P[0] / E, 0, -P[1] / E]); rng = np.random.default_rng(8)
    for P, cor, alt, liso in (([(-36.5, -44.7), (-30.9, -49.0), (-26.7, -43.4), (-32.2, -39.2)], (.44, .17, .08), .62, False), ([(-31.6, -38.4), (-25.3, -43.3), (-18.5, -34.6), (-24.8, -29.7)], (.6, .56, .5), .5, True)):
        q = [M(a) for a in P]; c = sum(q) / 4; h = 3.0 / E * VY + .06; topo = c + up * (y + h + alt); b = [c + (a - c) * 1.12 + up * (y + h) for a in q]
        for i in range(4):
            a, d = b[i], b[(i + 1) % 4]; m = (a + d) / 2; t0 = topo + (a - c) * .02 * [1, 0, 1]; t1 = topo + (d - c) * .02 * [1, 0, 1]; co = np.array(cor) if not liso or i % 2 else np.array((.5, .24, .16))
            (ob.telhado(p, t0, t1, d, a, 1, co, rng, .13) if not liso else zinco(p, t0, t1, d, a, 1, co, rng, .13))
        for a in q + [(q[i] + q[(i + 1) % 4]) / 2 for i in range(4)]: a2 = c + (a - c) * .94; p.poe(*tubo([a2 + up * (y - .5), a2 + up * (y + h)], .035, 8), 0, (.09, .3, .16))
        u = (q[1] - q[0]); l = np.linalg.norm(u); u /= l; w = np.linalg.norm(q[2] - q[1]); ry = math.atan2(-u[2], u[0]); p.poe(*caixa(c + up * (y - .09), (l, .1, w), ry, .01), 0, (.33, .2, .11) if liso else (.42, .44, .36)); out.append(c + up * (y + h - .1))
        if not liso: p.poe(*caixa(c + up * y - (q[2] - q[1]) * .2, (l * .7, h * .92, w * .42), ry, .02), 0, (.6, .5, .36))
        else:
            for i in range(1, 4):
                a, d = q[i], q[(i + 1) % 4]; n = 9
                for yy in (.16, .3): p.poe(*tubo([a + up * (y + yy), d + up * (y + yy)], .014, 6), 0, (.8, .8, .78))
                for k in range(n + 1): o = a + (d - a) * k / n; p.poe(*tubo([o + up * y, o + up * (y + .3)], .011, 5), 0, (.8, .8, .78))
            for a in q: p.poe(*tubo([c + (a - c) * .85 - up * .6, c + (a - c) * .85 + up * y], .06, 9), 0, (.36, .37, .33))
    return out
def letreiro(mats, larg=3.1, alt=.56):
    """EU (coracao) L.DO SUL: letras brancas grossas, coracao vermelho, base laranja"""
    import bpy
    fonte = bpy.data.fonts.load('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'); dg = bpy.context.evaluated_depsgraph_get
    def texto(t, tam):
        c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.font = fonte; c.size = tam; c.extrude = .075; c.bevel_depth = .008; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg())); bpy.data.objects.remove(o); return me
    def arr(me): v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); return v.reshape(-1, 3), [np.array([list(q.vertices)]) for q in me.polygons]
    p = Peca(); x = 0; itens = [('EU', .74, 0), (None, .74, 0), ('L.', .74, 0), ('DO', .3, .0), ('SUL', .74, 0)]
    for t, tam, yy in itens:
        if t is None:
            a = np.linspace(0, PI2, 60, endpoint=False); hx = 16 * np.sin(a) ** 3; hy = 13 * np.cos(a) - 5 * np.cos(2 * a) - 2 * np.cos(3 * a) - np.cos(4 * a); k = .0205; P = np.stack([hx * k, hy * k + .33, a * 0], -1); c = np.array([0, .33, 0]); V = np.concatenate([c + (P - c) * e + [0, 0, z] for e, z in ((.02, -.15), (.6, -.14), (.92, -.1), (1, -.04), (1, .04), (.92, .1), (.6, .14), (.02, .15))]).reshape(8, 60, 3).transpose(1, 0, 2).reshape(-1, 3); V[:, 0] += x + 16 * k + .03; p.poe(V, [grade(60, 8, True)], 0, (.62, .015, .02)); x += 32 * k + .09; continue
        V, F = arr(texto(t, tam)); w = V[:, 0].max(); V = np.stack([V[:, 0] + x, V[:, 1] + yy, V[:, 2]], -1); n0 = len(p.V); p.poe(V, F, 0, (.86, .86, .84)); x += w + .05
    W = x - .05; k = larg / W
    p.V = [np.stack([(v[:, 0] - W / 2) * k, v[:, 1] * k + .12, v[:, 2]], -1) for v in p.V]; p.poe(*caixa((0, 0, 0), (larg + .25, .12, .42), 0, .015), 0, (.72, .2, .05)); return p.malha('letreiro', mats, False)
def globo3(mats, h=1.95):
    """poste antigo de tres globos da ilhota e da beira"""
    p = Peca(); f = (.016, .022, .024); p.poe(*giro([(0, 0), (.12, 0), (.12, .06), (.085, .1), (.07, .3), (.045, .36), (.034, .42), (.028, h - .3), (.045, h - .27), (.028, h - .22), (.022, h - .02), (.05, h), (0, h)], 14), 0, f); g = [np.array([0, h + .09, 0])]
    for s in (-1, 1): u = np.linspace(0, 1, 10); p.poe(*tubo(np.stack([s * .25 * np.sin(u * math.pi / 2), h - .4 + .16 * u ** 2, u * 0], -1), .013, 6), 0, f); p.poe(*giro([(0, 0), (.05, .01), (.05, .03), (0, .04)], 10, (s * .25, h - .25, 0)), 0, f); g.append(np.array([s * .25, h - .13, 0]))
    for c in g: p.poe(*esfera(c, (.085, .1, .085), 16, 12), 1, (1, 1, 1)); p.poe(*giro([(.03, .085), (.02, .12), (0, .15)], 8, c), 0, f)
    return p.malha('globo3', mats), g
def alto(mats, h=3.1, br=.38):
    """poste branco alto de duas luminarias em V"""
    p = Peca(); p.poe(*tubo([(0, -.2, 0), (0, h, 0)], [.045, .028], 9), 0, (.72, .73, .74)); g = []
    for s in (-1, 1): p.poe(*tubo([(0, h - .04, 0), (s * br, h + .12, 0)], .018, 6), 0, (.72, .73, .74)); p.poe(*caixa((s * br, h + .1, 0), (.24, .045, .11), 0, .01), 0, (.5, .5, .52)); p.poe(*caixa((s * br, h + .085, 0), (.2, .02, .085), 0, .004), 1, (1, 1, 1)); g.append(np.array([s * br, h + .02, 0]))
    return p.malha('alto', mats), g
