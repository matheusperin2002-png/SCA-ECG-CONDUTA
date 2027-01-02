// O cartão de banco de cada pessoa: o desenho da frente, do verso e do pequeno, e a cena em 3D que gira com o dedo. Tudo desenhado aqui, sem foto.
// O banco, a bandeira e os números são do jogo: nada imita banco, bandeira ou cartão de verdade, e nenhum dado real entra.
(function (raiz) {
'use strict';
const Arte = typeof module !== 'undefined' && module.exports ? require('./arte.js') : raiz.Arte;
const BANCO = 'Banco do Tabuleiro', BANDEIRA = 'rodada';
const LETRA = 'Overpass Variable, Overpass, Helvetica Neue, Arial, sans-serif', MAO = 'Snell Roundhand, Segoe Script, Brush Script MT, Apple Chancery, cursive';
const L = 856, A = 540, CANTO = 34;                              // a proporção de um cartão de verdade: 85,6 por 54 mm
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// O símbolo do personagem, numa caixa de 24 por 24. PARA TROCAR pelos símbolos novos: basta a peça ter `simbolo` (o miolo de um SVG de 24 x 24) em arte.js.
// Sem ele, vale o desenho de uma cor que a peça já tem.
const simbolo = (peca, cor) => { const p = Arte.PECAS[peca]; return p.simbolo || `<path fill="${cor}" fill-rule="evenodd" d="${p.d}"/>`; };

const mistura = (h, com, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - k) + parseInt(com.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const brilho = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
// As cores do plástico: a cor da peça, com a luz vindo de cima, à esquerda. Cartão claro leva letra escura; no meio-tom a letra é branca, porque embaixo o cartão escurece.
function cores(peca) {
  const c = Arte.PECAS[peca].cor, lum = brilho(c), claro = lum > .3;
  return { c, claro, luz: mistura(c, '#ffffff', claro ? .3 : lum > .2 ? .06 : .2), sombra: mistura(c, '#000000', claro ? .2 : .42), borda: mistura(c, '#000000', claro ? .3 : .5), letra: claro ? '#15202B' : '#FFFFFF' };
}
// Números claramente de mentira: começam com zero, que nenhum cartão usa, e são os quatro cantos do tabuleiro, as 64 casas e o lugar da pessoa.
const numero = i => `0016 3248 0064 ${String(i + 1).padStart(4, '0')}`;

// A bandeira: o tabuleiro visto de cima, uma volta com os quatro cantos cheios.
const bandeira = (x, y, t, cor) => `<g transform="translate(${x} ${y}) scale(${t / 64})"><g fill="none" stroke="${cor}" stroke-width="7"><path d="M17 8h30M56 17v30M47 56H17M8 47V17"/></g><g fill="${cor}"><rect x="1" y="1" width="15" height="15" rx="3.500"/><rect x="48" y="1" width="15" height="15" rx="3.500"/><rect x="48" y="48" width="15" height="15" rx="3.500"/><rect x="1" y="48" width="15" height="15" rx="3.500"/></g></g>`;
const chip = (x, y, t, k) => `<g transform="translate(${x} ${y}) scale(${t})"><rect x="0" y="0" width="112" height="86" rx="15" fill="url(#ouro${k})"/><rect x="1.500" y="1.500" width="109" height="83" rx="13.500" fill="none" stroke="#fff6cf" stroke-opacity=".75" stroke-width="2"/><path d="M0 29h34M0 57h34M78 29h34M78 57h34M34 1v84M78 1v84M34 22h44M34 64h44" fill="none" stroke="#7a5a18" stroke-opacity=".8" stroke-width="2.600"/><rect x="40" y="28" width="32" height="30" rx="8" fill="#f4da8b" stroke="#7a5a18" stroke-opacity=".7" stroke-width="2"/></g>`;
// Letra em relevo: a sombra embaixo, a luz em cima e a face.
const relevo = (x, y, t, texto, c, extra = '') => { const a = `x="${x}" y="${y}" font-size="${t}" font-weight="700" ${extra}`; return `<g font-family="${LETRA}"><text ${a} transform="translate(1.700 2.300)" fill="#000" fill-opacity="${c.claro ? .2 : .48}">${esc(texto)}</text><text ${a} transform="translate(-1.100 -1.300)" fill="#fff" fill-opacity="${c.claro ? .7 : .34}">${esc(texto)}</text><text ${a} fill="url(#metal${c.k})">${esc(texto)}</text></g>`; };
// O plástico: o degradê da cor e a estrada que atravessa o cartão, no tom dele.
const estrada = 'M-60 500C170 470 250 330 400 300S720 250 930 40';
const plastico = (c, k) => (c.k = k, `<defs><linearGradient id="cor${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.luz}"/><stop offset=".46" stop-color="${c.c}"/><stop offset="1" stop-color="${c.sombra}"/></linearGradient><linearGradient id="ouro${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe9ae"/><stop offset=".45" stop-color="#d9b152"/><stop offset=".62" stop-color="#f3d98c"/><stop offset="1" stop-color="#a87c26"/></linearGradient><linearGradient id="folha${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".22" stop-color="#cfe6f2"/><stop offset=".45" stop-color="#f3d9ec"/><stop offset=".66" stop-color="#d4f0dc"/><stop offset=".84" stop-color="#fbeec4"/><stop offset="1" stop-color="#c9d3de"/></linearGradient><linearGradient id="metal${k}" x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stop-color="${c.claro ? '#3a4653' : '#ffffff'}"/><stop offset=".85" stop-color="${c.claro ? '#15202b' : '#c9d0d8'}"/></linearGradient><linearGradient id="some${k}" gradientUnits="userSpaceOnUse" x1="300" y1="0" x2="470" y2="0"><stop offset="0" stop-color="${c.letra}" stop-opacity="0"/><stop offset="1" stop-color="${c.letra}" stop-opacity=".3"/></linearGradient><clipPath id="corte${k}"><rect width="${L}" height="${A}" rx="${CANTO}"/></clipPath><clipPath id="corteselo${k}"><rect width="200" height="200" rx="34"/></clipPath></defs>`);
const fundo = (c, k) => `<rect width="${L}" height="${A}" rx="${CANTO}" fill="url(#cor${k})"/><g clip-path="url(#corte${k})" fill="none"><path d="${estrada}" stroke="${c.claro ? '#000' : '#fff'}" stroke-opacity=".09" stroke-width="150"/><path d="${estrada}" stroke="url(#some${k})" stroke-width="7" stroke-dasharray="46 30"/></g>`;
const svg = (miolo, extra = '') => `<svg class="cart-svg" viewBox="0 0 ${L} ${A}" ${extra}>${miolo}</svg>`;
// O selo brilhante, no lugar do holograma: é onde mora o personagem. A luz que passeia nele é do CSS (.cart-holo), que fica por cima, na mesma posição.
const HOLO = { x: 604, y: 126, t: 200 };
const noSelo = peca => `<g transform="translate(19 19) scale(6.750)"><g transform="translate(-.18 -.22)">${simbolo(peca, '#ffffff')}</g><g transform="translate(.3 .4)" opacity=".4">${simbolo(peca, '#0d1b2a')}</g>${simbolo(peca, '#22354a')}</g>`;
const selo = (peca, k, { x, y, t } = HOLO) => `<g transform="translate(${x} ${y}) scale(${t / 200})"><rect width="200" height="200" rx="34" fill="url(#folha${k})"/><g clip-path="url(#corteselo${k})" fill="none" stroke="#5b7088" stroke-opacity=".26" stroke-width="1.600">${[0, 1, 2, 3, 4, 5, 6].map(i => `<circle cx="100" cy="100" r="${18 + i * 19}"/>`).join('')}</g><rect x="5" y="5" width="190" height="190" rx="29" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="3"/>${noSelo(peca)}</g>`;

function frente(peca, nome, i, k = 'f') {
  const c = cores(peca), n = String(nome).toUpperCase(), tn = n.length > 16 ? 30 : n.length > 12 ? 34 : 38;
  return svg(plastico(c, k) + fundo(c, k) +
    `<text x="52" y="86" font-family="${LETRA}" font-size="38" font-weight="800" fill="${c.letra}">${BANCO}</text>` +
    chip(56, 162, 1.08, k) + selo(peca, k) +
    relevo(52, 384, 56, numero(i), c, 'letter-spacing="2.500"') +
    `<text x="54" y="426" font-family="${LETRA}" font-size="21" font-weight="600" fill="${c.letra}" fill-opacity=".86">Válido até o fim da partida</text>` +
    relevo(52, 484, tn, n, c, 'letter-spacing="1.500"') +
    bandeira(738, 404, 66, c.letra) + `<text x="804" y="500" text-anchor="end" font-family="${LETRA}" font-size="28" font-weight="800" fill="${c.letra}">${BANDEIRA}</text>` +
    `<rect x="1.500" y="1.500" width="${L - 3}" height="${A - 3}" rx="${CANTO - 1}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3"/>`, 'aria-hidden="true"');
}
function verso(peca, nome, i, k = 'v') {
  const c = cores(peca), t = (y, x, tam = 21, peso = 500) => `<text x="52" y="${y}" font-family="${LETRA}" font-size="${tam}" font-weight="${peso}" fill="${c.letra}">${x}</text>`;
  return svg(plastico(c, k) + fundo(c, k) +
    `<g transform="translate(652 176) scale(7.400)" opacity=".16">${simbolo(peca, c.letra)}</g>` +
    `<rect x="0" y="48" width="${L}" height="106" fill="#14171b"/><rect x="0" y="82" width="${L}" height="26" fill="#fff" fill-opacity=".05"/><rect x="0" y="48" width="${L}" height="3" fill="#fff" fill-opacity=".16"/>` +
    `<rect x="52" y="194" width="480" height="78" rx="5" fill="#f7f5ee"/><g stroke="${c.c}" stroke-opacity=".26" stroke-width="1.400">${Array.from({ length: 46 }, (_, x) => `<path d="M${55 + x * 10} 272l14-78"/>`).join('')}</g>` +
    `<text x="78" y="246" font-family="${MAO}" font-size="42" font-style="italic" fill="#1d3a78">${esc(nome)}</text>` +
    `<rect x="548" y="206" width="92" height="54" rx="5" fill="#f7f5ee"/><text x="594" y="243" text-anchor="middle" font-family="${LETRA}" font-size="30" font-weight="700" fill="#15202B">064</text>` +
    t(322, 'Cartão de brinquedo do Banco Imobiliário Claude.', 23, 700) + t(354, 'Não é dinheiro e não compra nada fora do tabuleiro.') +
    t(398, 'Achou este cartão debaixo do sofá?') + t(426, `Devolva para ${esc(nome)}.`) +
    t(496, BANCO, 30, 800) + bandeira(738, 404, 66, c.letra) + `<text x="804" y="500" text-anchor="end" font-family="${LETRA}" font-size="28" font-weight="800" fill="${c.letra}">${BANDEIRA}</text>` +
    `<rect x="1.500" y="1.500" width="${L - 3}" height="${A - 3}" rx="${CANTO - 1}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3"/>`, 'aria-hidden="true"');
}
// O cartão pequeno: só o que se lê de longe, a cor, o chip e o personagem. k: um nome por lugar da tela, para um não usar o degradê de outro que esteja escondido.
const mini = (peca, k = 'm') => { const c = cores(peca); return svg(plastico(c, k) + fundo(c, k) + chip(62, 196, 1.75, k) + selo(peca, k, { x: 440, y: 92, t: 356 }) + `<rect x="5" y="5" width="${L - 10}" height="${A - 10}" rx="${CANTO - 3}" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="10"/>`, 'aria-hidden="true"'); };

/* ---------- a cena em 3D ---------- */

const ESPESSURA = 5;                                             // camadas que fazem a borda, uma por pixel
const posto = { x: -8, y: -22 }, vira = { x: 0, y: 0, vx: 0, vy: 0, em: 0 };
let quadro = 0, dedo = null, girouEm = 0, cena = null;
const calmo = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// O HTML da cena. A rotação não entra aqui: se o saldo mudar com o cartão aberto, a cena é refeita e continua virada como estava.
function html(peca, nome, i) {
  const c = cores(peca);
  return `<div class="cart-cena" data-cartao="${i}" role="img" tabindex="0" aria-label="Cartão de ${esc(nome)}, do ${BANCO}. Arraste para girar."><div class="cart-chao"></div><div class="cart-corpo" style="--borda:${c.borda};--borda-luz:${mistura(c.c, '#ffffff', .35)}">` +
    `${Array.from({ length: ESPESSURA }, (_, z) => `<i class="cart-borda" style="transform:translateZ(${z - (ESPESSURA - 1) / 2}px)"></i>`).join('')}<i class="cart-quina"></i><i class="cart-quina dir"></i>` +
    `<div class="cart-lado cart-frente">${frente(peca, nome, i)}<div class="cart-holo"></div><svg class="cart-simb" viewBox="0 0 200 200" aria-hidden="true">${noSelo(peca)}</svg><div class="cart-brilho"></div></div><div class="cart-lado cart-verso">${verso(peca, nome, i)}<div class="cart-brilho"></div></div></div></div>`;
}
function pinta() {
  if (!cena || !cena.isConnected) return;
  const corpo = cena.querySelector('.cart-corpo');
  corpo.style.transform = `rotateX(${vira.x.toFixed(2)}deg) rotateY(${vira.y.toFixed(2)}deg)`;
  // A luz fica parada na sala: o reflexo e o arco-íris do selo andam quando o cartão gira, e a face escurece quando vira de lado.
  const volta = y => ((y % 360) + 540) % 360 - 180, poe = (k, v) => cena.style.setProperty(k, v);
  poe('--luz-f', volta(vira.y).toFixed(1)); poe('--luz-v', volta(vira.y + 180).toFixed(1)); poe('--tomba', vira.x.toFixed(1));
  const c = Math.abs(Math.cos(vira.y * Math.PI / 180)); poe('--escuro', ((1 - c) * .42).toFixed(3)); poe('--chao', (.12 + .88 * c).toFixed(3));
}
const alvoDe = y => Math.round((y - posto.y) / 180) * 180 + posto.y;      // a face mais perto, um pouco de lado, para mostrar a borda
function roda() {
  quadro = 0;
  if (!cena || !cena.isConnected) return;
  if (!dedo) {
    const correndo = Math.abs(vira.vy) > 1.1;
    if (correndo) { vira.vy *= .955; vira.vx *= .9; }             // solto com força: gira no embalo
    else { const a = vira.alvo === undefined ? alvoDe(vira.y) : vira.alvo; vira.vy = (vira.vy + (a - vira.y) * .045) * .8; vira.vx = (vira.vx + (posto.x - vira.x) * .045) * .8; if (Math.abs(a - vira.y) < .05 && Math.abs(vira.vy) < .03 && Math.abs(posto.x - vira.x) < .05) { vira.y = a; vira.x = posto.x; vira.vy = vira.vx = 0; vira.alvo = undefined; pinta(); return; } }
    vira.y += vira.vy; vira.x = Math.max(-62, Math.min(62, vira.x + vira.vx));
  }
  pinta();
  quadro = requestAnimationFrame(roda);
}
const anda = () => { if (!quadro) quadro = requestAnimationFrame(roda); };
// Vira para a outra face.
function viraFace() {
  const a = (vira.alvo === undefined ? alvoDe(vira.y) : vira.alvo) + 180;
  if (calmo()) { vira.y = a; vira.x = posto.x; vira.vx = vira.vy = 0; vira.alvo = undefined; pinta(); return; }
  vira.alvo = a; vira.vy = 0; anda();
}
// Chamada depois de cada desenho da tela: acha a cena, se houver, e liga o dedo nela.
function liga(el) {
  const nova = el && el.querySelector ? el.querySelector('.cart-cena') : null;
  if (!nova || nova === cena) return;
  const outro = !cena || !cena.isConnected || cena.dataset.cartao !== nova.dataset.cartao || Date.now() - vira.em > 400;
  cena = nova; dedo = null;
  if (outro) { vira.x = posto.x; vira.vx = vira.vy = 0; vira.alvo = undefined; vira.y = calmo() ? posto.y : posto.y - 180; if (!calmo()) vira.alvo = posto.y; }      // abre de costas e vira para a frente, uma vez
  vira.em = Date.now();
  nova.addEventListener('pointerdown', e => {
    if (e.button) return;
    dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: Date.now(), longe: 0 };
    vira.alvo = undefined; vira.vx = vira.vy = 0;
    try { nova.setPointerCapture(e.pointerId); } catch { /* navegador sem captura: segue pelo movimento */ }
  });
  nova.addEventListener('pointermove', e => {
    if (!dedo || e.pointerId !== dedo.id) return;
    const dx = e.clientX - dedo.x, dy = e.clientY - dedo.y, k = 180 / Math.max(240, nova.clientWidth || 320), frente = Math.cos(vira.x * Math.PI / 180) >= 0 ? 1 : -1;
    dedo.x = e.clientX; dedo.y = e.clientY; dedo.longe = Math.max(dedo.longe, Math.hypot(e.clientX - dedo.x0, e.clientY - dedo.y0));
    vira.vy = dx * k * frente; vira.vx = -dy * k; vira.y += vira.vy; vira.x = Math.max(-62, Math.min(62, vira.x + vira.vx));
    pinta();
  });
  const solta = e => {
    if (!dedo || e.pointerId !== dedo.id) return;
    const d = dedo; dedo = null; girouEm = Date.now();
    if (e.type === 'pointerup' && d.longe < 7 && Date.now() - d.t < 500) { viraFace(); return; }      // um toque, sem arrastar, vira o cartão
    if (calmo()) { vira.y = alvoDe(vira.y); vira.x = posto.x; vira.vx = vira.vy = 0; pinta(); } else anda();
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) nova.addEventListener(t, solta);
  nova.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, 14], ArrowDown: [0, -14] }[e.key];
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); viraFace(); }
    else if (d) { e.preventDefault(); vira.alvo = undefined; vira.y += d[0]; vira.x = Math.max(-62, Math.min(62, vira.x + d[1])); pinta(); anda(); }
  });
  pinta(); anda();
}

const Cartao = { BANCO, cores, frente, verso, mini, html, liga, viraFace, numero, simbolo, acabouDeGirar: () => Date.now() - girouEm < 350, angulo: () => ({ x: vira.x, y: vira.y }) };
if (typeof module !== 'undefined' && module.exports) module.exports = Cartao; else raiz.Cartao = Cartao;
})(typeof window !== 'undefined' ? window : globalThis);
