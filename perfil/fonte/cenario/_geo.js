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

  const SIMBOLOS = ['circulo', 'quadrado', 'triangulo', 'estrela', 'cruz', 'losango'];
  /** A equipe pode dizer a própria `forma` (um dos nomes acima); sem isso vale a ordem. */
  const formaDe = (equipe, i) => { const k = SIMBOLOS.indexOf(equipe && equipe.forma); return k >= 0 ? k : i % 6; };

  /** Símbolo de cada equipe (para quem não distingue as cores). Serve ao 3D, ao plano e à página. */
  function desenhaSimbolo(ctx, indice, x, y, r) {
    ctx.beginPath();
    switch (SIMBOLOS[((indice % 6) + 6) % 6]) {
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
   */
  function criaTracado(casas) {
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
      const r = n <= 3 ? 0.62 : 0.86;
      const v = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * VOLTA + 0.5;
        v.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return { esc: n <= 3 ? 1 : 0.92, v };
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
    const m = { x: fim.x + 0.6, y: fim.topo + 1.95, z: fim.z - 6.1, raio: 2.9, anel: 1.44, corpo: 2.25 };
    m.pe = 1.3; // onde os anéis nascem
    m.pisa = m.pe + m.anel * 2 + 0.05; // onde o Cristo pisa
    m.topo = m.y + m.pisa + m.corpo;
    return m;
  }


module.exports={criaTracado,lugares,lugaresDosPostes,lugaresDasFlores,lugarDoMonumento};
