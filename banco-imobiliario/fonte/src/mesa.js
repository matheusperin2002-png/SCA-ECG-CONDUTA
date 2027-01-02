// A mesa: tabuleiro limpo visto de cima, com só as peças, as casinhas e os hotéis em 3D. Não sabe regra nenhuma: mostra o que mandam.
//   const m = Mesa.cria(elemento, {plano, quieto, aoTocar(casa)})
//   m.mostra(V)                       põe tudo no lugar, sem animação. V = {eq:[{peca}], pos, preso, vivo, dono, obra, hip, vez, pote?}
//   m.anda(q, de, para, passos, ms)   -> Promise, casa por casa (passos negativo anda para trás)
//   m.pula(q, para, ms)               -> Promise, direto (Pátio)
//   m.brilha(casa)                    destaca uma casa (null tira)
//   m.foca(casa) / m.geral(liga) / m.redimensiona() / m.pausa(bool) / m.destroi() / m.modo
// Toda Promise resolve sempre. Se o 3D falhar, cai sozinha para a mesa plana, com a mesma interface.
(function (raiz) {
'use strict';
const Arte = raiz.Arte;
const TEMA = raiz.TEMA;
const H = 9;                                                     // meia largura do tabuleiro: o mesmo tamanho, com 60 ou 64 casas
let N = 60, K = 15, LC = 1;                                      // casas em volta, casas por lado (contando o canto) e a largura de cada uma: as do tabuleiro em uso quando a mesa é criada
const mede = () => { N = TEMA.casas.length; [K, LC] = Arte.porLado(); };
const FUNDO_TELA = Arte.PAPEL.fundo;

const mola = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const andada = (t, n) => { if (raiz.Emocao) return raiz.Emocao.passo(t, n); const i = Math.min(n - 1, Math.floor(t * n)), u = t >= 1 ? 1 : t * n - i; return { i, u: mola(u), h: Math.sin(Math.PI * u) }; };      // com emocao.js, a peça anda com peso
const agoraMs = () => raiz.performance && performance.now ? performance.now() : Date.now();

// Ponto do tabuleiro. f = casa (pode ser quebrada, entre duas), d = distância da borda de fora (0 a 2; negativa = fora do tabuleiro).
function centro(f) {                                             // casa -> [lado, distância do canto]
  f = ((f % N) + N) % N;
  const lado = Math.floor(f / K), i = f - lado * K, z = K - 1, c = 1 + LC / 2;      // c = do meio do canto ao meio da casa vizinha
  return [lado, i < 1 ? 1 + i * c : i > z ? 17 - c + (i - z) * c : 2 + (i - .5) * LC];
}
const gira = (x, z, s) => { for (; s > 0; s--) [x, z] = [-z, x]; return [x, z]; };
function ponto(f, d = 1) { const [s, a] = centro(f); return gira(H - a, H - d, s); }
function casaEm(x, z) {                                          // o contrário: de um ponto para a casa, ou -1
  for (let s = 0; s < 4; s++) {
    const [u, v] = gira(x, z, (4 - s) % 4);                      // desfaz o giro: u para a direita, v para baixo
    const a = H - u, d = H - v;
    if (d >= -.9 && d <= 2 && a >= 0 && a < 16) { if (a < 2) { if (d >= 0) return s * K; continue; } return s * K + Math.min(K - 1, Math.floor((a - 2) / LC) + 1); }
  }
  return -1;
}
// Onde cada peça fica dentro da casa, com n peças nela: [ao longo, distância da borda], e o tamanho.
function vagas(c, n, preso) {
  const canto = c % K === 0;
  const larg = canto ? 1.7 : .92 * LC, fundo = canto ? 1.7 : 1.3, base = canto ? .15 : .1;
  if (preso) { const k = n < 3 ? 1 : n < 5 ? .8 : .6, col = n < 5 ? 2 : 4; return { k, v: Array.from({ length: n }, (_, i) => [(i % col - (Math.min(n, col) - 1) / 2) * (n < 5 ? .6 : .34) - .22, 1.35 - Math.floor(i / col) * .5]) }; }
  if (c === K) { const k = n < 4 ? .9 : .6; return { k, v: Array.from({ length: n }, (_, i) => i < 5 ? [.78, 1.75 - i * (n < 4 ? .55 : .36)] : [.35 - (i - 5) * .36, .2]) }; }
  const k = n === 1 ? 1.12 : n < 3 ? .92 : n < 5 ? .74 : n < 7 ? .62 : .52;
  const col = canto ? (n < 2 ? 1 : n < 5 ? 2 : n < 7 ? 3 : 4) : n < 3 ? 1 : 2, lin = Math.ceil(n / col);
  return { k, v: Array.from({ length: n }, (_, i) => { const l = Math.floor(i / col), nc = l === lin - 1 ? n - l * col : col; return [(i % col - (nc - 1) / 2) * (larg / col), base + fundo * (l + .5) / lin]; }) };
}

/* ---------- de onde se olha: a mesma conta para a mesa em 3D e para a plana ---------- */

// Três jeitos de olhar: 'segue' (perto, atrás da peça da vez), 'inteiro' (o tabuleiro todo, que gira e inclina) e 'livre' (onde a pessoa quiser).
// Uma pose é {x, z: ponto do chão no meio da vista; d: distância; az: giro; t: inclinação, 0 = de cima; sx, sy: deslocamento na tela}.
const TG = Math.tan(15 * Math.PI / 180), Q = Math.PI / 2;
const entre = (v, a, b) => v < a ? a : v > b ? b : v;
const volta = a => a - Math.round(a / (4 * Q)) * 4 * Q;         // o mesmo ângulo, entre -180 e 180 graus
const sobe = t => t * t * (3 - 2 * t);
const INCLINA = .88, DEITA = 1.08;                               // a inclinação de costume e a maior
function eixos(P) {
  const s = Math.sin(P.az), c = Math.cos(P.az), S = Math.sin(P.t), C = Math.cos(P.t);
  return { d: [c, 0, -s], a: [-s * C, S, -c * C], f: [s * S, C, c * S] };      // direita, alto e costas de quem olha
}
function naTela(P, W, H, x, y, z) {                              // ponto do mundo -> ponto da tela
  const E = eixos(P), a = x - P.x, b = z - P.z;
  const X = a * E.d[0] + b * E.d[2], Y = a * E.a[0] + y * E.a[1] + b * E.a[2], Z = P.d - (a * E.f[0] + y * E.f[1] + b * E.f[2]);
  return [(X / (Z * TG * W / H) + P.sx + 1) / 2 * W, (1 - Y / (Z * TG) - P.sy) / 2 * H];
}
function chaoEm(P, W, H, px, py) {                               // ponto da tela -> ponto do chão, ou null se aponta para o céu
  const E = eixos(P), X = (px / W * 2 - 1 - P.sx) * TG * W / H, Y = (1 - py / H * 2 - P.sy) * TG;
  const dx = E.d[0] * X + E.a[0] * Y - E.f[0], dy = E.a[1] * Y - E.f[1], dz = E.d[2] * X + E.a[2] * Y - E.f[2];
  if (dy > -.02) return null;
  const k = P.d * E.f[1] / -dy;
  return [P.x + P.d * E.f[0] + dx * k, P.z + P.d * E.f[2] + dz * k];
}
const BORDA = [[10.3, 0], [10.3, -.5], [9, .9]].flatMap(([r, y]) => [[r, y, r], [r, y, -r], [-r, y, r], [-r, y, -r]]);
function enquadra(az, t, W, H, m) {                              // a distância em que o tabuleiro inteiro cabe na parte livre da tela
  const P = { x: 0, z: 0, d: 0, az, t, sx: 0, sy: 0 };
  const fw = Math.max(.25, (W - m.e - m.d) / W) * .965, fh = Math.max(.25, (H - m.c - m.b) / H) * .965;
  let a = 14, b = 260, r = null;
  const caixa = d => { P.d = d; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y, z] of BORDA) { const [u, v] = naTela(P, W, H, x, y, z), X = u / W * 2 - 1, Y = 1 - v / H * 2; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } return [x0, x1, y0, y1]; };
  for (let i = 0; i < 22; i++) { const d = Math.sqrt(a * b), [x0, x1, y0, y1] = caixa(d); if ((x1 - x0) / 2 > fw || (y1 - y0) / 2 > fh) a = d; else b = d; }
  r = caixa(b);
  return { d: b, sx: (m.e - m.d) / W - (r[0] + r[1]) / 2, sy: (m.b - m.c) / H - (r[2] + r[3]) / 2 };
}
function casaMaisPerto(x, z) { let c = 0, m = 1e9; for (let i = 0; i < N; i++) { const [a, b] = ponto(i, 1), d = (a - x) ** 2 + (b - z) ** 2; if (d < m) { m = d; c = i; } } return [c, Math.sqrt(m)]; }

