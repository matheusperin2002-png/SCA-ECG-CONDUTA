/*
 * Fotos do tabuleiro para conferir com os olhos.
 *   xvfb-run -a -s "-ac -screen 0 1280x1024x24" node teste/tabuleiro/fotos.js [filtro]
 * Cada foto roda num processo à parte (headless-gl não gosta de muitos contextos).
 */
const path = require('path');
const { spawnSync } = require('child_process');
const PASTA = process.env.PASTA || path.join(__dirname, 'img');

// as mesmas cores e formas de src/arte.js
const EQ = [
  { nome: 'Branco', cor: '#ffffff', forma: 'circulo' }, { nome: 'Laranja', cor: '#ff8a1f', forma: 'quadrado' }, { nome: 'Amarelo', cor: '#ffdd3c', forma: 'triangulo' },
  { nome: 'Rosa', cor: '#ff6fae', forma: 'estrela' }, { nome: 'Azul-claro', cor: '#7cc8ff', forma: 'cruz' }, { nome: 'Verde-limão', cor: '#b9e62a', forma: 'losango' },
  { nome: 'Roxo', cor: '#a884ff', forma: 'coracao' }, { nome: 'Vermelho', cor: '#f0413a', forma: 'lua' },
  { nome: 'Verde-água', cor: '#17c9a6', forma: 'ampulheta' }, { nome: 'Marrom', cor: '#bd7f4f', forma: 'raio' },
];
const inter = (n) => { const l = []; for (let i = 7; i < n - 2; i += 9) l.push(i); return l; };
const CENAS = {
  geral80: { l: 390, a: 420, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  geral50: { l: 390, a: 420, casas: 50, pos: [3, 9, 17, 24, 31, 40] },
  geral120: { l: 390, a: 420, casas: 120, pos: [14, 30, 52, 77, 96, 111] },
  saida80: { l: 390, a: 420, casas: 80, pos: [0, 0, 0, 0, 0, 0] },
  alto80: { l: 390, a: 640, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  quadrado80: { l: 360, a: 360, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  largo80: { l: 800, a: 600, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  largo120: { l: 800, a: 600, casas: 120, pos: [14, 30, 52, 77, 96, 111] },
  mesa80: { l: 1400, a: 620, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  palco80: { l: 390, a: 540, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  seis: { l: 390, a: 420, casas: 80, pos: [23, 23, 23, 23, 23, 23], f: (T, amb) => { T.foca(2); amb.passa(2500); } },
  seisSaida: { l: 390, a: 420, casas: 80, pos: [0, 0, 0, 0, 0, 0], f: (T, amb) => { T.foca(0); amb.passa(2500); } },
  geral8: { l: 390, a: 420, casas: 80, pos: [4, 12, 27, 33, 41, 52, 60, 71] },
  oito: { l: 390, a: 420, casas: 80, pos: [23, 23, 23, 23, 23, 23, 23, 23], f: (T, amb) => { T.foca(6); amb.passa(2500); } },
  oitoSaida: { l: 390, a: 420, casas: 80, pos: [0, 0, 0, 0, 0, 0, 0, 0], f: (T, amb) => { T.foca(7); amb.passa(2500); } },
  oitoChegada: { l: 390, a: 420, casas: 80, pos: [80, 80, 80, 80, 80, 80, 80, 80], f: (T, amb) => { T.foca(6); amb.passa(2500); } },
  pulo: { l: 390, a: 420, casas: 80, pos: [10, 13, 14, 41, 52, 66], f: (T, amb) => { T.foca(0); amb.passa(1500); T.anda([{ eq: 0, de: 10, para: 17 }]); amb.passa(16 + 300 * 3 + 160); } },
  fogos120: { l: 390, a: 420, casas: 120, pos: [120, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(5200); } },
  subida: { l: 390, a: 420, casas: 80, pos: [70, 71, 74, 41, 52, 66], f: (T, amb) => { T.foca(1); amb.passa(2500); } },
  lateral: { l: 390, a: 420, casas: 80, pos: [58, 19, 60, 41, 52, 66], f: (T, amb) => { T.foca(0); amb.passa(2500); } },
  chegada: { l: 390, a: 420, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.foca(0); amb.passa(2500); } },
  fogos: { l: 390, a: 420, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(4300); } },
  fogos2: { l: 390, a: 420, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(8900); } },
  fogosAlto: { l: 390, a: 640, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(6300); } },
  fogosLargo: { l: 800, a: 600, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(8800); } },
  fogosQuieto: { l: 390, a: 420, casas: 80, quieto: true, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(200); } },
  girado: { l: 390, a: 420, casas: 80, pos: [12, 27, 33, 41, 52, 66], f: (T, amb) => { T.depura().vista.gesto('arrasta', -170, 0, false); amb.passa(2500); } },
  plano80: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [12, 27, 33, 41, 52, 66] },
  plano50: { l: 390, a: 420, casas: 50, modo: 'plano', pos: [3, 9, 17, 24, 31, 40] },
  plano120: { l: 390, a: 420, casas: 120, modo: 'plano', pos: [14, 30, 52, 77, 96, 111] },
  planoAlto: { l: 390, a: 640, casas: 80, modo: 'plano', pos: [12, 27, 33, 41, 52, 66] },
  planoLargo: { l: 800, a: 600, casas: 80, modo: 'plano', pos: [12, 27, 33, 41, 52, 66] },
  planoSeis: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [23, 23, 23, 23, 23, 23], f: (T, amb) => { T.foca(2); amb.passa(2500); } },
  planoGeral8: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [4, 12, 27, 33, 41, 52, 60, 71] },
  planoOito: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [23, 23, 23, 23, 23, 23, 23, 23], f: (T, amb) => { T.foca(6); amb.passa(2500); } },
  planoOitoSaida: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [0, 0, 0, 0, 0, 0, 0, 0], f: (T, amb) => { T.foca(6); amb.passa(2500); } },
  planoOitoChegada: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [80, 80, 80, 80, 80, 80, 80, 80], f: (T, amb) => { T.foca(6); amb.passa(2500); } },
  planoPulo: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [10, 13, 14, 41, 52, 66], f: (T, amb) => { T.foca(0); amb.passa(1500); T.anda([{ eq: 0, de: 10, para: 17 }]); amb.passa(16 + 300 * 3 + 160); } },
  planoFogos: { l: 390, a: 420, casas: 80, modo: 'plano', pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(8900); } },
  // o Cristo da chegada, no tamanho em que o quadro aparece no celular
  'cristo-geral80': { l: 390, a: 500, casas: 80, pos: [12, 27, 33, 41, 52, 66] },
  'cristo-geral50': { l: 390, a: 500, casas: 50, pos: [3, 9, 17, 24, 31, 40] },
  'cristo-geral120': { l: 390, a: 500, casas: 120, pos: [14, 30, 52, 77, 96, 111] },
  'cristo-chegada': { l: 390, a: 500, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.foca(0); amb.passa(2500); } },
  'cristo-chegada6': { l: 390, a: 500, casas: 80, pos: [80, 80, 80, 80, 80, 80], f: (T, amb) => { T.foca(0); amb.passa(2500); } },
  'cristo-fogos': { l: 390, a: 500, casas: 80, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(8900); } },
  'cristo-fogosQuieto': { l: 390, a: 500, casas: 80, quieto: true, pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(200); } },
  'cristo-plano': { l: 390, a: 500, casas: 80, modo: 'plano', pos: [12, 27, 33, 41, 52, 66] },
  'cristo-planoFogos': { l: 390, a: 500, casas: 80, modo: 'plano', pos: [80, 72, 60, 41, 52, 66], f: (T, amb) => { T.festa(0); amb.passa(8900); } },
};

