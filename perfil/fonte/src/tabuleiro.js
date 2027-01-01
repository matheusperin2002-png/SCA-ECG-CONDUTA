/*
 * Tabuleiro da "Perfil da Virada": o lago à noite, a trilha que sobe em volta dele e os peões.
 *
 *   const T = Tabuleiro.criar(elemento, {casas, interroga, equipes, pos, modo:'foto'|'3d'|'plano', quieto});
 *   T.posiciona(pos)   T.anda([{eq,de,para}]) -> Promise   T.foca(eq)   T.festa(eq)
 *   T.redimensiona()   T.pausa(bool)   T.destroi()   T.modo
 *
 * Casa 0 é a Saída; a casa de número `casas` é a chegada, no mirante. Atrás do pórtico "LAGO", num morrinho,
 * fica o troféu: o Cristo de Laranjeiras do Sul, de braços abertos sobre os dois anéis de granito.
 * O arquivo tem quatro partes: contas do traçado, vista 3D (three.js r128), vista plana (Canvas 2D)
 * e o condutor, que guarda as posições, a fila de movimentos e o relógio. As vistas só desenham:
 * se uma falhar, o condutor continua e troca pela outra. A ordem é foto (vista-foto.js), 3D e plana;
 * modo '3d' pula a foto e modo 'plano' pula as duas.
 */
