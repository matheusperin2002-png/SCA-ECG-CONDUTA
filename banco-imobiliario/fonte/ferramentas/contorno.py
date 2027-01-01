"""Transforma uma imagem (logo escura em fundo claro) em caminho de desenho: python3 ferramentas/contorno.py imagem largura_final [tolerancia]"""
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('L'); larg = float(sys.argv[2]); tol = float(sys.argv[3]) if len(sys.argv) > 3 else .5
W, H = im.size; p = list(im.tobytes()); nivel = 170.5
v = lambda x, y: p[y * W + x] - nivel if 0 <= x < W and 0 <= y < H else 85
liga = {}
def ponto(a, b):
    a, b = sorted((a, b))
    (x0, y0), (x1, y1) = a, b; f, g = v(*a), v(*b); t = f / (f - g); return (round(x0 + (x1 - x0) * t, 3), round(y0 + (y1 - y0) * t, 3))
for y in range(-1, H):
    for x in range(-1, W):
        c = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]; d = [v(*q) < 0 for q in c]
        e = [ponto(c[i], c[(i + 1) % 4]) if d[i] != d[(i + 1) % 4] else None for i in range(4)]
        entra = [i for i in range(4) if e[i] and not d[i]]; sai = [i for i in range(4) if e[i] and d[i]]
        for s in sai:                                            # anda com o escuro sempre do mesmo lado
            n = min(entra, key=lambda i: (s - i) % 4); liga[e[s]] = e[n]
def dist(q, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]; n = (dx * dx + dy * dy) ** .5
    return abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / n if n else ((q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2) ** .5
def simplifica(l):
    if len(l) < 3: return l
    i, d = max(((i, dist(l[i], l[0], l[-1])) for i in range(1, len(l) - 1)), key=lambda t: t[1])
    return simplifica(l[:i + 1])[:-1] + simplifica(l[i:]) if d > tol else [l[0], l[-1]]
sys.setrecursionlimit(9000)
formas = []
while liga:
    a = next(iter(liga)); l = [a]
    while l[-1] in liga: l.append(liga.pop(l[-1]))
    if len(l) < 12: continue
    k = max(range(len(l)), key=lambda i: (l[i][0] - l[0][0]) ** 2 + (l[i][1] - l[0][1]) ** 2)
    formas.append(simplifica(l[:k + 1])[:-1] + simplifica(l[k:])[:-1])
xs = [q[0] for f in formas for q in f]; ys = [q[1] for f in formas for q in f]; e = larg / (max(xs) - min(xs)); x0, y0 = min(xs), min(ys)
n = lambda z: ('%.2f' % z).rstrip('0').rstrip('.')
print(len(formas), sum(map(len, formas)), 'altura', round((max(ys) - y0) * e, 2), file=sys.stderr)
print(''.join('M' + 'L'.join(f'{n((a - x0) * e)} {n((b - y0) * e)}' for a, b in f) + 'Z' for f in formas))
