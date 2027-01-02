// A mesa: tabuleiro limpo visto de cima, com só as peças, as casinhas e os hotéis em 3D. Não sabe regra nenhuma: mostra o que mandam.
//   const m = Mesa.cria(elemento, {plano, quieto, aoTocar(casa), visual: {tema, cidades}})      visual: ver Arte.TEMAS e Arte.CIDADES; sem ele, raiz.DONOS_VISUAL ou o clássico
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

// Junta tudo o que está num grupo numa malha só, com a cor de cada pedaço em cada ponto: uma chamada de desenho no lugar de dezenas.
function assa(T, G, material) {
  const P = [], M = [], K = [], a = new T.Vector3(); G.updateMatrixWorld(true); const volta = new T.Matrix4().copy(G.matrixWorld).invert();
  G.traverse(o => {
    if (!o.isMesh) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new T.Matrix4().multiplyMatrices(volta, o.matrixWorld)), p = g.attributes.position, n = g.attributes.normal, c = o.material.color;
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(n, i).normalize(); P.push(p.getX(i), p.getY(i), p.getZ(i)); M.push(a.x, a.y, a.z); K.push(c.r, c.g, c.b); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(M, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
  return new T.Mesh(g, material);
}
// Os personagens de peoes.js, quando existem; as outras peças são montadas aqui.
function modelos(T, simples) {
  const mats = new Map(), pele = simples ? new T.MeshLambertMaterial({ vertexColors: true }) : new T.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: 0, envMapIntensity: .7 });
  const mat = cor => { if (!mats.has(cor)) mats.set(cor, { color: new T.Color(cor).convertSRGBToLinear() }); return mats.get(cor); };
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
    if (raiz.Peoes && raiz.Peoes.tem(i)) { const P = raiz.Peoes.malha(T, i, { simples }); if (P) return P; }
    const G = new T.Group(), c = Arte.PECAS[i].cor, R = new T.Group();
    const pe = new T.Mesh(g.cil, mat(c)); pe.scale.set(.25, .05, .25); pe.position.y = .025; G.add(pe);
    const aro = new T.Mesh(g.cil, mat('#FFFFFF')); aro.scale.set(.27, .025, .27); aro.position.y = .0125; G.add(aro);
    const corpo = new T.Group(); corpo.position.y = .04; G.add(corpo);
    faz[i](corpo, c); R.add(assa(T, G, pele));
    return R;
  };
}

/* ---------- as formas do tabuleiro de colecionador ---------- */