(function (raiz) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. Contas comuns                                                    */
  /* ------------------------------------------------------------------ */

  const VOLTA = Math.PI * 2;
  const limita = (v, a, b) => Math.max(a, Math.min(b, v));
  const mistura = (a, b, t) => a + (b - a) * t;
  const suave = (a, b, x) => {
    const t = limita((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  /** Sorteio com semente: a mesma cena em todos os aparelhos. */
  function sorteador(semente) {
    let a = semente >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const SIMBOLOS = ['circulo', 'quadrado', 'triangulo', 'estrela', 'cruz', 'losango', 'coracao', 'lua', 'ampulheta', 'raio'];
  /** A equipe pode dizer a própria `forma` (um dos nomes acima); sem isso vale a ordem. */
  const formaDe = (equipe, i) => { const k = SIMBOLOS.indexOf(equipe && equipe.forma); return k >= 0 ? k : i % SIMBOLOS.length; };

  /** Símbolo de cada equipe (para quem não distingue as cores). Serve ao 3D, ao plano e à página. */
  function desenhaSimbolo(ctx, indice, x, y, r) {
    ctx.beginPath();
    switch (SIMBOLOS[((indice % SIMBOLOS.length) + SIMBOLOS.length) % SIMBOLOS.length]) {
      case 'circulo':
        ctx.arc(x, y, r * 0.82, 0, VOLTA);
        break;
      case 'quadrado':
        ctx.rect(x - r * 0.74, y - r * 0.74, r * 1.48, r * 1.48);
        break;
      case 'triangulo':
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r * 0.96, y + r * 0.72);
        ctx.lineTo(x - r * 0.96, y + r * 0.72);
        break;
      case 'estrela':
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const q = i % 2 ? r * 0.46 : r * 1.08;
          ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q);
        }
        break;
      case 'cruz': {
        const b = r * 0.34;
        const c = r * 0.96;
        [[-b, -c], [b, -c], [b, -b], [c, -b], [c, b], [b, b], [b, c], [-b, c], [-b, b], [-c, b], [-c, -b], [-b, -b]]
          .forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](x + p[0], y + p[1]));
        break;
      }
      case 'coracao':
        ctx.moveTo(x, y + r);
        ctx.bezierCurveTo(x - r * 0.62, y + r * 0.52, x - r * 1.06, y + r * 0.08, x - r * 1.06, y - r * 0.36);
        ctx.bezierCurveTo(x - r * 1.06, y - r * 1.02, x - r * 0.22, y - r * 1.14, x, y - r * 0.46);
        ctx.bezierCurveTo(x + r * 0.22, y - r * 1.14, x + r * 1.06, y - r * 1.02, x + r * 1.06, y - r * 0.36);
        ctx.bezierCurveTo(x + r * 1.06, y + r * 0.08, x + r * 0.62, y + r * 0.52, x, y + r);
        break;
      case 'lua': { // crescente aberta para a direita e para cima: disco menos outro disco, deslocado para lá
        const a = -Math.PI / 4, d = r * 0.5, R = r * 0.98, q = r * 0.76, cx = x - r * 0.07, cy = y + r * 0.07;
        const c = (d * d + R * R - q * q) / (2 * d); // distância do centro até a corda que liga as pontas
        const b1 = Math.acos(c / R), b2 = Math.acos((c - d) / q);
        ctx.arc(cx, cy, R, a + b1, a - b1 + VOLTA);
        ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, q, a - b2, a + b2, true);
        break;
      }
      case 'ampulheta':
        [[-0.8, -0.92], [0.8, -0.92], [0.8, -0.68], [0.24, 0], [0.8, 0.68], [0.8, 0.92], [-0.8, 0.92], [-0.8, 0.68], [-0.24, 0], [-0.8, -0.68]]
          .forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](x + p[0] * r, y + p[1] * r));
        break;
      case 'raio':
        [[0.25, -1.06], [-0.78, 0.17], [-0.14, 0.17], [-0.36, 1.06], [0.78, -0.25], [0.1, -0.25]]
          .forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](x + p[0] * r, y + p[1] * r));
        break;
      default:
        ctx.moveTo(x, y - r * 1.08);
        ctx.lineTo(x + r * 0.82, y);
        ctx.lineTo(x, y + r * 1.08);
        ctx.lineTo(x - r * 0.82, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * O traçado: margem do lago, espiral da trilha, altura do terreno e lugar de cada casa.
   * Coordenadas: x para a direita, z para perto de quem olha, y para cima; a água fica em y = 0.
   * A trilha é uma curva em função de t (ângulo acumulado): r(t) cresce um "passo" por volta.
   * `divide` parte a mesma curva em outro número de casas: a vista de foto usa sempre a curva de 80.
   */
  function criaTracado(base, divide) {
    let casas = base;
    const voltas = casas <= 90 ? 1.5 : 2.5;
    const larg = casas <= 60 ? 1.5 : casas <= 90 ? 1.32 : 1.18;
    const vao = casas <= 90 ? 0.7 : 0.58;
    const passo = larg + vao;
    const margem = larg / 2 + 0.42;
    const inicio = -0.4;
    const T = voltas * VOLTA;
    const raioX = 9.75 - margem - larg / 2 - passo * (voltas - 0.5);
    const raioZ = raioX * 1.1;
    const afasta = 2.3; // no fim a trilha se afasta da água para subir ao mirante
    const RAIO_MIRANTE = 1.65;

    const contorno = (ang) => {
      const s = Math.sin(ang) / raioX;
      const c = Math.cos(ang) / raioZ;
      return (1 / Math.sqrt(s * s + c * c)) * (1 + 0.05 * Math.sin(2 * ang + 0.6) + 0.035 * Math.sin(3 * ang + 2.1));
    };
    /** Margem da água: acompanha a primeira volta da trilha e recua só perto da saída. */
    const beira = (ang) => {
      let u = (ang - inicio) / VOLTA;
      u -= Math.floor(u);
      return contorno(ang) + passo * 0.92 * u * suave(0.95, 0.68, u);
    };
    const raio = (t) =>
      contorno(t + inicio) + margem + (passo * t) / VOLTA + afasta * suave(T - 0.37 * VOLTA, T, t);
    const FORA = 0.5;
    const altoT = 0.24 + 1.0 + 2.5;
    const alto = (t) => {
      if (t <= 0) return 0.24;
      if (t <= T) return 0.24 + t / T + 2.5 * suave(T - 0.44 * VOLTA, T, t);
      return mistura(altoT, FORA, suave(T + 0.12, T + 0.42 * VOLTA, t));
    };
    const ponto = (t, desvio) => {
      const a = t + inicio;
      const r = raio(t) + (desvio || 0);
      return { x: Math.sin(a) * r, z: Math.cos(a) * r, y: alto(t) };
    };

    // tabela de comprimento de arco, para casas de tamanho igual
    const tMin = -1.6;
    const tMax = T + 0.4;
    const AMOSTRAS = 2600;
    const tabela = new Float64Array(AMOSTRAS + 1);
    let ant = ponto(tMin);
    for (let i = 1; i <= AMOSTRAS; i++) {
      const p = ponto(mistura(tMin, tMax, i / AMOSTRAS));
      tabela[i] = tabela[i - 1] + Math.hypot(p.x - ant.x, p.z - ant.z);
      ant = p;
    }
    const sBruto = (t) => {
      const f = limita(((t - tMin) / (tMax - tMin)) * AMOSTRAS, 0, AMOSTRAS);
      const i = Math.min(AMOSTRAS - 1, Math.floor(f));
      return mistura(tabela[i], tabela[i + 1], f - i);
    };
    const s0 = sBruto(0);
    const tDe = (s) => {
      const alvo = s + s0;
      let a = 0;
      let b = AMOSTRAS;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (tabela[m] <= alvo) a = m;
        else b = m;
      }
      const f = (alvo - tabela[a]) / (tabela[b] - tabela[a] || 1);
      return mistura(tMin, tMax, (a + f) / AMOSTRAS);
    };
    /** Ponto a s metros da saída, deslocado `lado` para dentro da curva (para a água), com a direção da trilha. */
    const naTrilha = (s, lado) => {
      const t = tDe(s);
      const a = ponto(t - 0.004);
      const b = ponto(t + 0.004);
      const n = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const tx = (b.x - a.x) / n;
      const tz = (b.z - a.z) / n;
      const p = ponto(t);
      const d = lado || 0;
      return { x: p.x + tz * d, z: p.z - tx * d, y: p.y, tx, tz, nx: tz, nz: -tx, t };
    };

    const total = sBruto(T) - s0;
    const util = total - RAIO_MIRANTE - 0.12;
    if (divide) casas = divide;
    const compr = util / (casas - 1);
    const SAIDA = 2.7;
    const lista = [];
    for (let i = 0; i <= casas; i++) {
      let s = (i - 0.5) * compr;
      let l = larg;
      let c = compr;
      if (i === 0) { s = -SAIDA / 2 - 0.04; c = SAIDA; l = larg * 1.12; }
      if (i === casas) s = total;
      const p = naTrilha(s, 0);
      p.s = s;
      p.compr = c;
      p.larg = l;
      p.topo = p.y + (i === casas ? 0.36 : 0.2);
      lista.push(p);
    }

    const meiaPista = larg / 2 + 0.15;
    /** Altura do terreno a uma distância r do centro, na volta que começa em t. */
    const alturaNaVolta = (t, r) => {
      const rA = raio(t);
      const rB = raio(t + VOLTA);
      const hA = alto(t);
      const hB = alto(t + VOLTA);
      const h = mistura(hA, hB, suave(rA + meiaPista, rB - meiaPista, r));
      const naBeira = suave(0, 0.34, r - beira(t + inicio));
      return h * mistura(0.12, 1, naBeira);
    };
    /** Encosta da cidade, ao fundo. */
    const encosta = (x, z) => {
      const d = -z + Math.abs(x) * 0.05;
      return 2.5 * suave(14.2, 22, d) - 5 * suave(23.4, 31, d);
    };
    const topoT = { x: 0, z: 0, y: altoT };
    /** Em volta do mirante o morro fica plano, para a praça assentar no chão. */
    const planalto = (x, z, h) => mistura(h, topoT.y, suave(RAIO_MIRANTE + 2.3, RAIO_MIRANTE + 0.35, Math.hypot(x - topoT.x, z - topoT.z)));
    const chaoEm = (t, r, x, z) => planalto(x, z, alturaNaVolta(t, r)) + encosta(x, z);
    const altura = (x, z) => {
      const r = Math.hypot(x, z);
      const ang = Math.atan2(x, z) - inicio;
      if (r <= beira(ang + inicio)) return 0;
      let t = ang - VOLTA * 3;
      while (raio(t + VOLTA) < r && t < T + VOLTA) t += VOLTA;
      return chaoEm(t, r, x, z);
    };
    { const p = ponto(T); topoT.x = p.x; topoT.z = p.z; }

    // amostras da trilha para saber se um enfeite cabe num lugar
    const amostras = [];
    for (let s = -SAIDA; s <= total; s += 0.45) amostras.push(naTrilha(s, 0));
    const distTrilha = (x, z) => {
      let d = Infinity;
      for (const p of amostras) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
      return d;
    };
    /** Um objeto de altura `alt` e raio `rr` em (x,z) taparia alguma casa, vista da câmera da frente? */
    const tapa = (x, z, rr, alt, tanEl) => {
      const topo = altura(x, z) + alt;
      for (const p of amostras) {
        const dz = z - p.z;
        if (dz > -rr * 0.5 && Math.abs(x - p.x) < rr + larg * 0.55 && p.y + dz * tanEl < topo) return true;
      }
      return false;
    };

    return {
      casas, voltas, larg, vao, passo, margem, inicio, T, compr, total, lista, SAIDA, RAIO_MIRANTE, meiaPista,
      raioX, raioZ, beira, raio, alto, ponto, tDe, naTrilha, altura, chaoEm, encosta, amostras, distTrilha, tapa,
      tamanhoPeao: limita(Math.min(larg * 0.8, compr), 0.92, 1.3),
    };
  }

  /** Arrumação de n peões numa casa: deslocamentos (para fora, ao longo) e escala. Nunca se sobrepõem. */
  function lugares(traco, casa, n) {
    const c = traco.lista[casa];
    const L = c.compr;
    const W = c.larg;
    if (casa === traco.casas) {
      if (n === 1) return { esc: 1.12, v: [[0, 0]] };
      if (n > 6) { // foto de turma: fila de trás e fila da frente, desencontradas, de cara para a câmera; ninguém some atrás de ninguém
        const a = traco.real ? -1.25 : -0.48, ca = Math.cos(a), sa = Math.sin(a), tras = Math.ceil(n / 2), v = [];
        if (n > 8) { // 9 e 10: três filas, 3-4-3
          const filas = [[-0.55, [-0.6, 0, 0.6]], [0.02, [-0.9, -0.3, 0.3, 0.9]], [0.56, n === 9 ? [-0.6, 0.6] : [-0.6, 0, 0.6]]];
          filas.forEach(([f, xs]) => xs.forEach((x) => v.push([ca * f - sa * x, sa * f + ca * x])));
          return { esc: 0.72, v };
        }
        for (let i = 0; i < n; i++) {
          const x = (i < tras ? i - (n - 1) / 4 : i - tras - (n - 3) / 4) * 0.62;
          const f = (0.58 - 0.2 * Math.min(1, Math.abs(x))) * (i < tras ? -1 : 1);
          v.push([ca * f - sa * x, sa * f + ca * x]);
        }
        return { esc: 0.78, v };
      }
      const r = n <= 3 ? 0.62 : 0.86;
      const v = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * VOLTA + 0.5;
        v.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return { esc: n <= 3 ? 1 : 0.92, v };
    }
    if (n > 8) { // três filas desencontradas, 3-4-3; com nove, falta o do meio da última
      const a = 0.255 * W, c = (casa ? 0.345 : 0.31) * L;
      const v = [[-a, -c], [0, -c], [a, -c], [-1.5 * a, 0], [-0.5 * a, 0], [0.5 * a, 0], [1.5 * a, 0], [-a, c], [a, c], [0, c]];
      const perto = Math.min(Math.hypot(a / 2, c), a);         // a escala que não deixa ninguém encostar no vizinho
      return { esc: Math.min(casa ? 0.52 : 0.7, perto / (2 * RAIO_BASE * traco.tamanhoPeao)), v: v.slice(0, n) };
    }
    if (n > 6) { // três filas desencontradas: 2-3-2 e 3-2-3
      const a = (casa ? 0.35 : 0.37) * W, b = a / 2, c = (casa ? 0.335 : 0.3) * L;
      return { esc: casa ? 0.6 : 0.78, v: n === 7
        ? [[-b, -c], [b, -c], [-a, 0], [0, 0], [a, 0], [-b, c], [b, c]]
        : [[-a, -c], [0, -c], [a, -c], [-b, 0], [b, 0], [-a, c], [0, c], [a, c]] };
    }
    if (casa === 0) {
      if (n === 1) return { esc: 1, v: [[0, 0]] };
      const col = Math.ceil(n / 2);
      const v = [];
      for (let i = 0; i < n; i++) {
        const naFila = i < col ? col : n - col;
        const k = i < col ? i : i - col;
        const u = n === 2 ? 0 : i < col ? -0.25 : 0.25;
        const passoV = n === 2 ? 0.4 : 0.31;
        const w = n === 2 ? i - 0.5 : k - (naFila - 1) / 2;
        v.push([u * W, w * passoV * L]);
      }
      return { esc: n <= 4 ? 0.95 : 0.88, v };
    }
    switch (n) {
      case 1: return { esc: 1, v: [[0, 0]] };
      case 2: return { esc: 0.88, v: [[-0.26 * W, 0], [0.26 * W, 0]] };
      case 3: return { esc: 0.74, v: [[-0.28 * W, -0.2 * L], [0.28 * W, -0.2 * L], [0, 0.28 * L]] };
      case 4: return { esc: 0.68, v: [[-0.27 * W, -0.26 * L], [0.27 * W, -0.26 * L], [-0.27 * W, 0.26 * L], [0.27 * W, 0.26 * L]] };
      default: {
        const v = [];
        for (let i = 0; i < n; i++) v.push([((i % 3) - 1) * 0.37 * W, (i < 3 ? -0.26 : 0.26) * L]);
        return { esc: 0.6, v };
      }
    }
  }

  /**
   * Lugares dos postes. Na frente, na beira da água; atrás, do lado do morro: assim nunca ficam
   * entre a câmera e a trilha.
   */
  function lugaresDosPostes(traco) {
    if (traco.real) return traco.postes || [];
    const postes = [];
    const n = traco.voltas > 2 ? 20 : 15;
    for (let i = 0; i < n; i++) {
      const s = mistura(1.4, traco.total - 4.2, i / (n - 1));
      const eixo = traco.naTrilha(s, 0);
      const naFrente = eixo.z > 1.2;
      if (naFrente && eixo.t > VOLTA * 0.96) continue;
      const p = traco.naTrilha(s, naFrente ? traco.larg / 2 + 0.27 : -traco.larg / 2 - traco.vao / 2 - 0.02);
      if (postes.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.7)) continue;
      postes.push({ x: p.x, y: traco.altura(p.x, p.z), z: p.z, ry: Math.atan2(p.tx, p.tz) });
    }
    return postes;
  }

  /** Flores: arcos na encosta do mirante e canteiros em trechos ao longo da trilha. `flor` = 0 branca, 1 laranja, 2 amarela. */
  function lugaresDasFlores(traco, postes) {
    const s0 = sorteador(77);
    const fim = traco.lista[traco.casas];
    const lista = [];
    const longeDoMirante = (x, z, folga) => Math.hypot(x - fim.x, z - fim.z) > traco.RAIO_MIRANTE + folga;
    [0.3, 0.52, 0.74].forEach((f, fila) => {
      for (let t = traco.T - VOLTA - 1.05; t < traco.T - VOLTA + 0.95; t += 0.062) {
        const a = t + traco.inicio;
        const rA = traco.raio(t) + traco.meiaPista;
        const rB = traco.raio(t + VOLTA) - traco.meiaPista;
        const r = mistura(rA, rB, f);
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (rB - rA < 1.5 || traco.distTrilha(x, z) < traco.larg / 2 + 0.42 || !longeDoMirante(x, z, 0.5)) continue;
        lista.push({ x, z, esc: 0.85 + s0() * 0.35, flor: [1, 0, 2][fila] });
      }
    });
    const canteiro = (s, lado, esc, trecho) => {
      const p = traco.naTrilha(s, lado);
      if (traco.distTrilha(p.x, p.z) < traco.larg / 2 + 0.16 || !longeDoMirante(p.x, p.z, 0.8)) return;
      if (Math.hypot(p.x, p.z) < traco.beira(Math.atan2(p.x, p.z)) + 0.1) return;
      if (postes.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.45)) return;
      lista.push({ x: p.x, z: p.z, esc: esc + s0() * 0.12, flor: Math.floor(s / trecho) % 3 });
    };
    for (let s = 0.6; s < traco.total / traco.voltas; s += 0.36) if (s % 3.4 < 1.9) canteiro(s, traco.larg / 2 + 0.27, 0.56, 3.4);
    for (let s = traco.total * 0.3; s < traco.total - 6; s += 0.5) if (s % 4.4 < 2.6) canteiro(s, -traco.larg / 2 - 0.62, 0.95, 4.4);
    lista.forEach((f) => { f.y = traco.altura(f.x, f.z); });
    return lista;
  }

  /**
   * O Cristo da Praça Governador Garcez, em Laranjeiras do Sul: atrás e acima da chegada.
   * `y` é o alto do morrinho, onde a base assenta. Alturas contadas a partir dele. O tamanho é de troféu, não de mapa.
   */
  function lugarDoMonumento(traco) {
    const fim = traco.lista[traco.casas];
    if (traco.real) return Object.assign({}, traco.monumento);
    const m = { x: fim.x + 0.6, y: fim.topo + 1.95, z: fim.z - 6.1, raio: 2.9, anel: 1.44, corpo: 2.25 };
    m.pe = 1.3; // onde os anéis nascem
    m.pisa = m.pe + m.anel * 2 + 0.05; // onde o Cristo pisa
    m.topo = m.y + m.pisa + m.corpo;
    return m;
  }

  const RAIO_BASE = 0.33; // raio da base do peão na escala 1, antes de tamanhoPeao

  /** Roteiro dos fogos: ~9 s cheios e depois alguns esparsos, até parar sozinho. */
  function roteiroDosFogos(semente) {
    const s = sorteador(semente);
    const CORES = ['#ffa726', '#ff5a13', '#22dcc0', '#ffd77a', '#ff2f2f', '#3fb4ff', '#ff4f7b', '#a4ee3c'];
    const tipos = ['peonia', 'salgueiro', 'aro', 'peonia', 'palmeira', 'peonia'];
    const lista = [];
    let n = 0;
    const solta = (t, x, y, raio, tipo) => {
      const c = CORES[(n * 3 + Math.floor(s() * 3)) % CORES.length];
      lista.push({ t, x, y, z: -9 - s() * 5, raio, tipo: tipo || tipos[n % tipos.length], cor: c, cor2: CORES[(n * 5 + 2) % CORES.length], semente: 1 + Math.floor(s() * 1e6) });
      n++;
    };
    const colunas = [0.1, -0.62, 0.66, -0.25, 0.42, -0.9, 0.9, 0];
    for (let i = 0, t = 0.05; t < 7.5; i++, t += 0.3 + s() * 0.2) {
      solta(t, colunas[i % colunas.length] * 9 + (s() - 0.5) * 1.6, 8.4 + s() * 4, 2.4 + s() * 1.3);
    }
    [-7, -3.4, 0.4, 4, 7.6].forEach((x, i) => solta(8 + i * 0.12, x, 9.4 + (i % 2) * 2.2, 3.3, i % 2 ? 'peonia' : 'salgueiro'));
    for (let t = 11.4; t < 70; t += 2.6 + s() * 2.4) solta(t, (s() - 0.5) * 15, 8.2 + s() * 3.6, 2.1 + s() * 0.9);
    return { lista, cheio: 9.6, fim: 74 };
  }

  /** Onde estão os peões, em termos que as duas vistas entendem. */
  function novoPeao(eq) {
    return { eq, casa: 0, x: 0, y: 0, z: 0, chao: 0, esc: 1, estica: 1, pouso: -1e9, alvo: { x: 0, y: 0, z: 0, esc: 1 } };
  }

  /** Gestos no quadro: um dedo na horizontal gira, dois dedos aproximam. A página continua rolando na vertical. */
  function ligaGestos(tela, acoes) {
    const dedos = new Map();
    let distancia = 0;
    let meioY = 0;
    let toque = null;
    let ultimoToque = 0;
    const doc = tela.ownerDocument || raiz.document;
    const medida = () => {
      const [a, b] = [...dedos.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, y: (a.y + b.y) / 2 };
    };
    const desce = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) { const m = medida(); distancia = m.d; meioY = m.y; toque = null; }
      if (dedos.size === 1) toque = { x: e.clientX, y: e.clientY, t: e.timeStamp || 0, andou: false };
      if (tela.setPointerCapture) { try { tela.setPointerCapture(e.pointerId); } catch (erro) { /* ponteiro já solto */ } }
    };
    const move = (e) => {
      const p = dedos.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (toque && Math.hypot(p.x - toque.x, p.y - toque.y) > 7) toque.andou = true;
      if (dedos.size === 1) {
        if (toque && !toque.andou) return;
        acoes.arrasta(dx, dy, e.pointerType !== 'touch');
      } else if (dedos.size === 2) {
        const m = medida();
        acoes.aproxima(m.d / distancia);
        acoes.arrasta(0, m.y - meioY, true);
        distancia = m.d;
        meioY = m.y;
      }
    };
    const solta = (e) => {
      if (!dedos.delete(e.pointerId)) return;
      if (toque && !toque.andou && e.type === 'pointerup') {
        const agora = e.timeStamp || 0;
        if (agora - ultimoToque < 330) { acoes.toqueDuplo(); ultimoToque = 0; } else ultimoToque = agora;
      }
      toque = null;
    };
    const roda = (e) => {
      if (!e.ctrlKey) return; // roda sem Ctrl rola a página
      e.preventDefault();
      acoes.aproxima(Math.exp(-limita(e.deltaY, -40, 40) * 0.012));
    };
    const doisDedos = (e) => { if (e.touches && e.touches.length > 1 && e.cancelable !== false) e.preventDefault(); };
    const impede = (e) => e.preventDefault();
    const ouvintes = [
      [tela, 'pointerdown', desce], [tela, 'pointermove', move], [tela, 'pointerup', solta], [tela, 'pointercancel', solta],
      [tela, 'lostpointercapture', solta], [tela, 'wheel', roda, { passive: false }],
      [tela, 'touchstart', doisDedos, { passive: false }], [tela, 'touchmove', doisDedos, { passive: false }],
      [tela, 'gesturestart', impede], [doc, 'pointerup', solta],
    ];
    ouvintes.forEach(([alvo, nome, f, op]) => alvo && alvo.addEventListener && alvo.addEventListener(nome, f, op));
    tela.style.touchAction = 'pan-y';
    return () => ouvintes.forEach(([alvo, nome, f, op]) => alvo && alvo.removeEventListener && alvo.removeEventListener(nome, f, op));
  }

  /* ------------------------------------------------------------------ */
  /* 2. Vista 3D (three.js r128, WebGL1 ou WebGL2)                        */
  /* ------------------------------------------------------------------ */

  const PALETA = {
    grama: '#2b6b52', gramaClara: '#4b8c58', terra: '#9a5038', areia: '#c9b48c', pedra: '#d8d2c2',
    leito: '#4a2f2f', branco: '#ece8dc', asfalto: '#7d4641', laranja: '#ff8a1c', troncos: '#7a5a42',
    copa: '#33805a', copaClara: '#6fb562', copaFunda: '#174f49', palma: '#5aa24f',
    luz: '#ffcf80', azulBanco: '#2378d8', telha: '#c4603c', parede: '#efe3cc', madeira: '#8d6a4c',
    morro: '#246a63', morroLonge: '#2f7f86',
  };

  /**
   * Junta muitas formas numa geometria só, com cor por vértice (uma chamada de desenho).
   * `banho(x,y,z)` devolve quanto de luz quente dos postes chega ali; ela já entra na cor.
   */
  function Obra(THREE, banho) {
    this.THREE = THREE;
    this.banho = banho || null;
    this.p = [];
    this.n = [];
    this.c = [];
  }
  Obra.prototype.vertice = function (x, y, z, nx, ny, nz, cor) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    if (this.banho) {
      const q = this.banho(x, y, z);
      this.c.push(cor.r * (1 + 2.9 * q), cor.g * (1 + 1.75 * q), cor.b * (1 + 0.45 * q));
    } else this.c.push(cor.r, cor.g, cor.b);
  };
  Obra.prototype.tri = function (a, b, c, cor) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const m = Math.hypot(nx, ny, nz);
    if (m < 1e-9) return;
    nx /= m; ny /= m; nz /= m;
    this.vertice(a[0], a[1], a[2], nx, ny, nz, cor);
    this.vertice(b[0], b[1], b[2], nx, ny, nz, cor);
    this.vertice(c[0], c[1], c[2], nx, ny, nz, cor);
  };
  Obra.prototype.quad = function (a, b, c, d, cor) {
    this.tri(a, b, c, cor);
    this.tri(a, c, d, cor);
  };
  /** Acrescenta uma geometria do three. `cor` pode ser uma cor ou uma função (posição local, normal) -> cor. */
  Obra.prototype.geo = function (geo, matriz, cor) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const v = new this.THREE.Vector3();
    const nn = new this.THREE.Vector3();
    const nm = new this.THREE.Matrix3().getNormalMatrix(matriz);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      nn.fromBufferAttribute(N, i);
      const c = typeof cor === 'function' ? cor(v, nn) : cor;
      v.applyMatrix4(matriz);
      nn.applyMatrix3(nm).normalize();
      this.vertice(v.x, v.y, v.z, nn.x, nn.y, nn.z, c);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  };
  Obra.prototype.pronta = function () {
    const T = this.THREE;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    this.p = this.n = this.c = null;
    return g;
  };

  function criaVista3D(jogo, elemento, tela) {
    const THREE = raiz.THREE;
    if (!THREE || !THREE.WebGLRenderer) throw new Error('three.js ausente');
    const { traco } = jogo;
    const doc = raiz.document;
    const acaso = sorteador(20270101);
    const descartaveis = [];
    const guarda = (x) => { descartaveis.push(x); return x; };

    const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: false, stencil: false, powerPreference: 'default' });
    if (!renderer.capabilities.isWebGL2 && !renderer.extensions.has('ANGLE_instanced_arrays')) {
      renderer.dispose();
      throw new Error('sem instâncias');
    }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // o cenário não se mexe: a sombra é feita uma vez
    renderer.shadowMap.needsUpdate = true;

    const cor = (hex) => new THREE.Color(hex).convertSRGBToLinear();
    const COR = {};
    Object.keys(PALETA).forEach((k) => { COR[k] = cor(PALETA[k]); });
    const vezes = (c, f) => c.clone().multiplyScalar(f);
    const entre = (a, b, t) => a.clone().lerp(b, limita(t, 0, 1));

    const cena = new THREE.Scene();
    // no r128 a neblina entra depois da conversão para sRGB: a cor vai crua, sem linearizar
    cena.fog = new THREE.Fog(new THREE.Color('#1c5a66'), 34, 84);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 160);
    camera.layers.enable(1); // camada 1 = o que não entra no espelho da água

    /* ---------- luz: luar da esquerda e céu; os postes entram na cor ---------- */
    const ceuLuz = new THREE.HemisphereLight(0x7fb9cf, 0x1d3a3c, 0.62);
    ceuLuz.color.convertSRGBToLinear();
    ceuLuz.groundColor.convertSRGBToLinear();
    const lua = new THREE.DirectionalLight(0xbfe0f5, 1.15);
    lua.color.convertSRGBToLinear();
    lua.position.set(-17, 23, 7);
    lua.castShadow = true;
    lua.shadow.mapSize.set(2048, 2048);
    lua.shadow.camera.left = -17;
    lua.shadow.camera.right = 17;
    lua.shadow.camera.top = 17;
    lua.shadow.camera.bottom = -17;
    lua.shadow.camera.near = 2;
    lua.shadow.camera.far = 60;
    lua.shadow.bias = -0.0012;
    lua.shadow.normalBias = 0.03;
    lua.target.position.set(0, 0, -2);
    cena.add(ceuLuz, lua, lua.target);
    const CEU_BASE = ceuLuz.intensity;

    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e4 = new THREE.Euler();
    const v3 = new THREE.Vector3();
    const s3 = new THREE.Vector3();
    /** Matriz de posição, giro em Y (ou completo) e escala. */
    const onde = (x, y, z, ry, sx, sy, sz, rx, rz) => {
      e4.set(rx || 0, ry || 0, rz || 0, 'YXZ');
      s3.set(sx === undefined ? 1 : sx, sy === undefined ? (sx === undefined ? 1 : sx) : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz);
      return new THREE.Matrix4().compose(v3.set(x, y, z), q4.setFromEuler(e4), s3);
    };
    const caixa = (l, a, p) => new THREE.BoxGeometry(l, a, p);

    /* ---------- postes: primeiro os lugares, porque a luz deles pinta o resto ---------- */
    const postes = lugaresDosPostes(traco);
    const brilhos = []; // {x,y,z,tam,cor,fase}
    const fim = traco.lista[traco.casas];
    const PREDIO = { x: -7.0, z: -13.5, ry: 0.3, l: 6.4, a: 2.35, p: 1.7 };
    PREDIO.y = Math.max(traco.altura(PREDIO.x, PREDIO.z), 0.9) + 0.35;
    const banho = (x, y, z) => {
      let q = 0;
      for (const p of postes) {
        const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) + (p.y + 0.4 - y) * (p.y + 0.4 - y) * 0.6;
        if (d2 < 16) q += 0.85 / (1 + d2 * 1.15) * suave(16, 8, d2);
      }
      const df = (fim.x - x) * (fim.x - x) + (fim.z - z) * (fim.z - z) + (fim.y + 1 - y) * (fim.y + 1 - y);
      q += 0.9 / (1 + df * 0.24);
      const dp = (PREDIO.x - x) * (PREDIO.x - x) + (PREDIO.z + 1.6 - z) * (PREDIO.z + 1.6 - z);
      q += 0.75 / (1 + dp * 0.16);
      return Math.min(q, 1.25);
    };

    const solido = new Obra(THREE, banho); // tudo que não se mexe e recebe luz
    const fino = new Obra(THREE, banho); // postes e fios: finos demais para uma sombra bonita
    const aceso = new Obra(THREE, null); // globos, janelas: cor pura

    /* ---------- terreno ---------- */
    const manchas = (x, z) => Math.sin(x * 0.83 + z * 0.37) * Math.sin(z * 0.71 - x * 0.29) * 0.5 + 0.5;
    const terreno = (function () {
      const pos = [];
      const idx = [];
      const faixa = (nT, tDeI, nR, rDe, hDe) => {
        const base = pos.length / 3;
        for (let i = 0; i <= nT; i++) {
          const t = tDeI(i / nT);
          const a = t + traco.inicio;
          for (let j = 0; j <= nR; j++) {
            const r = rDe(t, j);
            const x = Math.sin(a) * r;
            const z = Math.cos(a) * r;
            pos.push(x, hDe(t, r, x, z), z);
            if (i < nT && j < nR) {
              const k = base + i * (nR + 1) + j;
              idx.push(k, k + 1, k + nR + 2, k, k + nR + 2, k + nR + 1);
            }
          }
        }
      };
      // o passo divide a volta exatamente: os vértices de voltas vizinhas coincidem e não abre fresta
      const POR_VOLTA = 120;
      const t1 = traco.T + 1.3 * Math.PI;
      const nFaixas = Math.ceil((t1 / VOLTA + 1 + traco.margem / traco.passo) * POR_VOLTA);
      const t0 = t1 - (nFaixas * VOLTA) / POR_VOLTA;
      const w = traco.meiaPista;
      const frac = [0, 0.14, 0.32, 0.5, 0.68, 0.86, 1];
      const noRaio = (t, j) => {
        const rA = traco.raio(t);
        const rB = traco.raio(t + VOLTA);
        const r = j === 0 ? rA : j === 8 ? rB : mistura(rA + w, rB - w, frac[j - 1]);
        return Math.max(traco.beira(t + traco.inicio) - 0.02, r);
      };
      faixa(nFaixas, (f) => mistura(t0, t1, f), 8, noRaio, traco.chaoEm);
      const longe = [0, 0.8, 1.8, 3.2, 5.2, 7.8, 11, 15, 20, 27, 36];
      faixa(POR_VOLTA, (f) => t1 + f * VOLTA, longe.length - 1, (t, j) => traco.raio(t) + longe[j],
        (t, r, x, z) => traco.alto(t) + traco.encosta(x, z) + 0.22 * suave(16, 20, r) * Math.sin(x * 0.5) * Math.cos(z * 0.43));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const n = g.attributes.normal;
      const cores = [];
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        const ny = n.array[i + 1];
        let c = entre(COR.grama, COR.gramaClara, manchas(x, z) * 0.75);
        c = entre(c, COR.terra, suave(0.56, 0.36, ny) * (y < 0.3 ? 0.9 : 0.5));
        const q = banho(x, y, z);
        cores.push(c.r * (1 + 2.4 * q) + 0.15 * q, c.g * (1 + 1.5 * q) + 0.09 * q, c.b * (1 + 0.3 * q) + 0.012 * q);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
      return guarda(g);
    })();
    // material separado para o que é instanciado: no r128, dividir o mesmo troca de programa a cada desenho
    const pintura = guarda(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const pinturaInst = guarda(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const chao = new THREE.Mesh(terreno, pintura);
    chao.receiveShadow = true;
    cena.add(chao);

    /* ---------- pista: leito de asfalto, meio-fio branco, lajotas ---------- */
    const fita = (sA, sB, n, ladoA, ladoB, yA, yB, tom) => {
      let a = null;
      for (let i = 0; i <= n; i++) {
        const s = mistura(sA, sB, i / n);
        const p = traco.naTrilha(s, ladoA);
        const q = traco.naTrilha(s, ladoB);
        const b = [[p.x, p.y + yA, p.z], [q.x, q.y + yB, q.z]];
        if (a) solido.quad(a[0], b[0], b[1], a[1], tom);
        a = b;
      }
    };
    const sIni = -traco.SAIDA - 0.12;
    const sFim = traco.total - traco.RAIO_MIRANTE + 0.25;
    const nFita = Math.round((sFim - sIni) * 1.7);
    const h = traco.larg / 2 + 0.03;
    fita(sIni, sFim, nFita, -h, h, 0.05, 0.05, COR.leito);
    [[-1, -h], [1, h]].forEach(([lado, u]) => {
      const de = lado < 0 ? u - 0.13 : u;
      const ate = lado < 0 ? u : u + 0.13;
      fita(sIni, sFim, nFita, de, ate, 0.13, 0.13, COR.branco);
      fita(sIni, sFim, nFita, ate, ate, 0.13, -0.08, COR.branco);
      fita(sIni, sFim, nFita, de, de, -0.08, 0.13, COR.branco);
      // muro de arrimo sob a pista: fecha o vão do barranco e dá uma sombra inteira
      if (lado < 0) fita(sIni, sFim, nFita, de, de, -1.5, -0.08, COR.terra);
      else fita(sIni, sFim, nFita, ate, ate, -0.08, -1.5, COR.terra);
    });
    // beira do lago: mureta branca baixa
    (function () {
      const N = 150;
      let a = null;
      for (let i = 0; i <= N; i++) {
        const ang = (i / N) * VOLTA;
        const r = traco.beira(ang);
        const s = Math.sin(ang), c = Math.cos(ang);
        const p = (rr, y) => [s * rr, y, c * rr];
        const b = [p(r - 0.05, -0.05), p(r - 0.05, 0.1), p(r + 0.1, 0.1), p(r + 0.1, 0)];
        if (a) for (let k = 0; k < 3; k++) solido.quad(a[k], b[k], b[k + 1], a[k + 1], COR.pedra);
        a = b;
      }
    })();

    const ehInterroga = new Set(jogo.interroga);
    const tomDaCasa = (i) => (ehInterroga.has(i) ? 'laranja' : i % 2 ? 'branco' : 'asfalto');
    const lajota = (c, tom, folga, seg) => {
      const chanfro = 0.05;
      const sA = c.s - c.compr / 2 + folga;
      const sB = c.s + c.compr / 2 - folga;
      const W = c.larg / 2 - 0.03;
      const lat = vezes(tom, 0.62);
      const borda = vezes(tom, 0.86);
      const linha = (recuo, y) => {
        const v = [];
        for (let k = 0; k <= seg; k++) {
          const s = mistura(sA + recuo, sB - recuo, k / seg);
          const a = traco.naTrilha(s, -W + recuo);
          const b = traco.naTrilha(s, W - recuo);
          v.push([[a.x, y, a.z], [b.x, y, b.z]]);
        }
        return v;
      };
      const cima = linha(chanfro, c.topo);
      const quina = linha(0, c.topo - chanfro);
      const pe = linha(0, c.topo - 0.42);
      for (let k = 0; k < seg; k++) solido.quad(cima[k][0], cima[k + 1][0], cima[k + 1][1], cima[k][1], tom);
      [[cima, quina, borda], [quina, pe, lat]].forEach(([u, d, t]) => {
        for (let k = 0; k < seg; k++) {
          solido.quad(u[k][1], u[k + 1][1], d[k + 1][1], d[k][1], t);
          solido.quad(u[k + 1][0], u[k][0], d[k][0], d[k + 1][0], t);
        }
        solido.quad(u[0][0], u[0][1], d[0][1], d[0][0], t);
        solido.quad(u[seg][1], u[seg][0], d[seg][0], d[seg][1], t);
      });
    };
    traco.lista.forEach((c, i) => {
      if (i === traco.casas) return;
      if (i === 0) lajota(c, entre(COR.areia, COR.branco, 0.35), 0.03, 6);
      else lajota(c, COR[tomDaCasa(i)], Math.min(0.045, c.compr * 0.05), 3);
    });

    /* ---------- mirante e pórtico ---------- */
    (function () {
      const R = traco.RAIO_MIRANTE;
      const y = fim.topo;
      solido.geo(new THREE.CylinderGeometry(R, R * 1.1, 1.3, 36), onde(fim.x, y - 0.75, fim.z), vezes(COR.pedra, 0.5));
      solido.geo(new THREE.CylinderGeometry(R * 1.04, R * 1.04, 0.12, 36), onde(fim.x, y - 0.07, fim.z), COR.branco);
      solido.geo(new THREE.CylinderGeometry(R * 0.93, R * 0.93, 0.03, 36), onde(fim.x, y - 0.006, fim.z), COR.laranja);
      solido.geo(new THREE.CylinderGeometry(R * 0.8, R * 0.8, 0.03, 36), onde(fim.x, y + 0.004, fim.z), COR.branco);
    })();
    const PORTICO = { x: fim.x, y: fim.topo, z: fim.z - 0.35, meio: traco.RAIO_MIRANTE + 0.3, alto: 1.9 };
    (function () {
      const P = PORTICO;
      const chaoL = (l) => traco.altura(P.x + l * P.meio, P.z) - 0.1;
      [-1, 1].forEach((l) => {
        const y0 = Math.min(chaoL(l), P.y - 0.2);
        solido.geo(caixa(0.5, P.y + 0.12 - y0, 0.5), onde(P.x + l * P.meio, (P.y + 0.12 + y0) / 2, P.z), COR.pedra);
        solido.geo(caixa(0.26, P.alto, 0.26), onde(P.x + l * P.meio, P.y + P.alto / 2, P.z), COR.branco);
        for (let k = 0; k < 12; k++) [-1, 1].forEach((d) => {
          brilhos.push({ x: P.x + l * P.meio + d * 0.1, y: P.y + 0.24 + k * 0.142, z: P.z + 0.16, tam: 0.19, cor: COR.luz, fase: k * 0.8 + l + d });
        });
      });
      // viga levemente arqueada
      const N = 22;
      const arco = (f) => 0.3 * Math.sin(f * Math.PI);
      const l2 = P.meio + 0.32;
      let ant = null;
      for (let i = 0; i <= N; i++) {
        const f = i / N;
        const x = P.x + mistura(-l2, l2, f);
        const y = P.y + P.alto + arco(f);
        if (ant) solido.geo(caixa(Math.hypot(x - ant[0], y - ant[1]) + 0.02, 0.24, 0.34), onde((x + ant[0]) / 2, (y + ant[1]) / 2, P.z, 0, 1, 1, 1, 0, Math.atan2(y - ant[1], x - ant[0])), COR.branco);
        ant = [x, y];
        [-0.09, 0.09].forEach((d) => brilhos.push({ x, y: y + d, z: P.z + 0.2, tam: 0.19, cor: i % 3 === 1 ? cor('#ff9a3c') : COR.luz, fase: i * 0.7 + d }));
        if (i % 2 && i > 1 && i < N - 1) for (let k = 1; k < 4 + (i % 4); k++) brilhos.push({ x, y: y - 0.16 - k * 0.13, z: P.z + 0.16, tam: 0.13, cor: COR.luz, fase: i + k * 0.9 });
      }
      brilhos.push({ x: P.x, y: P.y + P.alto + 0.9, z: P.z - 0.2, tam: 4.6, cor: cor('#ffae4a').multiplyScalar(0.2), fase: -1 });
    })();

    /* ---------- o troféu da chegada: o Cristo da praça, no alto do morrinho ---------- */
    const MON = lugarDoMonumento(traco);
    /** Malha lisa a partir de anéis de pontos com o mesmo número de vértices. */
    const veste = (aneis, vira) => {
      const N = aneis[0].length;
      const pos = [], idx = [];
      aneis.forEach((a) => a.forEach((p) => pos.push(p[0], p[1], p[2])));
      for (let i = 0; i < aneis.length - 1; i++) for (let j = 0; j < N; j++) {
        const a = i * N + j, b = i * N + ((j + 1) % N);
        if (vira) idx.push(a, b + N, a + N, a, b, b + N);
        else idx.push(a, a + N, b + N, a, b + N, b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const azaleias = [];
    // o morrinho entra na malha do cenário, com a cor do gramado em volta
    (function () {
      const N = 44;
      const perfil = [[0, 0], [3.08, 0], [3.3, -0.12], [3.8, -0.95], [4.35, -1.75], [5.2, -2.6], [6.3, -3.55], [7.6, -4.85], [9.2, -6.4]];
      const g = veste(perfil.map(([r, y]) => {
        const l = [];
        for (let i = 0; i < N; i++) {
          const a = (i / N) * VOLTA;
          const q = r > 4.6 ? 1 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7) : 1;
          l.push([MON.x + Math.cos(a) * r * q, MON.y + y, MON.z + Math.sin(a) * r * q]);
        }
        return l;
      }).reverse());
      solido.banho = null;
      solido.geo(g, onde(0, 0, 0), (p) => {
        const c = entre(COR.grama, COR.gramaClara, manchas(p.x, p.z) * 0.75);
        const q = Math.min(1.25, banho(p.x, p.y, p.z) + 0.5 * suave(4.4, 3.1, Math.hypot(p.x - MON.x, p.z - MON.z)));
        return new THREE.Color(c.r * (1 + 2.4 * q) + 0.15 * q, c.g * (1 + 1.5 * q) + 0.09 * q, c.b * (1 + 0.3 * q) + 0.012 * q);
      });
      solido.banho = banho;
      // azaleias em flor na encosta, como na praça
      for (let i = 0; i < 19; i++) {
        const a = mistura(-1.35, 1.35, i / 18);
        const fila = i % 2;
        azaleias.push({ x: MON.x + Math.sin(a) * (fila ? 4.35 : 3.82), y: MON.y - (fila ? 1.75 : 0.98), z: MON.z + Math.cos(a) * (fila ? 4.35 : 3.82), esc: 1.35 + (i % 3) * 0.15, flor: 3 });
      }
    })();
    const uMon = { value: 0.3 }; // quanto a própria cor acende: sobe um pouco na festa
    const monumento = (function () {
      const o = new Obra(THREE, null);
      const M = onde(MON.x, MON.y, MON.z);
      const em = (x, y, z, ry, sx, sy, sz, rx, rz) => M.clone().multiply(onde(x, y, z, ry, sx, sy, sz, rx, rz));
      const quente = cor('#ffd9a0');
      const roda = (r, y, N) => { const l = []; for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * VOLTA; l.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return l; };
      const faixa = (r0, y0, r1, y1, N, tom) => o.geo(veste([roda(r0, y0, N), roda(r1, y1, N)]), M, tom);

      // base: saia, face coral inclinada, borda de pedra escura em degraus e o piso
      const R = MON.raio;
      const coral = cor('#e2574a'), pedra = cor('#4b3d35'), piso = cor('#6d574a');
      const CIMA = 2.02, ALT = 0.86, SAIA = 0.15;
      faixa(R, -0.12, R, SAIA, 40, vezes(coral, 0.62));
      faixa(R, SAIA, CIMA, ALT, 40, (p) => vezes(coral, mistura(0.86, 1.2, (p.y - SAIA) / (ALT - SAIA))));
      faixa(CIMA + 0.07, ALT - 0.03, CIMA + 0.07, ALT + 0.1, 40, pedra);
      faixa(CIMA + 0.07, ALT + 0.1, CIMA - 0.22, ALT + 0.1, 40, vezes(pedra, 1.5));
      faixa(CIMA - 0.22, ALT + 0.1, CIMA - 0.22, ALT + 0.2, 40, pedra);
      faixa(CIMA - 0.22, ALT + 0.2, 0.3, ALT + 0.24, 40, (p) => (Math.hypot(p.x, p.z) < 1 ? vezes(piso, 2) : piso));
      // pé claro
      faixa(0.72, ALT + 0.22, 0.34, MON.pe + 0.1, 12, (p) => vezes(cor('#efe4cf'), p.y > 1.2 ? 0.8 : 1.1));

      // rosetas douradas, dentadas, deitadas na face inclinada
      const inclina = Math.atan2(R - CIMA, ALT - SAIA); // da vertical para trás
      const ouro = [cor('#f2c04c'), cor('#c98d2c'), cor('#ffe08a'), cor('#7a4a1c')];
      for (let k = -3; k <= 3; k++) { // a de trás nunca aparece
        const a = (k / 8) * VOLTA;
        const f = 0.47;
        const r = mistura(R, CIMA, f) + 0.012;
        const E = em(Math.sin(a) * r, mistura(SAIA, ALT, f) + 0.012, Math.cos(a) * r, a, 1, 1, 1, -inclina);
        const v = new THREE.Vector3();
        const P = (x, y, z) => { v.set(x, y, z).applyMatrix4(E); return [v.x, v.y, v.z]; };
        const D = 16;
        const q = (i, rr, z) => { const b = (i / (D * 2)) * VOLTA; return P(Math.cos(b) * rr, Math.sin(b) * rr, z); };
        const raioDe = (i) => (i % 2 ? 0.335 : 0.435);
        const c0 = P(0, 0, 0.075);
        for (let i = 0; i < D * 2; i++) {
          const A = q(i, raioDe(i), 0.06), B = q(i + 1, raioDe(i + 1), 0.06);
          const a1 = q(i, 0.25, 0.06), b1 = q(i + 1, 0.25, 0.06);
          o.quad(a1, A, B, b1, ouro[0]);
          o.quad(A, q(i, raioDe(i), 0), q(i + 1, raioDe(i + 1), 0), B, ouro[1]);
          if (i % 2 === 0) {
            const c1 = q(i + 2, 0.25, 0.06), d0 = q(i, 0.09, 0.07), d1 = q(i + 2, 0.09, 0.07);
            o.quad(d0, a1, c1, d1, ouro[2]);
            o.tri(c0, d0, d1, ouro[3]);
          }
        }
      }

      // os dois anéis de granito, cruzados; a luz vem de baixo
      const granito = cor('#b57a5a');
      const RA = MON.anel, RI = RA * 0.745, W = RA * 0.185;
      const yc = MON.pe + RA;
      [0.3, 0.3 + Math.PI / 2].forEach((giro) => {
        const G = em(0, yc, 0, giro);
        const v = new THREE.Vector3();
        const P = (r, a, z) => { v.set(Math.sin(a) * r, -Math.cos(a) * r, z).applyMatrix4(G); return [v.x, v.y, v.z]; };
        const S = 36;
        for (let i = 0; i < S; i++) {
          const a = (i / S) * VOLTA, b = ((i + 1) / S) * VOLTA;
          const baixo = 0.5 + 0.5 * Math.cos((a + b) / 2);
          const placa = 1 + (i % 2 ? 0.045 : -0.045); // as placas de pedra
          const tom = (f) => { const c = vezes(granito, f * placa * (0.95 + 0.6 * baixo)); c.r *= 1 + 0.12 * baixo; return c; };
          o.quad(P(RA, a, W), P(RA, b, W), P(RI, b, W), P(RI, a, W), tom(1.0));
          o.quad(P(RI, a, -W), P(RI, b, -W), P(RA, b, -W), P(RA, a, -W), tom(1.0));
          o.quad(P(RA, a, -W), P(RA, b, -W), P(RA, b, W), P(RA, a, W), tom(0.86));
          o.quad(P(RI, a, W), P(RI, b, W), P(RI, b, -W), P(RI, a, -W), tom(0.6 + 0.55 * baixo));
        }
      });
      o.geo(caixa(0.62, 0.13, 0.5), em(0, MON.pisa - 0.03, 0), vezes(granito, 0.8));

      // o Cristo: túnica com pregas, braços na horizontal, cabeça sem feições
      const H = MON.corpo;
      const C = em(0, MON.pisa + 0.03, 0, 0, H * 0.985);
      const pedraClara = cor('#fbf4e4');
      const tomCristo = (f) => (p, n) => {
        const c = entre(pedraClara, quente, 0.7 * suave(0.8, 0, p.y) + 0.3 * suave(0, -0.8, n.y));
        return c.multiplyScalar(f * (1.0 + 0.24 * suave(0.9, 0, p.y)) * (n.z < -0.2 ? 0.8 : 1));
      };
      const PREGAS = 9, N = 36;
      const tunica = [[0, 0.142, 0.115, 0.1], [0.05, 0.134, 0.108, 0.1], [0.22, 0.12, 0.094, 0.085], [0.42, 0.108, 0.083, 0.06], [0.56, 0.102, 0.077, 0.035], [0.67, 0.112, 0.078, 0.02], [0.76, 0.118, 0.07, 0], [0.815, 0.088, 0.054, 0], [0.84, 0.044, 0.04, 0], [0.88, 0.036, 0.036, 0]];
      const corTunica = tomCristo(1);
      o.geo(veste(tunica.map(([y, rx, rz, prega]) => {
        const l = [];
        for (let i = 0; i < N; i++) {
          const a = (i / N) * VOLTA + Math.PI / 2;
          const q = 1 + prega * Math.cos((a - Math.PI / 2) * PREGAS);
          l.push([Math.cos(a) * rx * q, y, Math.sin(a) * rz * q]);
        }
        return l;
      })), C, (p, n) => {
        const a = Math.atan2(p.z / 0.8, p.x) - Math.PI / 2;
        const funda = suave(0.7, 0.3, p.y) * (0.5 - 0.5 * Math.cos(a * PREGAS));
        return corTunica(p, n).multiplyScalar(1 - 0.34 * funda);
      });
      const manga = [[0.02, 0.715, 0.108, 0.068], [0.08, 0.72, 0.096, 0.062], [0.16, 0.732, 0.076, 0.052], [0.27, 0.741, 0.06, 0.046], [0.35, 0.745, 0.054, 0.043], [0.372, 0.747, 0.049, 0.038], [0.374, 0.76, 0.027, 0.024], [0.415, 0.762, 0.022, 0.02], [0.452, 0.762, 0.021, 0.027], [0.482, 0.762, 0.015, 0.021], [0.497, 0.762, 0.004, 0.006]];
      [1, -1].forEach((lado) => {
        o.geo(veste(manga.map(([x, y, ry, rz]) => {
          const l = [];
          for (let i = 0; i < 10; i++) { const a = (i / 10) * VOLTA; l.push([x * lado, y + Math.cos(a) * ry, Math.sin(a) * rz]); }
          return l;
        }), lado > 0), C, tomCristo(1));
      });
      const bolinha = (x, y, z, rx, ry, rz, tom) => {
        const g = new THREE.SphereGeometry(1, 12, 8);
        g.scale(rx, ry, rz);
        g.translate(x, y, z);
        o.geo(g, C, tom);
      };
      bolinha(0, 0.917, 0.014, 0.045, 0.062, 0.05, tomCristo(1.06)); // rosto
      bolinha(0, 0.925, -0.01, 0.061, 0.07, 0.053, tomCristo(0.66)); // cabelo, até os ombros
      bolinha(0, 0.862, -0.016, 0.064, 0.054, 0.04, tomCristo(0.66));

      const mat = guarda(new THREE.MeshLambertMaterial({ vertexColors: true }));
      // luz quente de baixo: a própria cor acende, sem lâmpada nova na cena
      mat.onBeforeCompile = (s) => {
        s.uniforms.uMon = uMon;
        s.fragmentShader = 'uniform float uMon;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.9, 0.76) * uMon;');
      };
      const malha = new THREE.Mesh(guarda(o.pronta()), mat);
      malha.castShadow = true;
      cena.add(malha);
      // claridade em volta (entra no mesmo desenho das luzinhas)
      brilhos.push({ x: MON.x, y: MON.y + MON.pisa + H * 0.6, z: MON.z - 1.6, tam: 7, cor: cor('#ffdca0').multiplyScalar(0.24), fase: -1 });
      brilhos.push({ x: MON.x, y: MON.y + yc - 0.5, z: MON.z - 1.7, tam: 6.8, cor: cor('#ff9d42').multiplyScalar(0.34), fase: -1 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * VOLTA + 0.52;
        brilhos.push({ x: MON.x + Math.sin(a) * 1.25, y: MON.y + ALT + 0.3, z: MON.z + Math.cos(a) * 1.25, tam: 0.62, cor: cor('#ffc06a').multiplyScalar(0.8), fase: -1 });
      }
      return malha;
    })();

    /* ---------- prédio das luzinhas ---------- */
    (function () {
      const B = PREDIO;
      const base = onde(B.x, B.y, B.z, B.ry);
      const em = (x, y, z, ry, sx, sy, sz) => base.clone().multiply(onde(x, y, z, ry, sx, sy, sz));
      const parede = cor('#e0b070');
      solido.geo(caixa(B.l + 0.5, 1.6, B.p + 0.9), em(0, -0.8, 0.2), vezes(COR.pedra, 0.6));
      solido.geo(caixa(B.l, B.a, B.p), em(0, B.a / 2, 0), parede);
      solido.geo(caixa(B.l * 0.34, B.a + 0.5, B.p + 0.35), em(0, (B.a + 0.5) / 2, 0.05), vezes(parede, 1.1));
      solido.geo(caixa(B.l + 0.24, 0.12, B.p + 0.24), em(0, B.a + 0.04, 0), vezes(COR.telha, 0.5));
      solido.geo(caixa(B.l * 0.34 + 0.2, 0.12, B.p + 0.5), em(0, B.a + 0.54, 0.05), vezes(COR.telha, 0.5));
      const v = new THREE.Vector3();
      const pinga = (x, y, z, tam, fase, c) => {
        v.set(x, y, z).applyMatrix4(base);
        brilhos.push({ x: v.x, y: v.y, z: v.z, tam, cor: c || COR.luz, fase });
      };
      const meio = B.l * 0.17;
      const col = 30;
      for (let i = 0; i <= col; i++) {
        const x = mistura(-B.l / 2, B.l / 2, i / col);
        const centro = Math.abs(x) < meio;
        const topo = B.a + (centro ? 0.5 : 0);
        const z = B.p / 2 + (centro ? 0.28 : 0.06);
        const q = 7 + ((i * 5) % 3); // cortinas de comprimentos diferentes
        for (let k = 0; k < q; k++) pinga(x, topo - 0.02 - k * 0.2, z, k ? 0.19 : 0.26, i * 1.7 + k * 0.6);
      }
      // porta e janelas acesas
      // fios de luz subindo pela cobertura
      for (let i = 0; i <= 15; i++) for (let j = 0; j < 6; j++) {
        const x = mistura(-B.l / 2, B.l / 2, i / 15);
        pinga(x, B.a + 0.14 + (Math.abs(x) < meio + 0.1 ? 0.5 : 0), mistura(B.p / 2, -B.p / 2, j / 5), 0.17, i * 2.1 + j);
      }
      const quadro = (x, y, l, a, z, c) => {
        const pt = [[-l / 2, -a / 2], [l / 2, -a / 2], [l / 2, a / 2], [-l / 2, a / 2]].map((p) => {
          v.set(x + p[0], y + p[1], z).applyMatrix4(base);
          return [v.x, v.y, v.z];
        });
        aceso.quad(pt[0], pt[1], pt[2], pt[3], c);
      };
      const jan = cor('#ffd98f');
      quadro(0, 0.5, 0.7, 1, B.p / 2 + 0.24, jan);
      [-2.6, -1.75, 1.75, 2.6].forEach((x) => { quadro(x, 0.65, 0.42, 0.6, B.p / 2 + 0.02, jan); quadro(x, 1.5, 0.42, 0.5, B.p / 2 + 0.02, jan); });
    })();

    /* ---------- cidade na encosta e morros ---------- */
    (function () {
      const janela = [cor('#ffd07a'), cor('#ffe9b8'), cor('#ffb554')];
      const paredes = [COR.parede, cor('#dfe7e2'), cor('#e7c9a0'), cor('#cfd8d8')];
      const nada = { geo(g) { g.dispose(); }, quad() {}, tri() {} };
      const casa = (x, z, l, a, p, ry, predio) => {
        // onde está o morrinho do Cristo não há casa; o sorteio segue igual, para o resto não mudar de lugar
        const some = Math.hypot(x - MON.x, (z - MON.z) * 0.9) < 5.6;
        const parede3d = some ? nada : solido;
        const janela3d = some ? nada : aceso;
        const y = traco.altura(x, z) - 0.15;
        const M = onde(x, y, z, ry);
        const em = (dx, dy, dz) => M.clone().multiply(onde(dx, dy, dz));
        parede3d.geo(caixa(l, a, p), em(0, a / 2, 0), paredes[Math.floor(acaso() * 4)]);
        if (predio) parede3d.geo(caixa(l * 1.06, 0.1, p * 1.06), em(0, a, 0), COR.pedra);
        else {
          const T = (px, py, pz) => { const q = new THREE.Vector3(px, py, pz).applyMatrix4(M); return [q.x, q.y, q.z]; };
          const b = 0.14, hT = l * 0.34;
          const A = T(-l / 2 - b, a, p / 2 + b), B = T(l / 2 + b, a, p / 2 + b), C = T(l / 2 + b, a, -p / 2 - b), D = T(-l / 2 - b, a, -p / 2 - b);
          const E = T(-l / 2 + 0.1, a + hT, 0), F = T(l / 2 - 0.1, a + hT, 0);
          parede3d.quad(A, B, F, E, COR.telha);
          parede3d.quad(C, D, E, F, COR.telha);
          parede3d.tri(B, C, F, COR.telha);
          parede3d.tri(D, A, E, COR.telha);
        }
        const v = new THREE.Vector3();
        const andares = predio ? Math.floor(a / 0.62) : 1;
        const col = Math.max(2, Math.round(l / 0.55));
        for (let i = 0; i < andares; i++) for (let k = 0; k < col; k++) {
          if (acaso() < 0.28) continue;
          const wx = (k + 0.5) / col * l - l / 2;
          const wy = predio ? 0.4 + i * 0.62 : a * 0.52;
          const pt = [[-0.12, -0.14], [0.12, -0.14], [0.12, 0.14], [-0.12, 0.14]].map((q) => {
            v.set(wx + q[0], wy + q[1], p / 2 + 0.02).applyMatrix4(M);
            return [v.x, v.y, v.z];
          });
          janela3d.quad(pt[0], pt[1], pt[2], pt[3], janela[Math.floor(acaso() * 3)]);
        }
        if (acaso() < 0.55 && !some) brilhos.push({ x, y: y + a * 0.6, z: z + p, tam: 1.1, cor: vezes(COR.luz, 0.35), fase: -1 });
      };
      [[-16.1, 1.95], [-17.9, 1.9], [-19.7, 1.95], [-21.4, 2.1]].forEach(([z, passoX], fila) => {
        for (let x = -23 - fila * 2; x <= 23 + fila * 2; x += passoX * (0.85 + acaso() * 0.45)) {
          if (Math.hypot(x - PREDIO.x, z - PREDIO.z) < 5.2 || acaso() < 0.12) continue;
          const predio = fila > 0 && acaso() < 0.17;
          casa(x, z + (acaso() - 0.5) * 0.7, predio ? 1.05 : 1.05 + acaso() * 0.5, predio ? 1.5 + acaso() * 1.1 : 0.58 + acaso() * 0.22, 1, (acaso() - 0.5) * 0.5, predio);
        }
      });
      // duas linhas de morro
      const morro = (z, y0, amp, tom, fase) => {
        const N = 46;
        let a = null;
        for (let i = 0; i <= N; i++) {
          const x = mistura(-62, 62, i / N);
          const y = y0 + amp * (0.5 + 0.5 * Math.sin(x * 0.11 + fase)) + amp * 0.45 * Math.sin(x * 0.23 + fase * 2.1) + 0.18 * Math.sin(x * 1.9);
          const b = [[x, y0 - 3, z + 3], [x, y * 0.55 + y0 * 0.4, z + 2], [x, y, z]];
          if (a) { solido.quad(a[0], b[0], b[1], a[1], vezes(tom, 0.8)); solido.quad(a[1], b[1], b[2], a[2], tom); }
          a = b;
        }
      };
      morro(-25.5, 3.0, 0.8, COR.morro, 0.6);
      morro(-34, 1.9, 1.7, COR.morroLonge, 2.4);
      for (let i = 0; i < 46; i++) {
        const x = (acaso() - 0.5) * 74;
        brilhos.push({ x, y: 2.3 + acaso() * 0.9, z: -22.4 - acaso() * 0.8, tam: 0.26 + acaso() * 0.2, cor: i % 4 ? COR.luz : cor('#e8f4ff'), fase: acaso() * 40 });
      }
    })();

    /* ---------- parque: canteiros, bancos, parquinho ---------- */
    const TAN = Math.tan(0.62);
    const ocupados = [];
    const livre = (x, z, r, alt, folga) => {
      if (traco.distTrilha(x, z) < traco.larg / 2 + r + (folga || 0.2)) return false;
      if (Math.hypot(x, z) < traco.beira(Math.atan2(x, z)) + r) return false;
      if (Math.hypot(x - fim.x, z - fim.z) < traco.RAIO_MIRANTE + r + 0.3) return false;
      if (ocupados.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + r)) return false;
      // não encobrir o prédio das luzinhas
      if (z > PREDIO.z && z < PREDIO.z + 6 && Math.abs(x - PREDIO.x) < PREDIO.l / 2 + r && alt > 0.8) return false;
      // nem o Cristo
      if (z > MON.z && Math.abs(x - MON.x) < MON.raio + r && z < fim.z + 1.5 && alt > 0.8) return false;
      return !traco.tapa(x, z, r, alt, TAN);
    };
    ocupados.push([PREDIO.x, PREDIO.z, 4.1], [MON.x, MON.z, 4.3]);

    const plantas = { copa: [], laranjeira: [], palmeira: [] };
    const planta = (tipo, x, z, esc) => {
      const y = traco.altura(x, z);
      plantas[tipo].push({ m: onde(x, y - 0.03, z, acaso() * VOLTA, esc, esc * (0.92 + acaso() * 0.18), esc), tom: 0.86 + acaso() * 0.3, x, y, z });
    };
    const canteiro = (x, z, r) => {
      const y = traco.altura(x, z);
      solido.geo(new THREE.CylinderGeometry(r, r, 0.16, 12), onde(x, y + 0.03, z), COR.branco);
      solido.geo(new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.03, 12), onde(x, y + 0.115, z), COR.gramaClara);
    };
    // parquinho, à esquerda, no fundo
    const PARQUE = { x: -11.6, z: -5.6 };
    if (livre(PARQUE.x, PARQUE.z, 1.4, 0.4, 0.3)) (function () {
      const y = traco.altura(PARQUE.x, PARQUE.z);
      const M = onde(PARQUE.x, y, PARQUE.z, 0.5);
      const em = (dx, dy, dz, ry, sx, sy, sz, rx, rz) => M.clone().multiply(onde(dx, dy, dz, ry, sx, sy, sz, rx, rz));
      const azul = cor('#3f8fd6'), am = cor('#ffc53a'), verm = cor('#f0563a');
      solido.geo(caixa(3.4, 0.1, 2.4), em(0, 0.03, 0), azul);
      // balanço
      [-1.35, 0.15].forEach((x) => [-1, 1].forEach((l) => solido.geo(caixa(0.07, 1.25, 0.07), em(x, 0.62, l * 0.28, 0, 1, 1, 1, -l * 0.42), am)));
      solido.geo(caixa(1.6, 0.07, 0.07), em(-0.6, 1.2, 0), am);
      [-0.95, -0.25].forEach((x) => {
        [-0.13, 0.13].forEach((d) => solido.geo(caixa(0.02, 0.8, 0.02), em(x + d, 0.8, 0), COR.pedra));
        solido.geo(caixa(0.34, 0.05, 0.18), em(x, 0.4, 0), verm);
      });
      // escorregador
      solido.geo(caixa(0.5, 0.06, 1.5), em(1.05, 0.55, 0.25, 0, 1, 1, 1, 0.62), COR.laranja);
      [0.82, 1.28].forEach((x) => solido.geo(caixa(0.06, 1.1, 0.06), em(x, 0.55, -0.5), COR.branco));
      ocupados.push([PARQUE.x, PARQUE.z, 2.1]);
    })();

    const TONS_FLOR = ['#fff4e0', '#ff8f1f', '#ffc93c', '#ff5fa8'].map((c) => cor(c).multiplyScalar(1.5));
    const moitas = lugaresDasFlores(traco, postes).concat(azaleias);
    moitas.forEach((m) => { m.tom = TONS_FLOR[m.flor]; });

    // laranjeiras: na encosta do mirante e pelo parque
    const tenta = (n, sorteia, r, alt, folga, faz) => {
      let feitos = 0;
      for (let k = 0; k < n * 60 && feitos < n; k++) {
        const [x, z] = sorteia();
        if (!livre(x, z, r, alt, folga)) continue;
        ocupados.push([x, z, r]);
        faz(x, z);
        feitos++;
      }
      return feitos;
    };
    const emVolta = (rMin, rMax, aMin, aMax) => () => {
      const a = mistura(aMin, aMax, acaso());
      const r = traco.beira(a) + mistura(rMin, rMax, acaso());
      return [Math.sin(a) * r, Math.cos(a) * r];
    };
    const meiaRaio = Math.max(traco.raioX, traco.raioZ);
    tenta(7, emVolta(traco.margem + 0.8, traco.margem + 5.4, 2.0, 4.1), 0.62, 1.35, 0.12, (x, z) => planta('laranjeira', x, z, 0.82 + acaso() * 0.16));
    tenta(7, () => [(acaso() - 0.5) * 30, mistura(-13, 9, acaso())], 0.75, 1.6, 0.35, (x, z) => planta('laranjeira', x, z, 1 + acaso() * 0.15));
    // palmeirinhas em canteiros brancos
    tenta(9, () => [(acaso() - 0.5) * 27, mistura(-13, 14.5, acaso())], 0.62, 1.1, 0.16, (x, z) => { canteiro(x, z, 0.55); planta('palmeira', x, z, 0.92 + acaso() * 0.2); });
    // copas largas, por fora
    tenta(9, () => { const l = acaso() < 0.5 ? -1 : 1; return [l * mistura(meiaRaio + 3.6, 21, acaso()), mistura(-15, 9, acaso())]; }, 1.35, 3, 0.2, (x, z) => planta('copa', x, z, 0.95 + acaso() * 0.3));
    tenta(12, () => [(acaso() - 0.5) * 54, mistura(-23.4, -15.2, acaso())], 0.9, 2.2, 0.2, (x, z) => planta('copa', x, z, 0.62 + acaso() * 0.25));

    // bancos azuis ondulados, virados para a água
    (function () {
      let feitos = 0;
      for (let k = 0; k < 60 && feitos < 7; k++) {
        const a = (k * 2.399) % VOLTA;
        const r = traco.raio(a - traco.inicio + (a - traco.inicio < 0 ? VOLTA : 0) + VOLTA * (traco.voltas > 2 ? 1 : 0)) + traco.larg / 2 + 0.95 + (k % 5) * 0.5;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (!livre(x, z, 0.6, 0.45, 0.12)) continue;
        ocupados.push([x, z, 0.7]);
        feitos++;
        const M = onde(x, traco.altura(x, z), z, a);
        const em = (dx, dy, dz) => M.clone().multiply(onde(dx, dy, dz));
        const g = new THREE.PlaneGeometry(1.35, 0.5, 14, 1);
        g.rotateX(-Math.PI / 2);
        const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) P.setY(i, 0.36 - Math.abs(Math.sin((P.getX(i) / 1.35 + 0.5) * Math.PI * 4)) * 0.075);
        g.computeVertexNormals();
        solido.geo(g, em(0, 0, 0), COR.azulBanco);
        solido.geo(caixa(1.35, 0.16, 0.04), em(0, 0.25, 0.25), vezes(COR.azulBanco, 0.7));
        solido.geo(caixa(1.35, 0.16, 0.04), em(0, 0.25, -0.25), vezes(COR.azulBanco, 0.7));
        solido.geo(caixa(0.16, 0.3, 0.38), em(-0.42, 0.13, 0), COR.pedra);
        solido.geo(caixa(0.16, 0.3, 0.38), em(0.42, 0.13, 0), COR.pedra);
      }
    })();

    // postes com dois globos
    const globo = cor('#fff0c9');
    postes.forEach((p, i) => {
      const alt = 1.55;
      const M = onde(p.x, p.y, p.z, p.ry);
      const em = (dx, dy, dz) => M.clone().multiply(onde(dx, dy, dz));
      fino.geo(new THREE.CylinderGeometry(0.035, 0.055, alt, 6), em(0, alt / 2, 0), COR.branco);
      fino.geo(caixa(0.05, 0.05, 0.52), em(0, alt - 0.06, 0), COR.branco);
      [-0.26, 0.26].forEach((d) => {
        const v = new THREE.Vector3(0, alt + 0.08, d).applyMatrix4(M);
        aceso.geo(new THREE.IcosahedronGeometry(0.12, 1), onde(v.x, v.y, v.z), globo);
      });
      brilhos.push({ x: p.x, y: p.y + alt + 0.08, z: p.z, tam: 1.75, cor: vezes(COR.luz, 0.5), fase: -1 - i });
    });

    // varais de luzinhas entre os postes do lado de lá, acompanhando a água
    (function () {
      const deLa = postes.filter((p) => p.z < 1.5);
      for (let i = 1; i < deLa.length; i++) {
        const a = deLa[i - 1], b = deLa[i];
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 8.5) continue;
        const n = Math.round(d / 0.36);
        const noFio = (f) => [mistura(a.x, b.x, f), mistura(a.y, b.y, f) + 1.5 - Math.sin(f * Math.PI) * 0.5, mistura(a.z, b.z, f)];
        for (let k = 0; k < 8; k++) {
          const p = noFio(k / 8), q = noFio((k + 1) / 8);
          fino.quad(p, q, [q[0], q[1] + 0.018, q[2]], [p[0], p[1] + 0.018, p[2]], vezes(COR.leito, 0.6));
        }
        for (let k = 1; k < n; k++) {
          const f = k / n;
          brilhos.push({ x: mistura(a.x, b.x, f), y: mistura(a.y, b.y, f) + 1.5 - Math.sin(f * Math.PI) * 0.5, z: mistura(a.z, b.z, f), tam: 0.17, cor: k % 4 === 2 ? cor('#ff9a3c') : COR.luz, fase: k * 1.3 + i });
        }
      }
    })();

    const fixo = new THREE.Mesh(guarda(solido.pronta()), pintura);
    fixo.castShadow = true;
    fixo.receiveShadow = true;
    cena.add(fixo);
    cena.add(new THREE.Mesh(guarda(fino.pronta()), pintura));
    const luzes = new THREE.Mesh(guarda(aceso.pronta()), guarda(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    cena.add(luzes);

    /* ---------- árvores (instanciadas) ---------- */
    const bola = (obra, x, y, z, rx, ry, rz, det, baixo, alto, trem) => {
      const g = new THREE.IcosahedronGeometry(1, det);
      const P = g.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i);
        const f = 1 + trem * Math.sin(v.x * 7.1 + x * 3) * Math.sin(v.y * 6.3 + z * 5) * Math.sin(v.z * 6.7 + y);
        P.setXYZ(i, v.x * f, v.y * f, v.z * f);
      }
      g.computeVertexNormals();
      obra.geo(g, onde(x, y, z, 0, rx, ry, rz), (p) => entre(baixo, alto, p.y * 0.5 + 0.5));
    };
    const instancia = (geo, itens, sombra) => {
      if (!itens.length) { geo.dispose(); return null; }
      const malha = new THREE.InstancedMesh(guarda(geo), pinturaInst, itens.length);
      const c = new THREE.Color();
      itens.forEach((it, i) => {
        malha.setMatrixAt(i, it.m);
        const q = banho(it.x, it.y + 0.8, it.z);
        malha.setColorAt(i, c.setRGB(it.tom * (1 + 1.1 * q), it.tom * (1 + 0.75 * q), it.tom * (1 + 0.2 * q)));
      });
      malha.frustumCulled = false;
      malha.castShadow = sombra;
      malha.receiveShadow = false;
      cena.add(malha);
      guarda(malha);
      return malha;
    };
    (function () {
      let o = new Obra(THREE);
      o.geo(new THREE.CylinderGeometry(0.1, 0.17, 1.3, 6), onde(0, 0.62, 0), COR.troncos);
      o.geo(new THREE.CylinderGeometry(0.06, 0.09, 1, 5), onde(0.3, 1.5, 0.05, 0, 1, 1, 1, 0, -0.7), COR.troncos);
      o.geo(new THREE.CylinderGeometry(0.06, 0.09, 1, 5), onde(-0.3, 1.5, -0.05, 0, 1, 1, 1, 0, 0.7), COR.troncos);
      bola(o, 0, 2.15, 0, 1.05, 0.62, 1.0, 1, COR.copaFunda, COR.copaClara, 0.16);
      bola(o, 0.82, 1.85, 0.25, 0.72, 0.44, 0.7, 1, COR.copaFunda, COR.copa, 0.16);
      bola(o, -0.78, 1.9, -0.15, 0.76, 0.46, 0.72, 1, COR.copaFunda, COR.copa, 0.16);
      bola(o, 0.05, 1.82, 0.72, 0.68, 0.42, 0.6, 1, COR.copaFunda, COR.copaClara, 0.16);
      instancia(o.pronta(), plantas.copa, true);

      o = new Obra(THREE);
      o.geo(new THREE.CylinderGeometry(0.07, 0.1, 0.6, 6), onde(0, 0.28, 0), COR.troncos);
      bola(o, 0, 0.98, 0, 0.62, 0.58, 0.62, 1, COR.copaFunda, COR.copaClara, 0.1);
      const fruta = cor('#ff8c14').multiplyScalar(1.7);
      for (let i = 0; i < 13; i++) {
        const y = 1 - ((i + 0.5) / 13) * 1.7;
        const a = i * 2.399;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        o.geo(new THREE.IcosahedronGeometry(0.095, 0), onde(Math.cos(a) * r * 0.62, 0.98 + y * 0.57, Math.sin(a) * r * 0.62), fruta);
      }
      instancia(o.pronta(), plantas.laranjeira, true);

      if (moitas.length) {
        o = new Obra(THREE);
        bola(o, 0, 0.05, 0, 0.23, 0.15, 0.2, 0, COR.copaFunda, COR.copa, 0);
        const folhas = o.pronta();
        o = new Obra(THREE);
        const branco1 = new THREE.Color(1, 1, 1);
        [[0, 0.21, 0], [0.13, 0.15, 0.06], [-0.12, 0.16, 0.07], [0.05, 0.15, -0.13], [-0.09, 0.14, -0.1], [0.02, 0.12, 0.18]].forEach((f, i) => o.geo(new THREE.TetrahedronGeometry(0.07, 0), onde(f[0], f[1], f[2], i), branco1));
        const flores = o.pronta();
        [[folhas, () => new THREE.Color(1, 1, 1)], [flores, (b) => b.tom]].forEach(([g, tom]) => {
          const malha = new THREE.InstancedMesh(guarda(g), pinturaInst, moitas.length);
          moitas.forEach((b, i) => {
            const q = 1 + banho(b.x, b.y, b.z);
            malha.setMatrixAt(i, onde(b.x, b.y, b.z, i * 1.7, b.esc));
            malha.setColorAt(i, tom(b).clone().multiplyScalar(q));
          });
          malha.frustumCulled = false;
          malha.layers.set(1);
          cena.add(malha);
          guarda(malha);
        });
      }

      o = new Obra(THREE);
      for (let i = 0; i < 4; i++) o.geo(new THREE.CylinderGeometry(0.1, 0.075, 0.2, 7), onde(0, 0.1 + i * 0.17, 0, i), i % 2 ? COR.troncos : vezes(COR.troncos, 1.35));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * VOLTA;
        const sobe = i % 2 ? 0.34 : 0.14;
        let ant = null;
        for (let k = 0; k <= 4; k++) {
          const f = k / 4;
          const r = f * 0.78;
          const y = 0.76 + sobe * Math.sin(f * 2.1) - f * f * 0.42;
          const w = 0.12 * Math.sin(mistura(0.35, Math.PI, f)) + 0.012;
          const c = Math.cos(a), s = Math.sin(a);
          const b = [[c * r - s * w, y - w * 0.5, s * r + c * w], [c * r, y, s * r], [c * r + s * w, y - w * 0.5, s * r - c * w]];
          if (ant) {
            const tom = entre(COR.copaFunda, COR.palma, 0.45 + f * 0.7);
            o.quad(ant[0], ant[1], b[1], b[0], tom); o.quad(ant[1], ant[2], b[2], b[1], tom);
            o.quad(b[0], b[1], ant[1], ant[0], vezes(tom, 0.6)); o.quad(b[1], b[2], ant[2], ant[1], vezes(tom, 0.6));
          }
          ant = b;
        }
      }
      instancia(o.pronta(), plantas.palmeira, true);
    })();

    /* ---------- pedalinhos ---------- */
    const barcos = [
      { x: -traco.raioX * 0.42, z: -traco.raioZ * 0.2, ry: 0.7, f: 0 },
      { x: traco.raioX * 0.36, z: -traco.raioZ * 0.45, ry: -2.2, f: 2 },
      { x: traco.raioX * 0.22, z: traco.raioZ * 0.34, ry: 2.5, f: 4 },
    ];
    const malhaBarcos = (function () {
      const o = new Obra(THREE);
      const casco = new THREE.SphereGeometry(1, 14, 7, 0, VOLTA, Math.PI / 2, Math.PI / 2);
      o.geo(casco, onde(0, 0.26, 0, 0, 0.42, 0.34, 0.74), COR.branco);
      o.geo(new THREE.CylinderGeometry(1, 1, 0.04, 14), onde(0, 0.25, 0, 0, 0.34, 1, 0.62), cor('#2a7f9a'));
      [-1, 1].forEach((l) => bola(o, l * 0.36, 0.33, -0.12, 0.1, 0.2, 0.52, 1, cor('#c9d6d6'), COR.branco, 0)); // asas
      o.geo(new THREE.ConeGeometry(0.16, 0.36, 5), onde(0, 0.42, -0.74, 0, 1, 1, 0.6, -0.9), COR.branco); // rabo
      [-0.13, 0.13].forEach((x) => { // dois bancos
        o.geo(caixa(0.2, 0.1, 0.22), onde(x, 0.32, -0.04), COR.laranja);
        o.geo(caixa(0.2, 0.24, 0.06), onde(x, 0.42, -0.18), COR.laranja);
      });
      const pesc = [[0, 0.24, 0.6], [0, 0.52, 0.78], [0, 0.78, 0.76], [0, 0.98, 0.68], [0, 1.06, 0.8]];
      for (let i = 1; i < pesc.length; i++) {
        const a = pesc[i - 1], b = pesc[i];
        const dy = b[1] - a[1], dz = b[2] - a[2];
        o.geo(new THREE.CylinderGeometry(0.105 - i * 0.012, 0.115 - i * 0.012, Math.hypot(dy, dz) + 0.07, 7), onde(0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, 1, 1, 1, Math.atan2(dz, dy)), COR.branco);
      }
      o.geo(new THREE.IcosahedronGeometry(0.115, 1), onde(0, 1.06, 0.84), COR.branco);
      o.geo(new THREE.ConeGeometry(0.055, 0.2, 6), onde(0, 1.03, 1.0, 0, 1, 1, 1, Math.PI / 2 + 0.2), COR.laranja);
      const malha = new THREE.InstancedMesh(guarda(o.pronta()), pinturaInst, barcos.length);
      barcos.forEach((b, i) => malha.setColorAt(i, new THREE.Color(1.15, 1.15, 1.15)));
      malha.frustumCulled = false;
      malha.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      cena.add(malha);
      guarda(malha);
      return malha;
    })();
    const balancaBarcos = (t) => {
      barcos.forEach((b, i) => {
        malhaBarcos.setMatrixAt(i, onde(b.x + Math.sin(t * 0.21 + b.f) * 0.22, 0.02 + Math.sin(t * 1.1 + b.f) * 0.025, b.z + Math.cos(t * 0.17 + b.f) * 0.18, b.ry + Math.sin(t * 0.13 + b.f) * 0.2, 1.12, 1.12, 1.12, 0, Math.sin(t * 0.9 + b.f) * 0.035));
      });
      malhaBarcos.instanceMatrix.needsUpdate = true;
    };
    balancaBarcos(0);

    /* ---------- céu ---------- */
    const uCeu = { uHoriz: { value: 0 }, uClarao: { value: new THREE.Color(0, 0, 0) } };
    const ceu = new THREE.Mesh(
      guarda(new THREE.SphereGeometry(95, 24, 16)),
      guarda(new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: Object.assign({
          uPerto: { value: cor('#ffb768') }, uNevoa: { value: cor('#3c8a88') }, uMeio: { value: cor('#125062') }, uAlto: { value: cor('#06223b') },
        }, uCeu),
        vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform vec3 uPerto, uNevoa, uMeio, uAlto, uClarao; uniform float uHoriz; varying vec3 vD;',
          'void main(){',
          '  float e = normalize(vD).y - uHoriz;',
          '  vec3 c = mix(uMeio, uAlto, smoothstep(0.03, 0.40, e));',
          '  c = mix(uNevoa, c, smoothstep(0.0, 0.10, e));',
          '  c = mix(uPerto, c, smoothstep(-0.03, 0.055, e));',
          '  gl_FragColor = vec4(c + uClarao * 0.45, 1.0);',
          '  #include <encodings_fragment>',
          '}'].join('\n'),
      })));
    ceu.renderOrder = -10;
    ceu.frustumCulled = false;
    cena.add(ceu);

    /* ---------- pontos de luz (luzinhas, halos, estrelas) ---------- */
    const uPontos = { uT: { value: 0 }, uEsc: { value: 400 }, uDpr: { value: 1 } };
    const fazPontos = (lista, longe) => {
      const n = lista.length;
      const P = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 2);
      lista.forEach((b, i) => {
        P.set([b.x, b.y, b.z], i * 3);
        C.set([b.cor.r, b.cor.g, b.cor.b], i * 3);
        A.set([b.tam, b.fase], i * 2);
      });
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('cor', new THREE.BufferAttribute(C, 3));
      g.setAttribute('jeito', new THREE.BufferAttribute(A, 2));
      const m = guarda(new THREE.ShaderMaterial({
        uniforms: uPontos, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: [
          'attribute vec3 cor; attribute vec2 jeito; uniform float uT, uEsc, uDpr; varying vec3 vC; varying float vHalo;',
          'void main(){',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          longe ? '  float px = jeito.x * uDpr;' : '  float px = jeito.x * uEsc / max(0.1, -mv.z);',
          '  vHalo = jeito.y < 0.0 ? 1.0 : 0.0;',
          '  float pisca = vHalo > 0.5 ? 1.0 : 0.78 + 0.34 * sin(uT * 1.7 + jeito.y * 5.3);',
          '  float minimo = 2.2 * uDpr;',
          '  vC = cor * pisca * min(1.0, 0.35 + px / minimo * 0.65);',
          '  gl_PointSize = clamp(px, minimo, 240.0);',
          '  gl_Position = projectionMatrix * mv;',
          '}'].join('\n'),
        fragmentShader: [
          'varying vec3 vC; varying float vHalo;',
          'void main(){',
          '  float d = length(gl_PointCoord - 0.5) * 2.0;',
          '  float f = max(0.0, 1.0 - d);',
          '  float a = mix((1.0 - smoothstep(0.12, 0.75, d)) * 0.95 + f * f * 0.45, f * f * f, vHalo);',
          '  gl_FragColor = vec4(vC * a, 1.0);',
          '  #include <encodings_fragment>',
          '}'].join('\n'),
      }));
      const p = new THREE.Points(g, m);
      p.frustumCulled = false;
      p.renderOrder = 5;
      return p;
    };
    cena.add(fazPontos(brilhos, false));
    const estrelas = (function () {
      const l = [];
      for (let i = 0; i < 520; i++) {
        const a = Math.PI + (acaso() - 0.5) * 3.6;
        const e = i % 3 ? -0.26 + acaso() * 0.42 : -0.1 + acaso() * 1.1;
        const c = Math.sqrt(Math.max(0, 1 - Math.min(1, e * e)));
        const f = 0.35 + 0.65 * acaso() * acaso();
        l.push({ x: Math.sin(a) * c * 88, y: e * 88, z: Math.cos(a) * c * 88, tam: 1 + f * 1.8, fase: acaso() * 30, cor: entre(cor('#cfeaff'), cor('#ffe9c4'), acaso()).multiplyScalar(f) });
      }
      const p = fazPontos(l, true);
      p.renderOrder = -9;
      p.layers.set(1);
      cena.add(p);
      return p;
    })();

    /* ---------- meia-lua baixa, sobre os morros ---------- */
    const meiaLua = (function () {
      const c = doc.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d');
      const g = x.createRadialGradient(64, 64, 20, 64, 64, 63);
      g.addColorStop(0, 'rgba(255,240,205,0.42)');
      g.addColorStop(1, 'rgba(255,240,205,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      x.translate(64, 64);
      x.rotate(0.5);
      x.fillStyle = 'rgba(120,150,150,0.5)';
      x.beginPath(); x.arc(0, 0, 30, 0, VOLTA); x.fill();
      x.fillStyle = '#fff4d6';
      x.beginPath(); x.arc(0, 0, 30, -Math.PI / 2, Math.PI / 2); x.ellipse(0, 0, 4, 30, 0, Math.PI / 2, -Math.PI / 2, true); x.fill();
      const t = guarda(new THREE.CanvasTexture(c));
      t.encoding = THREE.sRGBEncoding;
      const s = new THREE.Sprite(guarda(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })));
      s.layers.set(1);
      s.renderOrder = -8;
      cena.add(s);
      return s;
    })();

    /* ---------- água com espelho ---------- */
    const camEspelho = new THREE.PerspectiveCamera();
    const espelho = guarda(new THREE.WebGLRenderTarget(256, 256, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false }));
    espelho.texture.encoding = THREE.sRGBEncoding;
    const uAgua = {
      uReflexo: { value: espelho.texture }, uMatriz: { value: new THREE.Matrix4() }, uT: { value: 0 }, uOnda: { value: 1 },
      uFundo: { value: cor('#0b5561') }, uRaso: { value: cor('#27a19c') }, uCam: { value: new THREE.Vector3() },
      uLua: { value: new THREE.Vector3(-0.55, 0.62, -0.56).normalize() }, uClarao: uCeu.uClarao,
    };
    const agua = (function () {
      const aneis = [0, 0.25, 0.48, 0.66, 0.8, 0.9, 0.96, 1.004];
      const N = 96;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * VOLTA;
        const r = traco.beira(a);
        aneis.forEach((f, j) => {
          pos.push(Math.sin(a) * r * f, 0, Math.cos(a) * r * f);
          uv.push(f, r * (1 - f));
          if (i < N && j < aneis.length - 1) {
            const k = i * aneis.length + j;
            const w = aneis.length;
            idx.push(k, k + 1, k + w + 1, k, k + w + 1, k + w);
          }
        });
      }
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = guarda(new THREE.ShaderMaterial({
        uniforms: uAgua,
        vertexShader: [
          'uniform mat4 uMatriz; varying vec4 vR; varying vec3 vP; varying float vBeira;',
          'void main(){ vP = position; vBeira = uv.y; vR = uMatriz * vec4(position, 1.0);',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'].join('\n'),
        fragmentShader: [
          'uniform sampler2D uReflexo; uniform vec3 uFundo, uRaso, uCam, uLua, uClarao; uniform float uT, uOnda;',
          'varying vec4 vR; varying vec3 vP; varying float vBeira;',
          'vec2 ondas(vec2 p){',
          '  float a = p.x * 1.9 + sin(p.y * 1.3 + uT * 0.6) * 1.4 + uT * 0.9;',
          '  float b = p.y * 3.4 + sin(p.x * 1.7 - uT * 0.5) * 1.2 - uT * 1.25;',
          '  float c = (p.x + p.y) * 5.3 + sin(p.x * 2.9) + uT * 1.7;',
          '  float d = (p.y * 1.25 - p.x * 0.7) * 8.7 + sin(p.y * 2.3 + uT * 0.4) * 1.5 - uT * 2.1;',
          '  return vec2(cos(a) * 0.40 + cos(c) * 0.24 - cos(d) * 0.10, cos(b) * 0.55 + cos(c) * 0.24 + cos(d) * 0.18);',
          '}',
          'vec3 linear3(vec3 c){ return pow(c, vec3(2.2)); }',
          'void main(){',
          '  vec2 o = ondas(vP.xz) * uOnda;',
          '  vec2 uvR = vR.xy / vR.w;',
          '  vec2 desvio = o * vec2(0.010, 0.017);',
          '  vec3 r = vec3(0.0);',
          '  r += linear3(texture2D(uReflexo, uvR + desvio).rgb) * 0.34;',
          '  r += linear3(texture2D(uReflexo, uvR + desvio * 1.7 + vec2(0.0, 0.014)).rgb) * 0.26;',
          '  r += linear3(texture2D(uReflexo, uvR + desvio * 0.6 - vec2(0.0, 0.016)).rgb) * 0.22;',
          '  r += linear3(texture2D(uReflexo, uvR + desvio * 2.3 + vec2(0.0, 0.034)).rgb) * 0.18;',
          '  vec3 olho = normalize(uCam - vP);',
          '  vec3 n = normalize(vec3(-o.x * 0.09, 1.0, -o.y * 0.09));',
          '  float f = 0.46 + 0.54 * pow(clamp(1.0 - dot(n, olho), 0.0, 1.0), 2.4);',
          '  r += r * r * 2.6;', // as luzes acesas marcam mais que o resto
          '  float raso = 1.0 - smoothstep(0.0, 1.5, vBeira);',
          '  vec3 corpo = mix(uFundo, uRaso, raso * 0.75 + 0.10 * (o.y * 0.5 + 0.5));',
          '  vec3 c = corpo * (1.0 - f * 0.55) + r * f * 1.25;',
          '  float brilho = pow(max(dot(reflect(-olho, n), uLua), 0.0), 150.0);',
          '  c += vec3(0.75, 0.92, 1.0) * brilho * 0.4;',
          '  c += vec3(0.55, 0.85, 0.85) * smoothstep(0.80, 1.05, o.y * 0.62 + o.x * 0.5) * 0.10;',
          '  c += vec3(0.8, 0.95, 0.9) * (1.0 - smoothstep(0.03, 0.13, vBeira + o.x * 0.03)) * 0.22;',
          '  c += uClarao * 0.6;',
          '  gl_FragColor = vec4(c, 1.0);',
          '  #include <encodings_fragment>',
          '}'].join('\n'),
      }));
      const malha = new THREE.Mesh(g, m);
      malha.layers.set(1);
      malha.position.y = 0.015;
      cena.add(malha);
      return malha;
    })();

    /* ---------- números, "?" e a placa de Saída ---------- */
    const novaTela = (l, a) => { const c = doc.createElement('canvas'); c.width = l; c.height = a; return c; };
    const LETRA = 'system-ui, -apple-system, "SF Pro Display", Inter, "Segoe UI", Roboto, Arial, sans-serif';
    const textura = (c) => {
      const t = guarda(new THREE.CanvasTexture(c));
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      return t;
    };
    const rotulos = [];
    const atlas = novaTela(1024, 1024);
    (function () {
      const x = atlas.getContext('2d');
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineJoin = 'round';
      const CEL = 128;
      let n = 0;
      const escreve = (txt, tam, dy, tinta, contorno, esp, cx, cy) => {
        x.font = '800 ' + tam + 'px ' + LETRA;
        x.lineWidth = esp;
        x.strokeStyle = contorno;
        x.strokeText(txt, cx, cy + dy);
        x.fillStyle = tinta;
        x.fillText(txt, cx, cy + dy);
      };
      traco.lista.forEach((c, i) => {
        if (i === 0 || i === traco.casas) return;
        const q = ehInterroga.has(i);
        if (!q && i % 5) return;
        const cx = (n % 8) * CEL + CEL / 2;
        const cy = Math.floor(n / 8) * CEL + CEL / 2;
        const tom = tomDaCasa(i);
        if (q) {
          const comNumero = i % 5 === 0;
          escreve('?', comNumero ? 84 : 108, comNumero ? -20 : 4, '#ffffff', '#8a3a00', 16, cx, cy);
          if (comNumero) escreve(String(i), 46, 38, '#ffffff', '#8a3a00', 12, cx, cy);
        } else {
          const tam = i > 99 ? 66 : 84;
          if (tom === 'branco') escreve(String(i), tam, 4, '#12343c', '#f6f2e6', 16, cx, cy);
          else escreve(String(i), tam, 4, '#ffffff', '#43211f', 16, cx, cy);
        }
        rotulos.push({ x: c.x, y: c.topo, z: c.z, tam: 0.92 * Math.min(c.larg, c.compr * 1.04), minimo: q ? 17 : 21, larg: 1, u: [(n % 8) / 8, 1 - Math.floor(n / 8) / 8 - 1 / 8, (n % 8) / 8 + 1 / 8, 1 - Math.floor(n / 8) / 8] });
        n++;
      });
      // placa da saída: as duas últimas linhas do atlas
      x.fillStyle = '#ff8a1c';
      const px = 16, py = 1024 - 150, pl = 420, pa = 134, raioP = 34;
      x.beginPath();
      x.moveTo(px + raioP, py);
      x.arcTo(px + pl, py, px + pl, py + pa, raioP);
      x.arcTo(px + pl, py + pa, px, py + pa, raioP);
      x.arcTo(px, py + pa, px, py, raioP);
      x.arcTo(px, py, px + pl, py, raioP);
      x.closePath();
      x.fill();
      x.lineWidth = 9;
      x.strokeStyle = '#fff6e2';
      x.stroke();
      x.font = '800 92px ' + LETRA;
      x.fillStyle = '#ffffff';
      x.fillText('Saída', px + pl / 2, py + pa / 2 + 6);
      const c0 = traco.naTrilha(-traco.SAIDA * 0.5, traco.larg / 2 + 0.36);
      rotulos.push({ placa: true, x: c0.x, y: c0.y + 0.95, z: c0.z, tam: 0.62, minimo: 19, larg: 436 / 150, u: [8 / 1024, 1 - (py + pa + 8) / 1024, (px + pl + 8) / 1024, 1 - (py - 8) / 1024] });
    })();
    const geoRotulos = guarda(new THREE.BufferGeometry());
    (function () {
      const n = rotulos.length;
      const uv = [], idx = [];
      rotulos.forEach((r, i) => {
        const [a, b, c, d] = r.u;
        uv.push(a, b, c, b, c, d, a, d);
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      });
      const p = new THREE.BufferAttribute(new Float32Array(n * 12), 3);
      p.setUsage(THREE.DynamicDrawUsage);
      geoRotulos.setAttribute('position', p);
      geoRotulos.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geoRotulos.setIndex(idx);
    })();
    const malhaRotulos = new THREE.Mesh(geoRotulos, guarda(new THREE.MeshBasicMaterial({
      map: textura(atlas), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    })));
    malhaRotulos.layers.set(1);
    malhaRotulos.frustumCulled = false;
    malhaRotulos.renderOrder = 2;
    cena.add(malhaRotulos);
    /** Os números ficam sempre de pé para quem olha, e crescem de longe para não sumir. */
    const ajeitaRotulos = () => {
      const P = geoRotulos.attributes.position.array;
      const e = camera.matrixWorld.elements;
      const dx = Math.hypot(e[0], e[2]) || 1;
      const rx = e[0] / dx, rz = e[2] / dx; // direita da câmera, no chão
      const fx = rz, fz = -rx; // para longe da câmera
      const porPx = (2 * Math.tan((camera.fov * Math.PI) / 360)) / alturaTela;
      rotulos.forEach((r, i) => {
        const d = Math.hypot(e[12] - r.x, e[13] - r.y, e[14] - r.z);
        const lado = Math.max(r.tam, r.minimo * porPx * d);
        const cresceu = limita(lado / r.tam - 0.7, 0, 1);
        const inclina = r.placa ? 1.15 : mistura(0.12, 0.72, cresceu);
        const ci = Math.cos(inclina), si = Math.sin(inclina);
        const m = lado / 2, w = m * r.larg;
        const y0 = r.y + (r.placa ? 0 : 0.02 + m * si * 0.8);
        const k = i * 12;
        [[-w, -m], [w, -m], [w, m], [-w, m]].forEach(([u, v], j) => {
          P[k + j * 3] = r.x + rx * u + fx * v * ci;
          P[k + j * 3 + 1] = y0 + v * si;
          P[k + j * 3 + 2] = r.z + rz * u + fz * v * ci;
        });
      });
      geoRotulos.attributes.position.needsUpdate = true;
    };
    // letreiro LAGO
    (function () {
      const c = novaTela(1024, 512); // usa só os 320 de cima
      const x = c.getContext('2d');
      const DIG = { O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'], A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'] };
      const passo = 39;
      const pontos = [];
      'LAGO'.split('').forEach((d, k) => DIG[d].forEach((lin, j) => lin.split('').forEach((v, i) => {
        if (v === '1') pontos.push([76 + (k * 6.05 + i) * passo, 42 + j * passo]);
      })));
      // traço claro por baixo, para o número se ler de longe; lâmpadas por cima
      x.lineCap = 'round';
      const liga = () => pontos.forEach((p, i) => pontos.forEach((q, j) => {
        if (j > i && Math.hypot(p[0] - q[0], p[1] - q[1]) < passo * 1.5) { x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); }
      }));
      // fundo escuro em volta, para o número não se perder entre as janelas da cidade
      x.strokeStyle = 'rgba(48,20,4,0.82)';
      x.lineWidth = 74;
      liga();
      x.strokeStyle = '#e27a16';
      x.lineWidth = 50;
      liga();
      x.strokeStyle = '#ffc25a';
      x.lineWidth = 30;
      liga();
      pontos.forEach(([a, b]) => { x.fillStyle = '#fff6da'; x.beginPath(); x.arc(a, b, 13, 0, VOLTA); x.fill(); });
      const P = PORTICO;
      const l = 3.5;
      const letreiro = new THREE.PlaneGeometry(l, (l * 320) / 1024);
      const uv = letreiro.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (1 - uv.getY(i)) * (320 / 512));
      const malha = new THREE.Mesh(guarda(letreiro), guarda(new THREE.MeshBasicMaterial({ map: textura(c), transparent: true, fog: false, depthWrite: false })));
      malha.position.set(P.x, P.y + P.alto + 0.36 + 0.56, P.z + 0.02);
      malha.renderOrder = 4;
      cena.add(malha);
      brilhos.length = 0;
    })();

    /* ---------- peões ---------- */
    const nEq = jogo.equipes.length;
    const matPeao = guarda(new THREE.MeshPhongMaterial({ shininess: 70, specular: 0x8a8a8a }));
    // um pouco de luz própria, para a cor da equipe não sumir na noite
    matPeao.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.34;');
    };
    const perfilPeao = [[0, 0], [0.32, 0], [0.335, 0.05], [0.31, 0.11], [0.235, 0.16], [0.2, 0.22], [0.15, 0.36], [0.122, 0.52], [0.118, 0.6], [0.14, 0.66], [0.19, 0.74], [0.218, 0.84], [0.205, 0.95], [0.15, 1.04], [0.08, 1.08], [0, 1.09]].map((p) => new THREE.Vector2(p[0], p[1]));
    const corpos = new THREE.InstancedMesh(guarda(new THREE.LatheGeometry(perfilPeao, 20)), matPeao, nEq);
    const aneisGeo = (function () {
      const o = new Obra(THREE);
      const t1 = new THREE.TorusGeometry(0.15, 0.042, 6, 16); t1.rotateX(Math.PI / 2);
      const t2 = new THREE.TorusGeometry(0.315, 0.034, 5, 20); t2.rotateX(Math.PI / 2);
      o.geo(t1, onde(0, 0.62, 0), COR.branco);
      o.geo(t2, onde(0, 0.045, 0), COR.branco);
      return guarda(o.pronta());
    })();
    const matAnel = guarda(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x303030 }));
    const aneis = new THREE.InstancedMesh(aneisGeo, matAnel, nEq);
    const ehClara = (hex) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.6; };
    jogo.equipes.forEach((e, i) => {
      corpos.setColorAt(i, cor(e.cor));
      aneis.setColorAt(i, ehClara(e.cor) ? cor('#17454f') : new THREE.Color(1, 1, 1)); // contraste sobre casa branca
    });
    aneis.layers.set(1);
    const fumaca = novaTela(64, 64);
    (function () {
      const x = fumaca.getContext('2d');
      const g = x.createRadialGradient(32, 32, 4, 32, 32, 31);
      g.addColorStop(0, 'rgba(6,16,20,0.75)');
      g.addColorStop(0.6, 'rgba(6,16,20,0.45)');
      g.addColorStop(1, 'rgba(6,16,20,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
    })();
    const geoSombra = guarda(new THREE.PlaneGeometry(1, 1));
    geoSombra.rotateX(-Math.PI / 2);
    const sombras = new THREE.InstancedMesh(geoSombra, guarda(new THREE.MeshBasicMaterial({ map: textura(fumaca), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 })), nEq);
    sombras.renderOrder = 3;
    sombras.layers.set(1);
    [corpos, aneis, sombras].forEach((m) => { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cena.add(m); guarda(m); });

    // símbolo de cada equipe, na cabeça do peão, sempre virado para quem olha
    const atlasS = novaTela(1024, 128);
    (function () {
      const x = atlasS.getContext('2d');
      jogo.equipes.forEach((e, i) => {
        x.fillStyle = ehClara(e.cor) ? 'rgba(18,40,48,0.95)' : '#ffffff';
        desenhaSimbolo(x, e.simbolo, (i % 16) * 64 + 32, 32, 24);
      });
    })();
    const geoSimb = guarda(new THREE.BufferGeometry());
    (function () {
      const uv = [], idx = [];
      for (let i = 0; i < nEq; i++) {
        const a = (i % 16) / 16, c = a + 1 / 16;
        uv.push(a, 0.5, c, 0.5, c, 1, a, 1);
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      }
      const p = new THREE.BufferAttribute(new Float32Array(nEq * 12), 3);
      p.setUsage(THREE.DynamicDrawUsage);
      geoSimb.setAttribute('position', p);
      geoSimb.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geoSimb.setIndex(idx);
    })();
    const simb = new THREE.Mesh(geoSimb, guarda(new THREE.MeshBasicMaterial({ map: textura(atlasS), transparent: true, depthWrite: false, fog: false })));
    simb.frustumCulled = false;
    simb.renderOrder = 6;
    simb.layers.set(1);
    cena.add(simb);

    // anel e coluna de luz do peão da vez
    const foco = (function () {
      const pos = [], cr = [], idx = [];
      const N = 40;
      const c1 = cor('#ffd27a'), zero = new THREE.Color(0, 0, 0);
      const faixa = (pares, vira) => {
        const b = pos.length / 3;
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * VOLTA;
          pares.forEach(([r, y, c]) => { pos.push(Math.cos(a) * r, y, Math.sin(a) * r); cr.push(c.r, c.g, c.b); });
          if (i < N) for (let j = 0; j < pares.length - 1; j++) {
            const k = b + i * pares.length + j;
            const w = pares.length;
            if (vira) idx.push(k, k + w + 1, k + 1, k, k + w, k + w + 1);
            else idx.push(k, k + 1, k + w + 1, k, k + w + 1, k + w);
          }
        }
      };
      // só as faces de trás: a coluna de luz passa por trás do peão e não lava a cor dele
      faixa([[0.36, 0.02, zero], [0.46, 0.02, vezes(c1, 0.8)], [0.54, 0.02, vezes(c1, 0.8)], [0.95, 0.02, zero]], false);
      faixa([[0.5, 0.02, vezes(c1, 0.16)], [0.54, 1.3, zero]], false);
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cr, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, guarda(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 })));
      m.renderOrder = 4;
      m.layers.set(1);
      m.visible = false;
      cena.add(m);
      // aro sólido, que aparece também sobre casa branca
      const ga = guarda(new THREE.RingGeometry(0.43, 0.53, 40));
      ga.rotateX(-Math.PI / 2);
      const aro = new THREE.Mesh(ga, guarda(new THREE.MeshBasicMaterial({ color: cor('#ffab1f'), fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 })));
      aro.position.y = 0.012;
      aro.layers.set(1);
      m.add(aro);
      return m;
    })();

    const poePeoes = (t) => {
      const M = m4;
      const k = traco.tamanhoPeao;
      const e = camera.matrixWorld.elements;
      const S = geoSimb.attributes.position.array;
      const longe = suave(15, 26, atual.dist);
      jogo.peoes.forEach((p, i) => {
        const esc = p.esc * k * (1 + 0.32 * longe * suave(0.7, 0.9, p.esc)); // de longe, quem está só cresce um pouco
        const larg = esc * (1 + (1 - p.estica) * 0.55);
        M.makeScale(larg, esc * p.estica, larg);
        M.setPosition(p.x, p.y, p.z);
        corpos.setMatrixAt(i, M);
        aneis.setMatrixAt(i, M);
        const alto = Math.max(0, p.y - p.chao);
        const s = esc * (0.95 - Math.min(0.35, alto * 0.3));
        M.makeScale(s, 1, s);
        M.setPosition(p.x, p.chao + 0.012, p.z);
        sombras.setMatrixAt(i, M);
        // o símbolo fica no meio da cabeça, puxado para a câmera
        const cy = p.y + 0.86 * esc * p.estica;
        let dx = e[12] - p.x, dy = e[13] - cy, dz = e[14] - p.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        const f = (0.285 * larg) / d;
        dx *= f; dy *= f; dz *= f;
        const m = 0.175 * larg;
        [[-m, -m], [m, -m], [m, m], [-m, m]].forEach(([u, v], j) => {
          S[i * 12 + j * 3] = p.x + dx + e[0] * u + e[4] * v;
          S[i * 12 + j * 3 + 1] = cy + dy + e[1] * u + e[5] * v;
          S[i * 12 + j * 3 + 2] = p.z + dz + e[2] * u + e[6] * v;
        });
      });
      geoSimb.attributes.position.needsUpdate = true;
      corpos.instanceMatrix.needsUpdate = aneis.instanceMatrix.needsUpdate = sombras.instanceMatrix.needsUpdate = true;
      const vez = jogo.vez === null ? null : jogo.peoes[jogo.vez];
      foco.visible = !!vez;
      if (vez) {
        const q = vez.esc * k * (1 + 0.05 * Math.sin(t * 3.2));
        foco.position.set(vez.x, vez.chao + 0.02, vez.z);
        foco.scale.set(q, vez.esc * k, q);
      }
    };

    /* ---------- fogos: um só conjunto de pontos, calculado na placa de vídeo ---------- */
    const FOGOS = 5200;
    const fogos = (function () {
      const g = guarda(new THREE.BufferGeometry());
      const atributo = (n) => { const a = new THREE.BufferAttribute(new Float32Array(FOGOS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
      const A = { position: atributo(3), vel: atributo(3), cor: atributo(3), tempo: atributo(4) };
      Object.keys(A).forEach((k) => g.setAttribute(k, A[k]));
      for (let i = 0; i < FOGOS; i++) A.tempo.array[i * 4] = -1e4;
      const u = { uT: { value: 0 }, uEsc: uPontos.uEsc, uDpr: uPontos.uDpr };
      const m = guarda(new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        // tempo = (nascimento, duração, tamanho, peso)
        vertexShader: [
          'attribute vec3 vel, cor; attribute vec4 tempo; uniform float uT, uEsc, uDpr; varying vec3 vC;',
          'void main(){',
          '  float t = uT - tempo.x;',
          '  if (t < 0.0 || t > tempo.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec3(0.0); return; }',
          '  float K = 1.9;',
          '  vec3 p = position + vel * (1.0 - exp(-K * t)) / K;',
          '  p.y -= tempo.w * t * t * 0.5;',
          '  vec4 mv = viewMatrix * vec4(p, 1.0);',
          '  float vida = t / tempo.y;',
          '  float apaga = pow(max(1.0 - vida, 0.0), 1.25);',
          '  float cintila = mix(1.0, 0.55 + 0.75 * sin(uT * 31.0 + position.x * 13.0 + vel.x * 57.0 + vel.y * 91.0), smoothstep(0.55, 0.9, vida));',
          '  vC = cor * apaga * max(cintila, 0.0) * (1.0 + 0.9 * exp(-t * 7.0));',
          '  gl_PointSize = clamp(tempo.z * uEsc / max(0.1, -mv.z) * (0.65 + 0.35 * apaga), 2.0 * uDpr, 90.0);',
          '  gl_Position = projectionMatrix * mv;',
          '}'].join('\n'),
        fragmentShader: [
          'varying vec3 vC;',
          'void main(){',
          '  float d = length(gl_PointCoord - 0.5) * 2.0;',
          '  float f = max(0.0, 1.0 - d);',
          '  gl_FragColor = vec4(vC * (f * f * 0.8 + 0.85 * (1.0 - smoothstep(0.0, 0.5, d))), 1.0);',
          '  #include <encodings_fragment>',
          '}'].join('\n'),
      }));
      const malha = new THREE.Points(g, m);
      malha.frustumCulled = false;
      malha.renderOrder = 8;
      malha.visible = false;
      cena.add(malha);

      let livreEm = 0;
      const vivos = []; // para o clarão na água e no parque
      const poe = (p, v, c, nasce, dura, tam, peso) => {
        const i = livreEm;
        livreEm = (livreEm + 1) % FOGOS;
        A.position.array.set(p, i * 3);
        A.vel.array.set(v, i * 3);
        A.cor.array.set(c, i * 3);
        A.tempo.array.set([nasce, dura, tam, peso], i * 4);
      };
      const estoura = (f) => {
        const s = sorteador(f.semente);
        const c1 = cor(f.cor), c2 = cor(f.cor2);
        const o = [f.x, f.y, f.z];
        // risco da subida
        const base = [f.x * 0.55, 1.5, f.z + 1.5];
        const sobe = 0.85;
        const kv = 1.9 / (1 - Math.exp(-1.9 * sobe));
        for (let k = 0; k < 16; k++) {
          const q = 1 - k / 16;
          poe(base, [(o[0] - base[0]) * kv, (o[1] - base[1]) * kv, (o[2] - base[2]) * kv], [1.0 * q, 0.72 * q, 0.38 * q], f.t - sobe + k * 0.022, sobe, 0.2 * q + 0.05, 0);
        }
        const tipo = f.tipo;
        const n = tipo === 'aro' ? 46 : tipo === 'palmeira' ? 22 : tipo === 'salgueiro' ? 58 : 74;
        const rep = tipo === 'palmeira' ? 9 : tipo === 'salgueiro' ? 7 : 4;
        const dura = tipo === 'salgueiro' ? 2.9 : tipo === 'palmeira' ? 2.3 : 1.9;
        const V = f.raio * 1.95;
        const peso = tipo === 'salgueiro' ? 1.15 : tipo === 'palmeira' ? 1.1 : 0.72;
        const giro = [s() * 3, s() * 0.9 + 0.3];
        for (let i = 0; i < n; i++) {
          let x, y, z, vel = V * (0.9 + s() * 0.2);
          if (tipo === 'aro') {
            const a = (i / n) * VOLTA;
            x = Math.cos(a); y = Math.sin(a) * Math.sin(giro[1]); z = Math.sin(a) * Math.cos(giro[1]);
            const c = Math.cos(giro[0] * 0.3), d = Math.sin(giro[0] * 0.3);
            [x, y] = [x * c - y * d, x * d + y * c];
            vel = V * 1.05;
          } else {
            y = 1 - ((i + 0.5) / n) * 2;
            const r = Math.sqrt(1 - y * y);
            const a = i * 2.39996 + giro[0];
            x = Math.cos(a) * r; z = Math.sin(a) * r;
            if (tipo === 'peonia' && i % 3 === 0) vel *= 0.55; // miolo de outra cor
            if (tipo === 'palmeira') y = y * 0.6 + 0.35;
          }
          const c = tipo === 'peonia' && i % 3 === 0 ? c2 : tipo === 'salgueiro' ? cor('#ffc46a') : c1;
          for (let k = 0; k < rep; k++) {
            const q = Math.pow(1 - k / rep, 1.4);
            poe(o, [x * vel, y * vel, z * vel], [c.r * q * 1.25, c.g * q * 1.25, c.b * q * 1.25], f.t + k * 0.045, dura - k * 0.04, 0.3 * (0.55 + 0.45 * q), peso);
          }
        }
        // o miolo claro do estouro
        poe(o, [0, 0, 0], [0.55 + c1.r * 0.5, 0.45 + c1.g * 0.5, 0.35 + c1.b * 0.5], f.t, 0.26, 2.1, 0);
        vivos.push({ t: f.t, c: tipo === 'salgueiro' ? cor('#ffc46a') : c1, x: f.x });
        if (vivos.length > 14) vivos.shift();
        Object.keys(A).forEach((k) => { A[k].needsUpdate = true; });
      };
      return {
        malha, u, estoura,
        clarao(t, alvo) {
          alvo.setRGB(0, 0, 0);
          let tudo = 0;
          vivos.forEach((v) => {
            const d = t - v.t;
            if (d < 0 || d > 1.6) return;
            const q = Math.exp(-d * 3.4) * Math.min(1, d * 22);
            alvo.r += v.c.r * q; alvo.g += v.c.g * q; alvo.b += v.c.b * q;
            tudo += q;
          });
          return tudo;
        },
        limpa() {
          for (let i = 0; i < FOGOS; i++) A.tempo.array[i * 4] = -1e4;
          A.tempo.needsUpdate = true;
          vivos.length = 0;
          malha.visible = false;
        },
      };
    })();

    /* ---------- câmera ---------- */
    let larguraTela = 390;
    let alturaTela = 420;
    let pontoPx = 1;
    let sujo = true;
    const atual = { x: 0, y: 0, z: 0, az: 0, el: 0.7, dist: 30 };
    const meta = { x: 0, y: 0, z: 0, az: 0, el: 0.7, dist: 30 };
    let geral = null;
    let visaoFesta = null;
    let modoCam = 'geral'; // geral | peao | festa
    let maoDoJogador = false;
    const aplicaCam = (c) => {
      const ce = Math.cos(c.el), se = Math.sin(c.el);
      camera.position.set(c.x + Math.sin(c.az) * ce * c.dist, c.y + se * c.dist, c.z + Math.cos(c.az) * ce * c.dist);
      camera.up.set(0, 1, 0);
      camera.lookAt(c.x, c.y, c.z);
      camera.updateMatrixWorld();
    };
    /** Acha a distância e o alvo que põem todos os pontos dentro da caixa (-1..1) da tela. */
    const enquadra = (pontos, az, el, alvoY, caixaTela, folgaEmbaixo) => {
      const c = { x: 0, y: alvoY, z: -1, az, el, dist: 32 };
      const v = new THREE.Vector3();
      const [xe, xd, yb, yt] = caixaTela;
      const tg = Math.tan((camera.fov * Math.PI) / 360);
      for (let k = 0; k < 24; k++) {
        aplicaCam(c);
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        pontos.forEach((p) => {
          v.set(p[0], p[1], p[2]).project(camera);
          x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
        });
        const f = Math.max((x1 - x0) / (xd - xe), (y1 - y0) / (yt - yb));
        const alt = (y1 - y0) / f;
        const meioY = yb + alt / 2 + Math.max(0, yt - yb - alt) * folgaEmbaixo;
        const dx = (x0 + x1) / 2 - (xe + xd) / 2;
        const dy = (y0 + y1) / 2 - meioY;
        const ux = dx * c.dist * tg * camera.aspect * 0.9;
        const uz = (-dy * c.dist * tg * 0.8) / Math.max(0.35, Math.sin(el));
        c.x += Math.cos(az) * ux + Math.sin(az) * uz;
        c.z += -Math.sin(az) * ux + Math.cos(az) * uz;
        c.dist *= mistura(1, f, 0.85);
      }
      return c;
    };
    const recalculaVisoes = () => {
      const asp = larguraTela / alturaTela;
      camera.aspect = asp;
      const tgBase = Math.tan((19 * Math.PI) / 180);
      camera.fov = asp >= 0.93 ? 38 : Math.min(58, (Math.atan((tgBase * 0.93) / asp) * 360) / Math.PI);
      camera.updateProjectionMatrix();
      const pts = [];
      traco.lista.forEach((c) => { [-1, 1].forEach((l) => pts.push([c.x + c.nx * c.larg * 0.55 * l, c.topo, c.z + c.nz * c.larg * 0.55 * l])); });
      const s0 = traco.naTrilha(-traco.SAIDA - 0.3, 0);
      pts.push([s0.x - 0.5, s0.y, s0.z + traco.larg / 2]);
      pts.push([PORTICO.x, PORTICO.y + PORTICO.alto + 1.35, PORTICO.z]);
      pts.push([MON.x, MON.topo, MON.z]); // o Cristo inteiro, com um pouco de céu em cima
      const el = asp > 1.15 ? 0.53 : mistura(0.7, 0.54, suave(0.6, 0.95, asp));
      geral = enquadra(pts, 0.0, el, 0.6, [-0.955, 0.955, -0.945, 0.935], 0.12);
      const F = [[-7.4, 11.4, -11], [7.4, 11.4, -11], [PORTICO.x, PORTICO.y, PORTICO.z], [0, 0, traco.raioZ * 0.86], [-traco.raioX * 0.6, 0, traco.raioZ * 0.3], [traco.raioX * 0.6, 0, traco.raioZ * 0.3], [MON.x, MON.topo, MON.z]];
      visaoFesta = enquadra(F, 0.1, 0.345, 3.4, [-0.92, 0.92, -0.93, 0.9], 0.3);
      const e = espelho;
      const l = Math.round(Math.min(560, larguraTela * pontoPx * 0.62));
      e.setSize(l, Math.round(l / asp));
    };
    const miraPeao = (i) => {
      const p = jogo.peoes[i];
      meta.x = p.x * 0.88;
      meta.z = p.z - 0.6 - 0.13 * Math.max(0, p.z); // o peão da frente fica mais baixo no quadro, com o lago atrás
      meta.y = p.chao + 0.35;
      // na chegada a câmera recua e sobe: o peão no pódio, o 2027 e o Cristo por cima
      const q = suave(4.6, 0.6, Math.hypot(p.x - fim.x, p.z - fim.z));
      meta.x = mistura(meta.x, fim.x + 0.3, q);
      meta.y += 3.2 * q;
      meta.z = mistura(meta.z, fim.z - 2.2, q);
      if (maoDoJogador) return;
      meta.az = mistura(limita(p.x / 9, -1, 1) * 0.42, -0.07, q);
      meta.el = mistura(mistura(0.66, 0.46, limita((p.chao - 0.6) / 3.2, 0, 1)), 0.33, q); // no alto do mirante aparece o céu
      meta.dist = mistura(mistura(9.6, 12.4, suave(0.58, 0.95, p.alvo.esc)), 16.4, q);
    };
    const copia = (de, para) => { ['x', 'y', 'z', 'az', 'el', 'dist'].forEach((k) => { para[k] = de[k]; }); };
    const segue = (dt) => {
      if (modoCam === 'peao' && jogo.vez !== null) miraPeao(jogo.vez);
      let longe = 0;
      const f = 1 - Math.exp(-dt * (modoCam === 'festa' ? 2.1 : 4.6));
      ['x', 'y', 'z', 'az', 'el', 'dist'].forEach((k) => {
        const d = meta[k] - atual[k];
        const eps = k === 'az' || k === 'el' ? 0.0006 : 0.006;
        if (Math.abs(d) < eps) atual[k] = meta[k];
        else { atual[k] += d * f; longe = 1; }
      });
      return longe === 1;
    };

    /* ---------- desenho ---------- */
    let tAgua = 0;
    let ultimaAtividade = -1e9;
    let ultimoQuadro = 0;
    let contaEspelho = 0;
    let festa = null; // {t0, roteiro, i}
    let acende = 0; // 0 = noite comum, 1 = festa: o Cristo clareia devagar, nunca pisca
    let acendeAlvo = 0;
    const poeBrilho = (v) => { acende = v; uMon.value = mistura(0.3, 0.62, v); };
    poeBrilho(0);
    /** Os estouros ficam atrás do Cristo e dos lados dele: nunca na frente, nunca saindo dele. */
    const emVoltaDoCristo = (f) => {
      const x = f.x * 1.3;
      const d = x - MON.x;
      return Object.assign({}, f, { x: d > -4.6 && d < 3.7 ? MON.x + (d < 0 ? -4.6 : 3.7) : x, y: f.y * 1.12 + 0.6, z: Math.min(f.z, -9) - 10, raio: f.raio * 1.2 });
    };
    let mediaQuadro = 16;
    let quadrosMedidos = 0;
    const OCIOSO = 45000; // depois disso a água para, até alguém mexer

    const escalaPontos = (alturaPx, dpr) => {
      uPontos.uEsc.value = alturaPx * 0.5 * camera.projectionMatrix.elements[5];
      uPontos.uDpr.value = dpr;
    };
    const horizonte = () => {
      const dy = 3.1 - camera.position.y;
      const dz = camera.position.z + 24.5;
      uCeu.uHoriz.value = dy / Math.hypot(dy, dz) - 0.005;
    };
    const desenhaEspelho = () => {
      const p = camera.position;
      camEspelho.position.set(p.x, -p.y, p.z);
      camEspelho.up.set(0, -1, 0);
      camEspelho.lookAt(atual.x, -atual.y, atual.z);
      camEspelho.near = camera.near;
      camEspelho.far = camera.far;
      camEspelho.projectionMatrix.copy(camera.projectionMatrix);
      camEspelho.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      camEspelho.updateMatrixWorld();
      uAgua.uMatriz.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(camEspelho.projectionMatrix).multiply(camEspelho.matrixWorldInverse);
      ceu.position.copy(camEspelho.position);
      uCeu.uHoriz.value = 0.04;
      escalaPontos(espelho.height, 0.8);
      renderer.setRenderTarget(espelho);
      renderer.clear();
      renderer.render(cena, camEspelho);
      renderer.setRenderTarget(null);
    };
    const pinta = (comEspelho) => {
      renderer.info.reset();
      aplicaCam(atual);
      ajeitaRotulos();
      poePeoes(tAgua);
      uAgua.uT.value = tAgua;
      uAgua.uCam.value.copy(camera.position);
      uPontos.uT.value = tAgua;
      if (comEspelho) desenhaEspelho();
      ceu.position.copy(camera.position);
      estrelas.position.copy(camera.position);
      horizonte();
      // a lua acompanha a linha dos morros, à esquerda do pórtico
      meiaLua.position.set(camera.position.x - 15, camera.position.y + 84 * (uCeu.uHoriz.value + limita((Math.sin((camera.fov * Math.PI) / 360 - atual.el) - uCeu.uHoriz.value) * 0.62, 0.05, 0.17)), camera.position.z - 80);
      meiaLua.scale.setScalar(8);
      escalaPontos(alturaTela * pontoPx, pontoPx);
      renderer.render(cena, camera);
    };
    /** Se o aparelho não dá conta, baixa a nitidez em degraus em vez de engasgar. */
    const medeRitmo = (ms) => {
      if (ms <= 0 || ms > 120) return;
      mediaQuadro = mistura(mediaQuadro, ms, 0.06);
      quadrosMedidos++;
      if (quadrosMedidos > 45 && mediaQuadro > 38 && pontoPx > 1.25) { // 33 ms é o modo de economia do iPhone: não conta
        pontoPx = Math.max(1.25, pontoPx - 0.35);
        renderer.setPixelRatio(pontoPx);
        renderer.setSize(larguraTela, alturaTela, false);
        quadrosMedidos = 0;
        mediaQuadro = 16;
      }
    };

    const vista = {
      tipo: '3d',
      info: () => ({ chamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, pontos: renderer.info.render.points, geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures, nitidez: pontoPx }),
      redimensiona(l, a, dpr) {
        larguraTela = l;
        alturaTela = a;
        pontoPx = limita(dpr || 1, 1, 2);
        renderer.setPixelRatio(pontoPx);
        renderer.setSize(l, a, false);
        const primeira = !geral;
        recalculaVisoes();
        if (primeira || modoCam === 'geral') { copia(geral, meta); if (primeira) copia(geral, atual); }
        if (modoCam === 'festa') copia(visaoFesta, meta);
        sujo = true;
      },
      acorda(agora) { ultimaAtividade = agora; sujo = true; },
      foca(i, jaEstava) {
        maoDoJogador = jaEstava ? maoDoJogador : false;
        if (i === null) { modoCam = 'geral'; copia(geral, meta); } else { modoCam = 'peao'; miraPeao(i); }
        if (jogo.quieto) copia(meta, atual);
        sujo = true;
      },
      festa(agora, roteiro) {
        modoCam = 'festa';
        maoDoJogador = false;
        copia(visaoFesta, meta);
        fogos.limpa();
        fogos.malha.visible = true;
        festa = { t0: agora, roteiro, i: 0 };
        acendeAlvo = 1;
        if (jogo.quieto) {
          // um quadro parado e bonito: vários estouros em momentos diferentes
          copia(meta, atual);
          [[-5.2, 9.4, 2.9, 'peonia', 0.62], [2.6, 10.9, 3.0, 'salgueiro', 0.95], [-1.6, 9.2, 2.4, 'peonia', 0.5], [7.6, 9.4, 2.2, 'peonia', 0.45], [-8.2, 11.2, 2.4, 'palmeira', 0.8]].forEach((f, k) => {
            fogos.estoura(emVoltaDoCristo(Object.assign({}, roteiro.lista[k], { x: f[0], y: f[1], z: -11, raio: f[2], tipo: f[3], t: 10 - f[4], cor: ['#ff7a1a', '#ffe6a8', '#43e0c8', '#ffffff', '#ffb03a'][k], cor2: '#ffe6a8' })));
          });
          fogos.u.uT.value = 10;
          const q = fogos.clarao(9.6, uCeu.uClarao.value);
          uCeu.uClarao.value.multiplyScalar(0.02);
          ceuLuz.intensity = CEU_BASE * (1 + 0.2 * q);
          poeBrilho(1);
          festa = null;
        }
        sujo = true;
      },
      acabaFesta() {
        festa = null;
        fogos.limpa();
        uCeu.uClarao.value.setRGB(0, 0, 0);
        ceuLuz.intensity = CEU_BASE;
        acendeAlvo = 0;
        if (jogo.quieto) poeBrilho(0);
        if (modoCam === 'festa') { modoCam = 'geral'; copia(geral, meta); if (jogo.quieto) copia(meta, atual); }
        sujo = true;
      },
      gesto(tipo, a, b, comInclinacao) {
        maoDoJogador = true;
        if (modoCam === 'festa') modoCam = 'livre';
        if (tipo === 'arrasta') {
          meta.az = limita(meta.az - a * 0.0058, -0.82, 0.82);
          if (comInclinacao) meta.el = limita(meta.el + b * 0.005, 0.3, 1.3);
        } else meta.dist = limita(meta.dist / a, 7, geral.dist * 1.25);
        if (jogo.quieto) copia(meta, atual);
        sujo = true;
      },
      noGeral: () => modoCam === 'geral' && !maoDoJogador,
      /** Desenha se preciso. Devolve 0 = quero outro quadro já; n = daqui a n ms; -1 = pode parar. */
      quadro(agora, mexendo) {
        const ms = agora - ultimoQuadro;
        const dt = limita(ms / 1000, 0, 0.1);
        ultimoQuadro = agora;
        const camAnda = segue(dt);
        if (camAnda || mexendo || festa) ultimaAtividade = agora;
        let comFogo = false;
        if (festa) {
          const t = (agora - festa.t0) / 1000;
          const L = festa.roteiro.lista;
          while (festa.i < L.length && L[festa.i].t <= t + 0.9) { fogos.estoura(emVoltaDoCristo(L[festa.i])); festa.i++; }
          fogos.u.uT.value = t;
          const q = fogos.clarao(t, uCeu.uClarao.value);
          uCeu.uClarao.value.multiplyScalar(0.02);
          ceuLuz.intensity = CEU_BASE * (1 + 0.22 * Math.min(2, q));
          comFogo = true;
          if (t > festa.roteiro.fim) { festa = null; fogos.malha.visible = false; }
        }
        const ocioso = agora - ultimaAtividade;
        const forca = jogo.quieto ? 0 : 1 - suave(OCIOSO - 3000, OCIOSO, ocioso);
        tAgua += dt * forca;
        const clareia = Math.abs(acendeAlvo - acende) > 0.004;
        if (clareia) poeBrilho(acende + (acendeAlvo - acende) * (1 - Math.exp(-dt * 1.5)));
        else if (acende !== acendeAlvo) poeBrilho(acendeAlvo);
        const vivo = camAnda || mexendo || comFogo || clareia;
        if (forca > 0) balancaBarcos(tAgua);
        if (vivo || sujo || forca > 0) {
          contaEspelho++;
          pinta(sujo || camAnda || comFogo || mexendo || contaEspelho % 3 === 0);
          sujo = false;
        }
        if (vivo) { medeRitmo(ms); return 0; }
        return forca > 0 ? 50 : -1;
      },
      destroi() {
        cena.traverse((o) => { if (o.isInstancedMesh && o.dispose) o.dispose(); });
        descartaveis.forEach((d) => { try { d.dispose(); } catch (e) { /* já descartado */ } });
        if (lua.shadow.map) lua.shadow.map.dispose();
        cena.clear();
        renderer.dispose();
        if (renderer.forceContextLoss) { try { renderer.forceContextLoss(); } catch (e) { /* sem a extensão */ } }
      },
      _: { cena, camera, atual, meta, renderer, uCeu, cenaPeoes: poePeoes, geral: () => geral },
    };
    return vista;
  }

  /* ------------------------------------------------------------------ */
  /* 3. Vista plana (Canvas 2D): o mesmo lago visto de cima, meio de lado  */
  /* ------------------------------------------------------------------ */

  function criaVistaPlana(jogo, elemento, tela) {
    const ctx = tela.getContext('2d');
    if (!ctx) throw new Error('sem canvas 2d');
    const { traco } = jogo;
    const doc = raiz.document;
    const SZ = 0.86; // quanto a profundidade encolhe
    const SY = 0.52; // quanto a altura sobe na tela
    const LETRA = 'system-ui, -apple-system, "SF Pro Display", Inter, "Segoe UI", Roboto, Arial, sans-serif';
    let L = 390, A = 420, dpr = 1;
    let k = 18, ox = 195, oy = 230; // unidades do mundo para pontos da tela
    let fundo = null;
    let nitidezFundo = 1;
    const cam = { x: 0, y: 0, zoom: 1 };
    const meta = { x: 0, y: 0, zoom: 1 };
    let modoCam = 'geral';
    let mao = false;
    let sujo = true;
    let ultimo = 0;
    let festa = null;
    let tempo = 0;
    const X = (x) => ox + x * k;
    const Y = (z, y) => oy + (z * SZ - (y || 0) * SY) * k;

    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const tinta = (hex, f, a) => {
      const c = rgb(hex).map((v) => Math.round(limita(v * (f === undefined ? 1 : f), 0, 255)));
      return a === undefined ? 'rgb(' + c + ')' : 'rgba(' + c + ',' + a + ')';
    };
    const misturaCor = (a, b, t, f) => {
      const p = rgb(a), q = rgb(b);
      return 'rgb(' + p.map((v, i) => Math.round(limita(mistura(v, q[i], limita(t, 0, 1)) * (f || 1), 0, 255))) + ')';
    };
    const COR = {
      grama: '#2c7350', gramaClara: '#5fa355', terra: '#8d4a35', agua: '#0c5562', aguaClara: '#2a9a98', aguaFunda: '#083a48',
      branco: '#f7f3e8', asfalto: '#8a4c45', leito: '#43292b', laranja: '#ff8a1c', luz: '#ffd48a',
    };
    const interroga = new Set(jogo.interroga);
    const fim = traco.lista[traco.casas];

    /** Escurece ou clareia uma cor pronta "#rrggbb" num contexto. */
    const pol = (c, pontos, cor, linha) => {
      c.beginPath();
      pontos.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
      c.closePath();
      c.fillStyle = cor;
      c.fill();
      if (linha) { c.strokeStyle = cor; c.lineWidth = linha; c.stroke(); }
    };
    const halo = (c, x, y, r, cor, forca) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, tinta(cor, 1, forca));
      g.addColorStop(0.4, tinta(cor, 1, forca * 0.32));
      g.addColorStop(1, tinta(cor, 1, 0));
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };

    const contornoLago = (c, folga) => {
      c.beginPath();
      for (let i = 0; i <= 140; i++) {
        const a = (i / 140) * VOLTA;
        const r = traco.beira(a) + (folga || 0);
        c[i ? 'lineTo' : 'moveTo'](X(Math.sin(a) * r), Y(Math.cos(a) * r, 0));
      }
      c.closePath();
    };

    const postes = lugaresDosPostes(traco);
    const flores = lugaresDasFlores(traco, postes);

    /* ---- o troféu da chegada: o Cristo da praça sobre os dois anéis, no mesmo desenho chapado ---- */
    let escMon = 1; // encolhe um pouco quando o quadro é baixo
    let telaMon = null; // guardado à parte: na festa ele volta por cima dos fogos, aceso
    const ALTO_MON = 5.7; // do meio da base ao alto da cabeça, em unidades da figura
    const lugarMon = () => ({ x: X(fim.x + 0.1), y: Y(fim.z - 0.7, fim.topo) - k * (2.12 + 0.99 * escMon), u: k * escMon });
    const desenhaMonumento = (c, x, y, u, claro) => {
      const f = 1 + 0.12 * claro;
      const oval = (cx, cy, rx, ry, cor) => { c.fillStyle = cor; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, VOLTA); c.fill(); };
      const px = (v) => x + v * u, py = (v) => y - v * u;
      c.save();
      c.lineJoin = c.lineCap = 'round';
      // base: saia, face coral, borda escura, piso
      const B = 2.55, T = 1.75, eb = 0.33, h = 0.82;
      oval(x, py(-0.14), B * u, B * eb * u, tinta('#8f2f2a', f));
      const g = c.createLinearGradient(px(-B), 0, px(B), 0);
      g.addColorStop(0, tinta('#b9433b', f));
      g.addColorStop(0.42, tinta('#ec6a5a', f));
      g.addColorStop(1, tinta('#b03d38', f));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, py(0), B * u, B * eb * u, 0, 0, Math.PI);
      c.lineTo(px(-T), py(h));
      c.ellipse(x, py(h), T * u, T * eb * u, 0, Math.PI, VOLTA);
      c.closePath();
      c.fill();
      // rosetas douradas dentadas
      [[-1.62, 0.24, 0.23, 0.36, 0.42], [0, -0.33, 0.42, 0.33, 0], [1.62, 0.24, 0.23, 0.36, -0.42]].forEach(([dx, dy, rx, ry, gira]) => {
        c.save();
        c.translate(px(dx), py(dy));
        c.rotate(gira);
        c.scale(rx * u, ry * u);
        c.fillStyle = tinta('#edb93f', f);
        c.beginPath();
        for (let i = 0; i < 32; i++) { const a = (i / 32) * VOLTA, r = i % 2 ? 0.76 : 1; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        c.closePath();
        c.fill();
        c.fillStyle = tinta('#ffe39a', f);
        c.beginPath(); c.arc(0, 0, 0.52, 0, VOLTA); c.fill();
        c.fillStyle = '#7a4a1c';
        c.beginPath(); c.arc(0, 0, 0.17, 0, VOLTA); c.fill();
        c.restore();
      });
      for (let q = 0; q <= 4; q++) oval(x, py(h + q * 0.04), T * 1.04 * u, T * 1.04 * eb * u, '#3d302a');
      oval(x, py(h + 0.17), T * 0.95 * u, T * 0.95 * eb * u, tinta('#6d574a', f));
      c.globalCompositeOperation = 'lighter';
      halo(c, x, py(h + 0.3), 1.5 * u, '#ffb04a', 0.4 + 0.2 * claro);
      c.globalCompositeOperation = 'source-over';
      // pé claro
      const pe = h + 0.17;
      c.fillStyle = tinta('#efe4cf', f);
      c.beginPath(); c.moveTo(px(-0.58), py(pe - 0.05)); c.quadraticCurveTo(x, py(pe - 0.24), px(0.58), py(pe - 0.05)); c.lineTo(px(0.26), py(pe + 0.36)); c.lineTo(px(-0.26), py(pe + 0.36)); c.closePath(); c.fill();
      // anéis: um de frente, outro quase de perfil
      const R = 1.12, r = 0.93, cy = pe + 0.24 + R + 0.12;
      const pedra = c.createLinearGradient(0, py(cy + R), 0, py(cy - R));
      pedra.addColorStop(0, tinta('#8a5941', f));
      pedra.addColorStop(1, tinta('#cf9068', f));
      const escura = tinta('#6b4332', f);
      const aro = (rx, ry, esp, cor) => { c.strokeStyle = cor; c.lineWidth = esp * u; c.beginPath(); c.ellipse(x, py(cy), rx * u, ry * u, 0, 0, VOLTA); c.stroke(); };
      aro(0.36, r, 0.27, escura);
      aro(R - 0.14, R - 0.14, 0.33, escura);
      aro(R - 0.14, R - 0.14, 0.27, pedra);
      // a metade da frente do anel de perfil passa por cima
      const meia = (cor, esp) => { c.strokeStyle = cor; c.lineWidth = esp * u; c.beginPath(); c.ellipse(x, py(cy), 0.36 * u, (R - 0.12) * u, 0, -Math.PI / 2, Math.PI / 2); c.stroke(); };
      meia(escura, 0.36);
      meia(pedra, 0.3);
      // o Cristo
      const p0 = cy + R - 0.02, H = 2;
      const Q = (a, b) => [px(a * H), py(p0 + b * H)];
      const corpo = () => {
        const v = [[-0.135, 0], [-0.108, 0.3], [-0.1, 0.56], [-0.12, 0.655], [-0.37, 0.665], [-0.375, 0.735], [-0.478, 0.742], [-0.478, 0.772], [-0.36, 0.79], [-0.11, 0.812], [-0.045, 0.84], [0.045, 0.84], [0.11, 0.812], [0.36, 0.79], [0.478, 0.772], [0.478, 0.742], [0.375, 0.735], [0.37, 0.665], [0.12, 0.655], [0.1, 0.56], [0.108, 0.3], [0.135, 0]];
        c.beginPath();
        v.forEach((q, i) => { const [a, b] = Q(q[0], q[1]); c[i ? 'lineTo' : 'moveTo'](a, b); });
        c.closePath();
      };
      c.fillStyle = tinta('#7b5140', f);
      c.fillRect(px(-0.34), py(p0 + 0.06), 0.68 * u, 0.13 * u);
      const veste = c.createLinearGradient(0, py(p0 + H), 0, py(p0));
      veste.addColorStop(0, '#fffdf6');
      veste.addColorStop(1, claro ? '#ffeccb' : '#f3dfbc');
      c.strokeStyle = 'rgba(38,34,40,0.55)';
      c.lineWidth = Math.max(1, u * 0.07);
      corpo(); c.stroke();
      const [hx, hy] = Q(0, 0.912);
      c.beginPath(); c.ellipse(hx, hy, 0.062 * H * u, 0.078 * H * u, 0, 0, VOLTA); c.stroke();
      c.fillStyle = veste;
      corpo(); c.fill();
      c.fillStyle = '#e4d6bd';
      c.beginPath(); c.ellipse(hx, hy, 0.062 * H * u, 0.078 * H * u, 0, 0, VOLTA); c.fill();
      c.fillStyle = '#fffaf0';
      c.beginPath(); c.ellipse(hx, hy + 0.008 * H * u, 0.042 * H * u, 0.06 * H * u, 0, 0, VOLTA); c.fill();
      c.strokeStyle = 'rgba(140,112,84,0.5)';
      c.lineWidth = Math.max(0.5, u * 0.028);
      [-0.07, -0.024, 0.024, 0.07].forEach((d) => { c.beginPath(); c.moveTo(...Q(d * 1.25, 0.03)); c.lineTo(...Q(d * 0.8, 0.5)); c.stroke(); });
      c.restore();
    };
    /** Redesenha o monumento por cima dos fogos, na mesma câmera do resto. */
    const monumentoAceso = () => {
      const m = lugarMon();
      ctx.save();
      ctx.translate(L / 2, A / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-L / 2 - cam.x, -A / 2 - cam.y);
      ctx.globalCompositeOperation = 'lighter';
      halo(ctx, m.x, m.y - m.u * 3.4, m.u * 3.6, '#ffc56a', 0.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(telaMon, m.x - m.u * 3, m.y - m.u * 6, m.u * 6, m.u * 7.2);
      ctx.restore();
    };

    /** Pinta tudo que não se mexe numa tela à parte, com sobra de nitidez para a aproximação. */
    const pintaFundo = () => {
      nitidezFundo = Math.max(1, Math.min(dpr * 2, Math.sqrt(2.6e6 / (L * A))));
      fundo = doc.createElement('canvas');
      fundo.width = Math.round(L * nitidezFundo);
      fundo.height = Math.round(A * nitidezFundo);
      const c = fundo.getContext('2d');
      c.scale(nitidezFundo, nitidezFundo);
      const acaso = sorteador(2027);
      c.fillStyle = tinta(COR.grama, 0.72);
      c.fillRect(0, 0, L, A);

      // terreno sombreado: as mesmas faixas da vista 3D, do fundo para a frente
      const quadros = [];
      const t0 = -VOLTA * (1 + traco.margem / traco.passo);
      const t1 = traco.T + 1.3 * Math.PI;
      const nT = Math.round(((t1 - t0) / VOLTA) * 84);
      const w = traco.meiaPista;
      const coluna = (t) => {
        const a = t + traco.inicio;
        const rA = traco.raio(t), rB = traco.raio(t + VOLTA);
        const b = traco.beira(a);
        const s = Math.sin(a), cs = Math.cos(a);
        return [rA, rA + w, mistura(rA + w, rB - w, 0.25), mistura(rA + w, rB - w, 0.5), mistura(rA + w, rB - w, 0.75), rB - w, rB].map((r) => {
          const rr = Math.max(b, r);
          return [s * rr, traco.chaoEm(t, rr, s * rr, cs * rr) - traco.encosta(s * rr, cs * rr), cs * rr];
        });
      };
      let ant = coluna(t0);
      for (let i = 1; i <= nT; i++) {
        const at = coluna(mistura(t0, t1, i / nT));
        for (let j = 0; j < 6; j++) quadros.push([ant[j], ant[j + 1], at[j + 1], at[j]]);
        ant = at;
      }
      quadros.map((q) => {
        const u = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
        const v = [q[3][0] - q[1][0], q[3][1] - q[1][1], q[3][2] - q[1][2]];
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const m = Math.hypot(n[0], n[1], n[2]);
        if (m < 1e-6) return null;
        n = n.map((x) => (x / m) * (n[1] < 0 ? -1 : 1));
        return { q, n, z: (q[0][2] + q[2][2]) / 2 };
      }).filter(Boolean).sort((a, b) => a.z - b.z).forEach(({ q, n }) => {
        const luz = 0.62 + 0.5 * Math.max(0, n[0] * -0.55 + n[1] * 0.72 + n[2] * 0.2);
        const x = (q[0][0] + q[2][0]) / 2, z = (q[0][2] + q[2][2]) / 2;
        const mancha = Math.sin(x * 0.83 + z * 0.37) * Math.sin(z * 0.71 - x * 0.29) * 0.5 + 0.5;
        const ingreme = suave(0.6, 0.38, n[1]) * (q[0][1] < 0.3 ? 0.95 : 0.55);
        const cor = ingreme > 0.05 ? misturaCor(COR.grama, COR.terra, ingreme, luz) : misturaCor(COR.grama, COR.gramaClara, mancha * 0.7, luz);
        pol(c, q.map((p) => [X(p[0]), Y(p[2], p[1])]), cor, 0.8);
      });

      // a borda do terreno se desfaz no gramado escuro
      const Rf = traco.raio(t1) * k;
      c.save();
      c.translate(X(0), Y(0, 0));
      c.scale(1, SZ);
      const borda = c.createRadialGradient(0, 0, Rf * 0.72, 0, 0, Rf * 0.98);
      borda.addColorStop(0, tinta(COR.grama, 0.72, 0));
      borda.addColorStop(1, tinta(COR.grama, 0.72, 1));
      c.fillStyle = borda;
      c.fillRect(-L * 2, -A * 2, L * 4, A * 4);
      c.restore();

      // água
      contornoLago(c, 0.12);
      c.fillStyle = COR.branco;
      c.fill();
      contornoLago(c, 0);
      const g = c.createRadialGradient(X(-1), Y(-1), k * 0.5, X(0), Y(0), k * Math.max(traco.raioX, traco.raioZ) * 1.08);
      g.addColorStop(0, COR.aguaFunda);
      g.addColorStop(0.6, COR.agua);
      g.addColorStop(1, COR.aguaClara);
      c.fillStyle = g;
      c.fill();
      c.save();
      contornoLago(c, -0.02);
      c.clip();
      // reflexo dos postes: riscos quentes que descem na água
      c.globalCompositeOperation = 'lighter';
      postes.forEach((p) => {
        const a = Math.atan2(p.x, p.z);
        if (Math.hypot(p.x, p.z) > traco.beira(a) + traco.margem + traco.larg) return;
        const x = p.x * 0.8, z = p.z * 0.8 + 0.5;
        for (let i = 0; i < 9; i++) {
          c.fillStyle = tinta(COR.luz, 1, 0.34 * (1 - i / 9));
          const l = (0.32 - i * 0.018 + acaso() * 0.14) * k;
          c.beginPath();
          c.ellipse(X(x) + (acaso() - 0.5) * k * 0.16, Y(z) + i * k * 0.17, l, k * 0.045, 0, 0, VOLTA);
          c.fill();
        }
      });
      for (let i = 0; i < 90; i++) {
        const a = acaso() * VOLTA, r = Math.sqrt(acaso()) * traco.beira(a) * 0.93;
        c.fillStyle = 'rgba(150,226,222,' + (0.05 + acaso() * 0.11).toFixed(3) + ')';
        c.beginPath();
        c.ellipse(X(Math.sin(a) * r), Y(Math.cos(a) * r), k * (0.25 + acaso() * 0.5), k * 0.03, 0, 0, VOLTA);
        c.fill();
      }
      // meia-lua refletida, partida pelas ondas
      const lx = X(traco.raioX * 0.1), ly = Y(-traco.raioZ * 0.12), lr = k * 0.62;
      halo(c, lx, ly, k * 2.1, '#ffeec4', 0.26);
      c.globalCompositeOperation = 'source-over';
      for (let i = -6; i <= 9; i++) {
        const f = i / 6;
        const meia = Math.abs(f) < 1 ? Math.sqrt(1 - f * f) : 0.34 - (f - 1) * 0.3;
        if (meia <= 0) continue;
        c.fillStyle = 'rgba(255,243,212,' + (Math.abs(f) < 1 ? 0.95 : 0.5) + ')';
        c.beginPath();
        c.ellipse(lx + lr * meia * 0.5 + Math.sin(i * 1.9) * lr * 0.12, ly + f * lr, lr * meia * 0.56, lr * 0.062, 0, 0, VOLTA);
        c.fill();
      }
      // pedalinhos de cisne
      [[-0.42, -0.34, 1], [0.44, -0.5, -1], [-0.1, 0.46, 1]].forEach(([fx, fz, lado]) => {
        const x = X(traco.raioX * fx), y = Y(traco.raioZ * fz), e = k * 0.62;
        c.save();
        c.translate(x, y);
        c.scale(lado, 1);
        c.fillStyle = 'rgba(2,24,32,0.4)';
        c.beginPath(); c.ellipse(0, e * 0.34, e * 0.95, e * 0.24, 0, 0, VOLTA); c.fill();
        c.fillStyle = COR.branco;
        c.beginPath(); c.moveTo(-e * 1.05, -e * 0.34); c.quadraticCurveTo(-e * 0.9, e * 0.42, 0, e * 0.4); c.quadraticCurveTo(e * 0.9, e * 0.38, e * 0.86, -e * 0.08); c.quadraticCurveTo(0, e * 0.16, -e * 1.05, -e * 0.34); c.fill();
        c.fillStyle = COR.laranja;
        c.fillRect(-e * 0.42, -e * 0.3, e * 0.26, e * 0.36); c.fillRect(-e * 0.02, -e * 0.3, e * 0.26, e * 0.36);
        c.strokeStyle = COR.branco; c.lineWidth = e * 0.2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(e * 0.72, 0); c.quadraticCurveTo(e * 1.12, -e * 0.42, e * 0.78, -e * 0.74); c.quadraticCurveTo(e * 0.66, -e * 1.04, e * 0.98, -e * 1.02); c.stroke();
        c.strokeStyle = COR.laranja; c.lineWidth = e * 0.13;
        c.beginPath(); c.moveTo(e * 1.08, -e * 1.0); c.lineTo(e * 1.26, -e * 0.95); c.stroke();
        c.restore();
      });
      c.restore();

      // leito da pista e meio-fio, em ordem de profundidade com as lajotas e as plantas
      const cena = [];
      const fita = (sA, sB) => {
        const n = Math.round((sB - sA) * 1.6);
        const h = traco.larg / 2;
        for (let i = 0; i < n; i++) {
          const a = mistura(sA, sB, i / n), b = mistura(sA, sB, (i + 1.04) / n);
          const p = [traco.naTrilha(a, -h - 0.14), traco.naTrilha(b, -h - 0.14), traco.naTrilha(b, h + 0.14), traco.naTrilha(a, h + 0.14)];
          const q = [traco.naTrilha(a, -h - 0.03), traco.naTrilha(b, -h - 0.03), traco.naTrilha(b, h + 0.03), traco.naTrilha(a, h + 0.03)];
          pol(c, p.map((v) => [X(v.x), Y(v.z, v.y + 0.12)]), COR.branco);
          cena.push(q);
        }
        cena.forEach((v) => pol(c, v.map((u) => [X(u.x), Y(u.z, u.y + 0.06)]), COR.leito, 0.6));
        cena.length = 0;
      };
      fita(-traco.SAIDA - 0.1, traco.total - 1);

      const peca = (casa, i) => {
        const folga = Math.min(0.045, casa.compr * 0.05);
        const sA = casa.s - casa.compr / 2 + folga, sB = casa.s + casa.compr / 2 - folga;
        const h = casa.larg / 2 - 0.04;
        const seg = i === 0 ? 6 : 3;
        const cima = [];
        for (let j = 0; j <= seg; j++) cima.push(traco.naTrilha(mistura(sA, sB, j / seg), h));
        for (let j = seg; j >= 0; j--) cima.push(traco.naTrilha(mistura(sA, sB, j / seg), -h));
        const base = interroga.has(i) ? COR.laranja : i === 0 ? '#e9dfc8' : i % 2 ? COR.branco : COR.asfalto;
        const pt = (dy) => cima.map((p) => [X(p.x), Y(p.z, casa.topo + dy)]);
        // lado da lajota: a mesma forma, mais baixa e mais escura
        for (let d = -0.34; d < -0.02; d += 0.08) pol(c, pt(d), tinta(base, 0.55), 0.6);
        pol(c, pt(0), base);
        c.lineWidth = 0.8;
        c.strokeStyle = tinta(base, 1.16);
        c.stroke();
        if (i > 0) {
          const q = interroga.has(i);
          if (q || i % 5 === 0) {
            const tam = Math.max(q ? 14 : 12.5, k * (i > 99 ? 0.56 : 0.66));
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.lineJoin = 'round';
            const escreve = (txt, px, dy) => {
              c.font = '800 ' + px + 'px ' + LETRA;
              c.lineWidth = px * 0.2;
              c.strokeStyle = q ? '#8a3a00' : i % 2 ? COR.branco : '#43211f';
              c.strokeText(txt, X(casa.x), Y(casa.z, casa.topo) + dy);
              c.fillStyle = q || i % 2 === 0 ? '#ffffff' : '#12343c';
              c.fillText(txt, X(casa.x), Y(casa.z, casa.topo) + dy);
            };
            if (q && i % 5 === 0) { rotulosTardios.push(() => { escreve('?', tam, -tam * 0.24); escreve(String(i), tam * 0.62, tam * 0.42); }); } else rotulosTardios.push(() => escreve(q ? '?' : String(i), tam, 0.5));
          }
        }
      };
      const rotulosTardios = [];
      const filas = [];
      traco.lista.forEach((casa, i) => { if (i < traco.casas) filas.push([casa.z, () => peca(casa, i)]); });

      // mirante
      filas.push([fim.z + 0.2, () => {
        const R = traco.RAIO_MIRANTE;
        const disco = (r, y, cor) => { c.fillStyle = cor; c.beginPath(); c.ellipse(X(fim.x), Y(fim.z, y), r * k, r * k * SZ, 0, 0, VOLTA); c.fill(); };
        for (let y = fim.topo - 0.5; y < fim.topo; y += 0.09) disco(R * 1.04, y, '#8f8a7c');
        disco(R * 1.04, fim.topo, COR.branco);
        disco(R * 0.93, fim.topo, COR.laranja);
        disco(R * 0.78, fim.topo, '#fffaf0');
      }]);

      // plantas, bancos, postes
      const ocupados = [[-7.2, -12.6, 3.6], [fim.x, fim.z - 1, 2.4], [fim.x, fim.z - 4.4, 3], [fim.x, fim.z - 7.4, 2.6]];
      const livre = (x, z, r) => traco.distTrilha(x, z) > traco.larg / 2 + r + 0.25 && Math.hypot(x, z) > traco.beira(Math.atan2(x, z)) + r &&
        !ocupados.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + r) &&
        // a copa sobe na tela: não pode cobrir as casas que ficam atrás dela
        !traco.amostras.some((p) => z > p.z && Math.abs(x - p.x) < r + traco.larg * 0.6 && (z - p.z) * SZ + (p.y - traco.altura(x, z)) * SY < r * 1.6 + traco.larg * 0.45);
      const sombra = (x, z, y, r) => { c.fillStyle = 'rgba(4,28,30,0.34)'; c.beginPath(); c.ellipse(X(x + r * 0.45), Y(z + r * 0.25, y), r * k * 1.05, r * k * 0.7, 0, 0, VOLTA); c.fill(); };
      const copa = (x, z, y, r, laranjas) => {
        sombra(x, z, y, r);
        const cy = Y(z, y) - r * k * 0.62;
        c.fillStyle = '#6d4d38';
        c.fillRect(X(x) - k * 0.06, cy, k * 0.12, r * k * 0.62);
        [[0, 0, 1, '#1d5c43'], [-0.34, 0.1, 0.66, '#28744a'], [0.36, 0.08, 0.62, '#246b47'], [-0.1, -0.24, 0.7, '#3f8f4e'], [-0.22, -0.38, 0.4, '#6fb258']].forEach(([dx, dy, f, cor]) => {
          c.fillStyle = cor;
          c.beginPath();
          c.arc(X(x) + dx * r * k, cy + dy * r * k, r * k * f * 0.86, 0, VOLTA);
          c.fill();
        });
        if (laranjas) for (let i = 0; i < 11; i++) {
          const a = i * 2.399, q = Math.sqrt((i + 0.5) / 11) * r * 0.74;
          c.fillStyle = '#ff9a26';
          c.beginPath();
          c.arc(X(x) + Math.cos(a) * q * k, cy + Math.sin(a) * q * k, Math.max(1.3, k * 0.085), 0, VOLTA);
          c.fill();
        }
      };
      const palmeira = (x, z, y) => {
        c.fillStyle = COR.branco;
        c.beginPath(); c.ellipse(X(x), Y(z, y), k * 0.52, k * 0.44, 0, 0, VOLTA); c.fill();
        c.fillStyle = '#4b9150';
        c.beginPath(); c.ellipse(X(x), Y(z, y), k * 0.42, k * 0.35, 0, 0, VOLTA); c.fill();
        c.strokeStyle = '#8a6a4c';
        c.lineWidth = k * 0.13;
        c.beginPath(); c.moveTo(X(x), Y(z, y)); c.lineTo(X(x), Y(z, y) - k * 0.5); c.stroke();
        c.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * VOLTA + 0.2;
          c.strokeStyle = i % 2 ? '#63b25a' : '#3d8d4c';
          c.lineWidth = k * 0.1;
          c.beginPath();
          c.moveTo(X(x), Y(z, y) - k * 0.52);
          c.quadraticCurveTo(X(x) + Math.cos(a) * k * 0.4, Y(z, y) - k * 0.72 + Math.sin(a) * k * 0.2, X(x) + Math.cos(a) * k * 0.64, Y(z, y) - k * 0.38 + Math.sin(a) * k * 0.34);
          c.stroke();
        }
      };
      const tenta = (n, r, alcance, faz) => {
        for (let i = 0, f = 0; i < n * 50 && f < n; i++) {
          const x = (acaso() - 0.5) * alcance, z = mistura(-19, 15, acaso());
          if (!livre(x, z, r)) continue;
          ocupados.push([x, z, r]);
          f++;
          filas.push([z, () => faz(x, z, traco.altura(x, z) - traco.encosta(x, z))]);
        }
      };
      const larguraMundo = Math.max(24, L / k + 2);
      flores.forEach((f) => filas.push([f.z, () => {
        const x = X(f.x), y = Y(f.z, f.y), e = f.esc * k * 0.2;
        c.fillStyle = '#1f6a49';
        c.beginPath(); c.ellipse(x, y - e * 0.3, e, e * 0.8, 0, 0, VOLTA); c.fill();
        c.fillStyle = ['#fff4e0', '#ff9a2e', '#ffd04a'][f.flor];
        for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x + Math.cos(i * 1.7) * e * 0.55, y - e * 0.45 + Math.sin(i * 1.7) * e * 0.42, Math.max(0.8, e * 0.26), 0, VOLTA); c.fill(); }
      }]));
      // casinhas no alto, onde o quadro mostra além do parque
      const casinha = (x, z) => {
        const px = X(x), py = Y(z, 0), l = k * 1.15, a = k * 0.62;
        c.fillStyle = '#8fa09a'; c.fillRect(px - l / 2, py - a, l, a);
        c.fillStyle = '#8a4736';
        c.beginPath(); c.moveTo(px - l * 0.62, py - a); c.lineTo(px - l * 0.4, py - a - k * 0.5); c.lineTo(px + l * 0.4, py - a - k * 0.5); c.lineTo(px + l * 0.62, py - a); c.closePath(); c.fill();
        c.fillStyle = '#ffdc8c';
        [-0.26, 0.26].forEach((d) => c.fillRect(px + d * l - k * 0.11, py - a * 0.72, k * 0.22, k * 0.26));
      };
      for (let z = -17.4; Y(z, 0) > -k; z -= 1.9) for (let x = -larguraMundo / 2; x < larguraMundo / 2; x += 1.9 + acaso() * 0.8) {
        if (acaso() < 0.15 || Math.hypot(x - fim.x, z - fim.z) < 3.4 || (Math.abs(x - fim.x) < 3.5 && z < fim.z) || (z > -17 && Math.abs(x + 7.3) < 4)) continue;
        const cx = x, cz = z + (acaso() - 0.5) * 0.6;
        ocupados.push([cx, cz, 0.9]);
        filas.push([cz, () => casinha(cx, cz)]);
      }
      tenta(9, 0.62, 20, (x, z, y) => copa(x, z, y, 0.62, true));
      tenta(9, 0.55, larguraMundo, (x, z, y) => palmeira(x, z, y));
      tenta(26, 1.05, larguraMundo, (x, z, y) => copa(x, z, y, 1.05 + acaso() * 0.25, false));
      postes.forEach((p) => filas.push([p.z, () => {
        const x = X(p.x), y = Y(p.z, p.y);
        c.strokeStyle = COR.branco;
        c.lineWidth = Math.max(1.2, k * 0.07);
        c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - k * 0.86); c.moveTo(x - k * 0.2, y - k * 0.84); c.lineTo(x + k * 0.2, y - k * 0.84); c.stroke();
        c.fillStyle = '#fff3d2';
        [-1, 1].forEach((l) => { c.beginPath(); c.arc(x + l * k * 0.2, y - k * 0.92, k * 0.13, 0, VOLTA); c.fill(); });
      }]));
      // prédio das luzinhas, de frente
      filas.push([-12.2, () => {
        const x = X(-7.3), y = Y(-12.4, 0.5), l = 5.6 * k, a = 2 * k;
        c.fillStyle = '#7b5a3c';
        c.fillRect(x - l / 2, y - a, l, a);
        c.fillStyle = '#93693f';
        c.fillRect(x - l * 0.17, y - a * 1.25, l * 0.34, a * 1.25);
        c.fillStyle = COR.branco;
        c.fillRect(x - l / 2 - k * 0.1, y - a - k * 0.08, l + k * 0.2, k * 0.12);
        c.fillRect(x - l * 0.17 - k * 0.1, y - a * 1.25 - k * 0.08, l * 0.34 + k * 0.2, k * 0.12);
        c.fillStyle = '#ffe2a0';
        c.fillRect(x - k * 0.28, y - k * 0.8, k * 0.56, k * 0.8);
        for (let i = 0; i <= 28; i++) {
          const px = x - l / 2 + (l * i) / 28;
          const topo = Math.abs(px - x) < l * 0.17 ? a * 1.25 : a;
          for (let j = 0; j < 7 + (i * 5) % 3; j++) {
            c.fillStyle = (i + j) % 5 ? '#ffd27c' : '#fff3cf';
            c.beginPath();
            c.arc(px, y - topo + k * 0.06 + j * k * 0.19, k * 0.045 + 0.35, 0, VOLTA);
            c.fill();
          }
        }
      }]);
      // o morrinho e o Cristo, atrás da chegada
      filas.push([fim.z - 2.6, () => {
        const m = lugarMon();
        const g = c.createLinearGradient(0, m.y - m.u * 0.6, 0, m.y + m.u * 2.9);
        g.addColorStop(0, '#5fa355');
        g.addColorStop(0.55, '#3b8a50');
        g.addColorStop(1, 'rgba(44,115,80,0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(m.x - m.u * 4.1, m.y + m.u * 2.9);
        c.bezierCurveTo(m.x - m.u * 3.3, m.y + m.u * 1.4, m.x - m.u * 3.1, m.y - m.u * 0.5, m.x - m.u * 2.2, m.y - m.u * 0.5);
        c.lineTo(m.x + m.u * 2.2, m.y - m.u * 0.5);
        c.bezierCurveTo(m.x + m.u * 3.1, m.y - m.u * 0.5, m.x + m.u * 3.3, m.y + m.u * 1.4, m.x + m.u * 4.1, m.y + m.u * 2.9);
        c.closePath();
        c.fill();
        c.globalCompositeOperation = 'lighter';
        halo(c, m.x, m.y - m.u * 3.6, m.u * 3.2, '#ffcf80', 0.3);
        c.globalCompositeOperation = 'source-over';
        desenhaMonumento(c, m.x, m.y, m.u, 0);
      }]);
      filas.sort((p, q) => p[0] - q[0]).forEach((f) => f[1]());
      const lm = lugarMon();
      telaMon = doc.createElement('canvas');
      telaMon.width = Math.max(1, Math.round(lm.u * 6 * dpr));
      telaMon.height = Math.max(1, Math.round(lm.u * 7.2 * dpr));
      const cm = telaMon.getContext('2d');
      cm.scale(dpr, dpr);
      desenhaMonumento(cm, lm.u * 3, lm.u * 6, lm.u, 1);
      rotulosTardios.forEach((f) => f());

      // pórtico da chegada
      (function () {
        const x = X(fim.x), y = Y(fim.z - 0.7, fim.topo), l = 1.45 * k, a = 0.98 * k;
        c.strokeStyle = COR.branco;
        c.lineWidth = Math.max(2, k * 0.14);
        c.beginPath();
        c.moveTo(x - l, y);
        c.lineTo(x - l, y - a);
        c.quadraticCurveTo(x, y - a - k * 0.6, x + l, y - a);
        c.lineTo(x + l, y);
        c.stroke();
        for (let i = 0; i <= 18; i++) {
          const f = i / 18;
          const px = x - l + 2 * l * f, py = y - a - 2 * f * (1 - f) * k * 0.6;
          c.fillStyle = i % 3 ? '#ffd98c' : '#ff9d3d';
          c.beginPath(); c.arc(px, py, k * 0.085, 0, VOLTA); c.fill();
        }
        c.font = '900 ' + k * 1.12 + 'px ' + LETRA;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.lineJoin = 'round';
        c.lineWidth = k * 0.3;
        c.strokeStyle = 'rgba(120,52,0,0.85)';
        c.strokeText('LAGO', x, y - a - k * 0.42);
        c.fillStyle = '#ffd27a';
        c.fillText('LAGO', x, y - a - k * 0.42);
      })();
      // placa da saída
      (function () {
        const p = traco.naTrilha(-traco.SAIDA * 0.5, traco.larg / 2 + 0.3);
        const px = Math.max(12, k * 0.62);
        c.font = '800 ' + px + 'px ' + LETRA;
        const l = c.measureText('Saída').width + px * 0.9;
        const x = limita(X(p.x), l / 2 + 4, L), y = Y(p.z, p.y) - k * 0.5;
        c.fillStyle = COR.laranja;
        c.strokeStyle = '#fff6e2';
        c.lineWidth = 1.6;
        c.beginPath();
        c.rect(x - l / 2, y - px * 0.72, l, px * 1.44);
        c.fill();
        c.stroke();
        c.fillStyle = '#fff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('Saída', x, y + 0.5);
      })();

      // luz quente por cima de tudo
      c.globalCompositeOperation = 'lighter';
      postes.forEach((p) => halo(c, X(p.x), Y(p.z, p.y) - k * 0.85, k * 1.9, COR.luz, 0.34));
      halo(c, X(-7.3), Y(-12.4, 1.4), k * 4.6, '#ffb74d', 0.3);
      halo(c, X(fim.x), Y(fim.z, fim.topo + 1.6), k * 3.6, '#ffb74d', 0.3);
      c.globalCompositeOperation = 'source-over';
      const v = c.createRadialGradient(L / 2, A * 0.48, Math.min(L, A) * 0.42, L / 2, A * 0.48, Math.max(L, A) * 0.78);
      v.addColorStop(0, 'rgba(3,22,30,0)');
      v.addColorStop(1, 'rgba(3,22,30,0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, L, A);
    };

    const desenhaPeao = (p, i, daVez) => {
      const e = p.esc * traco.tamanhoPeao * k * (1 + 0.28 * suave(1.7, 1, cam.zoom) * suave(0.7, 0.9, p.esc));
      const x = X(p.x), yChao = Y(p.z, p.chao);
      const y = Y(p.z, p.chao) - (p.y - p.chao) * k * 0.9;
      const larg = 1 + (1 - p.estica) * 0.6;
      const cor = jogo.equipes[i].cor;
      const c3 = rgb(cor);
      const clara = c3[0] * 0.3 + c3[1] * 0.59 + c3[2] * 0.11 > 153;
      const contorno = clara ? '#17454f' : '#ffffff'; // peão claro não some em casa branca
      if (daVez) {
        ctx.globalCompositeOperation = 'lighter';
        halo(ctx, x, yChao, e * 1.25, '#ffd27a', 0.55);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#fff0c4';
        ctx.lineWidth = Math.max(1.6, e * 0.09);
        ctx.beginPath();
        ctx.ellipse(x, yChao, e * 0.56, e * 0.42, 0, 0, VOLTA);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(4,20,24,0.42)';
      ctx.beginPath();
      ctx.ellipse(x + e * 0.06, yChao + e * 0.04, e * 0.4, e * 0.27, 0, 0, VOLTA);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(larg, p.estica);
      const corpo = () => {
        ctx.beginPath();
        ctx.moveTo(-e * 0.34, -e * 0.04);
        ctx.quadraticCurveTo(-e * 0.34, -e * 0.17, -e * 0.22, -e * 0.2);
        ctx.quadraticCurveTo(-e * 0.12, -e * 0.36, -e * 0.11, -e * 0.62);
        ctx.lineTo(e * 0.11, -e * 0.62);
        ctx.quadraticCurveTo(e * 0.12, -e * 0.36, e * 0.22, -e * 0.2);
        ctx.quadraticCurveTo(e * 0.34, -e * 0.17, e * 0.34, -e * 0.04);
        ctx.quadraticCurveTo(0, e * 0.17, -e * 0.34, -e * 0.04);
        ctx.closePath();
      };
      ctx.lineJoin = 'round';
      ctx.strokeStyle = contorno;
      ctx.lineWidth = Math.max(1.4, e * 0.1);
      corpo();
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -e * 0.84, e * 0.27, 0, VOLTA); ctx.stroke();
      ctx.fillStyle = cor;
      corpo();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(e * 0.1, -e * 0.1, e * 0.2, e * 0.12, 0, 0, VOLTA); ctx.fill();
      ctx.fillStyle = cor;
      ctx.beginPath(); ctx.arc(0, -e * 0.84, e * 0.27, 0, VOLTA); ctx.fill();
      ctx.strokeStyle = contorno;
      ctx.lineWidth = Math.max(1.2, e * 0.075);
      ctx.beginPath(); ctx.moveTo(-e * 0.14, -e * 0.58); ctx.lineTo(e * 0.14, -e * 0.58); ctx.stroke();
      ctx.fillStyle = contorno;
      desenhaSimbolo(ctx, jogo.equipes[i].simbolo, 0, -e * 0.84, e * 0.165);
      ctx.restore();
    };

    /** Fogos desenhados no processador, com poucos riscos por estouro. */
    const desenhaFogos = (t, lista) => {
      const zoomBase = Math.min(L, A) / 420;
      const mon = lugarMon();
      ctx.fillStyle = 'rgba(3,18,30,0.5)';
      ctx.fillRect(0, 0, L, A);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      lista.forEach((f) => {
        const d = t - f.t;
        const dura = f.tipo === 'salgueiro' ? 2.6 : 1.9;
        if (d < 0 || d > dura) return;
        const s = sorteador(f.semente);
        const R = f.raio * 27 * zoomBase;
        let cx = L * (0.5 + f.x / 21);
        const cy = A * (0.56 - (f.y - 6.5) / 15);
        if (Math.abs(cx - mon.x) < mon.u * 3.2) cx = mon.x + (cx < mon.x ? -1 : 1) * mon.u * 3.2; // em volta do Cristo, nunca saindo dele
        const vida = d / dura;
        const n = f.tipo === 'palmeira' ? 18 : f.tipo === 'aro' ? 30 : 46;
        const alcance = (q) => (1 - Math.exp(-2.4 * Math.max(0, q))) * R;
        const cai = (q) => q * q * (f.tipo === 'salgueiro' ? 26 : 13) * zoomBase;
        const some = Math.pow(1 - vida, 0.85);
        halo(ctx, cx, cy, R * 1.5, f.cor, 0.42 * Math.exp(-d * 2.6) + 0.05 * some);
        // clarão que a água devolve, logo abaixo
        halo(ctx, cx, Math.min(A * 0.9, cy + A * 0.3), R * 0.9, f.cor, 0.2 * Math.exp(-d * 2));
        for (let i = 0; i < n; i++) {
          const a = f.tipo === 'aro' ? (i / n) * VOLTA : i * 2.39996 + s();
          const q = f.tipo === 'aro' ? 1 : f.tipo === 'palmeira' ? 0.75 + s() * 0.3 : Math.sqrt((i + 0.5) / n) * (0.92 + s() * 0.14);
          const ca = Math.cos(a), sa = Math.sin(a) * (f.tipo === 'aro' ? 0.5 : 1);
          const r1 = alcance(d) * q, r0 = alcance(d - (f.tipo === 'peonia' ? 0.1 : 0.24)) * q;
          ctx.strokeStyle = tinta(i % 3 === 0 && f.tipo === 'peonia' ? f.cor2 : f.tipo === 'salgueiro' ? '#ffc46a' : f.cor, 1, some);
          ctx.lineWidth = (1.5 + 2.1 * some) * zoomBase;
          ctx.beginPath();
          ctx.moveTo(cx + ca * r0, cy + sa * r0 + cai(Math.max(0, d - 0.12)));
          ctx.lineTo(cx + ca * r1, cy + sa * r1 + cai(d));
          ctx.stroke();
        }
      });
      ctx.globalCompositeOperation = 'source-over';
    };

    const prendeCam = (c) => {
      c.zoom = limita(c.zoom, 1, 3);
      const mx = (L / 2) * (1 - 1 / c.zoom), my = (A / 2) * (1 - 1 / c.zoom);
      c.x = limita(c.x, -mx, mx);
      c.y = limita(c.y, -my, my);
      return c;
    };
    const miraPeao = (i) => {
      const p = jogo.peoes[i];
      if (!mao) meta.zoom = mistura(2.5, 1.75, suave(0.58, 0.95, p.alvo.esc)); // casa cheia: mais perto
      meta.x = X(p.x) - L / 2;
      meta.y = Y(p.z, p.chao) - k * 0.5 - A / 2;
      prendeCam(meta);
    };
    const pinta = (t) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      ctx.translate(L / 2, A / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-L / 2 - cam.x, -A / 2 - cam.y);
      ctx.drawImage(fundo, 0, 0, L, A);
      const ordem = jogo.peoes.map((p, i) => i).sort((a, b) => jogo.peoes[a].z - jogo.peoes[b].z || a - b);
      ordem.forEach((i) => desenhaPeao(jogo.peoes[i], i, jogo.vez === i));
      ctx.restore();
      if (festa) { desenhaFogos(t, festa.lista); monumentoAceso(); }
    };

    return {
      tipo: 'plano',
      info: () => ({ chamadas: 0, triangulos: 0, nitidez: dpr, fundo: fundo ? [fundo.width, fundo.height] : null }),
      redimensiona(l, a, d) {
        L = l; A = a; dpr = limita(d || 1, 1, 2);
        tela.width = Math.round(L * dpr);
        tela.height = Math.round(A * dpr);
        // cabe a trilha inteira, com o letreiro em cima
        let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9;
        k = 1; ox = 0; oy = 0;
        const conta = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
        traco.lista.forEach((c) => [-1, 1].forEach((s) => conta(X(c.x + c.nx * c.larg * 0.62 * s), Y(c.z + c.nz * c.larg * 0.62 * s, c.topo))));
        const p0 = traco.naTrilha(-traco.SAIDA - 0.3, 0);
        conta(p0.x, p0.z * SZ);
        conta(fim.x, Y(fim.z - 0.7, fim.topo) - 2.2);
        conta(fim.x - traco.RAIO_MIRANTE, Y(fim.z, fim.topo));
        // o Cristo ocupa a sobra de altura; em quadro baixo encolhe um pouco, para a trilha não ficar pequena
        const acima = (e) => Y(fim.z - 0.7, fim.topo) - 2.12 - e * (0.99 + ALTO_MON);
        const cabe = (A - 18) / Math.min((L - 18) / (x1 - x0), (A - 18) / (y1 - y0));
        escMon = 1.05;
        while (escMon > 0.74 && y1 - acima(escMon) > cabe * 1.05) escMon -= 0.02;
        conta(fim.x, acima(escMon));
        const kk = Math.min((L - 18) / (x1 - x0), (A - 18) / (y1 - y0));
        k = kk;
        ox = L / 2 - (kk * (x0 + x1)) / 2;
        oy = A / 2 - (kk * (y0 + y1)) / 2;
        pintaFundo();
        if (modoCam === 'peao' && jogo.vez !== null) miraPeao(jogo.vez); else { meta.x = meta.y = 0; meta.zoom = 1; }
        Object.assign(cam, prendeCam(meta));
        sujo = true;
      },
      acorda() { sujo = true; },
      foca(i, jaEstava) {
        if (!jaEstava) mao = false;
        if (i === null) { modoCam = 'geral'; meta.x = meta.y = 0; meta.zoom = 1; } else { modoCam = 'peao'; miraPeao(i); }
        if (jogo.quieto) Object.assign(cam, meta);
        sujo = true;
      },
      festa(agora, roteiro) {
        modoCam = 'geral';
        mao = false;
        meta.x = meta.y = 0; meta.zoom = 1;
        if (jogo.quieto) {
          Object.assign(cam, meta);
          const base = [[-5.4, 9.6, 2.8, 'peonia', 0.7], [5, 10.4, 3.1, 'salgueiro', 1.0], [0, 11.8, 2.4, 'peonia', 0.55], [7.4, 7.6, 2.1, 'aro', 0.6]];
          festa = { parada: true, t0: agora, lista: base.map((f, j) => Object.assign({}, roteiro.lista[j], { x: f[0], y: f[1], raio: f[2], tipo: f[3], t: 5 - f[4], cor: ['#ff7a1a', '#ffe6a8', '#43e0c8', '#ffffff'][j], cor2: '#ffe6a8' })) };
        } else festa = { t0: agora, lista: roteiro.lista, fim: Math.min(roteiro.fim, 40) };
        sujo = true;
      },
      acabaFesta() { festa = null; sujo = true; },
      gesto(tipo, a, b) {
        mao = true;
        modoCam = 'livre';
        if (tipo === 'arrasta') { meta.x -= a / cam.zoom; meta.y -= b / cam.zoom; } else meta.zoom *= a;
        Object.assign(cam, prendeCam(meta));
        sujo = true;
      },
      noGeral: () => modoCam === 'geral' && !mao,
      arrastaLivre: () => meta.zoom > 1.05,
      quadro(agora, mexendo) {
        const dt = limita((agora - ultimo) / 1000, 0, 0.1);
        ultimo = agora;
        if (modoCam === 'peao' && jogo.vez !== null) miraPeao(jogo.vez);
        let anda = false;
        const f = 1 - Math.exp(-dt * 5);
        ['x', 'y', 'zoom'].forEach((c) => {
          const d = meta[c] - cam[c];
          if (Math.abs(d) < (c === 'zoom' ? 0.002 : 0.12)) cam[c] = meta[c];
          else { cam[c] += d * f; anda = true; }
        });
        prendeCam(cam);
        tempo = festa ? (festa.parada ? 5 : (agora - festa.t0) / 1000) : 0;
        const comFogo = !!festa && !festa.parada;
        if (comFogo && tempo > festa.fim) festa = null;
        if (sujo || anda || mexendo || comFogo) { pinta(tempo); sujo = false; }
        return anda || mexendo || comFogo ? 0 : -1;
      },
      destroi() { fundo = null; },
      _: { cam, meta },
    };
  }

  /* ------------------------------------------------------------------ */
  /* 4. Condutor: posições, fila de movimentos, relógio                   */
  /* ------------------------------------------------------------------ */

  const PASSO_MAX = 300; // ms por casa, quando são poucas
  const TEMPO_MAX = 5400; // ms por chamada de anda, somados todos os peões
  const PAUSA = 240; // entre um peão e o seguinte
  const ESPERA_FOTO = 1000; // ms que uma caminhada espera as imagens do começo do filme; depois sai assim mesmo

  function criar(elemento, opcoes) {
    const op = opcoes || {};
    const casas = Math.max(6, Math.round(Number(op.casas)) || 80);
    const inteiro = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
    const naFaixa = (v) => limita(inteiro(v), 0, casas);
    const equipes = (op.equipes && op.equipes.length ? op.equipes : [{ nome: 'Equipe 1', cor: '#e8412c' }]).slice(0, SIMBOLOS.length)
      .map((e, i) => ({ nome: String((e && e.nome) || 'Equipe ' + (i + 1)), cor: /^#[0-9a-f]{6}$/i.test(e && e.cor) ? e.cor : corDeReserva(e && e.cor, i), simbolo: formaDe(e, i) }));
    const tracoComum = criaTracado(casas);
    let traco = tracoComum;
    const jogo = {
      traco, casas, equipes, quieto: !!op.quieto, vez: null,
      interroga: (op.interroga || []).map(inteiro).filter((n) => n > 0 && n < casas),
      peoes: equipes.map((e, i) => novoPeao(i)),
      viagem: null, // o `anda` que está acontecendo, com os horários dos saltos (a vista de foto faz dele um filme)
    };

    const doc = raiz.document;
    const agoraMs = () => (raiz.performance && raiz.performance.now ? raiz.performance.now() : Date.now());
    const pedeQuadro = (f) => (raiz.requestAnimationFrame ? raiz.requestAnimationFrame(f) : raiz.setTimeout(() => f(agoraMs()), 16));
    const largaQuadro = (id) => (raiz.cancelAnimationFrame ? raiz.cancelAnimationFrame(id) : raiz.clearTimeout(id));

    let vista = null;
    let tela = null;
    let soltaGestos = null;
    let destruido = false;
    let pausado = false;
    let naTela = true;
    let idQuadro = 0;
    let idEspera = 0;
    let antes = 0;
    let tamanho = [0, 0];
    const fila = [];
    let tarefa = null;
    let assentando = false;

    /**
     * O observador de interseção avisa com atraso. Quando a página acaba de mostrar o tabuleiro e já
     * chama `anda`, é preciso medir na hora, senão os peões chegariam sem pular.
     */
    const confereNaTela = () => {
      if (naTela || !elemento.getBoundingClientRect) return;
      const r = elemento.getBoundingClientRect();
      if (r.width > 8 && r.height > 8 && r.bottom > 0 && r.right > 0 && r.top < (raiz.innerHeight || 1e9) && r.left < (raiz.innerWidth || 1e9)) naTela = true;
    };
    const visivel = () => !pausado && naTela && !(doc && doc.visibilityState === 'hidden');

    /* ---------- peões ---------- */
    /** Recalcula o lugar de cada peão na casa em que está. */
    const arruma = () => {
      const porCasa = new Map();
      jogo.peoes.forEach((p) => { if (!porCasa.has(p.casa)) porCasa.set(p.casa, []); porCasa.get(p.casa).push(p); });
      porCasa.forEach((lista, casa) => {
        const c = traco.lista[casa];
        const l = lugares(traco, casa, lista.length);
        lista.sort((a, b) => a.eq - b.eq).forEach((p, i) => {
          const [u, v] = l.v[i];
          p.alvo.x = c.x + c.nx * u + c.tx * v;
          p.alvo.z = c.z + c.nz * u + c.tz * v;
          p.alvo.y = c.topo;
          p.alvo.esc = l.esc;
        });
      });
      assentando = true;
    };
    const crava = (p) => { p.x = p.alvo.x; p.y = p.chao = p.alvo.y; p.z = p.alvo.z; p.esc = p.alvo.esc; p.estica = 1; p.pouso = -1e9; };
    const cravaTodos = () => { arruma(); jogo.peoes.forEach(crava); assentando = false; };

    const rotula = () => {
      if (!tela) return;
      tela.setAttribute('role', 'img');
      tela.setAttribute('aria-label', 'Tabuleiro em volta do lago. ' + jogo.peoes.map((p) => equipes[p.eq].nome + ': ' + (p.casa === 0 ? 'na saída' : p.casa === casas ? 'na chegada' : 'casa ' + p.casa)).join('. ') + '. A chegada fica aos pés do Cristo de Laranjeiras.');
    };

    /* ---------- fila de anda ---------- */
    /** Leva uma tarefa ao fim na hora: posição exata e promessa cumprida. */
    const conclui = (t) => {
      if (t.pronta) return;
      t.pronta = true;
      if (jogo.viagem === t) jogo.viagem = null;
      raiz.clearTimeout(t.guarda);
      t.movimentos.forEach((m) => { jogo.peoes[m.eq].casa = m.para; });
      if (tarefa === t) tarefa = null;
      const i = fila.indexOf(t);
      if (i >= 0) fila.splice(i, 1);
    };
    const encerra = (t) => { conclui(t); if (t.destaque !== undefined) jogo.vez = t.destaque; try { rotula(); } catch (e) { /* só o rótulo */ } t.resolve(); };
    const concluiTudo = () => {
      const lista = (tarefa ? [tarefa] : []).concat(fila);
      lista.forEach(conclui);
      cravaTodos();
      try { rotula(); } catch (e) { /* só o rótulo */ }
      lista.forEach((t) => t.resolve());
    };
    const comeca = (t, agora) => {
      tarefa = t;
      const total = t.movimentos.reduce((s, m) => s + Math.abs(m.para - m.de), 0);
      const pausas = PAUSA * Math.max(0, t.movimentos.length - 1);
      const pressa = 1 + fila.length * 0.8;
      const passo = limita((TEMPO_MAX - pausas) / Math.max(1, total), 20, PASSO_MAX) / pressa;
      let quando = 0;
      t.saltos = [];
      t.movimentos.forEach((m, i) => {
        const dir = m.para > m.de ? 1 : -1;
        if (i) quando += PAUSA / pressa;
        for (let c = m.de; c !== m.para; c += dir) {
          t.saltos.push({ eq: m.eq, de: c, para: c + dir, ini: quando, fim: quando + passo, primeiro: c === m.de });
          quando += passo;
        }
      });
      t.inicio = agora;
      t.dura = quando;
      jogo.viagem = t;
      t.i = -1;
      raiz.clearTimeout(t.guarda);
      t.guarda = raiz.setTimeout(() => { if (!t.pronta) { conclui(t); cravaTodos(); encerraSemRepetir(t); acorda(); } }, quando + 1500);
    };
    const encerraSemRepetir = (t) => { try { rotula(); } catch (e) { /* só o rótulo */ } t.resolve(); };

    const iniciaSalto = (t, s, agora) => {
      const p = jogo.peoes[s.eq];
      if (s.primeiro) {
        // o que vale é a casa informada em `de`
        if (p.casa !== s.de) { p.casa = s.de; arruma(); crava(p); }
        if (jogo.vez !== s.eq) { jogo.vez = s.eq; }
        if (vista) vista.foca(s.eq, false);
      }
      s.x = p.x; s.y = p.y; s.z = p.z; s.esc = p.esc;
      p.casa = s.para;
      arruma();
      s.agora = agora;
    };

    /** Avança a animação até `agora`. Devolve true enquanto algo se mexe. */
    const avanca = (agora) => {
      const dt = limita((agora - antes) / 1000, 0, 0.05);
      antes = agora;
      if (!tarefa && fila.length) {
        const t = fila[0];
        if (t.desde === undefined) t.desde = agora;
        if (!(vista && vista.pronto && agora - t.desde < ESPERA_FOTO && !vista.pronto())) comeca(fila.shift(), agora);
      }
      let saltando = null;
      const t = tarefa;
      if (t) {
        const d = agora - t.inicio;
        while (t.i < t.saltos.length) {
          const s = t.i >= 0 ? t.saltos[t.i] : null;
          if (s && d < s.fim) break;
          if (s) {
            const p = jogo.peoes[s.eq];
            crava(p);
            p.pouso = t.inicio + s.fim;
          }
          const prox = t.saltos[t.i + 1];
          if (!prox) { t.i++; break; }
          if (d < prox.ini) break;
          t.i++;
          iniciaSalto(t, prox, agora);
        }
        const s = t.saltos[t.i];
        if (s && d < s.fim) {
          const p = jogo.peoes[s.eq];
          const f = limita((d - s.ini) / (s.fim - s.ini), 0, 1);
          const e = f * f * (3 - 2 * f) * 0.5 + f * 0.5;
          const sobe = 0.62 * traco.tamanhoPeao + Math.abs(p.alvo.y - s.y) * 0.5;
          p.x = mistura(s.x, p.alvo.x, e);
          p.z = mistura(s.z, p.alvo.z, e);
          p.esc = mistura(s.esc, p.alvo.esc, e);
          p.y = mistura(s.y, p.alvo.y, e) + sobe * 4 * e * (1 - e);
          p.chao = e < 0.5 ? s.y : p.alvo.y;
          p.estica = 1 + 0.12 * Math.sin(Math.PI * f);
          saltando = p;
        } else if (t.i >= t.saltos.length) {
          encerra(t);
        }
      }
      // os vizinhos se afastam para dar lugar; o achatamento da queda se desfaz
      let mexe = !!saltando || !!tarefa || fila.length > 0;
      if (assentando || mexe) {
        let resta = false;
        const f = 1 - Math.exp(-dt * 15);
        jogo.peoes.forEach((p) => {
          if (p === saltando) return;
          const q = (agora - p.pouso) / 1000;
          if (q >= 0 && q < 0.42) { p.estica = 1 - 0.26 * Math.exp(-10 * q) * Math.cos(20 * q); resta = true; } else p.estica = 1;
          const dist = Math.abs(p.alvo.x - p.x) + Math.abs(p.alvo.z - p.z) + Math.abs(p.alvo.y - p.y) + Math.abs(p.alvo.esc - p.esc);
          if (dist < 0.004) { p.x = p.alvo.x; p.z = p.alvo.z; p.y = p.chao = p.alvo.y; p.esc = p.alvo.esc; } else {
            p.x += (p.alvo.x - p.x) * f; p.z += (p.alvo.z - p.z) * f; p.y += (p.alvo.y - p.y) * f; p.esc += (p.alvo.esc - p.esc) * f;
            p.chao = p.y;
            resta = true;
          }
        });
        assentando = resta;
        mexe = mexe || resta;
      }
      return mexe;
    };

    /* ---------- laço de desenho ---------- */
    const cancelaLaco = () => {
      if (idQuadro) largaQuadro(idQuadro);
      if (idEspera) raiz.clearTimeout(idEspera);
      idQuadro = idEspera = 0;
    };
    const agenda = (espera) => {
      if (destruido || !visivel() || idQuadro) return;
      if (espera > 0) {
        if (!idEspera) idEspera = raiz.setTimeout(() => { idEspera = 0; agenda(0); }, espera);
        return;
      }
      if (idEspera) { raiz.clearTimeout(idEspera); idEspera = 0; }
      idQuadro = pedeQuadro(quadro);
    };
    function quadro() {
      idQuadro = 0;
      if (destruido || !visivel()) return;
      const agora = agoraMs();
      let mexe = false;
      let pede = -1;
      try {
        mexe = avanca(agora);
      } catch (e) {
        concluiTudo();
      }
      if (vista && tamanho[0] > 0) {
        try {
          pede = vista.quadro(agora, mexe);
        } catch (e) {
          trocaParaPlano(e);
          pede = 0;
        }
      }
      if (mexe || pede === 0) agenda(0);
      else if (pede > 0) agenda(pede);
    }
    const acorda = () => {
      confereNaTela();
      // no plano aproximado, um dedo também arrasta na vertical; fora disso a página rola
      if (tela) tela.style.touchAction = vista && vista.arrastaLivre && vista.arrastaLivre() ? 'none' : 'pan-y';
      if (vista && vista.acorda) vista.acorda(agoraMs());
      agenda(0);
    };

    /* ---------- vistas ---------- */
    const novaTela = () => {
      const c = doc.createElement('canvas');
      // fora do fluxo: o tamanho do canvas nunca empurra o do quadro
      Object.assign(c.style, { display: 'block', position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', outline: 'none', userSelect: 'none', webkitUserSelect: 'none', webkitTapHighlightColor: 'transparent' });
      return c;
    };
    let perdas = []; // horas em que o desenho da foto se perdeu
    let perdeuFora = false; // perdeu com a página ou o tabuleiro escondidos: refaz só na volta
    const aoPerder = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (destruido || (e && e.target && tela && e.target !== tela)) return;
      if (vista && vista.tipo === 'foto' && !visivel()) { perdeuFora = true; return; }
      recupera();
    };
    /** O iPhone tira o desenho de quem sai para outro aplicativo e volta: a foto renasce num quadro novo. Três perdas em 20 s: vale o 3D. */
    function recupera() {
      perdeuFora = false;
      if (destruido || !vista) return;
      if (vista.tipo === 'foto') {
        const agora = agoraMs();
        perdas = perdas.filter((t) => agora - t < 20000).concat(agora);
        if (perdas.length === 1) vezesDaFoto = 0;
        if (perdas.length <= 2 && tentaFoto()) {
          if (emFesta) { try { vista.festa(emFesta.t0, emFesta.roteiro); } catch (e) { trocaParaPlano(e); } }
          acorda();
          return;
        }
      }
      trocaParaPlano(new Error('contexto perdido'));
    }
    /** Na volta, o aviso de perda às vezes atrasa ou nem vem: pergunta à placa. */
    const confereDesenho = () => {
      if (destruido || !vista || vista.tipo !== 'foto' || !visivel()) return;
      if (perdeuFora || (vista.perdido && vista.perdido())) recupera();
    };
    /** Troca a curva da trilha e leva os peões, até quem está no meio de um salto, para os lugares novos. */
    const trocaTraco = (novo) => {
      if (traco === novo) return;
      traco = jogo.traco = novo;
      cravaTodos();
      const s = tarefa && tarefa.saltos[tarefa.i];
      if (s) { const p = jogo.peoes[s.eq]; s.x = p.x; s.y = p.y; s.z = p.z; s.esc = p.esc; }
    };
    let tracoFoto = null;
    /** O que a vista de foto precisa, ou null quando não há cenário fotografado. */
    const materialDaFoto = () => {
      const V = raiz.VistaFoto;
      if (!V || op.modo === '3d' || op.modo === 'plano') return null;
      return op.foto || V.daPagina();
    };
    let vezesDaFoto = 0;
    /** Devolve true se a vista de foto entrou no ar. */
    function tentaFoto() {
      let m = null;
      try { m = materialDaFoto(); } catch (e) { /* sem cenário */ }
      if (!m || vezesDaFoto >= 5) return false;
      vezesDaFoto++;
      const eraTraco = traco;
      try {
        if (!tracoFoto) tracoFoto = m.traco === 'real' && raiz.TracoReal ? raiz.TracoReal.cria(casas) : criaTracado(80, casas);
        trocaTraco(tracoFoto);
        ligaVista((j, el, c) => {
          const v = raiz.VistaFoto.cria(j, el, c, Object.assign({
            desenhaSimbolo, lugares, lugarDoMonumento, postes: lugaresDosPostes(tracoFoto),
            avisa: () => { if (vista === v) acorda(); },
            desiste: (motivo) => { if (vista === v) trocaParaPlano(motivo); },
          }, m));
          return v;
        });
        T.motivo = '';
        return true;
      } catch (e) {
        T.motivo = String((e && e.message) || e);
        if (vista && vista.tipo === 'foto') desligaVista();
        trocaTraco(vista ? eraTraco : tracoComum);
        return false;
      }
    }
    const ligaVista = (criaVista) => {
      const c = novaTela();
      const v = criaVista(jogo, elemento, c); // se der erro, nada foi trocado
      if (tela) desligaVista();
      tela = c;
      vista = v;
      if (raiz.getComputedStyle && raiz.getComputedStyle(elemento).position === 'static') elemento.style.position = 'relative';
      elemento.appendChild(c);
      if (v.tipo !== 'plano') c.addEventListener('webglcontextlost', aoPerder, false);
      soltaGestos = ligaGestos(c, {
        arrasta: (dx, dy, inclina) => { if (vista) { vista.gesto('arrasta', dx, dy, inclina); acorda(); } },
        aproxima: (f) => { if (vista && Number.isFinite(f) && f > 0) { vista.gesto('aproxima', f); acorda(); } },
        toqueDuplo: () => {
          if (!vista) return;
          vista.foca(vista.noGeral() && jogo.vez !== null ? jogo.vez : null, false);
          acorda();
        },
      });
      tamanho = [0, 0];
      mede();
      rotula();
    };
    function desligaVista() {
      if (soltaGestos) soltaGestos();
      soltaGestos = null;
      if (tela) {
        tela.removeEventListener('webglcontextlost', aoPerder, false);
        if (tela.parentNode) tela.parentNode.removeChild(tela);
      }
      if (vista) { try { vista.destroi(); } catch (e) { /* já estava perdida */ } }
      vista = null;
      tela = null;
    }
    let emFesta = null;
    let fotoCaiu = false; // a foto saiu do ar; quando o tabuleiro reabrir com as imagens prontas, tenta de novo
    function trocaParaPlano(motivo) {
      if (destruido) return;
      T.motivo = String((motivo && motivo.message) || motivo || '');
      if (vista && vista.tipo === 'plano') { desligaVista(); return; } // nem o plano deu: o jogo segue pelo texto
      const vez = jogo.vez;
      const ia = !!tarefa;
      const eraFoto = !!vista && vista.tipo === 'foto';
      if (eraFoto) fotoCaiu = true;
      try {
        if (eraFoto) { desligaVista(); trocaTraco(tracoComum); }
        let deu = false;
        if (eraFoto) { try { ligaVista(criaVista3D); deu = true; } catch (e) { T.motivo += ' / ' + ((e && e.message) || e); if (tela) desligaVista(); } }
        if (!deu) ligaVista(criaVistaPlana);
        if (vez !== null && ia) vista.foca(vez, false);
        if (emFesta) vista.festa(emFesta.t0, emFesta.roteiro);
      } catch (e) {
        desligaVista();
      }
      agenda(0);
    }
    function mede() {
      if (!vista) return;
      const r = elemento.getBoundingClientRect ? elemento.getBoundingClientRect() : {};
      const l = Math.round(elemento.clientWidth || r.width || 0);
      const a = Math.round(elemento.clientHeight || r.height || 0);
      if (l < 8 || a < 8 || (l === tamanho[0] && a === tamanho[1])) return;
      tamanho = [l, a];
      vista.redimensiona(l, a, raiz.devicePixelRatio || 1);
    }

    /* ---------- o que a página usa ---------- */
    const T = {
      motivo: '',
      get modo() { return vista ? vista.tipo : 'nenhum'; },
      posiciona(pos) {
        if (destruido) return;
        const espera = (tarefa ? [tarefa] : []).concat(fila);
        espera.forEach(conclui);
        (pos || []).slice(0, equipes.length).forEach((c, i) => { jogo.peoes[i].casa = naFaixa(c); });
        cravaTodos();
        rotula();
        if (emFesta && !jogo.peoes.some((p) => p.casa === casas)) { emFesta = null; if (vista) vista.acabaFesta(); }
        espera.forEach((t) => t.resolve());
        acorda();
      },
      /** `opcoes.destaque` = a equipe que acertou: anda por último e o filme termina nela. */
      anda(movimentos, opcoes) {
        return new Promise((resolve) => {
          const lista = (Array.isArray(movimentos) ? movimentos : [movimentos])
            .filter((m) => m && Number.isInteger(Number(m.eq)) && jogo.peoes[Number(m.eq)])
            .map((m) => ({ eq: Number(m.eq), de: naFaixa(m.de === undefined || m.de === null ? jogo.peoes[Number(m.eq)].casa : m.de), para: naFaixa(m.para) }));
          if (destruido || !lista.length) { resolve(); return; }
          const destaque = opcoes && lista.some((m) => m.eq === opcoes.destaque && m.de !== m.para) ? opcoes.destaque : undefined;
          // dois na última casa: a ordem é a da regra, quem venceu chega primeiro
          if (destaque !== undefined && new Set(lista.map((m) => m.eq)).size === lista.length && lista.filter((m) => m.para === casas).length < 2) lista.sort((a, b) => (a.eq === destaque) - (b.eq === destaque));
          const t = { movimentos: lista, destaque, resolve, pronta: false, saltos: [], guarda: 0 };
          fila.push(t);
          confereNaTela();
          confereDesenho();
          if (vista && vista.antecipa && fila.length === 1 && !tarefa) { try { vista.antecipa(lista, destaque); } catch (e) { trocaParaPlano(e); } }
          if (tamanho[0] === 0) { try { mede(); } catch (e) { trocaParaPlano(e); } }
          if (jogo.quieto || !vista || !visivel() || tamanho[0] === 0) {
            const ultimo = destaque === undefined ? lista[lista.length - 1].eq : destaque;
            concluiTudo();
            jogo.vez = ultimo;
            if (vista) { try { vista.foca(ultimo, false, true); } catch (e) { trocaParaPlano(e); } }
            acorda();
            return;
          }
          // garantia: mesmo que nenhum quadro venha, a espera na fila também tem fim
          t.guarda = raiz.setTimeout(() => { if (!t.pronta) { concluiTudo(); acorda(); } }, 7500 * (fila.length + (tarefa ? 1 : 0)));
          acorda();
        });
      },
      foca(eq) {
        if (destruido) return;
        const i = eq === null || eq === undefined || !jogo.peoes[eq] ? null : Number(eq);
        const jaEstava = i !== null && i === jogo.vez;
        jogo.vez = i;
        if (vista) { try { vista.foca(i, jaEstava); } catch (e) { trocaParaPlano(e); } }
        acorda();
      },
      festa(eq) {
        if (destruido) return;
        if (tarefa || fila.length) concluiTudo();
        jogo.vez = jogo.peoes[eq] ? Number(eq) : jogo.vez;
        emFesta = { t0: agoraMs(), roteiro: roteiroDosFogos(2027 + (Number(eq) || 0) * 31) };
        if (vista) { try { vista.festa(emFesta.t0, emFesta.roteiro); } catch (e) { trocaParaPlano(e); } }
        acorda();
      },
      redimensiona() {
        if (destruido) return;
        try { mede(); } catch (e) { trocaParaPlano(e); }
        acorda();
      },
      pausa(sim) {
        if (destruido) return;
        pausado = !!sim;
        if (pausado) {
          concluiTudo();
          cancelaLaco();
          if (vista && vista.dorme) { try { vista.dorme(); } catch (e) { perdeuFora = vista.tipo === 'foto'; } }
        } else {
          antes = agoraMs();
          confereDesenho();
          if (vista && vista.tipo !== 'foto' && fotoCaiu && raiz.VistaFoto && raiz.VistaFoto.chegou && raiz.VistaFoto.chegou() && tentaFoto()) fotoCaiu = false;
          acorda();
        }
      },
      destroi() {
        if (destruido) return;
        concluiTudo();
        destruido = true;
        cancelaLaco();
        if (observaTamanho) observaTamanho.disconnect();
        if (observaTela) observaTela.disconnect();
        if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', aoMudarAba);
        desligaVista();
      },
      /** Para conferência e testes. */
      depura: () => ({ casas: jogo.peoes.map((p) => p.casa), peoes: jogo.peoes, traco, jogo, vista, fila: fila.length + (tarefa ? 1 : 0), quadroPendente: !!(idQuadro || idEspera) }),
    };

    const aoMudarAba = () => {
      if (doc.visibilityState === 'hidden') { concluiTudo(); cancelaLaco(); } else { antes = agoraMs(); confereDesenho(); acorda(); }
    };
    let observaTamanho = null;
    let observaTela = null;

    (op.pos || []).slice(0, equipes.length).forEach((c, i) => { jogo.peoes[i].casa = naFaixa(c); });
    cravaTodos();
    antes = agoraMs();
    if (op.modo !== 'plano') {
      if (!tentaFoto()) try { ligaVista(criaVista3D); } catch (e) { T.motivo = String((e && e.message) || e); if (tela) desligaVista(); }
    }
    if (!vista) { try { ligaVista(criaVistaPlana); } catch (e) { T.motivo += ' / ' + ((e && e.message) || e); if (tela) desligaVista(); } }

    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', aoMudarAba);
    if (raiz.ResizeObserver) { observaTamanho = new raiz.ResizeObserver(() => T.redimensiona()); observaTamanho.observe(elemento); }
    if (raiz.IntersectionObserver) {
      observaTela = new raiz.IntersectionObserver((l) => {
        const agoraNaTela = l[l.length - 1].isIntersecting;
        if (agoraNaTela === naTela) return;
        naTela = agoraNaTela;
        if (!naTela) { concluiTudo(); cancelaLaco(); } else { antes = agoraMs(); acorda(); }
      });
      observaTela.observe(elemento);
    }
    acorda();
    return T;
  }

  /** Cores fora do formato #rrggbb: tenta o navegador; senão usa uma das de reserva. */
  function corDeReserva(texto, i) {
    const reserva = ['#e8412c', '#ffc62e', '#2f7fe0', '#2fae5b', '#f4f1e8', '#1c2b33', '#a884ff', '#f0413a', '#17c9a6', '#bd7f4f'];
    try {
      const c = raiz.document.createElement('canvas').getContext('2d');
      c.fillStyle = '#010203';
      c.fillStyle = String(texto);
      if (/^#[0-9a-f]{6}$/i.test(c.fillStyle) && c.fillStyle !== '#010203') return c.fillStyle;
    } catch (e) { /* sem canvas: usa a reserva */ }
    return reserva[i % reserva.length];
  }

  const Tabuleiro = { criar, SIMBOLOS, desenhaSimbolo };
  if (typeof module !== 'undefined' && module.exports) module.exports = Object.assign(Tabuleiro, { _teste: { criaTracado, lugares, RAIO_BASE, roteiroDosFogos } });
  raiz.Tabuleiro = Tabuleiro;
})(typeof window !== 'undefined' ? window : globalThis);
