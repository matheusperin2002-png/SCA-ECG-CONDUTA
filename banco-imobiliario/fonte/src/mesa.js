// A mesa: tabuleiro limpo visto de cima, com só as peças, as casinhas e os hotéis em 3D. Não sabe regra nenhuma: mostra o que mandam.
//   const m = Mesa.cria(elemento, {plano, quieto, aoTocar(casa)})
//   m.mostra(V)                       põe tudo no lugar, sem animação. V = {eq:[{peca}], pos, preso, vivo, dono, obra, hip, vez}
//   m.anda(q, de, para, passos, ms)   -> Promise, casa por casa (passos negativo anda para trás)
//   m.pula(q, para, ms)               -> Promise, direto (Pátio)
//   m.brilha(casa)                    destaca uma casa (null tira)
//   m.foca(casa) / m.geral(liga) / m.redimensiona() / m.pausa(bool) / m.destroi() / m.modo
// Toda Promise resolve sempre. Se o 3D falhar, cai sozinha para a mesa plana, com a mesma interface.
(function (raiz) {
'use strict';
const Arte = raiz.Arte;
const TEMA = raiz.TEMA;
const N = 60, H = 9;                                             // 60 casas; meia largura do tabuleiro
const FUNDO_TELA = '#DFE6E8';

const mola = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const agoraMs = () => raiz.performance && performance.now ? performance.now() : Date.now();

// Ponto do tabuleiro. f = casa (pode ser quebrada, entre duas), d = distância da borda de fora (0 a 2; negativa = fora do tabuleiro).
function centro(f) {                                             // casa -> [lado, distância do canto]
  f = ((f % N) + N) % N;
  const lado = Math.floor(f / 15), i = f - lado * 15;
  return [lado, i < 1 ? 1 + i * 1.5 : i > 14 ? 15.5 + (i - 14) * 1.5 : 1.5 + i];
}
const gira = (x, z, s) => { for (; s > 0; s--) [x, z] = [-z, x]; return [x, z]; };
function ponto(f, d = 1) { const [s, a] = centro(f); return gira(H - a, H - d, s); }
function casaEm(x, z) {                                          // o contrário: de um ponto para a casa, ou -1
  for (let s = 0; s < 4; s++) {
    const [u, v] = gira(x, z, (4 - s) % 4);                      // desfaz o giro: u para a direita, v para baixo
    const a = H - u, d = H - v;
    if (d >= -.9 && d <= 2 && a >= 0 && a < 16) { if (a < 2) { if (d >= 0) return s * 15; continue; } return s * 15 + Math.floor(a - 2) + 1; }
  }
  return -1;
}
// Onde cada peça fica dentro da casa, com n peças nela: [ao longo, distância da borda], e o tamanho.
function vagas(c, n, preso) {
  const canto = c % 15 === 0;
  const larg = canto ? 1.7 : .92, fundo = canto ? 1.7 : 1.3, base = canto ? .15 : .1;
  if (preso) { const k = n < 3 ? 1 : n < 5 ? .8 : .6, col = n < 5 ? 2 : 4; return { k, v: Array.from({ length: n }, (_, i) => [(i % col - (Math.min(n, col) - 1) / 2) * (n < 5 ? .6 : .34) - .22, 1.35 - Math.floor(i / col) * .5]) }; }
  if (c === 15) { const k = n < 4 ? .9 : .6; return { k, v: Array.from({ length: n }, (_, i) => i < 5 ? [.78, 1.75 - i * (n < 4 ? .55 : .36)] : [.35 - (i - 5) * .36, .2]) }; }
  const k = n === 1 ? 1.12 : n < 3 ? .92 : n < 5 ? .74 : n < 7 ? .62 : .52;
  const col = canto ? (n < 2 ? 1 : n < 5 ? 2 : n < 7 ? 3 : 4) : n < 3 ? 1 : 2, lin = Math.ceil(n / col);
  return { k, v: Array.from({ length: n }, (_, i) => { const l = Math.floor(i / col), nc = l === lin - 1 ? n - l * col : col; return [(i % col - (nc - 1) / 2) * (larg / col), base + fundo * (l + .5) / lin]; }) };
}

/* ---------- peças em 3D ---------- */

function modelos(T) {
  const mats = new Map();
  const mat = (cor, x = {}) => { const k = cor + JSON.stringify(x); if (!mats.has(k)) mats.set(k, new T.MeshLambertMaterial({ color: cor, ...x })); return mats.get(k); };
  const g = {
    bola: new T.SphereGeometry(1, 20, 14), caixa: new T.BoxGeometry(1, 1, 1), cil: new T.CylinderGeometry(1, 1, 1, 24), cone: new T.ConeGeometry(1, 1, 20), rosca: new T.TorusGeometry(1, .3, 10, 24),
  };
  const poe = (G, forma, cor, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new T.Mesh(g[forma] || forma, mat(cor)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); G.add(m); return m; };
  const torno = (pts, seg = 20) => new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg);
  const clareia = (h, q) => '#' + new T.Color(h).lerp(new T.Color(q > 0 ? '#ffffff' : '#000000'), Math.abs(q)).getHexString();
  const faz = [
    (G, c) => {                                                  // capivara, olhando para a frente (x positivo)
      const e = clareia(c, .12), s = clareia(c, -.25);
      poe(G, 'bola', e, .27, .18, .17, -.04, .25, 0); poe(G, 'bola', e, .15, .125, .115, .2, .37, 0); poe(G, 'caixa', s, .11, .1, .15, .31, .345, 0);
      for (const z of [-.06, .06]) { poe(G, 'bola', s, .03, .035, .025, .13, .49, z); poe(G, 'bola', '#15202B', .016, .016, .016, .24, .42, z * 1.5); }
      for (const [x, z] of [[-.19, -.08], [-.19, .08], [.1, -.08], [.1, .08]]) poe(G, 'cil', s, .038, .15, .038, x, .09, z);
    },
    (G, c) => {                                                  // pinhão
      poe(G, torno([[0, 0], [.1, .01], [.165, .09], [.185, .2], [.165, .33], [.11, .46], [.04, .57], [0, .62]]), c, 1, 1, 1, 0, .03, 0);
      poe(G, torno([[0, 0], [.1, .005], [.168, .085], [.187, .15]]), clareia(c, .55), 1.01, 1, 1.01, 0, .028, 0);
    },
    (G, c) => {                                                  // araucária
      poe(G, 'cil', '#6B4A2F', .035, .46, .035, 0, .25, 0);
      for (const [y, r, q] of [[.36, .17, 5], [.46, .25, 7], [.55, .3, 8]]) for (let i = 0; i < q; i++) { const a = i / q * 6.283 + y * 9; poe(G, 'cil', '#6B4A2F', .012, r, .012, Math.cos(a) * r / 2, y - .03, Math.sin(a) * r / 2, 0, -a, 1.35); poe(G, 'bola', c, .075, .05, .075, Math.cos(a) * r, y + .02, Math.sin(a) * r); }
      poe(G, 'bola', c, .12, .07, .12, 0, .6, 0);
    },
    (G, c) => {                                                  // cuia com bomba
      poe(G, torno([[0, 0], [.07, .005], [.15, .07], [.19, .18], [.175, .3], [.14, .37], [.15, .41], [.125, .41], [.12, .36]]), c, 1, 1, 1, 0, .03, 0);
      poe(G, torno([[.143, .36], [.16, .37], [.16, .425], [.13, .425]]), '#E6E9EC', 1, 1, 1, 0, .03, 0); poe(G, 'bola', '#3F7D3A', .125, .04, .125, 0, .41, 0);
      poe(G, 'cil', '#C9D0D8', .014, .42, .014, .09, .53, 0, 0, 0, -.5); poe(G, 'caixa', '#C9D0D8', .07, .03, .03, .21, .71, 0, 0, 0, .1);
    },
    (G, c) => {                                                  // trator
      poe(G, 'caixa', c, .3, .13, .15, .09, .25, 0); poe(G, 'caixa', c, .17, .1, .2, -.11, .24, 0); poe(G, 'caixa', '#BFE0EE', .145, .17, .17, -.11, .375, 0); poe(G, 'caixa', c, .19, .03, .21, -.11, .475, 0);
      poe(G, 'cil', '#20242B', .014, .15, .014, .15, .38, 0);
      for (const z of [-.13, .13]) { poe(G, 'cil', '#20242B', .145, .07, .145, -.13, .165, z, Math.PI / 2); poe(G, 'cil', '#fff', .06, .075, .06, -.13, .165, z, Math.PI / 2); poe(G, 'cil', '#20242B', .085, .055, .085, .18, .105, z, Math.PI / 2); poe(G, 'cil', '#fff', .035, .06, .035, .18, .105, z, Math.PI / 2); }
    },
    (G, c) => {                                                  // avião
      poe(G, 'cil', '#AAB4BE', .012, .2, .012, 0, .12, 0);
      const a = new T.Group(); a.position.y = .33; a.rotation.z = .12; G.add(a);
      poe(a, 'bola', c, .3, .07, .07, 0, 0, 0); poe(a, 'caixa', clareia(c, .25), .11, .018, .62, .03, 0, 0); poe(a, 'caixa', clareia(c, .25), .07, .016, .24, -.25, .03, 0); poe(a, 'caixa', c, .09, .12, .018, -.25, .09, 0, 0, 0, .3); poe(a, 'bola', '#DDEFF7', .07, .04, .05, .15, .045, 0); poe(a, 'caixa', '#20242B', .012, .2, .02, .31, 0, 0, .6);
    },
    (G, c) => {                                                  // lancha
      const casco = new T.Shape(); casco.moveTo(-.3, -.12); casco.lineTo(.08, -.12); casco.quadraticCurveTo(.26, -.08, .34, 0); casco.quadraticCurveTo(.26, .08, .08, .12); casco.lineTo(-.3, .12); casco.closePath();
      const e = new T.ExtrudeGeometry(casco, { depth: .1, bevelEnabled: true, bevelThickness: .03, bevelSize: .025, bevelSegments: 2, steps: 1 });
      poe(G, e, c, 1, 1, 1, 0, .12, 0, -Math.PI / 2); poe(G, 'caixa', '#fff', .46, .02, .2, -.05, .25, 0); poe(G, 'caixa', '#BFE0EE', .03, .1, .17, .08, .31, 0, 0, 0, .5); poe(G, 'caixa', clareia(c, -.2), .1, .06, .17, -.14, .28, 0); poe(G, 'caixa', '#20242B', .06, .14, .07, -.32, .24, 0);
    },
    (G, c) => {                                                  // moto
      for (const x of [-.19, .2]) { poe(G, 'rosca', '#15181D', .1, .1, .1, x, .14, 0); poe(G, 'cil', '#C9D0D8', .045, .05, .045, x, .14, 0, Math.PI / 2); }
      poe(G, 'bola', '#C62828', .12, .065, .06, .04, .31, 0); poe(G, 'caixa', c, .2, .05, .08, -.13, .31, 0, 0, 0, -.08); poe(G, 'caixa', '#8A939D', .17, .11, .08, .01, .19, 0);
      poe(G, 'cil', '#C9D0D8', .014, .28, .014, .16, .28, 0, 0, 0, .35); poe(G, 'cil', c, .013, .26, .013, .11, .42, 0, Math.PI / 2); poe(G, 'bola', '#FFF3C4', .035, .035, .035, .2, .36, 0);
    },
    (G, c) => {                                                  // bola
      poe(G, 'bola', '#FFFFFF', .2, .2, .2, 0, .23, 0);
      const f = 1.618, v = []; for (const a of [-1, 1]) for (const b of [-f, f]) v.push([0, a, b], [a, b, 0], [b, 0, a]);
      for (const [x, y, z] of v) { const r = Math.hypot(x, y, z), m = poe(G, 'cil', c, .072, .02, .072, x / r * .192, .23 + y / r * .192, z / r * .192); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(x / r, y / r, z / r)); }
    },
    (G, c) => {                                                  // tucano
      poe(G, 'bola', '#20242B', .13, .2, .13, -.06, .27, 0, 0, 0, .3); poe(G, 'bola', '#20242B', .105, .105, .1, .02, .46, 0); poe(G, 'bola', '#FFFFFF', .08, .1, .075, .055, .4, 0);
      poe(G, 'bola', '#F3722C', .17, .06, .045, .2, .46, 0, 0, 0, -.18); poe(G, 'bola', '#15181D', .035, .035, .035, .345, .43, 0); poe(G, 'caixa', '#20242B', .2, .03, .09, -.19, .14, 0, 0, 0, .7);
      for (const z of [-.085, .085]) { poe(G, 'bola', c, .035, .035, .02, .06, .49, z); poe(G, 'bola', '#15181D', .014, .014, .014, .075, .493, z * 1.18); }
      for (const z of [-.04, .04]) poe(G, 'cil', '#F3722C', .012, .09, .012, -.03, .07, z);
    },
  ];
  return i => {
    const G = new T.Group(), c = Arte.PECAS[i].cor;
    const pe = new T.Mesh(g.cil, mat(c)); pe.scale.set(.25, .05, .25); pe.position.y = .025; G.add(pe);
    const aro = new T.Mesh(g.cil, mat('#FFFFFF')); aro.scale.set(.27, .025, .27); aro.position.y = .0125; G.add(aro);
    const corpo = new T.Group(); corpo.position.y = .04; G.add(corpo);
    faz[i](corpo, c);
    return G;
  };
}

