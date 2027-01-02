// O tabuleiro de colecionador: refaz os desenhos de arte.js com as mesmas assinaturas (casas, cantos, miolo, placa, cartas, papel). Não decide jogada.
// A ideia que amarra tudo é a placa de rua esmaltada: azul de laca, latão em volta, papel impresso amarelo no meio.
//   Arte.TEMAS                 [{id, nome, texto}]: o que a pessoa pode escolher antes da partida
//   Arte.CIDADES               [{id, nome, texto}]: as cidades do meio, em desenho ou em miniatura
//   Arte.usaVisual({tema, cidades})   troca as cores de todos os desenhos; quem chama redesenha
(function (raiz) {
'use strict';
const no = typeof module !== 'undefined' && module.exports;
const TEMA = no ? require('./tema.js') : raiz.TEMA, Arte = no ? require('./arte.js') : raiz.Arte;
const { FUNDO, TINTA, sobre, cantos, SIMBOLOS, SIMBOLO, FIGURAS, numero, corDaCasa, porLado, FOTO } = Arte, FONTE = Arte.FONTE, PARTIDA = Arte.PARTIDA || [200, 400];      // PARTIDA é trocada no lugar por jogo.js

/* ---------- cor ---------- */
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mistura = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const luz = (h, q) => q >= 0 ? mistura(h, '#FFFFFF', q) : mistura(h, '#1A1206', -q);      // q de -1 a 1: escurece para um marrom, não para o preto
const veu = (h, a) => `rgba(${hx(h).join(',')},${a})`;
const faixa = (x, x0, y0, x1, y1, v) => { const g = x.createLinearGradient(x0, y0, x1, y1); v.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
const redondo = (x, a, b, r0, r1, v) => { const g = x.createRadialGradient(a, b, r0, a, b, r1); v.forEach(([p, c]) => g.addColorStop(p, c)); return g; };

/* ---------- os temas ---------- */
const TEMAS = [
  { id: 'classico', nome: 'Clássico', texto: 'Amarelo de tabuleiro antigo, moldura azul de laca' },
  { id: 'madeira', nome: 'Madeira', texto: 'O mesmo amarelo, moldura de imbuia envernizada' },
  { id: 'noite', nome: 'Noite', texto: 'Céu azul-escuro, janelas acesas, moldura preta' },
];
const CIDADES = [
  { id: 'desenho', nome: 'Desenhadas', texto: 'As cidades impressas no tabuleiro' },
  { id: 'miniatura', nome: 'Em miniatura', texto: 'As cidades em relevo, em volta da bolinha' },
];
const DIA = {
  fundo: '#FBE086', meio: '#FFF4C2', borda: '#F0C65A', raio: 'rgba(255,250,222,.5)', fio: '#B98A35',
  serra: '#E6C066', serra2: '#D2A64B', serra3: '#F0D283', grama: '#93BB57', grama2: '#6E9C45', mata: '#4C8248', copa: '#4C8A4A', tronco: '#7C5733',
  parede: '#FFF6DF', parede2: '#F2DDAE', reboco: '#E2C88E', telha: '#C95F36', janela: '#5E97B5', luzes: null, agua: '#57AFCF', agua2: '#2F88B4', espuma: '#F2FBFC',
  pedra: '#CDA263', pedra2: '#A57C42', aco: '#BAC6CC', aco2: '#8496A0', escuro: '#5C6C76', areia: '#F3DA9C', rosa: '#CF7BB2', vermelho: '#C93A2E', sombra: 'rgba(96,62,8,.42)',
};
const NOITE = {
  ...DIA, fundo: '#1B3468', meio: '#2C4D8C', borda: '#0D1C40', raio: 'rgba(120,160,235,.13)', fio: '#C9A04A',
  serra: '#2A4379', serra2: '#1F3463', serra3: '#345090', grama: '#2C5A55', grama2: '#1D4444', mata: '#1B4140', copa: '#2C6456', tronco: '#3A2F33',
  parede: '#8E9DC4', parede2: '#7082B2', reboco: '#55679A', telha: '#8E4650', janela: '#FFD469', luzes: '#FFD469', agua: '#2C6BA0', agua2: '#173F70', espuma: '#B9D8F0',
  pedra: '#6E6A86', pedra2: '#4D4B69', aco: '#8D9CC0', aco2: '#5B6B95', escuro: '#9FB0D6', areia: '#6F7196', rosa: '#8D5A9C', vermelho: '#D6533F', sombra: 'rgba(3,8,26,.6)',
};
// laca = a moldura; latao = os filetes; papel = a mesa em volta; vao = o que aparece entre uma casa e outra; carta = o papel das casas.
const PALETAS = {
  classico: { ...DIA, laca: '#0B49A0', laca2: '#07316F', latao: '#D9AE56', vao: '#173055', carta: ['#FFFEF9', '#F8F0DC'], papel: { fundo: '#FBF0C8', traco: '#F4E5B0', longe: '#F0DEA6', canto: '#DDBE74' }, madeira: null, chapa: ['#0F57B8', '#083A86'] },
  madeira: { ...DIA, laca: '#6B3A1E', laca2: '#3F200F', latao: '#DDB460', vao: '#2E1A0D', carta: ['#FFFEF9', '#F8F0DC'], papel: { fundo: '#F3E7C6', traco: '#E9D9AE', longe: '#E6D6A9', canto: '#BE9F5F' }, madeira: ['#7A4424', '#4B2712', '#925A32'], chapa: ['#0F57B8', '#083A86'] },
  noite: { ...NOITE, laca: '#151A26', laca2: '#07090F', latao: '#D9AE56', vao: '#060A16', carta: ['#FBFAF6', '#E9E6DE'], papel: { fundo: '#1A2746', traco: '#22315640', longe: '#142040', canto: '#070C1C' }, madeira: null, chapa: ['#1B62C4', '#0A3A84'] },
};
PALETAS.noite.papel.traco = '#223257';
let C = PALETAS.classico;
const visual = { tema: 'classico', cidades: 'desenho' };
const PAPEL = Arte.PAPEL, BOLA = Arte.BOLA;
function usaVisual(v) {
  visual.tema = v && PALETAS[v.tema] ? v.tema : 'classico'; visual.cidades = v && v.cidades === 'miniatura' ? 'miniatura' : 'desenho';
  C = PALETAS[visual.tema]; Object.assign(PAPEL, C.papel); BOLA.aro = C.latao;
  return { ...visual };
}

/* ---------- letra ---------- */
const temP = () => !!raiz.Path2D;
const pinta = (x, d, cor, a, b, esc) => { if (!temP()) return; x.save(); x.translate(a, b); x.scale(esc, esc); x.fillStyle = cor; x.fill(new raiz.Path2D(d), 'evenodd'); x.restore(); };
function quebra(x, texto, larg) {
  const v = [];
  for (const p of texto.split(' ')) { const t = v.length ? v[v.length - 1] + ' ' + p : p; if (v.length && x.measureText(t).width <= larg) v[v.length - 1] = t; else v.push(p); }
  return v;
}
// Maior letra em que o texto cabe na caixa; ent = entrelinha.
function encaixa(x, texto, larg, alt, peso, max, min, ent = 1.04) {
  for (let f = max; ; f *= .96) { x.font = `${peso} ${f}px ${FONTE}`; const l = quebra(x, texto, larg); if ((l.every(t => x.measureText(t).width <= larg) && l.length * f * ent <= alt) || f <= min) return { l, f }; }
}
function escreve(x, texto, cx, y0, larg, alt, peso, max, min, cor, ent = 1.04) {
  const { l, f } = encaixa(x, texto, larg, alt, peso, max, min, ent);
  x.fillStyle = cor; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const h = l.length * f * ent;
  l.forEach((t, i) => x.fillText(t, cx, y0 + (alt - h) / 2 + f * .79 + i * f * ent));
  return f;
}
// Letra em relevo: um fio de luz em cima e a sombra embaixo.
function relevo(x, texto, cx, y0, larg, alt, peso, max, min, cor, claro = 'rgba(255,255,255,.5)', escuro = 'rgba(0,0,0,.4)', q = .03) {
  const { l, f } = encaixa(x, texto, larg, alt, peso, max, min); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const h = l.length * f * 1.04;
  for (const [d, c] of [[q * f, escuro], [-q * f * .7, claro], [0, cor]]) { x.fillStyle = c; l.forEach((t, i) => x.fillText(t, cx, y0 + (alt - h) / 2 + f * .79 + i * f * 1.04 + d)); }
}
const rs = v => 'R$\u00a0' + String(v).replace(/\B(?=(\d{3})+$)/g, '.');                                  // o valor nunca se parte em duas linhas
const caminho = (x, a, b, w, h, r) => { x.beginPath(); cantos(x, a, b, w, h, r); };
const comSombra = (x, cor, borra, dy, f) => { x.save(); x.shadowColor = cor; x.shadowBlur = borra; x.shadowOffsetY = dy; f(); x.restore(); };
// Sombra por dentro de uma janela, para o papel parecer recortado. Chamar com o recorte já ligado.
function dentro(x, a, b, w, h, r, e, cor = 'rgba(20,12,0,.5)') {
  x.save(); x.shadowColor = cor; x.shadowBlur = e; x.shadowOffsetY = e * .22; x.lineWidth = e; x.strokeStyle = '#000'; caminho(x, a - e / 2, b - e / 2, w + e, h + e, r + e / 2); x.stroke(); x.restore();
}

/* ---------- as casas ---------- */
// Medidas da casa comum, em casas: a faixa (onde ficam as casinhas), a janela, o nome e o preço.
const M = { m: .03, faixa: .46, jx: .085, jy: .53, jh: .53, ny: 1.09, nh: .5, py: 1.64, ph: .27 };
function cartao(x, u, cor0 = C.carta[0], cor1 = C.carta[1]) {
  x.fillStyle = C.vao; x.fillRect(0, 0, u, FUNDO * u);
  const a = .018 * u, w = u - 2 * a, h = FUNDO * u - 2 * a;
  x.fillStyle = faixa(x, 0, 0, 0, FUNDO * u, [[0, cor0], [1, cor1]]); caminho(x, a, a, w, h, .045 * u); x.fill();
  x.save(); caminho(x, a, a, w, h, .045 * u); x.clip();
  return () => {                                                 // a luz na beirada do papel, por cima de tudo
    x.lineWidth = .012 * u; x.strokeStyle = 'rgba(255,255,255,.75)'; caminho(x, a + .006 * u, a + .006 * u, w - .012 * u, h - .012 * u, .04 * u); x.stroke();
    x.restore();
  };
}
function esmalte(x, u, cor, y0, y1) {                            // a faixa da cidade: esmalte, com brilho em cima e filete de latão embaixo
  x.fillStyle = faixa(x, 0, y0, 0, y1, [[0, luz(cor, .16)], [.5, cor], [1, luz(cor, -.16)]]); x.fillRect(0, y0, u, y1 - y0);
  x.fillStyle = redondo(x, u * .3, y0, 0, u * .7, [[0, 'rgba(255,255,255,.26)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, y0, u, y1 - y0);
  x.fillStyle = luz(cor, -.45); x.fillRect(0, y1, u, .012 * u); x.fillStyle = C.latao; x.fillRect(0, y1 + .012 * u, u, .016 * u);
}
// A janela de cada casa: a foto, se houver, cortada para caber; senão, o símbolo numa paisagem na cor da casa.
function janela(x, c, u, cor, y = M.jy, h = M.jh) {
  const a = M.jx * u, b = y * u, w = u - 2 * a, H = h * u, r = .05 * u, f = FOTO[numero(c)];
  comSombra(x, 'rgba(60,40,10,.35)', .03 * u, .008 * u, () => { x.fillStyle = '#FFFFFF'; caminho(x, a - .018 * u, b - .018 * u, w + .036 * u, H + .036 * u, r + .018 * u); x.fill(); });
  x.save(); caminho(x, a, b, w, H, r); x.clip();
  if (f && f.width) {
    const k = Math.max(w / f.width, H / f.height), sw = w / k, sh = H / k;
    x.imageSmoothingQuality = 'high'; x.drawImage(f, (f.width - sw) / 2, (f.height - sh) / 2, sw, sh, a, b, w, H);
  } else {
    const claro = luz(cor, .62), d = SIMBOLOS[SIMBOLO[numero(c)]];
    x.fillStyle = faixa(x, 0, b, 0, b + H, [[0, luz(cor, .8)], [.62, claro], [1, luz(cor, .34)]]); x.fillRect(a, b, w, H);
    x.fillStyle = 'rgba(255,255,255,.34)'; for (let i = 0; i < 9; i++) { const g = Math.PI * (1 + (i + .25) / 9), m = u; x.beginPath(); x.moveTo(a + w / 2, b + H * .86); x.lineTo(a + w / 2 + Math.cos(g) * m, b + H * .86 + Math.sin(g) * m); x.lineTo(a + w / 2 + Math.cos(g + .17) * m, b + H * .86 + Math.sin(g + .17) * m); x.fill(); }
    x.fillStyle = luz(cor, .18); x.beginPath(); x.ellipse(a + w * .25, b + H * 1.12, w * .62, H * .4, 0, 0, 7); x.fill();
    x.fillStyle = luz(cor, -.04); x.beginPath(); x.ellipse(a + w * .8, b + H * 1.16, w * .66, H * .38, 0, 0, 7); x.fill();
    if (d) { const t = H * .8, k = t / 24, px = a + w / 2 - t / 2, py = b + H * .08; comSombra(x, veu(luz(cor, -.75), .5), .035 * u, .018 * u, () => pinta(x, d, luz(cor, -.52), px, py, k)); }
  }
  dentro(x, a, b, w, H, r, .05 * u);
  x.restore();
}
const LOGO = (/ d="([^"]+)"/.exec(Arte.logoFancar()) || [])[1], AZUL_LOGO = (/fill="(#[0-9A-Fa-f]{6})"/.exec(Arte.logoFancar()) || [])[1];
function preco(x, u, texto, cor = TINTA) {
  x.fillStyle = 'rgba(120,88,30,.35)'; x.fillRect(.2 * u, 1.625 * u, .6 * u, .008 * u);
  escreve(x, texto, .5 * u, M.py * u, .88 * u, M.ph * u, 800, .215 * u, .12 * u, cor);
}
function desenhaCasa(x, c, u) {
  const k = TEMA.casas[c], cor = corDaCasa(c);
  if (k.t === 'cidade') {
    const fim = cartao(x, u);
    esmalte(x, u, cor, 0, .46 * u);
    escreve(x, k.cidade, .5 * u, .05 * u, .86 * u, .37 * u, 700, .155 * u, .09 * u, sobre(cor));
    janela(x, c, u, cor);
    escreve(x, k.nome, .5 * u, (M.ny + .025) * u, .9 * u, (M.nh - .035) * u, 800, .195 * u, .1 * u, TINTA, 1);
    preco(x, u, rs(k.preco)); fim();
  } else if (k.t === 'loja') {
    const fim = cartao(x, u), nome = k.nome.replace('Fancar ', '');
    if (LOGO) pinta(x, LOGO, AZUL_LOGO, .09 * u, .105 * u, .82 * u / 100);
    x.fillStyle = C.latao; x.fillRect(0, .472 * u, u, .016 * u);
    janela(x, c, u, AZUL_LOGO || '#005698');
    x.fillStyle = faixa(x, 0, 1.1 * u, 0, 1.42 * u, [[0, luz(cor, .14)], [.5, cor], [1, luz(cor, -.18)]]); x.fillRect(0, 1.1 * u, u, .32 * u);
    escreve(x, nome, .5 * u, 1.115 * u, .9 * u, .29 * u, 800, .25 * u, .1 * u, sobre(cor), 1);
    escreve(x, k.cidade, .5 * u, 1.435 * u, .9 * u, .18 * u, 600, .145 * u, .09 * u, TINTA);
    preco(x, u, rs(k.preco)); fim();
  } else if (k.t === 'empresa') {
    const fim = cartao(x, u, '#FBFCFD', '#E6EBEF'), usina = /^Usina/.test(k.nome);      // a faixa na cor da marca (arte.js, MARCA)
    esmalte(x, u, cor, 0, .46 * u); escreve(x, usina ? 'Usina' : 'Empresa', .5 * u, .08 * u, .86 * u, .32 * u, 700, .19 * u, .1 * u, sobre(cor));
    janela(x, c, u, cor);
    escreve(x, usina ? k.nome.replace(/^Usina (de )?/, '') : k.nome, .5 * u, M.ny * u, .9 * u, M.nh * u, 800, .215 * u, .11 * u, TINTA, 1);
    preco(x, u, rs(k.preco)); fim();
  } else {
    const t = { carta: ['#FFF3C2', '#FFD763'], imposto: ['#FBE6E1', '#EDB7AC'], bonus: ['#DFF5EA', '#9FD9BE'] }[k.t], fim = cartao(x, u, t[0], t[1]);
    x.save(); x.globalAlpha = .5; x.strokeStyle = '#FFFFFF'; x.lineWidth = .02 * u; for (let i = -2; i < 9; i++) { x.beginPath(); x.moveTo(i * .22 * u, 0); x.lineTo((i * .22 - .9) * u, FUNDO * u); x.stroke(); } x.restore();
    SINAIS[k.sinal || k.t](x, u);
    escreve(x, k.nome, .5 * u, 1.18 * u, .9 * u, k.valor ? .44 * u : .6 * u, 800, .19 * u, .1 * u, TINTA, 1);
    if (k.valor) { x.fillStyle = k.t === 'bonus' ? '#12805C' : '#B3362B'; caminho(x, .09 * u, 1.655 * u, .82 * u, .24 * u, .12 * u); x.fill(); escreve(x, (k.t === 'bonus' ? 'Receba ' : 'Pague ') + rs(k.valor), .5 * u, 1.665 * u, .74 * u, .22 * u, 700, .145 * u, .09 * u, '#FFFFFF'); }
    fim();
  }
}
const SINAIS = {
  carta(x, u) {                                                  // placa de pista sinuosa
    x.save(); x.translate(.5 * u, .66 * u);
    x.fillStyle = faixa(x, -.03 * u, 0, .03 * u, 0, [[0, '#E4E8EB'], [1, '#8C98A1']]); x.fillRect(-.03 * u, .2 * u, .06 * u, .34 * u);
    x.save(); x.rotate(Math.PI / 4);
    comSombra(x, 'rgba(70,40,0,.5)', .05 * u, .03 * u, () => { x.fillStyle = TINTA; caminho(x, -.31 * u, -.31 * u, .62 * u, .62 * u, .075 * u); x.fill(); });
    x.fillStyle = faixa(x, -.28 * u, -.28 * u, .28 * u, .28 * u, [[0, '#FFDD55'], [.5, '#FFC400'], [1, '#F2A900']]); caminho(x, -.278 * u, -.278 * u, .556 * u, .556 * u, .055 * u); x.fill();
    x.strokeStyle = 'rgba(21,32,43,.85)'; x.lineWidth = .014 * u; caminho(x, -.245 * u, -.245 * u, .49 * u, .49 * u, .04 * u); x.stroke(); x.restore();
    x.strokeStyle = TINTA; x.lineWidth = .078 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(-.03 * u, .215 * u); x.bezierCurveTo(-.19 * u, .09 * u, .19 * u, .02 * u, .02 * u, -.11 * u); x.lineTo(.02 * u, -.15 * u); x.stroke();
    x.fillStyle = TINTA; x.beginPath(); x.moveTo(-.085 * u, -.12 * u); x.lineTo(.02 * u, -.265 * u); x.lineTo(.125 * u, -.12 * u); x.closePath(); x.fill();
    x.restore();
  },
  vaquinha(x, u) {                                               // cofrinho com uma moeda entrando
    x.save(); x.translate(.5 * u, .78 * u); x.lineJoin = 'round';
    x.fillStyle = 'rgba(10,60,40,.25)'; x.beginPath(); x.ellipse(0, .3 * u, .3 * u, .045 * u, 0, 0, 7); x.fill();
    moeda(x, .02 * u, -.36 * u, .125 * u);
    const g = faixa(x, 0, -.2 * u, 0, .22 * u, [[0, '#FFB3D2'], [.5, '#F277AE'], [1, '#C94A86']]);
    x.fillStyle = '#C94A86'; for (const a of [-.17, .1]) { caminho(x, a * u, .14 * u, .09 * u, .16 * u, .03 * u); x.fill(); }
    x.fillStyle = '#E0609A'; x.beginPath(); x.moveTo(.14 * u, -.16 * u); x.lineTo(.27 * u, -.27 * u); x.lineTo(.27 * u, -.07 * u); x.closePath(); x.fill();
    comSombra(x, 'rgba(60,10,40,.4)', .04 * u, .015 * u, () => { x.fillStyle = g; x.beginPath(); x.ellipse(0, .01 * u, .31 * u, .2 * u, 0, 0, 7); x.fill(); });
    x.fillStyle = '#F9A3C8'; caminho(x, .245 * u, -.055 * u, .125 * u, .14 * u, .045 * u); x.fill(); x.fillStyle = '#A83A70'; for (const a of [-.01, .045]) { x.beginPath(); x.arc(.32 * u, a * u, .014 * u, 0, 7); x.fill(); }
    x.fillStyle = TINTA; x.beginPath(); x.arc(.175 * u, -.045 * u, .026 * u, 0, 7); x.fill();
    x.strokeStyle = '#8E2F60'; x.lineWidth = .035 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(-.07 * u, -.16 * u); x.lineTo(.1 * u, -.165 * u); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(-.12 * u, -.09 * u, .1 * u, .035 * u, -.4, 0, 7); x.fill(); x.restore();
  },
  imposto(x, u) {                                                // a guia de pagamento
    x.save(); x.translate(.5 * u, .7 * u); x.rotate(-.07);
    const papel = (dx, dy, cor) => { x.fillStyle = cor; x.beginPath(); x.moveTo((-.25 + dx) * u, (-.37 + dy) * u); x.lineTo((.25 + dx) * u, (-.37 + dy) * u); x.lineTo((.25 + dx) * u, (.36 + dy) * u); for (let i = 0; i < 5; i++) { x.lineTo((.2 - i * .1 + dx) * u, (.3 + dy) * u); x.lineTo((.15 - i * .1 + dx) * u, (.36 + dy) * u); } x.closePath(); x.fill(); };
    comSombra(x, 'rgba(80,20,10,.4)', .05 * u, .02 * u, () => papel(.03, .02, '#F0D2CB')); comSombra(x, 'rgba(80,20,10,.3)', .03 * u, .01 * u, () => papel(0, 0, '#FFFFFF'));
    x.fillStyle = '#B3362B'; caminho(x, -.2 * u, -.315 * u, .4 * u, .12 * u, .025 * u); x.fill();
    x.fillStyle = '#9AA5AE'; for (const [y, w] of [[-.13, .4], [-.06, .32], [.01, .36]]) { caminho(x, -.2 * u, y * u, w * u, .03 * u, .015 * u); x.fill(); }
    x.fillStyle = TINTA; for (let i = 0; i < 15; i++) x.fillRect((-.19 + i * .026) * u, .09 * u, (i % 3 ? .009 : .017) * u, .13 * u);
    x.restore();
  },
  bonus(x, u) {                                                  // dinheiro voltando
    x.save(); x.translate(.5 * u, .7 * u);
    for (const [g, c0, c1] of [[-.2, '#4FB28C', '#2E8E6A'], [.06, '#6DCBA5', '#35A07A']]) { x.save(); x.rotate(g); comSombra(x, 'rgba(0,60,40,.4)', .04 * u, .015 * u, () => { x.fillStyle = faixa(x, 0, -.2 * u, 0, .2 * u, [[0, c0], [1, c1]]); caminho(x, -.36 * u, -.19 * u, .72 * u, .38 * u, .035 * u); x.fill(); }); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = .014 * u; caminho(x, -.325 * u, -.155 * u, .65 * u, .31 * u, .02 * u); x.stroke(); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(0, 0, .105 * u, 0, 7); x.fill(); escreve(x, 'R$', 0, -.075 * u, .2 * u, .15 * u, 800, .12 * u, .06 * u, '#1F7D5B'); x.restore(); }
    moeda(x, .22 * u, .2 * u, .13 * u); x.restore();
  },
};
function moeda(x, a, b, r) {
  comSombra(x, 'rgba(70,40,0,.45)', r * .4, r * .12, () => { x.fillStyle = faixa(x, a - r, b - r, a + r, b + r, [[0, '#FFE48A'], [.5, '#F2B83A'], [1, '#B97B12']]); x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); });
  x.strokeStyle = 'rgba(255,245,200,.9)'; x.lineWidth = r * .1; x.beginPath(); x.arc(a, b, r * .76, 0, 7); x.stroke(); x.strokeStyle = 'rgba(120,70,0,.45)'; x.lineWidth = r * .05; x.beginPath(); x.arc(a, b, r * .82, 0, 7); x.stroke();
}

/* ---------- os cantos ---------- */
const listras = (x, a, b, w, h, p, c1, c2) => { x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); x.fillStyle = c1; x.fillRect(a, b, w, h); x.fillStyle = c2; for (let i = -h; i < w + h; i += p * 2) { x.beginPath(); x.moveTo(a + i, b + h); x.lineTo(a + i + p, b + h); x.lineTo(a + i + p + h, b); x.lineTo(a + i + h, b); x.fill(); } x.restore(); };
function cone(x, a, y, k) {                                      // cone de trânsito, com o pé em y
  x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(a + .05 * k, y, .42 * k, .09 * k, 0, 0, 7); x.fill();
  x.fillStyle = '#D9520B'; caminho(x, a - .34 * k, y - .1 * k, .68 * k, .11 * k, .04 * k); x.fill();
  const corpo = () => { x.beginPath(); x.moveTo(a - .065 * k, y - .82 * k); x.lineTo(a + .065 * k, y - .82 * k); x.lineTo(a + .25 * k, y - .09 * k); x.lineTo(a - .25 * k, y - .09 * k); x.closePath(); };
  x.fillStyle = faixa(x, a - .25 * k, 0, a + .25 * k, 0, [[0, '#FF9A3D'], [.4, '#F9741B'], [1, '#B94407']]); corpo(); x.fill();
  x.save(); corpo(); x.clip(); x.fillStyle = faixa(x, a - .25 * k, 0, a + .25 * k, 0, [[0, '#FFFFFF'], [.5, '#F4F6F8'], [1, '#B9C3CB']]); x.fillRect(a - k, y - .62 * k, 2 * k, .14 * k); x.fillRect(a - k, y - .36 * k, 2 * k, .14 * k); x.restore();
}
function desenhaCanto(x, c, u) {
  const k = TEMA.casas[c], G = FUNDO * u, a = .018 * u;
  x.fillStyle = C.vao; x.fillRect(0, 0, G, G);
  x.save(); caminho(x, a, a, G - 2 * a, G - 2 * a, .06 * u); x.clip();
  if (k.t === 'partida') {
    x.fillStyle = redondo(x, G * .5, G * .42, 0, G * .85, [[0, '#1FA377'], [.6, '#0F7A56'], [1, '#07503A']]); x.fillRect(0, 0, G, G);
    x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 16; i++) { const g = i * Math.PI / 8; x.beginPath(); x.moveTo(G / 2, G * .46); x.lineTo(G / 2 + Math.cos(g) * G, G * .46 + Math.sin(g) * G); x.lineTo(G / 2 + Math.cos(g + .2) * G, G * .46 + Math.sin(g + .2) * G); x.fill(); }
    relevo(x, 'Partida', G / 2, .1 * u, 1.72 * u, .52 * u, 900, .48 * u, .2 * u, '#FFFFFF');
    const seta = () => { x.beginPath(); x.moveTo(.2 * u, .98 * u); x.lineTo(.74 * u, .62 * u); x.lineTo(.74 * u, .82 * u); x.lineTo(1.76 * u, .82 * u); x.lineTo(1.76 * u, 1.14 * u); x.lineTo(.74 * u, 1.14 * u); x.lineTo(.74 * u, 1.34 * u); x.closePath(); };
    comSombra(x, 'rgba(0,30,20,.55)', .07 * u, .03 * u, () => { x.fillStyle = faixa(x, 0, .6 * u, 0, 1.34 * u, [[0, '#FFF0B0'], [.45, '#EBC15E'], [.55, '#D9A53C'], [1, '#A8741A']]); x.lineJoin = 'round'; seta(); x.fill(); });
    x.strokeStyle = 'rgba(255,248,215,.85)'; x.lineWidth = .016 * u; seta(); x.stroke();
    (k.novo ? [`Passou: ${rs(PARTIDA[0])}`, `Parou: ${rs(PARTIDA[1])}`] : [`Receba ${rs(PARTIDA[0])}`]).forEach((t, i, v) => escreve(x, t, G / 2, (v.length > 1 ? 1.4 + i * .25 : 1.46) * u, 1.78 * u, .27 * u, v.length > 1 && i ? 900 : 700, .235 * u, .12 * u, i ? '#FFE08A' : '#FFFFFF'));
  } else if (k.t === 'patio') {
    x.fillStyle = faixa(x, 0, 0, G, G, [[0, '#F7F4EC'], [1, '#DAD5C7']]); x.fillRect(0, 0, G, G);
    x.fillStyle = 'rgba(90,80,60,.16)'; for (let i = 0; i < 5; i++) { x.fillRect(0, (i * .4 + .2) * u, .52 * u, .01 * u); x.fillRect((i * .4 + .1) * u, 1.48 * u, .01 * u, .52 * u); }
    const L = .52 * u, T = 1.48 * u;
    x.fillStyle = faixa(x, L, 0, G, T, [[0, '#3B434E'], [1, '#22272F']]); x.fillRect(L, 0, G - L, T);
    x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = .022 * u; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo((.66 + i * .42) * u, 1.44 * u); x.lineTo((.72 + i * .42) * u, .98 * u); x.stroke(); }
    listras(x, L, 0, G - L, .15 * u, .1 * u, '#FFC400', '#1B1F26');
    escreve(x, 'Pátio do Detran', 1.25 * u, .2 * u, 1.34 * u, .58 * u, 900, .29 * u, .12 * u, '#FFFFFF', 1);
    guincho(x, 1.27 * u, 1.36 * u, u);
    x.save(); x.shadowColor = 'rgba(40,30,10,.5)'; x.shadowBlur = .05 * u; x.fillStyle = faixa(x, L - .035 * u, 0, L + .035 * u, 0, [[0, '#F0DFAE'], [.5, C.latao], [1, '#8C6420']]); x.fillRect(L - .025 * u, 0, .05 * u, T + .025 * u); x.fillRect(L - .025 * u, T - .025 * u, G - L, .05 * u); x.restore();
    escreve(x, 'Só de visita', 1.12 * u, 1.55 * u, 1.6 * u, .38 * u, 800, .24 * u, .1 * u, TINTA);
  } else if (k.t === 'descanso') {
    x.fillStyle = faixa(x, 0, 0, 0, 1.3 * u, [[0, '#37A9E6'], [1, '#BDEBFB']]); x.fillRect(0, 0, G, G);
    x.fillStyle = redondo(x, 1.62 * u, .72 * u, 0, .5 * u, [[0, 'rgba(255,250,210,1)'], [.3, '#FFD94A'], [.34, 'rgba(255,226,110,.5)'], [1, 'rgba(255,240,170,0)']]); x.fillRect(.9 * u, .1 * u, 1.1 * u, 1.3 * u);
    x.fillStyle = faixa(x, 0, 1.18 * u, 0, 1.6 * u, [[0, '#1E88B8'], [1, '#56C8DC']]); x.fillRect(0, 1.18 * u, G, .6 * u);
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = .02 * u; x.lineCap = 'round'; for (const [p, q, w] of [[.15, 1.28, .3], [1.3, 1.26, .34], [.7, 1.36, .24], [1.62, 1.37, .2]]) { x.beginPath(); x.moveTo(p * u, q * u); x.quadraticCurveTo((p + w / 2) * u, (q - .05) * u, (p + w) * u, q * u); x.stroke(); }
    comSombra(x, 'rgba(90,60,10,.35)', .05 * u, -.02 * u, () => { x.fillStyle = faixa(x, 0, 1.46 * u, 0, G, [[0, '#FBE9BC'], [1, '#E8C67D']]); x.beginPath(); x.moveTo(0, 1.55 * u); x.quadraticCurveTo(.6 * u, 1.38 * u, 1.1 * u, 1.48 * u); x.quadraticCurveTo(1.6 * u, 1.58 * u, G, 1.44 * u); x.lineTo(G, G); x.lineTo(0, G); x.fill(); });
    // guarda-sol, cadeira e bola
    x.fillStyle = 'rgba(90,60,10,.25)'; x.beginPath(); x.ellipse(.98 * u, 1.84 * u, .52 * u, .07 * u, 0, 0, 7); x.fill();
    x.save(); x.translate(.86 * u, 1.82 * u); x.rotate(-.13); x.fillStyle = faixa(x, -.03 * u, 0, .03 * u, 0, [[0, '#FFFFFF'], [1, '#98A4AD']]); x.fillRect(-.025 * u, -1.02 * u, .05 * u, 1.02 * u);
    for (let i = 0; i < 6; i++) { const g0 = Math.PI + i * Math.PI / 6, g1 = g0 + Math.PI / 6; x.fillStyle = i % 2 ? '#FFFFFF' : '#D93A2F'; x.beginPath(); x.moveTo(0, -1.3 * u); x.lineTo(Math.cos(g0) * .68 * u, -.78 * u); x.quadraticCurveTo((Math.cos(g0) + Math.cos(g1)) / 2 * .68 * u, -.7 * u, Math.cos(g1) * .68 * u, -.78 * u); x.quadraticCurveTo(Math.cos(g1) * .5 * u, -1.24 * u, 0, -1.3 * u); x.fill(); }
    x.fillStyle = faixa(x, -.68 * u, 0, .68 * u, 0, [[0, 'rgba(255,255,255,.3)'], [.5, 'rgba(255,255,255,0)'], [1, 'rgba(60,0,0,.28)']]); x.beginPath(); x.moveTo(-.68 * u, -.78 * u); x.quadraticCurveTo(-.45 * u, -1.28 * u, 0, -1.3 * u); x.quadraticCurveTo(.45 * u, -1.28 * u, .68 * u, -.78 * u); x.closePath(); x.fill(); x.restore();
    x.strokeStyle = '#F4F7F9'; x.lineWidth = .04 * u; x.beginPath(); x.moveTo(1.08 * u, 1.84 * u); x.lineTo(1.16 * u, 1.66 * u); x.lineTo(1.5 * u, 1.66 * u); x.lineTo(1.56 * u, 1.84 * u); x.stroke(); x.fillStyle = '#0B66B8'; x.beginPath(); x.moveTo(1.1 * u, 1.68 * u); x.lineTo(1.46 * u, 1.7 * u); x.lineTo(1.7 * u, 1.38 * u); x.lineTo(1.63 * u, 1.34 * u); x.lineTo(1.42 * u, 1.62 * u); x.lineTo(1.1 * u, 1.61 * u); x.fill();
    relevo(x, 'Feriado', G / 2, .07 * u, 1.66 * u, .48 * u, 900, .45 * u, .2 * u, '#FFFFFF', 'rgba(255,255,255,0)', 'rgba(0,50,100,.55)', .045);
  } else {
    x.fillStyle = redondo(x, G * .5, G * .52, 0, G * .8, [[0, '#EE5140'], [.55, '#C62828'], [1, '#7E1016']]); x.fillRect(0, 0, G, G);
    listras(x, 0, G - .15 * u, G, .15 * u, .11 * u, '#FFFFFF', '#8F1219'); listras(x, 0, 0, G, .08 * u, .11 * u, '#FFFFFF', '#8F1219');
    relevo(x, 'Blitz', G / 2, .1 * u, 1.7 * u, .58 * u, 900, .58 * u, .2 * u, '#FFFFFF');
    x.fillStyle = redondo(x, G / 2, 1.12 * u, 0, .72 * u, [[0, 'rgba(255,214,120,.5)'], [1, 'rgba(255,214,120,0)']]); x.fillRect(.2 * u, .5 * u, 1.6 * u, 1.1 * u);
    cone(x, .5 * u, 1.46 * u, .62 * u); cone(x, 1.5 * u, 1.46 * u, .62 * u); cone(x, G / 2, 1.53 * u, .92 * u);
    escreve(x, 'Vá para o Pátio', G / 2, 1.56 * u, 1.8 * u, .28 * u, 800, .23 * u, .12 * u, '#FFFFFF');
  }
  x.lineWidth = .014 * u; x.strokeStyle = 'rgba(255,255,255,.5)'; caminho(x, a + .007 * u, a + .007 * u, G - 2 * a - .014 * u, G - 2 * a - .014 * u, .055 * u); x.stroke();
  x.restore();
}
function guincho(x, a, y, u) {                                   // caminhão-guincho levando um carro
  const r = (q, p, s) => { x.fillStyle = '#0E1116'; x.beginPath(); x.arc(a + q * u, y - p * u, s * u, 0, 7); x.fill(); x.fillStyle = '#C6CFD6'; x.beginPath(); x.arc(a + q * u, y - p * u, s * .48 * u, 0, 7); x.fill(); };
  x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(a, y + .03 * u, .6 * u, .05 * u, 0, 0, 7); x.fill();
  const am = faixa(x, 0, y - .5 * u, 0, y, [[0, '#FFE066'], [.5, '#FFC400'], [1, '#D99400']]);
  x.fillStyle = am; x.beginPath(); x.moveTo(a + .1 * u, y - .08 * u); x.lineTo(a + .1 * u, y - .44 * u); x.lineTo(a + .36 * u, y - .44 * u); x.lineTo(a + .47 * u, y - .26 * u); x.lineTo(a + .56 * u, y - .24 * u); x.lineTo(a + .56 * u, y - .08 * u); x.fill();
  x.fillStyle = '#9ADBF2'; x.beginPath(); x.moveTo(a + .2 * u, y - .39 * u); x.lineTo(a + .34 * u, y - .39 * u); x.lineTo(a + .42 * u, y - .26 * u); x.lineTo(a + .2 * u, y - .26 * u); x.fill();
  x.fillStyle = '#FF6A2A'; x.fillRect(a + .2 * u, y - .49 * u, .11 * u, .05 * u); x.fillStyle = '#7F8B95'; x.fillRect(a - .58 * u, y - .15 * u, .7 * u, .05 * u);
  x.fillStyle = faixa(x, 0, y - .42 * u, 0, y - .15 * u, [[0, '#F06A5C'], [1, '#B4231B']]); x.beginPath(); x.moveTo(a - .58 * u, y - .17 * u); x.lineTo(a - .58 * u, y - .27 * u); x.lineTo(a - .46 * u, y - .29 * u); x.lineTo(a - .37 * u, y - .4 * u); x.lineTo(a - .16 * u, y - .4 * u); x.lineTo(a - .07 * u, y - .29 * u); x.lineTo(a + .05 * u, y - .26 * u); x.lineTo(a + .05 * u, y - .17 * u); x.fill();
  x.fillStyle = '#C5ECF8'; x.beginPath(); x.moveTo(a - .42 * u, y - .29 * u); x.lineTo(a - .35 * u, y - .37 * u); x.lineTo(a - .28 * u, y - .37 * u); x.lineTo(a - .28 * u, y - .29 * u); x.fill(); x.beginPath(); x.moveTo(a - .25 * u, y - .29 * u); x.lineTo(a - .25 * u, y - .37 * u); x.lineTo(a - .18 * u, y - .37 * u); x.lineTo(a - .12 * u, y - .29 * u); x.fill();
  r(-.44, .17, .055); r(-.1, .17, .055); r(-.38, .03, .075); r(-.18, .03, .075); r(.4, .03, .08);
}
function desenhaLado(x, lado, u) {
  const [K, larg] = porLado();
  for (let i = 0; i < K; i++) {
    x.save();
    x.translate((i ? 14 - i * larg : 14) * u, 0); if (i) x.scale(larg, 1);
    x.beginPath(); x.rect(0, 0, (i ? 1 : FUNDO) * u, FUNDO * u); x.clip();
    if (i) desenhaCasa(x, lado * K + i, u); else desenhaCanto(x, lado * K, u);
    x.restore();
  }
}
/* ---------- o miolo: papel impresso, com as cidades em camadas de papel recortado ---------- */
// Tudo em casas do tabuleiro, com o chão em y e o alto para cima (y menor). S é o tamanho de uma casa em pontos da tela: a sombra do canvas não acompanha a escala.
let S = 100, sorte = 7;
const acaso = () => (sorte = sorte * 16807 % 2147483647) / 2147483647;
const forma = (x, cor, pts) => { x.fillStyle = cor; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
const caixa = (x, cor, a, b, w, h) => { x.fillStyle = cor; x.fillRect(a, b, w, h); };
const roda = (x, cor, a, b, r, i = 0, f = 6.2832) => { x.fillStyle = cor; x.beginPath(); x.arc(a, b, r, i, f); x.closePath(); x.fill(); };
const traca = (x, cor, l, f) => { x.strokeStyle = cor; x.lineWidth = l; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); f(); x.stroke(); };
const papel = (x, f, e = .1) => { x.save(); x.shadowColor = C.sombra; x.shadowBlur = e * S; f(); x.restore(); };      // uma camada que solta sombra na de trás
const deLado = (x, cor, a, b, q = .16) => faixa(x, a, 0, b, 0, [[0, luz(cor, q)], [.45, cor], [1, luz(cor, -q * 1.3)]]);
const deAlto = (x, cor, a, b, q = .14) => faixa(x, 0, a, 0, b, [[0, luz(cor, q)], [1, luz(cor, -q)]]);
const pe = (x, a, y, w) => { x.fillStyle = C.luzes ? 'rgba(0,0,0,.3)' : 'rgba(50,60,10,.26)'; x.beginPath(); x.ellipse(a + w * .12, y + .01, w, w * .16, 0, 0, 7); x.fill(); };
function vidros(x, a, b, w, h, n, m, fx = .58, fy = .55) {       // janelas; à noite, umas acesas e outras não
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const lw = w / n, lh = h / m, aceso = C.luzes && acaso() < .62; x.fillStyle = aceso ? C.luzes : C.luzes ? '#31406E' : C.janela; x.fillRect(a + (j + (1 - fx) / 2) * lw, b + (i + (1 - fy) / 2) * lh, lw * fx, lh * fy); if (!C.luzes) { x.fillStyle = 'rgba(255,255,255,.42)'; x.fillRect(a + (j + (1 - fx) / 2) * lw, b + (i + (1 - fy) / 2) * lh, lw * fx, lh * fy * .32); } }
}
const DES = {
  casinha(x, a, y, k = 1, telha = C.telha) {
    pe(x, a, y, .46 * k); papel(x, () => caixa(x, deLado(x, C.parede, a - .34 * k, a + .34 * k), a - .34 * k, y - .44 * k, .68 * k, .44 * k), .05);
    caixa(x, 'rgba(90,50,10,.22)', a - .34 * k, y - .44 * k, .68 * k, .05 * k);
    papel(x, () => forma(x, deAlto(x, telha, y - .82 * k, y - .4 * k, .2), [[a - .45 * k, y - .4 * k], [a - .2 * k, y - .78 * k], [a + .2 * k, y - .78 * k], [a + .45 * k, y - .4 * k]]), .05);
    caixa(x, luz(C.tronco, -.1), a - .09 * k, y - .27 * k, .17 * k, .27 * k); vidros(x, a + .12 * k, y - .32 * k, .18 * k, .17 * k, 1, 1, .9, .9); vidros(x, a - .3 * k, y - .32 * k, .18 * k, .17 * k, 1, 1, .9, .9);
  },
  predio(x, a, y, w, h, cor = C.parede, topo = 0) {
    pe(x, a, y, w * .62); const l = w * .24;
    papel(x, () => { caixa(x, deAlto(x, cor, y - h, y, .1), a - w / 2, y - h, w, h); }, .07);
    caixa(x, luz(cor, -.2), a + w / 2 - l, y - h, l, h); caixa(x, 'rgba(255,255,255,.35)', a - w / 2, y - h, w * .03, h);
    caixa(x, luz(cor, .25), a - w / 2 - .02, y - h - .04, w + .04, .06);
    if (topo === 1) { caixa(x, luz(cor, -.12), a - w * .2, y - h - .16, w * .4, .13); traca(x, C.escuro, .018, () => { x.moveTo(a, y - h - .16); x.lineTo(a, y - h - .36); }); }
    if (topo === 2) { caixa(x, C.janela, a - w * .36, y - h - .1, w * .5, .07); }
    const m = Math.max(3, Math.round((h - .2) / .17)); vidros(x, a - w / 2 + .03, y - h + .07, w - l - .05, h - .16, Math.max(2, Math.round((w - l) / .13)), m, .62, .58); vidros(x, a + w / 2 - l, y - h + .07, l, h - .16, 1, m, .5, .58);
  },
  araucaria(x, a, y, k = 1) {
    pe(x, a, y, .3 * k); forma(x, deLado(x, C.tronco, a - .06 * k, a + .06 * k, .25), [[a - .07 * k, y], [a - .035 * k, y - 1.5 * k], [a + .035 * k, y - 1.5 * k], [a + .07 * k, y]]);
    for (const [h, w, q] of [[1.08, .46, 3], [1.34, .66, 5]]) {
      traca(x, C.tronco, .04 * k, () => { for (const s of [-1, 1]) { x.moveTo(a, y - (h - .1) * k); x.quadraticCurveTo(a + s * w * .6 * k, y - (h - .08) * k, a + s * w * k, y - (h + .14) * k); } });
      papel(x, () => { for (let i = 0; i < q; i++) { const t = (i / (q - 1)) * 2 - 1; x.fillStyle = luz(C.copa, .12 - Math.abs(t) * .2); x.beginPath(); x.ellipse(a + t * w * k, y - (h + .2 - .08 * (1 - t * t)) * k, .2 * k, .105 * k, 0, 0, 7); x.fill(); } }, .04);
    }
    papel(x, () => { x.fillStyle = luz(C.copa, .18); x.beginPath(); x.ellipse(a, y - 1.64 * k, .26 * k, .11 * k, 0, 0, 7); x.fill(); }, .04);
  },
  arvore(x, a, y, k = 1, cor = C.copa) {
    pe(x, a, y, .36 * k); caixa(x, deLado(x, C.tronco, a - .05 * k, a + .05 * k, .25), a - .05 * k, y - .5 * k, .1 * k, .5 * k);
    papel(x, () => { roda(x, luz(cor, -.14), a + .2 * k, y - .56 * k, .27 * k); roda(x, luz(cor, -.06), a - .22 * k, y - .55 * k, .26 * k); roda(x, cor, a, y - .76 * k, .35 * k); }, .05);
    roda(x, 'rgba(255,255,255,.18)', a - .1 * k, y - .88 * k, .17 * k); roda(x, 'rgba(255,255,255,.12)', a - .28 * k, y - .62 * k, .11 * k);
  },
  moita(x, a, y, k = 1) { papel(x, () => { for (const [d, r] of [[-.2, .15], [.18, .17], [0, .22]]) roda(x, luz(C.mata, .05 + d * .3), a + d * k, y, r * k, Math.PI, 0); }, .04); },
  cristo(x, a, y, k = 1) {
    const p = C.parede; papel(x, () => { forma(x, deLado(x, C.reboco, a - .26 * k, a + .26 * k), [[a - .26 * k, y], [a - .2 * k, y - .34 * k], [a + .2 * k, y - .34 * k], [a + .26 * k, y]]); }, .05);
    papel(x, () => {
      x.fillStyle = deLado(x, p, a - .18 * k, a + .18 * k, .2); x.beginPath(); x.moveTo(a - .17 * k, y - .34 * k); x.quadraticCurveTo(a - .1 * k, y - .7 * k, a - .12 * k, y - 1.02 * k); x.lineTo(a - .62 * k, y - 1.04 * k); x.lineTo(a - .62 * k, y - 1.14 * k); x.lineTo(a - .1 * k, y - 1.2 * k); x.lineTo(a + .1 * k, y - 1.2 * k); x.lineTo(a + .62 * k, y - 1.14 * k); x.lineTo(a + .62 * k, y - 1.04 * k); x.lineTo(a + .12 * k, y - 1.02 * k); x.quadraticCurveTo(a + .1 * k, y - .7 * k, a + .17 * k, y - .34 * k); x.fill();
      roda(x, p, a, y - 1.31 * k, .1 * k);
    }, .06);
    forma(x, luz(p, -.14), [[a - .58 * k, y - 1.04 * k], [a - .12 * k, y - 1.02 * k], [a - .12 * k, y - .9 * k], [a - .5 * k, y - .93 * k]]); forma(x, luz(p, -.2), [[a + .58 * k, y - 1.04 * k], [a + .12 * k, y - 1.02 * k], [a + .12 * k, y - .9 * k], [a + .5 * k, y - .93 * k]]);
    traca(x, luz(p, -.22), .016 * k, () => { for (const d of [-.06, 0, .06]) { x.moveTo(a + d * .6 * k, y - .95 * k); x.lineTo(a + d * 1.6 * k, y - .4 * k); } });
  },
  silo(x, a, y, k = 1) {
    pe(x, a, y, .34 * k); papel(x, () => caixa(x, faixa(x, a - .29 * k, 0, a + .29 * k, 0, [[0, luz(C.aco, -.1)], [.3, luz(C.aco, .45)], [.55, C.aco], [1, C.aco2]]), a - .29 * k, y - 1.08 * k, .58 * k, 1.08 * k), .06);
    traca(x, 'rgba(60,80,92,.35)', .014, () => { for (let i = 1; i < 9; i++) { x.moveTo(a - .29 * k, y - i * .12 * k); x.lineTo(a + .29 * k, y - i * .12 * k); } });
    papel(x, () => forma(x, faixa(x, a - .33 * k, 0, a + .33 * k, 0, [[0, luz(C.aco2, .25)], [.35, luz(C.aco, .3)], [1, luz(C.aco2, -.2)]]), [[a - .34 * k, y - 1.06 * k], [a - .06 * k, y - 1.36 * k], [a + .06 * k, y - 1.36 * k], [a + .34 * k, y - 1.06 * k]]), .04);
  },
  onda(x, a, b, w, y) { traca(x, veu(C.espuma, .8), .035, () => { for (let i = a; i < b - w * .6; i += w) { x.moveTo(i, y); x.quadraticCurveTo(i + w * .25, y - .08, i + w * .5, y); } }); },
  agua(x, pts) { papel(x, () => forma(x, faixa(x, 0, 6.1, 0, 7, [[0, luz(C.agua, .22)], [.5, C.agua], [1, C.agua2]]), pts), .07); },
  represa(x, a, y, w, h, n) {
    papel(x, () => forma(x, deAlto(x, C.reboco, y - h, y, .16), [[a, y], [a + .1, y - h], [a + w - .1, y - h], [a + w, y]]), .08);
    for (let i = 0; i < n; i++) { const p = a + (i + .5) * w / n, q = w / n; forma(x, 'rgba(90,60,20,.25)', [[p - q * .38, y - h * .88], [p + q * .38, y - h * .88], [p + q * .46, y], [p - q * .46, y]]); forma(x, faixa(x, 0, y - h, 0, y, [[0, C.agua], [.3, luz(C.agua, .6)], [1, C.espuma]]), [[p - q * .27, y - h * .84], [p + q * .27, y - h * .84], [p + q * .36, y], [p - q * .36, y]]); }
    papel(x, () => caixa(x, deAlto(x, C.parede, y - h - .12, y - h + .06), a - .06, y - h - .12, w + .12, .18), .04); roda(x, 'rgba(255,255,255,.55)', a + w * .2, y + .02, .16); roda(x, 'rgba(255,255,255,.45)', a + w * .55, y + .03, .2); roda(x, 'rgba(255,255,255,.5)', a + w * .85, y + .02, .15);
  },
  morro(x, cor, a, y, w, h) { papel(x, () => { x.fillStyle = faixa(x, 0, y - h, 0, y, [[0, luz(cor, .16)], [1, luz(cor, -.06)]]); x.beginPath(); x.moveTo(a - w, y); x.bezierCurveTo(a - w * .5, y - h * .2, a - w * .35, y - h, a, y - h); x.bezierCurveTo(a + w * .35, y - h, a + w * .55, y - h * .15, a + w, y); x.closePath(); x.fill(); }, .12); },
};
// Cada lado em duas partes: o chão (terra, água e pedra) e o que foi construído. Em miniatura, só o chão é desenhado.
const LADOS = [
  { serra(x) { DES.morro(x, C.serra2, 3.9, 6.9, 2.3, 2.05); DES.morro(x, C.serra, 2.2, 6.9, 2, 1.3); },      // Laranjeiras do Sul, Campo Mourão e as águas do Paraná
    chao(x) {
      DES.agua(x, [[-6.4, 7.1], [-5.5, 6.44], [-4.2, 6.24], [-3.1, 6.14], [-1.3, 6.1], [-.85, 6.5], [-.9, 7.1]]); DES.onda(x, -4.3, -1.4, .48, 6.42); DES.onda(x, -5.3, -1.3, .48, 6.62);
      papel(x, () => forma(x, deAlto(x, C.pedra, 6.1, 6.5), [[-5.2, 6.5], [-4.95, 6.28], [-4.5, 6.12], [-3.95, 6.16], [-3.55, 6.46]]), .05);
    }, obra(x) {
      DES.cristo(x, 3.9, 4.92, .84); DES.casinha(x, 4.95, 6.42, .74); DES.casinha(x, 3.95, 6.2, .86, '#B9482F');
      DES.silo(x, 1.85, 6, .98); DES.silo(x, 2.44, 6.03, .98); DES.silo(x, 3.03, 6.07, .98); caixa(x, C.aco2, 1.72, 4.58, 1.45, .035);
      DES.predio(x, .35, 5.98, 1.25, .86); papel(x, () => caixa(x, C.parede, .08, 4.8, .5, .36), .04); caixa(x, C.vermelho, .28, 4.86, .09, .25); caixa(x, C.vermelho, .2, 4.94, .25, .09); DES.arvore(x, 1.22, 6.02, .74); DES.arvore(x, -.6, 6.02, .84);
      DES.represa(x, -2.85, 6.16, 1.5, .8, 4);
      papel(x, () => forma(x, deLado(x, C.parede, -4.4, -4.05, .2), [[-4.42, 6.16], [-4.35, 5.05], [-4.09, 5.05], [-4.02, 6.16]]), .06); for (const [q, w] of [[5.24, .15], [5.62, .165], [5.95, .175]]) caixa(x, C.vermelho, -4.22 - w - .01, q, 2 * w + .02, .19);
      caixa(x, C.escuro, -4.4, 4.99, .36, .07); caixa(x, C.luzes || '#FFE27A', -4.33, 4.78, .22, .21); forma(x, C.vermelho, [[-4.42, 4.79], [-4.22, 4.55], [-4.02, 4.79]]);
      if (C.luzes) { x.fillStyle = faixa(x, -4.1, 0, -2, 0, [[0, 'rgba(255,220,120,.55)'], [1, 'rgba(255,220,120,0)']]); x.beginPath(); x.moveTo(-4.1, 4.88); x.lineTo(-2, 4.4); x.lineTo(-2, 5.2); x.fill(); }
      papel(x, () => { forma(x, deLado(x, '#FFFFFF', -3.5, -2.9, .1), [[-3.18, 6.42], [-3.18, 5.72], [-2.8, 6.38]]); forma(x, '#E9EEF2', [[-3.24, 6.42], [-3.24, 5.84], [-3.5, 6.4]]); forma(x, C.vermelho, [[-3.62, 6.45], [-2.72, 6.45], [-2.9, 6.62], [-3.45, 6.62]]); }, .05);
    } },
  { serra(x) { DES.morro(x, C.serra2, 3.7, 6.9, 2.8, 1.5); DES.morro(x, C.serra, .2, 6.9, 2.6, 1.2); },      // Ponta Grossa, Cascavel e Ciudad del Este
    chao(x) {
      DES.agua(x, [[-6.4, 7.1], [-5.5, 6.42], [-4, 6.24], [-2, 6.16], [-1.45, 6.5], [-1.4, 7.1]]); DES.onda(x, -5, -1.9, .48, 6.42); DES.onda(x, -5.4, -1.8, .48, 6.62);
      papel(x, () => { x.fillStyle = deLado(x, C.pedra, 3, 4.7, .22); x.beginPath(); x.moveTo(3.3, 6.25); x.quadraticCurveTo(3.66, 5.6, 3.42, 5.22); x.quadraticCurveTo(2.9, 5, 2.98, 4.56); x.quadraticCurveTo(3.3, 4.38, 3.75, 4.4); x.quadraticCurveTo(4.3, 4.36, 4.66, 4.58); x.quadraticCurveTo(4.74, 5, 4.2, 5.22); x.quadraticCurveTo(3.98, 5.6, 4.34, 6.25); x.fill(); }, .1);
      traca(x, veu(C.pedra2, .8), .05, () => { x.moveTo(3.06, 4.82); x.quadraticCurveTo(3.8, 4.9, 4.6, 4.8); x.moveTo(3.5, 5.28); x.quadraticCurveTo(3.8, 5.34, 4.12, 5.27); x.moveTo(3.54, 5.7); x.quadraticCurveTo(3.8, 5.76, 4.08, 5.69); });
      traca(x, 'rgba(255,255,255,.35)', .04, () => { x.moveTo(3.08, 4.6); x.quadraticCurveTo(3.7, 4.42, 4.5, 4.58); });
    }, obra(x) {
      DES.araucaria(x, 2.5, 6.16, .9); DES.araucaria(x, 1.82, 6.12, .74); DES.araucaria(x, 5, 6.45, .62);
      pe(x, 0, 6, .8); papel(x, () => forma(x, deLado(x, C.parede, -.9, .9, .18), [[-.92, 6], [-.28, 4.9], [0, 5.5], [.28, 4.9], [.92, 6]]), .08); forma(x, luz(C.parede, -.18), [[.28, 4.9], [.92, 6], [.3, 6], [0, 5.5]]);
      forma(x, C.luzes || C.janela, [[-.25, 6], [0, 5.58], [.25, 6]]); traca(x, C.parede2, .02, () => { x.moveTo(0, 5.6); x.lineTo(0, 6); x.moveTo(-.12, 5.8); x.lineTo(.12, 5.8); }); traca(x, C.escuro, .045, () => { x.moveTo(0, 5.5); x.lineTo(0, 4.86); x.moveTo(-.11, 5.02); x.lineTo(.11, 5.02); });
      DES.casinha(x, 1.2, 6.05, .68); DES.casinha(x, -1.28, 6.05, .7, '#B9482F');
      const arco = (t, y0, y1) => (1 - t) ** 2 * 6.36 + 2 * t * (1 - t) * y1 + t * t * y0;
      papel(x, () => traca(x, luz(C.parede, -.12), .15, () => { x.moveTo(-4.95, 6.4); x.quadraticCurveTo(-3.45, 4.5, -1.95, 6.26); }), .07); traca(x, luz(C.parede, .2), .05, () => { x.moveTo(-4.95, 6.35); x.quadraticCurveTo(-3.45, 4.45, -1.95, 6.21); });
      traca(x, luz(C.parede, -.2), .045, () => { for (let i = 0; i < 9; i++) { const a = -4.65 + i * .3, t = (a + 4.95) / 3; x.moveTo(a, arco(t, 6.26, 4.5)); x.lineTo(a, 5.42); } });
      papel(x, () => caixa(x, deAlto(x, C.parede, 5.3, 5.48, .2), -5.45, 5.32, 4, .15), .06); caixa(x, C.escuro, -5.45, 5.3, 4, .03); for (const [a, c] of [[-4.6, C.vermelho], [-3.5, '#2A6FC4'], [-2.3, '#F2B705']]) { caixa(x, c, a, 5.19, .3, .1); caixa(x, c, a + .06, 5.13, .17, .07); }
    } },
  { serra(x) { DES.morro(x, C.serra, 3.2, 6.9, 2.6, 1.4); DES.morro(x, C.serra2, .2, 6.9, 2.4, 1.15); },      // Maringá e Foz do Iguaçu
    chao(x) {
      DES.agua(x, [[-1.45, 7.1], [-1.4, 6.12], [1.2, 6.1], [1.6, 6.5], [1.2, 7.1]]); DES.onda(x, -1.1, 1, .42, 6.34); DES.onda(x, -1.1, 1.1, .42, 6.56);
      papel(x, () => { x.fillStyle = deAlto(x, C.grama2, 4.6, 6.8, .16); x.beginPath(); x.moveTo(-6.2, 7.1); x.quadraticCurveTo(-5.5, 5, -4.7, 4.72); x.quadraticCurveTo(-3.3, 4.5, -2, 4.86); x.quadraticCurveTo(-1.5, 5.3, -1.42, 7.1); x.fill(); }, .1);
      papel(x, () => forma(x, deAlto(x, C.pedra2, 5, 7), [[-5.25, 7.1], [-5, 5.1], [-3.4, 4.98], [-1.98, 5.1], [-1.68, 7.1]]), .06);
      for (const [a, w, y] of [[-4.78, .46, 5.06], [-4.2, .32, 5.14], [-3.76, .7, 5], [-2.95, .36, 5.1], [-2.48, .4, 5.06]]) { x.fillStyle = faixa(x, 0, y, 0, 6.9, [[0, luz(C.agua, .45)], [.25, C.espuma], [1, '#FFFFFF']]); x.beginPath(); x.moveTo(a, y + .05); x.quadraticCurveTo(a + w / 2, y - .06, a + w, y + .05); x.lineTo(a + w * 1.06, 6.8); x.lineTo(a - w * .06, 6.8); x.fill(); x.fillStyle = veu(C.agua, .35); for (const q of [.22, .5, .76]) x.fillRect(a + w * q, y + .12, w * .05, 1.5); }
      for (const [a, r] of [[-4.95, .28], [-4.55, .36], [-4, .32], [-3.45, .4], [-2.85, .34], [-2.3, .36], [-1.95, .26]]) roda(x, 'rgba(255,255,255,.62)', a, 6.66, r);
      DES.moita(x, -5.35, 5.9, 1.1); DES.moita(x, -1.72, 5.6, .8); DES.moita(x, -4.45, 5.06, .7); DES.moita(x, -3, 5.04, .6);
    }, obra(x) {
      DES.arvore(x, 4.95, 6.42, .76, C.rosa); DES.arvore(x, 4.2, 6.3, .95, C.rosa); DES.casinha(x, 1.62, 6.04, .66); DES.arvore(x, 2.15, 6.08, .66, C.rosa);
      pe(x, 3.2, 6.18, .8); papel(x, () => forma(x, deLado(x, C.parede, 2.45, 3.95, .22), [[2.4, 6.18], [3.13, 3.92], [3.27, 3.92], [4, 6.18]]), .09); forma(x, 'rgba(110,70,20,.18)', [[3.2, 3.92], [3.27, 3.92], [4, 6.18], [3.42, 6.18]]);
      traca(x, veu(luz(C.parede, -.35), .45), .018, () => { for (const d of [-.5, -.25, 0, .25, .5]) { x.moveTo(3.2 + d * .12, 4.1); x.lineTo(3.2 + d * 1.3, 6.1); } }); traca(x, C.escuro, .045, () => { x.moveTo(3.2, 3.92); x.lineTo(3.2, 3.42); x.moveTo(3.07, 3.58); x.lineTo(3.33, 3.58); });
      forma(x, C.luzes || C.janela, [[3.02, 6.18], [3.18, 5.3], [3.34, 6.18]]);
      DES.represa(x, -1.22, 6.12, 2.3, .78, 7);
      papel(x, () => forma(x, deLado(x, C.parede, -1.75, -1.5), [[-1.74, 6.05], [-1.7, 4.95], [-1.52, 4.95], [-1.48, 6.05]]), .05); forma(x, C.telha, [[-1.78, 4.96], [-1.61, 4.62], [-1.44, 4.96]]); caixa(x, '#2A8F4E', -1.73, 5.25, .24, .1); caixa(x, '#F2C21B', -1.735, 5.38, .25, .1); caixa(x, '#2A6FC4', -1.74, 5.51, .26, .1);
    } },
  { serra(x) { DES.morro(x, C.serra2, -4.7, 7, 2.3, 1.9); DES.morro(x, C.serra, 1.2, 6.9, 2.8, 1.15); },      // Porto Alegre, Curitiba e Balneário Camboriú
    chao(x) {
      DES.agua(x, [[2.55, 7.1], [3.05, 6.4], [4.4, 6.3], [5.3, 6.42], [6.4, 7.1]]); x.save(); papel(x, () => { x.fillStyle = faixa(x, 0, 5.7, 0, 6.36, [[0, '#FFC65A'], [1, '#F07F3C']]); x.beginPath(); x.arc(4.86, 6.34, .5, Math.PI, 0); x.fill(); }, .12); x.restore(); DES.onda(x, 3.3, 5.5, .44, 6.5); traca(x, 'rgba(255,190,90,.8)', .04, () => { for (const [q, w] of [[6.48, .3], [6.58, .22], [6.68, .14]]) { x.moveTo(4.86 - w, q); x.lineTo(4.86 + w, q); } });
      papel(x, () => { x.fillStyle = deAlto(x, C.areia, 6.2, 6.9); x.beginPath(); x.moveTo(-6.4, 7.1); x.quadraticCurveTo(-5, 6.35, -3, 6.24); x.quadraticCurveTo(-1.6, 6.24, -1, 7.1); x.fill(); }, .06); DES.agua(x, [[-6.4, 7.1], [-5.1, 6.68], [-2.6, 6.56], [-1.1, 7.1]]); DES.onda(x, -4.6, -1.9, .46, 6.74);
    }, obra(x) {
      papel(x, () => caixa(x, deAlto(x, C.reboco, 5.7, 6.35), 3.25, 5.72, .9, .62), .05); vidros(x, 3.3, 5.8, .8, .4, 4, 2); papel(x, () => forma(x, deLado(x, C.parede, 3.66, 3.96, .2), [[3.66, 5.72], [3.71, 4.35], [3.91, 4.35], [3.96, 5.72]]), .05); caixa(x, C.vermelho, 3.7, 4.35, .22, .16); caixa(x, C.vermelho, 3.69, 4.62, .24, .07);
      pe(x, 2.2, 6.04, .95); papel(x, () => { x.fillStyle = deLado(x, C.parede, 1.3, 3.1, .16); x.beginPath(); x.moveTo(1.34, 6.04); x.lineTo(1.22, 5.5); x.quadraticCurveTo(2.2, 4.98, 3.18, 5.5); x.lineTo(3.06, 6.04); x.fill(); }, .08); forma(x, C.vermelho, [[1.28, 5.68], [3.12, 5.68], [3.08, 5.9], [1.32, 5.9]]);
      x.fillStyle = 'rgba(70,40,10,.3)'; x.beginPath(); x.ellipse(2.2, 5.44, .8, .1, 0, 0, 7); x.fill(); x.fillStyle = C.grama; x.beginPath(); x.ellipse(2.2, 5.46, .6, .055, 0, 0, 7); x.fill(); traca(x, luz(C.parede, -.16), .035, () => { for (let i = 0; i < 10; i++) { x.moveTo(1.33 + i * .194, 5.44 - .17 * Math.sin((i + .5) / 10 * 3.14)); x.lineTo(1.4 + i * .178, 6.02); } });
      pe(x, 0, 6, 1.1); for (const [a, r] of [[-.68, .4], [.68, .4], [0, .64]]) { papel(x, () => { x.fillStyle = C.luzes ? deAlto(x, '#F5C85E', 5, 6) : faixa(x, a - r, 0, a + r, 0, [[0, '#F6FCFD'], [.5, '#CDE9F0'], [1, '#9CC9D8']]); x.beginPath(); x.arc(a, 6 - r * .55, r, Math.PI, 0); x.lineTo(a + r, 6); x.lineTo(a - r, 6); x.fill(); }, .07); traca(x, C.luzes ? '#6B5A3A' : '#4F7F93', .022, () => { for (const k of [-.72, -.48, -.24, 0, .24, .48, .72]) { x.moveTo(a + k * r, 6); x.lineTo(a + k * r, 6 - r * .55 - r * Math.sqrt(1 - k * k)); } for (const q of [0, .28, .55, .95]) { const m = q <= .55 ? r : r * Math.sqrt(1 - (q - .55) ** 2); x.moveTo(a - m, 6 - r * q); x.lineTo(a + m, 6 - r * q); } }); }
      DES.araucaria(x, 1.08, 6.06, .56); DES.moita(x, -1.15, 6.04, .7);
      DES.predio(x, -3.98, 6.34, .46, 1.35, C.parede, 2); DES.predio(x, -3.5, 6.28, .46, 2.1, C.parede2, 1); DES.predio(x, -2.42, 6.2, .5, 2.42, C.parede2, 1); DES.predio(x, -2.96, 6.24, .54, 1.8, C.parede, 2); DES.predio(x, -1.86, 6.16, .5, 1.5, C.parede, 2);
      for (const [a, y, c] of [[-3.5, 6.52, C.vermelho], [-2.35, 6.47, '#2A6FC4']]) { caixa(x, C.tronco, a - .015, y - .2, .03, .26); papel(x, () => { x.fillStyle = c; x.beginPath(); x.moveTo(a - .3, y - .14); x.quadraticCurveTo(a, y - .5, a + .3, y - .14); x.fill(); }, .03); }
      traca(x, C.escuro, .025, () => { x.moveTo(-5.85, 5.75); x.lineTo(-4.5, 5.05); }); papel(x, () => { x.fillStyle = C.vermelho; caminho(x, -5.42, 5.58, .32, .26, .05); x.fill(); }, .04); caixa(x, '#CFEAF2', -5.38, 5.62, .24, .1); traca(x, C.escuro, .025, () => { x.moveTo(-5.26, 5.58); x.lineTo(-5.26, 5.44); });
    } },
];
function rosacea(x, r0, r1, n, voltas, cor, l) {                 // o rendado das cédulas
  traca(x, cor, l, () => { for (let j = 0; j < voltas; j++) for (let i = 0; i <= 360; i++) { const g = i * Math.PI / 180, r = (r0 + r1) / 2 + (r1 - r0) / 2 * Math.cos(n * g + j * 6.2832 / voltas), a = Math.cos(g) * r, b = Math.sin(g) * r; if (i) x.lineTo(a, b); else x.moveTo(a, b); } });
}
// O miolo do tabuleiro. n = pontos do quadrado de 14 casas.
function desenhaMiolo(x, n, semPlaca) {
  const u = n / 14; S = u; sorte = 7;
  x.save(); x.scale(u, u); x.translate(7, 7); x.beginPath(); x.rect(-7, -7, 14, 14); x.clip();
  x.fillStyle = redondo(x, 0, 0, .5, 9.4, [[0, C.meio], [.5, C.fundo], [1, C.borda]]); x.fillRect(-7, -7, 14, 14);
  for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; x.fillStyle = redondo(x, 0, 0, 1.5, 7.5, [[0, veuDe(C.raio, 1)], [1, veuDe(C.raio, .25)]]); x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); x.lineTo(Math.cos(a + .098) * 11, Math.sin(a + .098) * 11); x.fill(); }
  rosacea(x, 2.05, 3.15, 12, 10, veu(C.fio, C.luzes ? .3 : .3), .014); rosacea(x, 3.15, 3.5, 36, 4, veu(C.fio, C.luzes ? .36 : .34), .014); traca(x, veu(C.fio, .5), .02, () => { x.arc(0, 0, 3.56, 0, 6.2832); });
  if (C.luzes) for (let i = 0; i < 90; i++) { const a = acaso() * 14 - 7, b = acaso() * 14 - 7; if (Math.hypot(a, b) > 3.7) roda(x, `rgba(255,246,214,${(.25 + acaso() * .6).toFixed(2)})`, a, b, .012 + acaso() * .022); }
  const noLado = (s, recorta, f) => { x.save(); x.rotate(s * Math.PI / 2); if (recorta) { x.beginPath(); x.moveTo(0, 0); x.lineTo(7, 7); x.lineTo(-7, 7); x.closePath(); x.clip(); } f(); x.restore(); };
  for (let s = 0; s < 4; s++) noLado(s, true, () => {
    papel(x, () => { x.fillStyle = deAlto(x, C.serra3, 5, 7); x.beginPath(); x.moveTo(-7, 7); x.bezierCurveTo(-5.2, 5, -4, 5.15, -2.9, 5.55); x.bezierCurveTo(-1.6, 5, -.4, 5.25, .8, 5.5); x.bezierCurveTo(2.2, 4.9, 4.4, 4.9, 7, 7); x.fill(); }, .12);
    LADOS[s].serra(x);
    papel(x, () => { x.fillStyle = faixa(x, 0, 5.9, 0, 7, [[0, luz(C.grama, .14)], [.35, C.grama], [1, C.grama2]]); x.beginPath(); x.ellipse(0, 9.5, 8.6, 3.58, 0, 0, 6.2832); x.fill(); }, .1);
    LADOS[s].chao(x);
  });
  for (let s = 0; s < 4; s++) noLado(s, false, () => {           // os cantos: um bosque que emenda um lado no outro
    papel(x, () => { x.fillStyle = redondo(x, 6.9, 6.9, .2, 1.75, [[0, C.grama2], [.6, C.grama], [1, luz(C.grama, .14)]]); x.beginPath(); x.arc(6.9, 6.9, 1.62, 0, 6.2832); x.fill(); }, .1);
    if (visual.cidades !== 'miniatura' || semPlaca !== true) LADOS[s].obra(x);
    DES.moita(x, 5.95, 6.56, 1); DES.moita(x, 5.5, 6.62, .7); DES.moita(x, -5.95, 6.56, .9);
  });
  // a avenida que liga as cidades
  const av = 6.78, rua = (cor, l, tra) => { x.save(); x.strokeStyle = cor; x.lineWidth = l; x.lineJoin = 'round'; if (x.setLineDash) x.setLineDash(tra || []); caminho(x, -av, -av, 2 * av, 2 * av, .5); x.stroke(); x.restore(); };
  papel(x, () => rua(C.luzes ? '#6C7695' : '#FBF1D2', .27), .06); rua(C.luzes ? '#2B3352' : '#70767D', .2); rua(C.luzes ? '#FFD469' : '#FFE9A0', .018, [.16, .13]);
  x.restore();
  if (!semPlaca) {
    x.save(); x.shadowColor = 'rgba(40,24,0,.55)'; x.shadowBlur = .3 * u; x.shadowOffsetY = .08 * u; x.fillStyle = C.latao; caminho(x, 3.02 * u, 2.27 * u, 7.96 * u, 2.84 * u, .46 * u); x.fill(); x.beginPath(); x.arc(7 * u, 7 * u, 1.85 * u, 0, 6.2832); x.fill(); x.restore();
    x.fillStyle = faixa(x, 0, 2.27 * u, 0, 5.11 * u, [[0, '#FFE9AE'], [.45, C.latao], [1, '#8E6422']]); caminho(x, 3.02 * u, 2.27 * u, 7.96 * u, 2.84 * u, .46 * u); x.fill();
    x.save(); caminho(x, 3.1 * u, 2.35 * u, 7.8 * u, 2.68 * u, .4 * u); x.clip(); desenhaPlaca(x, 3.1 * u, 2.35 * u, 7.8 * u, 2.68 * u); x.restore();
    x.save(); x.translate(7 * u, 7 * u); x.scale(u, u); x.fillStyle = faixa(x, -1.3, -1.3, 1.3, 1.3, [[0, '#FFEDB8'], [.4, C.latao], [.6, '#A87A2C'], [1, '#F2D48B']]); x.beginPath(); x.arc(0, 0, 1.85, 0, 6.2832); x.fill(); x.fillStyle = luz(C.latao, -.45); x.beginPath(); x.arc(0, 0, 1.56, 0, 6.2832); x.fill(); x.beginPath(); x.arc(0, 0, 1.5, 0, 6.2832); x.clip(); desenhaBola(x, 1.5); x.restore();
  }
}
const veuDe = (c, k) => c.replace(/[\d.]+\)$/, t => +(parseFloat(t) * k).toFixed(3) + ')');
// A bolinha do Claude, no meio do tabuleiro: laranja, com o nome na letra do jogo. Desenho próprio. lisa = sem brilho pintado (o 3D tem o dele).
function desenhaBola(x, r, lisa) {
  x.fillStyle = lisa ? redondo(x, 0, 0, 0, r * 1.1, [[0, '#FF9A2B'], [.6, '#F47A16'], [1, '#C9530A']]) : redondo(x, -.34 * r, -.42 * r, .04 * r, 1.3 * r, [[0, '#FFC566'], [.3, '#FF9A2B'], [.7, '#EE7413'], [1, '#B4470A']]); x.fillRect(-r, -r, 2 * r, 2 * r);
  if (!lisa) { x.fillStyle = faixa(x, 0, -.86 * r, 0, -.3 * r, [[0, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); x.beginPath(); x.ellipse(0, -.56 * r, .58 * r, .3 * r, 0, 0, 6.2832); x.fill(); x.fillStyle = redondo(x, 0, .75 * r, 0, .7 * r, [[0, 'rgba(255,214,130,.55)'], [1, 'rgba(255,214,130,0)']]); x.fillRect(-r, 0, 2 * r, r); }
  relevo(x, 'Claude', 0, -.16 * r, 1.62 * r, .62 * r, 900, .54 * r, .2 * r, '#FFFFFF', 'rgba(255,255,255,0)', 'rgba(110,40,0,.55)', .045);
}
// O papel de parede: as mesmas figuras, só um tom mais escuras. Azulejo de 4 por 4 casas, que se repete.
function desenhaPapel(x, n) {
  const u = n / 4;
  x.fillStyle = PAPEL.fundo; x.fillRect(0, 0, n, n);
  if (!temP()) return;
  x.fillStyle = PAPEL.traco;
  for (const [i, a, b, g] of [[0, 1, 1, -.14], [1, 3, 1, 0], [2, 2, 3, .1], [3, 0, 3, -.08], [3, 4, 3, -.08]]) { x.save(); x.translate(a * u, b * u); x.rotate(g); x.scale(u * .86 / 24, u * .86 / 24); x.translate(-12, -12); x.fill(new raiz.Path2D(FIGURAS[i]), 'evenodd'); x.restore(); }
  for (const [a, b] of [[0, 0], [4, 0], [0, 4], [4, 4], [2, 2], [0, 2], [4, 2], [2, 0], [2, 4]]) { x.beginPath(); x.arc(a * u, b * u, .05 * u, 0, 7); x.fill(); }
}
// A placa de rua esmaltada, com o nome do jogo.
function desenhaPlaca(x, a, b, w, h) {
  const u = h / 3.3, [c0, c1] = C.chapa;
  x.fillStyle = faixa(x, a, b, a, b + h, [[0, luz(c0, .1)], [.45, c0], [1, c1]]); x.fillRect(a, b, w, h);
  x.fillStyle = redondo(x, a + w * .3, b - h * .2, 0, w * .62, [[0, 'rgba(255,255,255,.26)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(a, b, w, h);
  x.lineWidth = .1 * u; x.strokeStyle = '#FFFFFF'; caminho(x, a + .24 * u, b + .24 * u, w - .48 * u, h - .48 * u, .34 * u); x.stroke();
  x.lineWidth = .03 * u; x.strokeStyle = 'rgba(255,255,255,.55)'; caminho(x, a + .38 * u, b + .38 * u, w - .76 * u, h - .76 * u, .24 * u); x.stroke();
  relevo(x, TEMA.nome, a + w / 2, b + .46 * u, w - 1.7 * u, h - .92 * u, 900, 1.42 * u, .5 * u, '#FFFFFF', 'rgba(255,255,255,0)', 'rgba(0,14,50,.6)', .035);
  for (const [p, q] of [[.66, .5], [.66, -.5], [-.66, .5], [-.66, -.5]]) if (w > 5 * u) parafuso(x, p > 0 ? a + p * u : a + w + p * u, b + h / 2 + Math.sign(q) * (h / 2 - .66 * u), .13 * u);
}
function parafuso(x, a, b, r) { x.save(); x.shadowColor = 'rgba(0,10,40,.6)'; x.shadowBlur = r * .7; x.fillStyle = faixa(x, a - r, b - r, a + r, b + r, [[0, '#FFF0C2'], [.5, C.latao], [1, '#7D5719']]); x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.restore(); x.strokeStyle = 'rgba(80,50,5,.75)'; x.lineWidth = r * .24; x.beginPath(); x.moveTo(a - r * .55, b + r * .4); x.lineTo(a + r * .55, b - r * .4); x.stroke(); }
// A plaquinha do Feriado, com o que já juntou.
function desenhaPote(x, w, h, v) {
  x.fillStyle = faixa(x, 0, 0, 0, h, [[0, '#FFE27A'], [.5, '#FFC93A'], [1, '#E9A512']]); x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(90,55,0,.55)'; x.lineWidth = .035 * h; caminho(x, .1 * h, .1 * h, w - .2 * h, .8 * h, .14 * h); x.stroke();
  escreve(x, v ? 'Pote: R$\u00a0' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : 'Pote vazio', w / 2, .14 * h, w - .5 * h, .72 * h, 900, .58 * h, .2 * h, TINTA);
}
// As costas da carta do monte.
function desenhaCarta(x, w, h) {
  x.fillStyle = '#FFFDF6'; x.fillRect(0, 0, w, h);
  x.save(); caminho(x, .06 * h, .06 * h, w - .12 * h, .88 * h, .07 * h); x.clip();
  x.fillStyle = redondo(x, w / 2, h * .42, 0, w * .62, [[0, '#FFE27A'], [.6, '#FFC81F'], [1, '#EBA40C']]); x.fillRect(0, 0, w, h);
  x.save(); x.translate(w / 2, h * .42); rosacea(x, .1 * h, 1.1 * h, 9, 12, 'rgba(150,90,0,.2)', .008 * h); x.restore(); x.restore();
  x.strokeStyle = 'rgba(21,32,43,.75)'; x.lineWidth = .012 * h; caminho(x, .1 * h, .1 * h, w - .2 * h, .8 * h, .05 * h); x.stroke();
  x.save(); x.translate(w / 2 - .31 * h, .0 * h); SINAIS.carta(x, .62 * h); x.restore();
  escreve(x, 'Sorte na estrada', w / 2, .715 * h, w - .34 * h, .18 * h, 900, .155 * h, .08 * h, TINTA);
}
Object.assign(Arte, { TEMAS, CIDADES, visual, usaVisual, paleta: () => C, desenhaCasa, desenhaCanto, desenhaLado, desenhaMiolo, desenhaPlaca, desenhaBola, desenhaCarta, desenhaPote, desenhaPapel, mistura });
usaVisual(raiz.DONOS_VISUAL);
if (no) module.exports = Arte;
})(typeof window !== 'undefined' ? window : globalThis);
