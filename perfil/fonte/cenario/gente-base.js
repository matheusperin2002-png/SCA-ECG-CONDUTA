/*
 * Gente: dez pessoas de corpo inteiro para andar na trilha (three.js r128, sem dependências).
 * Malhas esculpidas por gente-molde.py, embutidas aqui comprimidas; ossos e passo calculados na hora.
 *   var p = Gente.cria(THREE, indice 0..9, corHex);  cena.add(p.grupo);
 *   p.anda(fase 0..1)  avance o grupo Gente.PASSO por ciclo (para +z do grupo) e o pé não patina
 *   p.para(seg)  p.festeja(seg)  p.solta()
 * Cores já em espaço linear (o jogo usa outputEncoding = sRGB). Gente.LINEAR = false para mandar sRGB cru.
 */
(function (raiz, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else raiz.Gente = f(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
var ALT = 0.95, PASSO = 0.62, TAU = Math.PI * 2, S2 = Math.SQRT1_2;
var DADOS = [/*DADOS*/];
var CORES = ['pele', 'branco', 'claro', 'cor', 'cabelo', 'sapato', 'olho', 'sobr', 'boca', 'escuro', 'palha'];
var COMUM = { branco: 0xf4f0e8, claro: 0xd9c9ab, sapato: 0xe9e4da, olho: 0xf1ece6, escuro: 0x2a2522, palha: 0xe9d9b4 };
var GENTE = [
  { nome: 'mulher', tam: 0.985, pele: 0xe2b08e, cabelo: 0x4a2c1a, sobr: 0x3a2417, boca: 0xb8655a, sapato: 0xc79a6a },
  { nome: 'homem', tam: 1.02, pele: 0xd29c76, cabelo: 0x38251a, sobr: 0x24170f, boca: 0xa9705a, sapato: 0x8a5a36 },
  { nome: 'avó', tam: 0.94, pele: 0xe8bfa2, cabelo: 0xe4e1dc, sobr: 0xa39a90, boca: 0xb8685e, sapato: 0xd8cbb6 },
  { nome: 'avô', tam: 0.985, pele: 0xdaa683, cabelo: 0xd9d6d0, sobr: 0xb4aca2, boca: 0xa8655a, sapato: 0x9a6b42 },
  { nome: 'moça', tam: 0.965, pele: 0xa86f49, cabelo: 0x3a2014, sobr: 0x23140c, boca: 0x9a4c42, sapato: 0xd9c3a0 },
  { nome: 'rapaz', tam: 1.03, pele: 0x784c33, cabelo: 0x17100c, sobr: 0x120c08, boca: 0x7d4438, sapato: 0x7e8b99 },
  { nome: 'moça de cabelo preso', tam: 0.975, pele: 0xd8a47f, cabelo: 0x7a4a26, sobr: 0x54331c, boca: 0xb5625a, sapato: 0xd9b48a, claro: 0xe6dcc6 },
  { nome: 'menino', tam: 0.825, alto: 0.84, pele: 0xdfab88, cabelo: 0x54361f, sobr: 0x3c2716, boca: 0xb06a5c, sapato: 0xe9e4da, claro: 0x6f8fb8 },
  // as duas últimas usam o corpo de outra, com outra pele, outro cabelo e outra calça: a página não cresce
  { nome: 'moça de cabelo preto', corpo: 6, tam: 0.96, pele: 0x7c4f35, cabelo: 0x120d0b, sobr: 0x120c08, boca: 0x8a4a42, sapato: 0xf1ece0, claro: 0x35506a },
  { nome: 'homem de cabelo claro', corpo: 1, tam: 1.05, pele: 0xe8bd9f, cabelo: 0xb98a4e, sobr: 0x8a6437, boca: 0xb8705f, sapato: 0x3d4a57, claro: 0x4f6076 }
];

/* ---- descompressão (deflate cru), só o necessário ---- */
function texto64(s) {
  var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', T = new Uint8Array(128), i, n = s.length, o, b = 0;
  for (i = 0; i < 64; i++) T[A.charCodeAt(i)] = i;
  while (s.charAt(n - 1) === '=') n--;
  o = new Uint8Array(n * 3 >> 2);
  for (i = 0; i + 1 < n; i += 4) {
    var v = T[s.charCodeAt(i)] << 18 | T[s.charCodeAt(i + 1)] << 12 | (i + 2 < n ? T[s.charCodeAt(i + 2)] << 6 : 0) | (i + 3 < n ? T[s.charCodeAt(i + 3)] : 0);
    o[b++] = v >> 16; if (b < o.length) o[b++] = v >> 8 & 255; if (b < o.length) o[b++] = v & 255;
  }
  return o;
}
function arvore(c, n) {
  var q = new Uint16Array(16), d = new Uint16Array(16), s = new Uint16Array(n), i;
  for (i = 0; i < n; i++) q[c[i]]++;
  q[0] = 0;
  for (i = 1; i < 16; i++) d[i] = d[i - 1] + q[i - 1];
  for (i = 0; i < n; i++) if (c[i]) s[d[c[i]]++] = i;
  return { q: q, s: s };
}
function infla(e, tam) {
  var o = new Uint8Array(tam), p = 0, w = 0, nb = 0, op = 0, fim = 0, i;
  function bits(n) { while (nb < n) { w |= e[p++] << nb; nb += 8; } var v = w & (1 << n) - 1; w >>>= n; nb -= n; return v; }
  function letra(a) { var c = 0, f = 0, k = 0, l = 1; for (;; l++) { c |= bits(1); var q = a.q[l]; if (c - q < f) return a.s[k + (c - f)]; k += q; f += q; f <<= 1; c <<= 1; } }
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  while (!fim) {
    fim = bits(1); var t = bits(2), L, D;
    if (t === 0) { w = 0; nb = 0; var n = e[p] | e[p + 1] << 8; p += 4; while (n--) o[op++] = e[p++]; continue; }
    if (t === 1) { var c = new Uint8Array(288); for (i = 0; i < 288; i++) c[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8; L = arvore(c, 288); c = new Uint8Array(30).fill(5); D = arvore(c, 30); }
    else {
      var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, O = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], cc = new Uint8Array(320);
      for (i = 0; i < hc; i++) cc[O[i]] = bits(3);
      var H = arvore(cc, 19), z = new Uint8Array(320), k = 0;
      while (k < hl + hd) { var y = letra(H), r, a = 0; if (y < 16) { z[k++] = y; continue; } if (y === 16) { a = z[k - 1]; r = 3 + bits(2); } else r = y === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) z[k++] = a; }
      L = arvore(z.slice(0, hl), hl); D = arvore(z.slice(hl, hl + hd), hd);
    }
    for (;;) {
      var s = letra(L); if (s < 256) { o[op++] = s; continue; } if (s === 256) break;
      s -= 257; var len = LB[s] + bits(LX[s]), ds = letra(D), dist = DB[ds] + bits(ds < 2 ? 0 : (ds >> 1) - 1);
      for (; len--; op++) o[op] = o[op - dist];
    }
  }
  return o;
}

/* ---- malha: a mesma para todas as pessoas de um índice; a cor do jogador muda por cópia ---- */
var GUARDA = [];
function malha(i) {
  if (GUARDA[i]) return GUARDA[i];
  var d = DADOS[i], n = d.nv, m = d.nf * 3, B = infla(texto64(d.z), n * 15 + m * 2), p = 0, k, j, a;
  function p16(q) { var r = new Int32Array(q); for (k = 0; k < q; k++) { a = B[p + k] | B[p + q + k] << 8; r[k] = a >>> 1 ^ -(a & 1); } p += 2 * q; return r; }
  var pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tom = new Float32Array(n), reg = null, bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), O = [-.7, -.02, -.35], e = 1.95 / 16383;
  for (j = 0; j < 3; j++) { var q = p16(n), s = 0; for (k = 0; k < n; k++) { s += q[k]; pos[k * 3 + j] = O[j] + s * e; } }
  var ox = new Int8Array(n), oy = new Int8Array(n), s1 = 0, s2 = 0;
  for (k = 0; k < n; k++) { s1 = (s1 + B[p + k]) << 24 >> 24; s2 = (s2 + B[p + n + k]) << 24 >> 24; ox[k] = s1; oy[k] = s2; } p += 2 * n;
  for (k = 0; k < n; k++) {
    var x = ox[k] / 127, y = oy[k] / 127, z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t;
    var l = 127 / Math.sqrt(x * x + y * y + z * z); nor[k * 4] = Math.round(x * l); nor[k * 4 + 1] = Math.round(y * l); nor[k * 4 + 2] = Math.round(z * l);
  }
  s1 = 0; for (k = 0; k < n; k++) { s1 = s1 + B[p + k] & 255; tom[k] = s1 / 200; } p += n;
  reg = B.slice(p, p + n); p += n;
  for (j = 0; j < 3; j++) { for (k = 0; k < n; k++) bi[k * 4 + j] = B[p + k]; p += n; }
  for (k = 0; k < n; k++) { var u = Math.round(B[p + k] / 63 * 255), v = Math.min(255 - u, Math.round(B[p + n + k] / 63 * 255)); bw[k * 4] = u; bw[k * 4 + 1] = v; bw[k * 4 + 2] = 255 - u - v; } p += 2 * n;
  var ix = new Uint16Array(m), mx = 0, dl = p16(m); for (k = 0; k < m; k++) { a = mx - dl[k]; ix[k] = a; if (a >= mx) mx = a + 1; }
  return GUARDA[i] = { pos: pos, nor: nor, tom: tom, reg: reg, bi: bi, bw: bw, ix: ix, n: n };
}

/* ---- esqueleto em metros reais; todos os ossos nascem sem giro ---- */
function ossos(o) {
  var s = S2, c = [o[0] + .28 * s, o[1] - .28 * s, o[2]], p = [c[0] + .245 * s, c[1] - .245 * s, o[2]];
  var R = [[-1, 0, .95, 0], [0, 0, 1.06, 0], [1, 0, 1.22, 0], [2, 0, 1.49, -.012]];
  [1, -1].forEach(function (l, k) { var b = 4 + k * 3; R[b] = [0, l * .092, .91, 0]; R[b + 1] = [b, l * .094, .485, .012]; R[b + 2] = [b + 1, l * .09, .085, -.012]; });
  [1, -1].forEach(function (l, k) { var b = 10 + k * 3; R[b] = [2, l * o[0], o[1], o[2]]; R[b + 1] = [b, l * c[0], c[1], c[2]]; R[b + 2] = [b + 1, l * p[0], p[1], p[2]]; });
  return R;
}
var suave = function (t) { return t * t * (3 - 2 * t); }, sen = Math.sin, cosn = Math.cos;

function cria(T, indice, cor) {
  var G = GENTE[((indice | 0) % GENTE.length + GENTE.length) % GENTE.length], i = G.corpo === undefined ? GENTE.indexOf(G) : G.corpo, M = malha(i), D = DADOS[i], n = M.n, k;
  var geo = new T.BufferGeometry(), col = new Float32Array(n * 3), pal = CORES.map(function (nome) {
    var c = new T.Color(nome === 'cor' ? cor : G[nome] !== undefined ? G[nome] : COMUM[nome]); if (api.LINEAR && c.convertSRGBToLinear) c.convertSRGBToLinear(); return c;
  });
  for (k = 0; k < n; k++) {
    var c = pal[M.reg[k]], t = M.tom[k], pele = M.reg[k] === 0 || M.reg[k] === 8 ? 1 : 0, f = t * (.35 + .65 * Math.min(1, t));
    // na pele e na roupa a sombra de contato puxa para o quente, como luz que atravessa
    col[k * 3] = c.r * (f + (pele ? .30 : .05) * (1 - Math.min(1, f)) * f); col[k * 3 + 1] = c.g * f; col[k * 3 + 2] = c.b * f;
  }
  geo.setAttribute('position', new T.BufferAttribute(M.pos, 3));
  var nb = new T.InterleavedBuffer(M.nor, 4); geo.setAttribute('normal', new T.InterleavedBufferAttribute(nb, 3, 0, true));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new T.BufferAttribute(M.bi, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(M.bw, 4, true));
  geo.setIndex(new T.BufferAttribute(M.ix, 1));
  var mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0, skinning: true });
  var malhaT = new T.SkinnedMesh(geo, mat), grupo = new T.Group(), dentro = new T.Group();
  var R = ossos(D.ombro), B = R.map(function () { return new T.Bone(); });
  R.forEach(function (r, j) { var q = r[0] < 0 ? [0, 0, 0, 0] : R[r[0]]; B[j].position.set(r[1] - q[1], r[2] - q[2], r[3] - q[3]); (r[0] < 0 ? malhaT : B[r[0]]).add(B[j]); });
  malhaT.updateMatrixWorld(true); malhaT.bind(new T.Skeleton(B)); malhaT.frustumCulled = false; malhaT.castShadow = true;
  dentro.add(malhaT); grupo.add(dentro);
  var esc = ALT / 1.72 * G.tam; dentro.scale.setScalar(esc);
  var saia = i === 0 || i === 2 || i === 6, crianca = i === 7, L1 = .4252, L2 = .4007, idoso = i === 2 || i === 3, eixo = new T.Vector3(), giro = new T.Quaternion(), H0 = .91;

  /* perna: o tornozelo vai para (x, y, z) no espaço do corpo, seja como for que o quadril gire; pe = inclinação do pé */
  var alvo = new T.Vector3(), quad = new T.Vector3(), inv = new T.Quaternion(), qa = new T.Quaternion(), EX = new T.Vector3(1, 0, 0);
  function perna(l, x, y, z, pe) {
    var b = 4 + l * 3, s = l ? -1 : 1; inv.copy(B[0].quaternion).conjugate();
    quad.set(s * .092, H0 - .95, 0).applyQuaternion(B[0].quaternion).add(B[0].position);
    alvo.set(s * x, y, z).sub(quad).applyQuaternion(inv);
    var ab = Math.atan2(alvo.x, -alvo.y), h = Math.sqrt(alvo.x * alvo.x + alvo.y * alvo.y), d = Math.min(Math.sqrt(alvo.z * alvo.z + h * h), (L1 + L2) * .9995), a = Math.atan2(alvo.z, h);
    var g = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), j = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
    B[b].rotation.order = 'ZXY'; B[b].rotation.set(-(a + g) + .028, 0, ab); B[b + 1].rotation.x = j - .088;
    qa.copy(B[0].quaternion).multiply(B[b].quaternion).multiply(B[b + 1].quaternion).conjugate();
    B[b + 2].quaternion.setFromAxisAngle(EX, pe).premultiply(qa);
  }
  /* o pé rola sem sair do lugar: preso na ponta (pe > 0) ou no calcanhar (pe < 0) */
  function rolaZ(pe) { var c = pe > 0 ? .172 : -.073; return c * (1 - cosn(pe)) + .085 * sen(pe); }
  function rolaY(pe) { return .085 * cosn(pe) + (pe > 0 ? .172 * sen(pe) : -.073 * sen(pe)); }
  /* braço: abre = graus a partir do corpo, frente = balanço, cot = quanto dobra */
  function braco(l, abre, frente, cot, torce, mao) {
    var s = l ? -1 : 1, b = 10 + l * 3; B[b].rotation.order = 'XYZ';
    B[b].rotation.set(-frente, s * (torce || 0), s * (abre - Math.PI / 4));
    eixo.set(-S2, -s * S2, 0); B[b + 1].quaternion.setFromAxisAngle(eixo, cot);
    B[b + 2].quaternion.setFromAxisAngle(eixo.set(s * S2, -S2, 0), s * (mao === undefined ? .25 : mao));
  }
  function zera() { for (var j = 0; j < 4; j++) B[j].rotation.set(0, 0, 0); B[0].position.set(0, .95, 0); dentro.position.y = 0; }

  function anda(f) {
    zera(); f = f - Math.floor(f);
    var P = PASSO / esc, ap = .60, A = P * ap / 2, w = TAU * f, desce = crianca ? .066 : saia ? .028 : .030, l; // o passo é o mesmo para todos: perna curta dobra mais o joelho
    var bob = -desce - .014 * cosn(2 * w + .5), gira = (saia ? .10 : .13) * cosn(w);
    B[0].position.y = .95 + bob; B[0].position.x = .016 * sen(w); B[0].rotation.set(.02, -gira, .035 * sen(w) * (saia ? 1.2 : 1));
    B[1].rotation.set(idoso ? .06 : .015, gira * .8, -.03 * sen(w)); B[2].rotation.set(idoso ? .07 : .02, gira * 1.0, -.018 * sen(w)); B[3].rotation.set(idoso ? -.10 : -.03, -gira * .75, .01 * sen(w));
    for (l = 0; l < 2; l++) {
      var p = (f + (l ? .5 : 0)) % 1, z, y, pe, IN = .26, FI = idoso ? .40 : .50;
      if (p < ap) {
        var u = p / ap; pe = u < .16 ? -IN * suave(1 - u / .16) : u > .56 ? FI * Math.pow((u - .56) / .44, 1.7) : 0; // calcanhar primeiro, depois rola na ponta
        z = A - 2 * A * u + rolaZ(pe); y = rolaY(pe);
      } else {
        var v = (p - ap) / (1 - ap), e = v * v * (3 - 2 * v); pe = v < .7 ? FI * (1 - suave(v / .7)) - IN * .5 * suave(v / .7) : -IN * (.5 + .5 * suave((v - .7) / .3));
        var z0 = -A + rolaZ(FI), z1 = A + rolaZ(-IN); z = z0 + (z1 - z0) * (e * .8 + v * .2); y = rolaY(pe) + .030 * sen(Math.PI * v);
      }
      perna(l, .068, y, z - .012, pe);
      var ba = cosn(w + (l ? 0 : Math.PI) + .15); // braço oposto à perna
      braco(l, i === 0 || i === 4 || i === 6 ? .16 : .13, ba * (idoso ? .24 : .34) - .02, .30 + .24 * Math.max(0, ba) + (idoso ? .10 : 0), .25, .12);
    }
  }
  function para(s) {
    zera(); s = (s || 0) + i * 1.7;
    var r = sen(s * 1.7), q = sen(s * .55), l;
    B[0].position.x = .020 * q; B[0].position.y = .95 - .010; B[0].rotation.z = .022 * q;
    B[1].rotation.set(.01 + (idoso ? .05 : 0), 0, -.026 * q); B[2].rotation.set(-.012 * r + (idoso ? .06 : 0), .05 * sen(s * .37), -.01 * q); B[3].rotation.set((idoso ? -.08 : 0) + .02 * r, .22 * sen(s * .37) + .05 * q, .02 * q);
    for (l = 0; l < 2; l++) { perna(l, .098, .085, (l ? .03 : -.035) - .012, 0); braco(l, .13 + .012 * r, .05 + .03 * sen(s * .8 + l), .24 + (l ? .05 : 0), .25, .15); }
  }
  function festeja(s) {
    zera(); s = (s || 0) + i * .37;
    var per = idoso ? 1.0 : .82, u = s / per - Math.floor(s / per), ar = u > .30 && u < .80 ? sen(Math.PI * (u - .30) / .50) : 0, ag = u < .30 ? sen(Math.PI * u / .30) : u > .80 ? .8 * sen(Math.PI * (u - .80) / .20) : 0, l;
    var h = (idoso ? .05 : .15) * ar, des = -.012 - (idoso ? .05 : .085) * ag, bal = sen(s * TAU / per / 2);
    dentro.position.y = h * esc; B[0].position.y = .95 + des; B[0].rotation.set(.10 * ag, .10 * bal, 0);
    B[1].rotation.x = .10 * ag - .05; B[2].rotation.set(-.06 * (1 - ag), .06 * bal, .05 * bal); B[3].rotation.set(-.16 + .12 * ag, .10 * bal, .07 * bal);
    for (l = 0; l < 2; l++) {
      perna(l, .10, rolaY(.50 * ar) * (ar ? 1 : 1) - .055 * ar, -.012 - .03 * ar, .50 * ar);
      braco(l, 2.52 + .16 * sen(s * 7.6 + l * 1.1) - .25 * ag, .10, .42 + .18 * sen(s * 7.6 + l) + .3 * ag, -.35, 0);
    }
  }
  function solta() { if (grupo.parent) grupo.parent.remove(grupo); geo.dispose(); mat.dispose(); if (malhaT.skeleton.dispose) malhaT.skeleton.dispose(); }
  para(0);
  return { grupo: grupo, anda: anda, para: para, festeja: festeja, solta: solta, malha: malhaT, material: mat, nome: G.nome, alto: G.alto || ALT, triangulos: D.nf };
}
var api = { cria: cria, PASSO: PASSO, ALTURA: ALT, LINEAR: true, NOMES: GENTE.map(function (g) { return g.nome; }) };
return api;
});