// Vai juntando pedaços numa malha só, com a cor em cada ponto. base = onde o próximo pedaço é posto.
function bloco(T) {
  const P = [], M = [], K = [], a = new T.Vector3(), mx = new T.Matrix4(), qt = new T.Quaternion(), eu = new T.Euler(), vp = new T.Vector3(), ve = new T.Vector3();
  const B = {
    base: new T.Matrix4(),
    poe(geo, cor, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
      mx.compose(vp.set(x, y, z), qt.setFromEuler(eu.set(rx, ry, rz)), ve.set(sx, sy, sz)).premultiply(B.base);
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(mx), p = g.attributes.position, n = g.attributes.normal, c = new T.Color(cor).convertSRGBToLinear();
      for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(n, i).normalize(); P.push(p.getX(i), p.getY(i), p.getZ(i)); M.push(a.x, a.y, a.z); K.push(c.r, c.g, c.b); }
      g.dispose(); return B;
    },
    // faces soltas: cada uma é [cor, ponto, ponto, ponto, (ponto)], com a volta contra o relógio vista de fora
    faces(v) { for (const [cor, ...q] of v) { const c = new T.Color(cor).convertSRGBToLinear(), b = new T.Vector3(), e = new T.Vector3(), tri = (i, j, k) => { const V = [q[i], q[j], q[k]].map(p => new T.Vector3(...p).applyMatrix4(B.base)); b.subVectors(V[1], V[0]); e.subVectors(V[2], V[0]); b.cross(e).normalize(); for (const p of V) { P.push(p.x, p.y, p.z); M.push(b.x, b.y, b.z); K.push(c.r, c.g, c.b); } }; tri(0, 1, 2); if (q[3]) tri(0, 2, 3); } return B; },
    fim() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(M, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); return g; },
  };
  return B;
}
// O contorno de uma chapa w x h de cantos redondos, lado por lado, emendado no meio de cada canto: [lado, ângulo, sinal x, sinal z].
function contorno(seg) { const v = []; for (let s = 0; s < 4; s++) for (const k of [-1, 1]) for (let i = 0; i <= seg; i++) { const g = s * Q + k * Q / 2 * (k < 0 ? 1 - i / seg : i / seg), m = s * Q + k * Q / 4; v.push([s, g, Math.sign(Math.sin(m)), Math.sign(Math.cos(m))]); } return v; }
const noContorno = (w, h, r, o, [s, g, sx, sz]) => { const X = w / 2 - r, Z = h / 2 - r, R = r + o; return R > 0 ? [sx * X + Math.sin(g) * R, sz * Z + Math.cos(g) * R, Math.sin(g), Math.cos(g)] : [sx * (X + R), sz * (Z + R), Math.sin(s * Q), Math.cos(s * Q)]; };
// Um perfil que corre em volta da chapa: pontos [para fora, altura], de dentro para fora. Serve para a moldura e para os aros.
function varre(T, w, h, r, perfil, seg = 6, quina = .75) {
  const C = contorno(seg), P = [], M = [], U = [], I = [], nf = [];
  for (let j = 0; j + 1 < perfil.length; j++) { const a = perfil[j + 1][0] - perfil[j][0], b = perfil[j + 1][1] - perfil[j][1], l = Math.hypot(a, b) || 1; nf.push([-b / l, a / l]); }
  const junto = (a, b) => b && a[0] * b[0] + a[1] * b[1] > quina ? [a[0] + b[0], a[1] + b[1]] : a;
  for (let j = 0; j + 1 < perfil.length; j++) {
    const base = P.length / 3, n0 = junto(nf[j], nf[j - 1]), n1 = junto(nf[j], nf[j + 1]);
    for (const c of C) for (const [q, n] of [[perfil[j], n0], [perfil[j + 1], n1]]) { const [x, z, dx, dz] = noContorno(w, h, r, q[0], c), l = Math.hypot(n[0], n[1]) || 1; P.push(x, q[1], z); M.push(dx * n[0] / l, n[1] / l, dz * n[0] / l); U.push((c[0] % 2 ? z : x) / 5, c[0] * .25 + (q[0] - q[1]) * .2); }
    for (let i = 0; i < C.length; i++) { const k = (i + 1) % C.length; if (C[i][0] !== C[k][0] && Math.hypot(P[(base + i * 2) * 3] - P[(base + k * 2) * 3], P[(base + i * 2) * 3 + 2] - P[(base + k * 2) * 3 + 2]) < 1e-6) continue; const a = base + i * 2, b = a + 1, c = base + k * 2, d = c + 1; I.push(a, b, d, a, d, c); }
  }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(M, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); G.setIndex(I); return G;
}
// Uma face de esmalte: chapa de cantos redondos, um pouco estufada, com o desenho visto de cima. y = altura da beirada.
function almofada(T, w, h, r, y, sobe, aneis = 5, seg = 5) {
  const C = contorno(seg), P = [0, y + sobe, 0], U = [.5, .5], I = [];
  for (let a = 1; a <= aneis; a++) { const k = 1 - (1 - a / aneis) ** 1.6; for (const c of C) { const [x, z] = noContorno(w, h, r, 0, c); P.push(x * k, y + sobe * (1 - k ** 3.2), z * k); U.push(.5 + x * k / w, .5 - z * k / h); } }
  const n = C.length; for (let i = 0; i < n; i++) { const k = (i + 1) % n; I.push(0, 1 + i, 1 + k); for (let a = 0; a + 1 < aneis; a++) { const p = 1 + a * n, q = p + n; I.push(p + i, q + i, q + k, p + i, q + k, p + k); } }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); G.setIndex(I); G.computeVertexNormals(); return G;
}
function juntaGeo(T, v) {                                        // várias formas lisas numa só, sem cor
  const P = [], M = []; for (const g0 of v) { const g = g0.index ? g0.toNonIndexed() : g0; P.push(...g.attributes.position.array); M.push(...g.attributes.normal.array); }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(M, 3)); return G;
}
// Casinha de telhado de quatro águas: parede, beiral, porta, duas janelas e chaminé. A frente é +z.
function geoCasa(T) {
  const B = bloco(T), w = .078, d = .085, h = .135, e = .102, f = .112, t = .135, c = .035, P = '#FFF7E6', L = '#D2552C', E = '#E98A4E', J = '#8CC3DC';
  B.faces([[P, [-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]], [P, [w, 0, -d], [-w, 0, -d], [-w, h, -d], [w, h, -d]], ['#F1E3C6', [w, 0, d], [w, 0, -d], [w, h, -d], [w, h, d]], ['#F1E3C6', [-w, 0, -d], [-w, 0, d], [-w, h, d], [-w, h, -d]],
    [L, [-e, h, f], [e, h, f], [c, h + t, 0], [-c, h + t, 0]], [L, [e, h, -f], [-e, h, -f], [-c, h + t, 0], [c, h + t, 0]], [L, [e, h, f], [e, h, -f], [c, h + t, 0]], [L, [-e, h, -f], [-e, h, f], [-c, h + t, 0]],
    [E, [-e, h - .016, f], [e, h - .016, f], [e, h, f], [-e, h, f]], [E, [e, h - .016, -f], [-e, h - .016, -f], [-e, h, -f], [e, h, -f]], [E, [e, h - .016, f], [e, h - .016, -f], [e, h, -f], [e, h, f]], [E, [-e, h - .016, -f], [-e, h - .016, f], [-e, h, f], [-e, h, -f]]]);
  const q = (cor, x0, x1, y0, y1, z) => B.faces([[cor, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]]);
  q('#7A4526', -.02, .02, 0, .082, d + .003); q(J, -.062, -.032, .045, .09, d + .003); q(J, .032, .062, .045, .09, d + .003);
  B.poe(new T.BoxGeometry(1, 1, 1), '#F1E3C6', .05, h + .08, -.045, .028, .1, .028);
  return B.fim();
}
// Hotel: três andares de janelas, marquise, platibanda e uma torre recuada.
function geoHotel(T) {
  const B = bloco(T), cx = new T.BoxGeometry(1, 1, 1), V = '#C8322B', M = '#FFF3DA', J = '#BFE6F5', O = '#E7BE62';
  B.poe(cx, M, 0, .02, 0, .68, .04, .36); B.poe(cx, V, 0, .215, 0, .62, .37, .3); B.poe(cx, M, 0, .41, 0, .67, .035, .35); B.poe(cx, V, 0, .49, -.02, .3, .15, .2); B.poe(cx, M, 0, .575, -.02, .35, .03, .25); B.poe(cx, O, 0, .6, -.02, .16, .02, .1);
  B.poe(cx, O, 0, .115, .175, .22, .018, .07); B.poe(cx, '#6B2A1B', 0, .06, .152, .1, .1, .006);
  for (const s of [1, -1]) for (let a = 0; a < 3; a++) for (let i = 0; i < 5; i++) { if (!a && i === 2 && s > 0) continue; B.poe(cx, J, (i - 2) * .115, .1 + a * .105, s * .151, .062, .062, .006); }
  for (const s of [1, -1]) for (let a = 0; a < 3; a++) for (const z of [-.07, .07]) B.poe(cx, J, s * .311, .1 + a * .105, z, .006, .062, .07);
  for (const x of [-.08, 0, .08]) B.poe(cx, J, x, .495, .081, .045, .07, .006);
  return B.fim();
}
/* As cidades do meio em relevo, para quem escolher: uma malha só. Cada lado é montado olhando para quem está sentado ali. */
function geoMaquete(T, noite) {
  const B = bloco(T), cx = new T.BoxGeometry(1, 1, 1), cil = new T.CylinderGeometry(1, 1, 1, 18), co = new T.ConeGeometry(1, 1, 18), bo = new T.SphereGeometry(1, 16, 10), meia = new T.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), torno = (p, n = 20) => new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), n);
  const n = (d, e) => noite ? e : d, P = n('#FFF6E0', '#A9B6D8'), P2 = n('#F0D9A6', '#8594C2'), J = n('#5E9DBE', '#FFD469'), V = '#CC3B2E', F = n('#4E9250', '#2F6B5A'), TR = n('#80583A', '#4A3A3C'), TE = n('#CF6338', '#96505A'), AC = n('#C3CED4', '#94A3C8'), ES = n('#5F6E78', '#B4C1E2'), AG = n('#BFE8F4', '#A9CDEC'), PE = n('#C99C5A', '#6F6B89'), GR = n('#86B04F', '#2F5E56');
  const lado = s => { B.base.makeRotationY(-s * Math.PI / 2); };
  const caixa = (cor, x, y, z, w, h, d, ry = 0) => B.poe(cx, cor, x, y + h / 2, z, w, h, d, 0, ry, 0);
  const casa = (x, z, k = 1, cor = TE) => { caixa(P, x, 0, z, .42 * k, .26 * k, .34 * k); B.poe(new T.ConeGeometry(.72, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), cor, x, (.26 + .12) * k, z, .5 * k, .24 * k, .42 * k); caixa('#7A4526', x, 0, z + .17 * k, .09 * k, .16 * k, .01); for (const d of [-.13, .13]) caixa(J, x + d * k, .1 * k, z + .17 * k, .08 * k, .08 * k, .01); };
  const arvore = (x, z, k = 1, cor = F) => { B.poe(cil, TR, x, .12 * k, z, .035 * k, .24 * k, .035 * k); for (const [a, b, c, r] of [[0, .42, 0, .2], [.13, .32, .04, .14], [-.12, .33, -.03, .15]]) B.poe(bo, cor, x + a * k, b * k, z + c * k, r * k, r * .9 * k, r * k); };
  const araucaria = (x, z, k = 1) => { B.poe(new T.CylinderGeometry(.5, 1, 1, 10), TR, x, .42 * k, z, .045 * k, .84 * k, .045 * k); for (const [y, r, q] of [[.62, .2, 5], [.78, .28, 7]]) for (let i = 0; i < q; i++) { const a = i / q * 6.283 + y * 7; B.poe(cil, TR, x + Math.cos(a) * r * .5 * k, y * k, z + Math.sin(a) * r * .5 * k, .012 * k, r * k, .012 * k, 0, -a, 1.35); B.poe(bo, F, x + Math.cos(a) * r * k, (y + .05) * k, z + Math.sin(a) * r * k, .095 * k, .05 * k, .095 * k); } B.poe(bo, F, x, .92 * k, z, .15 * k, .07 * k, .15 * k); };
  const predio = (x, z, w, h, d, cor = P) => { caixa(cor, x, 0, z, w, h, d); caixa(n('#FFFFFF', '#C4CEEA'), x, h, z, w + .03, .03, d + .03); caixa(P2, x, h + .03, z, w * .4, .08, d * .4); const m = Math.floor(h / .13); for (let i = 0; i < m; i++) { const y = .06 + i * .13; caixa(J, x, y, z + d / 2, w * .84, .065, .008); caixa(J, x + w / 2, y, z, .008, .065, d * .8); caixa(J, x - w / 2, y, z, .008, .065, d * .8); } };
  const represa = (x, z, w, h, q) => { B.poe(new T.CylinderGeometry(.5, .5 * 2.1, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), P2, x, h / 2, z, w, h, .32); caixa(P, x, h, z, w + .1, .06, .2); for (let i = 0; i < q; i++) B.poe(cx, AG, x + (i + .5 - q / 2) * w / q, h * .46, z + .245, w / q * .5, h * .95, .02, -.5); };
  /* Laranjeiras do Sul, Campo Mourão e as águas do Paraná */
  lado(0);
  B.poe(meia, n('#B9953F', '#2C4678'), 3.75, 0, 5.5, .85, .42, .62); caixa(P2, 3.75, .4, 5.5, .24, .12, .24); B.poe(torno([[0, 0], [.13, 0], [.085, .3], [.1, .5], [.07, .56], [0, .58]]), P, 3.75, .5, 5.5); B.poe(bo, P, 3.75, 1.14, 5.5, .07, .08, .07); B.poe(cx, P, 3.75, .98, 5.5, .8, .07, .08);
  for (let i = 0; i < 3; i++) { B.poe(cil, AC, 1.75 + i * .5, .38, 5.75, .22, .76, .22); B.poe(co, n('#9FB0BA', '#7C8CB4'), 1.75 + i * .5, .85, 5.75, .25, .2, .25); } caixa(ES, 2.25, .96, 5.75, 1.15, .03, .05);
  caixa(P, .3, 0, 5.85, 1.05, .5, .42); caixa(P2, .3, .5, 5.85, 1.1, .04, .46); for (let a = 0; a < 2; a++) for (let i = 0; i < 6; i++) caixa(J, .3 + (i - 2.5) * .16, .1 + a * .2, 6.06, .09, .1, .008); caixa('#FFFFFF', .3, .54, 5.95, .34, .26, .06); caixa(V, .3, .58, 5.985, .06, .18, .01); caixa(V, .3, .64, 5.985, .18, .06, .01);
  arvore(1.12, 5.95, .9); arvore(-.55, 5.95, 1); casa(4.75, 6.2, .8); casa(3.9, 6.25, .8);
  represa(-2.5, 5.75, 1.3, .55, 4); B.poe(meia, PE, -4.25, 0, 5.85, .5, .16, .36); for (let i = 0; i < 5; i++) B.poe(new T.CylinderGeometry(.9, 1, 1, 18), i % 2 ? V : P, -4.25, .2 + i * .15, 5.85, .15 - i * .012, .15, .15 - i * .012); B.poe(cil, ES, -4.25, .87, 5.85, .13, .03, .13); B.poe(cil, '#FFE27A', -4.25, .94, 5.85, .07, .12, .07); B.poe(co, V, -4.25, 1.06, 5.85, .12, .13, .12);
  B.poe(bo, V, -3.3, .03, 6.3, .3, .07, .1); B.faces([['#FFFFFF', [-3.3, .1, 6.3], [-3.02, .1, 6.3], [-3.28, .62, 6.3]], ['#FFFFFF', [-3.02, .1, 6.3], [-3.3, .1, 6.3], [-3.28, .62, 6.3]], ['#E8EDF1', [-3.56, .1, 6.3], [-3.34, .1, 6.3], [-3.34, .5, 6.3]], ['#E8EDF1', [-3.34, .1, 6.3], [-3.56, .1, 6.3], [-3.34, .5, 6.3]]]);
  /* Ponta Grossa, Cascavel e Ciudad del Este */
  lado(1);
  B.poe(torno([[0, 0], [.42, 0], [.3, .12], [.2, .3], [.21, .42], [.42, .52], [.52, .66], [.5, .76], [.36, .84], [0, .86]], 14), PE, 3.75, 0, 5.6); B.poe(torno([[.205, .36], [.235, .38], [.205, .41]], 14), n('#A87B3C', '#56536F'), 3.75, 0, 5.6);
  araucaria(2.55, 5.75, 1); araucaria(1.9, 6, .8); araucaria(4.95, 6, .78);
  B.faces([-1, 1].flatMap(s => [[P, [s * .78, 0, 6], [s * .1, 0, 6], [s * .22, .95, 5.75]], [P2, [s * .1, 0, 5.5], [s * .78, 0, 5.5], [s * .22, .95, 5.75]], [P, [s * .78, 0, 5.5], [s * .78, 0, 6], [s * .22, .95, 5.75]], [P2, [s * .1, 0, 6], [s * .1, 0, 5.5], [s * .22, .95, 5.75]]]).flatMap(f => [f, [f[0], f[1], f[3], f[2]]])); caixa(J, 0, 0, 5.75, .3, .4, .3); caixa(ES, 0, .4, 5.75, .025, .55, .025); caixa(ES, 0, .78, 5.75, .16, .025, .025);
  casa(1.15, 6, .85); casa(-1.25, 6, .85);
  B.poe(new T.TorusGeometry(1.25, .05, 8, 28, Math.PI), P, -3.4, .0, 5.55, 1, .78, 1); B.poe(new T.TorusGeometry(1.25, .05, 8, 28, Math.PI), P, -3.4, .0, 5.95, 1, .78, 1); caixa(ES, -3.4, .34, 5.75, 3.5, .05, .46); caixa('#FFFFFF', -3.4, .392, 5.75, 3.4, .004, .03); for (let i = 0; i < 9; i++) { const x = -3.4 + (i - 4) * .24, h = Math.sqrt(Math.max(0, 1.25 ** 2 - (x + 3.4) ** 2)) * .78; for (const z of [5.55, 5.95]) caixa(P2, x, Math.min(h, .36), z, .018, Math.abs(h - .36), .018); } for (const [x, c, z] of [[-4.2, V, 5.65], [-3.2, '#2A6FC4', 5.85], [-2.3, '#F2B705', 5.65]]) { caixa(c, x, .4, z, .22, .06, .11); caixa('#DDEFF6', x, .46, z, .12, .05, .1); }
  /* Maringá e Foz do Iguaçu */
  lado(2);
