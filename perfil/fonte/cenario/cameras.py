"""Calcula cameras.json a partir de traco.json. Uso: python cameras.py"""
import json, numpy as np, os
A = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(A + '/traco.json'))
L = np.array(T['linha'])  # s,x,y,z,tx,tz

def projeta(P, pos, alvo, fov, asp):
    pos, alvo = np.array(pos, float), np.array(alvo, float)
    f = alvo - pos; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    d = P - pos; z = d @ f; k = np.tan(np.radians(fov) / 2)
    return np.stack([d @ r / z / k / asp, d @ u / z / k, z], -1)

def trecho(a, b):
    m = L[(L[:, 0] >= a) & (L[:, 0] <= b)]
    o = []
    for lado in (-.66, .66):
        for h in (0.2, 1.3):
            o.append(np.stack([m[:, 1] + m[:, 5] * lado, m[:, 2] + h, m[:, 3] - m[:, 4] * lado], -1))
    return np.concatenate(o)

cams = [dict(nome='geral', arquivo='img/geral.jpg', pos=[1.2, 16.8, 23.4], alvo=[1.2, 7.473, 3.4], fov=61, larg=1800, alt=2400, agua='img/geral-agua.png')]
N = 10; tot = T['total']; faixa = np.linspace(-2.7, tot - 1.5, N + 1)
for i in range(N):
    a, b = max(-2.7, faixa[i] - 1.2), min(tot, faixa[i + 1] + 1.2)
    P = trecho(a, b); ini, fim = P[0], trecho(a, b)[len(P) // 4 - 1]
    ch = np.array([fim[0] - ini[0], fim[2] - ini[2]]); ch /= np.linalg.norm(ch)
    if ch[1] > 0: ch = -ch
    d = ch * abs(ch[1]) * 1.0 + np.array([0, -1]) * .75; d /= np.linalg.norm(d)
    fov, asp, el = 52, 1100 / 1500, np.radians(37)
    c = (P.max(0) + P.min(0)) / 2; melhor = None
    for D in np.arange(8, 30, .25):
        f = np.array([d[0] * np.cos(el), -np.sin(el), d[1] * np.cos(el)])
        for _ in range(4):
            pos = c - f * D
            q = projeta(P, pos, c, fov, asp)
            mx = (q[:, 0].max() + q[:, 0].min()) / 2; my = (q[:, 1].max() + q[:, 1].min()) / 2
            r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
            c = c + r * mx * D * np.tan(np.radians(fov) / 2) * asp + u * (my + .12) * D * np.tan(np.radians(fov) / 2)
        if (q[:, 2] > .5).all() and abs(q[:, 0]).max() < .84 and abs(q[:, 1]).max() < .84: break
    cams.append(dict(nome=f'perto-{i+1}', arquivo=f'img/perto-{i+1}.jpg', pos=[round(float(v), 3) for v in pos], alvo=[round(float(v), 3) for v in c], fov=fov, larg=1100, alt=1500, s0=round(float(a), 2), s1=round(float(b), 2), agua=''))
g = T['chegada']
cams.append(dict(nome='chegada', arquivo='img/chegada.jpg', pos=[4.0, 9.8, 1.6], alvo=[5.3, 7.7, -14.0], fov=56, larg=1100, alt=1500, s0=83.0, s1=round(tot, 2), agua=''))
json.dump(cams, open(A + '/cameras.json', 'w'), indent=1)
for c in cams:
    a, b = c.get('s0', -2.7), c.get('s1', tot); q = projeta(trecho(a, b), c['pos'], c['alvo'], c['fov'], c['larg'] / c['alt'])
    m = T['monumento']; t = projeta(np.array([[m['x'], m['topo'], m['z']]]), c['pos'], c['alvo'], c['fov'], c['larg'] / c['alt'])[0]
    print(c['nome'], c['pos'], c['alvo'], a, b, 'x', q[:, 0].min().round(2), q[:, 0].max().round(2), 'y', q[:, 1].min().round(2), q[:, 1].max().round(2), 'cristo', t.round(2))
