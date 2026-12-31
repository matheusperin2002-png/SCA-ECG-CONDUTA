"""Ferramentas: malhas com numpy, materiais e espalhador de instancias. Coordenadas do JOGO (x, y cima, z)."""
import bpy, numpy as np, math
PI2 = math.pi * 2
R = np.random.default_rng(2027)
def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Peca:
    """Junta geometria: verts em coordenadas do jogo, faces, material e cor por vertice."""
    def __init__(s): s.V, s.F, s.C, s.n = [], [], [], 0
    def poe(s, V, F, mat=0, cor=(1, 1, 1)):
        V = np.asarray(V, float).reshape(-1, 3); C = np.asarray(cor, float)
        if C.ndim == 1: C = np.tile(C[:3], (len(V), 1))
        s.V.append(V); s.C.append(C)
        for f in (F if isinstance(F, list) else [F]): s.F.append((np.asarray(f, int) + s.n, mat))
        s.n += len(V); return s
    def malha(s, nome, mats, liso=True):
        V = np.concatenate(s.V); C = np.concatenate(s.C)
        me = bpy.data.meshes.new(nome); me.vertices.add(len(V))
        me.vertices.foreach_set('co', np.stack([V[:, 0], -V[:, 2], V[:, 1]], -1).astype('f').ravel())
        L = np.concatenate([f.ravel() for f, _ in s.F]); k = np.concatenate([np.full(len(f), f.shape[1]) for f, _ in s.F])
        mi = np.concatenate([np.full(len(f), m) for f, m in s.F])
        me.loops.add(len(L)); me.loops.foreach_set('vertex_index', L.astype('i'))
        me.polygons.add(len(k)); me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(k)[:-1]]).astype('i'))
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', mi.astype('i')); me.update(calc_edges=True)
        a = me.attributes.new('cor', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1))], 1).astype('f').ravel())
        if liso: me.shade_smooth()
        else: me.shade_flat()
        me.validate(); return me
    def objeto(s, nome, mats, liso=True, col=None):
        return poe_obj(nome, s.malha(nome, mats, liso), col)

def poe_obj(nome, dado, col=None, pos=(0, 0, 0)):
    o = bpy.data.objects.new(nome, dado); (col or bpy.context.scene.collection).objects.link(o)
    o.location = (pos[0], -pos[2], pos[1]); return o

# ---------- formas ----------
def grade(nu, nv, fecha_u=False):
    i, j = np.meshgrid(np.arange(nu if fecha_u else nu - 1), np.arange(nv - 1), indexing='ij'); k = (i + 1) % nu
    return np.stack([i * nv + j, k * nv + j, k * nv + j + 1, i * nv + j + 1], -1).reshape(-1, 4)