const cone = new T.LatheGeometry([[.5, 0], [.33, .26], [.2, .56], [.1, .9], [.02, 1.3]].map(([a, b]) => new T.Vector2(a, b)), 28), cp = cone.attributes.position; for (let i = 0; i < cp.count; i++) if ((i / 5 | 0) % 2) { cp.setX(i, cp.getX(i) * .84); cp.setZ(i, cp.getZ(i) * .84); } const liso = cone.toNonIndexed(); liso.computeVertexNormals(); B.poe(liso, P, 3.2, 0, 5.7); caixa(ES, 3.2, 1.28, 5.7, .025, .24, .025); caixa(ES, 3.2, 1.42, 5.7, .11, .025, .025); for (const z of [5.22, 6.18]) caixa(J, 3.2, 0, z, .18, .24, .04);
  for (const [x, z, k] of [[4.9, 6.15, 1], [4.2, 5.8, 1.15], [2.3, 5.95, .9], [4.35, 6.4, .8]]) arvore(x, z, k, n('#D583B8', '#8D5A9C')); casa(1.65, 6, .8);
  represa(-.1, 5.72, 1.9, .55, 7);
  for (const [x, z, w, h, d, c] of [[-4.6, 5.3, 1.1, .62, .9, GR], [-3.45, 5.2, 1.5, .7, .8, GR], [-2.3, 5.35, .95, .58, .9, GR]]) { caixa(n('#A57C42', '#5B5876'), x, 0, z, w, h, d); caixa(c, x, h, z, w + .04, .06, d + .04); } for (const [x, w, z, h, v = 1] of [[-4.85, .36, 5.78, .62], [-4.35, .24, 5.78, .62], [-3.85, .3, 5.63, .7], [-3.35, .42, 5.63, .7], [-2.9, .2, 5.63, .7], [-2.35, .46, 5.83, .58], [-4.7, .5, 4.82, .62, -1], [-3.75, .42, 4.77, .7, -1], [-3.15, .6, 4.77, .7, -1], [-2.3, .4, 4.87, .58, -1]]) { caixa(n('#E9F8FC', '#CFE4F7'), x, 0, z, w, h + .07, .07); caixa('#FFFFFF', x + w * .15, 0, z + .03 * v, w * .25, h + .06, .03); B.poe(bo, '#FFFFFF', x, .05, z + .14 * v, w * .62, .1, .16); } for (const [x, z] of [[-4.95, 5], [-3.7, 4.95], [-3, 5], [-2.1, 5.05]]) B.poe(bo, F, x, .72, z, .17, .13, .15);
  B.poe(new T.CylinderGeometry(.6, 1, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), P, -1.45, .4, 5.95, .13, .8, .13); for (const [y, c] of [[.3, '#2A6FC4'], [.4, '#F2C21B'], [.5, '#2A8F4E']]) caixa(c, -1.45, y, 5.95, .17, .07, .17); B.poe(new T.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), TE, -1.45, .9, 5.95, .1, .2, .1);
  /* Porto Alegre, Curitiba e Balneário Camboriú */
  lado(3);
  caixa(P2, 3.75, 0, 5.95, .7, .34, .4); for (let i = 0; i < 4; i++) caixa(J, 3.75 + (i - 1.5) * .16, .12, 6.15, .08, .12, .008); B.poe(new T.CylinderGeometry(.7, 1, 1, 16), P, 3.9, .7, 5.85, .09, .8, .09); B.poe(cil, V, 3.9, 1.05, 5.85, .07, .12, .07);
  B.poe(torno([[.44, .06], [.62, .0], [.74, 0], [.8, .34], [.72, .36], [.5, .12]], 28), P, 2.2, 0, 5.72, 1.05, 1, .62); B.poe(torno([[.785, .12], [.8, .12], [.8, .24], [.79, .24]], 28), V, 2.2, 0, 5.72, 1.06, 1, .63); B.poe(cil, '#5DA84C', 2.2, .05, 5.72, .5, .03, .28); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; B.poe(cx, '#FFFFFF', 2.2 + Math.cos(a) * .78, .36, 5.72 + Math.sin(a) * .46, .03, .14, .03, 0, -a, 0); }
  const vidro = n('#CDEBF3', '#F7D074'), aro = n('#6FA0B3', '#8A7440'); for (const [x, r] of [[-.68, .3], [.68, .3], [0, .46]]) { B.poe(new T.CylinderGeometry(1, 1, 1, 18, 1, false, -Math.PI / 2, Math.PI), vidro, x, .1, 5.75, r, .6, r, -Math.PI / 2, 0, 0); caixa(vidro, x, 0, 5.75, 2 * r, .1, .6); for (const z of [5.45, 5.6, 5.75, 5.9, 6.05]) B.poe(new T.TorusGeometry(1, .03, 4, 16, Math.PI), aro, x, .1, z, r, r, r); }
  araucaria(1.12, 6, .72);
  predio(-1.75, 5.85, .36, .82, .34); predio(-2.25, 5.65, .36, 1.22, .34, P2); predio(-2.75, 5.85, .38, .96, .34); predio(-3.25, 5.65, .34, 1.1, .34, P2); predio(-3.72, 5.85, .34, .74, .34);
  for (const [x, z, c] of [[-3.3, 6.42, V], [-2.5, 6.38, '#2A6FC4'], [-1.9, 6.42, '#F2B705']]) { B.poe(cil, TR, x, .1, z, .012, .2, .012); B.poe(co, c, x, .22, z, .17, .09, .17); }
  B.poe(meia, n('#9C8A45', '#2C4678'), -5, 0, 5.6, .62, .5, .55); arvore(-5.1, 5.5, .5); caixa(ES, -4.3, .0, 6.1, .04, .5, .04); B.poe(cil, ES, -4.62, .58, 5.87, .01, .85, .01, 0, .62, 1.35); caixa(V, -4.55, .36, 5.93, .17, .15, .12); caixa('#CFEAF2', -4.55, .41, 5.995, .12, .07, .005);
  return B.fim();
}

/* ---------- mesa em 3D ---------- */

