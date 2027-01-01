/*
 * Imagens e provas da vista de foto, sem navegador:
 *   xvfb-run -a -s "-ac -screen 0 1600x1024x24" node teste/tabuleiro/foto.js [filtro]
 * Se cenario/img/ ainda não tem a imagem de uma câmera, usa um fundo provisório desenhado com a mesma câmera.
 * Cada cena roda num processo à parte. PASTA muda o lugar das imagens; CENARIO, a pasta das câmeras.
 */
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const PASTA = process.env.PASTA || path.join(__dirname, 'img-foto');
const CEN = process.env.CENARIO || path.join(__dirname, '../../cenario2'); // CENARIO: outra pasta com cameras.json e img/
const REAL = /cenario2\/?$/.test(CEN);
const EQ = [
  { nome: 'Branco', cor: '#ffffff', forma: 'circulo' }, { nome: 'Laranja', cor: '#ff8a1f', forma: 'quadrado' }, { nome: 'Amarelo', cor: '#ffdd3c', forma: 'triangulo' },
  { nome: 'Rosa', cor: '#ff6fae', forma: 'estrela' }, { nome: 'Azul-claro', cor: '#7cc8ff', forma: 'cruz' }, { nome: 'Verde-limão', cor: '#b9e62a', forma: 'losango' },
  { nome: 'Roxo', cor: '#a884ff', forma: 'coracao' }, { nome: 'Vermelho', cor: '#f0413a', forma: 'lua' },
  { nome: 'Verde-água', cor: '#17c9a6', forma: 'ampulheta' }, { nome: 'Marrom', cor: '#bd7f4f', forma: 'raio' },
];
const inter = (n) => { const l = []; for (let i = 7; i < n - 2; i += 9) l.push(i); return l; };
const anda = (m, ms) => async (T, amb, passa) => { T.anda(m); await passa(ms); };
const CENAS = {
  geral80: { l: 390, a: 640, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  geral50: { l: 390, a: 640, casas: 50, pos: [3, 9, 17, 24, 31, 40] },
  geral120: { l: 390, a: 640, casas: 120, pos: [14, 30, 52, 77, 96, 111] },
  geral80b: { l: 390, a: 500, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  geral1: { l: 390, a: 500, casas: 80, pos: [12] },
  geral4: { l: 390, a: 640, casas: 80, pos: [12, 12, 33, 41] },
  largo: { l: 1200, a: 600, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  largoAnda: { l: 1200, a: 600, casas: 80, pos: [12, 27, 33, 41, 52, 66], f: anda([{ eq: 1, de: 27, para: 38 }], 1800) },
  comprido: { l: 390, a: 800, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  saida6: { l: 390, a: 640, casas: 80, pos: [0, 0, 0, 0, 0, 0] },
  junto6: { l: 390, a: 640, casas: 80, pos: [23, 23, 23, 23, 23, 23], f: async (T, amb, passa) => { T.foca(2); await passa(1500); } },
  junto120: { l: 390, a: 640, casas: 120, pos: [23, 23, 23, 23, 23, 23], f: async (T, amb, passa) => { T.foca(2); await passa(1500); } },
  // com oito (e sete) participantes
  geral10: { l: 390, a: 640, casas: 80, pos: [4, 12, 19, 27, 33, 41, 47, 52, 60, 71] },
  saida10: { l: 390, a: 640, casas: 80, pos: Array(10).fill(0), f: async (T, amb, passa) => { T.foca(7); await passa(1500); } },
  junto10: { l: 390, a: 640, casas: 80, pos: Array(10).fill(33), f: async (T, amb, passa) => { T.foca(6); await passa(1500); } },
  junto10x120: { l: 390, a: 640, casas: 120, pos: Array(10).fill(50), f: async (T, amb, passa) => { T.foca(6); await passa(1500); } },
  chega10: { l: 390, a: 640, casas: 80, pos: Array(10).fill(80), f: async (T, amb, passa) => { T.festa(6); await passa(8900); } },
  geral8: { l: 390, a: 640, casas: 80, pos: [4, 12, 27, 33, 41, 52, 60, 71] },
  geral8x120: { l: 390, a: 640, casas: 120, pos: [6, 14, 30, 52, 60, 77, 96, 111] },
  saida8: { l: 390, a: 640, casas: 80, pos: [0, 0, 0, 0, 0, 0, 0, 0] },
  saida8perto: { l: 390, a: 640, casas: 80, pos: [0, 0, 0, 0, 0, 0, 0, 0], f: async (T, amb, passa) => { T.foca(7); await passa(1500); } },
  junto8: { l: 390, a: 640, casas: 80, pos: [33, 33, 33, 33, 33, 33, 33, 33], f: async (T, amb, passa) => { T.foca(6); await passa(1500); } },
  junto8x50: { l: 390, a: 640, casas: 50, pos: [21, 21, 21, 21, 21, 21, 21, 21], f: async (T, amb, passa) => { T.foca(6); await passa(1500); } },
  junto8x120: { l: 390, a: 640, casas: 120, pos: [50, 50, 50, 50, 50, 50, 50, 50], f: async (T, amb, passa) => { T.foca(6); await passa(1500); } },
  junto7: { l: 390, a: 640, casas: 80, pos: [55, 55, 55, 55, 55, 55, 55], f: async (T, amb, passa) => { T.foca(6); await passa(1500); } },
  juntoGeral8: { l: 390, a: 640, casas: 80, pos: [54, 54, 54, 54, 54, 54, 54, 54] },
  fila8: { l: 390, a: 640, casas: 80, pos: [33, 33, 33, 34, 34, 34, 35, 35], f: async (T, amb, passa) => { T.foca(3); await passa(1500); } },
  chega8: { l: 390, a: 640, casas: 80, pos: [80, 80, 80, 80, 80, 80, 80, 80], f: async (T, amb, passa) => { T.festa(6); await passa(8900); } },
  chega7: { l: 390, a: 640, casas: 80, pos: [80, 80, 80, 80, 80, 80, 80], f: async (T, amb, passa) => { T.festa(6); await passa(8900); } },
  chegaAnda8: { l: 390, a: 640, casas: 80, pos: [80, 80, 80, 80, 80, 80, 80, 74], f: anda([{ eq: 7, de: 74, para: 80 }], 2500) },
  perto1: { l: 390, a: 640, casas: 80, pos: [3], f: anda([{ eq: 0, de: 3, para: 10 }], 1300) },
  perto4: { l: 390, a: 500, casas: 80, pos: [30, 33, 36, 36], f: anda([{ eq: 0, de: 30, para: 38 }], 1500) },
  perto6: { l: 390, a: 640, casas: 80, pos: [50, 53, 55, 55, 55, 60], f: anda([{ eq: 0, de: 50, para: 57 }], 1600) },
  perto50: { l: 390, a: 640, casas: 50, pos: [10, 13, 15, 15], f: anda([{ eq: 0, de: 10, para: 16 }], 1200) },
  perto120: { l: 390, a: 640, casas: 120, pos: [90, 93, 95, 95], f: anda([{ eq: 0, de: 90, para: 98 }], 1500) },
  corte: { l: 390, a: 640, casas: 80, pos: [5, 15, 17], f: async (T, amb, passa) => { T.anda([{ eq: 0, de: 5, para: 23 }]); let n = T.depura().vista.info().camera, k = 0; for (let i = 0; i < 400 && k < 2; i++) { await passa(16); const m = T.depura().vista.info().camera; if (m !== n) { n = m; k++; } } await passa(100); } },
  chega1: { l: 390, a: 640, casas: 80, pos: [74], f: anda([{ eq: 0, de: 74, para: 80 }], 3200) },
  chega4: { l: 390, a: 500, casas: 80, pos: [80, 75, 72, 66], f: async (T, amb, passa) => { T.festa(0); await passa(4300); } },
  chega6: { l: 390, a: 640, casas: 80, pos: [80, 80, 80, 80, 80, 80], f: async (T, amb, passa) => { T.festa(3); await passa(8900); } },
  chegaLargo: { l: 1200, a: 600, casas: 80, pos: [80, 72, 60], f: async (T, amb, passa) => { T.festa(0); await passa(6000); } },
  quietoFesta: { l: 390, a: 640, casas: 80, quieto: true, pos: [80, 72, 60], f: async (T, amb, passa) => { T.festa(0); await passa(300); } },
  fogoGeral: { l: 390, a: 640, casas: 80, pos: [12, 27, 33], f: async (T, amb, passa) => { const v = T.depura().vista._, t = v.relogio(); v.soltaNoCeu(t + 0.9, -0.75, 0.6, 0.15, 'crisantemo', 4, 3, 5); v.soltaNoCeu(t + 1.2, 0.7, 0.8, 0.13, 'peonia', 2, 1, 9); await passa(1900); } },
  baixo: { l: 390, a: 520, casas: 80, pos: [12, 27, 33, 41, 52, 66], f: async (T, amb, passa) => { T.foca(1); T.depura().vista.foca(null); await passa(900); } },
  alto: { l: 390, a: 700, casas: 80, pos: [12, 13, 33, 33, 52, 80], f: async (T, amb, passa) => { T.foca(1); T.depura().vista.foca(null); await passa(900); } },
  protagonista: { l: 390, a: 640, casas: 80, pos: [12, 27, 33], f: async (T, amb, passa) => { T.anda([{ eq: 1, de: 27, para: 41 }, { eq: 2, de: 33, para: 39 }], { destaque: 1 }); await passa(6600); } },
  meio: { l: 390, a: 640, casas: 80, pos: [12, 27, 33], f: async (T, amb, passa) => { T.anda([{ eq: 1, de: 27, para: 46 }], { destaque: 1 }); await passa(2900); } },
  pertoFila: { l: 390, a: 640, casas: 80, pos: [15, 17, 17, 18, 20, 16], f: async (T, amb, passa) => { T.foca(1); await passa(1800); } },
  pertoAnda: { l: 390, a: 640, casas: 80, pos: [15, 17, 14, 18, 20, 21], f: async (T, amb, passa) => { T.anda([{ eq: 2, de: 14, para: 19 }], { destaque: 2 }); await passa(1100); } },
  juntoGeral: { l: 390, a: 640, casas: 80, pos: [54, 54, 54, 54, 54, 54] },
  zoom: { l: 390, a: 640, casas: 80, pos: [12, 27, 33, 41, 52, 66], f: async (T, amb, passa) => { const v = T.depura().vista; v.gesto('aproxima', 2.2); v.gesto('arrasta', 160, 0, true); await passa(1500); } },
  semFoto: { l: 390, a: 640, casas: 80, pos: [12, 27, 33, 41, 52, 66], semImagem: true },
  provaGeral: { l: 390, a: 520, casas: 80, pos: [40], prova: 'geral' },
};

/** Fundo provisório: terreno, água e trilha em cor lisa, desenhados ponto a ponto com a câmera do contrato. */
function provisorio(c, traco, createCanvas) {
  const W = Math.round(c.larg / 3), H = Math.round(c.alt / 3);
  const cv = createCanvas(W, H), x = cv.getContext('2d'), im = x.createImageData(W, H), d = im.data;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norma = (a) => { const n = Math.hypot(...a); return a.map((v) => v / n); };
  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const fr = norma(sub(c.alvo, c.pos)), di = norma(cruz(fr, [0, 1, 0])), ci = cruz(di, fr), tg = Math.tan((c.fov * Math.PI) / 360);
  const am = []; for (let s = -2.7; s < traco.total; s += 0.12) { const p = traco.naTrilha(s, 0); am.push([p.x, p.z, p.y + 0.2]); }
  const grade = new Map(); am.forEach((p) => { const k = Math.round(p[0]) + ',' + Math.round(p[1]); if (!grade.has(k)) grade.set(k, []); grade.get(k).push(p); });
  const trilha = (px, pz) => { let m = 9, y = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (grade.get((Math.round(px) + i) + ',' + (Math.round(pz) + j)) || []).forEach((p) => { const q = Math.hypot(p[0] - px, p[1] - pz); if (q < m) { m = q; y = p[2]; } }); return [m, y]; };
  const chao = (px, pz) => { const [m, y] = trilha(px, pz); return m < 0.66 ? [y, 1] : [traco.altura(px, pz), 0]; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = ((i + 0.5) / W * 2 - 1) * tg * c.larg / c.alt, v = (1 - (j + 0.5) / H * 2) * tg;
    const r = norma([0, 1, 2].map((k) => fr[k] + di[k] * u + ci[k] * v));
    let cor = [10 + 25 * (1 - r[1]), 20 + 30 * (1 - r[1]), 50 + 30 * (1 - r[1])];
    let t = 1, a = 0;
    for (let n = 0; n < 160; n++) {
      const p = [0, 1, 2].map((k) => c.pos[k] + r[k] * t);
      if (p[1] > 7 && r[1] >= 0) break;
      if (t > 60) break;
      const [h, e] = chao(p[0], p[2]);
      if (p[1] < h + 0.004) {
        let lo = a, hi = t, tipo = e;
        for (let b = 0; b < 12; b++) { const m = (lo + hi) / 2, q = [0, 1, 2].map((k) => c.pos[k] + r[k] * m), [hh, ee] = chao(q[0], q[2]); if (q[1] < hh + 0.004) { hi = m; tipo = ee; } else lo = m; }
        const q = [0, 1, 2].map((k) => c.pos[k] + r[k] * hi);
        const g = 0.8 + 0.2 * Math.sin(q[0] * 9) * Math.sin(q[2] * 11);
        cor = tipo ? [118 * g, 110 * g, 100 * g] : traco.altura(q[0], q[2]) <= 0.001 ? [22, 62, 78] : [30 * g, 62 * g, 34 * g];
        break;
      }
      a = t; t += Math.max(0.05, Math.min(1.2, (p[1] - h) * 0.55));
    }
    const k = (j * W + i) * 4; d[k] = cor[0]; d[k + 1] = cor[1]; d[k + 2] = cor[2]; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return cv;
}

/** cam1..camN (e cam1x50, cam1x120): alguém atravessa o trecho da câmera perto-N; a foto sai com ela no ar, sem passagem no meio. */
const camerasDoArquivo = () => JSON.parse(fs.readFileSync(path.join(CEN, 'cameras.json'), 'utf8'));
camerasDoArquivo().filter((c) => /^perto-/.test(c.nome)).forEach((c) => [80, 50, 120].forEach((casas) => {
  const Tab = require('../../src/tabuleiro.js'); // só as contas do traçado
  const compr = (REAL ? require('../../src/traco-real.js').cria(casas) : Tab._teste.criaTracado(80, casas)).lista[1].compr; // a foto usa a curva de 80 nos três tamanhos
  const casa = (s) => Math.max(0, Math.min(casas, Math.round(s / compr + 0.5)));
  const meio = (c.s0 + c.s1) / 2, de = casa(meio - 3.2), para = casa(meio + 3.2);
  const vizinha = casa(meio + 1.2), outra = casa(meio - 0.6);
  CENAS[c.nome.replace('perto-', 'cam') + (casas === 80 ? '' : 'x' + casas)] = { l: 390, a: 640, casas, pos: [de, vizinha, vizinha, outra], f: async (T, amb, passa) => {
    T.anda([{ eq: 0, de, para }], { destaque: 0 });
    for (let i = 0; i < 300 && T.depura().vista.info().camera !== c.nome; i++) await passa(33);
    if (T.depura().vista.info().camera !== c.nome) console.log(c.nome, 'NÃO ENTROU no ar; ficou', T.depura().vista.info().camera);
    await passa(900);
  } };
}));


/** tira e tiraFim: um quadro a cada tanto da caminhada inteira, em tira/ e tiraFim/, para ver cortes, gente duplicada e saltos. */
const emTira = (nome, movs, destaque, cada, quantos) => async (T, amb, passa, el) => {
  const dir = path.join(PASTA, nome); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  T.anda(movs, { destaque });
  for (let i = 0; i < quantos; i++) { await passa(cada); amb.foto(el, path.join(dir, String(i).padStart(2, '0') + '-' + T.depura().vista.info().camera + '.png')); }
};
CENAS.tira = { l: 390, a: 640, casas: 80, pos: [12, 27, 33, 40], f: emTira('tira', [{ eq: 1, de: 27, para: 46 }, { eq: 2, de: 33, para: 38 }], 1, 420, 24) };
CENAS.tiraFim = { l: 390, a: 640, casas: 80, pos: [68, 74, 79], f: emTira('tiraFim', [{ eq: 0, de: 68, para: 80 }], 0, 420, 16) };

async function roda(nome) {
  const cena = CENAS[nome];
  const { monta, NM } = require('./ambiente.js');
  const { createCanvas, loadImage } = require(NM + '@napi-rs/canvas');
  const amb = monta({ comGL: true, dpr: Number(process.env.DPR) || 2 });
  global.THREE = require(NM + 'three/build/three.min.js');
  const criaEl = document.createElement;
  document.createElement = (t) => { const c = criaEl(t); const g = c.getContext; if (g) c.getContext = (n) => { const r = g(n); amb.preparaGL(); return r; }; return c; };
  if (REAL) { const t = require('../../src/traco-real.js'); global.TracoReal = t; if (typeof window !== 'undefined') window.TracoReal = t; }
  const V = require('../../src/vista-foto.js');
  const Tabuleiro = require('../../src/tabuleiro.js');
  const Gente = require('../../cenario/gente.js');
  const cameras = JSON.parse(fs.readFileSync(path.join(CEN, 'cameras.json'), 'utf8'));
  const traco80 = REAL ? global.TracoReal.cria(80) : Tabuleiro._teste.criaTracado(80);
  const tela = (im, w, h) => { const c = document.createElement('canvas'); c.width = w || im.width; c.height = h || im.height; c.interno.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; };
  let falsas = 0;
  const imagens = { async pega(arq) {
    if (cena.semImagem) return new Promise(() => {});
    const f = path.join(CEN, arq);
    if (!cena.prova && fs.existsSync(f)) return { imagem: tela(await loadImage(f)) };
    const c = cameras.find((k) => k.arquivo === arq);
    if (!c) throw new Error('sem máscara');
    falsas++;
    const g = path.join(PASTA, 'provisorio-' + c.nome + '-' + c.pos.concat(c.alvo, c.fov).join('_') + '.png');
    if (!fs.existsSync(g)) { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(g, provisorio(c, traco80, createCanvas).toBuffer('image/png')); }
    return { imagem: tela(await loadImage(g)) };
  } };
  const el = amb.elemento(cena.l, cena.a);
  const t0 = process.hrtime.bigint();
  const T = Tabuleiro.criar(el, { casas: cena.casas, interroga: inter(cena.casas), equipes: EQ.slice(0, cena.pos.length), pos: cena.pos, modo: 'foto', quieto: !!cena.quieto, foto: { imagens, cameras: cameras.filter((c) => !c.fora), Gente, traco: REAL ? 'real' : undefined } });
  const montagem = Number(process.hrtime.bigint() - t0) / 1e6;
  // o relógio é falso, mas a leitura das imagens é de verdade: dá tempo a ela sem andar o relógio
  const folego = async () => { for (let i = 0; i < 400; i++) { await new Promise((r) => setImmediate(r)); const v = T.depura().vista; if (!v._.fotos || ![...v._.fotos.values()].some((f) => f.estado === 'vindo') || cena.semImagem) break; await new Promise((r) => require('timers').setTimeout(r, 5)); } };
  const passa = async (ms) => { const n = Math.ceil(ms / 33); for (let i = 0; i < n; i++) { amb.passa(ms / n, 33); await folego(); } };
  await folego();
  await passa(600);
  if (cena.f) await cena.f(T, amb, passa, el);
  amb.foto(el, path.join(PASTA, nome + '.png'));
  if (T.motivo) console.log(nome, 'MOTIVO:', T.motivo);
  if (process.env.PLACAS) { const q = T.depura().vista._.placas; console.log(JSON.stringify(q._pts), Array.from(q.geometry.attributes.position.array).slice(0, 48).map((v) => +v.toFixed(2)).join(' '), Array.from(q.geometry.attributes.uv.array).join(' ')); }
  console.log(nome.padEnd(12), T.modo, 'montou em', montagem.toFixed(0), 'ms', falsas ? 'fundo provisório ' + falsas : 'foto', 'erro GL', amb.gl.getError(), JSON.stringify(T.depura().vista.info()));
  process.exit(0);
}

if (process.env.CENA) roda(process.env.CENA).catch((e) => { console.error(e); process.exit(1); });
else {
  const filtro = process.argv.slice(2);
  Object.keys(CENAS).filter((n) => !filtro.length || filtro.includes(n)).forEach((n) => {
    const r = spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { CENA: n }), encoding: 'utf8' });
    process.stdout.write(r.stdout);
    if (r.status) process.stdout.write(n + ' FALHOU\n' + r.stderr.slice(-1800) + '\n');
  });
}