def tubo(P, r, n=8, tampa=True):
    P = np.asarray(P, float); r = np.broadcast_to(np.asarray(r, float), (len(P),)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    ref = np.array([0, 0, 1.]) if abs(T[:, 2]).mean() < .8 else np.array([1., 0, 0])
    A = np.cross(T, ref); A /= np.linalg.norm(A, axis=1)[:, None] + 1e-9; Bn = np.cross(T, A)
    a = np.arange(n) / n * PI2
    V = P[None] + (np.cos(a)[:, None, None] * A[None] + np.sin(a)[:, None, None] * Bn[None]) * r[None, :, None]
    V = V.reshape(-1, 3); F = [grade(n, len(P), True)]
    if tampa: m = len(P); F += [np.arange(n)[None] * m, np.arange(n)[::-1][None] * m + m - 1]
    return V, F
def esfera(c, r, n=10, m=7):
    a = np.arange(n) / n * PI2; b = np.linspace(0, math.pi, m)
    A, B_ = np.meshgrid(a, b, indexing='ij'); r = np.broadcast_to(np.asarray(r, float), (3,))
    return np.stack([np.sin(B_) * np.cos(A) * r[0], np.cos(B_) * r[1], np.sin(B_) * np.sin(A) * r[2]], -1).reshape(-1, 3) + np.asarray(c), [grade(n, m, True)]
def esferas(C, r, n=8, m=5):
    C = np.asarray(C, float); v, f = esfera((0, 0, 0), 1, n, m); r = np.broadcast_to(np.asarray(r, float), (len(C),))
    return (v[None] * r[:, None, None] + C[:, None]).reshape(-1, 3), (f[0][None] + np.arange(len(C))[:, None, None] * len(v)).reshape(-1, 4)
def giro(perfil, n=96, c=(0, 0, 0)):
    """solido de revolucao: perfil [(r, y)]"""
    p = np.asarray(perfil, float); a = np.arange(n) / n * PI2
    V = np.stack([np.cos(a)[:, None] * p[None, :, 0], np.broadcast_to(p[None, :, 1], (n, len(p))), np.sin(a)[:, None] * p[None, :, 0]], -1).reshape(-1, 3)
    return V + np.asarray(c), [grade(n, len(p), True)[:, ::-1]]
def caixa(c, t, ry=0, b=.02):
    """caixa com quinas quebradas: centro da base c, tamanho t (x, y, z)"""
    x, y, z = t[0] / 2, t[1], t[2] / 2; b = min(b, x * .4, z * .4, y * .4)
    anel = lambda e, h: [[x - e, h, z - e - b], [x - e - b, h, z - e], [-x + e + b, h, z - e], [-x + e, h, z - e - b], [-x + e, h, -z + e + b], [-x + e + b, h, -z + e], [x - e - b, h, -z + e], [x - e, h, -z + e + b]]
    V = np.array(anel(0, 0) + anel(0, y - b) + anel(b, y), float); i = np.arange(8); k = (i + 1) % 8
    F = [np.concatenate([np.stack([i + o, k + o, k + o + 8, i + o + 8], -1) for o in (0, 8)]), np.arange(16, 24)[None], np.arange(8)[::-1][None]]
    s, q = math.sin(ry), math.cos(ry); V = np.stack([V[:, 0] * q + V[:, 2] * s, V[:, 1], -V[:, 0] * s + V[:, 2] * q], -1)
    return V + np.asarray(c, float), F
def folhas(P, N, tam, larg=.5, rng=R):
    """folhinhas dobradas (4 pontos) em P, viradas para N"""
    n = len(P); N = N / (np.linalg.norm(N, axis=1)[:, None] + 1e-9); q = rng.normal(size=(n, 3)); A = np.cross(N, q); A /= np.linalg.norm(A, axis=1)[:, None] + 1e-9
    B_ = np.cross(N, A); t = np.broadcast_to(np.asarray(tam, float), (n,))[:, None] * rng.uniform(.7, 1.25, (n, 1)); d = N * t * .18
    V = np.stack([P - A * t * .5, P + B_ * t * larg * .5 + d, P + A * t * .5 - d * .6, P - B_ * t * larg * .5 + d], 1).reshape(-1, 3)
    return V, np.arange(n * 4).reshape(-1, 4)

# ---------- materiais ----------
class Nos:
    def __init__(s, nt): s.t = nt
    def no(s, tipo, ent={}, **p):
        n = s.t.nodes.new(tipo)
        for k, v in p.items(): setattr(n, k, v)
        for k, v in ent.items():
            q = n.inputs[k]
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, q)
            else: q.default_value = v
        return n
    def mix(s, f, a, b, modo='MIX'):
        c = lambda v: tuple(v) + (1,) if isinstance(v, (tuple, list)) and len(v) == 3 else v
        return s.no('ShaderNodeMix', {0: f, 6: c(a), 7: c(b)}, data_type='RGBA', blend_type=modo).outputs[2]
    def ruido(s, esc, det=4, coord=None, rug=.55):
        e = {'Scale': esc, 'Detail': det, 'Roughness': rug}
        e['Vector'] = coord if coord is not None else s.pos(); return s.no('ShaderNodeTexNoise', e).outputs[0]
    def pos(s): return s.no('ShaderNodeNewGeometry').outputs['Position']
    def obj(s): return s.no('ShaderNodeTexCoord').outputs['Object']
    def faixa(s, v, a, b, c=0., d=1.): return s.no('ShaderNodeMapRange', {0: v, 1: a, 2: b, 3: c, 4: d}, interpolation_type='SMOOTHSTEP').outputs[0]
    def conta(s, op, a, b=0.): return s.no('ShaderNodeMath', {0: a, 1: b}, operation=op).outputs[0]
    def cor(s, nome='cor'): return s.no('ShaderNodeAttribute', attribute_name=nome).outputs['Color']
    def sorte(s): return s.no('ShaderNodeObjectInfo').outputs['Random']
    def rampa(s, v, pts, inter='LINEAR'):
        n = s.no('ShaderNodeValToRGB', {0: v}); r = n.color_ramp; r.interpolation = inter
        while len(r.elements) < len(pts): r.elements.new(.5)
        for e, (p, c) in zip(r.elements, pts): e.position = p; e.color = tuple(c) + (1,)
        return n.outputs[0]
    def bump(s, h, forca=.3, dist=.02, nrm=None):
        e = {'Height': h, 'Strength': forca, 'Distance': dist}
        if nrm is not None: e['Normal'] = nrm
        return s.no('ShaderNodeBump', e).outputs[0]
    def pbr(s, cor, rug=.7, **e):
        d = {'Base Color': tuple(cor) + (1,) if isinstance(cor, tuple) and len(cor) == 3 else cor, 'Roughness': rug}; d.update({k.replace('_', ' '): v for k, v in e.items()})
        return s.no('ShaderNodeBsdfPrincipled', d).outputs[0]
    def soma(s, a, b): return s.no('ShaderNodeAddShader', {0: a, 1: b}).outputs[0]
    def mist(s, f, a, b): return s.no('ShaderNodeMixShader', {0: f, 1: a, 2: b}).outputs[0]
    def luz(s, cor, f): return s.no('ShaderNodeEmission', {'Color': tuple(cor) + (1,) if isinstance(cor, tuple) and len(cor) == 3 else cor, 'Strength': f}).outputs[0]