/* ---------- mesa em 3D ---------- */

function cria3d(el, o) {
  const T = raiz.THREE;
  const r = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', ...(o.contexto ? { context: o.contexto, canvas: o.tela } : {}) });
  const cena = new T.Scene();
  cena.background = new T.Color(FUNDO_TELA);
  const cam = new T.PerspectiveCamera(30, 1, .5, 120);
  cena.add(new T.HemisphereLight('#ffffff', '#c3ccd2', .82));
  const sol = new T.DirectionalLight('#ffffff', .55); sol.position.set(-6, 14, 9); cena.add(sol);
  const lixo = [];
  const guardaTex = t => { lixo.push(t); return t; };
  const textura = (w, h, f) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    if (!x) throw new Error('sem canvas');
    f(x);
    const t = guardaTex(new T.CanvasTexture(c));
    t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    return t;
  };
  const plano = (w, h, m) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), m); p.rotation.x = -Math.PI / 2; return p; };
  // moldura azul, como placa de rua, com o filete branco
  const moldura = plano(20.6, 20.6, new T.MeshBasicMaterial({ map: textura(1024, 1024, x => {
    x.fillStyle = FUNDO_TELA; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#0A4DA0'; x.beginPath(); Arte.cantos(x, 2, 2, 1020, 1020, 52); x.fill();
  }) }));
  moldura.position.y = -.02; cena.add(moldura);
  const grande = Math.min(r.capabilities.maxTextureSize || 4096, 4096) >= 4096 && !o.leve ? 256 : 128;
  const faixas = [];
  const lados = [0, 1, 2, 3].map(s => {
    const t = textura(grande * 16, grande * 2, x => Arte.desenhaLado(x, s, grande));
    const G = new T.Group(); G.rotation.y = -s * Math.PI / 2;
    const p = plano(16, 2, new T.MeshBasicMaterial({ map: t })); p.position.set(1, 0, 8); G.add(p); cena.add(G);
    faixas.push(t);
    return G;
  });
  const miolo = textura(1024, 1024, x => Arte.desenhaMiolo(x, 1024));
  const M0 = plano(14, 14, new T.MeshBasicMaterial({ map: miolo })); cena.add(M0);

  /* abas de dono, hipoteca, destaque */
  const texFicha = i => textura(256, 128, x => {
    const c = Arte.PECAS[i].cor;
    x.fillStyle = '#FFFFFF'; x.beginPath(); Arte.cantos(x, 2, 2, 252, 124, 26); x.fill();
    x.fillStyle = c; x.beginPath(); Arte.cantos(x, 12, 12, 232, 104, 18); x.fill();
    if (raiz.Path2D) { x.translate(128 - 46, 64 - 46); x.scale(92 / 24, 92 / 24); x.fillStyle = Arte.sobre(c); x.fill(new raiz.Path2D(Arte.PECAS[i].d), 'evenodd'); }
  });
  const matAba = new Map();
  const abaDe = i => { if (!matAba.has(i)) matAba.set(i, new T.MeshBasicMaterial({ map: texFicha(i), transparent: true })); return matAba.get(i); };
  const gAba = new T.PlaneGeometry(.92, .46), gCasa = new T.PlaneGeometry(1, 2), gCanto = new T.PlaneGeometry(2, 2);
  const matHip = new T.MeshBasicMaterial({ transparent: true, opacity: .93, map: textura(128, 256, x => {
    x.fillStyle = 'rgba(70,78,88,.74)'; x.fillRect(0, 0, 128, 256); x.save(); x.translate(64, 150); x.rotate(-Math.PI / 2.6); x.fillStyle = '#fff'; x.beginPath(); Arte.cantos(x, -92, -19, 184, 38, 8); x.fill(); x.fillStyle = '#15202B'; x.font = `800 27px ${Arte.FONTE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Hipotecada', 0, 2); x.restore();
  }) });
  const abas = {}, hips = {};
  function naCasa(c, geo, m, d, y) { const p = new T.Mesh(geo, m), [s] = centro(c), [x, z] = ponto(c, d); p.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); p.position.set(x, y, z); return p; }
  const luz = new T.Mesh(gCasa, new T.MeshBasicMaterial({ color: '#FFC400', transparent: true, opacity: .35, depthWrite: false })); luz.visible = false; cena.add(luz);

  /* casinhas e hotéis */
  const branco = new T.MeshLambertMaterial({ vertexColors: true });
  function predio(w, h, d, telha, parede, corTelhado) {
    const v = [], n = [], cs = [], A = new T.Color(parede), B = new T.Color(corTelhado);
    const tri = (a, b, c, k) => { const ab = new T.Vector3().subVectors(b, a), ac = new T.Vector3().subVectors(c, a), m = ab.cross(ac).normalize(); for (const p of [a, b, c]) { v.push(p.x, p.y, p.z); n.push(m.x, m.y, m.z); cs.push(k.r, k.g, k.b); } };
    const quad = (a, b, c, e, k) => { tri(a, b, c, k); tri(a, c, e, k); };
    const P = (x, y, z) => new T.Vector3(x, y, z), x = w / 2, z = d / 2, b = .03;
    quad(P(-x, 0, z), P(x, 0, z), P(x, h, z), P(-x, h, z), A); quad(P(x, 0, -z), P(-x, 0, -z), P(-x, h, -z), P(x, h, -z), A);
    quad(P(x, 0, z), P(x, 0, -z), P(x, h, -z), P(x, h, z), A); quad(P(-x, 0, -z), P(-x, 0, z), P(-x, h, z), P(-x, h, -z), A);
    const X = x + b, Z = z + b, t = h + telha;
    quad(P(-X, h, Z), P(X, h, Z), P(X, t, 0), P(-X, t, 0), B); quad(P(X, h, -Z), P(-X, h, -Z), P(-X, t, 0), P(X, t, 0), B);
    tri(P(X, h, Z), P(X, h, -Z), P(X, t, 0), A); tri(P(-X, h, -Z), P(-X, h, Z), P(-X, t, 0), A);
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(v, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); G.setAttribute('color', new T.Float32BufferAttribute(cs, 3)); return G;
  }
  const casinhas = new T.InstancedMesh(predio(.18, .17, .22, .13, '#FFFFFF', '#D9622B'), branco, 132), hoteis = new T.InstancedMesh(predio(.6, .42, .26, .1, '#FFE9B8', '#C62828'), branco, 33);
  for (const m of [casinhas, hoteis]) { m.frustumCulled = false; m.count = 0; cena.add(m); }
  const mx = new T.Matrix4(), qt = new T.Quaternion(), eixo = new T.Vector3(0, 1, 0), vp = new T.Vector3(), ve = new T.Vector3();
  function obras(V) {
    let a = 0, b = 0;
    for (let c = 0; c < N; c++) {
      const n = V.obra[c]; if (!n) continue;
      const [s] = centro(c); qt.setFromAxisAngle(eixo, -s * Math.PI / 2);
      const cresce = nasce && nasce.c === c ? nasce.k : 1;
      if (n === 5) { const [x, z] = ponto(c, 1.77); ve.set(1, cresce, 1); hoteis.setMatrixAt(b++, mx.compose(vp.set(x, 0, z), qt, ve)); continue; }
      for (let i = 0; i < n; i++) { const [x, z] = ponto(c + (i - (n - 1) / 2) * -.225, 1.77); ve.set(1, i === n - 1 ? cresce : 1, 1); casinhas.setMatrixAt(a++, mx.compose(vp.set(x, 0, z), qt, ve)); }
    }
    casinhas.count = a; hoteis.count = b; casinhas.instanceMatrix.needsUpdate = hoteis.instanceMatrix.needsUpdate = true;
  }

  /* peças */
  const fazPeca = modelos(T);
  const sombra = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textura(64, 64, x => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(21,32,43,.5)'); g.addColorStop(1, 'rgba(21,32,43,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) });
  const gSombra = new T.PlaneGeometry(.86, .86);
  const pecas = [];
  function pecaDe(q) {
    if (pecas[q]) return pecas[q];
    const G = fazPeca(V.eq[q].peca), s = new T.Mesh(gSombra, sombra); s.rotation.x = -Math.PI / 2; s.position.y = .012; G.add(s); G.userData.sombra = s;
    cena.add(G); return pecas[q] = G;
  }
  function lugarDa(q) {
    const c = V.pos[q], preso = !!V.preso[q];
    const juntos = V.eq.map((_, i) => i).filter(i => V.vivo[i] && V.pos[i] === c && !!V.preso[i] === preso && !andando.has(i));
    const i = Math.max(0, juntos.indexOf(q)), { k, v } = vagas(c, Math.max(1, juntos.length), preso);
    const [s] = centro(c), [bx, bz] = ponto(c, 1), [dx, dz] = gira(v[i][0], 1 - v[i][1], s);
    return { x: bx + dx, z: bz + dz, k, r: -s * Math.PI / 2 };
  }
  const frente = .5;                                             // as peças olham para onde andam, um pouco viradas para quem vê
  function arruma() {
    V.eq.forEach((_, q) => {
      const g = pecaDe(q);
      g.visible = V.vivo[q];
      if (andando.has(q) || !V.vivo[q]) return;
      const l = lugarDa(q);
      g.position.set(l.x, 0, l.z); g.scale.setScalar(l.k * 1.28); g.rotation.set(0, l.r + Math.PI - frente, 0);
    });
  }

  let V = null, nasce = null;
  const andando = new Set();
  const cam0 = { f: 0, z: 1 };                                   // f = casa em foco; z = 1 perto, 0 tabuleiro inteiro
  let alvo = { f: 0, z: 1 }, inteiro = false, solto = 0, parado = false, morto = false, sujo = true, quadro = 0;
  let larg = 1, alt = 1;
  const sobe = t => t * t * (3 - 2 * t);
  function miraCamera() {
    const f = cam0.f, z = sobe(Math.max(0, Math.min(1, cam0.z)));
    const s = Math.floor(f / 15), i = f - s * 15;
    const az = -(s + (i > 14 ? sobe(i - 14) : 0)) * Math.PI / 2 * z;      // o giro acontece entre a última casa do lado e o canto
    const [px, pz] = ponto(f, 1.15);
    const prop = larg / alt, v = Math.tan(15 * Math.PI / 180), h = v * prop;
    const perto = Math.max(2.85 / h, 2 / v), longe = Math.max(10.5 / h, 10.9 / v);
    const dist = longe + (perto - longe) * z, tilt = .16 + .5 * z;
    const cx = px * z, cz = pz * z;
    cam.up.set(-Math.sin(az), 0, -Math.cos(az));
    cam.position.set(cx + Math.sin(az) * Math.sin(tilt) * dist, Math.cos(tilt) * dist, cz + Math.cos(az) * Math.sin(tilt) * dist);
    cam.lookAt(cx, 0, cz);
    cam.aspect = prop; cam.updateProjectionMatrix();
  }

  /* laço de desenho: só gira enquanto algo se mexe */
  const filas = new Set();
  let antes = agoraMs();
  function anima(ms, f) {                                        // f(0..1) a cada quadro; resolve sempre, mesmo se a página parar
    return new Promise(ok => {
      if (morto || parado || o.quieto || ms <= 0) { f(1); suja(); ok(); return; }
      const a = { t0: agoraMs(), ms, f, fim: () => { if (!filas.has(a)) return; filas.delete(a); clearTimeout(a.rel); f(1); suja(); ok(); } };
      a.rel = setTimeout(a.fim, ms + 400);
      filas.add(a); suja();
    });
  }
  function suja() { sujo = true; if (!quadro && !parado && !morto) quadro = requestAnimationFrame(desenha); }
  function desenha() {
    quadro = 0;
    if (morto || parado) return;
    const t = agoraMs(), dt = Math.min(.1, Math.max(.001, (t - antes) / 1000)); antes = t;
    for (const a of [...filas]) { const k = (t - a.t0) / a.ms; if (k >= 1) a.fim(); else a.f(k); }
    let df = ((alvo.f - cam0.f + 90) % 60 + 60) % 60 - 30;
    const k = 1 - Math.exp(-dt * 7);
    let mexe = false;
    if (Math.abs(df) > .004) { cam0.f = ((cam0.f + df * k) % 60 + 60) % 60; mexe = true; } else cam0.f = alvo.f;
    if (Math.abs(alvo.z - cam0.z) > .002) { cam0.z += (alvo.z - cam0.z) * (1 - Math.exp(-dt * 5)); mexe = true; } else cam0.z = alvo.z;
    miraCamera();
    if (luz.visible) { luz.material.opacity = .28 + .16 * Math.sin(t / 260); mexe = true; }
    r.render(cena, cam);
    sujo = false;
    if (mexe || filas.size) suja();
  }
  function foco(f, seco) { alvo.f = ((f % 60) + 60) % 60; if (seco) cam0.f = alvo.f; suja(); }

  function redimensiona() {
    larg = Math.max(1, el.clientWidth); alt = Math.max(1, el.clientHeight);
    r.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2.5)); r.setSize(larg, alt, false); suja();
  }

  /* dedo: arrastar corre o tabuleiro; tocar escolhe a casa */
  const raio = new T.Raycaster(), chao = new T.Plane(new T.Vector3(0, 1, 0), 0), onde = new T.Vector3();
  function casaNoPonto(x, y) { raio.setFromCamera({ x: x / larg * 2 - 1, y: 1 - y / alt * 2 }, cam); return raio.ray.intersectPlane(chao, onde) ? casaEm(onde.x, onde.z) : -1; }
  let dedo = null;
  const tela = r.domElement;
  const ponta = e => { const q = tela.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
  const baixa = e => { if (e.isPrimary === false) return; const [x, y] = ponta(e); dedo = { x, y, f: alvo.f, andou: false, id: e.pointerId }; };
  const move = e => {
    if (!dedo || e.pointerId !== dedo.id) return;
    const [x, y] = ponta(e);
    if (!dedo.andou && Math.hypot(x - dedo.x, y - dedo.y) < 9) return;
    if (!dedo.andou) { dedo.andou = true; try { tela.setPointerCapture(e.pointerId); } catch { /* sem captura */ } }
    if (inteiro) return;
    solto = Date.now(); alvo.f = (((dedo.f + (x - dedo.x) / larg * 6.2) % 60) + 60) % 60; suja();
  };
  const solta = e => { const d = dedo; dedo = null; if (!d || d.andou || e.type !== 'pointerup') return; const [x, y] = ponta(e); const c = casaNoPonto(x, y); if (c >= 0 && o.aoTocar) o.aoTocar(c); };
  tela.addEventListener('pointerdown', baixa); tela.addEventListener('pointermove', move); tela.addEventListener('pointerup', solta); tela.addEventListener('pointercancel', solta);
  const perdeu = e => { e.preventDefault(); if (o.aoFalhar) o.aoFalhar(); };
  tela.addEventListener('webglcontextlost', perdeu);
  tela.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  el.appendChild(tela);
  redimensiona();

  const m = {
    modo: '3d',
    mostra(W) {
      const primeiro = !V;
      const trocou = V && V.eq.some((e, i) => !W.eq[i] || e.peca !== W.eq[i].peca);
      if (trocou || (V && V.eq.length !== W.eq.length)) { pecas.forEach(p => p && cena.remove(p)); pecas.length = 0; }
      V = W;
      for (let c = 0; c < N; c++) {
        const d = V.dono[c];
        if (d >= 0) { if (!abas[c]) { abas[c] = naCasa(c, gAba, abaDe(V.eq[d].peca), -.5, .004); cena.add(abas[c]); } abas[c].material = abaDe(V.eq[d].peca); abas[c].visible = true; } else if (abas[c]) abas[c].visible = false;
        if (V.hip[c]) { if (!hips[c]) { hips[c] = naCasa(c, gCasa, matHip, 1, .006); cena.add(hips[c]); } hips[c].visible = true; } else if (hips[c]) hips[c].visible = false;
      }
      obras(V); arruma();
      if (primeiro) { foco(V.pos[V.vez] || 0, true); cam0.z = alvo.z; }
      suja();
    },
    async anda(q, de, para, passos, ms) {
      if (!V || morto) return;
      const W = V, g = pecaDe(q), n = Math.abs(passos), sinal = passos < 0 ? -1 : 1;
      andando.add(q); g.visible = true; solto = 0;
      const k0 = g.scale.x, x0 = g.position.x, z0 = g.position.z;
      if (!inteiro) foco(de, false);
      await anima(ms, t => {
        const e = t * n, i = Math.min(n - 1, Math.floor(e)), u = t >= 1 ? 1 : e - i;
        const f = de + sinal * (i + mola(u));
        let [x, z] = ponto(f, .8);
        if (i === 0 && u < 1) { x = x0 + (x - x0) * mola(u); z = z0 + (z - z0) * mola(u); }
        g.position.set(x, Math.sin(Math.PI * u) * .55, z);
        const s = centro(f)[0]; g.rotation.y = -s * Math.PI / 2 + Math.PI - frente;
        g.scale.setScalar(k0 + (1.5 - k0) * Math.min(1, t * 6));
        if (!inteiro) alvo.f = ((f % 60) + 60) % 60;
      });
      andando.delete(q); if (V === W) V.pos[q] = para; arruma(); suja();      // a mesa pode ter mudado no meio
    },
    async pula(q, para, ms) {
      if (!V || morto) return;
      const W = V, g = pecaDe(q); andando.add(q); solto = 0;
      const x0 = g.position.x, z0 = g.position.z, [x1, z1] = ponto(para, 1);
      if (!inteiro) foco(para);
      await anima(ms, t => { const e = mola(t); g.position.set(x0 + (x1 - x0) * e, Math.sin(Math.PI * t) * 3, z0 + (z1 - z0) * e); });
      andando.delete(q); if (V === W) V.pos[q] = para; arruma(); suja();
    },
    async cresce(c) { if (!V || morto) return; await anima(380, t => { nasce = t >= 1 ? null : { c, k: Math.max(.05, 1.15 * Math.sin(Math.min(1, t * 1.1) * Math.PI / 1.72)) }; obras(V); }); nasce = null; if (V) obras(V); },
    brilha(c) { if (c === null || c < 0) { luz.visible = false; suja(); return; } const [s] = centro(c), [x, z] = ponto(c, 1); luz.geometry = c % 15 ? gCasa : gCanto; luz.position.set(x, .008, z); luz.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); luz.visible = true; suja(); },
    foca(c, seco) { if (Date.now() - solto < 5000) return; foco(c, seco); },
    geral(liga) { inteiro = !!liga; alvo.z = inteiro ? 0 : 1; if (o.quieto) cam0.z = alvo.z; suja(); },
    get inteiro() { return inteiro; },
    redesenha() { [0, 1, 2, 3].forEach(s => { const c = faixas[s].image, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); Arte.desenhaLado(x, s, grande); faixas[s].needsUpdate = true; }); const x = miolo.image.getContext('2d'); Arte.desenhaMiolo(x, 1024); miolo.needsUpdate = true; suja(); },
    redimensiona,
    pausa(b) { parado = !!b; if (parado) { cancelAnimationFrame(quadro); quadro = 0; for (const a of [...filas]) a.fim(); } else { antes = agoraMs(); suja(); } },
    onde(c) { const [x, z] = ponto(c, .9); const v = new T.Vector3(x, 0, z).project(cam); return { x: (v.x + 1) / 2 * larg, y: (1 - v.y) / 2 * alt }; },
    casaNoPonto, _desenha: () => { miraCamera(); r.render(cena, cam); }, _r: r, _cam: cam0, _alvo: alvo,
    destroi() {
      if (morto) return; morto = true; cancelAnimationFrame(quadro); for (const a of [...filas]) a.fim();
      tela.removeEventListener('webglcontextlost', perdeu);
      cena.traverse(x => { if (x.geometry) x.geometry.dispose(); }); lixo.forEach(t => t.dispose()); try { r.dispose(); r.forceContextLoss(); } catch { /* contexto já perdido */ } tela.remove();
    },
  };
  return m;
}

/* ---------- mesa plana, de reserva ---------- */

function criaPlana(el, o) {
  const c = document.createElement('canvas'); c.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'; el.appendChild(c);
  const x = c.getContext('2d');
  let V = null, morto = false, larg = 1, alt = 1, esc = 1, inteiro = false, foco = 0, luz = -1, parado = false, solto = 0;
  let base = null;
  const U = 110;
  function pinta() {                                             // o tabuleiro inteiro desenhado uma vez, 18 x 18
    if (!x) return;
    base = document.createElement('canvas'); base.width = base.height = 18 * U;
    const b = base.getContext('2d');
    b.save(); b.translate(2 * U, 2 * U); Arte.desenhaMiolo(b, 14 * U); b.restore();
    for (let s = 0; s < 4; s++) { b.save(); b.translate(9 * U, 9 * U); b.rotate(s * Math.PI / 2); b.translate(-7 * U, 7 * U); Arte.desenhaLado(b, s, U); b.restore(); }
  }
  const voo = new Map();
  function desenha() {
    if (!x || morto || !V || parado) return;
    if (!base) pinta();
    const r = Math.min(raiz.devicePixelRatio || 1, 2.5);
    x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = FUNDO_TELA; x.fillRect(0, 0, larg, alt);
    const z = inteiro ? Math.min(larg, alt) / 20.4 : larg / 6.2; esc = z;
    const [s] = centro(foco), [px, pz] = ponto(foco, 1);
    x.translate(larg / 2, inteiro ? alt / 2 : alt * .56);
    if (!inteiro) { x.scale(z, z); x.rotate(-s * Math.PI / 2); x.translate(-px, -pz); } else x.scale(z, z);
    x.fillStyle = '#0A4DA0'; x.beginPath(); Arte.cantos(x, -10.2, -10.2, 20.4, 20.4, .9); x.fill();
    x.drawImage(base, -9, -9, 18, 18);
    const em = (c, d, f) => { const [l] = centro(c), [a, b] = ponto(c, d); x.save(); x.translate(a, b); x.rotate(l * Math.PI / 2); f(); x.restore(); };
    for (let k = 0; k < N; k++) {
      if (V.hip[k]) em(k, 1, () => { x.fillStyle = 'rgba(70,78,88,.72)'; x.fillRect(-.5, -1, 1, 2); x.rotate(-1.2); x.fillStyle = '#fff'; x.fillRect(-.72, -.15, 1.44, .3); x.fillStyle = '#15202B'; x.font = `800 .21px ${Arte.FONTE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Hipotecada', 0, .01); });
      if (V.dono[k] >= 0) em(k, -.5, () => { const p = V.eq[V.dono[k]].peca; x.fillStyle = '#fff'; x.fillRect(-.46, -.24, .92, .48); x.fillStyle = Arte.PECAS[p].cor; x.fillRect(-.42, -.2, .84, .4); icone(p, 0, 0, .34); });
      if (V.obra[k]) em(k, 1.77, () => { const n = V.obra[k]; if (n === 5) { x.fillStyle = '#C62828'; x.fillRect(-.3, -.14, .6, .28); x.strokeStyle = '#fff'; x.lineWidth = .03; x.strokeRect(-.3, -.14, .6, .28); } else for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .225; x.fillStyle = '#fff'; x.fillRect(a - .1, -.11, .2, .24); x.fillStyle = '#D9622B'; x.fillRect(a - .08, -.09, .16, .2); } });
      if (luz === k) em(k, 1, () => { x.fillStyle = 'rgba(255,196,0,.35)'; const w = k % 15 ? .5 : 1; x.fillRect(-w, -1, 2 * w, 2); });
    }
    V.eq.forEach((e, q) => {
      if (!V.vivo[q]) return;
      let a, b, t = .3;
      if (voo.has(q)) [a, b] = voo.get(q);
      else { const c = V.pos[q], preso = !!V.preso[q], j = V.eq.map((_, i) => i).filter(i => V.vivo[i] && V.pos[i] === c && !!V.preso[i] === preso && !voo.has(i)), { k, v } = vagas(c, j.length, preso), i = j.indexOf(q), [l] = centro(c), [bx, bz] = ponto(c, 1), [dx, dz] = gira(v[i][0], 1 - v[i][1], l); a = bx + dx; b = bz + dz; t = .3 * k; }
      x.save(); x.translate(a, b); if (!inteiro) x.rotate(s * Math.PI / 2);
      x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, t + .04, 0, 7); x.fill(); x.fillStyle = Arte.PECAS[e.peca].cor; x.beginPath(); x.arc(0, 0, t, 0, 7); x.fill(); icone(e.peca, 0, 0, t * 1.25); x.restore();
    });
  }
  function icone(p, a, b, t) { if (!raiz.Path2D) return; x.save(); x.translate(a - t / 2, b - t / 2); x.scale(t / 24, t / 24); x.fillStyle = Arte.sobre(Arte.PECAS[p].cor); x.fill(new raiz.Path2D(Arte.PECAS[p].d), 'evenodd'); x.restore(); }
  const vivas = new Set();
  function anima(ms, f) {
    return new Promise(ok => {
      if (o.quieto || morto || parado || ms <= 0) { f(1); desenha(); ok(); return; }
      const t0 = agoraMs(); let fim = false;
      const acaba = () => { if (fim) return; fim = true; vivas.delete(acaba); clearTimeout(rel); f(1); desenha(); ok(); };
      const rel = setTimeout(acaba, ms + 400); vivas.add(acaba);
      const q = () => { if (fim) return; const t = (agoraMs() - t0) / ms; if (t >= 1) { acaba(); return; } f(t); desenha(); requestAnimationFrame(q); };
      requestAnimationFrame(q);
    });
  }
  function doDedo(a, b) {                                        // ponto da tela -> casa
    let u = (a - larg / 2) / esc, v = (b - (inteiro ? alt / 2 : alt * .56)) / esc;
    if (!inteiro) { const [s] = centro(foco), [px, pz] = ponto(foco, 1), g = s * Math.PI / 2; [u, v] = [u * Math.cos(g) - v * Math.sin(g) + px, u * Math.sin(g) + v * Math.cos(g) + pz]; }
    return casaEm(u, v);
  }
  let dedo = null;
  const ponta = e => { const q = c.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
  c.addEventListener('pointerdown', e => { const [a, b] = ponta(e); dedo = { a, b, f: foco, andou: false }; });
  c.addEventListener('pointermove', e => { if (!dedo) return; const [a, b] = ponta(e); if (!dedo.andou && Math.hypot(a - dedo.a, b - dedo.b) < 9) return; if (!dedo.andou) { dedo.andou = true; try { c.setPointerCapture(e.pointerId); } catch { /* sem captura */ } } if (inteiro) return; solto = Date.now(); foco = (((dedo.f + (a - dedo.a) / esc) % 60) + 60) % 60; desenha(); });
  const solta = e => { const d = dedo; dedo = null; if (!d || d.andou || e.type !== 'pointerup') return; const [a, b] = ponta(e), k = doDedo(a, b); if (k >= 0 && o.aoTocar) o.aoTocar(k); };
  c.addEventListener('pointerup', solta); c.addEventListener('pointercancel', solta);
  const m = {
    modo: 'plano',
    mostra(W) { const p = !V; V = W; if (p) foco = V.pos[V.vez] || 0; desenha(); },
    async anda(q, de, para, passos, ms) { if (!V) return; const W = V; solto = 0; const n = Math.abs(passos), s = passos < 0 ? -1 : 1; await anima(ms, t => { const e = t * n, i = Math.min(n - 1, Math.floor(e)), f = de + s * (i + mola(t >= 1 ? 1 : e - i)); voo.set(q, ponto(f, .8)); if (!inteiro) foco = ((f % 60) + 60) % 60; }); voo.delete(q); if (V === W) V.pos[q] = para; desenha(); },
    async pula(q, para, ms) { if (!V) return; const W = V, [a, b] = ponto(V.pos[q], 1), [u, v] = ponto(para, 1); await anima(ms, t => { const e = mola(t); voo.set(q, [a + (u - a) * e, b + (v - b) * e]); }); voo.delete(q); if (V === W) { V.pos[q] = para; if (!inteiro) foco = para; } desenha(); },
    async cresce() { desenha(); },
    brilha(k) { luz = k === null ? -1 : k; desenha(); },
    foca(k) { if (Date.now() - solto < 5000) return; foco = ((k % 60) + 60) % 60; desenha(); },
    geral(l) { inteiro = !!l; desenha(); },
    get inteiro() { return inteiro; },
    redesenha() { base = null; desenha(); },
    redimensiona() { larg = Math.max(1, el.clientWidth); alt = Math.max(1, el.clientHeight); const r = Math.min(raiz.devicePixelRatio || 1, 2.5); c.width = Math.round(larg * r); c.height = Math.round(alt * r); desenha(); },
    pausa(b) { parado = !!b; if (parado) for (const f of [...vivas]) f(); else desenha(); },
    onde: () => null, casaNoPonto: doDedo,
    destroi() { morto = true; for (const f of [...vivas]) f(); c.remove(); },
  };
  m.redimensiona();
  return m;
}

const Mesa = {
  centro, ponto, casaEm, vagas, modelos,
  cria(el, o = {}) {
    if (!o.plano && raiz.THREE) { try { return cria3d(el, o); } catch (e) { el.textContent = ''; if (raiz.console && console.info) console.info('Mesa plana: ' + (e && e.message)); } }
    return criaPlana(el, o);
  },
};
raiz.Mesa = Mesa;
})(typeof window !== 'undefined' ? window : globalThis);