if (process.env.CENA) {
  const nome = process.env.CENA;
  const cena = CENAS[nome];
  const { monta, NM } = require('./ambiente.js');
  const amb = monta({ comGL: cena.modo !== 'plano', dpr: Number(process.env.DPR) || 2 });
  global.THREE = require(NM + 'three/build/three.min.js');
  // o contexto precisa ser preparado assim que nasce, antes da primeira textura
  const criaEl = document.createElement;
  document.createElement = (t) => { const c = criaEl(t); const g = c.getContext; if (g) c.getContext = (n) => { const r = g(n); amb.preparaGL(); return r; }; return c; };
  const Tabuleiro = require('../../src/tabuleiro.js');
  const el = amb.elemento(cena.l, cena.a);
  const inicio = process.hrtime.bigint();
  const T = Tabuleiro.criar(el, { casas: cena.casas, interroga: inter(cena.casas), equipes: EQ.slice(0, cena.pos.length), pos: cena.pos, modo: cena.modo || '3d', quieto: !!cena.quieto });
  const montagem = Number(process.hrtime.bigint() - inicio) / 1e6;
  amb.passa(400, 50);
  if (cena.f) cena.f(T, amb);
  amb.foto(el, path.join(PASTA, nome + '.png'));
  if (T.motivo) console.log(nome, 'MOTIVO:', T.motivo);
  const i = T.depura().vista.info();
  console.log(nome.padEnd(12), T.modo, 'montou em', montagem.toFixed(0), 'ms', JSON.stringify(i));
  process.exit(0);
}

const filtro = process.argv.slice(2);
const nomes = Object.keys(CENAS).filter((n) => !filtro.length || filtro.includes(n));
nomes.forEach((n) => {
  const r = spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { CENA: n }), encoding: 'utf8' });
  process.stdout.write(r.stdout);
  if (r.status) process.stdout.write(n + ' FALHOU\n' + r.stderr.slice(-1800) + '\n');
});
