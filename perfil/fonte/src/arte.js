// Desenhos do jogo, todos em SVG feito aqui: cartaz da abertura, fogos, laranjas, ícones das categorias e dos peões.
(function (raiz) {
'use strict';

// Cada peão tem cor E forma, para quem confunde cores. As formas seguem a ordem de Tabuleiro.SIMBOLOS (tabuleiro.js).
const PEOES = [
  { nome: 'branco', cor: '#ffffff', forma: 'circulo', d: '<circle cx="12" cy="12" r="9.4"/>' },
  { nome: 'laranja', cor: '#ff8a1f', forma: 'quadrado', d: '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="2.6"/>' },
  { nome: 'amarelo', cor: '#ffdd3c', forma: 'triangulo', d: '<path d="M12 2.4c.8 0 1.4.4 1.8 1.1l8.4 15.2c.8 1.4 0 2.8-1.6 2.8H3.4c-1.6 0-2.4-1.4-1.6-2.8l8.4-15.2c.4-.7 1-1.1 1.8-1.1z"/>' },
  { nome: 'rosa', cor: '#ff6fae', forma: 'estrela', d: '<path d="M12 1.6l3.1 6.9 7.5.8-5.6 5 1.6 7.4L12 17.9l-6.6 3.8L7 14.3l-5.6-5 7.5-.8z"/>' },
  { nome: 'azul-claro', cor: '#7cc8ff', forma: 'cruz', d: '<path d="M8.3 2.4h7.4v5.9h5.9v7.4h-5.9v5.9H8.3v-5.9H2.4V8.3h5.9z"/>' },
  { nome: 'verde-limão', cor: '#b9e62a', forma: 'losango', d: '<path d="M12 1.6L22.4 12 12 22.4 1.6 12z"/>' },
  { nome: 'roxo', cor: '#a884ff', forma: 'coracao', d: '<path d="M12 21.6C5 16.4 1.6 12.7 1.6 8.4 1.6 5 4.2 2.6 7.2 2.6c2 0 3.8 1 4.8 2.8 1-1.8 2.8-2.8 4.8-2.8 3 0 5.6 2.4 5.6 5.8 0 4.3-3.4 8-10.4 13.2z"/>' },
  { nome: 'vermelho', cor: '#f0413a', forma: 'lua', d: '<path d="M14.6 1.7A10.4 10.4 0 1 0 22.3 14.9 7.6 7.6 0 0 1 14.6 1.7z"/>' },
  { nome: 'verde-água', cor: '#17c9a6', forma: 'ampulheta', d: '<path d="M3.4 2.2h17.2v2.6L14.6 12l6 7.2v2.6H3.4v-2.6l6-7.2-6-7.2z"/>' },
  { nome: 'marrom', cor: '#bd7f4f', forma: 'raio', d: '<path d="M14.6 1.4L3.9 13.6h6.2L8.2 22.6 20.1 9.4h-6.9z"/>' },
];
const peao = (i, classe = '') => `<svg class="peao ${classe}" viewBox="0 0 24 24" aria-hidden="true" fill="${PEOES[i % PEOES.length].cor}" stroke="#042a30" stroke-width="1.6" stroke-linejoin="round">${PEOES[i % PEOES.length].d}</svg>`;

const ICONES = {
  pessoa: '<circle cx="24" cy="15" r="10"/><path d="M4 45c0-11.5 8.5-17 20-17s20 5.5 20 17z"/>',
  lugar: '<path fill-rule="evenodd" d="M24 2C14.6 2 8 9 8 17.8 8 30 24 46 24 46s16-16 16-28.2C40 9 33.4 2 24 2zm0 22.5a7 7 0 1 1 0-14 7 7 0 0 1 0 14z"/>',
  coisa: '<path d="M7 17h26v18a9 9 0 0 1-9 9h-8a9 9 0 0 1-9-9z"/><path fill-rule="evenodd" d="M33 20h4a7 7 0 0 1 7 7v2a7 7 0 0 1-7 7h-4v-5h3.5a2.5 2.5 0 0 0 2.5-2.5v-1a2.5 2.5 0 0 0-2.5-2.5H33z"/><path d="M14 12c-3-3 2-4.5 0-8M21 12c-3-3 2-4.5 0-8M28 12c-3-3 2-4.5 0-8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  ano: '<path fill-rule="evenodd" d="M12 3a2.5 2.5 0 0 1 5 0v3h14V3a2.5 2.5 0 0 1 5 0v3h3a5 5 0 0 1 5 5v29a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5h3zM9 18v21h30V18z"/><path d="M13 23h6v5h-6zM21 23h6v5h-6zM29 23h6v5h-6zM13 31h6v5h-6zM21 31h6v5h-6z"/>',
  digital: '<path fill-rule="evenodd" d="M15 2h18a5 5 0 0 1 5 5v34a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm-.5 8v25h19V10z"/><path d="M19 15l12.5 8-5.5 1.3 2.8 5.2-2.8 1.5-2.8-5.2-4 4z"/>',
};
const icone = cat => `<svg class="ic-cat" viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">${ICONES[cat] || ''}</svg>`;

const TRACOS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  volta: '<path d="M15 5l-7 7 7 7"/>',
  mapa: '<path d="M4 19c0-4 5-3 5-7S5 9 5 6s3-3 6-3M13 21c5 0 7-2 7-5s-5-2-5-6 5-2 5-6"/><circle cx="4" cy="19" r="1.5" fill="currentColor"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
  desfaz: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  olho: '<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  olhoFechado: '<path d="M2 11s4 6 10 6 10-6 10-6M5 15l-2 2.5M12 17v3M19 15l2 2.5"/>',
  som: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mudo: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  mais: '<path d="M12 5v14M5 12h14"/>', menos: '<path d="M5 12h14"/>',
};
const traco = nome => `<svg class="tr" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${TRACOS[nome] || ''}</svg>`;

/* ---------- laranjas ---------- */
const FOLHA = '<path d="M31 14C30 5 38 0 50 2c0 10-8 16-19 12z" fill="#7cc95f"/><path d="M32 13.5C37 9 42 6 48 3.5" stroke="#3b8a45" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
const laranja = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M31 15c0-4-1-7-3-10" stroke="#5a3a17" stroke-width="3.4" fill="none" stroke-linecap="round"/><circle cx="32" cy="37" r="25" fill="#ff8a1f"/><path d="M11.5 48A25 25 0 0 0 56 44.5 27 27 0 0 1 11.5 48z" fill="#e06c0a"/><path d="M14.5 32a19 19 0 0 1 9-11" stroke="#ffc68a" stroke-width="4" fill="none" stroke-linecap="round"/>' + FOLHA + '</svg>';
const soFolha = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="translate(-9 15) rotate(18 32 14)">' + FOLHA + '</g></svg>';
const gomo = (() => {                                          // a laranja especial, cortada: aparece só depois de colhida
  let raios = '';
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + 0.39;
    const p = (r, da) => `${(32 + r * Math.cos(a + da)).toFixed(1)} ${(34 + r * Math.sin(a + da)).toFixed(1)}`;
    raios += `<path d="M${p(4, 0)}L${p(18.5, -0.3)}Q${p(22, 0)} ${p(18.5, 0.3)}z"/>`;
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="34" r="26" fill="#ff8a1f"/><circle cx="32" cy="34" r="22.5" fill="#fff3e0"/><g fill="#ffae57" stroke="#ffae57" stroke-width="2" stroke-linejoin="round">${raios}</g></svg>`;
})();
// galhos atrás da grade de 4 fileiras
const galhos = '<svg class="galhos" viewBox="0 0 340 280" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#0a3a30" stroke-linecap="round" stroke-width="7"><path d="M-6 14C70 4 150 26 220 12S320 8 350 16"/><path d="M-6 84C60 96 130 72 210 84s90-6 140 2"/><path d="M-6 154c80-12 150 12 230 0s70 4 126-2"/><path d="M-6 224c70 12 130-10 220 0s90-4 140 0"/></g></svg>';

/* ---------- fogos, lago, cidade ---------- */
function fogo(cx, cy, r, n, cor, giro = 0) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = giro + i * 2 * Math.PI / n;
    const longo = i % 2 === 0;
    const p = k => `${(k * Math.cos(a)).toFixed(1)} ${(k * Math.sin(a)).toFixed(1)}`;
    s += `<path d="M${p(r * (longo ? 0.34 : 0.28))}L${p(r * (longo ? 0.86 : 0.58))}"/>`;
    s += `<path d="M${p(r * (longo ? 1 : 0.74))}h.01" stroke-width="${longo ? 5 : 4}"/>`;
  }
  return `<g class="fogo" transform="translate(${cx} ${cy})"><g fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round">${s}</g></g>`;
}
function reflexo(x, y, alt, larg, cor) {                       // luz esticada na água: traços que balançam e afinam
  let s = '';
  for (let k = 0; k * 11 < alt; k++) {
    const w = larg * (1 - k * 11 / alt * 0.65) * (k % 2 ? 0.62 : 1);
    s += `<path d="M${(x - w / 2 + (k % 3 - 1) * 4).toFixed(1)} ${y + k * 11}h${w.toFixed(1)}"/>`;
  }
  return `<g fill="none" stroke="${cor}" stroke-width="4" stroke-linecap="round" opacity=".55">${s}</g>`;
}
function araucaria(x, y, h) {
  const w = h * 0.36;
  const copa = k => `<path d="M${-w * k} ${-h * (0.66 + (1 - k) * 0.5)}Q0 ${-h * (0.5 + (1 - k) * 0.5)} ${w * k} ${-h * (0.66 + (1 - k) * 0.5)}Q${w * k * 0.5} ${-h * (0.76 + (1 - k) * 0.5)} 0 ${-h * (0.76 + (1 - k) * 0.5)}T${-w * k} ${-h * (0.66 + (1 - k) * 0.5)}z"/>`;
  return `<g transform="translate(${x} ${y})" fill="#03262c"><path d="M-1.8 0L-1.2 ${-h * 0.9}h2.4L1.8 0z"/>${copa(1)}${copa(0.78)}${copa(0.5)}</g>`;
}
function casario(y) {
  const pre = [[70, 16, 20], [88, 22, 14], [112, 14, 26], [128, 20, 16], [150, 13, 40], [165, 26, 18], [193, 16, 30], [211, 22, 15], [235, 18, 24], [255, 24, 14], [281, 14, 22]];
  let s = '<g fill="#03262c">';
  for (const [x, w, h] of pre) s += `<path d="M${x} ${y}v${-h}h${w}v${h}z"/>`;
  s += `<path d="M150 ${y - 40}l6.5-13 6.5 13z"/></g><g fill="#ffe08a">`;
  pre.forEach(([x, w, h], k) => { for (let j = 0; j * 9 + 8 < h; j++) for (let i = 0; i * 7 + 6 < w; i++) if ((i * 3 + j * 5 + k) % 4) s += `<path d="M${x + 3 + i * 7} ${y - h + 5 + j * 9}h3v3.5h-3z"/>`; });
  return s + '</g>';
}
// gente de branco sentada no meio-fio, de costas, olhando os fogos
function plateia(y) {
  const g = [[96, '#2b1a12', 1], [122, '#e9e4da', 0.96], [146, '#7a4a22', 0.72], [172, '#120d0b', 1.02], [212, '#4a2c18', 0.98], [236, '#c9a15a', 0.7], [262, '#1c1512', 1]];
  return g.map(([x, cabelo, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-13 3C-13-17-8-24 0-24S13-17 13 3z" fill="#fff"/><path d="M-13 3c0-5 .4-9 1.2-12.5L-6 3z" fill="#cfe3e4"/><circle cx="0" cy="-32" r="8.5" fill="${cabelo}"/></g>`).join('');
}
function galhoComFruta(transf) {
  const folhas = [[30, 18, 20], [62, 8, -12], [92, 26, 30], [120, 14, -24], [48, 34, 62], [84, 52, 74], [116, 46, 40], [144, 34, 8], [16, 40, 80]]
    .map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M-19 0C-10-12 10-12 19 0 10 12-10 12-19 0z"/>`).join('');
  const frutas = [[40, 62, 21], [86, 82, 24], [128, 66, 18]].map(([x, y, r]) => `<g transform="translate(${x} ${y})"><path d="M0 ${-r}v${-r * 0.7}" stroke="#4a3114" stroke-width="3"/><circle r="${r}" fill="#ff8a1f"/><path d="M${-r * 0.82} ${r * 0.57}A${r} ${r} 0 0 0 ${r * 0.95} ${r * 0.3} ${r * 1.1} ${r * 1.1} 0 0 1 ${-r * 0.82} ${r * 0.57}z" fill="#e06c0a"/><path d="M${-r * 0.62} ${-r * 0.2}a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.42} ${-r * 0.45}" stroke="#ffc68a" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>`).join('');
  return `<g transform="${transf}"><path d="M-20 20C30 14 90 18 170 40" stroke="#4a3114" stroke-width="7" fill="none" stroke-linecap="round"/><g fill="#2f8f55">${folhas}</g>${frutas}<g fill="#7cc95f"><path transform="translate(66 60) rotate(-30)" d="M-17 0C-9-11 9-11 17 0 9 11-9 11-17 0z"/><path transform="translate(108 40) rotate(24)" d="M-17 0C-9-11 9-11 17 0 9 11-9 11-17 0z"/></g></g>`;
}
const AGUA = 372;
// Duas partes: o céu com a cidade e o lago, presa em cima; e o meio-fio com a plateia, presa embaixo.
// Assim, em tela baixa, a margem sobe sobre a água e nada some atrás dos botões.
function cartaz(festa) {
  return `<svg class="cena" viewBox="0 0 390 620" aria-hidden="true">
  <path d="M0 0h390v620H0z" fill="#052f37"/><path d="M0 214h390v170H0z" fill="#0a4953"/><path d="M0 300h390v80H0z" fill="#10626d"/>
  <g fill="#cfe9ea"><circle cx="366" cy="64" r="1.5"/><circle cx="118" cy="30" r="1.4"/><circle cx="352" cy="120" r="1.5"/><circle cx="296" cy="26" r="1.3"/><circle cx="20" cy="222" r="1.4"/><circle cx="270" cy="286" r="1.3"/></g>
  ${festa ? fogo(52, 82, 50, 18, '#ff8a1f') + fogo(340, 80, 52, 18, '#ffd95a', 0.1) + fogo(196, 288, 60, 20, '#ffffff', 0.1) + fogo(70, 262, 42, 14, '#ffd95a', 0.2) + fogo(322, 258, 44, 14, '#ff8a1f', 0.1)
    : fogo(318, 218, 64, 20, '#ff8a1f', 0.08) + fogo(196, 272, 44, 16, '#ffffff', 0.1) + `<g class="so-alta">${fogo(66, 276, 38, 14, '#ffd95a')}</g>`}
  <path d="M0 ${AGUA - 10}C60 ${AGUA - 40} 120 ${AGUA - 16} 190 ${AGUA - 26}S330 ${AGUA - 44} 390 ${AGUA - 18}V${AGUA + 6}H0z" fill="#063a43"/>
  ${araucaria(28, AGUA, 74)}${araucaria(56, AGUA, 52)}${casario(AGUA)}${araucaria(322, AGUA, 58)}${araucaria(352, AGUA, 84)}
  <path d="M0 ${AGUA}h390v250H0z" fill="#0c5561"/><path d="M0 ${AGUA}h390v3H0z" fill="#1d7f8b"/>
  ${reflexo(318, AGUA + 12, 120, 74, '#ff8a1f')}${reflexo(196, AGUA + 12, 105, 50, '#ffffff')}${reflexo(66, AGUA + 12, 100, 44, '#ffd95a')}${reflexo(256, AGUA + 12, 60, 14, '#ffe08a')}</svg>
  <svg class="margem" viewBox="0 0 390 112" aria-hidden="true"><path d="M0 84Q195 14 390 84V112H0z" fill="#ffffff"/><path d="M0 100Q195 30 390 100V112H0z" fill="#07404a"/>
  <g stroke="#b9d3d5" stroke-width="2"><path d="M38 64v13M86 52v13M140 43v13M196 41v13M252 43v13M306 52v13M354 64v13"/></g>${plateia(47)}</svg>`;
}

// foto da capa, posta pelo build.py em PERFIL_CAPA (capa/lago.jpg); sem ela, vale o desenho
const capa = () => raiz.PERFIL_CAPA ? `<img class="capa-foto" src="${raiz.PERFIL_CAPA}" alt="" decoding="sync"><small class="capa-credito">Foto: SamirNosteb, CC BY-SA 3.0</small>` : cartaz();

raiz.Arte = { capa, PEOES, peao, icone, traco, laranja, soFolha, gomo, galhos, cartaz, galhoComFruta, fogo };
})(window);
