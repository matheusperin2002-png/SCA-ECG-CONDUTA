// Tudo que é desenho: peças, sinais, dados e as casas do tabuleiro (num canvas, usado pela mesa em 3D e pela plana). Nada aqui decide jogada.
(function (raiz) {
'use strict';
const TEMA = typeof module !== 'undefined' && module.exports ? require('./tema.js') : raiz.TEMA;
const FONTE = '"Overpass Variable", Overpass, "Helvetica Neue", Arial, sans-serif';

// Cada peça tem a sua cor: quem escolhe a peça escolhe a cor. d = desenho de 24 x 24. Peça nova entra no fim, e motor.js (PECAS) e mesa.js (modelos) acompanham.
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
  { nome: 'Gralha-azul', cor: '#6CC4FA', d: 'M1.500 20.800l6-7.700C7.700 8.700 9.900 5.800 13 5l.300-3 2 2.300c.3-.9.8-1.700 1.500-2.400l.3 3c1.500.6 2.500 1.700 2.900 3.100l3.200 1.600-3.200 1.200c-.3 4.500-3.300 8.200-8 8.700L6.500 20zM15.700 8.200a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM8.600 15.100c1.700-2.300 3.800-3.200 6.300-3.200-.6 2.900-2.700 4.700-5.800 4.900zM10.800 20.200l1.500-.1v2.400h-1.500zM13.600 19.800l1.500-.4v3.100h-1.500z' },
  { nome: 'Quati', cor: '#F7B1A8', d: 'M7.600 13.600c.4-2.600 2.600-4.200 5.500-4.200h3.100l2-1.800c.5-.5 1.300-.4 1.600.2l.5 1.100 3.100 2.700c.5.4.4 1-.1 1.200l-3.700.9c-.5 1.300-1.200 2.100-1.800 2.600V21.500h-2.300v-4H11v4H8.700v-4c-.9-.9-1.300-2.200-1.100-3.900zM18.500 10.700a.7.7 0 1 0 1.400 0 .7.7 0 1 0-1.400 0zM4.100 13.300l2.700-.6.600 2.300-2.800 1zM3.200 10l2.700-.4.700 2.300-2.800.6zM2.700 6.700l2.700-.200.400 2.400-2.700.4zM2.700 3.400l2.800.200-.1 2.200-2.700.1zM2.900 2.700C3.100 1.400 3.800.7 4.500.9c.7.100 1.100.9 1 2z' },
  { nome: 'Onça-pintada', cor: '#A9D130', d: 'M4.700 8.200A3.300 3.300 0 1 1 9 4.600a10 10 0 0 1 6 0 3.300 3.300 0 1 1 4.300 3.600 9.300 9.300 0 0 1 1.500 5.100c0 5-3.900 8.700-8.800 8.700s-8.800-3.700-8.800-8.700c0-1.900.5-3.600 1.500-5.100zM7.400 12.700a1.300 1.300 0 1 0 2.600 0 1.300 1.300 0 1 0-2.600 0zM14 12.700a1.300 1.300 0 1 0 2.600 0 1.300 1.300 0 1 0-2.600 0zM10 15.800h4L12 18.400zM11.100 7.400a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0zM8 8.800a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0zM14.200 8.800a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0zM4.800 15.200a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0zM17.400 15.200a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0zM6.600 18a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0zM15.600 18a.9.9 0 1 0 1.800 0 .9.9 0 1 0-1.800 0z' },
  { nome: 'Caramelo', cor: '#DDA15E', d: 'M7.200 4.300c3-1.300 6.600-1.300 9.600 0 1.500 3 1.800 6.200 1.200 9.400-.700 4.600-2.900 8-6 8s-5.300-3.400-6-8c-.6-3.200-.3-6.400 1.200-9.400zM5.700 3.400C2.900 4 1 7.300 1 11.500c0 2.500.9 4.400 2.300 4.400 1.300 0 1.500-1.700 1.400-3.700-.1-3.300.1-6.200 1-8.800zM18.300 3.400c2.800.6 4.700 3.900 4.700 8.100 0 2.500-.9 4.400-2.300 4.400-1.300 0-1.500-1.700-1.400-3.700.1-3.300-.1-6.200-1-8.800zM8.200 10a1.200 1.200 0 1 0 2.400 0 1.200 1.200 0 1 0-2.400 0zM13.400 10a1.200 1.200 0 1 0 2.400 0 1.200 1.200 0 1 0-2.400 0zM9.600 15h4.800c0 1.700-1.100 2.900-2.400 2.900s-2.400-1.200-2.400-2.900z' },
  { nome: 'Gato', cor: '#AEB6BF', d: 'M3.200 1.800l5.400 4a10.500 10.500 0 0 1 6.800 0l5.400-4 .4 10.400c0 5.300-4 9.300-9.200 9.300s-9.200-4-9.200-9.300zM6.900 12.300a1.500 1.500 0 1 0 3 0 1.500 1.500 0 1 0-3 0zM14.100 12.300a1.500 1.500 0 1 0 3 0 1.500 1.500 0 1 0-3 0zM10.400 15.600h3.200L12 17.800z' },
  { nome: 'Carro', cor: '#8C1C3F', d: 'M4.900 10.200L6.600 5a2.400 2.400 0 0 1 2.300-1.700h6.200A2.400 2.400 0 0 1 17.400 5l1.700 5.200a2.800 2.800 0 0 1 2.300 2.800v5.200a1 1 0 0 1-1 1H20v1.300a1.500 1.500 0 0 1-3 0v-1.300H7v1.300a1.500 1.500 0 0 1-3 0v-1.300h-.4a1 1 0 0 1-1-1V13a2.800 2.800 0 0 1 2.300-2.800zM7.300 10h9.400l-1.300-4.200a.7.700 0 0 0-.7-.5H9.300a.7.700 0 0 0-.7.5zM5.200 14.200a1.400 1.400 0 1 0 2.800 0 1.400 1.400 0 1 0-2.800 0zM16 14.200a1.400 1.400 0 1 0 2.800 0 1.400 1.400 0 1 0-2.800 0zM9.700 15.500h4.600v1.500H9.700z' },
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
  coroa: 'M4 18.500h16M4 15l-1-8.500 5 3.500 4-6 4 6 5-3.500-1 8.500z', relogio: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 7.500V12l3 2', mapa: 'M4 4h16v16H4zM8 8h8v8H8z', cheia: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', girar: 'M20 12a8 8 0 1 1-2.400-5.700M20 3.500V8h-4.500', cubo: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', mira: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4', perto: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20M10.500 8v5M8 10.500h5',
  certo: 'M5 12.500l4.500 4.500L19 7.500', grade: 'M4 4h16v16H4zM9.300 4v16M14.700 4v16', semSinal: 'M3 3l18 18M5 12.500a10 10 0 0 1 4.500-2.600M14.500 9.900A10 10 0 0 1 19 12.500M8.500 16a5 5 0 0 1 7 0M12 19.500h.01', seta: 'M9 5l7 7-7 7', desfaz: 'M5 9h9a5 5 0 0 1 0 10H9M5 9l4-4M5 9l4 4',
};
const traco = (n, tam = 22) => `<svg class="traco" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TRACOS[n]}"/></svg>`;
const casinha = (n, tam = 15) => n === 5
  ? `<svg class="obra" width="${tam * 1.5}" height="${tam}" viewBox="0 0 24 16" role="img" aria-label="hotel"><path fill="#C62828" d="M3 15.500V3L12 .500 21 3v12.500z"/><path fill="#fff" d="M6 5h2v2H6zm5 0h2v2h-2zm5 0h2v2h-2zM6 9h2v2H6zm5 0h2v6h-2zm5 0h2v2h-2z"/></svg>`
  : Array(n).fill(`<svg class="obra" width="${tam}" height="${tam}" viewBox="0 0 16 16" aria-hidden="true"><path fill="#D9622B" d="M8 1 .800 7.300h14.400z"/><path fill="#2E7D32" d="M2.800 7.300h10.400V15H2.800z"/><path fill="#fff" d="M6.700 10h2.600v5H6.700z"/></svg>`).join('');

/* ---------- um símbolo para cada casa (desenhos próprios, de 24 x 24) e a logo da Fancar ---------- */
const bola = (a, b, r) => `M${a - r} ${b}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const ret = (a, b, w, h) => `M${a} ${b}h${w}v${h}h${-w}z`;
const gira = (pts, cx, cy, g) => 'M' + pts.map(([a, b]) => `${(cx + a * Math.cos(g) - b * Math.sin(g)).toFixed(2)} ${(cy + a * Math.sin(g) + b * Math.cos(g)).toFixed(2)}`).join('L') + 'z';
const carro = (cima, a, b, vidros) => `${cima}H${b + 3.1}a3.100 3.100 0 0 0-6.200 0H${a + 3.1}a3.100 3.100 0 0 0-6.200 0z${vidros}${bola(a, 17.2, 2.3)}${bola(a, 17.2, .8)}${bola(b, 17.2, 2.3)}${bola(b, 17.2, .8)}`;
const cruzinha = (x, y) => `M${x - .7} ${y}h1.400v1.300h1.400v1.300h-1.400v2h-1.400v-2h-1.400v-1.300h1.400z`;
const SIMBOLOS = {
  rua: 'M9.500 3h5l6 18h-17z' + ret(11.4, 4.5, 1.2, 3) + ret(11.2, 10, 1.6, 3.6) + ret(11, 16, 2, 3.6),
  semaforo: 'M8 2h8v15H8z' + bola(12, 4.8, 1.6) + bola(12, 9.5, 1.6) + bola(12, 14.2, 1.6) + ret(11, 17.8, 2, 4.4),
  lampiao: 'M7.300 4.700L12 1.500l4.700 3.200zM8.200 5.500h7.600l-1.300 6h-5z' + ret(11.1, 12.3, 1.8, 7.6) + ret(8.5, 20.5, 7, 1.7),
  bandeira: ret(3, 2, 1.7, 20) + 'M5.600 3h15.900v11H5.600zM13.550 4.700l5.800 3.800-5.800 3.800-5.800-3.800z' + bola(13.55, 8.5, 1.8),
  sacola: 'M4.500 8.500h15l1 13.500h-17z' + 'M7.500 7.700V6.500a4.500 4.500 0 0 1 9 0v1.200h-1.900V6.500a2.600 2.600 0 0 0-5.200 0v1.200z',
  caravela: 'M5.500 4H11c.9 2.700.9 5.300 0 8H5.500c.9-2.700.9-5.300 0-8zM13 3h6.500c1 3 1 6 0 9H13c1-3 1-6 0-9zM1.800 12.800h2.400v1.500h14v-1.500h4c-.3 4.800-2.500 8.400-6 8.400H8c-3.500 0-5.900-3.600-6.200-8.400z',
  gota: 'M12 1.800c3.600 5 6.700 8.500 6.700 12.700a6.700 6.700 0 0 1-13.400 0C5.300 10.300 8.400 6.800 12 1.800zM7.800 14.500a4.200 4.200 0 0 0 3.400 4.100v-1.800a2.400 2.400 0 0 1-1.600-2.300z',
  livro: 'M2 5c3.700-1.100 6.900-.700 9.200 1v14c-2.300-1.600-5.500-1.900-9.200-1zM22 5c-3.700-1.100-6.900-.700-9.200 1v14c2.300-1.600 5.500-1.900 9.200-1z',
  flor: [0, 1, 2, 3, 4, 5].map(i => bola(+(12 + 5 * Math.cos(i * 1.0472)).toFixed(2), +(8.8 + 5 * Math.sin(i * 1.0472)).toFixed(2), 2.4)).join('') + bola(12, 8.8, 2.1) + ret(11.1, 16.8, 1.8, 5.4),
  guardasol: 'M12 2.500a9.500 9.500 0 0 1 9.500 9h-19a9.500 9.500 0 0 1 9.500-9z' + ret(11.1, 12.3, 1.8, 7.5) + ret(4, 20.5, 16, 1.7),
  cristo: bola(12, 3.6, 2) + 'M1.500 6.700h21v2.600l-7.300 1.500.9 11.400H7.900l.9-11.400-7.300-1.500z',
  pato: 'M3.200 11.500c2.200 1.700 5 1.700 7.100.7 1-.5 1.500-1.400 1.200-2.600C10.800 6.800 12 3 15.400 3c2.300 0 3.900 1.600 4.100 3.500l3 1-3 1.700c-.200 1.400-.700 2.400-.700 3.500 0 3.700-3.200 5.800-7.700 5.800S3.500 16.300 3.200 11.500z' + bola(15.8, 6.3, .9) + ret(2, 20.2, 20, 1.7),
  capelo: 'M12 3.500L1 8.800l11 5.300 11-5.300zM5.500 12.600v4.700c1.700 1.800 3.800 2.700 6.500 2.700s4.800-.900 6.500-2.700v-4.700L12 15.800z' + ret(20.4, 11.2, 1.6, 7),
  cruz: bola(12, 12, 10.2) + 'M10.100 5.500h3.800v4.600h4.600v3.800h-4.600v4.600h-3.800v-4.600H5.500v-3.800h4.600z',
  termas: [6, 11, 16].map(x => `M${x} 2.500c-2.200 2.700 2.200 4.300 0 7.500h2c2.200-3.200-2.200-4.800 0-7.500z`).join('') + 'M2.500 12h19c0 5-2.600 9-6.300 9H8.800c-3.700 0-6.300-4-6.300-9z',
  veleiro: 'M11 2v13.500H3zM12.800 4.500c3.900 2.500 6.700 6.300 7.200 11h-7.200zM2 17h20l-3 4.800H5z',
  farol: 'M9.500 8.500h5L16.300 22H7.700zM9.100 11.500h5.800l.3 2.600H8.800zM8.300 17h7.400l.3 2.600H8z' + ret(10, 4.5, 4, 3.2) + 'M8.800 3.800L12 1.300l3.200 2.500zM8.700 5.700L2 3.300v5.400zM15.300 5.700L22 3.300v5.400z',
  taca: 'M3.800 3.500c5.300-1.900 11.100-1.900 16.400 0 1.200 3.200-.900 5.900-4.500 7-1.500 3-1.300 7.200.9 11.700H7.400c2.200-4.500 2.400-8.700.9-11.700-3.600-1.100-5.700-3.800-4.500-7zM6.300 6.200h11.400v1.300H6.300zM9.800 14h4.400v1.300H9.800z',
  gruta: 'M1.800 22V12C1.800 6 6.300 1.800 12 1.800S22.200 6 22.200 12v10h-4.700v-9.500c0-3.600-2.500-6-5.500-6s-5.500 2.400-5.500 6V22z' + ret(10, 8.5, 4, 9.5) + ret(8.3, 19.3, 7.4, 2.7),
  igreja: cruzinha(12, 1.2) + 'M12 6.600l5 5V22h-3.400v-4a1.600 1.600 0 0 0-3.200 0v4H7V11.600zM2 15.500l3.700-2.300V22H2zM22 15.500l-3.700-2.300V22H22z',
  peixe: 'M1.500 12C4.700 7.300 8.300 5.200 12.300 5.200c3.100 0 5.600 1.300 7.700 3.600l2.500-3.300v13L20 15.200c-2.100 2.300-4.600 3.600-7.700 3.600-4 0-7.600-2.100-10.800-6.800z' + bola(7.3, 10.7, 1.2),
  torre: 'M11.100 1.200h1.800c.3 6 1.100 10.600 6.100 20.800h-4.300c-.200-2.800-1.300-4.300-2.700-4.300S9.500 19.200 9.300 22H5C10 11.800 10.800 7.200 11.100 1.200zM10.300 9.700h3.400v1.100h-3.400zM8.700 14h6.600v1.300H8.700z',
  ponte: 'M2.500 11C5.700 4.700 8.800 2.800 12 2.800s6.300 1.900 9.500 8.200h-2.200C17 6.600 14.600 4.800 12 4.800S7 6.600 4.700 11z' + ret(7.6, 7.8, 1.3, 3.2) + ret(11.35, 6, 1.3, 5) + ret(15.1, 7.8, 1.3, 3.2) + ret(1.5, 11.8, 21, 2.2) + ret(4, 14.8, 2.6, 4.2) + ret(17.4, 14.8, 2.6, 4.2) + ret(2, 20, 20, 1.8),
  arvore: 'M12 1.800a6.200 6.200 0 0 1 5.900 4.400 4.900 4.900 0 0 1-.700 9.700h-3.900V22h-2.600v-6.100H6.800a4.900 4.900 0 0 1-.7-9.700A6.200 6.200 0 0 1 12 1.800z',
  cone: cruzinha(12, .8) + 'M12 6l6.900 16h-4.500L12 14.500 9.600 22H5.100z',
  marco: 'M12 1.500l2.600 4V18H9.400V5.500z' + ret(9.4, 8, 5.2, 1.5) + ret(9.4, 12, 5.2, 1.5) + ret(6, 19, 12, 3),
  cataratas: [[1.5, 5, 3.6, 10.5], [6, 3, 2.2, 13], [9.1, 2, 4.6, 14], [14.6, 3, 2.2, 13], [17.7, 5, 4.8, 10.5]].map(([a, b, w, h]) => `M${a} ${b + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${+(h - w / 2).toFixed(2)}h${-w}z`).join('') + bola(4, 19.7, 2.3) + bola(9.3, 19.8, 2.6) + bola(14.9, 19.8, 2.6) + bola(20.2, 19.7, 2.3),
  sol: 'M4.700 14a7.300 7.300 0 0 1 14.600 0z' + ret(11.1, 1.5, 1.8, 3.4) + 'M2.800 6.300L4.100 5l2.500 2.500-1.300 1.300zM19.900 5l1.300 1.300-2.500 2.500-1.300-1.300z' + ret(1.5, 15.6, 21, 1.9) + ret(5, 19.2, 14, 1.9),
  estadio: 'M1.500 9c0-2.800 4.700-5 10.500-5s10.500 2.200 10.500 5v6.500c0 2.800-4.700 5-10.500 5s-10.500-2.200-10.500-5zM4.800 9c0 1.500 3.200 2.800 7.200 2.800s7.200-1.300 7.200-2.800S16 6.200 12 6.200 4.800 7.500 4.800 9z' + ret(5.6, 13.6, 1.3, 4) + ret(11.35, 14.4, 1.3, 4.3) + ret(17.1, 13.6, 1.3, 4),
  coracao: 'M12 21.800C4.800 16.600 1.700 12.900 1.700 8.700A5.500 5.500 0 0 1 12 5.800a5.500 5.500 0 0 1 10.300 2.900c0 4.200-3.100 7.900-10.300 13.100zM10.700 8h2.600v2.500h2.500v2.600h-2.500v2.500h-2.600v-2.500H8.200v-2.600h2.500z',
  estufa: 'M12 2.200a6.300 6.300 0 0 1 6.300 6.300v1.700h4.200V21.500h-21V10.200h4.200V8.500A6.300 6.300 0 0 1 12 2.200zM7.700 9.900h3.500V4.600a4.500 4.500 0 0 0-3.500 4.300zM12.800 9.900h3.500v-1a4.500 4.500 0 0 0-3.500-4.300z' + [3, 7, 11, 15, 19].map(a => ret(a - .1, 12, 2.2, 3.3) + ret(a - .1, 16.7, 2.2, 3.1)).join(''),
  cristoluz: bola(12, 7.2, 1.8) + 'M2 10h20v2.400l-6.900 1.300.8 8.500H8.100l.8-8.500L2 12.400z' + ret(11.2, 1, 1.6, 3) + 'M4.600 4.200l1.200-1.200 2.300 2.300-1.200 1.200zM18.200 3l1.200 1.200-2.300 2.300-1.200-1.200z',
  bondinho: 'M1 5L23 1.800v1.700L1 6.700z' + ret(11.2, 5.9, 1.6, 3.2) + 'M6.200 9.700h11.600a2.200 2.200 0 0 1 2.200 2.200V19a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7.100a2.200 2.200 0 0 1 2.200-2.200z' + ret(5.9, 12, 3.3, 4.2) + ret(10.35, 12, 3.3, 4.2) + ret(14.8, 12, 3.3, 4.2),
  chale: 'M12 2L1.500 15.500h3.200V22h14.600v-6.500h3.200zM9.300 11.500h5.400v3.600H9.300zM10.300 17h3.400v5h-3.400zM17.500 3.200h2.200v5.600l-2.200-2.800z',
  coberta: 'M1.500 9.500C4.500 4.800 8 2.800 12 2.800s7.500 2 10.500 6.700v1.800h-21zM5.200 9.300h2.900l1-4C7.400 6 6.200 7.300 5.200 9.300zM10.300 9.300h3.400l-.7-4.600h-2zM15.900 9.300h2.900c-1-2-2.200-3.300-3.900-4z' + ret(2.6, 12.2, 2, 9.8) + ret(19.4, 12.2, 2, 9.8) + ret(6.5, 17.6, 4.400, 1.5) + ret(7.9, 19.1, 1.600, 2.9) + ret(13.1, 17.6, 4.400, 1.5) + ret(14.5, 19.1, 1.600, 2.9),
  pedalinho: 'M3.500 13.500c0-3 .300-5.500-.300-7.700-.200-.900-1-.800-1.300 0l-1.100.300C1 3.600 2.500 2.400 4.200 2.700c2.300.400 2.700 2.700 2.500 5-.100 1.300-.200 2.300 0 3.300h3.100V6.800h9.400V11h2.600c.6 2.600-.700 6.300-3.800 6.300H7.300c-2.400 0-3.800-1.500-3.800-3.800zM11.500 8.500V11h6V8.500z' + 'M1 19c2-1.500 3.700-1.500 5.500 0s3.700 1.500 5.500 0 3.700-1.500 5.500 0 3.500 1.500 5.500 0v2c-2 1.500-3.700 1.500-5.500 0s-3.700-1.500-5.500 0-3.700 1.500-5.500 0-3.500-1.500-5.500 0z',
  prato: bola(12, 12, 6.400) + bola(12, 12, 4.500) + bola(12, 12, 3) + 'M1 2.500h1.100v5h.800v-5h1.100v5h.800v-5h1v6.300c0 1-.600 1.700-1.300 2V21.500H2.300V10.800C1.600 10.500 1 9.800 1 8.800zM20.100 2.500c1.900 1 2.900 3.600 2.900 6.800 0 2-.400 3.300-1.300 3.900v8.300h-1.600z',
  trigo: 'M12 1.200c2 1.700 2 4.600 0 6.800-2-2.200-2-5.100 0-6.800z' + [9.5, 14, 18.5].map(y => `M11.200 ${y}c-4 0-6.300-1.800-6.700-5.200 4 0 6.700 1.800 6.700 5.200zM12.800 ${y}c4 0 6.300-1.800 6.700-5.200-4 0-6.700 1.800-6.700 5.200z`).join('') + ret(11.2, 19.2, 1.6, 3.6),
  usina: ret(3.5, 3.5, 17, 2.6) + 'M4.700 7h14.600l2.200 11H2.500zM7 8.500h2l-.400 9.500h-2.400zM11 8.500h2l.2 9.500h-2.400zM15 8.500h2l.8 9.500h-2.400z' + ret(1.5, 19.4, 21, 2.2),
  turbina: bola(12, 12, 10.5) + bola(12, 12, 8.5) + bola(12, 12, 1.9) + [0, 1, 2, 3, 4].map(i => gira([[2.6, -.6], [6.2, -3.4], [7.4, -.8], [6.6, 1.6], [2.7, .7]], 12, 12, i * 1.2566)).join(''),
  raio: 'M14 1L3.800 13.700h6.700L8.800 23 20.200 9.400H13z',
  hamburguer: 'M2.500 10.300C2.500 5.800 6.600 3 12 3s9.500 2.800 9.500 7.300z' + bola(8, 7.3, .8) + bola(12, 5.6, .8) + bola(16, 7.3, .8) + 'M2 11.600h20v1.800l-3.200 1.700-3.400-1.700-3.400 1.700-3.400-1.700-3.400 1.700L2 13.400z' + 'M2.700 16.700h18.600v1.400a3 3 0 0 1-3 3H5.700a3 3 0 0 1-3-3z',
  carrinho: 'M1 3h4.300l1 3.700h16.500l-2.700 9.800H7L3.800 5H1zM8.600 9l.5 2h3V9zM14 9v2h3.400l.5-2zM9.600 12.700l.4 1.700h2.100v-1.700zM14 12.700v1.700h2.600l.4-1.700z' + bola(9, 19.8, 2) + bola(17.8, 19.8, 2),
  perfume: 'M7 9.700h10a2.700 2.700 0 0 1 2.700 2.700v7a2.700 2.700 0 0 1-2.700 2.700H7a2.700 2.700 0 0 1-2.700-2.700v-7A2.700 2.700 0 0 1 7 9.700z' + ret(7.5, 13, 9, 5.5) + ret(10, 6.7, 4, 2.2) + ret(8.7, 1.8, 6.6, 4.1),
  sushi: bola(10, 14.5, 8) + bola(10, 14.5, 6) + 'M8 11.800h4.200l1 2.700-2.300 2.900H8.300l-1.600-2.700z' + 'M12.600 5.200L21.700 .600l.8 1.400-8.100 4.200zM15.900 7.300L23 5.600l.4 1.600-6.100 1.600z',
  hatch: carro('M1.500 17v-3.800c0-1.200.8-2 2-2.300l2.800-.7L9 6.700c.4-.600 1-.9 1.700-.9h5.800c.9 0 1.700.5 2.100 1.300l1.800 3.300 1 .6c.7.400 1.100 1.100 1.100 1.900V17', 6.3, 17.7, 'M8.200 10.300l2.200-2.800h2.300v2.800zM14 7.500h2.600l1.400 2.800h-4z'),
  suv: carro('M1.500 17v-5.300c0-1 .6-1.700 1.500-1.800l3.300-.6 2.100-3.700c.4-.7 1-1 1.800-1h8.700c1 0 1.700.6 1.900 1.500l1.200 4.400V17', 6.3, 17.7, 'M8.300 9.400l1.800-3.100h2.700v3.100zM14.200 6.300H19l.7 3.100h-5.500z'),
  seda: carro('M1 17v-2.700c0-1.100.7-1.900 1.800-2.100l3.700-.7 3-3.400c.5-.5 1-.8 1.700-.8h4c.7 0 1.300.2 1.800.7l3 3.200 1.700.4c.8.2 1.300.9 1.300 1.700V17', 6, 17.9, 'M8.600 11.300l2.400-2.500h1.600v2.500zM13.800 8.800h1.700l2.400 2.500h-4.100z'),
  picape: carro('M1 17v-3.600c0-1 .7-1.800 1.700-2l2.500-.4 1.900-4c.4-.8 1-1.200 1.800-1.200h4.200c.6 0 1 .5 1 1v4.100H23V17', 5.8, 18, 'M7 10.700l1.400-3.200h1.300v3.200zM11 7.500h1.600v3.200H11z'),
  furgao: carro('M1.500 17v-4.400c0-.8.3-1.400.8-2L6 5.700c.5-.6 1.200-1 2-1h13c.8 0 1.500.7 1.500 1.500V17', 6, 17.8, 'M4.600 10.800L7.400 7h2.500v3.800z'),
  eletrico: carro('M1.500 17v-2.900c0-1.500 1-2.500 2.500-3C6.300 7.500 9 5.700 12.500 5.700s6.500 1.700 8.300 5c1 .5 1.700 1.500 1.700 2.800V17', 6.3, 17.7, 'M7 11c1.300-2 3-3.200 5-3.400V11zM15.400 7.800l-2.200 4.300H15l-.6 3 3-4.300h-1.800l.9-2.600z'),
  jipe: carro('M1 17v-5.200c0-.7.5-1.300 1.200-1.300h4.300L7.800 5.300h12V17', 5.800, 16.4, 'M8.400 9.800l.8-3.100h2.700v3.100z' + ret(13.3, 6.7, 4.8, 3.1)) + ret(20.7, 8.6, 2.2, 5.8) + ret(8.2, 3, 11, 1.3),
  cupe: carro('M1 17v-2.300c0-1.200.8-2 2-2.300l4-1c2.400-2.700 4.500-3.900 7-3.900 3.200 0 5.700 1.400 8 4.400.6.500 1 1.200 1 2V17', 6, 18, 'M9 11.300c1.500-1.500 3.100-2.200 5-2.200 1.700 0 3.300.700 4.800 2.200z'),
};
const SIMBOLO = { 1: 'rua', 2: 'cristo', 4: 'pato', 6: 'semaforo', 7: 'trigo', 8: 'capelo', 9: 'cruz', 11: 'termas', 12: 'usina', 13: 'veleiro', 14: 'farol', 16: 'lampiao', 18: 'taca', 19: 'gruta', 20: 'hamburguer', 21: 'bandeira', 22: 'igreja', 23: 'carrinho', 24: 'peixe', 26: 'sacola', 28: 'torre', 29: 'ponte', 31: 'caravela', 33: 'arvore', 35: 'cone', 36: 'turbina', 38: 'raio', 40: 'gota', 42: 'marco', 44: 'cataratas', 46: 'livro', 47: 'sol', 49: 'estadio', 50: 'perfume', 51: 'flor', 52: 'coracao', 53: 'sushi', 54: 'estufa', 56: 'guardasol', 58: 'cristoluz', 59: 'bondinho',
  60: 'chale', 61: 'coberta', 62: 'pedalinho', 63: 'prato' };      // a chave é o número da casa em qualquer tabuleiro (numero)
// A logo do Grupo Fancar, contornada a partir do site do grupo (ferramentas/contorno.py). 100 x 33,6.
const AZUL_FANCAR = '#005698';
const LOGO_FANCAR = 'M11.53 0.06L12.52 0L13.85 0.32L32.24 8.15L33.41 8.97L33.88 9.53L34.29 10.29L34.52 11.62L34.41 12.76L33.4 15.22L25.98 31.77L24.84 32.95L24.09 33.37L22.57 33.63L21.07 33.42L16.13 31.33L15.72 30.95L15.71 23.75L16.13 23.59L21.63 23.56L21.86 23.37L22.21 22.61L23.33 19.58L23.31 19.39L22.95 19.22L17.26 19.24L17.07 19.32L16.69 19.81L15.98 21.66L15.94 21.75L15.8 21.66L15.65 20.91L15.67 14.46L15.94 14.15L26.9 14.08L27.25 13.7L28.91 9.53L28.82 9.1L11.39 9.02L10.25 9.29L9.63 9.72L9.18 10.29L8.73 11.15L8.38 13.14L8.38 27.35L8.16 27.78L7.97 27.83L6.46 27.24L2.48 25.56L1.72 25.1L0.89 24.32L0.39 23.51L0.1 22.2L0.12 21.4L0.39 20.28L8.35 2.39L8.73 1.69L9.59 0.81L10.44 0.3ZM39.84 7.64L40.39 7.5L41.33 7.47L42.28 7.65L42.66 7.88L42.85 8.21L42.47 8.62L41.15 8.31L40.39 8.39L40.01 8.56L39.51 9.15L39.38 9.72L39.43 10.67L39.79 11.24L40.39 11.6L40.96 11.65L41.57 11.62L42.09 11.31L42.33 10.67L42.09 10.43L41.15 10.36L40.9 9.91L41 9.72L41.33 9.61L42.66 9.59L43.1 9.72L43.23 9.91L43.25 10.29L43.13 11.24L42.87 11.81L42.47 12.15L41.52 12.45L40.39 12.45L39.44 12.13L38.87 11.62L38.52 10.67L38.54 9.15L38.95 8.21L39.44 7.79ZM44.11 7.64L44.56 7.53L46.64 7.55L47.4 7.74L47.87 8.21L48.03 8.78L47.97 9.67L47.88 9.91L47.14 10.67L47.77 12L47.59 12.35L47.4 12.43L46.98 12.19L46.26 11.03L45.69 10.6L45.32 10.59L44.94 10.76L44.73 12.19L44.37 12.36L44.04 12.19L43.92 11.81L43.92 7.83ZM48.93 7.64L49.11 7.55L49.49 7.61L49.68 7.83L49.77 11.05L50.24 11.52L50.81 11.64L51.57 11.55L52.01 11.24L52.19 10.67L52.22 7.83L52.71 7.55L53.09 7.81L53.08 11.05L52.93 11.62L52.52 12.09L51.57 12.45L50.62 12.49L49.49 12.17L49.09 11.81L48.87 11.43L48.77 10.67L48.78 7.83ZM54.25 7.64L54.6 7.53L56.5 7.55L57.45 7.7L57.99 8.21L58.15 8.97L58.02 9.91L57.77 10.29L57.45 10.53L56.88 10.71L55.17 10.86L54.93 11.05L54.89 12L54.41 12.38L54.19 12.19L54.06 11.81L54.06 7.83ZM59.88 7.64L61.05 7.46L62.19 7.6L62.73 7.83L63.32 8.4L63.61 9.15L63.7 10.29L63.36 11.43L62.75 12.08L61.62 12.46L60.29 12.41L59.37 12L58.86 11.43L58.55 10.29L58.7 8.97L59.05 8.21ZM45.32 8.38L44.88 8.59L44.83 9.34L44.94 9.67L45.32 9.84L46.07 9.84L47.02 9.53L47.14 8.97L46.96 8.59L46.45 8.39ZM55.36 8.37L54.98 8.58L54.92 8.78L54.93 9.53L55.11 9.91L56.5 9.97L57.16 9.53L57.23 8.97L57.08 8.59L56.88 8.45ZM60.67 8.34L60.1 8.55L59.7 8.97L59.45 9.91L59.57 10.67L59.91 11.22L60.29 11.46L60.67 11.62L61.62 11.58L62.19 11.32L62.46 11.05L62.8 10.29L62.75 9.57L62.52 8.97L62.18 8.59L61.43 8.33ZM59.12 14.46L61.62 14.56L62.01 15.03L65.22 20.24L65.41 19.77L65.41 14.84L65.49 14.65L65.6 14.54L66.17 14.46L68.06 14.48L68.37 14.65L68.48 14.84L68.49 24.13L68.32 24.7L68.06 24.81L65.98 24.8L65.53 24.7L62 18.9L61.81 18.78L61.62 18.79L61.53 19.01L61.46 24.51L61.05 24.81L58.96 24.8L58.58 24.62L58.46 24.13L58.46 14.84L58.58 14.62ZM38.87 14.65L39.63 14.47L46.26 14.47L46.64 14.51L46.87 14.84L46.26 16.42L45.88 16.68L41.71 16.71L41.42 16.93L41.36 18.44L41.52 19.07L42.09 18.72L44.18 18.72L44.45 18.82L44.53 19.01L44.19 20.15L43.8 20.66L41.71 20.73L41.38 20.91L41.35 24.32L41.2 24.7L40.96 24.78L38.68 24.8L38.34 24.7L38.21 24.51L38.16 16.36L38.41 15.22ZM48.09 14.65L48.73 14.47L50.62 14.47L56.88 14.48L57.45 14.65L57.53 14.84L57.53 24.13L57.34 24.7L56.88 24.81L54.98 24.8L54.41 24.63L54.3 24.13L54.29 20.91L53.85 20.72L51 20.73L50.53 20.91L50.52 24.13L50.35 24.7L49.86 24.81L47.97 24.81L47.59 24.73L47.4 24.57L47.32 24.13L47.32 15.98L47.59 15.2ZM71.05 14.65L71.85 14.48L73.56 14.47L78.49 14.47L78.74 14.65L78.81 14.84L78.16 16.36L77.73 16.72L73.56 16.74L72.99 17.04L72.53 17.68L72.18 19.2L72.2 20.15L72.54 21.48L73.18 22.29L73.56 22.42L78.49 22.43L78.68 22.54L78.76 22.99L78.18 24.32L77.86 24.7L77.54 24.79L71.85 24.78L70.9 24.4L70.47 23.94L70.1 23.37L69.67 22.23L69.33 19.39L69.7 16.74L70.43 15.22ZM80.27 14.65L80.95 14.47L89.29 14.47L89.56 14.65L89.66 14.84L89.66 24.13L89.49 24.7L89.29 24.8L87.21 24.81L86.65 24.7L86.51 24.13L86.49 20.91L85.88 20.72L83.04 20.72L82.73 20.91L82.71 24.13L82.48 24.7L82.09 24.8L80.19 24.8L79.62 24.65L79.49 24.13L79.51 15.98L79.65 15.41ZM90.75 14.65L91 14.49L91.38 14.47L98.39 14.47L98.96 14.59L99.34 14.92L99.79 15.79L99.94 16.74L99.96 18.06L99.82 19.2L99.34 20.2L98.77 20.64L98.2 20.74L97.96 20.91L99.92 24.13L100 24.7L99.72 24.81L97.63 24.81L97.08 24.51L94.28 19.58L93.99 19.39L93.84 19.1L93.75 19.77L93.76 24.13L93.65 24.66L93.27 24.8L91.19 24.79L90.81 24.68L90.67 24.13L90.67 14.84ZM51 16.73L50.69 16.93L50.51 17.31L50.62 19.26L50.81 19.27L51 18.89L51.19 18.77L54.03 18.72L54.29 18.44L54.31 17.31L54.09 16.74ZM83.23 16.72L83.04 16.74L82.69 17.31L82.68 18.82L82.7 19.01L82.85 19.1L83.04 19.12L83.32 18.82L83.6 18.72L85.88 18.73L86.45 18.55L86.5 17.12L86.45 16.9L86.26 16.77ZM94.22 16.7L93.84 16.89L93.78 17.12L93.84 18.71L95.92 18.73L96.3 18.66L96.49 18.47L96.63 17.68L96.52 17.12L96.3 16.82L95.92 16.7Z';
const pinta = (x, d, cor, a, b, esc) => { if (!raiz.Path2D) return; x.save(); x.translate(a, b); x.scale(esc, esc); x.fillStyle = cor; x.fill(new raiz.Path2D(d), 'evenodd'); x.restore(); };
// O número da casa c em qualquer tabuleiro: no de 60 casas é o próprio lugar; no de 64, vem em id. Símbolo, cor da marca e foto são achados por ele.
const numero = c => { const k = TEMA.casas[c]; return k && k.id !== undefined ? k.id : c; };
const simboloDe = c => SIMBOLOS[SIMBOLO[numero(c)]];
const simbolo = (c, tam = 24) => simboloDe(c) ? `<svg class="simbolo" width="${tam}" height="${tam}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${simboloDe(c)}"/></svg>` : '';
const logoFancar = (larg = 132) => `<svg class="logo-fancar" width="${larg}" height="${Math.round(larg * .3363)}" viewBox="0 0 100 33.630" role="img" aria-label="Grupo Fancar"><path fill="${AZUL_FANCAR}" fill-rule="evenodd" d="${LOGO_FANCAR}"/></svg>`;

/* ---------- as casas do tabuleiro ---------- */

// Medidas em casas: cada lado tem um canto de 2 x 2 e 14 casas de 1 x 2. O tabuleiro tem 18 x 18. No de 64, são 15 casas no mesmo espaço, um pouco mais estreitas.
const FUNDO = 2, LADO = 16, TAM = 18;
const TINTA = '#15202B';
const GRAFITE = '#20242B', CINZA = '#6C7480';
// A cor de cada marca de carro das lojas, conferida em fonte (DECISOES.md). É só cor: nenhum emblema e nenhuma letra de marca.
const MARCA = { 5: '#A70230', 10: '#001E50', 17: '#CC0000', 25: '#003478', 32: '#EFDF00', 39: '#084DCE', 48: '#E60012', 57: '#000000' };
// As fotos das lojas de cada marca (fotos.js). No tabuleiro entram quando o aparelho acaba de abrir todas; sem elas, a casa fica com logo, nome e cor.
const FOTO = {};
function carregaFotos(pronto) {
  const F = raiz.FOTOS || {}, v = Object.keys(F); let falta = v.length;
  if (!raiz.Image) return;
  const fim = () => { if (!--falta) pronto(); };
  for (const c of v) { const im = new raiz.Image(); im.onload = () => { if (im.width) FOTO[c] = im; fim(); }; im.onerror = fim; im.src = F[c].src; }
}
const corDaCasa = c => { const k = TEMA.casas[c]; return k.t === 'cidade' ? TEMA.grupos[k.g].hex : k.t === 'loja' ? MARCA[numero(c)] : k.t === 'empresa' ? CINZA : null; };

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
  // cofrinho com uma moeda entrando: a casa que dá dinheiro
  vaquinha(x, u) {
    x.save(); x.translate(.5 * u, .8 * u); x.lineWidth = .035 * u; x.strokeStyle = TINTA; x.lineJoin = 'round';
    x.fillStyle = '#FFC400'; x.beginPath(); x.arc(.02 * u, -.27 * u, .1 * u, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#F277AE';
    for (const a of [-.14, .09]) { x.beginPath(); x.rect(a * u, .12 * u, .08 * u, .13 * u); x.fill(); x.stroke(); }
    x.beginPath(); x.moveTo(.16 * u, -.13 * u); x.lineTo(.25 * u, -.2 * u); x.lineTo(.25 * u, -.05 * u); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.ellipse(0, .02 * u, .27 * u, .17 * u, 0, 0, 7); x.fill(); x.stroke();
    x.beginPath(); cantos(x, .22 * u, -.04 * u, .11 * u, .12 * u, .03 * u); x.fill(); x.stroke();
    x.fillStyle = TINTA; x.beginPath(); x.arc(.16 * u, -.02 * u, .022 * u, 0, 7); x.fill();
    x.lineWidth = .045 * u; x.beginPath(); x.moveTo(-.07 * u, -.1 * u); x.lineTo(.09 * u, -.1 * u); x.stroke(); x.restore();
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
    pinta(x, simboloDe(c), sobre(cor), .32 * u, .05 * u, .36 * u / 24);
    escreve(x, k.nome, .5 * u, .56 * u, .88 * u, .8 * u, 700, .2 * u, .11 * u, TINTA);
    escreve(x, rs(k.preco), .5 * u, 1.62 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else if (k.t === 'loja' && FOTO[numero(c)]) {                          // logo, nome na cor da marca, foto da loja da marca
    pinta(x, LOGO_FANCAR, AZUL_FANCAR, .06 * u, .05 * u, .88 * u / 100);
    x.fillStyle = cor; x.fillRect(0, .395 * u, u, .385 * u);
    escreve(x, k.nome.replace('Fancar ', ''), .5 * u, .405 * u, .93 * u, .365 * u, 800, .3 * u, .1 * u, sobre(cor));
    x.imageSmoothingQuality = 'high'; x.drawImage(FOTO[numero(c)], 0, .78 * u, u, .6024 * u);
    escreve(x, k.cidade, .5 * u, 1.4 * u, .92 * u, .22 * u, 600, .15 * u, .09 * u, TINTA);
    escreve(x, rs(k.preco), .5 * u, 1.65 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else if (k.t === 'loja') {                                     // a foto ainda não abriu, ou não abre neste aparelho
    pinta(x, LOGO_FANCAR, AZUL_FANCAR, .06 * u, .07 * u, .88 * u / 100);
    x.fillStyle = cor; x.fillRect(0, .46 * u, u, .74 * u);
    escreve(x, k.nome.replace('Fancar ', ''), .5 * u, .48 * u, .92 * u, .7 * u, 800, .36 * u, .12 * u, sobre(cor));
    escreve(x, k.cidade, .5 * u, 1.27 * u, .92 * u, .24 * u, 600, .15 * u, .09 * u, TINTA);
    escreve(x, rs(k.preco), .5 * u, 1.62 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else if (k.t === 'empresa') {
    x.fillStyle = '#E3E7EB'; x.fillRect(0, 0, u, 1.5 * u);
    x.fillStyle = cor; x.fillRect(0, 0, u, .3 * u);
    escreve(x, 'Empresa', .5 * u, .04 * u, .86 * u, .24 * u, 600, .15 * u, .1 * u, '#FFFFFF');
    pinta(x, simboloDe(c), TINTA, .27 * u, .36 * u, .46 * u / 24);
    escreve(x, k.nome, .5 * u, .86 * u, .9 * u, .6 * u, 800, .2 * u, .12 * u, TINTA);
    escreve(x, rs(k.preco), .5 * u, 1.62 * u, .9 * u, .28 * u, 600, .19 * u, .12 * u, TINTA);
  } else {
    x.fillStyle = { carta: '#FFF6D6', imposto: '#F6E3E1', bonus: '#DFF1EA' }[k.t]; x.fillRect(0, 0, u, FUNDO * u);
    SINAIS[k.sinal || k.t](x, u);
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
    if (k.novo) { x.save(); x.translate(0, -.1 * u); }
    escreve(x, 'Partida', G / 2, .2 * u, 1.7 * u, .5 * u, 800, .46 * u, .2 * u, '#fff');
    x.strokeStyle = '#fff'; x.lineWidth = .15 * u; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(1.6 * u, 1.06 * u); x.lineTo(.42 * u, 1.06 * u); x.moveTo(.72 * u, .78 * u); x.lineTo(.42 * u, 1.06 * u); x.lineTo(.72 * u, 1.34 * u); x.stroke();
    if (k.novo) { x.restore(); ['Passou: R$ 200', 'Parou: R$ 400'].forEach((t, i) => escreve(x, t, G / 2, (1.35 + i * .28) * u, 1.8 * u, .28 * u, 600 + 200 * i, .23 * u, .12 * u, '#fff')); }
    else escreve(x, 'Receba R$ 200', G / 2, 1.5 * u, 1.8 * u, .32 * u, 600, .24 * u, .12 * u, '#fff');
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
// A faixa de um lado (canto do começo + 14 ou 15 casas), 16 x 2, de quem olha por fora. O canto fica à direita; as casas seguem para a esquerda.
const porLado = () => { const K = TEMA.casas.length / 4; return [K, 14 / (K - 1)]; };      // casas por lado, contando o canto, e a largura de cada uma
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
/* ---------- o fundo: amarelo de tabuleiro antigo, com as cidades do jogo desenhadas em volta da placa ---------- */
const COR = { fundo: '#F6E8A2', raio: '#F9EFBC', serra: '#E3CF7B', serra2: '#D6C06A', grama: '#A8C267', grama2: '#8FAE55', parede: '#FFF8E0', sombra: '#E6CF8E', telha: '#C8683F', janela: '#86B3C8', agua: '#7DBED6', espuma: '#DDF1F5', pedra: '#C9A56B', pedra2: '#B08C54', copa: '#4E8A4A', tronco: '#8A6238', aco: '#AEB9BF', escuro: '#6F7F87' };
const forma = (x, cor, pts) => { x.fillStyle = cor; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
const caixa = (x, cor, a, b, w, h) => { x.fillStyle = cor; x.fillRect(a, b, w, h); };
const roda = (x, cor, a, b, r, i = 0, f = 6.2832) => { x.fillStyle = cor; x.beginPath(); x.arc(a, b, r, i, f); x.closePath(); x.fill(); };
const traca = (x, cor, l, f) => { x.strokeStyle = cor; x.lineWidth = l; x.lineCap = 'round'; x.beginPath(); f(); x.stroke(); };
// Tudo em casas do tabuleiro, com o chão em y e o alto para cima (y menor).
const DES = {
  casinha(x, a, y, k = 1) { caixa(x, COR.parede, a - .34 * k, y - .42 * k, .68 * k, .42 * k); forma(x, COR.telha, [[a - .44 * k, y - .4 * k], [a, y - .8 * k], [a + .44 * k, y - .4 * k]]); caixa(x, COR.tronco, a - .08 * k, y - .25 * k, .16 * k, .25 * k); caixa(x, COR.janela, a + .14 * k, y - .3 * k, .13 * k, .13 * k); },
  predio(x, a, y, w, h, cor = COR.parede) { caixa(x, cor, a - w / 2, y - h, w, h); caixa(x, COR.sombra, a + w * .28, y - h, w * .22, h); x.fillStyle = COR.janela; const n = Math.max(2, Math.round(w / .24)), m = Math.floor((h - .2) / .26); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) x.fillRect(a - w / 2 + (j + .25) * w / n, y - h + .12 + i * .26, w / n * .5, .13); },
  araucaria(x, a, y, k = 1) { caixa(x, COR.tronco, a - .05 * k, y - 1.25 * k, .1 * k, 1.25 * k); x.fillStyle = COR.copa; for (const [h, w] of [[1.28, .62], [1.02, .44]]) { x.beginPath(); x.moveTo(a - w * k, y - (h + .2) * k); x.quadraticCurveTo(a, y - (h - .12) * k, a + w * k, y - (h + .2) * k); x.quadraticCurveTo(a + w * .6 * k, y - (h + .1) * k, a, y - (h + .16) * k); x.quadraticCurveTo(a - w * .6 * k, y - (h + .1) * k, a - w * k, y - (h + .2) * k); x.fill(); } for (const d of [-.58, -.3, 0, .3, .58]) roda(x, COR.copa, a + d * k, y - (1.5 + .04 * Math.cos(d * 3)) * k, .13 * k); },
  arvore(x, a, y, k = 1, cor = COR.copa) { caixa(x, COR.tronco, a - .05 * k, y - .45 * k, .1 * k, .45 * k); roda(x, cor, a, y - .72 * k, .36 * k); roda(x, cor, a - .24 * k, y - .55 * k, .24 * k); roda(x, cor, a + .24 * k, y - .55 * k, .24 * k); },
  cristo(x, a, y, k = 1) { caixa(x, COR.sombra, a - .22 * k, y - .3 * k, .44 * k, .3 * k); forma(x, COR.parede, [[a - .15 * k, y - .3 * k], [a - .09 * k, y - 1.12 * k], [a + .09 * k, y - 1.12 * k], [a + .15 * k, y - .3 * k]]); forma(x, COR.parede, [[a - .56 * k, y - 1.08 * k], [a - .56 * k, y - .98 * k], [a, y - .84 * k], [a + .56 * k, y - .98 * k], [a + .56 * k, y - 1.08 * k]]); roda(x, COR.parede, a, y - 1.22 * k, .11 * k); },
  silo(x, a, y, k = 1) { caixa(x, COR.aco, a - .27 * k, y - 1.05 * k, .54 * k, 1.05 * k); forma(x, COR.escuro, [[a - .31 * k, y - 1.04 * k], [a, y - 1.34 * k], [a + .31 * k, y - 1.04 * k]]); for (let i = 1; i < 4; i++) caixa(x, COR.espuma, a - .27 * k, y - i * .26 * k, .54 * k, .035 * k); },
  onda(x, a, b, w, y) { traca(x, COR.espuma, .045, () => { for (let i = a; i < b - w * .6; i += w) { x.moveTo(i, y); x.quadraticCurveTo(i + w * .25, y - .09, i + w * .5, y); } }); },
  represa(x, a, y, w, h, n) { forma(x, COR.sombra, [[a, y], [a + .12, y - h], [a + w - .12, y - h], [a + w, y]]); caixa(x, COR.parede, a - .06, y - h - .1, w + .12, .16); for (let i = 0; i < n; i++) { const p = a + (i + .5) * w / n; forma(x, COR.espuma, [[p - w / n * .28, y - h * .86], [p + w / n * .28, y - h * .86], [p + w / n * .36, y], [p - w / n * .36, y]]); } },
};
const LADOS = [
  x => {                                                         // Laranjeiras do Sul, Campo Mourão e as águas do Paraná
    forma(x, COR.serra, [[2.3, 6.4], [3.9, 4.75], [4.6, 5.1], [5.6, 6.4]]); DES.cristo(x, 3.95, 4.85, .82);
    DES.silo(x, 1.95, 6.02, .95); DES.silo(x, 2.48, 6.06, .95); DES.silo(x, 3, 6.12, .95); DES.casinha(x, 3.95, 6.28, .9); DES.casinha(x, 4.75, 6.5, .8);
    DES.arvore(x, 1.3, 6.02, .8); DES.predio(x, .35, 6, 1.15, .82); caixa(x, COR.parede, .15, 4.86, .4, .36); caixa(x, '#C62828', .315, 4.92, .07, .24); caixa(x, '#C62828', .23, 5.005, .24, .07); DES.arvore(x, -.65, 6.02, .85);
    forma(x, COR.agua, [[-5.9, 7], [-5.3, 6.5], [-3.2, 6.2], [-1.35, 6.16], [-1.1, 7]]); DES.represa(x, -2.95, 6.22, 1.6, .82, 4); DES.onda(x, -4.9, -1.5, .5, 6.52); DES.onda(x, -5.2, -1.8, .5, 6.78);
    caixa(x, COR.parede, -4.3, 5.05, .3, 1.25); caixa(x, '#C62828', -4.3, 5.45, .3, .25); caixa(x, '#C62828', -4.3, 5.95, .3, .22); caixa(x, COR.escuro, -4.35, 4.84, .4, .22); forma(x, '#C62828', [[-4.4, 4.86], [-4.15, 4.6], [-3.9, 4.86]]); forma(x, COR.pedra, [[-4.85, 6.5], [-4.5, 6.24], [-3.75, 6.24], [-3.35, 6.42]]);
    forma(x, COR.parede, [[-3.15, 6.6], [-2.35, 6.6], [-2.5, 6.78], [-3, 6.78]]); forma(x, '#FFFFFF', [[-2.78, 6.56], [-2.78, 5.98], [-2.36, 6.5]]);
  },
  x => {                                                         // Ponta Grossa, Cascavel e Ciudad del Este
    forma(x, COR.serra, [[1.4, 6.3], [3.3, 5.35], [5.6, 6.5]]);
    x.fillStyle = COR.pedra; x.beginPath(); x.moveTo(3.35, 6.25); x.quadraticCurveTo(3.62, 5.5, 3.42, 5.15); x.quadraticCurveTo(2.95, 4.9, 3.05, 4.5); x.quadraticCurveTo(3.8, 4.2, 4.6, 4.5); x.quadraticCurveTo(4.72, 4.9, 4.2, 5.15); x.quadraticCurveTo(4.02, 5.5, 4.3, 6.25); x.fill(); traca(x, COR.pedra2, .06, () => { x.moveTo(3.2, 4.72); x.lineTo(4.45, 4.72); x.moveTo(3.5, 5.3); x.lineTo(4.12, 5.3); x.moveTo(3.55, 5.75); x.lineTo(4.1, 5.75); });
    DES.araucaria(x, 2.55, 6.15, .95); DES.araucaria(x, 1.85, 6.12, .78); DES.araucaria(x, 5, 6.55, .7);
    forma(x, COR.parede, [[-.9, 6], [-.28, 4.98], [0, 5.55], [.28, 4.98], [.9, 6]]); forma(x, COR.janela, [[-.24, 6], [0, 5.62], [.24, 6]]); traca(x, COR.escuro, .05, () => { x.moveTo(0, 5.55); x.lineTo(0, 5); x.moveTo(-.1, 5.14); x.lineTo(.1, 5.14); });
    DES.casinha(x, 1.25, 6.04, .72); DES.casinha(x, -1.3, 6.05, .75);
    forma(x, COR.agua, [[-5.9, 7], [-5.2, 6.5], [-2, 6.3], [-1.5, 7]]); DES.onda(x, -5, -2, .5, 6.6); DES.onda(x, -5.3, -2, .5, 6.82);
    traca(x, COR.escuro, .1, () => { x.moveTo(-4.9, 6.45); x.quadraticCurveTo(-3.4, 4.75, -1.9, 6.3); }); traca(x, COR.escuro, .05, () => { for (let i = 0; i < 8; i++) { const a = -4.55 + i * .33, t = (a + 4.9) / 3, y = (1 - t) ** 2 * 6.45 + 2 * t * (1 - t) * 4.75 + t * t * 6.3; x.moveTo(a, y); x.lineTo(a, 5.48); } }); caixa(x, COR.parede, -5.3, 5.4, 3.75, .14);
  },
  x => {                                                         // Maringá e Foz do Iguaçu
    DES.arvore(x, 4.9, 6.55, .8, '#C77BB0'); DES.arvore(x, 4.15, 6.35, .95, '#C77BB0'); DES.casinha(x, 1.55, 6.05, .75); DES.arvore(x, 2.15, 6.1, .7, '#C77BB0');
    forma(x, COR.parede, [[2.42, 6.2], [3.14, 3.95], [3.26, 3.95], [3.98, 6.2]]); forma(x, COR.sombra, [[3.2, 3.95], [3.26, 3.95], [3.98, 6.2], [3.5, 6.2]]); traca(x, COR.escuro, .05, () => { x.moveTo(3.2, 3.95); x.lineTo(3.2, 3.52); x.moveTo(3.08, 3.66); x.lineTo(3.32, 3.66); }); forma(x, COR.janela, [[3, 6.2], [3.16, 5.35], [3.3, 6.2]]);
    DES.represa(x, -1.25, 6.05, 2.3, .78, 7); DES.onda(x, -1.1, .9, .42, 6.25); 
    forma(x, COR.grama2, [[-5.7, 7], [-5.2, 5.1], [-4.6, 4.85], [-1.95, 5], [-1.55, 6.1], [-1.5, 7]]); forma(x, COR.pedra, [[-5.1, 7], [-4.9, 5.2], [-2.05, 5.2], [-1.75, 7]]);
    for (const [a, w, y] of [[-4.72, .42, 5.14], [-4.18, .3, 5.2], [-3.72, .62, 5.1], [-2.95, .34, 5.2], [-2.5, .36, 5.16]]) { caixa(x, COR.espuma, a, y, w, 1.7); caixa(x, '#FFFFFF', a + w * .3, y, w * .25, 1.5); } for (const a of [-4.8, -4.2, -3.5, -2.9, -2.2]) roda(x, 'rgba(255,255,255,.75)', a, 6.72, .34);
    caixa(x, COR.parede, -1.72, 5.05, .2, 1); forma(x, COR.telha, [[-1.76, 5.05], [-1.62, 4.72], [-1.48, 5.05]]);
  },
  x => {                                                         // Porto Alegre, Curitiba e Balneário Camboriú
    forma(x, COR.agua, [[2.9, 7], [3.3, 6.42], [5.3, 6.5], [5.9, 7]]); roda(x, '#F3A64B', 4.75, 6.3, .42, Math.PI, 0); DES.onda(x, 3.4, 5.4, .46, 6.62); caixa(x, COR.sombra, 3.35, 5.75, .85, .6); caixa(x, COR.parede, 3.72, 4.45, .2, 1.4); caixa(x, '#C62828', 3.72, 4.45, .2, .16);
    x.fillStyle = COR.parede; x.beginPath(); x.moveTo(1.35, 6.05); x.lineTo(1.25, 5.55); x.quadraticCurveTo(2.2, 5.1, 3.15, 5.55); x.lineTo(3.05, 6.05); x.fill(); x.fillStyle = '#C62828'; x.fillRect(1.42, 5.72, 1.56, .2); traca(x, COR.sombra, .05, () => { for (let i = 0; i < 8; i++) { x.moveTo(1.4 + i * .23, 5.52 - .2 * Math.sin((i + .5) / 8 * 3.14)); x.lineTo(1.45 + i * .215, 6.05); } });
    for (const [a, r] of [[-.62, .4], [.62, .4], [0, .6]]) { roda(x, COR.espuma, a, 6 - r * .5, r, Math.PI, 0); caixa(x, COR.espuma, a - r, 6 - r * .5, 2 * r, r * .5); traca(x, COR.janela, .04, () => { for (const k of [-.66, -.33, 0, .33, .66]) { x.moveTo(a + k * r, 6); x.lineTo(a + k * r, 6 - r * .5 - r * Math.sqrt(1 - k * k)); } x.moveTo(a - r, 6 - r * .5); x.lineTo(a + r, 6 - r * .5); }); }
    DES.araucaria(x, 1.02, 6.05, .6);
    DES.predio(x, -1.85, 6.15, .5, 1.5); DES.predio(x, -2.45, 6.2, .46, 2.35, '#F3E2B4'); DES.predio(x, -3, 6.24, .5, 1.85); DES.predio(x, -3.55, 6.3, .42, 2.05, '#F3E2B4'); DES.predio(x, -4.02, 6.36, .44, 1.3);
    forma(x, '#EBD193', [[-5.9, 7], [-5.1, 6.5], [-3, 6.34], [-1.4, 6.5], [-1.1, 7]]); forma(x, COR.agua, [[-5.9, 7], [-5.2, 6.8], [-2.4, 6.72], [-1.3, 7]]);
    forma(x, '#C62828', [[-3.5, 6.5], [-3.16, 6.24], [-2.82, 6.5]]); caixa(x, COR.tronco, -3.18, 6.48, .04, .24);
    traca(x, COR.escuro, .035, () => { x.moveTo(-5.05, 5.1); x.lineTo(-4.1, 4.4); }); caixa(x, COR.telha, -4.75, 4.95, .26, .22);
  },
];
// O miolo do tabuleiro. n = pontos do quadrado de 14 casas.
function desenhaMiolo(x, n, semPlaca) {
  const u = n / 14;
  x.save(); x.scale(u, u);
  x.fillStyle = COR.fundo; x.fillRect(0, 0, 14, 14);
  x.translate(7, 7);
  x.save(); x.beginPath(); x.rect(-7, -7, 14, 14); x.clip();
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; forma(x, COR.raio, [[0, 0], [Math.cos(a) * 11, Math.sin(a) * 11], [Math.cos(a + .131) * 11, Math.sin(a + .131) * 11]]); }
  for (let s = 0; s < 4; s++) {
    x.save(); x.rotate(s * Math.PI / 2);
    x.beginPath(); x.moveTo(0, 0); x.lineTo(7, 7); x.lineTo(-7, 7); x.closePath(); x.clip();
    for (const [a, y, r, c] of [[-2.6, 7.6, 2.5, COR.serra], [1.4, 7.9, 2.7, COR.serra], [-.4, 8.4, 2.9, COR.serra2]]) roda(x, c, a, y, r);
    x.fillStyle = COR.grama; x.beginPath(); x.ellipse(0, 9.5, 8.2, 3.55, 0, 0, 6.2832); x.fill();
    LADOS[s](x);
    x.restore();
  }
  x.restore();
  x.strokeStyle = TINTA; x.lineWidth = .03; x.strokeRect(-7, -7, 14, 14);
  x.restore();
  if (!semPlaca) {
    x.save(); x.beginPath(); cantos(x, 3.1 * u, 2.35 * u, 7.8 * u, 2.68 * u, .4 * u); x.clip(); desenhaPlaca(x, 3.1 * u, 2.35 * u, 7.8 * u, 2.68 * u); x.restore();
    x.save(); x.translate(7 * u, 7 * u); x.scale(u, u); x.fillStyle = BOLA.aro; x.beginPath(); x.arc(0, 0, 1.85, 0, 6.2832); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 1.6, 0, 6.2832); x.fill(); x.beginPath(); x.arc(0, 0, 1.5, 0, 6.2832); x.clip(); desenhaBola(x, 1.5); x.restore();
  }
}
// A bolinha do Claude, bem no meio do tabuleiro: laranja, de aro amarelo, com o nome na letra do jogo. Desenho próprio: não é a logo do Claude, nem se parece com ela.
const BOLA = { aro: '#FFC400', claro: '#FFB23E', meio: '#F7861C', fundo: '#D9630A' };
function desenhaBola(x, r) {
  const g = x.createRadialGradient(-.38 * r, -.45 * r, .05 * r, -.1 * r, -.1 * r, 1.25 * r);
  g.addColorStop(0, BOLA.claro); g.addColorStop(.55, BOLA.meio); g.addColorStop(1, BOLA.fundo);
  x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r);
  x.fillStyle = 'rgba(255,255,255,.42)'; x.beginPath(); x.ellipse(-.3 * r, -.62 * r, .34 * r, .13 * r, -.42, 0, 6.2832); x.fill();
  escreve(x, 'Claude', 0, -.14 * r, 1.66 * r, .6 * r, 800, .52 * r, .2 * r, '#fff');
}
// O papel de parede: casinha, prédio, moeda, chave e araucária, num tom só um pouco mais escuro. Azulejo de 4 por 4 casas, que se repete.
const PAPEL = { fundo: '#F8F0CC', traco: '#EFE2AE', longe: '#F6EDC6' };
const FIGURAS = ['M12 3l9 8h-2.500v9h-5v-5.500h-3V20h-5v-9H3z', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 5.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM10.800 8h2.400v8h-2.400z', 'M11 21v-9C7 12 4 10 3 7c3 1.500 6 2 9 2s6-.500 9-2c-1 3-4 5-8 5v9zM12 7.200c-2.500 0-4.500-.900-5.500-2.700C8.500 5 10 5.200 12 5.200s3.500-.200 5.500-.700C16.500 6.300 14.500 7.200 12 7.200z', 'M6 21V3h8v4h4v14h-4v-4h-4v4zM8 6v2h4V6zM8 10v2h4v-2zM8 14v1.500h4V14z'];
function desenhaPapel(x, n) {
  const u = n / 4;
  x.fillStyle = PAPEL.fundo; x.fillRect(0, 0, n, n);
  if (!raiz.Path2D) return;
  x.fillStyle = PAPEL.traco;
  for (const [i, a, b, g] of [[0, 1, 1, -.14], [1, 3, 1, 0], [2, 2, 3, .1], [3, 0, 3, -.08], [3, 4, 3, -.08]]) { x.save(); x.translate(a * u, b * u); x.rotate(g); x.scale(u * 1.24 / 24, u * 1.24 / 24); x.translate(-12, -12); x.fill(new raiz.Path2D(FIGURAS[i]), 'evenodd'); x.restore(); }
}
// A placa de rua com o nome do jogo.
function desenhaPlaca(x, a, b, w, h) {
  const u = h / 3.3;
  x.fillStyle = '#0A4DA0'; x.fillRect(a, b, w, h);
  x.strokeStyle = '#fff'; x.lineWidth = .11 * u; x.beginPath(); cantos(x, a + .2 * u, b + .2 * u, w - .4 * u, h - .4 * u, .32 * u); x.stroke();
  escreve(x, TEMA.nome, a + w / 2, b + .45 * u, w - 1.2 * u, h - .9 * u, 800, 1.55 * u, .5 * u, '#fff');
}
// A plaquinha do Feriado, com o que já juntou.
function desenhaPote(x, w, h, v) {
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#FFC400'; x.beginPath(); cantos(x, .09 * h, .09 * h, w - .18 * h, .82 * h, .16 * h); x.fill();
  escreve(x, v ? 'Pote: R$ ' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : 'Pote vazio', w / 2, .12 * h, w - .4 * h, .76 * h, 800, .58 * h, .2 * h, TINTA);
}
// As costas da carta do monte, com o mesmo sinal da casa de carta.
function desenhaCarta(x, w, h) {
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#FFC400'; x.beginPath(); cantos(x, .05 * h, .05 * h, w - .1 * h, .9 * h, .08 * h); x.fill();
  x.save(); x.translate(w / 2 - .3 * h, -.03 * h); SINAIS.carta(x, .6 * h); x.restore();
  escreve(x, 'Sorte na estrada', w / 2, .74 * h, w - .3 * h, .18 * h, 800, .15 * h, .08 * h, TINTA);
}

const Arte = { PECAS, FONTE, FUNDO, LADO, TAM, TINTA, GRAFITE, CINZA, claro, sobre, ficha, traco, casinha, corDaCasa, desenhaCasa, desenhaCanto, desenhaLado, porLado, desenhaMiolo, desenhaBola, BOLA, desenhaPapel, PAPEL, FIGURAS, SIMBOLOS, SIMBOLO, simbolo, numero, logoFancar, FOTO, carregaFotos, desenhaPlaca, desenhaPote, desenhaCarta, cantos };
if (typeof module !== 'undefined' && module.exports) module.exports = Arte; else raiz.Arte = Arte;
})(typeof window !== 'undefined' ? window : globalThis);
