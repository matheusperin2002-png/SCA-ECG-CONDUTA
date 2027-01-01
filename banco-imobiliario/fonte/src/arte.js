// Tudo que é desenho: peças, sinais, dados e as casas do tabuleiro (num canvas, usado pela mesa em 3D e pela plana). Nada aqui decide jogada.
(function (raiz) {
'use strict';
const TEMA = typeof module !== 'undefined' && module.exports ? require('./tema.js') : raiz.TEMA;
const FONTE = '"Overpass Variable", Overpass, "Helvetica Neue", Arial, sans-serif';

// Cada peça tem a sua cor: quem escolhe a peça escolhe a cor. d = desenho de 24 x 24.
const PECAS = [
  { nome: 'Capivara', cor: '#7A4A26', d: 'M2.600 15.200c0-4 3-6.400 7.200-6.400h3.700l2.300-2.700c.6-.7 1.800-.6 2.100.3l.4 1 2.400 1c.9.4 1.400 1.200 1.400 2.200v.9c0 .8-.5 1.400-1.300 1.500l-3.200.4c-.4 1.300-.9 2.100-1.700 2.700V19h-2.400v-2H8.200v2H5.800v-2.300c-2-.1-3.200-.5-3.200-1.500z' },
  { nome: 'Pinhão', cor: '#D62828', d: 'M12 1.600c1.100 2.400 5.400 6.800 5.400 12.600 0 4.600-2.300 8.200-5.400 8.200s-5.400-3.600-5.400-8.200C6.600 8.400 10.900 4 12 1.600zm-2.700 11c0 3.300 1 5.800 2.100 6.800-.5-2-.7-4.600-.4-7.800.2-2 .5-3.600.8-4.800-1.400 1.800-2.500 3.700-2.500 5.800z' },
  { nome: 'Araucária', cor: '#2E7D32', d: 'M10.900 22.400h2.200v-8.100c4.200-.2 7.700-2.300 9.100-5.700-1.700 1.400-3.500 2-5.200 2.100 1.600-1.200 2.700-2.700 3.100-4.500-1.800 1.500-3.700 2.300-5.400 2.400C15.500 6 14.300 3.300 12 1.600 9.700 3.300 8.500 6 9.300 8.600 7.600 8.500 5.700 7.700 3.900 6.200c.4 1.800 1.500 3.300 3.100 4.500-1.700-.1-3.500-.7-5.200-2.100 1.400 3.400 4.900 5.500 9.100 5.700z' },
  { nome: 'Cuia', cor: '#F3722C', d: 'M5.400 8.600h11.700v2.200H5.400zM6 12h10.500c.3 5.700-1.700 10.400-5.300 10.400S5.700 17.700 6 12zM13.300 7.500l4.300-5.300c.4-.5 1.100-.6 1.600-.2s.6 1.100.2 1.600l-3.200 3.900z' },
  { nome: 'Trator', cor: '#F2B705', d: 'M7.200 12.400a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3.100a1.900 1.900 0 1 1 0 3.800 1.900 1.900 0 0 1 0-3.800zM18.200 15.800a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600zm0 2.200a1.100 1.100 0 1 1 0 2.200 1.100 1.100 0 0 1 0-2.200zM3.400 11.800V3.400h8.100l1.900 5.800h4.300V5.300h1.900v3.900c1.300.2 2.200 1.300 2.200 2.600v2.800a5 5 0 0 0-8.300 3.900h-.3c0-4-2.600-6.900-6-7.300-1.300-.1-2.600.1-3.800.6zm2.300-6.200v3.600h5L9.700 5.600z' },
  { nome: 'Avião', cor: '#1565C0', d: 'M21.600 15.600v-2l-7.900-5V4a1.700 1.700 0 0 0-3.400 0v4.600l-7.900 5v2l7.900-2.400v4.500l-2.400 1.700v1.500l4.100-1.100 4.100 1.100v-1.500l-2.400-1.700v-4.500z' },
  { nome: 'Lancha', cor: '#00959A', d: 'M1.600 13.400h20.800c-.8 3.800-3 6.300-6 6.300H6.700c-2.600 0-4.400-2.300-5.100-6.300zM6.300 12l2.300-5.700h3.900l5.500 5.700zM3 21.100h18v1.300H3z' },
  { nome: 'Moto', cor: '#2B2D33', d: 'M5.300 12.300a4.700 4.700 0 1 0 0 9.400 4.700 4.700 0 0 0 0-9.400zm0 2.700a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM18.700 12.300a4.700 4.700 0 1 0 0 9.400 4.700 4.700 0 0 0 0-9.400zm0 2.700a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM4.200 8.300h6.700l2.400-2.600h1.400L13.800 4V2.600h3.800l2.700 8c-2.700-.2-5 1-6.200 3.300-.5 1-.7 2-.7 3.100h-2.200c0-3.500-2.800-6.300-6.200-6.300-.4 0-.8 0-1.200.1z' },
  { nome: 'Bola', cor: '#E0559A', d: 'M12 1.800a10.200 10.200 0 1 0 0 20.400 10.200 10.200 0 0 0 0-20.400zM12 7.600l4.200 3-1.600 4.900H9.400L7.800 10.600zM11 3.800v2.600L7.700 8.800 5.300 8A8.300 8.300 0 0 1 11 3.800zM13 3.800A8.300 8.300 0 0 1 18.700 8l-2.400.8L13 6.400zM4.500 9.800l2.300.8 1.300 3.900-1.500 2A8.200 8.200 0 0 1 4.500 9.800zM19.500 9.800a8.200 8.200 0 0 1-2.100 6.700l-1.500-2 1.300-3.900zM9.600 17.300h4.800l.9 2.200a8.300 8.300 0 0 1-6.600 0z' },
  { nome: 'Tucano', cor: '#7B2CBF', d: 'M2.600 22.300c-.4-7.900 1.500-15 6-17.600 1.300-.8 2.700-1.100 4.200-1.100 5.200 0 9.200 2.600 9.600 7.900-2.100-1.900-4.900-2.700-7.900-2.500-.3 6.900-3.700 13.300-11.900 13.300zM9.800 6.400a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z' },
];
const luzDe = h => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
// A cor da letra sobre a cor h: a que tiver mais contraste, o branco ou a tinta escura (luz da tinta: .0137).
const claro = h => (luzDe(h) + .05) / .0637 > 1.05 / (luzDe(h) + .05);
const sobre = h => claro(h) ? '#15202B' : '#FFFFFF';

const ficha = (i, tam = 28) => `<svg class="peca" width="${tam}" height="${tam}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15.500" fill="${PECAS[i].cor}"/><path transform="translate(6.400 6.400) scale(.8)" fill="${sobre(PECAS[i].cor)}" fill-rule="evenodd" d="${PECAS[i].d}"/></svg>`;

const TRACOS = {
  volta: 'M15 5l-7 7 7 7', menu: 'M4 7h16M4 12h16M4 17h16', mais: 'M12 5v14M5 12h14', menos: 'M5 12h14', fecha: 'M6 6l12 12M18 6L6 18',
  som: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11', mudo: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
  titulos: 'M6 3.500h12v17H6zM6 9h12M9 13h6M9 16.500h4', troca: 'M4 8.500h14l-4-4M20 15.500H6l4 4', mesa: 'M5 20V10M12 20V4M19 20v-7', lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  relogio: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 7.500V12l3 2', mapa: 'M4 4h16v16H4zM8 8h8v8H8z', cheia: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', girar: 'M20 12a8 8 0 1 1-2.400-5.700M20 3.500V8h-4.500', cubo: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', mira: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4', perto: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20M10.500 8v5M8 10.500h5',
  certo: 'M5 12.500l4.500 4.500L19 7.500', grade: 'M4 4h16v16H4zM9.300 4v16M14.700 4v16', semSinal: 'M3 3l18 18M5 12.500a10 10 0 0 1 4.500-2.600M14.500 9.900A10 10 0 0 1 19 12.500M8.500 16a5 5 0 0 1 7 0M12 19.500h.01', seta: 'M9 5l7 7-7 7', desfaz: 'M5 9h9a5 5 0 0 1 0 10H9M5 9l4-4M5 9l4 4',
};
const traco = (n, tam = 22) => `<svg class="traco" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TRACOS[n]}"/></svg>`;
const casinha = (n, tam = 15) => n === 5
  ? `<svg class="obra" width="${tam * 1.5}" height="${tam}" viewBox="0 0 24 16" role="img" aria-label="hotel"><path fill="#C62828" d="M3 15.500V3L12 .500 21 3v12.500z"/><path fill="#fff" d="M6 5h2v2H6zm5 0h2v2h-2zm5 0h2v2h-2zM6 9h2v2H6zm5 0h2v6h-2zm5 0h2v2h-2z"/></svg>`
  : Array(n).fill(`<svg class="obra" width="${tam}" height="${tam}" viewBox="0 0 16 16" aria-hidden="true"><path fill="#D9622B" d="M8 1 .800 7.300h14.400z"/><path fill="#2E7D32" d="M2.800 7.300h10.400V15H2.800z"/><path fill="#fff" d="M6.700 10h2.600v5H6.700z"/></svg>`).join('');

/* ---------- as casas do tabuleiro ---------- */

// Medidas em casas: cada lado tem um canto de 2 x 2 e 14 casas de 1 x 2. O tabuleiro tem 18 x 18.
const FUNDO = 2, LADO = 16, TAM = 18;
const TINTA = '#15202B';
const GRAFITE = '#20242B', CINZA = '#6C7480';
const corDaCasa = c => { const k = TEMA.casas[c]; return k.t === 'cidade' ? TEMA.grupos[k.g].hex : k.t === 'loja' ? GRAFITE : k.t === 'empresa' ? CINZA : null; };

function quebraLinhas(x, texto, larg) {
  const v = [];
  for (const p of texto.split(' ')) { const t = v.length ? v[v.length - 1] + ' ' + p : p; if (v.length && x.measureText(t).width <= larg) v[v.length - 1] = t; else v.push(p); }
  return v;
}
// Maior letra em que o texto cabe na caixa. Devolve as linhas; deixa a fonte escolhida em x.
function encaixa(x, texto, larg, alt, peso, max, min) {
  for (let f = max; ; f *= .95) {
    x.font = `${peso} ${f}px ${FONTE}`;
    const l = quebraLinhas(x, texto, larg);
    if ((l.every(t => x.measureText(t).width <= larg) && l.length * f * 1.06 <= alt) || f <= min) return { l, f };
  }
}
function escreve(x, texto, cx, y0, larg, alt, peso, max, min, cor, meio = true) {
  const { l, f } = encaixa(x, texto, larg, alt, peso, max, min);
  x.fillStyle = cor; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const h = l.length * f * 1.06;
  l.forEach((t, i) => x.fillText(t, cx, y0 + (meio ? (alt - h) / 2 : 0) + f * .8 + i * f * 1.06));
  return h;
}

const SINAIS = {
  // placa amarela de pista sinuosa
  carta(x, u) {
    x.save(); x.translate(.5 * u, .78 * u);
    x.save(); x.rotate(Math.PI / 4); x.fillStyle = '#FFC400'; x.strokeStyle = TINTA; x.lineWidth = .035 * u; x.beginPath(); cantos(x, -.27 * u, -.27 * u, .54 * u, .54 * u, .05 * u); x.fill(); x.stroke(); x.restore();
    x.strokeStyle = TINTA; x.lineWidth = .07 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(-.03 * u, .2 * u); x.bezierCurveTo(-.17 * u, .08 * u, .18 * u, .02 * u, .02 * u, -.1 * u); x.lineTo(.02 * u, -.14 * u); x.stroke();
    x.fillStyle = TINTA; x.beginPath(); x.moveTo(-.075 * u, -.12 * u); x.lineTo(.02 * u, -.25 * u); x.lineTo(.115 * u, -.12 * u); x.fill();
    x.restore();
  },
  imposto(x, u) {
    x.save(); x.translate(.5 * u, .76 * u); x.fillStyle = '#fff'; x.strokeStyle = TINTA; x.lineWidth = .035 * u;
    x.beginPath(); x.moveTo(-.2 * u, -.3 * u); x.lineTo(.2 * u, -.3 * u); x.lineTo(.2 * u, .28 * u);
    for (let i = 0; i < 4; i++) { x.lineTo((.15 - i * .1) * u, .22 * u); x.lineTo((.1 - i * .1) * u, .28 * u); }
    x.closePath(); x.fill(); x.stroke();
    x.beginPath(); for (const y of [-.18, -.08, .02]) { x.moveTo(-.11 * u, y * u); x.lineTo(.11 * u, y * u); } x.stroke(); x.restore();
  },
  bonus(x, u) {
    x.save(); x.translate(.5 * u, .76 * u); x.fillStyle = '#12805C'; x.beginPath(); x.arc(0, 0, .28 * u, 0, 7); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = .06 * u; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(0, -.15 * u); x.lineTo(0, .13 * u); x.moveTo(-.11 * u, .03 * u); x.lineTo(0, .14 * u); x.lineTo(.11 * u, .03 * u); x.stroke(); x.restore();
  },
};
function cantos(x, a, b, w, h, r) { x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

// Uma casa comum, na origem, com u pontos por casa. v = 0 fica do lado de dentro do tabuleiro.
function desenhaCasa(x, c, u) {
  const k = TEMA.casas[c], cor = corDaCasa(c), rs = v => 'R$ ' + v;
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, u, FUNDO * u);
  if (k.t === 'cidade') {
    x.fillStyle = cor; x.fillRect(0, 0, u, .46 * u);
    x.fillStyle = TINTA; x.fillRect(0, .46 * u, u, .025 * u);
    escreve(x, k.nome, .5 * u, .56 * u, .88 * u, .8 * u, 700, .2 * u, .11 * u, TINTA);
    escreve(x, rs(k.preco), .5 * u, 1.62 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else if (k.t === 'loja') {
    x.fillStyle = cor; x.fillRect(0, 0, u, 1.5 * u);
    escreve(x, 'Fancar', .5 * u, .12 * u, .84 * u, .26 * u, 500, .18 * u, .1 * u, '#C9D0D8');
    escreve(x, k.nome.replace('Fancar ', ''), .5 * u, .42 * u, .88 * u, .66 * u, 800, .24 * u, .12 * u, '#FFFFFF');
    escreve(x, k.cidade, .5 * u, 1.14 * u, .88 * u, .3 * u, 500, .13 * u, .09 * u, '#C9D0D8');
    escreve(x, rs(k.preco), .5 * u, 1.62 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else if (k.t === 'empresa') {
    x.fillStyle = '#E3E7EB'; x.fillRect(0, 0, u, 1.5 * u);
    x.fillStyle = cor; x.fillRect(0, 0, u, .3 * u);
    escreve(x, 'Empresa', .5 * u, .04 * u, .86 * u, .24 * u, 600, .15 * u, .1 * u, '#FFFFFF');
    escreve(x, k.nome, .5 * u, .44 * u, .88 * u, .94 * u, 800, .21 * u, .12 * u, TINTA);
    escreve(x, rs(k.preco), .5 * u, 1.62 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else {
    x.fillStyle = { carta: '#FFF6D6', imposto: '#F6E3E1', bonus: '#DFF1EA' }[k.t]; x.fillRect(0, 0, u, FUNDO * u);
    SINAIS[k.t](x, u);
    escreve(x, k.nome, .5 * u, 1.16 * u, .9 * u, .46 * u, 700, .17 * u, .09 * u, TINTA);
    if (k.valor) escreve(x, (k.t === 'bonus' ? 'Receba ' : 'Pague ') + rs(k.valor), .5 * u, 1.66 * u, .92 * u, .24 * u, 600, .15 * u, .1 * u, TINTA);
  }
  x.strokeStyle = TINTA; x.lineWidth = .025 * u; x.strokeRect(0, 0, u, FUNDO * u);
}
// Um canto, 2 x 2, lido de quem olha o lado que começa nele.
function desenhaCanto(x, c, u) {
  const k = TEMA.casas[c], G = FUNDO * u;
  const fundo = { partida: '#12805C', patio: '#F0F2F4', descanso: '#55C1EE', blitz: '#C62828' }[k.t];
  x.fillStyle = fundo; x.fillRect(0, 0, G, G);
  if (k.t === 'partida') {
    escreve(x, 'Partida', G / 2, .2 * u, 1.7 * u, .5 * u, 800, .46 * u, .2 * u, '#fff');
    x.strokeStyle = '#fff'; x.lineWidth = .15 * u; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(1.6 * u, 1.06 * u); x.lineTo(.42 * u, 1.06 * u); x.moveTo(.72 * u, .78 * u); x.lineTo(.42 * u, 1.06 * u); x.lineTo(.72 * u, 1.34 * u); x.stroke();
    escreve(x, 'Receba R$ 200', G / 2, 1.5 * u, 1.8 * u, .32 * u, 600, .24 * u, .12 * u, '#fff');
  } else if (k.t === 'patio') {
    x.fillStyle = '#20242B'; x.fillRect(.52 * u, 0, 1.48 * u, 1.48 * u);
    x.save(); x.beginPath(); x.rect(.52 * u, 0, 1.48 * u, .2 * u); x.clip(); x.fillStyle = '#FFC400';
    for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo((.52 + i * .2) * u, .2 * u); x.lineTo((.62 + i * .2) * u, .2 * u); x.lineTo((.76 + i * .2) * u, 0); x.lineTo((.66 + i * .2) * u, 0); x.fill(); }
    x.restore();
    escreve(x, 'Pátio do Detran', 1.26 * u, .3 * u, 1.3 * u, .62 * u, 800, .28 * u, .12 * u, '#fff');
    x.save(); x.translate(1.26 * u, 1.2 * u); x.fillStyle = '#FFC400'; x.beginPath(); cantos(x, -.42 * u, -.1 * u, .36 * u, .2 * u, .03 * u); x.fill(); x.beginPath(); cantos(x, -.02 * u, -.2 * u, .26 * u, .3 * u, .04 * u); x.fill(); x.strokeStyle = '#FFC400'; x.lineWidth = .05 * u; x.beginPath(); x.moveTo(-.1 * u, -.08 * u); x.lineTo(-.38 * u, -.22 * u); x.stroke(); x.fillStyle = '#fff'; for (const q of [-.3, .12]) { x.beginPath(); x.arc(q * u, .13 * u, .07 * u, 0, 7); x.fill(); } x.restore();
    escreve(x, 'Só de visita', 1.1 * u, 1.56 * u, 1.6 * u, .34 * u, 700, .2 * u, .1 * u, TINTA);
  } else if (k.t === 'descanso') {
    x.save(); x.translate(G / 2, 1.24 * u); x.fillStyle = '#FFC400'; x.beginPath(); x.arc(.7 * u, -.44 * u, .15 * u, 0, 7); x.fill();
    x.strokeStyle = TINTA; x.lineWidth = .07 * u; x.beginPath(); x.moveTo(0, -.64 * u); x.lineTo(0, .56 * u); x.stroke();
    for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#fff' : '#C62828'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, .58 * u, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); x.closePath(); x.fill(); }
    x.restore();
    escreve(x, 'Feriado', G / 2, .1 * u, 1.6 * u, .44 * u, 800, .42 * u, .2 * u, TINTA);
  } else {
    escreve(x, 'Blitz', G / 2, .16 * u, 1.6 * u, .6 * u, 800, .56 * u, .2 * u, '#fff');
    x.save(); x.translate(G / 2, 1.16 * u); x.fillStyle = '#F3722C'; x.beginPath(); x.moveTo(-.08 * u, -.3 * u); x.lineTo(.08 * u, -.3 * u); x.lineTo(.24 * u, .2 * u); x.lineTo(-.24 * u, .2 * u); x.fill(); x.fillRect(-.34 * u, .2 * u, .68 * u, .08 * u); x.fillStyle = '#fff'; x.fillRect(-.14 * u, -.1 * u, .28 * u, .1 * u); x.restore();
    escreve(x, 'Vá para o Pátio', G / 2, 1.54 * u, 1.8 * u, .32 * u, 600, .24 * u, .12 * u, '#fff');
  }
  x.strokeStyle = TINTA; x.lineWidth = .025 * u; x.strokeRect(0, 0, G, G);
}
// A faixa de um lado (canto do começo + 14 casas), 16 x 2, de quem olha por fora. O canto fica à direita; as casas seguem para a esquerda.
function desenhaLado(x, lado, u) {
  for (let i = 0; i < 15; i++) {
    x.save();
    x.translate((i ? 14 - i : 14) * u, 0);
    x.beginPath(); x.rect(0, 0, (i ? 1 : FUNDO) * u, FUNDO * u); x.clip();
    if (i) desenhaCasa(x, lado * 15 + i, u); else desenhaCanto(x, lado * 15, u);
    x.restore();
  }
}
// O miolo: calçada de pedrinha com desenho próprio e a placa com o nome. n = pontos do quadrado.
function desenhaMiolo(x, n, semPlaca) {
  const u = n / 14;
  x.fillStyle = '#E9EDEC'; x.fillRect(0, 0, n, n);
  // rosáceas de pinhão, como as da calçada de pedrinha, num tom só um pouco mais escuro
  const p = u * 1.75;
  x.fillStyle = '#D9E0DF';
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
    x.save(); x.translate((a + .5) * p, (b + .5) * p); if ((a + b) % 2) x.rotate(Math.PI / 4);
    for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -p * .05); x.bezierCurveTo(p * .2, -p * .16, p * .12, -p * .34, 0, -p * .44); x.bezierCurveTo(-p * .12, -p * .34, -p * .2, -p * .16, 0, -p * .05); x.fill(); }
    x.restore();
  }
  x.strokeStyle = TINTA; x.lineWidth = .03 * u; x.strokeRect(0, 0, n, n);
  if (!semPlaca) { x.save(); x.beginPath(); cantos(x, 2.2 * u, 5.35 * u, 9.6 * u, 3.3 * u, .45 * u); x.clip(); desenhaPlaca(x, 2.2 * u, 5.35 * u, 9.6 * u, 3.3 * u); x.restore(); }
}
// A placa de rua com o nome do jogo.
function desenhaPlaca(x, a, b, w, h) {
  const u = h / 3.3;
  x.fillStyle = '#0A4DA0'; x.fillRect(a, b, w, h);
  x.strokeStyle = '#fff'; x.lineWidth = .11 * u; x.beginPath(); cantos(x, a + .2 * u, b + .2 * u, w - .4 * u, h - .4 * u, .32 * u); x.stroke();
  escreve(x, TEMA.nome, a + w / 2, b + .45 * u, w - 1.2 * u, h - .9 * u, 800, 1.55 * u, .5 * u, '#fff');
}
// As costas da carta do monte, com o mesmo sinal da casa de carta.
function desenhaCarta(x, w, h) {
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#FFC400'; x.beginPath(); cantos(x, .05 * h, .05 * h, w - .1 * h, .9 * h, .08 * h); x.fill();
  x.save(); x.translate(w / 2 - .3 * h, -.03 * h); SINAIS.carta(x, .6 * h); x.restore();
  escreve(x, 'Sorte na estrada', w / 2, .74 * h, w - .3 * h, .18 * h, 800, .15 * h, .08 * h, TINTA);
}

const Arte = { PECAS, FONTE, FUNDO, LADO, TAM, TINTA, GRAFITE, CINZA, claro, sobre, ficha, traco, casinha, corDaCasa, desenhaCasa, desenhaCanto, desenhaLado, desenhaMiolo, desenhaPlaca, desenhaCarta, cantos };
if (typeof module !== 'undefined' && module.exports) module.exports = Arte; else raiz.Arte = Arte;
})(typeof window !== 'undefined' ? window : globalThis);