NEVOA = dict(cor=(.055, .072, .12), ini=42., k=.0062, maxi=.95)
def material(nome, f, amostra_luz=None, nevoa=True):
    m = bpy.data.materials.new(nome); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); n = Nos(nt); sh = f(n)
    if nevoa:  # nevoa por distancia, barata e sem ruido
        d = n.no('ShaderNodeCameraData').outputs['View Distance']; x = n.conta('MULTIPLY', n.conta('MAXIMUM', n.conta('SUBTRACT', d, NEVOA['ini']), 0.), -NEVOA['k'])
        fac = n.conta('MULTIPLY', n.conta('SUBTRACT', 1., n.conta('EXPONENT', x)), NEVOA['maxi'])
        fac = n.conta('MULTIPLY', fac, n.no('ShaderNodeLightPath').outputs['Is Camera Ray'])
        sh = n.mist(fac, sh, n.luz(NEVOA['cor'], 1.))
    n.no('ShaderNodeOutputMaterial', {0: sh})
    if amostra_luz: m.cycles.emission_sampling = amostra_luz
    return m

def espalha(nome, moldes, P, rot, esc, idx, tom=None):
    """instancia moldes (malhas) nos pontos P (jogo). rot: (inclina_x, giro_y, inclina_z)"""
    P = np.asarray(P, float).reshape(-1, 3)
    if not len(P): return
    col = bpy.data.collections.new(nome)
    for i, m in enumerate(moldes): col.objects.link(bpy.data.objects.new(f'{nome}-{i:03d}', m))
    me = bpy.data.meshes.new(nome); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1).astype('f').ravel())
    n = len(P); rot = np.broadcast_to(np.asarray(rot, float), (n, 3)); e = np.asarray(esc, float); e = np.broadcast_to(e[:, None] if e.ndim == 1 else e, (n, 3))
    for k, t, d, c in (('rot', 'FLOAT_VECTOR', np.stack([rot[:, 0], -rot[:, 2], rot[:, 1]], -1), 'vector'), ('esc', 'FLOAT_VECTOR', e[:, [0, 2, 1]], 'vector'), ('qual', 'INT', np.broadcast_to(idx, (n,)), 'value')):
        a = me.attributes.new(k, t, 'POINT'); a.data.foreach_set(c, np.ascontiguousarray(d, dtype='i' if t == 'INT' else 'f').ravel())
    if tom is not None: a = me.attributes.new('tom', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([np.asarray(tom, float), np.ones((n, 1))], 1).astype('f').ravel())
    o = poe_obj(nome, me); g = bpy.data.node_groups.new(nome, 'GeometryNodeTree')
    g.interface.new_socket('G', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('G', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = g.nodes; i = N.new('NodeGroupInput'); s = N.new('NodeGroupOutput'); p = N.new('GeometryNodeInstanceOnPoints'); c = N.new('GeometryNodeCollectionInfo')
    c.inputs[0].default_value = col; c.inputs['Separate Children'].default_value = True; c.inputs['Reset Children'].default_value = True
    ln = g.links.new; ln(i.outputs[0], p.inputs['Points']); ln(c.outputs[0], p.inputs['Instance']); p.inputs['Pick Instance'].default_value = True
    for k, t, q in (('rot', 'FLOAT_VECTOR', 'Rotation'), ('esc', 'FLOAT_VECTOR', 'Scale'), ('qual', 'INT', 'Instance Index')):
        a = N.new('GeometryNodeInputNamedAttribute'); a.data_type = t; a.inputs[0].default_value = k; ln([x for x in a.outputs if x.enabled][0], p.inputs[q])
    ln(p.outputs[0], s.inputs[0]); o.modifiers.new('esp', 'NODES').node_group = g; return o