// Dois acabamentos: o bom (sombra de verdade, reflexo, latão e laca) e o simples, para aparelho fraco (o.leve, ou raiz.DONOS_LEVE, que se liga sozinho se o bom falhar).
function cria3d(el, o) {
  const T = raiz.THREE;
  const r = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', ...(o.contexto ? { context: o.contexto, canvas: o.tela } : {}) });
  const C = Arte.paleta ? Arte.paleta() : { laca: '#0A4DA0', latao: '#D9AE56' }, noite = !!C.luzes, maquete = !!Arte.visual && Arte.visual.cidades === 'miniatura';
  let bom = !(o.leve || raiz.DONOS_LEVE);
  const lin = h => new T.Color(h).convertSRGBToLinear();
  r.outputEncoding = T.sRGBEncoding;
  const cena = new T.Scene(), lixo = [];
  cena.background = lin(Arte.PAPEL.longe);
  const cam = new T.PerspectiveCamera(30, 1, .5, 120);
  // o reflexo: uma sala pequena, com teto claro e três painéis de luz
  if (bom) try {
    const sala = new T.Scene(), q = new T.PlaneGeometry(1, 1), cor = (v, k) => { const c = lin(v); return new T.MeshBasicMaterial({ color: c.multiplyScalar(k), side: T.DoubleSide, depthTest: false }); };      // sem teste de fundo: nem todo aparelho entrega esse fundo limpo
    const g = new T.SphereGeometry(10, 24, 16), p = g.attributes.position, v = [], a = lin('#FFF8EC'), b = lin(noite ? '#39456B' : '#B8A27C'), m = new T.Color(); for (let i = 0; i < p.count; i++) { m.copy(b).lerp(a, sobe(entre(p.getY(i) / 14 + .5, 0, 1))).multiplyScalar(.36); v.push(m.r, m.g, m.b); } g.setAttribute('color', new T.Float32BufferAttribute(v, 3));
    sala.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthTest: false })));
    for (const [x, y, z, w, h, k] of [[-5, 6.5, 2, 2.6, 4.6, 4.5], [5.5, 5, 3.5, 1, 4.6, 3], [1, 7.5, -4, 6, .9, 3.5]]) { const l = new T.Mesh(q, cor('#FFF6E4', k)); l.position.set(x, y, z); l.scale.set(w, h, 1); l.lookAt(0, 0, 0); l.renderOrder = 1; sala.add(l); }
    const pm = new T.PMREMGenerator(r), alvo = pm.fromScene(sala, .03); cena.environment = alvo.texture; lixo.push(alvo); pm.dispose(); sala.traverse(x => { if (x.geometry) { x.geometry.dispose(); x.material.dispose(); } });
  } catch { bom = false; cena.environment = null; }
  cena.add(new T.HemisphereLight(lin('#FFFFFF'), lin(noite ? '#6C7AA8' : '#D8C9A8'), bom ? .25 : .5));
  const SOL = new T.Vector3(-9.5, 14, 4.5), sol = new T.DirectionalLight(lin('#FFF6E6'), bom ? .58 : .62); sol.position.copy(SOL); cena.add(sol); cena.add(sol.target);
  let sombraSuja = true;
  if (bom) { r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; sol.castShadow = true; const s = sol.shadow; s.mapSize.set(2048, 2048); Object.assign(s.camera, { left: -14.6, right: 14.6, top: 13.4, bottom: -13.4, near: 2, far: 34 }); s.bias = -.0006; s.normalBias = .025; }
  const mat = (x, bri = .5, metal = 0, brilho = 1) => bom ? new T.MeshStandardMaterial({ roughness: 1 - bri, metalness: metal, envMapIntensity: brilho, ...x }) : new T.MeshLambertMaterial(x);
  const latao = mat({ color: lin(C.latao) }, .7, 1, 1.9);
  const poe = (pai, geo, m, solta = true, recebe = true) => { const p = new T.Mesh(geo, m); p.castShadow = solta; p.receiveShadow = recebe; pai.add(p); return p; };

  /* os desenhos: pintados um por quadro, para nada travar; depois de ir para a placa de vídeo, a cópia da memória é solta */
  const fila = [];
  const pinta = t => { const c = t.image, [w, h, f] = t.userData; c.width = w; c.height = h; const x = c.getContext('2d'); if (!x) throw new Error('sem canvas'); f(x); t.needsUpdate = true; };
  const textura = (w, h, f, ja = true) => {
    const c = document.createElement('canvas'), t = new T.CanvasTexture(c); lixo.push(t); t.userData = [w, h, f]; t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    t.onUpdate = () => { c.width = c.height = 1; };
    if (ja) pinta(t); else { c.width = c.height = 4; const x = c.getContext('2d'); if (!x) throw new Error('sem canvas'); x.fillStyle = C.carta ? C.carta[1] : '#FFFFFF'; x.fillRect(0, 0, 4, 4); fila.push(t); }
    return t;
  };
  const plano = (w, h, m) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), m); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; return p; };
  const grande = Math.min(r.capabilities.maxTextureSize || 4096, 4096) >= 4096 && !o.leve ? 256 : 128;

  /* a moldura: filete de latão, laca, outro filete e a borda redonda */
  const LM = 20.6, RM = 1.05, pLaca = [[-1.235, .02], [-.41, .02]], pBorda = [[-.35, .02], [-.3, .06], [-.22, .088], [-.13, .08], [-.05, .035], [-.012, -.04], [0, -.1], [0, -.4], [-.03, -.465], [-.1, -.5]];
  const veio = C.madeira && textura(1024, 256, x => {             // a madeira da moldura, com o veio correndo ao comprido
    const [a, b, c] = C.madeira; x.fillStyle = a; x.fillRect(0, 0, 1024, 256); let n = 11; const q = () => (n = n * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { const y = q() * 256, k = q(); x.strokeStyle = k < .6 ? b : c; x.globalAlpha = .08 + q() * .3; x.lineWidth = .5 + q() * 2.4; x.beginPath(); x.moveTo(0, y); const d = q() * 8 - 4; x.bezierCurveTo(300, y + d, 700, y - d, 1024, y); x.stroke(); } x.globalAlpha = 1;
  });
  if (veio) veio.wrapS = veio.wrapT = T.RepeatWrapping;
  const laca = mat(veio ? { map: veio } : { color: lin(C.laca) }, veio ? .68 : .82, 0, .6);
  poe(cena, varre(T, LM, LM, RM, pLaca), laca, false); poe(cena, varre(T, LM, LM, RM, pBorda), laca, true);
  const rebite = (x, z) => { const g = new T.SphereGeometry(.15, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, .5, 1); g.translate(x, .02, z); return g; };
  poe(cena, juntaGeo(T, [varre(T, LM, LM, RM, [[-1.3, -.01], [-1.3, .035], [-1.285, .05], [-1.25, .05], [-1.235, .035], [-1.235, .015]]), varre(T, LM, LM, RM, [[-.41, .015], [-.4, .035], [-.36, .035], [-.35, .015]]), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => rebite(a * 9.47, b * 9.47))]), latao, true);

  /* a mesa em volta: papel de parede, a sombra do tabuleiro e a luz que cai para as beiradas */
  const papel = textura(512, 512, x => Arte.desenhaPapel(x, 512)); papel.wrapS = papel.wrapT = T.RepeatWrapping; papel.repeat.set(80, 80);
  const parede = plano(320, 320, new T.MeshBasicMaterial({ map: papel })); parede.position.y = -.56; cena.add(parede); parede.receiveShadow = false;
  const LS = 72, penumbra = textura(512, 512, x => {
    const k = 512 / LS; x.translate(256, 256); x.scale(k, k);
    const cant = C.papel ? C.papel.canto : '#C9A85A', [a, b, c] = [1, 3, 5].map(i => parseInt(cant.slice(i, i + 2), 16)), g = x.createRadialGradient(-3, 0, 8, 0, 0, 36); g.addColorStop(0, `rgba(${a},${b},${c},0)`); g.addColorStop(1, `rgba(${a},${b},${c},.6)`); x.fillStyle = g; x.fillRect(-36, -36, 72, 72);
    for (const [e, al, dx, dz] of [[3.4, .34, 1.1, .5], [1.1, .5, .35, .2]]) { x.save(); x.shadowColor = `rgba(${noite ? '0,0,8' : '52,30,2'},${al})`; x.shadowBlur = e * k; x.shadowOffsetX = 2000 + dx * k; x.shadowOffsetY = dz * k; x.fillStyle = '#000'; x.beginPath(); Arte.cantos(x, -10.1 - 2000 / k, -10.1, 20.2, 20.2, 1); x.fill(); x.restore(); }
  });
  const sombraBase = plano(320, 320, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: penumbra })); { const u = sombraBase.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - .5) * 320 / LS + .5, (u.getY(i) - .5) * 320 / LS + .5); } sombraBase.position.y = -.53; sombraBase.receiveShadow = false; cena.add(sombraBase);

  /* as casas e o miolo */
  const impresso = t => mat({ map: t }, .46, 0, .5), ladosG = [];
  const faixas = [0, 1, 2, 3].map(s => {
    const t = textura(grande * 16, grande * 2, x => Arte.desenhaLado(x, s, grande), false), G = new T.Group(); G.rotation.y = -s * Math.PI / 2;
    const p = plano(16, 2, impresso(t)); p.position.set(1, 0, 8); G.add(p); cena.add(G); ladosG.push(G); return t;
  });
  const ladoMiolo = grande === 256 ? (r.capabilities.isWebGL2 && r.capabilities.maxTextureSize >= 8192 ? 2800 : 2048) : 1024, miolo = textura(ladoMiolo, ladoMiolo, x => Arte.desenhaMiolo(x, ladoMiolo, true), false);
  cena.add(plano(14, 14, impresso(miolo)));
  if (maquete) poe(cena, geoMaquete(T, noite), mat({ vertexColors: true }, .42, 0, .55));
  // no meio, a placa com o nome e o monte de cartas: viram para o lado de quem olha
  const meio = new T.Group(); cena.add(meio);
  const estica = (x, k, f) => { x.save(); x.scale(1, k); f(); x.restore(); };      // textura de lado 2, 4, 8…: o iPhone antigo só afina essas
  const texPlaca = textura(2048, 512, x => estica(x, 512 / 704, () => Arte.desenhaPlaca(x, 0, 0, 2048, 704))), texCarta = textura(512, 256, x => estica(x, 256 / 360, () => Arte.desenhaCarta(x, 512, 360)));
  const placa = new T.Group(); placa.position.set(0, 0, -3.33); meio.add(placa);
  poe(placa, almofada(T, 7.7, 2.6, .36, .17, .1, 9, 8), mat({ map: texPlaca }, .84, 0, .62)); poe(placa, varre(T, 7.96, 2.86, .46, [[-.14, .15], [-.13, .2], [-.1, .225], [-.06, .225], [-.02, .2], [0, .14], [0, 0]], 8), latao);
  // a bolinha, no centro exato: meia esfera sobre um aro de latão
  const aro = poe(meio, new T.LatheGeometry([[1.85, 0], [1.85, .07], [1.81, .16], [1.72, .22], [1.6, .235], [1.52, .21], [1.47, .16], [1.47, 0]].map(([a, b]) => new T.Vector2(a, b)), 72), latao);
  const ALTO = .52, gBola = new T.SphereGeometry(1.5, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2), pBola = gBola.attributes.position, uBola = gBola.attributes.uv;
  for (let i = 0; i < pBola.count; i++) uBola.setXY(i, .5 + pBola.getX(i) / 3, .5 - pBola.getZ(i) / 3);      // o desenho cai de cima, como numa moeda
  const texBola = textura(512, 512, x => { x.save(); x.translate(256, 256); Arte.desenhaBola(x, 256, bom); x.restore(); }), bola = poe(meio, gBola, mat({ map: texBola }, .88, 0, .7)); bola.scale.y = ALTO; bola.position.y = .08;
  { // o monte de cartas: cada uma um pouco fora do lugar
    const B = bloco(T), g = almofada(T, 2, 1.4, .1, 0, 0, 1, 3), e = varre(T, 2, 1.4, .1, [[0, .034], [0, 0]], 3); for (const q of [g, e]) { q.deleteAttribute('uv'); }
    for (let i = 0; i < 11; i++) { const t = Math.sin(i * 12.9898) * .012, y = i * .036; B.poe(e, i % 2 ? '#FFFDF6' : '#D9CFB8', t * 1.4, y, t, 1, 1, 1, 0, t * 1.6, 0); if (i < 10) continue; }
    const monte = new T.Group(); monte.position.set(3.55, 0, 3.65); monte.rotation.y = .16; meio.add(monte); poe(monte, B.fim(), mat({ vertexColors: true }, .35, 0, .5)); poe(monte, almofada(T, 2, 1.4, .1, .394, 0, 1, 3), mat({ map: texCarta }, .55, 0, .5));
  }

  /* plaquinhas de dono, hipoteca, destaque */
  const texFicha = i => textura(256, 128, x => {
    const c = Arte.PECAS[i].cor, m = Arte.mistura || (a => a), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, m(c, '#FFFFFF', .22)); g.addColorStop(.5, c); g.addColorStop(1, m(c, '#000000', .2)); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 7; x.beginPath(); Arte.cantos(x, 13, 13, 230, 102, 15); x.stroke();
    if (raiz.Path2D) { x.translate(128 - 42, 64 - 42); x.scale(84 / 24, 84 / 24); x.fillStyle = Arte.sobre(c); x.fill(new raiz.Path2D(Arte.PECAS[i].d), 'evenodd'); }
  });
  const gPlaquinha = almofada(T, .84, .41, .075, .052, .028, 3, 3), gAro = varre(T, .93, .5, .11, [[-.06, .045], [-.05, .078], [-.02, .078], [0, .05], [0, 0]], 3);
  const mx = new T.Matrix4(), qt = new T.Quaternion(), eixo = new T.Vector3(0, 1, 0), vp = new T.Vector3(), ve = new T.Vector3();
  const muitos = (geo, m, n, solta = true) => { const p = new T.InstancedMesh(geo, m, n); p.frustumCulled = false; p.count = 0; p.castShadow = solta; p.receiveShadow = true; cena.add(p); return p; };
  const aros = muitos(gAro, latao, N), plaquinhas = new Map();
  const naCasa = (c, d, y, sx = 1) => { const [x, z] = ponto(c, d); return mx.compose(vp.set(x, y, z), qt.setFromAxisAngle(eixo, -centro(c)[0] * Math.PI / 2), ve.set(sx, 1, 1)); };
  const gDeitada = new T.PlaneGeometry(1, 2); gDeitada.rotateX(-Math.PI / 2);
  const hips = muitos(gDeitada, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, map: textura(128, 256, x => {
    x.fillStyle = 'rgba(52,58,68,.72)'; x.fillRect(2, 4, 124, 248); x.save(); x.translate(64, 150); x.rotate(-Math.PI / 2.6); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 8; x.fillStyle = '#FFF8E6'; x.beginPath(); Arte.cantos(x, -92, -19, 184, 38, 6); x.fill(); x.shadowBlur = 0; x.strokeStyle = '#B3362B'; x.lineWidth = 2.5; x.beginPath(); Arte.cantos(x, -88, -15, 176, 30, 4); x.stroke(); x.fillStyle = '#B3362B'; x.font = `800 27px ${Arte.FONTE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Hipotecada', 0, 2); x.restore();
  }) }), N, false); hips.receiveShadow = false;
  function donos(V) {
    for (const p of plaquinhas.values()) p.count = 0;
    let a = 0, h = 0;
    for (let c = 0; c < N; c++) {
      const d = V.dono[c];
      if (d >= 0) {
        const i = V.eq[d].peca; if (!plaquinhas.has(i)) plaquinhas.set(i, muitos(gPlaquinha, mat({ map: texFicha(i) }, .8, 0, .6), N, false));
        const p = plaquinhas.get(i), m = naCasa(c, -.5, .02, LC); aros.setMatrixAt(a++, m); p.setMatrixAt(p.count++, m);
      }
      if (V.hip[c]) hips.setMatrixAt(h++, naCasa(c, 1, .004, LC));
    }
    aros.count = a; hips.count = h; for (const p of [aros, hips, ...plaquinhas.values()]) p.instanceMatrix.needsUpdate = true;
  }
  // O pote do Feriado: uma plaquinha do lado de fora do canto, como as de dono. Só é pintada quando o valor muda.
  let pote = null, poteV = -1;
  function pintaPote(V) {
    const c = casaDoPote();
    if (c < 0 || V.pote === undefined || V.pote === poteV) return;
    poteV = V.pote;
    if (!pote) { const t = textura(512, 128, x => Arte.desenhaPote(x, 512, 128, poteV)), [x, z] = ponto(c, -.5); pote = new T.Group(); pote.position.set(x, .02, z); pote.rotation.y = -centro(c)[0] * Math.PI / 2; cena.add(pote); poe(pote, almofada(T, 1.86, .42, .075, .052, .028, 3, 3), mat({ map: t }, .8, 0, .6)); poe(pote, varre(T, 1.95, .51, .11, [[-.06, .045], [-.05, .078], [-.02, .078], [0, .05], [0, 0]], 3), latao); pote.userData = t; } else pinta(pote.userData);
  }
  const gCasa = new T.PlaneGeometry(1, 2), gCanto = new T.PlaneGeometry(2, 2), luz = new T.Mesh(gCasa, new T.MeshBasicMaterial({ color: lin('#FFC400'), transparent: true, opacity: .35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); luz.visible = false; cena.add(luz);

  /* casinhas e hotéis */
  const cidades = TEMA.casas.filter(c => c.t === 'cidade').length, alvenaria = mat({ vertexColors: true }, .5, 0, .6), casinhas = muitos(geoCasa(T), alvenaria, 4 * cidades), hoteis = muitos(geoHotel(T), alvenaria, cidades);
  // onde há obra, a faixa fica lisa: o nome da cidade não aparece picado entre as casinhas
  const lisa = new T.PlaneGeometry(.94, .42); lisa.rotateX(-Math.PI / 2);
  const tampas = muitos(lisa, mat({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, .7, 0, .5), cidades, false); tampas.instanceColor = new T.BufferAttribute(new Float32Array(cidades * 3), 3);
  function obras(V) {
    let a = 0, b = 0, f = 0;
    for (let c = 0; c < N; c++) {
      const n = V.obra[c]; if (!n) continue;
      tampas.setColorAt(f, lin(Arte.corDaCasa(c))); tampas.setMatrixAt(f++, naCasa(c, 1.765, .004, LC));
      const cresce = nasce && nasce.c === c ? Math.max(.02, nasce.k) : 1;
      qt.setFromAxisAngle(eixo, -centro(c)[0] * Math.PI / 2);
      if (n === 5) { const [x, z] = ponto(c, 1.775); hoteis.setMatrixAt(b++, mx.compose(vp.set(x, 0, z), qt, ve.set(1, cresce, 1))); continue; }
      for (let i = 0; i < n; i++) { const [x, z] = ponto(c + (i - (n - 1) / 2) * -.232, 1.77); casinhas.setMatrixAt(a++, mx.compose(vp.set(x, 0, z), qt, ve.set(1, i === n - 1 ? cresce : 1, 1))); }
    }
    casinhas.count = a; hoteis.count = b; tampas.count = f; casinhas.instanceMatrix.needsUpdate = hoteis.instanceMatrix.needsUpdate = tampas.instanceMatrix.needsUpdate = true; if (tampas.instanceColor) tampas.instanceColor.needsUpdate = true;
    sombraSuja = true;
  }

  /* peças */
  const fazPeca = modelos(T, !bom);
  const sombra = bom ? null : new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textura(64, 64, x => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(21,32,43,.5)'); g.addColorStop(1, 'rgba(21,32,43,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) });
  const gSombra = new T.PlaneGeometry(.86, .86);
  const pecas = [];
  function pecaDe(q) {
    if (pecas[q]) return pecas[q];
    let G = fazPeca(V.eq[q].peca); if (!G.userData.corpo) { const F = G; G = new T.Group(); G.add(F); } G.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    if (sombra) { const s = new T.Mesh(gSombra, sombra); s.rotation.x = -Math.PI / 2; s.position.y = .012; G.add(s); }
    const caixa = new T.Box3(), cx = new T.Box3(); G.traverse(m => { if (m.isMesh && m.castShadow && m.geometry) { m.geometry.computeBoundingBox(); cx.copy(m.geometry.boundingBox); m.updateWorldMatrix(true, false); caixa.union(cx.applyMatrix4(m.matrixWorld)); } }); G.userData.topo = Math.min(1.2, Math.max(.3, caixa.max.y || 0));
    cena.add(G); pecas[q] = G; poeCoroa(q); return G;
  }
  // A coroa de quem venceu a última partida do campeonato: campeao.js diz quais lugares a usam.
  let coroados = [], gCoroa = null, ouro = null;
  function fazCoroa() {
    const v = [], R = .125, n = 40, pt = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r], tri = (...p) => p.forEach(q => v.push(...q)), dente = a => .075 + .085 * Math.abs(((a * 5 / (2 * Math.PI)) % 1) * 2 - 1);
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, A = pt(a, R, 0), B = pt(b, R, 0), C = pt(b, R * 1.18, dente(b)), D = pt(a, R * 1.18, dente(a)); tri(A, D, C, A, C, B); for (const y of [0, .03]) { const E = pt(a, R * 1.13, y), F = pt(b, R * 1.13, y), H = pt(a, R * 1.13, y + .024), I = pt(b, R * 1.13, y + .024); if (!y) tri(E, H, I, E, I, F); } }
    for (let i = 0; i < 5; i++) { const [x, , z] = pt(i / 5 * 2 * Math.PI, R * 1.18, 0), y = .17, k = .026, P = [[k, 0, 0], [0, 0, k], [-k, 0, 0], [0, 0, -k]].map(q => [x + q[0], y, z + q[2]]); for (let j = 0; j < 4; j++) { tri(P[j], [x, y + k, z], P[(j + 1) % 4]); tri(P[j], P[(j + 1) % 4], [x, y - k, z]); } }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(v, 3)); G.computeVertexNormals(); return G;
  }
  function poeCoroa(q) {
    const g = pecas[q]; if (!g) return; const tem = coroados.includes(q); let c = g.userData.coroa;
    if (tem && !c) { if (!gCoroa) { gCoroa = fazCoroa(); ouro = mat({ color: lin('#FFC22E'), side: T.DoubleSide }, .45, 1, 2.1); } c = g.userData.coroa = new T.Mesh(gCoroa, ouro); c.castShadow = true; c.position.y = g.userData.topo + .035; c.rotation.z = .1; g.add(c); }
    if (c) c.visible = tem;
  }
  function lugarDa(q) {
    const c = V.pos[q], preso = !!V.preso[q];
    const juntos = V.eq.map((_, i) => i).filter(i => V.vivo[i] && V.pos[i] === c && !!V.preso[i] === preso && !andando.has(i));
    const i = Math.max(0, juntos.indexOf(q)), { k, v } = vagas(c, Math.max(1, juntos.length), preso);
    const [s] = centro(c), [bx, bz] = ponto(c, 1), [dx, dz] = gira(v[i][0], 1 - v[i][1], s);
    return { x: bx + dx, z: bz + dz, k, r: -s * Math.PI / 2 };
  }
  const frente = -.95, indo = -.4;                                             // as peças olham para onde andam, um pouco viradas para quem vê
  function arruma() {
    V.eq.forEach((_, q) => {
      const g = pecaDe(q);
      g.visible = V.vivo[q];
      if (andando.has(q) || !V.vivo[q]) return;
      const l = lugarDa(q);
      g.position.set(l.x, 0, l.z); g.scale.setScalar(l.k * 1.28 * maior); g.rotation.set(0, l.r + Math.PI - frente, 0);
    });
    sombraSuja = true;
  }

  let V = null, nasce = null;
  const acesas = [];
  const andando = new Set();
  // A peça que acabou de pousar balança na beirada da base até assentar, como miniatura de verdade.
  const balanco = new Map();
  function pousa(q, forte = 1) {
    if (o.quieto || morto) return; const vez = {}; balanco.set(q, vez); const lado = q % 2 ? 1 : -1;
    anima(520, t => { const g = pecas[q]; if (!g || balanco.get(q) !== vez) return; if (t >= 1 || andando.has(q)) { balanco.delete(q); g.children[0].rotation.x = g.children[0].rotation.z = 0; if (!g.userData.corpo) g.children[0].position.y = 0; return; } const a = .1 * forte * Math.exp(-5.2 * t) * Math.cos(t * 21), b = .07 * forte * lado * Math.exp(-5.2 * t) * Math.sin(t * 21), c = g.children[0]; c.rotation.z = a; c.rotation.x = b; c.position.y = (Math.abs(a) + Math.abs(b)) * .27; });
  }
  let gestos = 0;
  function gesticula(q, ms = 1300) {
    const P = raiz.Peoes, i = V && V.eq[q] && V.eq[q].peca; if (o.quieto || morto || !P || i === undefined || !P.tem(i) || !pecas[q]) return Promise.resolve(); const vez = ++gestos, c = pecas[q].userData.corpo; if (!c) return Promise.resolve();
    return anima(ms, t => { if (pecas[q] && pecas[q].userData.corpo === c && (vez === gestos || t >= 1)) P.veste(c, P.gesto(i, andando.has(q) ? 0 : t)); });
  }

  /* dois dados de osso, que rolam de verdade: caem, quicam, tombam e param na face certa */
  let parDados = null, lance = 0;
  const FACE = [null, [0, 0, 0], [Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [0, 0, -Math.PI / 2], [-Math.PI / 2, 0, 0], [Math.PI, 0, 0]];      // o giro que põe cada número para cima
  function fazDados() {
    const L = .74, R = .13, n = 7, G = new T.BoxGeometry(L, L, L, n, n, n), p = G.attributes.position, nn = G.attributes.normal, uv = G.attributes.uv, v = new T.Vector3(), d = new T.Vector3(), h = L / 2 - R;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); d.copy(v).clampScalar(-h, h); v.sub(d).normalize(); nn.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(R).add(d); p.setXYZ(i, v.x, v.y, v.z); }
    // as faces na ordem do cubo: +x, -x, +y, -y, +z, -z. Faces opostas somam 7.
    const NUM = [3, 4, 1, 6, 5, 2], por = (n + 1) * (n + 1); for (let f = 0; f < 6; f++) for (let k = 0; k < por; k++) { const i = f * por + k, u = NUM[f] - 1; uv.setXY(i, (u % 3 + uv.getX(i)) / 4, 1 - (Math.floor(u / 3) + 1 - uv.getY(i)) / 2); }
    const pin = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.26, .26], [.74, .26], [.5, .5], [.26, .74], [.74, .74]], 6: [[.27, .23], [.27, .5], [.27, .77], [.73, .23], [.73, .5], [.73, .77]] };
    const t = textura(1024, 512, x => { x.fillStyle = '#FFFBEF'; x.fillRect(0, 0, 1024, 512); for (let n = 1; n < 7; n++) for (const [a, b] of pin[n]) { const X = ((n - 1) % 3 + a) * 256, Y = (Math.floor((n - 1) / 3) + b) * 256, r = n === 1 ? 34 : 25, g = x.createRadialGradient(X - r * .25, Y - r * .3, r * .1, X, Y, r); g.addColorStop(0, '#0B1118'); g.addColorStop(.72, '#1D2732'); g.addColorStop(.9, '#55606B'); g.addColorStop(1, 'rgba(210,200,178,.9)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); } });
    const m = mat({ map: t }, .72, 0, .9), faz = () => { const c = new T.Mesh(G, m); c.castShadow = c.receiveShadow = true; c.visible = false; cena.add(c); return c; };
    return [faz(), faz()];
  }
  const qa = new T.Quaternion(), qb = new T.Quaternion(), qe = new T.Euler(), eixoD = new T.Vector3(), cima = new T.Vector3(0, 1, 0), mr = new T.Matrix4();
  function jogaDados(a, b, ms = 900) {
    if (morto || parado || !V) return null;
    if (!parDados) parDados = fazDados();
    const P = vista.agora(), h = alt, alvo = chaoEm(P, larg, h, larg / 2, h * .4), de = chaoEm(P, larg, h, larg * .62, h * .98); if (!alvo || !de) return null;
    for (const q of [alvo, de]) { const r = Math.hypot(q[0], q[1]), k = r > 8.6 ? 8.6 / r : 1; if (q === alvo) { q[0] *= k; q[1] *= k; } }
    const dx = alvo[0] - de[0], dz = alvo[1] - de[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, vez = ++lance, al = Math.random, esc = Math.max(1, Math.min(2.6, P.d / 15));
    const pr = [a, b].map((n, i) => { const s = i ? 1 : -1, fim = [alvo[0] - uz * s * .62 * esc + ux * (al() - .5) * .5, alvo[1] + ux * s * .62 * esc + uz * (al() - .5) * .5]; return { n, fim, ini: [de[0] - uz * s * .5 * esc, de[1] + ux * s * .5 * esc], yaw: -P.az + (al() - .5) * 1.1, voltas: 2.6 + al() * .9 + i * .35, torto: (al() - .5) * 3.4, quica: .5 + al() * .12 }; });
    for (const d of parDados) { d.visible = true; d.scale.setScalar(esc); }
    const passo = t => { if (vez !== lance) return; pr.forEach((p, i) => {
      const c = parDados[i], s = 1 - (1 - t) ** 2.3, x = p.ini[0] + (p.fim[0] - p.ini[0]) * s, z = p.ini[1] + (p.fim[1] - p.ini[1]) * s, resta = 1 - s;
      qa.setFromEuler(qe.set(...FACE[p.n])); qb.setFromAxisAngle(cima, p.yaw + p.torto * resta); qa.premultiply(qb); qb.setFromAxisAngle(eixoD.set(uz, 0, -ux), resta * p.voltas * Math.PI * 2 / 1); qa.premultiply(qb); c.quaternion.copy(qa);
      // a altura: o canto mais baixo sempre acima da mesa, mais o que ainda quica
      const e = mr.makeRotationFromQuaternion(qa).elements, apoio = (.24 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + .13) * esc, Q = p.quica, T1 = .3, T2 = T1 + Q * .5, T3 = T2 + .14; let y = 0;
      if (t < T1) y = 2.3 * (1 - (t / T1) ** 2); else if (t < T2) { const u = (t - T1) / (T2 - T1); y = .85 * 4 * u * (1 - u); } else if (t < T3) { const u = (t - T2) / (T3 - T2); y = .2 * 4 * u * (1 - u); }
      c.position.set(x, apoio + y * esc + .004, z);
    }); };
    return anima(o.quieto ? 0 : ms, passo).then(() => vez === lance);
  }
  // Na mão, enquanto o resultado não chega: chacoalham no ar, de onde vão cair.
  function agitaDados() {
    if (morto || parado || !V) return false;
    if (!parDados) parDados = fazDados();
    const P = vista.agora(), m = chaoEm(P, larg, alt, larg * .58, alt * .86); if (!m) return false;
    const vez = ++lance, esc = Math.max(1, Math.min(2.6, P.d / 15)), ca = Math.cos(P.az), sa = Math.sin(P.az); for (const d of parDados) { d.visible = true; d.scale.setScalar(esc); }
    const bate = n => {                                          // de meio em meio segundo: quando o resultado chega, para de desenhar na hora
      if (vez !== lance) return; if (n > 30) { guardaDados(); return; }
      anima(500, t => { if (vez !== lance) return; const k = (n + t) / 2; parDados.forEach((d, i) => { const s = (i ? .5 : -.5) * esc + Math.sin(k * 23 + i * 2) * .1 * esc; d.position.set(m[0] + ca * s, (1.5 + Math.abs(Math.sin(k * 17 + i * 1.3)) * .45) * esc, m[1] - sa * s); d.rotation.set(k * 11 + i, k * 7.3, k * 9 + i * 2); }); }).then(() => bate(n + 1));
    };
    bate(0);
    return true;
  }
  function guardaDados() { if (!parDados || !parDados[0].visible) return; const vez = ++lance, e0 = parDados[0].scale.x; anima(200, t => { if (vez !== lance) return; for (const d of parDados) { d.scale.setScalar(Math.max(.001, e0 * (1 - t))); if (t >= 1) d.visible = false; } }); }
  let parado = false, morto = false, quadro = 0, larg = 1, alt = 1, maior = 1, girou = 0, pulsando = false;
  const vista = criaVista({ quieto: o.quieto, suja: () => suja(), aoMudar: o.aoMudar, toca: c => { if (o.aoTocar) o.aoTocar(c); }, tocaBola: () => !!o.aoTocarBola && o.aoTocarBola() === true });
  const viraSol = () => { sol.position.copy(SOL).applyAxisAngle(eixo, meio.rotation.y); sombraSuja = true; };      // a luz vem sempre da esquerda de quem olha, como um abajur na mesa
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
    if (q !== girou) { girou = q; const de = meio.rotation.y, v = volta(q - de); anima(420, k => { if (girou !== q) return; meio.rotation.y = de + v * mola(k); viraSol(); }); }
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
    if (filas.size) sombraSuja = true;
    for (const a of [...filas]) { const k = (t - a.t0) / a.ms; if (k >= 1) a.fim(); else a.f(k); }
    let mexe = vista.passo(dt);
    if (fila.length) { pinta(fila.shift()); mexe = true; }        // um desenho grande por quadro
    miraCamera();
    if (pulsando) { const k = o.quieto ? 1 : 1 + .09 * Math.sin(t / 210); bola.scale.set(k, ALTO * k, k); aro.scale.set(k, 1, k); if (!o.quieto) mexe = true; }
    if (luz.visible) { luz.material.opacity = .28 + .16 * Math.sin(t / 260); mexe = true; }
    pinceladas();
    if (mexe || filas.size) { folego(dt); suja(); } else lentos = seguidos = 0;
  }
  function pinceladas() { if (bom && sombraSuja) { r.shadowMap.needsUpdate = true; sombraSuja = false; } r.render(cena, cam); }
  // Aparelho que não acompanha: menos pontos na tela, e depois sombra de seis em seis quadros. Só conta quadro seguido de quadro.
  let lentos = 0, seguidos = 0, razao = o.nitidez || 2.5;
  function folego(dt) { if (fila.length) { lentos = seguidos = 0; return; } seguidos++; if (dt > .03) lentos++; if (seguidos < 45) return; if (lentos > 27 && razao > 1.3) { razao = razao > 2 ? 2 : razao > 1.6 ? 1.6 : 1.25; r.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, razao)); r.setSize(larg, alt, false); } lentos = seguidos = 0; }

  function redimensiona() {
    larg = Math.max(1, el.clientWidth); alt = Math.max(1, el.clientHeight); vista.mede(larg, alt);
    r.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, razao)); r.setSize(larg, alt, false);
    if (V && !parado && !morto) { miraCamera(); r.render(cena, cam); }      // mudar o tamanho apaga o desenho: refaz já, senão pisca preto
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
      const primeiro = !V, vezAntes = V ? V.vez : -1;
      const trocou = V && V.eq.some((e, i) => !W.eq[i] || e.peca !== W.eq[i].peca);
      if (trocou || (V && V.eq.length !== W.eq.length)) { pecas.forEach(p => p && cena.remove(p)); pecas.length = 0; }
      V = W;
      if (primeiro) { const l = Math.floor((V.pos[V.vez] || 0) / K), i = fila.indexOf(faixas[l]); if (i > 0) fila.unshift(fila.splice(i, 1)[0]); }      // o lado de quem joga é pintado primeiro
      donos(V);
      pintaPote(V); obras(V); arruma();
      if (primeiro) vista.foco(V.pos[V.vez] || 0, true); else if (V.vez !== vezAntes && !trocou) gesticula(V.vez);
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
        g.position.set(x, h * alto * 1.15, z);
        // inclina para a frente na subida e volta na queda, virada para onde anda
        const s = centro(f)[0], vira = Math.min(1, t * 5), giro = -s * Math.PI / 2 + Math.PI - frente - (indo - frente) * vira * Math.min(1, (1 - t) * 8);
        g.rotation.set(0, giro, 0); g.rotateZ(-.13 * Math.cos(Math.PI * u) * Math.min(1, h * 2.5));
        g.scale.setScalar(k0 + (1.5 * maior - k0) * Math.min(1, t * 6));
        if (vai && vista.modo === 'segue' && !vista.tocando) vista.foco(f);
      });
      pousa(q);
      andando.delete(q); if (V === W) V.pos[q] = para; arruma(); suja();      // a mesa pode ter mudado no meio
    },
    async pula(q, para, ms) {
      if (!V || morto) return;
      const W = V, g = pecaDe(q); andando.add(q);
      const x0 = g.position.x, z0 = g.position.z, [x1, z1] = ponto(para, 1);
      if (vista.podeSeguir()) vista.segue(para);
      await anima(ms, t => { const e = mola(t); g.position.set(x0 + (x1 - x0) * e, 12 * t * (1 - t), z0 + (z1 - z0) * e); });
      pousa(q, 1.6); andando.delete(q); if (V === W) V.pos[q] = para; arruma(); suja();
    },
    coroa(v) { coroados = (v || []).slice(); pecas.forEach((_, q) => poeCoroa(q)); sombraSuja = true; suja(); },      // os lugares que estão de coroa, como [0], ou []
    festeja: gesticula,                                          // o jeitinho de cada personagem: na vez dele, e quando ganha
    dados: jogaDados, agitaDados, guardaDados,
    async cresce(c) { if (!V || morto) return; await anima(600, t => { nasce = t >= 1 ? null : { c, k: Math.max(.05, 1.15 * Math.sin(Math.min(1, t * 1.1) * Math.PI / 1.72)) }; obras(V); }); nasce = null; if (V) obras(V); },
    brilha(c) { if (c === null || c < 0) { luz.visible = false; suja(); return; } const [s] = centro(c), [x, z] = ponto(c, 1); luz.geometry = c % K ? gCasa : gCanto; luz.scale.x = c % K ? LC : 1; luz.position.set(x, .006, z); luz.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); luz.visible = true; suja(); },
    acende(v) {                                                  // [{ c, cor }]: as casas do perigo e da ajuda, até a peça pousar
      v.forEach((x, i) => { const p = acesas[i] || (acesas[i] = new T.Mesh(gCasa, new T.MeshBasicMaterial({ transparent: true, opacity: .42, depthWrite: false }))), [s] = centro(x.c), [a, b] = ponto(x.c, 1); if (!p.parent) cena.add(p); p.geometry = x.c % K ? gCasa : gCanto; p.scale.x = x.c % K ? LC : 1; p.position.set(a, .007, b); p.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); p.material.color.set(x.cor); });
      acesas.forEach((p, i) => { p.visible = i < v.length; }); suja();
    },
    pulsa(b) { if (pulsando === !!b) return; pulsando = !!b; if (!b) { bola.scale.set(1, ALTO, 1); aro.scale.set(1, 1, 1); } suja(); },      // a bolinha bate quando é a hora de jogar os dados
    ...controles(vista),
    redesenha() { for (const t of [texPlaca, texBola, texCarta, ...faixas, miolo]) if (!fila.includes(t)) fila.push(t); suja(); },      // a letra ou as fotos acabaram de chegar
    redimensiona,
    pausa(b) { parado = !!b; if (parado) { vista.largaDedos(); cancelAnimationFrame(quadro); quadro = 0; for (const a of [...filas]) a.fim(); } else { antes = agoraMs(); suja(); } },
    _desenha: () => { miraCamera(); pinceladas(); }, _r: r, _cena: cena, _cam: cam, _vista: vista,
    destroi() {
      if (morto) return; morto = true; cancelAnimationFrame(quadro); for (const a of [...filas]) a.fim();
      tela.removeEventListener('webglcontextlost', perdeu);
      cena.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) [].concat(x.material).forEach(m => m.dispose()); if (x.isInstancedMesh) x.dispose(); }); lixo.forEach(t => t.dispose()); if (sol.shadow && sol.shadow.map) sol.shadow.map.dispose(); try { r.dispose(); r.forceContextLoss(); } catch { /* contexto já perdido */ } tela.remove();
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
  const U = 110, C = Arte.paleta ? Arte.paleta() : { laca: '#0A4DA0', laca2: '#08397A', latao: '#FFC400' }, cor = Arte.mistura || (a => a);
  const dourado = (b, a0, a1) => { const g = b.createLinearGradient(a0, a0, a1, a1); g.addColorStop(0, cor(C.latao, '#FFFFFF', .55)); g.addColorStop(.4, C.latao); g.addColorStop(.62, cor(C.latao, '#3A2200', .45)); g.addColorStop(1, cor(C.latao, '#FFFFFF', .3)); return g; };
  function pinta() {                                             // o tabuleiro inteiro desenhado uma vez, com a moldura e a sombra: 22 x 22
    if (!x) return;
    base = document.createElement('canvas'); base.width = base.height = 22 * U;
    const b = base.getContext('2d'), q = (r, a) => { b.beginPath(); Arte.cantos(b, -r, -r, 2 * r, 2 * r, a); };
    b.save(); b.translate(11 * U, 11 * U); b.scale(U, U);
    b.save(); b.shadowColor = 'rgba(40,24,0,.5)'; b.shadowBlur = .5 * U; b.shadowOffsetX = .12 * U; b.shadowOffsetY = .16 * U; b.fillStyle = C.laca; q(10.3, 1.05); b.fill(); b.restore();
    const g = b.createLinearGradient(-10.3, -10.3, 10.3, 10.3); g.addColorStop(0, cor(C.laca, '#FFFFFF', .42)); g.addColorStop(.5, C.laca); g.addColorStop(1, C.laca2 || C.laca); b.fillStyle = g; q(10.3, 1.05); b.fill();
    if (C.madeira) { b.save(); q(10.3, 1.05); b.clip(); let n = 11; const a = () => (n = n * 16807 % 2147483647) / 2147483647; for (let s = 0; s < 4; s++) { b.save(); b.rotate(s * Math.PI / 2); b.beginPath(); b.moveTo(0, 0); b.lineTo(11, 11); b.lineTo(-11, 11); b.clip(); for (let i = 0; i < 90; i++) { b.strokeStyle = C.madeira[a() < .6 ? 1 : 2]; b.globalAlpha = .1 + a() * .3; b.lineWidth = .01 + a() * .03; const y = 9 + a() * 1.3; b.beginPath(); b.moveTo(-11, y); b.bezierCurveTo(-4, y + a() * .1 - .05, 4, y + a() * .1 - .05, 11, y); b.stroke(); } b.restore(); } b.restore(); }
    b.lineWidth = .05; b.strokeStyle = 'rgba(255,255,255,.28)'; q(10.2, .96); b.stroke();
    b.lineWidth = .05; b.strokeStyle = dourado(b, -10, 10); q(9.92, .68); b.stroke(); b.fillStyle = dourado(b, -9.1, 9.1); q(9.07, .03); b.fill();
    for (const i of [-1, 1]) for (const j of [-1, 1]) { b.save(); b.translate(i * 9.47, j * 9.47); b.shadowColor = 'rgba(0,0,0,.5)'; b.shadowBlur = .08 * U; b.fillStyle = dourado(b, -.14, .14); b.beginPath(); b.arc(0, 0, .14, 0, 7); b.fill(); b.restore(); }
    b.restore();
    b.save(); b.translate(4 * U, 4 * U); Arte.desenhaMiolo(b, 14 * U); b.restore();
    for (let s = 0; s < 4; s++) { b.save(); b.translate(11 * U, 11 * U); b.rotate(s * Math.PI / 2); b.translate(-7 * U, 7 * U); Arte.desenhaLado(b, s, U); b.restore(); }
    b.save(); b.translate(14.5 * U, 14.6 * U); b.rotate(-.16); for (let i = 3; i >= 0; i--) { b.save(); b.translate(i * .03 * U, i * .04 * U); if (i === 3) { b.shadowColor = 'rgba(40,24,0,.5)'; b.shadowBlur = .2 * U; } b.fillStyle = i % 2 ? '#D9CFB8' : '#FFFDF6'; b.beginPath(); Arte.cantos(b, -U, -.7 * U, 2 * U, 1.4 * U, .1 * U); b.fill(); b.restore(); } b.beginPath(); Arte.cantos(b, -U, -.7 * U, 2 * U, 1.4 * U, .1 * U); b.clip(); b.translate(-U, -.7 * U); Arte.desenhaCarta(b, 2 * U, 1.4 * U); b.restore();
  }
  // Carimbos: o que se repete é desenhado uma vez, com 128 pontos por casa.
  const selos = new Map();
  function selo(nome, w, h, f) { let c = selos.get(nome); if (!c) { c = document.createElement('canvas'); c.width = Math.ceil(w * 128); c.height = Math.ceil(h * 128); const y = c.getContext('2d'); y.scale(128, 128); y.translate(w / 2, h / 2); f(y); selos.set(nome, c); } x.drawImage(c, -w / 2, -h / 2, w, h); }
  const telhado = (y, w, h, t, a) => { const q = [[-w, -h], [w, -h], [w, h], [-w, h]], c = [[-t, 0], [t, 0], [t, 0], [-t, 0]]; [0, 1, 2, 3].forEach(i => { const j = (i + 1) % 4; y.fillStyle = a[i]; y.beginPath(); y.moveTo(...q[i]); y.lineTo(...q[j]); y.lineTo(...c[j]); y.lineTo(...c[i]); y.closePath(); y.fill(); }); };
  const sobSombra = (y, f) => { y.save(); y.shadowColor = 'rgba(30,18,0,.55)'; y.shadowBlur = 7; y.shadowOffsetX = 4; y.shadowOffsetY = 4; f(); y.restore(); };
  const casinha = () => selo('casa', .3, .36, y => { sobSombra(y, () => { y.fillStyle = '#B94A25'; y.fillRect(-.1, -.125, .2, .25); }); telhado(y, .1, .125, .035, ['#F2A06C', '#C9542C', '#D9683A', '#E8824E']); y.fillStyle = '#FFF3DA'; y.fillRect(.03, -.09, .035, .035); });
  const hotel = () => selo('hotel', .84, .52, y => { sobSombra(y, () => { y.fillStyle = '#FFF3DA'; y.fillRect(-.33, -.17, .66, .34); }); y.fillStyle = '#C8322B'; y.fillRect(-.3, -.14, .6, .28); sobSombra(y, () => { y.fillStyle = '#FFF3DA'; y.fillRect(-.17, -.1, .34, .18); }); y.fillStyle = C.latao; y.fillRect(-.09, -.055, .18, .09); });
  const plaquinha = p => selo('dono' + p, 1, .6, y => { sobSombra(y, () => { y.fillStyle = dourado(y, -.3, .3); y.beginPath(); Arte.cantos(y, -.465, -.25, .93, .5, .11); y.fill(); }); const c = Arte.PECAS[p].cor, g = y.createLinearGradient(0, -.2, 0, .2); g.addColorStop(0, cor(c, '#FFFFFF', .25)); g.addColorStop(.5, c); g.addColorStop(1, cor(c, '#000000', .2)); y.fillStyle = g; y.beginPath(); Arte.cantos(y, -.415, -.2, .83, .4, .07); y.fill(); y.strokeStyle = 'rgba(255,255,255,.9)'; y.lineWidth = .02; y.beginPath(); Arte.cantos(y, -.385, -.17, .77, .34, .05); y.stroke(); iconeEm(y, p, 0, 0, .29); });
  // o retrato do personagem, se já abriu; senão, o desenho de sempre
  const retratos = new Map();
  function retrato(p) { if (!retratos.has(p)) { retratos.set(p, null); const u = raiz.Peoes && raiz.Peoes.retrato && raiz.Peoes.tem(p) && raiz.Peoes.retrato(p); if (u && raiz.Image) { const i = new raiz.Image(); i.onload = () => { retratos.set(p, i); suja(); }; i.src = u; } } return retratos.get(p); }
  let papel = null;
  function pintaPapel() {                                        // o papel de parede, por baixo, girando junto com a mesa
    if (papel === null) { papel = 0; const c = document.createElement('canvas'); c.width = c.height = 256; const y = c.getContext('2d'); if (y) { Arte.desenhaPapel(y, 256); papel = x.createPattern(c, 'repeat') || 0; } }
    if (!papel) return;
    x.save(); x.scale(4 / 256, 4 / 256); x.fillStyle = papel; x.fillRect(-5120, -5120, 10240, 10240); x.restore();
  }
  const voo = new Map();
  let acesas = [], coroados = [];
  function desenha() {
    if (!x || morto || !V || parado) return;
    if (!base) pinta();
    const r = Math.min(raiz.devicePixelRatio || 1, 2.5);
    x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = Arte.PAPEL.fundo; x.fillRect(0, 0, larg, alt);
    const P = vista.agora(), z = alt / 2 / (TG * P.d);           // pontos da tela por casa
    x.translate(larg / 2 * (1 + P.sx), alt / 2 * (1 - P.sy)); x.scale(z, z); x.rotate(P.az); x.translate(-P.x, -P.z);
    pintaPapel();
    x.imageSmoothingQuality = 'high'; x.drawImage(base, -11, -11, 22, 22);
    if (pulsando) { const k = o.quieto ? .5 : .5 + .5 * Math.sin(agoraMs() / 210); x.strokeStyle = `rgba(21,32,43,${.9 - .5 * k})`; x.lineWidth = .16; x.beginPath(); x.arc(0, 0, 2.05 + .45 * k, 0, 7); x.stroke(); }
    const em = (c, d, f) => { const [l] = centro(c), [a, b] = ponto(c, d); x.save(); x.translate(a, b); x.rotate(l * Math.PI / 2); f(); x.restore(); };
    for (let k = 0; k < N; k++) {
      if (V.hip[k]) em(k, 1, () => { x.scale(LC, 1); x.fillStyle = 'rgba(52,58,68,.72)'; x.fillRect(-.48, -.98, .96, 1.96); x.rotate(-1.2); x.fillStyle = '#FFF8E6'; x.fillRect(-.72, -.15, 1.44, .3); x.strokeStyle = x.fillStyle = '#B3362B'; x.lineWidth = .02; x.strokeRect(-.69, -.12, 1.38, .24); x.font = `800 .21px ${Arte.FONTE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Hipotecada', 0, .01); });
      if (V.dono[k] >= 0) em(k, -.5, () => { x.scale(LC, 1); plaquinha(V.eq[V.dono[k]].peca); });
      if (V.obra[k]) em(k, 1.765, () => { x.scale(LC, 1); const n = V.obra[k]; x.fillStyle = Arte.corDaCasa(k); x.fillRect(-.47, -.21, .94, .42); if (n === 5) hotel(); else for (let i = 0; i < n; i++) { x.save(); x.translate((i - (n - 1) / 2) * .232, 0); casinha(); x.restore(); } });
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
      x.fillStyle = 'rgba(30,18,0,.3)'; x.beginPath(); x.arc(.05, .07, t + .05, 0, 7); x.fill(); x.fillStyle = C.latao; x.beginPath(); x.arc(0, 0, t + .055, 0, 7); x.fill(); x.fillStyle = '#FFFDF5'; x.beginPath(); x.arc(0, 0, t + .03, 0, 7); x.fill(); x.fillStyle = Arte.PECAS[e.peca].cor; x.beginPath(); x.arc(0, 0, t, 0, 7); x.fill(); const im = retrato(e.peca); if (im) { x.save(); x.beginPath(); x.arc(0, 0, t, 0, 7); x.clip(); x.drawImage(im, -t, -t, 2 * t, 2 * t); x.restore(); } else iconeEm(x, e.peca, 0, 0, t * 1.25);
      if (coroados.includes(q)) { x.translate(0, -t - .1); x.scale(t * .62, t * .62); x.beginPath(); [[-.62, .5], [-.8, -.4], [-.33, .02], [0, -.62], [.33, .02], [.8, -.4], [.62, .5]].forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.lineJoin = 'round'; x.lineWidth = .22; x.strokeStyle = '#5B3A00'; x.stroke(); x.fillStyle = '#FFC400'; x.fill(); }
      x.restore();
    });
  }
  function iconeEm(x, p, a, b, t) { if (!raiz.Path2D) return; x.save(); x.translate(a - t / 2, b - t / 2); x.scale(t / 24, t / 24); x.fillStyle = Arte.sobre(Arte.PECAS[p].cor); x.fill(new raiz.Path2D(Arte.PECAS[p].d), 'evenodd'); x.restore(); }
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
    coroa(v) { coroados = (v || []).slice(); desenha(); },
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
  centro, ponto, casaEm, vagas, modelos, mede, _formas: { geoMaquete, geoCasa, geoHotel, varre, almofada, bloco },
  cria(el, o = {}) {
    mede(); if (Arte.usaVisual) Arte.usaVisual(o.visual || raiz.DONOS_VISUAL);
    if (!o.plano && raiz.THREE) { try { return cria3d(el, o); } catch (e) { el.textContent = ''; if (raiz.console && console.info) console.info('Mesa plana: ' + (e && e.message)); } }
    return criaPlana(el, o);
  },
};
raiz.Mesa = Mesa;
})(typeof window !== 'undefined' ? window : globalThis);