// o = {plana, quieto, suja(), aoMudar(vista), toca(casa)}
function criaVista(o) {
  let W = 1, H = 1, m = { c: 0, b: 0, e: 0, d: 0 };
  let modo = 'segue', f = 0, fa = 0, az = 0, t = o.plana ? 0 : INCLINA, preso = false, solto = 0, giro = 0, dito = '', surdo = 0;
  let L = { x: 0, z: 0, d: 10, az: 0, t: 0 };
  const E = { x: 0, z: 0, d: 0, az: 0, t: 0, sx: 0, sy: 0 };     // o que falta para chegar: some aos poucos, e nenhuma mudança dá salto
  const meiox = () => (m.e - m.d) / W, meioy = () => (m.b - m.c) / H;
  function acompanha(k) {                                        // perto da casa k, de quem está sentado naquele lado
    const s = Math.floor(k / K), i = k - s * K, [x, z] = ponto(k, o.plana ? 1 : 1.15);
    return { x, z, d: Math.max(2.85 / (TG * W / H), (o.plana ? 1.7 : 1.9) / TG), az: -(s + (i > K - 1 ? sobe(i - K + 1) : 0)) * Q, t: o.plana ? 0 : .74, sx: 0, sy: o.plana ? -.1 : 0 };      // o giro acontece entre a última casa do lado e o canto
  }
  const destino = () => modo === 'segue' ? acompanha(f) : modo === 'inteiro' ? { x: 0, z: 0, az, t, ...enquadra(az + E.az, t + E.t, W, H, m) } : { ...L, sx: meiox(), sy: meioy() };      // inteiro também no meio do giro
  function agora() { const D = destino(); return { x: D.x + E.x, z: D.z + E.z, d: entre(D.d * Math.exp(E.d), 2, 300), az: D.az + E.az, t: o.plana ? 0 : entre(D.t + E.t, 0, 1.12), sx: D.sx + E.sx, sy: D.sy + E.sy }; }
  function acerta(c) {                                           // guarda a diferença entre onde se estava (c) e onde se vai estar
    if (o.quieto) { for (const k in E) E[k] = 0; return; }
    let D = destino(); E.az = volta(c.az - D.az); E.t = c.t - D.t;
    D = destino(); for (const k of ['x', 'z', 'sx', 'sy']) E[k] = c[k] - D[k];
    E.d = entre(Math.log(c.d / D.d), -3, 3);
  }
  function muda(faz) { const c = agora(); faz(); acerta(c); avisa(); o.suja(); }
  const largo = () => enquadra(L.az, L.t, W, H, m).d;
  const curto = () => Math.max(1.05 / (TG * W / H), 1.35 / TG);
  const porCasa = d => H / 2 / (TG * d);                         // pontos da tela por casa
  function limita(folga = 1) { L.d = entre(L.d, curto(), largo() * folga); L.x = entre(L.x, -9.3, 9.3); L.z = entre(L.z, -9.3, 9.3); L.t = o.plana ? 0 : entre(L.t, 0, DEITA); }
  function livra() { const c = agora(); L = { x: c.x, z: c.z, d: c.d, az: c.az, t: c.t }; modo = 'livre'; }
  function livraAlvo() { if (modo === 'livre') return; for (const k in E) E[k] = 0; const D = modo === 'segue' ? acompanha(fa) : destino(); L = { x: D.x, z: D.z, d: D.d, az: D.az, t: D.t }; modo = 'livre'; }      // para os botões: conta a partir de onde a vista ia chegar
  function paraLivre() { if (modo !== 'livre') muda(livra); else { const c = agora(); livra(); acerta(c); } }
  const ladoDe = k => -Math.floor((((k % N) + N) % N) / K) * Q;
  function inteira(giroNovo) { muda(() => { if (modo !== 'inteiro') { az = giroNovo === undefined ? (modo === 'livre' ? L.az : ladoDe(fa)) : giroNovo; if (modo === 'livre') t = L.t > .3 || o.plana ? entre(L.t, 0, DEITA) : 0; modo = 'inteiro'; } }); ima(); }
  function ima() { if (modo !== 'inteiro') return; const k = Math.round(az / Q) * Q; if (az !== k && Math.abs(az - k) < .14) muda(() => { az = k; }); }      // quase reto vira reto
  function casaVista() { if (modo !== 'livre' || porCasa(L.d) < 34) return -1; const [c, d] = casaMaisPerto(L.x, L.z); return d < 2.6 ? c : -1; }
  function info() { return { modo, casa: casaVista(), deCima: (modo === 'inteiro' ? t : modo === 'livre' ? L.t : 1) < .25 }; }
  function avisa() { const i = info(), k = i.modo + i.casa + i.deCima; if (k !== dito) { dito = k; if (o.aoMudar) o.aoMudar(i); } }

  /* os dedos: um corre, arrasta ou gira; dois aproximam, giram e levam */
  const ds = new Map();
  let g = null, pin = null;
  const dois = () => { const [a, b] = [...ds.values()]; return { d: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)), ang: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  function prende(px, py, G) {                                   // o pedaço do chão que estava debaixo do dedo continua debaixo dele
    const n = G && chaoEm(agora(), W, H, px, py);
    if (!n) return;
    L.x += entre(G[0] - n[0], -4, 4); L.z += entre(G[1] - n[1], -4, 4);
  }
  function comecaUm(p, andou) { g = { x: p.x, y: p.y, f: fa, andou: false, tipo: '', h: Date.now(), v: 0 }; if (andou) { g.andou = true; g.tipo = modo === 'inteiro' ? 'gira' : 'arrasta'; comecaTipo(p); } }
  function comecaTipo(p) {
    g.x = p.x; g.y = p.y;
    if (g.tipo === 'arrasta') { paraLivre(); g.G = chaoEm(agora(), W, H, p.x, p.y); }
    if (g.tipo === 'gira') { if (modo === 'inteiro') { const c = agora(); az = c.az; t = c.t; E.az = E.t = 0; } else paraLivre(); g.az = modo === 'inteiro' ? az : L.az; g.t = modo === 'inteiro' ? t : L.t; }
  }
  function baixa(id, x, y, lado) {
    if (ds.size >= 2 && !ds.has(id)) return;
    ds.set(id, { x, y }); giro = 0;
    if (ds.size === 1) { comecaUm({ x, y }); g.lado = !!lado; return; }
    g = g || {}; g.andou = true;
    paraLivre(); pin = { ...dois(), Ld: L.d, Laz: L.az, abriu: 0, torceu: 0 }; pin.G = chaoEm(agora(), W, H, pin.x, pin.y);
  }
  function move(id, x, y) {                                      // verdadeiro quando o gesto é um arrasto
    const p = ds.get(id); if (!p) return false;
    p.x = x; p.y = y;
    if (pin && ds.size === 2) {
      const n = dois(), ab = Math.log(n.d / pin.d), to = volta(n.ang - pin.ang);
      if (!pin.abriu && Math.abs(ab) > .05) pin.abriu = Math.sign(ab) * .05;
      if (!pin.torceu && Math.abs(to) > .16) pin.torceu = Math.sign(to) * .16;      // só gira quando a pessoa torce mesmo os dedos
      if (pin.abriu) L.d = pin.Ld * Math.exp(pin.abriu - ab);
      if (pin.torceu) L.az = pin.Laz + to - pin.torceu;
      limita(1.1); prende(n.x, n.y, pin.G); limita(1.1);
      solto = Date.now(); avisa(); o.suja(); return true;
    }
    if (!g) return false;
    const dx = x - g.x, dy = y - g.y;
    if (!g.andou) {
      if (Math.hypot(dx, dy) < 9) return false;
      g.andou = true;
      g.tipo = g.lado || modo === 'inteiro' ? 'gira' : modo === 'segue' && Math.abs(dx) >= Math.abs(dy) * .8 ? 'corre' : 'arrasta';
      comecaTipo({ x, y });
      return true;
    }
    solto = Date.now();
    if (g.tipo === 'corre') fa = (((g.f + dx / porCasa(acompanha(f).d) / LC) % N) + N) % N;
    else if (g.tipo === 'arrasta') { prende(x, y, g.G); limita(); }
    else {
      const k = 2.7 / Math.min(W, H), a = g.az - dx * k, i = o.plana ? 0 : entre(g.t - dy * k * .62, 0, DEITA), h = Date.now(), ja = modo === 'inteiro' ? az : L.az;
      if (h > g.h) { g.v = g.v * .5 + (a - ja) / (h - g.h) * 500; g.h = h; }
      if (modo === 'inteiro') { az = a; t = i; } else { L.az = a; L.t = i; }
    }
    avisa(); o.suja(); return true;
  }
  function solta(id, x, y, valeu) {
    const p = ds.get(id); if (!p) return;
    ds.delete(id);
    if (pin) {
      pin = null; solto = Date.now();
      if (L.d > largo() * .9) inteira(L.az); else { const c = agora(); limita(); acerta(c); }
      if (ds.size === 1) comecaUm([...ds.values()][0], true); else g = null;
      avisa(); o.suja(); return;
    }
    const q = g; g = null;
    if (!q) return;
    if (q.andou) { solto = Date.now(); if (q.tipo === 'gira' && modo === 'inteiro') { if (!o.quieto && Date.now() - q.h < 70 && Math.abs(q.v) > .25) giro = entre(q.v, -5, 5); else ima(); } avisa(); o.suja(); return; }
    if (!valeu || Date.now() < surdo) return;                    // o segundo toque de um toque duplo no botão não escolhe casa
    if (o.tocaBola && naBola(x, y) && o.tocaBola()) { solto = Date.now(); return; }      // a bolinha do meio joga os dados, na vez de quem está com o aparelho
    const c = casaDa(x, y);
    if (c < 0) return;
    if (modo === 'inteiro' || porCasa(agora().d) < 34) { solto = Date.now(); vai(c); } else if (o.toca) o.toca(c);
  }
  const R_BOLA = 1.85;                                            // o aro da bolinha, em casas; de longe, o toque aceita um pouco em volta
  function naBola(x, y) { const P = agora(), G = chaoEm(P, W, H, x, y); return !!G && Math.hypot(G[0], G[1]) <= Math.max(R_BOLA + .25, 30 / porCasa(P.d)); }
  function casaDa(x, y) { const G = chaoEm(agora(), W, H, x, y); return G ? casaEm(G[0], G[1]) : -1; }
  function roda(x, y, k) {                                       // a rodinha do mouse e a pinça do teclado de toque do computador
    if (ds.size) return;
    const quer = Math.exp(entre(k, -.5, .5));
    if (modo === 'inteiro' && quer >= 1) return;
    paraLivre(); const G = chaoEm(agora(), W, H, x, y);
    L.d *= quer; limita(); prende(x, y, G); limita(); solto = Date.now();
    if (quer > 1 && L.d > largo() * .97) inteira(L.az); else avisa();
    o.suja();
  }

  /* os botões */
  function vai(c) { muda(() => { const [x, z] = ponto(c, .95), canto = c % K === 0; L = { x, z, d: Math.max((canto ? 2.3 : 1.75) / (TG * W / H), 2.3 / TG), az: ladoDe(c), t: o.plana ? 0 : .72 }; modo = 'livre'; limita(); }); }
  function zoom(k) {
    solto = Date.now();
    if (k > 1 && modo === 'inteiro') return;
    muda(() => {
      const dentro = modo === 'inteiro'; livraAlvo();
      const [c] = casaMaisPerto(dentro ? ponto(fa)[0] : L.x, dentro ? ponto(fa)[1] : L.z), [x, z] = ponto(c, .95), p = k > 1 ? 0 : dentro ? .7 : .6;
      L.x += (x - L.x) * p; L.z += (z - L.z) * p; L.d *= k; limita();
    });
    if (k > 1 && L.d > largo() * .9) inteira(L.az);
  }
  function gira90(n) { solto = Date.now(); giro = 0; muda(() => { if (modo === 'segue') livraAlvo(); if (modo === 'inteiro') az = (Math.round(az / Q) + n) * Q; else L.az = (Math.round(L.az / Q) + n) * Q; }); }
  function inclina() { if (o.plana) return; solto = Date.now(); giro = 0; muda(() => { if (modo === 'segue') livraAlvo(); const v = modo === 'inteiro' ? t : L.t, n = v < .25 ? (modo === 'inteiro' && H > W * 1.2 ? .64 : INCLINA) : 0; if (modo === 'inteiro') t = n; else L.t = n; }); }

  return {
    agora, info, casaDa, baixa, move, solta, roda, vai, zoom, gira90, inclina, inteira,
    get modo() { return modo; }, get f() { return f; }, get alvo() { return fa; }, get tocando() { return ds.size > 0; },
    porCasa: () => porCasa(agora().d),
    na: (x, y, z) => naTela(agora(), W, H, x, y, z),
    mede(a, b) { const c = agora(), k = b / H, grande = H > 1 && Math.abs(Math.log(k)) > .2; W = a; H = b; if (grande) { c.d *= k; acerta(c); } },
    margens(n) { if (['c', 'b', 'e', 'd'].every(k => Math.abs(n[k] - m[k]) < 1)) return; muda(() => { m = { ...n }; }); },
    // A mesa quer mostrar uma casa. Quem está olhando por conta própria não é interrompido.
    foco(c, seco) { fa = ((c % N) + N) % N; if (seco || modo !== 'segue') f = fa; if (seco && modo === 'segue') for (const k in E) E[k] = 0; o.suja(); },
    podeSeguir() { return !preso && !ds.size && (modo === 'segue' || Date.now() - solto > 9000); },
    segue(c) { if (preso) return; muda(() => { if (c !== undefined) fa = ((c % N) + N) % N; if (modo !== 'segue') { f = fa; modo = 'segue'; } }); },
    soltoHa: () => Date.now() - solto, esqueceSolto() { solto = 0; },
    prende(liga) {                                               // tela cheia: o tabuleiro inteiro, e a mesa não leva mais o olhar embora
      preso = liga; surdo = Date.now() + 400; ds.clear(); g = pin = null; giro = 0; solto = 0;
      muda(() => { if (liga) { az = ladoDe(fa); t = o.plana ? 0 : H > W * 1.2 ? .64 : INCLINA; modo = 'inteiro'; } else { f = fa; modo = 'segue'; } });
    },
    largaDedos() { ds.clear(); g = pin = null; },
    passo(dt) {                                                  // um quadro; verdadeiro enquanto algo ainda se mexe
      let mexe = false;
      const df = ((fa - f + N * 1.5) % N + N) % N - N / 2;
      if (Math.abs(df) > .004) { f = ((f + df * (1 - Math.exp(-dt * 7 / (1 + Math.max(0, Math.abs(df) - 2) * .25)))) % N + N) % N; mexe = true; }      // perto, colada na peça; longe, atravessa o tabuleiro em pouco mais de um segundo else f = fa;
      const k = Math.exp(-dt * 5.5);
      for (const c in E) { if (!E[c]) continue; E[c] *= k; if (Math.abs(E[c]) < .0012) E[c] = 0; else mexe = true; }
      if (giro) { if (modo !== 'inteiro' || ds.size) giro = 0; else { az += giro * dt; giro *= Math.exp(-dt * 3.4); mexe = true; if (Math.abs(giro) < .12) { giro = 0; ima(); } } }
      return mexe;
    },
  };
}
// Liga os dedos, o mouse e a rodinha de uma tela à vista.
function ligaDedos(tela, V) {
  const onde = e => { const q = tela.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
  const presos = new Set();
  const segura = e => { if (presos.has(e.pointerId)) return; presos.add(e.pointerId); try { tela.setPointerCapture(e.pointerId); } catch { /* sem captura */ } };
  const ou = (n, f, op) => tela.addEventListener(n, f, op);
  ou('pointerdown', e => { if (e.button > 2 || e.button === 1) return; const [x, y] = onde(e); V.baixa(e.pointerId, x, y, e.button === 2 || e.shiftKey); if (V.tocando && e.isPrimary === false) segura(e); });
  ou('pointermove', e => { const [x, y] = onde(e); if (V.move(e.pointerId, x, y)) segura(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) ou(n, e => { presos.delete(e.pointerId); const [x, y] = onde(e); V.solta(e.pointerId, x, y, n === 'pointerup'); });
  ou('wheel', e => { e.preventDefault(); const [x, y] = onde(e); V.roda(x, y, e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? .012 : .0016)); }, { passive: false });
  for (const n of ['contextmenu', 'gesturestart', 'gesturechange', 'dblclick']) ou(n, e => e.preventDefault(), { passive: false });
  // o iPhone amplia a página inteira se a pinça escapar: aqui dentro ela é do tabuleiro
  ou('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}

// O que as duas mesas oferecem a quem manda nelas.
const controles = V => ({
  // A mesa pede para olhar uma casa; quem está olhando outra coisa por conta própria não é interrompido.
  foca(c, seco) { if (V.soltoHa() < 5000 && !seco) return; if (seco || V.modo === 'segue') V.foco(c, seco); else if (V.podeSeguir()) V.segue(c); else V.foco(c); },
  geral(liga) { V.prende(!!liga); },                             // verdadeiro: o tabuleiro inteiro, e nada tira a pessoa dali
  inteira() { V.inteira(); }, vaiPara(c) { V.vai(c); }, zoom(k) { V.zoom(k); }, gira(n) { V.gira90(n); }, inclina() { V.inclina(); }, acompanha() { V.esqueceSolto(); V.segue(); },
  margens(m) { V.margens(m); }, vista: () => V.info(),
  onde(c) { const [x, z] = ponto(c, .9), [a, b] = V.na(x, 0, z); return { x: a, y: b }; },
  casaNoPonto: (x, y) => V.casaDa(x, y),
});

const casaDoPote = () => TEMA.casas.findIndex(c => c.t === 'descanso' && c.novo);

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
    (G, c) => {                                                  // gralha-azul
      const a = '#2166C4', e = '#174A94', p = '#15181D';
      poe(G, 'bola', a, .18, .125, .12, -.05, .25, 0, 0, 0, .35); poe(G, 'bola', p, .1, .11, .095, .09, .34, 0); poe(G, 'bola', p, .088, .085, .08, .12, .43, 0);
      for (const [x, y, r] of [[.1, .53, .1], [.055, .515, .45]]) poe(G, 'cone', p, .022, .09, .022, x, y, 0, 0, 0, r);
      poe(G, 'cone', '#4A515B', .03, .12, .03, .245, .42, 0, 0, 0, -1.65);
      for (const z of [-.105, .105]) poe(G, 'bola', e, .15, .075, .03, -.07, .26, z, 0, 0, .3);
      poe(G, 'caixa', a, .26, .022, .085, -.27, .135, 0, 0, 0, .55); for (const z of [-.068, .068]) { poe(G, 'bola', '#FFFFFF', .018, .018, .012, .155, .45, z); poe(G, 'bola', p, .01, .01, .01, .16, .451, z * 1.15); }
      for (const z of [-.04, .04]) poe(G, 'cil', p, .011, .14, .011, 0, .08, z);
    },
    (G, c) => {                                                  // quati, de rabo listrado em pé
      const a = '#8F5E3C', e = '#4E3322', l = '#E6CDA6';
      poe(G, 'bola', a, .2, .12, .115, -.01, .23, 0); poe(G, 'bola', a, .09, .085, .085, .18, .33, 0); poe(G, 'cone', e, .05, .2, .05, .31, .315, 0, 0, 0, -1.62); poe(G, 'bola', '#15181D', .02, .02, .02, .41, .32, 0);
      for (const z of [-1, 1]) { poe(G, 'bola', e, .025, .035, .02, .13, .415, z * .055); poe(G, 'bola', l, .028, .03, .012, .225, .355, z * .062); poe(G, 'bola', '#15181D', .013, .013, .012, .235, .355, z * .073); for (const x of [-.13, .1]) poe(G, 'cil', e, .032, .15, .032, x, .08, z * .065); }
      for (let i = 0; i < 8; i++) { const t = i / 7; poe(G, 'cil', i % 2 ? l : e, .042 - .016 * t, .066, .042 - .016 * t, -.2 - .1 * Math.sin(t * 2.6), .27 + .4 * t, 0, 0, 0, .55 - 1.05 * t); }
    },
    (G, c) => {                                                  // onça-pintada
      const a = '#EFA93A', p = '#2A1D14', b = '#FFF2D8';
      poe(G, 'bola', a, .235, .125, .115, -.03, .25, 0); poe(G, 'bola', a, .115, .105, .105, .2, .36, 0); poe(G, 'bola', b, .06, .045, .06, .285, .325, 0); poe(G, 'bola', p, .02, .016, .022, .342, .345, 0);
      for (const z of [-1, 1]) { poe(G, 'bola', p, .035, .035, .025, .165, .455, z * .07); poe(G, 'bola', '#FFD54A', .018, .018, .012, .28, .39, z * .052); poe(G, 'bola', '#15181D', .009, .012, .01, .295, .391, z * .054); for (const x of [-.18, .1]) poe(G, 'cil', a, .04, .16, .04, x, .085, z * .07);
        for (const [x, y] of [[-.2, .27], [-.13, .33], [-.1, .24], [-.03, .31], [.03, .23], [.07, .31], [-.18, .2], [-.02, .18]]) { const k = 1 - ((x + .03) / .235) ** 2 - ((y - .25) / .125) ** 2; if (k > .02) poe(G, 'bola', p, .025, .021, .012, x, y, z * .117 * Math.sqrt(k)); } poe(G, 'bola', p, .016, .016, .01, .17, .4, z * .095); }
      for (const x of [-.16, -.08, 0]) poe(G, 'bola', p, .026, .012, .024, x, .37 - Math.abs(x + .03) * .12, 0);
      for (let i = 0; i < 6; i++) { const t = i / 5; poe(G, 'bola', i % 2 || i === 5 ? p : a, .034, .034, .034, -.27 - .1 * Math.sin(t * 2), .26 + .27 * t, 0); }
    },
    (G, c) => {                                                  // vira-lata caramelo
      const a = '#CE8A3C', e = '#A5672A', b = '#F1D3A4';
      poe(G, 'bola', a, .205, .115, .105, -.03, .26, 0); poe(G, 'bola', b, .08, .1, .085, .12, .25, 0); poe(G, 'bola', a, .105, .1, .095, .17, .42, 0); poe(G, 'bola', b, .085, .05, .055, .265, .39, 0); poe(G, 'bola', '#15181D', .024, .02, .026, .342, .405, 0);
      poe(G, 'cil', '#C62828', .085, .03, .085, .125, .335, 0, 0, 0, -.5); poe(G, 'bola', '#F2B705', .022, .022, .022, .19, .29, 0);
      for (const z of [-1, 1]) { poe(G, 'bola', e, .04, .085, .02, .14, .42, z * .1, z * -.25, 0, -.2); poe(G, 'bola', '#15181D', .016, .018, .014, .245, .45, z * .05); for (const x of [-.17, .09]) poe(G, 'cil', a, .034, .18, .034, x, .1, z * .06); }
      for (let i = 0; i < 11; i++) { const t = i / 10; poe(G, 'bola', a, .034 - .012 * t, .034 - .012 * t, .034 - .012 * t, -.22 - .08 * Math.sin(t * 3), .31 + .2 * t, 0); }
    },
    (G, c) => {                                                  // gato sentado
      const a = '#6F7B88', e = '#525C67', b = '#F3F5F7';
      poe(G, 'bola', a, .125, .165, .12, -.06, .19, 0, 0, 0, -.2); poe(G, 'bola', b, .07, .1, .07, .02, .22, 0); poe(G, 'bola', a, .115, .1, .11, .04, .42, 0); poe(G, 'bola', b, .05, .035, .055, .135, .39, 0); poe(G, 'bola', '#E58C9B', .014, .012, .016, .185, .405, 0);
      for (const z of [-1, 1]) { poe(G, 'cone', a, .042, .1, .035, .03, .535, z * .062, z * .18); poe(G, 'cone', '#E8A9B4', .024, .06, .02, .045, .525, z * .062, z * .18); poe(G, 'bola', '#8BD450', .018, .024, .018, .135, .445, z * .047); poe(G, 'bola', '#15181D', .008, .02, .009, .152, .446, z * .049); poe(G, 'cil', a, .032, .2, .032, .06, .11, z * .05); poe(G, 'bola', b, .042, .025, .034, .075, .02, z * .05); }
      for (const x of [-.02, .03, .08]) poe(G, 'caixa', e, .014, .012, .07, x - .01, .517 - Math.abs(x - .03) * .25, 0);
      for (let i = 0; i < 9; i++) { const t = i / 8 * 2.3; poe(G, 'bola', i > 6 ? b : i % 2 ? a : e, .028, .028, .028, -.1 - .12 * Math.cos(t - .6), .035, .14 * Math.sin(t) + .02); }
    },
    (G, c) => {                                                  // carro
      poe(G, 'caixa', c, .54, .1, .25, 0, .165, 0); poe(G, 'bola', c, .09, .05, .125, .25, .165, 0); poe(G, 'bola', c, .07, .05, .125, -.26, .165, 0);
      const s = new T.Shape(); s.moveTo(-.2, 0); s.lineTo(-.13, .125); s.lineTo(.06, .125); s.lineTo(.15, 0); s.closePath(); const v = new T.ExtrudeGeometry(s, { depth: .21, bevelEnabled: false, steps: 1 });
      poe(G, v, '#BFE0EE', 1, 1, 1, 0, .213, -.105); poe(G, 'caixa', c, .2, .022, .22, -.035, .345, 0); for (const z of [-.1, .1]) poe(G, 'caixa', c, .02, .125, .024, -.03, .275, z);
      for (const z of [-.125, .125]) for (const x of [-.165, .165]) { poe(G, 'cil', '#15181D', .07, .05, .07, x, .1, z, Math.PI / 2); poe(G, 'cil', '#DDE3E8', .035, .056, .035, x, .1, z, Math.PI / 2); }
      for (const z of [-.08, .08]) { poe(G, 'bola', '#FFF3C4', .022, .024, .03, .318, .18, z); poe(G, 'bola', '#F04438', .018, .02, .028, -.318, .18, z); }
      poe(G, 'caixa', '#E6E9EC', .018, .03, .2, .31, .125, 0);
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
  cena.background = new T.Color(Arte.PAPEL.longe);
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
  // o tabuleiro é uma peça de verdade: tem espessura, borda e sombra na mesa
  const chapa = (w, h, raio, alto, chanfro = 0) => {             // chapa de cantos redondos, deitada, com o tampo em y = 0 e o desenho ajustado a ele
    const f = new T.Shape(), a = w / 2 - chanfro, b = h / 2 - chanfro, q = Math.max(.01, raio - chanfro);
    f.moveTo(-a + q, -b); f.lineTo(a - q, -b); f.quadraticCurveTo(a, -b, a, -b + q); f.lineTo(a, b - q); f.quadraticCurveTo(a, b, a - q, b); f.lineTo(-a + q, b); f.quadraticCurveTo(-a, b, -a, b - q); f.lineTo(-a, -b + q); f.quadraticCurveTo(-a, -b, -a + q, -b);
    const G = new T.ExtrudeGeometry(f, { depth: alto - 2 * chanfro, curveSegments: 6, bevelEnabled: chanfro > 0, bevelThickness: chanfro, bevelSize: chanfro, bevelSegments: 2 });
    const p = G.attributes.position, u = G.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);
    G.rotateX(-Math.PI / 2); G.translate(0, -alto + chanfro, 0);
    return G;
  };
  const base = new T.Mesh(chapa(20.6, 20.6, 1.05, .5, .07), [new T.MeshBasicMaterial({ color: '#0A4DA0' }), new T.MeshLambertMaterial({ color: '#0D55AE' })]);
  base.position.y = -.02; cena.add(base);
  const sombraBase = plano(27, 27, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textura(256, 256, x => {
    x.shadowColor = 'rgba(21,32,43,.55)'; x.shadowBlur = 26; x.shadowOffsetX = 600; x.fillStyle = '#000'; x.beginPath(); Arte.cantos(x, 33 - 600, 36, 190, 190, 12); x.fill();
  }) }));
  sombraBase.position.y = -.53; cena.add(sombraBase);
  const papel = textura(512, 512, x => Arte.desenhaPapel(x, 512)); papel.wrapS = papel.wrapT = T.RepeatWrapping; papel.repeat.set(80, 80);
  const parede = plano(320, 320, new T.MeshBasicMaterial({ map: papel })); parede.position.y = -.56; cena.add(parede);
  const grande = Math.min(r.capabilities.maxTextureSize || 4096, 4096) >= 4096 && !o.leve ? 256 : 128;
  const faixas = [];
  const lados = [0, 1, 2, 3].map(s => {
    const t = textura(grande * 16, grande * 2, x => Arte.desenhaLado(x, s, grande));
    const G = new T.Group(); G.rotation.y = -s * Math.PI / 2;
    const p = plano(16, 2, new T.MeshBasicMaterial({ map: t })); p.position.set(1, 0, 8); G.add(p); cena.add(G);
    faixas.push(t);
    return G;
  });
  const ladoMiolo = grande * 8, miolo = textura(ladoMiolo, ladoMiolo, x => Arte.desenhaMiolo(x, ladoMiolo, true));
  const M0 = plano(14, 14, new T.MeshBasicMaterial({ map: miolo })); cena.add(M0);
  // no meio, a placa com o nome e o monte de cartas: viram para o lado de quem olha
  const meio = new T.Group(); cena.add(meio);
  const estica = (x, k, f) => { x.save(); x.scale(1, k); f(); x.restore(); };      // textura de lado 2, 4, 8…: o iPhone antigo só afina essas
  const pintaPlaca = x => estica(x, 512 / 352, () => Arte.desenhaPlaca(x, 0, 0, 1024, 352)), pintaCarta = x => estica(x, 256 / 180, () => Arte.desenhaCarta(x, 256, 180));
  const texPlaca = textura(1024, 512, pintaPlaca), texCarta = textura(256, 256, pintaCarta);
  const placa = new T.Mesh(chapa(7.8, 2.68, .38, .22), [new T.MeshBasicMaterial({ map: texPlaca }), new T.MeshLambertMaterial({ color: '#0D55AE' })]); placa.position.set(0, .22, -3.33); meio.add(placa);
  // a bolinha, no centro exato: meia esfera achatada sobre um aro
  const aro = new T.Mesh(new T.CylinderGeometry(1.85, 1.85, .22, 56), new T.MeshLambertMaterial({ color: Arte.BOLA.aro })); aro.position.y = .11; meio.add(aro);
  const fio = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, .03, 56), new T.MeshBasicMaterial({ color: '#FFFFFF' })); fio.position.y = .235; meio.add(fio);
  const gBola = new T.SphereGeometry(1.5, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), pBola = gBola.attributes.position, uBola = gBola.attributes.uv;
  for (let i = 0; i < pBola.count; i++) uBola.setXY(i, .5 + pBola.getX(i) / 3, .5 - pBola.getZ(i) / 3);      // o desenho cai de cima, como numa moeda
  const pintaBola = x => { x.save(); x.translate(256, 256); Arte.desenhaBola(x, 256); x.restore(); }, texBola = textura(512, 512, pintaBola), bola = new T.Mesh(gBola, new T.MeshBasicMaterial({ map: texBola })); bola.scale.y = .42; bola.position.y = .24; meio.add(bola);
  const folhas = textura(64, 64, x => { x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#CBD3D8'; for (let i = 0; i < 8; i++) x.fillRect(0, i * 8 + 5, 64, 2); });
  const ladoMonte = new T.MeshLambertMaterial({ map: folhas }), monte = new T.Mesh(new T.BoxGeometry(2, .42, 1.4), [ladoMonte, ladoMonte, new T.MeshBasicMaterial({ map: texCarta }), ladoMonte, ladoMonte, ladoMonte]);
  monte.position.set(3.5, .21, 3.6); monte.rotation.y = .16; meio.add(monte);

  /* abas de dono, hipoteca, destaque */
  const texFicha = i => textura(256, 128, x => {
    const c = Arte.PECAS[i].cor;
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = c; x.beginPath(); Arte.cantos(x, 12, 12, 232, 104, 18); x.fill();
    if (raiz.Path2D) { x.translate(128 - 46, 64 - 46); x.scale(92 / 24, 92 / 24); x.fillStyle = Arte.sobre(c); x.fill(new raiz.Path2D(Arte.PECAS[i].d), 'evenodd'); }
  });
  const matAba = new Map();
  const abaDe = i => { if (!matAba.has(i)) matAba.set(i, [new T.MeshBasicMaterial({ map: texFicha(i) }), new T.MeshLambertMaterial({ color: '#E3E8EC' })]); return matAba.get(i); };
  const gAba = chapa(.92, .46, .1, .1), gCasa = new T.PlaneGeometry(1, 2), gCanto = new T.PlaneGeometry(2, 2);
  const matHip = new T.MeshBasicMaterial({ transparent: true, opacity: .93, map: textura(128, 256, x => {
    x.fillStyle = 'rgba(70,78,88,.74)'; x.fillRect(0, 0, 128, 256); x.save(); x.translate(64, 150); x.rotate(-Math.PI / 2.6); x.fillStyle = '#fff'; x.beginPath(); Arte.cantos(x, -92, -19, 184, 38, 8); x.fill(); x.fillStyle = '#15202B'; x.font = `800 27px ${Arte.FONTE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Hipotecada', 0, 2); x.restore();
  }) });
  const abas = {}, hips = {};
  // O pote do Feriado: uma plaquinha do lado de fora do canto, como as de dono. Só é pintada quando o valor muda.
  let pote = null, poteV = -1;
  function pintaPote(V) {
    const c = casaDoPote();
    if (c < 0 || V.pote === undefined || V.pote === poteV) return;
    poteV = V.pote;
    if (!pote) { const t = textura(512, 128, () => {}); pote = new T.Mesh(chapa(1.92, .48, .1, .1), [new T.MeshBasicMaterial({ map: t }), new T.MeshLambertMaterial({ color: '#E3E8EC' })]); const [x, z] = ponto(c, -.5); pote.position.set(x, .09, z); pote.rotation.y = -centro(c)[0] * Math.PI / 2; cena.add(pote); }
    const t = pote.material[0].map; Arte.desenhaPote(t.image.getContext('2d'), 512, 128, poteV); t.needsUpdate = true;
  }
  function naCasa(c, geo, m, d, y) { const p = new T.Mesh(geo, m), [s] = centro(c), [x, z] = ponto(c, d); p.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); p.position.set(x, y, z); if (c % K) p.scale.x = LC; return p; }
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
  const cidades = TEMA.casas.filter(c => c.t === 'cidade').length, casinhas = new T.InstancedMesh(predio(.18, .17, .22, .13, '#FFFFFF', '#D9622B'), branco, 4 * cidades), hoteis = new T.InstancedMesh(predio(.6, .42, .26, .1, '#FFE9B8', '#C62828'), branco, cidades);
  // onde há obra, a faixa fica lisa: o símbolo da casa não aparece picado entre as casinhas
  const lisa = new T.PlaneGeometry(.965, .45); lisa.rotateX(-Math.PI / 2);
  const tampas = new T.InstancedMesh(lisa, new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), cidades), tom = new T.Color();
  for (let i = 0; i < cidades; i++) tampas.setColorAt(i, tom);      // a cor de todas já no primeiro desenho: criada depois, o Safari recusa desenhar as tampas
  for (const m of [casinhas, hoteis, tampas]) { m.frustumCulled = false; m.count = 0; cena.add(m); }
  const mx = new T.Matrix4(), qt = new T.Quaternion(), eixo = new T.Vector3(0, 1, 0), vp = new T.Vector3(), ve = new T.Vector3();
  function obras(V) {
    let a = 0, b = 0, f = 0;
    for (let c = 0; c < N; c++) {
      const n = V.obra[c]; if (!n) continue;
      const [s] = centro(c); qt.setFromAxisAngle(eixo, -s * Math.PI / 2);
      { const [x, z] = ponto(c, 1.77); tampas.setColorAt(f, tom.set(Arte.corDaCasa(c))); tampas.setMatrixAt(f++, mx.compose(vp.set(x, .006, z), qt, ve.set(LC, 1, 1))); }
      const cresce = nasce && nasce.c === c ? nasce.k : 1;
      if (n === 5) { const [x, z] = ponto(c, 1.77); ve.set(1, cresce, 1); hoteis.setMatrixAt(b++, mx.compose(vp.set(x, 0, z), qt, ve)); continue; }
      for (let i = 0; i < n; i++) { const [x, z] = ponto(c + (i - (n - 1) / 2) * -.225, 1.77); ve.set(LC, i === n - 1 ? cresce : 1, 1); casinhas.setMatrixAt(a++, mx.compose(vp.set(x, 0, z), qt, ve)); }
    }
    casinhas.count = a; hoteis.count = b; tampas.count = f; casinhas.instanceMatrix.needsUpdate = hoteis.instanceMatrix.needsUpdate = tampas.instanceMatrix.needsUpdate = true; if (tampas.instanceColor) tampas.instanceColor.needsUpdate = true;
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
      g.position.set(l.x, 0, l.z); g.scale.setScalar(l.k * 1.28 * maior); g.rotation.set(0, l.r + Math.PI - frente, 0);
    });
  }

  let V = null, nasce = null;
  const acesas = [];
  const andando = new Set();
  let parado = false, morto = false, quadro = 0, larg = 1, alt = 1, maior = 1, girou = 0, pulsando = false;
  const vista = criaVista({ quieto: o.quieto, suja: () => suja(), aoMudar: o.aoMudar, toca: c => { if (o.aoTocar) o.aoTocar(c); }, tocaBola: () => !!o.aoTocarBola && o.aoTocarBola() === true });
  function miraCamera() {
    const P = vista.agora(), E = eixos(P);
    cam.up.set(...E.a);
    cam.position.set(P.x + E.f[0] * P.d, E.f[1] * P.d, P.z + E.f[2] * P.d);
    cam.lookAt(P.x, 0, P.z);
    cam.near = Math.max(.5, P.d * .08); cam.far = P.d + 170;
    cam.aspect = larg / alt; cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -P.sx; cam.projectionMatrix.elements[9] = -P.sy;      // o meio da vista vai para o meio da parte livre da tela
    if (cam.projectionMatrixInverse) cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    // de longe as peças crescem um pouco, para ainda se ver quem é quem
    const m = 1 + .75 * sobe(entre((38 - vista.porCasa()) / 20, 0, 1));
    if (Math.abs(m - maior) > .004) { maior = m; if (V) arruma(); }
    const q = Math.round(P.az / Q) * Q;
    if (q !== girou) { girou = q; const de = meio.rotation.y, v = volta(q - de); anima(420, k => { if (girou === q) meio.rotation.y = de + v * mola(k); }); }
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
  function suja() { if (!quadro && !parado && !morto) quadro = requestAnimationFrame(desenha); }
  function desenha() {
    quadro = 0;
    if (morto || parado) return;
    const t = agoraMs(), dt = Math.min(.1, Math.max(.001, (t - antes) / 1000)); antes = t;
    for (const a of [...filas]) { const k = (t - a.t0) / a.ms; if (k >= 1) a.fim(); else a.f(k); }
    let mexe = vista.passo(dt);
    miraCamera();
    if (pulsando) { const k = o.quieto ? 1 : 1 + .09 * Math.sin(t / 210); bola.scale.set(k, .42 * k, k); aro.scale.set(k, 1, k); if (!o.quieto) mexe = true; }
    if (luz.visible) { luz.material.opacity = .28 + .16 * Math.sin(t / 260); mexe = true; }
    r.render(cena, cam);
    if (mexe || filas.size) suja();
  }

  function redimensiona() {
    larg = Math.max(1, el.clientWidth); alt = Math.max(1, el.clientHeight); vista.mede(larg, alt);
    r.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2.5)); r.setSize(larg, alt, false);
    if (!parado && !morto) { miraCamera(); r.render(cena, cam); }      // mudar o tamanho apaga o desenho: refaz já, senão pisca preto
    suja();
  }

  const tela = r.domElement;
  ligaDedos(tela, vista);
  const perdeu = e => { e.preventDefault(); if (o.aoFalhar) o.aoFalhar(); };
  tela.addEventListener('webglcontextlost', perdeu);
  tela.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  el.appendChild(tela);
  redimensiona();

  const m = {
    modo: '3d',
    mostra(W) {
      if (W.dono.length !== N) return;                           // mesa de outro tabuleiro: quem manda refaz esta antes
      const primeiro = !V;
      const trocou = V && V.eq.some((e, i) => !W.eq[i] || e.peca !== W.eq[i].peca);
      if (trocou || (V && V.eq.length !== W.eq.length)) { pecas.forEach(p => p && cena.remove(p)); pecas.length = 0; }
      V = W;
      for (let c = 0; c < N; c++) {
        const d = V.dono[c];
        if (d >= 0) { if (!abas[c]) { abas[c] = naCasa(c, gAba, abaDe(V.eq[d].peca), -.5, .09); abas[c].rotation.set(0, -centro(c)[0] * Math.PI / 2, 0); cena.add(abas[c]); } abas[c].material = abaDe(V.eq[d].peca); abas[c].visible = true; } else if (abas[c]) abas[c].visible = false;
        if (V.hip[c]) { if (!hips[c]) { hips[c] = naCasa(c, gCasa, matHip, 1, .006); cena.add(hips[c]); } hips[c].visible = true; } else if (hips[c]) hips[c].visible = false;
      }
      pintaPote(V); obras(V); arruma();
      if (primeiro) vista.foco(V.pos[V.vez] || 0, true);
      suja();
    },
    async anda(q, de, para, passos, ms) {
      if (!V || morto) return;
      const W = V, g = pecaDe(q), n = Math.abs(passos), sinal = passos < 0 ? -1 : 1;
      andando.add(q); g.visible = true;
      const k0 = g.scale.x, x0 = g.position.x, z0 = g.position.z;
      const vai = vista.podeSeguir(); if (vai) vista.segue(de);
      const alto = Math.min(.5, .5 * ms / n / 260);                // andada comprida é rápida: o pulo fica mais baixo
      await anima(ms, t => {
        const { i, u, h } = andada(t, n), f = de + sinal * (i + u);      // sai com peso, corre no meio e freia nas últimas casas
        let [x, z] = ponto(f, .8);
        if (i === 0 && u < 1) { x = x0 + (x - x0) * u; z = z0 + (z - z0) * u; }
        g.position.set(x, h * alto, z);
        const s = centro(f)[0]; g.rotation.y = -s * Math.PI / 2 + Math.PI - frente;
        g.scale.setScalar(k0 + (1.5 * maior - k0) * Math.min(1, t * 6));
        if (vai && vista.modo === 'segue' && !vista.tocando) vista.foco(f);
      });
      andando.delete(q); if (V === W) V.pos[q] = para; arruma(); suja();      // a mesa pode ter mudado no meio
      const s0 = g.scale.x; anima(ms ? 170 : 0, t => { if (!andando.has(q)) g.scale.y = s0 * (1 - .07 * Math.sin(Math.PI * t)); });      // assenta no tabuleiro
    },
    async pula(q, para, ms) {
      if (!V || morto) return;
      const W = V, g = pecaDe(q); andando.add(q);
      const x0 = g.position.x, z0 = g.position.z, [x1, z1] = ponto(para, 1);
      if (vista.podeSeguir()) vista.segue(para);
      await anima(ms, t => { const e = mola(t); g.position.set(x0 + (x1 - x0) * e, Math.sin(Math.PI * t) * 3, z0 + (z1 - z0) * e); });
      andando.delete(q); if (V === W) V.pos[q] = para; arruma(); suja();
    },
    async cresce(c) { if (!V || morto) return; await anima(600, t => { nasce = t >= 1 ? null : { c, k: Math.max(.05, 1.15 * Math.sin(Math.min(1, t * 1.1) * Math.PI / 1.72)) }; obras(V); }); nasce = null; if (V) obras(V); },
    brilha(c) { if (c === null || c < 0) { luz.visible = false; suja(); return; } const [s] = centro(c), [x, z] = ponto(c, 1); luz.geometry = c % K ? gCasa : gCanto; luz.scale.x = c % K ? LC : 1; luz.position.set(x, .008, z); luz.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); luz.visible = true; suja(); },
    acende(v) {                                                  // [{ c, cor }]: as casas do perigo e da ajuda, até a peça pousar
      v.forEach((x, i) => { const p = acesas[i] || (acesas[i] = new T.Mesh(gCasa, new T.MeshBasicMaterial({ transparent: true, opacity: .42, depthWrite: false }))), [s] = centro(x.c), [a, b] = ponto(x.c, 1); if (!p.parent) cena.add(p); p.geometry = x.c % K ? gCasa : gCanto; p.scale.x = x.c % K ? LC : 1; p.position.set(a, .007, b); p.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); p.material.color.set(x.cor); });
      acesas.forEach((p, i) => { p.visible = i < v.length; }); suja();
    },
    pulsa(b) { if (pulsando === !!b) return; pulsando = !!b; if (!b) { bola.scale.set(1, .42, 1); aro.scale.set(1, 1, 1); } suja(); },      // a bolinha bate quando é a hora de jogar os dados
    ...controles(vista),
    redesenha() { [0, 1, 2, 3].forEach(s => { const c = faixas[s].image, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); Arte.desenhaLado(x, s, grande); faixas[s].needsUpdate = true; }); const x = miolo.image.getContext('2d'); Arte.desenhaMiolo(x, ladoMiolo, true); miolo.needsUpdate = true; for (const [t, f] of [[texPlaca, pintaPlaca], [texCarta, pintaCarta], [texBola, pintaBola]]) { f(t.image.getContext('2d')); t.needsUpdate = true; } suja(); },
    redimensiona,
    pausa(b) { parado = !!b; if (parado) { vista.largaDedos(); cancelAnimationFrame(quadro); quadro = 0; for (const a of [...filas]) a.fim(); } else { antes = agoraMs(); suja(); } },
    _desenha: () => { miraCamera(); r.render(cena, cam); }, _r: r, _cam: cam, _vista: vista,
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
  let V = null, morto = false, larg = 1, alt = 1, luz = -1, parado = false, quadro = 0, antes = 0, pulsando = false;
  const vista = criaVista({ plana: true, quieto: o.quieto, suja: () => suja(), aoMudar: o.aoMudar, toca: k => { if (o.aoTocar) o.aoTocar(k); }, tocaBola: () => !!o.aoTocarBola && o.aoTocarBola() === true });
  function suja() { if (!quadro && !parado && !morto) quadro = requestAnimationFrame(() => { quadro = 0; const t = agoraMs(), mexe = vista.passo(Math.min(.1, Math.max(.001, (t - antes) / 1000))); antes = t; desenha(); if (mexe || (pulsando && !o.quieto)) suja(); }); }
  let base = null;
  const U = 110;
  function pinta() {                                             // o tabuleiro inteiro desenhado uma vez, 18 x 18
    if (!x) return;
    base = document.createElement('canvas'); base.width = base.height = 18 * U;
    const b = base.getContext('2d');
    b.save(); b.translate(2 * U, 2 * U); Arte.desenhaMiolo(b, 14 * U); b.restore();
    for (let s = 0; s < 4; s++) { b.save(); b.translate(9 * U, 9 * U); b.rotate(s * Math.PI / 2); b.translate(-7 * U, 7 * U); Arte.desenhaLado(b, s, U); b.restore(); }
  }
  let papel = null;
  function pintaPapel() {                                        // o papel de parede, por baixo, girando junto com a mesa
    if (papel === null) { papel = 0; const c = document.createElement('canvas'); c.width = c.height = 256; const y = c.getContext('2d'); if (y) { Arte.desenhaPapel(y, 256); papel = x.createPattern(c, 'repeat') || 0; } }
    if (!papel) return;
    x.save(); x.scale(4 / 256, 4 / 256); x.fillStyle = papel; x.fillRect(-5120, -5120, 10240, 10240); x.restore();
  }
  const voo = new Map();
  let acesas = [];
  function desenha() {
    if (!x || morto || !V || parado) return;
    if (!base) pinta();
    const r = Math.min(raiz.devicePixelRatio || 1, 2.5);
    x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = FUNDO_TELA; x.fillRect(0, 0, larg, alt);
    const P = vista.agora(), z = alt / 2 / (TG * P.d);           // pontos da tela por casa
    x.translate(larg / 2 * (1 + P.sx), alt / 2 * (1 - P.sy)); x.scale(z, z); x.rotate(P.az); x.translate(-P.x, -P.z);
    pintaPapel();
    x.fillStyle = '#0A4DA0'; x.beginPath(); Arte.cantos(x, -10.2, -10.2, 20.4, 20.4, .9); x.fill();
    x.drawImage(base, -9, -9, 18, 18);
    if (pulsando) { const k = o.quieto ? .5 : .5 + .5 * Math.sin(agoraMs() / 210); x.strokeStyle = `rgba(21,32,43,${.9 - .5 * k})`; x.lineWidth = .16; x.beginPath(); x.arc(0, 0, 2.05 + .45 * k, 0, 7); x.stroke(); }
    const em = (c, d, f) => { const [l] = centro(c), [a, b] = ponto(c, d); x.save(); x.translate(a, b); x.rotate(l * Math.PI / 2); f(); x.restore(); };
    for (let k = 0; k < N; k++) {
      if (V.hip[k]) em(k, 1, () => { x.scale(LC, 1); x.fillStyle = 'rgba(70,78,88,.72)'; x.fillRect(-.5, -1, 1, 2); x.rotate(-1.2); x.fillStyle = '#fff'; x.fillRect(-.72, -.15, 1.44, .3); x.fillStyle = '#15202B'; x.font = `800 .21px ${Arte.FONTE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Hipotecada', 0, .01); });
      if (V.dono[k] >= 0) em(k, -.5, () => { x.scale(LC, 1); const p = V.eq[V.dono[k]].peca; x.fillStyle = '#fff'; x.fillRect(-.46, -.24, .92, .48); x.fillStyle = Arte.PECAS[p].cor; x.fillRect(-.42, -.2, .84, .4); icone(p, 0, 0, .34); });
      if (V.obra[k]) em(k, 1.77, () => { x.scale(LC, 1); const n = V.obra[k]; x.fillStyle = Arte.corDaCasa(k); x.fillRect(-.485, -.226, .97, .45); if (n === 5) { x.fillStyle = '#C62828'; x.fillRect(-.3, -.14, .6, .28); x.strokeStyle = '#fff'; x.lineWidth = .03; x.strokeRect(-.3, -.14, .6, .28); } else for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .225; x.fillStyle = '#fff'; x.fillRect(a - .1, -.11, .2, .24); x.fillStyle = '#D9622B'; x.fillRect(a - .08, -.09, .16, .2); } });
      const ac = acesas.find(y => y.c === k); if (ac) em(k, 1, () => { x.globalAlpha = .42; x.fillStyle = ac.cor; const w = k % K ? .5 * LC : 1; x.fillRect(-w, -1, 2 * w, 2); x.globalAlpha = 1; });
      if (luz === k) em(k, 1, () => { x.fillStyle = 'rgba(255,196,0,.35)'; const w = k % K ? .5 * LC : 1; x.fillRect(-w, -1, 2 * w, 2); });
    }
    if (V.pote !== undefined && casaDoPote() >= 0) em(casaDoPote(), -.5, () => { x.translate(-.96, -.24); x.scale(1.92 / 512, .48 / 128); Arte.desenhaPote(x, 512, 128, V.pote); });
    V.eq.forEach((e, q) => {
      if (!V.vivo[q]) return;
      let a, b, t = .3;
      if (voo.has(q)) [a, b] = voo.get(q);
      else { const c = V.pos[q], preso = !!V.preso[q], j = V.eq.map((_, i) => i).filter(i => V.vivo[i] && V.pos[i] === c && !!V.preso[i] === preso && !voo.has(i)), { k, v } = vagas(c, j.length, preso), i = j.indexOf(q), [l] = centro(c), [bx, bz] = ponto(c, 1), [dx, dz] = gira(v[i][0], 1 - v[i][1], l); a = bx + dx; b = bz + dz; t = .3 * k; }
      x.save(); x.translate(a, b); x.rotate(-P.az); t *= 1 + .6 * sobe(entre((38 - z) / 20, 0, 1));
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
  ligaDedos(c, vista);
  const m = {
    modo: 'plano',
    mostra(W) { if (W.dono.length !== N) return; const p = !V; V = W; if (p) vista.foco(V.pos[V.vez] || 0, true); desenha(); },
    async anda(q, de, para, passos, ms) { if (!V) return; const W = V, vai = vista.podeSeguir(), n = Math.abs(passos), s = passos < 0 ? -1 : 1; if (vai) vista.segue(de); await anima(ms, t => { const { i, u } = andada(t, n), f = de + s * (i + u); voo.set(q, ponto(f, .8)); if (vai && vista.modo === 'segue' && !vista.tocando) vista.foco(f); }); voo.delete(q); if (V === W) V.pos[q] = para; desenha(); },
    async pula(q, para, ms) { if (!V) return; const W = V, [a, b] = ponto(V.pos[q], 1), [u, v] = ponto(para, 1); if (vista.podeSeguir()) vista.segue(para); await anima(ms, t => { const e = mola(t); voo.set(q, [a + (u - a) * e, b + (v - b) * e]); }); voo.delete(q); if (V === W) V.pos[q] = para; desenha(); },
    async cresce() { desenha(); },
    brilha(k) { luz = k === null ? -1 : k; desenha(); },
    acende(v) { acesas = v; desenha(); },
    pulsa(b) { if (pulsando === !!b) return; pulsando = !!b; desenha(); suja(); },
    ...controles(vista),
    redesenha() { base = null; desenha(); },
    redimensiona() { larg = Math.max(1, el.clientWidth); alt = Math.max(1, el.clientHeight); vista.mede(larg, alt); const r = Math.min(raiz.devicePixelRatio || 1, 2.5); c.width = Math.round(larg * r); c.height = Math.round(alt * r); desenha(); },
    pausa(b) { parado = !!b; if (parado) { vista.largaDedos(); cancelAnimationFrame(quadro); quadro = 0; for (const f of [...vivas]) f(); } else { antes = agoraMs(); desenha(); suja(); } },
    _vista: vista,
    destroi() { morto = true; cancelAnimationFrame(quadro); for (const f of [...vivas]) f(); c.remove(); },
  };
  m.redimensiona();
  return m;
}

const Mesa = {
  centro, ponto, casaEm, vagas, modelos, mede,
  cria(el, o = {}) {
    mede();
    if (!o.plano && raiz.THREE) { try { return cria3d(el, o); } catch (e) { el.textContent = ''; if (raiz.console && console.info) console.info('Mesa plana: ' + (e && e.message)); } }
    return criaPlana(el, o);
  },
};
raiz.Mesa = Mesa;
})(typeof window !== 'undefined' ? window : globalThis);
