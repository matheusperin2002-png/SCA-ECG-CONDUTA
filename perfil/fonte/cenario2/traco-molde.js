/* Traçado da trilha sobre o mapa real do lago. Gerado por cenario2/traco.py: não edite os números à mão.
   Dados do mapa: © colaboradores do OpenStreetMap (ODbL). */
(function (raiz) {
  'use strict';
  const PONTOS = /*PONTOS*/; // [x, z, y] no mundo do jogo, da saída à chegada
  const LARG = /*LARG*/;
  const METROS = /*E*/;       // metros por unidade
  const mistura = (a, b, t) => a + (b - a) * t;
  const limita = (v, a, b) => Math.max(a, Math.min(b, v));

  /** Mesma interface que a vista de foto usa em criaTracado. s = 0 é o fim da saída; negativo, dentro dela. */
  function cria(casas) {
    const larg = LARG;
    const SAIDA = 2.7;
    const RAIO_MIRANTE = 1.65;
    const N = PONTOS.length;
    const ac = new Float64Array(N);
    for (let i = 1; i < N; i++) ac[i] = ac[i - 1] + Math.hypot(PONTOS[i][0] - PONTOS[i - 1][0], PONTOS[i][1] - PONTOS[i - 1][1]);
    const s0 = SAIDA + 0.25;                      // o começo da linha é a cabeceira da saída
    const total = ac[N - 1] - s0;
    const ponto = (s) => {
      const alvo = s + s0;
      if (alvo <= 0 || alvo >= ac[N - 1]) {        // fora da linha: segue reto
        const a = alvo <= 0 ? PONTOS[0] : PONTOS[N - 2], b = alvo <= 0 ? PONTOS[1] : PONTOS[N - 1];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = alvo <= 0 ? alvo : alvo - ac[N - 1], o = alvo <= 0 ? a : b;
        return { x: o[0] + ((b[0] - a[0]) / L) * d, z: o[1] + ((b[1] - a[1]) / L) * d, y: o[2] };
      }
      let a = 0, b = N - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (ac[m] <= alvo) a = m; else b = m; }
      const f = (alvo - ac[a]) / (ac[b] - ac[a] || 1), p = PONTOS[a], q = PONTOS[b];
      return { x: mistura(p[0], q[0], f), z: mistura(p[1], q[1], f), y: mistura(p[2], q[2], f) };
    };
    /** Ponto a s da saída, deslocado `lado` para a esquerda de quem anda (para o lado da água), com a direção da trilha. */
    const naTrilha = (s, lado) => {
      const a = ponto(s - 0.12), b = ponto(s + 0.12), p = ponto(s);
      const n = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / n, tz = (b.z - a.z) / n, d = lado || 0;
      return { x: p.x + tz * d, z: p.z - tx * d, y: p.y, tx, tz, nx: tz, nz: -tx, t: s };
    };
    const util = total - RAIO_MIRANTE - 0.12;
    const compr = util / (casas - 1);
    const lista = [];
    for (let i = 0; i <= casas; i++) {
      let s = (i - 0.5) * compr, l = larg, c = compr;
      if (i === 0) { s = -SAIDA / 2 - 0.04; c = SAIDA; l = larg * 1.12; }
      if (i === casas) s = total;
      const p = naTrilha(s, 0);
      p.s = s; p.compr = c; p.larg = l; p.topo = p.y + (i === casas ? 0.36 : 0.2);
      lista.push(p);
    }
    const amostras = [];
    for (let s = -SAIDA; s <= total; s += 0.45) amostras.push(naTrilha(s, 0));
    const distTrilha = (x, z) => { let d = Infinity; for (const p of amostras) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); return d; };
    /** Altura do chão perto da trilha: a da própria trilha, descendo com a distância. */
    const altura = (x, z) => {
      let d = Infinity, y = 0;
      for (const p of amostras) { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; y = p.y; } }
      return y * limita(1 - (d - larg) * 0.05, 0.4, 1);
    };
    const fim = lista[casas];
    // o Cristo, 0,8 do tamanho do outro cenário, no gramado entre a ponta norte do lago e a esquina
    const K = 0.8, base = fim.topo + 0.25, pe = 1.3 * K, anel = 1.44 * K, corpo = 2.25 * K, pisa = pe + anel * 2 + 0.05;
    const monumento = { x: -4 / METROS, y: base, z: -117.5 / METROS, raio: 2.9 * K, pe, anel, corpo, pisa, topo: base + pisa + corpo };
    return {
      real: true, metros: METROS, casas, voltas: 1, larg, compr, total, lista, SAIDA, RAIO_MIRANTE, meiaPista: larg / 2 + 0.15,
      naTrilha, altura, amostras, distTrilha, postes: null,
      monumento,
      tamanhoPeao: limita(Math.min(larg * 0.8, compr), 0.92, 1.3),
    };
  }
  const TracoReal = { cria, PONTOS, LARG, METROS };
  if (typeof module !== 'undefined' && module.exports) module.exports = TracoReal; else raiz.TracoReal = TracoReal;
})(typeof window !== 'undefined' ? window : globalThis);
