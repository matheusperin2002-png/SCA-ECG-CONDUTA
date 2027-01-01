// Telas, toques, relógio das máquinas e ligação entre os celulares. As regras moram em motor.js; a mesa da rede, em rede.js.
//
// Como as jogadas saem daqui (são só dois caminhos, e nenhum deixa escolher o assento):
//   joga(acao)      toque de gente: assento DESTE aparelho (meuAssento) e origem 'gente'
//   rodaMaquina()   jogada que o robo.js decidiu, com origem 'maquina'
(() => {
'use strict';
// O nome do jogo mora só aqui: o build.py lê esta linha para a aba do navegador e para o cartão do link. Na capa, a quebra é depois da primeira palavra.
const NOME = 'Perfil do Lago';
const M = window.Motor;
const R = window.Robo;
const Sala = window.Sala;
const Arte = window.Arte;
const CFG = Object.assign({ rede: false, enderecoPublico: '' }, window.PERFIL_CONFIG);
const CARTAS = window.CARTAS || [];
const ctx = { cartas: Object.fromEntries(CARTAS.map(c => [c.id, c])) };

const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const plural = (n, um, varios) => n === 1 ? um : varios;
const casas = n => `${n} ${plural(n, 'casa', 'casas')}`;
const lista = v => v.length < 2 ? v.join('') : v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1];
const quieto = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

const SOU = { pessoa: 'Sou uma pessoa', lugar: 'Sou um lugar', coisa: 'Sou uma coisa', ano: 'Sou um ano', digital: 'Sou digital' };
const NOME_CAT = { pessoa: 'Pessoa', lugar: 'Lugar', coisa: 'Coisa', ano: 'Ano', digital: 'Digital' };
// nenhum destes pode ser resposta nem aparecer em dica: o placar mostraria a resposta (teste/ontem.js confere com as cartas)
const EQUIPES = ['Pé Quente', 'Pé Direito', 'Correnteza', 'Girassol', 'Rojão', 'Maré Alta', 'Ventania', 'Turbilhão', 'Jangada', 'Cascata'];
const MIN = M.MIN_PARTICIPANTES;
const MAX = M.MAX_PARTICIPANTES;
const TAM = { curta: 'Curta', normal: 'Normal', longa: 'Longa' };
// rodadas que cada tabuleiro costuma durar, por número de participantes (medido em teste/ajuste.js)
const DURACAO = {
  curta: { 2: [4, 5], 3: [5, 7], 4: [6, 9], 5: [7, 10], 6: [8, 12], 7: [8, 13], 8: [9, 14], 9: [10, 15], 10: [10, 17] },
  normal: { 2: [7, 8], 3: [9, 11], 4: [11, 14], 5: [12, 17], 6: [14, 20], 7: [16, 22], 8: [18, 25], 9: [19, 27], 10: [21, 29] },
  longa: { 2: [10, 12], 3: [14, 17], 4: [18, 22], 5: [21, 26], 6: [24, 31], 7: [27, 35], 8: [30, 39], 9: [34, 45], 10: [36, 47] },
};

/* ---------- o que este aparelho guarda ---------- */

const soAqui = new Map();                                      // o que o navegador não deixou gravar: vale enquanto a página estiver aberta
const guarda = {
  le(k) { try { return JSON.parse(soAqui.has(k) ? soAqui.get(k) : localStorage.getItem('perfil-virada/' + k)); } catch { return null; } },
  poe(k, v) {
    const texto = JSON.stringify(v);
    try {
      if (v === null) localStorage.removeItem('perfil-virada/' + k);
      else localStorage.setItem('perfil-virada/' + k, texto);
      soAqui.delete(k);
      return true;
    } catch { soAqui.set(k, texto); return false; }
  },
};
let guardou = true;                                            // a última gravação da partida ficou mesmo no aparelho?
window.PERFIL_GUARDA = () => guardou;
const sorteiaHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');

const cfg = Object.assign({ n: 4, nomes: [], tamanho: 'normal', cats: M.CATEGORIAS.slice(), virada: true, robos: 3, nivel: 1, plano: false }, guarda.le('cfg'));
// as cartas de Ano-Novo entram sozinhas só perto da festa, de 20 de dezembro a 6 de janeiro; no resto do ano, só se alguém ligar
const naEpoca = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 20) || (d.getMonth() === 0 && d.getDate() <= 6);
(function arrumaCfg() {
  if (!cfg.quisVirada) cfg.virada = naEpoca();
  cfg.n = Math.max(MIN, Math.min(MAX, cfg.n | 0 || 4));
  cfg.robos = Math.max(1, Math.min(MAX - 1, cfg.robos | 0 || 3));
  if (!Array.isArray(cfg.nomes)) cfg.nomes = [];
  cfg.nomes = cfg.nomes.map(x => String(x || ''));
  if (!TAM[cfg.tamanho]) cfg.tamanho = 'normal';
  if (![0, 1, 2].includes(cfg.nivel)) cfg.nivel = 1;
  cfg.cats = Array.isArray(cfg.cats) ? M.CATEGORIAS.filter(c => cfg.cats.includes(c)) : [];
  if (!cfg.cats.length) cfg.cats = M.CATEGORIAS.slice();
})();
const salvaCfg = () => guarda.poe('cfg', cfg);

let nome = Sala ? Sala.limpaNome(guarda.le('nome')) : '';
let meuId = guarda.le('id');
if (!/^[0-9a-f]{12}$/.test(meuId || '')) { meuId = sorteiaHex(6); guarda.poe('id', meuId); }
let comSom = guarda.le('som') === true;

let tela = 'inicio';
let telaAntes = 'inicio';                                      // para onde "Como jogar" volta
let modo = null;                                               // 'mesa' (um celular só), 'solo' (contra a máquina), 'rede'
let S = null;
let pilha = [];                                                // estados anteriores, para o Desfazer
let op = null;                                                 // opções da partida, para jogar de novo
let ui = uiNova();
function uiNova() { return { dlg: null, erro: '', campoErro: '', olho: '', palco: '', andou: false, chegou: false }; }

const opcoesDaCfg = () => ({ tamanho: cfg.tamanho, cats: cfg.cats.slice(), virada: cfg.virada, nivel: cfg.nivel });

function salva() {
  if (modo === 'rede') {
    if (P) {                                                   // nunca grava uma mesa mais velha por cima de uma mais nova
      const r = guarda.le('rede');
      if (r && r.cod === cod && r.P && r.P.h === P.h && Number.isInteger(r.P.g) && Array.isArray(r.P.gente) && Sala.maisVelha(P, r.P)) { paraAba(); return; }
    }
    guardou = guarda.poe('rede', cod ? { cod, anfitriao: souDono, idAnfitriao: idDono, P, quando: Date.now() } : null);
    return;
  }
  if (!modo) return;
  if (!S) { guarda.poe(modo, null); return; }
  const tudo = { S, op, pilha: modo === 'mesa' ? pilha : [], quando: Date.now() };
  guardou = guarda.poe(modo, tudo);
  if (!guardou && tudo.pilha.length) { guardou = guarda.poe(modo, { ...tudo, pilha: [] }); if (!guardou) guarda.poe(modo, tudo); }      // sem espaço: guarda ao menos a partida
}

// Uma partida guardada só volta se as cartas dela ainda existirem nesta versão do jogo.
function conserta(E) {
  if (!E || !Array.isArray(E.eq) || !Array.isArray(E.monte) || !Array.isArray(E.pos) || !Array.isArray(E.hist)) return null;
  if (E.fase === 'fim' && !(E.fim && E.eq[E.fim.quem])) return null;
  const tem = id => !!ctx.cartas[id];
  if ((E.carta && !tem(E.carta.id)) || (E.res && !tem(E.res.id))) return null;
  const N = E.ant && !tem(E.ant.id) ? { ...E, ant: null } : E;
  if (N.monte.every(tem) && N.usadasMonte.every(tem)) return N;
  const antes = N.monte.slice(0, N.mi).filter(tem);
  return { ...N, monte: antes.concat(N.monte.slice(N.mi).filter(tem)), mi: antes.length, usadasMonte: N.usadasMonte.filter(tem) };
}
function guardada(m) {
  const g = guarda.le(m);
  const E = g && conserta(g.S);
  return E ? { ...g, S: E, pilha: Array.isArray(g.pilha) ? g.pilha.map(conserta).filter(Boolean) : [], op: g.op || opcoesDaCfg() } : null;
}
function redeGuardada() {
  const r = guarda.le('rede');
  return CFG.rede && Sala && r && Sala.CODIGO.test(r.cod || '') && nome ? r : null;
}

function vistas() { const v = guarda.le('vistas'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; }
function marcaVista(id) { guarda.poe('vistas', vistas().filter(x => x !== id).concat(id).slice(-600)); }

/* ---------- som, vibração, tela acesa ---------- */

let ac = null;
function acordaSom() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch { /* sem som neste aparelho */ }
}
function som(tipo) {
  if (!comSom) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state !== 'running') ac.resume();                   // depois de uma ligação o iPhone deixa o som em 'interrupted'
    const t = ac.currentTime;
    const nota = (f, quando, dura, forma = 'sine', forca = 0.07, ate = f) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = forma;
      o.frequency.setValueAtTime(f, t + quando);
      o.frequency.exponentialRampToValueAtTime(ate, t + quando + dura);
      g.gain.setValueAtTime(0.0001, t + quando);
      g.gain.exponentialRampToValueAtTime(forca, t + quando + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + quando + dura);
      o.connect(g); g.connect(ac.destination);
      o.start(t + quando); o.stop(t + quando + dura + 0.03);
    };
    if (tipo === 'colhe') nota(520, 0, 0.13, 'triangle', 0.09, 300);
    else if (tipo === 'vez') { nota(660, 0, 0.12, 'triangle'); nota(880, 0.12, 0.18, 'triangle'); }
    else if (tipo === 'errou') nota(240, 0, 0.2, 'sine', 0.06, 180);
    else if (tipo === 'acertou') [523, 659, 784, 1046].forEach((f, i) => nota(f, i * 0.09, 0.22, 'triangle'));
    else if (tipo === 'fim') [523, 523, 659, 784, 659, 784, 1046].forEach((f, i) => nota(f, i * 0.13, 0.3, 'triangle', 0.08));
  } catch { /* sem som neste aparelho */ }
}
const vibra = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* sem vibração */ } };
let acesa = null;
async function acende() {
  try {
    if (!('wakeLock' in navigator) || acesa || (tela !== 'jogo' && tela !== 'sala') || document.hidden) return;
    acesa = await navigator.wakeLock.request('screen');
    acesa.addEventListener('release', () => { acesa = null; });
  } catch { acesa = null; }
}

/* ---------- trava de toque ---------- */
// Tela nova: por 600 ms nenhum botão responde, para o toque duplo não acertar o que acabou de nascer sob o dedo.
// Quem segue batucando na tela estica a trava um pouco, até no máximo 1,5 s.

const TRAVA = 600;
let travaIni = 0;
let travaAte = 0;
let travaRelogio = 0;
let toqueEm = 0;                                               // último toque aceito neste aparelho
let fichaDesde = 0;                                            // desde quando o botão da ficha azul está parado no mesmo lugar, no alto da tela
let rolouEm = 0;                                               // última vez que a tela voltou sozinha para o alto
let travaMinha = false;                                        // a tela mudou por um toque daqui, e não por outro aparelho ou pela máquina
function trava() {
  travaIni = Date.now();
  travaMinha = travaIni - toqueEm < 900;
  travaAte = travaIni + TRAVA;
  document.body.classList.add('travado');
  soltaDepois();
}
function soltaDepois() {
  clearTimeout(travaRelogio);
  travaRelogio = setTimeout(() => {
    if (Date.now() < travaAte) soltaDepois(); else document.body.classList.remove('travado');
  }, Math.max(20, travaAte - Date.now()));
}
function travado() {
  const agora = Date.now();
  if (agora >= travaAte) return false;
  travaAte = Math.min(travaIni + 1500, Math.max(travaAte, agora + 350));
  return true;
}

/* ---------- quem está neste aparelho e por onde a jogada sai ---------- */

function meuAssento() {
  if (!S) return -1;
  if (modo === 'mesa') return S.med;                           // o celular está com quem conduz a rodada
  if (modo === 'solo') return 0;
  return modo === 'rede' ? Sala.assento(P, meuId) : -1;
}
const posso = t => {
  if (voltando()) return false;                                // a mesa daqui pode estar velha: nenhum botão que vá falhar
  const eu = meuAssento();
  return eu >= 0 && S.eq[eu].tipo === 'gente' && M.donos(S, t).includes(eu);
};
const mandaNasMaquinas = () => modo === 'solo' || guardo();

// ÚNICA saída das jogadas de gente. vista = versão do estado que estava na tela quando a pessoa tocou.
function joga(a, vista = S && S.v) {
  if (!S || tela !== 'jogo' || !abaVale()) return;
  const quem = meuAssento();
  const acao = { ...a, v: vista };
  if (M.pode(S, quem, acao, 'gente', ctx)) return;
  if (modo === 'rede') {
    if (minhaAcao || voltando()) return;
    const pedido = { ...acao, g: P.g, m: P.m };
    if (guardo()) { trocaP(Sala.recebe(P, meuId, pedido, ctx)); return; }      // a mesa está aqui: a mesma porta das jogadas de fora
    minhaAcao = pedido;
    minhaAcaoEm = Date.now();
    anuncia();
    desenha();
    return;
  }
  const antes = S;
  if (modo === 'mesa') pilha = pilha.concat(antes).slice(-40);
  S = comFicha(M.aplica(S, quem, acao, 'gente', ctx));
  mudou(antes);
  salva();
  desenha();
}

/* ---------- a ficha azul, a qualquer hora ---------- */
// Cada um no seu celular ou contra a máquina: o toque vira um pedido, que fica de pé neste aparelho e vale assim que a mesa chega
// a um número (Sala.chama, na mão de quem está com ela). Assim ninguém precisa acertar o instante entre um palpite e o número seguinte,
// e quem está voltando para a sala já pode pedir: o pedido sai quando a mesa chegar.

let pedido = null;                                             // {s, c, n, d, em}: partida, carta, quantas fichas eu tinha, desde qual versão, e a hora do toque
const assentoDeGente = () => { const eu = meuAssento(); return eu >= 0 && S.eq[eu].tipo === 'gente' ? eu : -1; };
const possoPedir = () => modo !== 'mesa' && assentoDeGente() >= 0 && M.podePedir(S).includes(meuAssento());
// O que este aparelho quer fazer agora: a jogada que saiu ou, sem ela, o pedido, sempre com a versão que está na tela
// (quem está com uma página de antes só o aceita assim).
const minhaVoz = () => minhaAcao || (pedido && S && P && !voltando() ? { t: 'ficha', v: S.v, g: P.g, m: P.m, c: pedido.c, d: pedido.d } : null);
const vozes = () => [[meuId, minhaVoz()], ...naMesa().map(p => [p.id, p.a])];
function pede() {
  if (!S || tela !== 'jogo' || !abaVale() || pedido || !possoPedir()) return;
  const antes = S;
  pedido = { s: S.semente, c: S.sorteadas, n: S.fichas[meuAssento()], d: S.v, em: Date.now() };
  if (modo === 'solo') { S = comFicha(S); if (S !== antes) { mudou(antes); salva(); } }
  else if (guardo()) trocaP(Sala.chama(P, vozes(), ctx));
  if (modo === 'rede') anuncia();
  desenha();
}
// contra a máquina: a mesa chegou a um número com o meu pedido de pé
function comFicha(N) {
  return modo === 'solo' && pedido && pedido.s === N.semente && pedido.c === N.sorteadas ? M.aplica(N, 0, { t: 'ficha', v: N.v }, 'gente', ctx) : N;
}
// A mesa andou: o pedido segue de pé se ainda é a mesma carta e a ficha continua comigo.
function revePedido() {
  const eu = meuAssento();
  if (!pedido) return;
  if (eu < 0 || pedido.s !== S.semente || pedido.c !== S.sorteadas || S.fichas[eu] < pedido.n || !M.podePedir(S).includes(eu)) pedido = null;
  else pedido.n = S.fichas[eu];
}

/* ---------- jogadas da máquina ---------- */

let robo = null;                                               // {S, jogada, id}: o que a máquina vai fazer nesta versão da mesa
function paraMaquina() { if (robo) { clearTimeout(robo.id); robo = null; } }
function agendaMaquina() {
  // em rede a máquina não para se quem está com a mesa abrir o menu ou as regras: os outros estão esperando
  const vendoJogo = tela === 'jogo' || modo === 'rede';
  const parada = !S || !vendoJogo || !mandaNasMaquinas() || (modo === 'solo' && (ui.dlg || ui.palco));
  if (parada) { paraMaquina(); return; }
  if (robo && robo.S === S) return;
  paraMaquina();
  const jogada = R.pensa(S, ctx);
  if (jogada) robo = { S, jogada, id: setTimeout(rodaMaquina, R.espera(S, ctx)) };
}
// ÚNICA saída das jogadas de máquina.
function rodaMaquina() {
  if (relogioParou() || !abaVale() || !robo || robo.S !== S || !mandaNasMaquinas()) { paraMaquina(); return; }
  const jogada = robo.jogada;
  paraMaquina();
  if (modo === 'rede') { trocaP(Sala.maquina(P, jogada, ctx)); return; }
  const antes = S;
  S = comFicha(M.aplica(S, jogada.quem, jogada.acao, 'maquina', ctx));
  if (S !== antes) { mudou(antes); salva(); }
  desenha();
}

// O que acontece quando a mesa anda, em qualquer modo.
let andadas = 0;
function mudou(antes) {
  if (!S) return;
  if (!antes || JSON.stringify({ ...antes, v: 0, eq: 0 }) !== JSON.stringify({ ...S, v: 0, eq: 0 })) andadas++;
  if (!antes) ui = uiNova();
  if (S.carta && (!antes || !antes.carta || antes.carta.id !== S.carta.id)) marcaVista(S.carta.id);
  if (!antes || antes.rod !== S.rod || antes.fase === 'fimRodada') ui.olho = '';
  if (S.fase !== 'fimRodada' && S.fase !== 'fimBonus' && ui.palco === 'anda') ui.palco = '';
  if (S.fase !== (antes && antes.fase)) { ui.andou = false; ui.chegou = false; }
  if (ui.dlg && ui.dlg.t === 'dicas' && !S.carta) ui.dlg = null;
  if (S.fase === 'fim') ui.dlg = null;
  ui.erro = '';
  revePedido();
  // Só trocou gente por máquina (ou o contrário): o texto do campo fica. A jogada que já saiu só segue valendo se foi uma troca só,
  // e no lugar de outra pessoa; se quem saiu e voltou fui eu, toco de novo.
  const semTipos = E => JSON.stringify({ ...E, v: 0, eq: 0 });
  if (antes && (minhaAcao || rascunho) && semTipos(antes) === semTipos(S)) {
    const quem = meuAssento();
    const outraPessoa = S.v === antes.v + 1 && quem >= 0 && S.eq[quem].tipo === 'gente' && antes.eq[quem].tipo === 'gente';
    if (outraPessoa && minhaAcao && P && minhaAcao.g === P.g && minhaAcao.v === antes.v) minhaAcao = { ...minhaAcao, v: S.v, m: P.m };
    if (rascunho && rascunho.v === antes.v) rascunho.v = S.v;
  }
  if (minhaAcao && (!P || minhaAcao.g !== P.g || minhaAcao.v !== S.v || minhaAcao.m !== P.m)) minhaAcao = null;
  // a mesa mudou, mas ainda é a mesma vez, da mesma carta: o que eu escrevi continua servindo
  const vezDe = E => JSON.stringify([E.fase, E.sorteadas, E.vez, E.fichaDe, usadasDe(E), E.carta && E.carta.palpites.length]);
  if (rascunho && antes && rascunho.v === antes.v && vezDe(antes) === vezDe(S)) rascunho.v = S.v;
  if (rascunho && (rascunho.v !== S.v || rascunho.s !== S.semente)) rascunho = null;
  const e = S.evento;
  const eu = meuAssento();
  if (S.fase === 'fim') { if (!antes || antes.fase !== 'fim') som('fim'); }
  else if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { if (!antes || antes.fase !== S.fase) { som(e && e.t === 'acertou' ? 'acertou' : 'errou'); vibra(60); } }
  else if (modo !== 'mesa' && eu >= 0 && S.vez === eu && S.fase === 'numero' && (!antes || antes.vez !== eu || antes.fase !== 'numero')) { som('vez'); vibra([70, 50, 70]); }
  else if (e && (e.t === 'dica' || e.t === 'instrucao') && antes && usadasDe(antes) !== usadasDe(S)) som('colhe');
  else if (e && (e.t === 'errou' || (e.t === 'ficha' && e.antes && e.antes.t === 'errou'))) som('errou');
}
const usadasDe = E => E.carta ? E.carta.abertas.length : 0;

// O que a pessoa escreveu no palpite, guardado só para esta versão da mesa. Volta ao campo se a tela for refeita ou se a
// jogada não chegar. Mudou a mesa, some: na vez de outro não sobra texto.
let rascunho = null;
function devolveRascunho() {
  const campo = rascunho && S && rascunho.v === S.v && rascunho.s === S.semente && posso('palpite') && $('#palpite');
  if (campo && !campo.value) campo.value = rascunho.texto;
}

/* ---------- cada um no seu celular ---------- */
// Um aparelho por vez está com a mesa (o guardião) e a anuncia inteira; os outros só anunciam a jogada que querem fazer.
// Começa sendo o de quem criou a sala (o dono). Se ele sai da tela, outro pega a mesa sozinho, e devolve quando ele volta.
//   souDono    quem criou a sala: nunca muda. Só ele vê quem saiu e só ele tem os botões de dono.
//   guardo()   a mesa está neste aparelho agora: aplica as jogadas, roda as máquinas, publica. Não dá botão nenhum a ninguém.
//   mando()    dono com a mesa na mão: é quando os botões de dono funcionam.
// As contas de quem assume, quem espera e quem devolve são de Sala.passo (rede.js).

let ligacao = null;
let ligado = false;
let pares = [];                                                // aparelhos presentes na sala, menos este
const donosDeId = new Map();
let P = null;
let souDono = false;
let idDono = '';
const papelNovo = () => ({ sinc: 0, semEm: 0, guardaEm: 0, passei: 0, atrasEm: 0 });
let papel = papelNovo();                                       // sinc: desde quando este aparelho está voltando para a partida
let aVista = !document.hidden;                                 // só muda nos avisos do navegador, para um relógio atrasado não se enganar
let escondidoEm = 0;
let tiqueEm = Date.now();                                      // última batida do relógio daqui: se atrasar, a página ficou parada
let relogio = 0;
let guardando = false;
let dito = '';                                                 // resumo da última presença anunciada
let desenhado = '';
let cod = '';
let codDigitado = '';
let minhaAcao = null;
let minhaAcaoEm = 0;
let entrouEm = 0;
const soAssistem = new Set();                                  // aparelhos que quem criou a sala deixou só assistindo
const sumiuEm = new Map();                                     // aparelho -> desde quando está fora
const AUSENTE = 20000;
const NAO_CHEGOU = 12000;                                      // uma troca de guardião pode levar até uns 8 s

// Uma aba só por aparelho. A última que abriu a sala manda; a outra para e avisa. Sem isso, uma aba esquecida (o próprio
// convite tocado no WhatsApp abre outra) voltaria com uma mesa velha. A marca fica no armazenamento, que é o mesmo para todas as abas.
const minhaAba = sorteiaHex(6);
const tomaAba = () => guarda.poe('dona', { aba: minhaAba, quando: Date.now() });
function abaVale() {
  if (modo !== 'rede' || !cod) return true;
  const d = guarda.le('dona');
  if (!d || d.aba === minhaAba) return true;
  paraAba();
  return false;
}
function paraAba() {                                           // para sem mexer no que está guardado: é da outra aba
  paraMaquina();
  desfazTabuleiro();
  saiDaRede(false);
  ui = uiNova();
  vai('outraAba');
}

const eDaVista = () => aVista && !document.hidden;
const euNaMesa = () => ({ id: meuId, cod, dono: idDono, P, ...papel });
const naMesa = () => Sala.ouvidos(P, pares);                   // numa sala com mais de 6, quem está com a página antiga não conta
const oQueVejo = () => ({ agora: Date.now(), visivel: eDaVista() && temAsCartas(), escondidoEm, prova: ligacao ? ligacao.prova() : 0, ouviu: ligacao ? ligacao.ouviu() : 0, pares: naMesa() });
const guardo = () => modo === 'rede' && !!P && Sala.guarda(euNaMesa(), oQueVejo());
const mando = () => souDono && guardo();
const voltando = () => modo === 'rede' && papel.sinc > 0;
let cartasDe = null;
function temAsCartas() {                                       // uma versão diferente do jogo não pode ficar com a mesa
  if (!S) return true;
  if (!cartasDe || cartasDe.semente !== S.semente) cartasDe = { semente: S.semente, tem: S.monte.concat(S.usadasMonte).every(id => !!ctx.cartas[id]) };
  return cartasDe.tem;
}

// O iPhone congela a página de quem sai e, na volta, solta todos os relógios de uma vez, com a mesa velha na mão. Por isso tudo que
// mexe na mesa ou fala na rede passa antes por aqui: se o relógio daqui ficou parado, primeiro se escuta, depois se age.
function relogioParou() {
  if (modo !== 'rede' || Date.now() - tiqueEm < (eDaVista() ? 3000 : 1500)) return false;
  acordou();
  return true;
}
function acordou() {
  tiqueEm = Date.now();
  if (modo !== 'rede' || !cod) return;
  papel = papelNovo();
  if (P) papel.sinc = Date.now();
  paraMaquina();
  sumiuEm.clear();
  pares = [];
  if (minhaAcao) minhaAcaoEm = Date.now();
  if (ligacao) ligacao.acordou();
  anuncia();
  desenha();
}
function tique() {
  if (relogioParou()) return;
  tiqueEm = Date.now();
  if (minhaAcao && Date.now() - minhaAcaoEm >= NAO_CHEGOU) {   // não chegou: solta para tentar de novo
    minhaAcao = null; ui.erro = 'A jogada não chegou. Tente de novo.'; anuncia(); desenha();
  }
  processa();
}

function liga() {
  if (ligacao || !window.salaPublica) return;
  ligacao = window.salaPublica();
  if (!ligacao) return;
  if (ligacao.vigia) ligacao.vigia(() => { relogioParou(); return abaVale(); });
  ligacao.onPeers(({ peers }) => {
    if (relogioParou()) return;
    pares = Sala.filtraPares(peers, cod, meuId, donosDeId).map(Sala.desembrulha).map(p => p.P && !formaBoa(p.P) ? { ...p, P: null } : p);
    processa();
  });
  ligacao.onConnection(v => { ligado = v; processa(); });
}
const formas = new WeakMap();                                  // a mesma mesa não precisa ser conferida de novo a cada volta
function formaBoa(X) {
  if (!X || typeof X !== 'object') return false;
  if (!formas.has(X)) formas.set(X, formaCerta(X));
  return formas.get(X);
}
function anuncia() {
  if (!ligacao) return;
  if (!cod) { ligacao.presence({ j: null, id: null, nm: null, h: null, P: null, a: null, t: null, x: null, o: null, s: null, fora: null, f: null, mx: null, G: null, T: null }); return; }
  const p = presenca();
  dito = resumo(p);
  ligacao.presence(p);
}
// t = a qual entrada na sala esta mensagem pertence; x = a mesa mais nova que este aparelho já viu; o = o guardião que ele ouve à vista;
// s = está voltando; fora = saiu da tela; a = a jogada que quer fazer;
// f = quem ele dá por fora, e há quanto tempo; P = a mesa inteira, só de quem deve mandá-la (com mais de 6 participantes ela vai em G, com mais de 8 em T:
// veja Sala.embrulha); mx = até quantos participantes esta página entende
function presenca() {
  const E = euNaMesa();
  const R = oQueVejo();
  return { j: cod, id: meuId, nm: nome, h: souDono ? 1 : null, t: entrouEm, x: P ? Sala.chave(P) : null, o: Sala.ouve(E, R), s: voltando() ? 1 : null,
    fora: eDaVista() ? null : 1, a: minhaVoz(), f: Sala.contaSumidos(sumiuEm, R.agora), mx: MAX, ...(Sala.publica(E, R) ? Sala.embrulha(P, pares) : { P: null, G: null, T: null }) };
}
const resumo = p => JSON.stringify([p.x, p.o, p.s, p.fora, p.a, p.f, !!p.P, !!p.G, !!p.T, p.P && p.P.aviso ? [p.P.m, p.P.assentos] : 0, p.G && p.G.aviso8 ? [p.G.m, p.G.assentos] : 0]);
const foraDoAr = i => modo === 'rede' && !!P && !!P.assentos && sumiuEm.has(P.assentos[i]);
function anotaAusencias() {
  const prova = ligacao ? ligacao.prova() : 0;
  if (modo !== 'rede' || !P || !prova) { sumiuEm.clear(); return; }      // quem está sem internet é este aparelho
  if (voltando() || Date.now() - prova < 3000) return;
  const agora = Sala.sumidos(sumiuEm, P, meuId, naMesa(), Date.now());
  sumiuEm.clear();
  for (const [id, desde] of agora) sumiuEm.set(id, desde);
}
const ausentes = () => P && P.assentos ? P.assentos.map((id, i) => foraDoAr(i) && Date.now() - sumiuEm.get(id) >= AUSENTE ? i : -1).filter(i => i >= 0) : [];

// Troca a mesa daqui. Só quem está com ela troca, e nunca por uma que não saiu das regras.
function trocaP(N) {
  if (N !== P && N.S && guardo()) N = Sala.chama(N, vozes(), ctx);   // chegou a um número com ficha azul pedida: entra na mesma jogada
  if (N === P || !guardo()) { desenha(); return; }
  const antes = S;
  P = Sala.sobe(P, N);
  S = P.S;
  if (S !== antes) mudou(S && antes && antes.semente === S.semente ? antes : null);
  salva();
  if (modo !== 'rede') return;                                 // havia mesa mais nova guardada: esta aba parou
  anuncia();
  desenha();
}
// Fica com a mesa mais nova que ouviu (ou com a mesma, quando só mudou quem a guarda). Devolve false se este aparelho saiu da sala.
function adota(N) {
  const antes = S;
  const mesma = !!antes && !!N.S && JSON.stringify(antes) === JSON.stringify(N.S);
  P = mesma ? { ...N, S: antes } : N;
  idDono = P.h;
  S = P.S || null;
  // só vale a recusa desta entrada: a de antes de trocar o nome pode chegar atrasada
  if (P.recusas && P.recusas[meuId] && P.tentativas && P.tentativas[meuId] === entrouEm) {
    const motivo = P.recusas[meuId];
    const total = Sala.total(P), limite = Sala.limite(P);
    codDigitado = cod;
    saiDaRede(true);
    tela = 'rede';
    ui.erro = motivo === 'cheia' ? `Essa sala já está completa, com ${total} participantes.` : motivo === 'antiga' ? `Por enquanto essa sala só aceita ${limite} participantes: um dos celulares dela está com a página antiga do jogo. Quem criou a sala sabe qual é.` : motivo === 'tirado' ? 'Quem criou a sala tirou este celular da lista. Se foi engano, entre de novo com o código.' : `Já tem alguém com o nome ${nome} nessa sala. Escolha outro nome e entre de novo.`;
    ui.campoErro = motivo === 'nome' ? 'nome' : '';
    desenha();
    return false;
  }
  if (mesma) { if (minhaAcao && minhaAcao.g === P.g && minhaAcao.v === S.v) minhaAcao = { ...minhaAcao, m: P.m }; }      // a jogada em trânsito segue valendo
  else if (S) mudou(antes && antes.semente === S.semente ? antes : null);
  else { minhaAcao = null; pedido = null; rascunho = null; if (antes) { ui = uiNova(); desfazTabuleiro(); } }      // a mesa voltou para a sala de espera
  if (tela === 'sala' || tela === 'jogo') tela = S ? 'jogo' : 'sala';
  if (S && !mesma && ui.palco === 'ver') posicionaTabuleiro();
  salva();
  return modo === 'rede';
}
// Uma volta completa: ouve, decide o papel, trabalha se estiver com a mesa, conta aos outros o que mudou e redesenha se preciso.
function processa() {
  if (modo !== 'rede' || !cod || relogioParou() || !abaVale()) return;
  if (P && P.gente.length > 1 && !papel.sinc && ligacao && !ligacao.prova()) { papel = papelNovo(); papel.sinc = Date.now(); }      // a ligação caiu: a mesa pode seguir sem mim
  const E = Sala.passo(euNaMesa(), oQueVejo());
  papel = { sinc: E.sinc, semEm: E.semEm, guardaEm: E.guardaEm, passei: E.passei, atrasEm: E.atrasEm };
  if (E.P && E.P !== P && !adota(E.P)) return;
  anotaAusencias();
  const guardava = guardando;
  guardando = guardo();
  if (guardando) {
    // o relógio de quem pega a mesa na espera começa agora: quem estava sumindo ganha o tempo inteiro
    if (!guardava && !P.S && P.gente.some(g => g.fora)) trocaP({ ...P, gente: P.gente.map(g => g.fora ? { ...g, fora: Date.now() } : g) });
    const o = { id: meuId, nome, t: entrouEm, minha: minhaVoz(), pares: P.S ? naMesa() : pares, sumidos: (P.assentos || []).map(id => sumiuEm.get(id) || 0), agora: Date.now(), ligado: P.gente.length < 2 ? ligado : !!ligacao.prova() };
    const N = Sala.trabalha(P, o, ctx);
    if (N !== P) { trocaP(N); if (modo !== 'rede') return; }
  }
  if (resumo(presenca()) !== dito) anuncia();
  const cara = JSON.stringify([P && Sala.chave(P), papel.sinc > 0, guardo(), ligado, minhaAcao, !!pedido, [...sumiuEm.keys()], ausentes(), souDono && pares.map(p => [p.id, p.nm, p.fora]), Date.now() - entrouEm > 9000, Date.now() - entrouEm > 5000]);
  if (cara !== desenhado) { desenhado = cara; desenha(); }
}
// O que chega da rede só vai para a tela se tiver a forma esperada (números são números, textos são textos).
function formaCerta(X) {
  const int = v => Number.isInteger(v);
  const ints = v => Array.isArray(v) && v.length < 700 && v.every(int);
  if (!X || typeof X !== 'object' || ![X.g, X.m, X.r].every(x => int(x) && x >= 0) || typeof X.h !== 'string' || typeof X.gu !== 'string' || !Array.isArray(X.gente) || X.aviso || X.aviso8 || X.gente.length > MAX || !X.gente.every(g => g && typeof g.id === 'string' && typeof g.nome === 'string') || !int(X.maquinas) || !X.op || !TAM[X.op.tamanho]) return false;
  const E = X.S;
  if (!E) return true;
  if (!Array.isArray(X.assentos) || !Array.isArray(E.eq) || E.eq.length < MIN || E.eq.length > MAX || !E.eq.every(e => e && typeof e.nome === 'string')) return false;
  if (![E.v, E.casas, E.rod, E.med, E.vez, E.nivel, E.fichaDe].every(int) || !ints(E.pos) || !ints(E.fichas) || !ints(E.interroga) || E.pos.length !== E.eq.length || E.fichas.length !== E.eq.length) return false;
  if (!E.eq[E.med] || !E.eq[E.vez] || typeof E.fase !== 'string' || !Array.isArray(E.monte) || !Array.isArray(E.hist)) return false;
  if (E.carta && !(typeof E.carta.id === 'string' && ints(E.carta.abertas) && Array.isArray(E.carta.ordem) && E.carta.ordem.length === 20 && Array.isArray(E.carta.palpites))) return false;
  const passos = v => Array.isArray(v) && v.every(m => m && int(m.eq) && int(m.de) && int(m.para));
  if (E.carta && !E.carta.ordem.every(x => x && (int(x.d) ? x.d >= 0 && x.d < 18 : Object.prototype.hasOwnProperty.call(INSTRUCAO, x.i) && (x.n === undefined || int(x.n))))) return false;
  if (E.evento && !((E.evento.mov === undefined || passos(E.evento.mov)) && (E.evento.quem === undefined || int(E.evento.quem)))) return false;
  if ((E.ant && !(typeof E.ant.id === 'string' && int(E.ant.quem))) || (E.bonus && !int(E.bonus.de)) || (E.fim && !int(E.fim.quem)) || (E.palpite && !int(E.palpite.quem))) return false;
  if (!E.hist.every(x => x && int(x.q) && int(x.u) && int(x.m) && typeof x.c === 'string')) return false;
  if (E.res && !passos(E.res.mov)) return false;
  if (E.res && !(typeof E.res.id === 'string' && int(E.res.quem) && int(E.res.usadas) && ints(E.res.ganho) && ints(E.res.de) && ints(E.res.para) && Array.isArray(E.res.mov))) return false;
  return true;
}
const semCarta = () => modo === 'rede' && !!S && [S.carta, S.res, S.ant].some(x => x && !ctx.cartas[x.id]);

const enderecoBase = () => location.href.split('#')[0];
let hashMeu = '';
function marcaCodigo(c) {
  hashMeu = c;
  try { history.replaceState(history.state, '', enderecoBase() + (c ? '#' + c : '')); } catch { /* quadro sem histórico */ }
}
function saiDaRede(apaga) {
  cod = ''; P = null; S = null; souDono = false; idDono = ''; papel = papelNovo(); minhaAcao = null; pedido = null; rascunho = null; pares = [];
  donosDeId.clear(); sumiuEm.clear(); soAssistem.clear(); clearInterval(relogio); guardando = false; dito = ''; desenhado = '';
  anuncia();
  if (apaga) guarda.poe('rede', null);
  marcaCodigo('');
  modo = null;
}
// volta = o que estava guardado neste aparelho, quando ele retoma uma sala: a mesa guardada pode estar velha, e primeiro se escuta
function entraNaRede(c, dono, volta) {
  modo = 'rede'; cod = c; souDono = dono; minhaAcao = null; pedido = null; rascunho = null; pares = []; pilha = [];
  tomaAba();
  donosDeId.clear(); sumiuEm.clear();
  entrouEm = Date.now();
  idDono = dono ? meuId : volta && (volta.P ? volta.P.h : volta.idAnfitriao) || '';
  P = volta && volta.P ? volta.P : dono ? Sala.nova(c, meuId, nome, opcoesDaCfg()) : null;
  papel = papelNovo();
  if (volta && P) papel.sinc = Date.now();
  aVista = !document.hidden;
  tiqueEm = Date.now();
  guardando = false;
  S = P ? P.S : null;
  ui = uiNova();
  liga();
  salva();
  marcaCodigo(c);
  anuncia();
  clearInterval(relogio);
  relogio = setInterval(tique, 300);
  vai(S ? 'jogo' : 'sala');
  processa();
}
function voltaParaRede(r) {
  const dono = r.anfitriao === true;
  const X = r.P && typeof r.P === 'object' ? Sala.comGuarda(r.P) : null;
  let vale = !!X && formaCerta(X) && X.cod === r.cod && (X.h === meuId) === dono;
  if (vale && X.S) { const E = conserta(X.S); if (E) X.S = E; else vale = false; }
  if (dono && !vale) { guarda.poe('rede', null); vai('inicio'); return; }
  entraNaRede(r.cod, dono, { idAnfitriao: typeof r.idAnfitriao === 'string' ? r.idAnfitriao : '', P: vale ? X : null });
}

/* ---------- começar e terminar partidas ---------- */

const novaSemente = () => sorteiaHex(8);
const participantes = (nomes, tipo) => nomes.map((x, i) => ({ nome: x, cor: Arte.PEOES[i].cor, tipo: tipo(i) }));
function nomesDaMesa() {
  return Array.from({ length: cfg.n }, (_, i) => Sala.limpaNome(String(cfg.nomes[i] || '')) || EQUIPES[i]);
}
const chaveNome = x => M.normaliza(x) || x.trim().toLowerCase();
function nomeRepetido(nomes) {
  for (let i = 0; i < nomes.length; i++) if (nomes.findIndex(x => chaveNome(x) === chaveNome(nomes[i])) < i) return i;
  return -1;
}
const cartasQueEntram = (o = cfg) => M.cartasDoJogo(ctx, o.cats, o.virada).length;

function comeca(m, eq, opcoes) {
  const nova = M.nova({ eq, oral: m === 'mesa', tamanho: opcoes.tamanho, nivel: opcoes.nivel, cats: opcoes.cats, virada: opcoes.virada, semente: novaSemente(), vistas: vistas() }, ctx);
  modo = m; S = nova; op = opcoes; pilha = []; ui = uiNova();
  desfazTabuleiro();
  salva();
  vai('jogo');
}
function comecaMesa() {
  const nomes = nomesDaMesa();
  const i = nomeRepetido(nomes);
  if (i >= 0) { ui.erro = `Dois participantes com o nome ${nomes[i]}. Mude um deles.`; ui.campoErro = 'n' + i; desenha(); focaErro(); return; }
  comeca('mesa', participantes(nomes, () => 'gente'), opcoesDaCfg());
}
function comecaSolo() {
  const eu = nome || EQUIPES[0];
  const robos = R.NOMES.filter(x => chaveNome(x) !== chaveNome(eu)).slice(0, cfg.robos);
  comeca('solo', participantes([eu, ...robos], i => i ? 'maquina' : 'gente'), opcoesDaCfg());
}
function continua(m) {
  const g = guardada(m);
  if (!g) { guarda.poe(m, null); desenha(); return; }
  modo = m; S = g.S; pilha = g.pilha; op = g.op; ui = uiNova();
  desfazTabuleiro();
  vai('jogo');
}
function temOutra(m) { const g = guardada(m); return g && g.S.fase !== 'fim' ? g : null; }

/* ---------- desenhar ---------- */

function pinta(el, html) {
  if (el.__html === html) return false;
  el.innerHTML = html;
  el.__html = html;
  return true;
}
let cenaAntes = '';
let fundoAntes = '';
let naSalaAntes = 0;
function desenha() {
  document.body.dataset.tela = tela;
  document.body.dataset.fase = tela === 'jogo' && S ? S.fase : '';
  // a trava olha só a camada de cima: se a mesa anda por baixo de um diálogo aberto, os botões dele seguem valendo
  const fundo = tela + (tela === 'jogo' && S ? S.semente + '|' + andadas + '|' + (S.eq[meuAssento()] || {}).tipo : '');
  const cena = ui.dlg ? 'dialogo ' + ui.dlg.t : ui.palco ? 'palco ' + ui.palco : fundo;
  const nova = cena !== cenaAntes;
  if (nova) trava();
  if (nova || fundo !== fundoAntes) soltaResposta();
  const telas = { inicio: tInicio, mesa: tMesa, solo: tSolo, rede: tRede, foraDaRede: tForaDaRede, sala: tSala, outraAba: tOutraAba, jogo: tJogo, regras: tRegras };
  pinta($('#topo'), tela === 'jogo' && S && !semCarta() ? topoDoJogo() : '');
  fichaDesde = $('#topo [data-a=ficha]') ? fichaDesde || Date.now() : 0;
  // aviso que nasce ou some empurra a tela: o dedo que já vinha não pode cair em outro botão
  if (pinta($('#avisos'), avisos())) trava();
  const naSala = tela === 'sala' && P ? P.gente.length + (souDono && !mando() ? 100 : 0) : 0;
  if (naSala !== naSalaAntes && !nova) trava();                // alguém entrou ou saiu da lista, e os botões mudaram de altura
  naSalaAntes = naSala;
  if (pinta($('#tela'), telas[tela]())) devolveRascunho();
  pinta($('#camada'), dialogo());
  desenhaPalco();
  if (nova) {
    cenaAntes = cena;
    if (fundo !== fundoAntes && !ui.dlg) { if (window.scrollY > 4) rolouEm = Date.now(); try { scrollTo(0, 0); } catch { /* sem rolagem */ } }
    const foco = ui.dlg ? $('.folha') : ui.palco ? $('#palco-baixo') : $('#tela');
    if (foco && !foco.contains(document.activeElement)) foco.focus({ preventScroll: true });
  }
  fundoAntes = fundo;
  agendaMaquina();
  acende();
}
function vai(t) {
  if (t === 'regras') telaAntes = tela;
  if (t !== 'jogo') { ui.dlg = null; ui.palco = ''; }
  if (t === 'inicio') { ui = uiNova(); }
  tela = t;
  if (t !== 'inicio') guardaVolta();
  desenha();
  if (t === 'jogo' && !cfg.plano) aqueceCenario();
}
// as fotos do cenário baixam por trás do jogo, sem pressa, depois que a primeira tela da partida apareceu
function aqueceCenario() { setTimeout(() => { try { if (window.VistaFoto) window.VistaFoto.aquece(); } catch { /* sem cenário: o tabuleiro usa o 3D */ } }, 1200); }
const NIVEL_TXT = ['A máquina demora a descobrir e chuta errado com frequência.', 'A máquina descobre no meio da carta.', 'A máquina descobre cedo, mas dá branco em algumas cartas.'];

function tInicio() {
  const saves = [['mesa', 'Num celular só'], ['solo', 'Contra a máquina']].map(([m, t]) => ({ m, t, g: guardada(m) })).filter(x => x.g)
    .map(x => ({ q: x.g.quando || 0, a: 'continua', x: x.m, acabou: x.g.S.fase === 'fim', t: x.g.S.fase === 'fim' ? 'Ver o resultado da partida' : 'Continuar a partida', s: x.g.S.fase === 'fim' ? `${x.t}, vitória de ${esc(x.g.S.eq[x.g.S.fim.quem].nome)}` : `${x.t}, rodada ${x.g.S.rod}` }));
  const r = redeGuardada();
  if (r) saves.push({ q: r.quando || 0, a: 'volta-rede', x: '', t: 'Voltar para a partida', s: `Sala ${esc(r.cod)}` });
  saves.sort((a, b) => b.q - a.q);
  const botao = (s, prim) => `<button type="button" class="b ${prim ? 'prim' : 'claro'}" data-a="${s.a}" data-x="${s.x}">${s.t}<small>${s.s}</small></button>`;
  const abertas = saves.filter(s => !s.acabou);
  const principal = abertas.length ? 'claro' : 'prim';
  return `<section class="capa"><div class="capa-topo${window.PERFIL_CAPA ? ' com-foto' : ''}">${Arte.capa()}
  <div class="capa-titulo"><h1>${NOME.replace(' ', '<br>')}</h1><p>Quem descobre com menos dicas anda mais casas.</p></div></div>
  <div class="capa-acoes">
    ${abertas.map((s, i) => botao(s, i === 0)).join('')}
    <button type="button" class="b ${principal}" data-a="ir" data-x="mesa">Num celular só</button>
    <button type="button" class="b claro" data-a="ir" data-x="solo">Contra a máquina</button>
    <button type="button" class="b claro" data-a="ir" data-x="${CFG.rede ? 'rede' : 'foraDaRede'}">Cada um no seu celular</button>
    ${saves.filter(s => s.acabou).map(s => `<button type="button" class="b liso" data-a="${s.a}" data-x="${s.x}">${s.t}<small>${s.s}</small></button>`).join('')}
    <div class="dupla"><button type="button" class="b liso" data-a="ir" data-x="regras">Como jogar</button>${botaoSom('b liso')}</div>
  </div></section>`;
}
const botaoSom = classe => `<button type="button" class="${classe}" data-a="som" aria-pressed="${comSom}">${Arte.traco(comSom ? 'som' : 'mudo')}${comSom ? 'Som ligado' : 'Som desligado'}</button>`;
const topoSimples = (titulo, volta = 'inicio') => `<div class="barra"><button type="button" class="ic" data-a="ir" data-x="${volta}" aria-label="Voltar">${Arte.traco('volta')}</button><h1>${titulo}</h1></div>`;
const erroHTML = campo => ui.erro && ui.campoErro === campo ? `<p class="erro" id="erro-${campo}" role="alert">${esc(ui.erro)}</p>` : '';
function focaErro() { const e = document.getElementById('campo-' + ui.campoErro); if (e) e.focus(); }

function escolheTamanho(n, atual = cfg.tamanho) {
  return `<fieldset class="bloco"><legend>Tamanho da partida</legend><div class="tres">${Object.keys(TAM).map(t => {
    const [a, b] = DURACAO[t][n];
    return `<button type="button" class="op" data-a="tam" data-x="${t}" aria-pressed="${atual === t}"><b>${TAM[t]}</b><span>${M.TAMANHOS[t]} casas</span><span>${a} a ${b} rodadas</span></button>`;
  }).join('')}</div><p class="nota">Com ${n} participantes. Com pouco tempo, escolha a curta.</p></fieldset>`;
}
function escolheCartas(o = cfg) {
  const total = cartasQueEntram(o);
  return `<fieldset class="bloco"><legend>Cartas</legend><div class="cats">${M.CATEGORIAS.map(c => `<button type="button" class="cat cat-${c}" data-a="cat" data-x="${c}" aria-pressed="${o.cats.includes(c)}">${Arte.icone(c)}<b>${NOME_CAT[c]}</b></button>`).join('')}</div>
  <button type="button" class="liga" data-a="virada" role="switch" aria-checked="${o.virada}"><span><b>Cartas de Ano-Novo</b><small>Uma a cada quatro fala da virada do ano</small></span><i></i></button>
  <p class="nota">${total < M.MIN_CARTAS ? `<strong>Faltam cartas. Ligue mais uma categoria.</strong>` : `${total} cartas no baralho.`}</p></fieldset>`;
}
function tMesa() {
  const linhas = Array.from({ length: cfg.n }, (_, i) => `<li>${Arte.peao(i)}<input class="campo" id="campo-n${i}" data-i="n${i}" maxlength="14" placeholder="${EQUIPES[i]}" value="${esc(cfg.nomes[i] || '')}" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Nome do participante ${i + 1}, peão ${Arte.PEOES[i].nome}"${ui.campoErro === 'n' + i && ui.erro ? ` aria-invalid="true" aria-describedby="erro-n${i}"` : ''}></li>${erroHTML('n' + i)}`).join('');
  return topoSimples('Num celular só') + `<fieldset class="bloco"><legend>Quem joga</legend>
  <div class="passo"><button type="button" data-a="menos" aria-label="Tirar um participante"${cfg.n <= MIN ? ' disabled' : ''}>${Arte.traco('menos')}</button><b>${cfg.n} participantes</b><button type="button" data-a="mais" aria-label="Pôr mais um participante"${cfg.n >= MAX ? ' disabled' : ''}>${Arte.traco('mais')}</button></div>
  <ul class="nomes">${linhas}</ul>
  <p class="nota">Cada peão é uma pessoa ou uma equipe. Escrevam na ordem em que estão na roda. Sem nome escrito, vale o sugerido.</p></fieldset>
  ${escolheTamanho(cfg.n)}${escolheCartas()}
  <button type="button" class="b prim" data-a="comeca-mesa"${cartasQueEntram() < M.MIN_CARTAS ? ' disabled' : ''}>Começar a partida</button>`;
}
function tSolo() {
  return topoSimples('Contra a máquina') + `<fieldset class="bloco"><legend>Seu nome</legend><input class="campo" id="campo-nome" data-i="nome" maxlength="14" placeholder="${EQUIPES[0]}" value="${esc(nome)}" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Seu nome"><p class="nota">Sem nome escrito, vale o sugerido.</p></fieldset>
  <fieldset class="bloco"><legend>Adversários</legend><div class="cinco">${Array.from({ length: MAX - 1 }, (_, i) => i + 1).map(n => `<button type="button" class="op" data-a="robos" data-x="${n}" aria-pressed="${cfg.robos === n}"><b>${n}</b></button>`).join('')}</div></fieldset>
  <fieldset class="bloco"><legend>Dificuldade</legend><div class="tres">${R.NIVEIS.map((x, i) => `<button type="button" class="op" data-a="nivel" data-x="${i}" aria-pressed="${cfg.nivel === i}"><b>${x.nome}</b></button>`).join('')}</div><p class="nota">${NIVEL_TXT[cfg.nivel]} Ela não joga sabendo a resposta.</p></fieldset>
  ${escolheTamanho(cfg.robos + 1)}${escolheCartas()}
  <button type="button" class="b prim" data-a="comeca-solo"${cartasQueEntram() < M.MIN_CARTAS ? ' disabled' : ''}>Começar a partida</button>`;
}
function tForaDaRede() {
  return topoSimples('Cada um no seu celular') + `<div class="bloco solto"><p class="grande">Esta página não deixa um celular conversar com o outro.</p>
  <p>Para jogar cada um no seu, é preciso a versão publicada na internet.</p>
  ${CFG.enderecoPublico ? `<a class="b prim" href="${esc(CFG.enderecoPublico)}" target="_blank" rel="noopener">Abrir a versão da internet</a>` : ''}
  <p>Aqui dá para jogar com a família toda num celular só, em equipes, ou contra a máquina.</p>
  <button type="button" class="b ${CFG.enderecoPublico ? 'claro' : 'prim'}" data-a="ir" data-x="mesa">Num celular só</button><button type="button" class="b claro" data-a="ir" data-x="solo">Contra a máquina</button></div>`;
}
function tRede() {
  return topoSimples('Cada um no seu celular') + `${ui.erro && !ui.campoErro ? `<p class="erro" role="alert">${esc(ui.erro)}</p>` : ''}
  <fieldset class="bloco"><legend>Seu nome ou o da equipe</legend><input class="campo" id="campo-nome" data-i="nome" maxlength="14" placeholder="Como vão te chamar" value="${esc(nome)}" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Seu nome ou o da equipe">${erroHTML('nome')}</fieldset>
  <fieldset class="bloco"><legend>Entrar numa sala</legend><input class="campo codigo" id="campo-cod" data-i="cod" maxlength="4" placeholder="ABCD" value="${esc(codDigitado)}" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Código da sala, 4 letras">${erroHTML('cod')}
  <button type="button" class="b prim" data-a="entra">Entrar na sala</button></fieldset>
  <fieldset class="bloco"><legend>Ou criar uma sala</legend><p class="nota">Você pode sair do navegador por um momento: a partida segue nos outros celulares.</p><button type="button" class="b claro" data-a="cria">Criar uma sala</button></fieldset>`;
}
function tOutraAba() {
  return `<div class="bloco solto"><h1>O jogo está aberto em outra aba</h1><p>Só uma aba por celular joga. Esta parou, para a partida não se misturar.</p>
  <button type="button" class="b prim" data-a="usa-aqui">Usar nesta aba</button><button type="button" class="b liso" data-a="ir" data-x="inicio">Voltar ao início</button></div>`;
}
const quemCriou = () => P && P.gente[0] ? esc(P.gente[0].nome) : 'quem criou a sala';
function tSala() {
  const barra = `<div class="barra"><button type="button" class="ic" data-a="sair" aria-label="Sair da sala">${Arte.traco('volta')}</button><h1>Sala de espera</h1></div>`;
  if (!P) {
    const demora = Date.now() - entrouEm > 9000;
    return barra + `<div class="bloco solto"><p class="grande">Procurando a sala ${esc(cod)}.</p>${ligado ? '<p>Confira o código com quem criou.</p>' : ''}${demora && ligado ? '<button type="button" class="b claro" data-a="sair">Trocar o código</button>' : ''}</div>`;
  }
  const total = P.gente.length + P.maquinas;
  const dentro = P.gente.some(g => g.id === meuId);
  const limite = Sala.limite(P);
  const antigas = limite < MAX ? P.gente.filter(g => Sala.nivel(g) < MAX) : [];  // quem ainda está com uma página de antes, que só vai até 6 ou até 8
  const robos = Sala.nomesDeMaquina(P.gente.map(g => g.nome), P.maquinas);
  const sumiu = g => souDono && sumiuEm.has(g.id);              // só quem criou a sala sabe quem saiu
  const quem = `<ul class="sala-lista">${P.gente.map((g, i) => `<li${sumiu(g) ? ' class="fora"' : ''}>${Arte.peao(i)}<b>${esc(g.nome)}</b><span>${[i === 0 ? 'criou a sala' : '', g.id === meuId ? 'este celular' : '', sumiu(g) ? 'fora' : ''].filter(Boolean).join(', ')}</span>${mando() && i ? `<button type="button" class="tirar" data-a="tira" data-x="${esc(g.id)}" aria-label="Tirar ${esc(g.nome)} da sala">Tirar</button>` : ''}</li>`).join('')}${robos.map((x, i) => `<li>${Arte.peao(P.gente.length + i)}<b>${esc(x)}</b><span>máquina</span></li>`).join('')}</ul>`;
  const codigo = `<div class="codigo-grande"><span>Código da sala</span><b>${esc(cod)}</b><button type="button" class="b prim" data-a="convida">Mandar o convite</button></div>`;
  if (!souDono) {
    return barra + codigo + `<div class="bloco"><h2>Na sala</h2>${quem}<p class="nota">Tabuleiro ${TAM[P.op.tamanho].toLowerCase()}, ${M.TAMANHOS[P.op.tamanho]} casas.</p></div><p class="espera">${dentro ? `Esperando ${quemCriou()} começar.` : 'Entrando na sala.'}</p>`;
  }
  if (!mando()) return barra + codigo + `<div class="bloco"><h2>Na sala, ${total} de ${limite}</h2>${quem}</div><p class="espera">Voltando para a sala.</p>`;
  return barra + codigo + `<div class="bloco"><h2>Na sala, ${total} de ${limite}</h2>${quem}${antigas.length && total >= limite ? `<p class="nota"><strong>Para passar de ${limite}:</strong> a página do jogo está antiga no celular de ${lista(antigas.map(g => esc(g.nome)))}. Peça para recarregar a página.</p>` : ''}${P.gente.some(sumiu) ? '<p class="nota">O lugar de quem está fora fica guardado. Se a partida começar antes, a pessoa entra quando voltar.</p>' : ''}
  <div class="passo"><button type="button" data-a="sala-robo" data-x="-1" aria-label="Tirar uma máquina"${P.maquinas < 1 ? ' disabled' : ''}>${Arte.traco('menos')}</button><b>${P.maquinas} ${plural(P.maquinas, 'máquina', 'máquinas')}</b><button type="button" data-a="sala-robo" data-x="1" aria-label="Pôr uma máquina"${total >= limite ? ' disabled' : ''}>${Arte.traco('mais')}</button></div></div>
  ${escolheTamanho(Math.max(2, total), P.op.tamanho)}
  ${P.maquinas ? `<fieldset class="bloco"><legend>Dificuldade da máquina</legend><div class="tres">${R.NIVEIS.map((x, i) => `<button type="button" class="op" data-a="nivel" data-x="${i}" aria-pressed="${P.op.nivel === i}"><b>${x.nome}</b></button>`).join('')}</div></fieldset>` : ''}
  ${escolheCartas(P.op)}
  <button type="button" class="b prim" data-a="comeca-rede"${total < 2 || cartasQueEntram(P.op) < M.MIN_CARTAS ? ' disabled' : ''}>${total < 2 ? 'Esperando mais alguém entrar' : `Começar com ${total} participantes`}</button>`;
}

/* ---------- a tela da partida ---------- */

const nm = i => S.eq[i] ? esc(S.eq[i].nome) : '';
const cartaDe = id => ctx.cartas[id];
const faixa = (c, extra = '') => `<div class="faixa cat-${c.cat}">${Arte.icone(c.cat)}<b>${SOU[c.cat]}</b>${extra}</div>`;
const agindo = () => S.fase === 'palpiteFicha' || ((S.fase === 'julga') && S.palpite && S.palpite.ficha) ? S.fichaDe : S.vez;

function topoDoJogo() {
  const titulo = S.fase === 'fim' ? 'Fim da partida' : S.bonus ? 'Carta bônus' : `Rodada ${S.rod}`;
  const barra = `<div class="barra"><button type="button" class="ic" data-a="menu" aria-label="Menu">${Arte.traco('menu')}</button><div class="barra-meio"><b>${titulo}</b>${S.fase === 'fim' ? '' : `<span>Lê as dicas: ${nm(S.med)}</span>`}</div><button type="button" class="ic texto" data-a="palco">${Arte.traco('mapa')}Tabuleiro</button></div>`;
  if (S.fase === 'fim') return barra;
  const daVez = ['numero', 'escolha', 'perdeu', 'palpite', 'palpiteFicha', 'julga', 'bonusNumero', 'bonusJulga'].includes(S.fase) ? agindo() : -1;
  const n = S.eq.length;
  const cols = n < 5 ? n : n < 7 ? 3 : n < 9 ? 4 : 5;          // de 7 a 10: duas linhas mais baixas, de quatro ou de cinco
  return barra + `<ul class="placar${n > 6 ? ' muitos' : ''}${n > 8 ? ' dez' : ''}" style="--cols:${cols}" aria-label="Posições no tabuleiro de ${S.casas} casas">${S.eq.map((e, i) => `<li class="${i === daVez ? 'vez' : ''}${souDono && foraDoAr(i) ? ' fora' : ''}${S.fichas[i] ? ' comficha' : ''}">${Arte.peao(i)}<b><em>casa</em> ${S.pos[i]}</b>${S.fichas[i] ? `<i class="azul" aria-label="${S.fichas[i]} ${plural(S.fichas[i], 'ficha azul', 'fichas azuis')}">${S.fichas[i] > 1 ? S.fichas[i] : ''}</i>` : ''}<span${n > 6 && (n > 8 ? /\S{9}/ : /\S{13}/).test(e.nome) ? ' class="fino"' : ''}>${nm(i)}</span>${souDono && foraDoAr(i) ? '<small class="sumiu">fora</small>' : ''}</li>`).join('')}</ul>` + faixaDaFicha();
}

// A ficha azul de quem está com este aparelho, logo abaixo do placar. O lugar não muda durante a rodada inteira, e o botão vale a qualquer hora.
function faixaDaFicha() {
  const eu = assentoDeGente();
  if (modo === 'mesa' || eu < 0 || !(S.fichas[eu] > 0) || S.bonus || !S.carta || ['sorteio', 'fimRodada', 'fimBonus', 'fim'].includes(S.fase)) return '';
  const nota = t => `<p class="ficha-azul"><i class="azul" aria-hidden="true"></i><span>${t}</span></p>`;
  if (eu === S.med) return nota('Sua ficha azul fica guardada: quem faz a mediação não palpita.');
  if (pedido) return `<div class="ficha-azul pedida" role="status"><i class="azul" aria-hidden="true"></i><span><b>Pedido feito.</b> ${usadasDe(S) ? 'Seu palpite entra antes do próximo número.' : 'Seu palpite entra depois da primeira dica.'}</span><button type="button" data-a="ficha-nao">Desistir</button></div>`;
  if (S.fase === 'palpite' && S.vez === eu) return nota('Este palpite não gasta a sua ficha azul.');
  if (!possoPedir()) return nota('Sua ficha azul fica guardada para a próxima rodada.');
  return '<button type="button" class="b azulada ficha-azul" data-a="ficha"><i class="azul" aria-hidden="true"></i><span>Dar um palpite com a ficha azul</span></button>';
}

function avisos() {
  if (modo !== 'rede' || (tela !== 'sala' && tela !== 'jogo')) return '';
  let h = '';
  if (!ligado && Date.now() - entrouEm > 5000) h += navigator.onLine === false ? '<p class="aviso">Sem internet neste celular. Tentando ligar de novo.</p>'
    : `<p class="aviso">A ligação com a sala ainda não abriu.${Date.now() - entrouEm > 15000 ? ' Troque o Wi-Fi pelos dados do celular, ou o contrário.' : ' Tentando de novo.'}</p>`;
  if (tela !== 'jogo' || !S) return h;
  if (ui.erro) h += `<p class="aviso" role="alert">${esc(ui.erro)}</p>`;
  if (Sala.assento(P, meuId) < 0) h += `<p class="aviso">Esta partida já tinha começado. Dá para assistir${P.gente.some(g => Sala.mesmoNome(g.nome, nome)) ? `, e ${quemCriou()} pode te devolver o lugar` : P.assentos.includes(null) ? `, e ${quemCriou()} pode te dar o lugar de uma máquina` : ''}.</p>`;
  if (mando() && S.fase !== 'fim') {                           // só quem criou a sala sabe quem saiu
    const fora = ausentes().filter(i => S.eq[i].tipo === 'gente' || S.eq[i].piloto);
    if (fora.length) h += `<div class="aviso"><p>${nm(fora[0])} está fora.</p><button type="button" class="b prim" data-a="assume" data-x="${fora[0]}">A máquina assume o lugar de ${nm(fora[0])}</button></div>`;
    const outro = naMesa().find(p => p.id && !P.assentos.includes(p.id) && P.gente.some((g, i) => i > 0 && Sala.mesmoNome(g.nome, p.nm) && foraDoAr(i)));
    if (outro) h += `<div class="aviso"><p>Outro celular entrou com o nome ${esc(Sala.limpaNome(outro.nm))}. É a mesma pessoa?</p><button type="button" class="b prim" data-a="outro-aparelho" data-x="${esc(outro.id)}">Devolver o lugar de ${esc(Sala.limpaNome(outro.nm))}</button></div>`;
    const novo = !outro && chegouDepois();
    if (novo) h += `<div class="aviso"><p>${esc(novo.nome)} chegou com a partida andando.</p><button type="button" class="b prim" data-a="da-lugar" data-x="${esc(novo.id)}">Dar o lugar de ${nm(novo.i)}${S.eq[novo.i].tipo === 'maquina' && !S.eq[novo.i].era ? ' (máquina)' : ''}</button><button type="button" class="b liso" data-a="so-assiste" data-x="${esc(novo.id)}">Deixar só assistindo</button></div>`;
  }
  return h;
}

// Aparelho presente, sem lugar na mesa, e o assento que ele poderia ocupar: o de uma máquina ou o de quem está fora do ar há mais de 20 s.
function chegouDepois() {
  const i = Sala.lugarLivre(P, ausentes());
  if (i < 0) return null;
  const p = naMesa().find(q => !q.h && !P.assentos.includes(q.id) && !soAssistem.has(q.id) && Sala.daLugar(P, meuId, i, q.id, q.nm, ausentes(), q.mx) !== P);
  return p ? { id: p.id, nome: Sala.limpaNome(p.nm), i, mx: p.mx } : null;
}

// O que a última laranja trouxe: dica ou instrução.
const itemDe = n => S.carta.ordem[n - 1];
const INSTRUCAO = {
  perca: () => 'Perca a vez',
  avance: n => `Avance ${casas(n)}`,
  volte: n => `Volte ${casas(n)}`,
  ficha: () => 'Palpite a qualquer hora',
  outroAvanca: n => `Alguém avança ${casas(n)}`,
  outroVolta: n => `Alguém volta ${casas(n)}`,
};
const textoItem = (c, item) => item.d === undefined ? INSTRUCAO[item.i](item.n) : c.d[item.d][0];
function andouTxt(m) {
  return m.de === m.para ? `${nm(m.eq)}: sem sair da casa ${m.de}.` : `${nm(m.eq)}: da casa ${m.de} para a ${m.para}.`;
}
function cartaoAberto() {
  const c = cartaDe(S.carta.id);
  const n = S.carta.abertas[S.carta.abertas.length - 1];
  if (!n) return `<article class="cartao">${faixa(c)}<p class="dica">Carta nova. Nenhuma dica aberta ainda.</p></article>`;
  const item = itemDe(n);
  if (item.d !== undefined) return `<article class="cartao">${faixa(c, `<span>Dica ${n}</span>`)}<p class="dica">${esc(textoItem(c, item))}</p></article>`;
  const m = S.evento && S.evento.mov && S.evento.mov[0];
  // quem abriu este número: depois que a vez passa, já não é quem está na vez
  const passou = !S.bonus && ['numero', 'palpiteFicha'].includes(S.fase);
  const quem = S.bonus ? S.bonus.de : passou ? S.eq.findIndex((_, i) => i !== S.med && M.depoisDe(S, i) === S.vez) : S.vez;
  const texto = {
    perca: S.bonus ? 'O bônus acaba aqui.' : `Sem palpite agora. A vez de ${nm(quem)} termina aqui.`,
    avance: m ? andouTxt(m) : '', volte: m ? andouTxt(m) : '',
    ficha: `Uma ficha azul para ${nm(quem)}: um palpite extra, quando quiser.`,
    outroAvanca: m ? andouTxt(m) : passou ? '' : `A escolha é de ${nm(quem)}.`, outroVolta: m ? andouTxt(m) : passou ? '' : `A escolha é de ${nm(quem)}.`,
  }[item.i];
  return `<article class="cartao especial">${faixa(c, `<span>Número ${n}</span>`)}<div class="instrucao">${item.i === 'ficha' ? '<i class="azul grande" aria-hidden="true"></i>' : Arte.gomo}<div><h2>${INSTRUCAO[item.i](item.n)}</h2><p>${texto}</p></div></div></article>`;
}
function valor() {
  const n = usadasDe(S);
  const max = S.bonus ? 5 : 20;
  // Antes de abrir um número não há palpite: o que vale é o prêmio com mais um aberto.
  const falta = (['numero', 'perdeu', 'escolha'].includes(S.fase) || (S.fase === 'bonusNumero' && !n)) && n < max;
  const k = falta ? n + 1 : n;
  const premio = casas(S.bonus ? M.premioBonus(k) : 20 - k);
  return `<p class="valor"><span>${falta ? `Acertar com ${k} ${plural(k, 'número', 'números')}` : 'Acertar agora'} vale <b>${premio}</b></span><span class="quantos">${n} de ${max} abertos</span></p>`;
}
function ultimoLance() {
  const e = S.evento && S.evento.t === 'ficha' ? S.evento.antes : S.evento;
  if (!e) return '';
  let t = '';
  const de = `${e.ficha ? 'Ficha azul' : 'Palpite'} de ${nm(e.quem)}`;
  if (e.t === 'errou') t = e.texto ? `${de}: <q>${esc(e.texto)}</q>. Não é.` : `${de}: não foi desta vez.`;
  else if (e.t === 'passou') t = `${nm(e.quem)}: sem palpite.`;
  else if (e.t === 'perdeu') t = `${nm(e.quem)}: vez perdida.`;
  return t ? `<p class="lance">${t}</p>` : '';
}
function dicasAbertas(titulo = true) {
  const c = cartaDe(S.carta.id);
  const ab = S.carta.abertas.slice().reverse();
  if (!ab.length) return '';
  return `${titulo ? '<h2 class="sub">Dicas já abertas</h2>' : ''}<ol class="abertas">${ab.map(n => { const it = itemDe(n); return `<li class="${it.d === undefined ? 'inst' : ''}"><b>${n}</b><span>${esc(textoItem(c, it))}</span></li>`; }).join('')}</ol>`;
}
function ditos() {
  const p = S.carta.palpites.filter(x => !x.c).map(x => esc(x.t));
  return p.length ? `<p class="nota">Palpites que já erraram: ${lista([...new Set(p)])}.</p>` : '';
}
function pomar() {
  const c = S.carta;
  let h = '';
  for (let n = 1; n <= 20; n++) {
    if (!c.abertas.includes(n)) h += `<button type="button" class="fruta" data-a="numero" data-x="${n}" aria-label="Número ${n}">${Arte.laranja}<b>${n}</b></button>`;
    else { const esp = itemDe(n).d === undefined; h += `<span class="fruta colhida${esp ? ' esp' : ''}" aria-label="Número ${n}, já aberto">${esp ? Arte.gomo : Arte.soFolha}<b>${n}</b></span>`; }
  }
  return `<div class="pomar" role="group" aria-label="Laranjas numeradas de 1 a 20">${Arte.galhos}<div class="grade">${h}</div></div>`;
}

// A resposta coberta: só para quem conduz a rodada. Segurar mostra; soltar cobre. O botão ao lado mostra e esconde com um toque.
function respostaCoberta() {
  if (meuAssento() !== S.med) return '';
  const c = cartaDe(S.carta.id);
  if (modo === 'solo') return `<p class="resposta aberta"><span>A resposta, só para você</span><b>${esc(c.r)}</b></p>`;
  const aberta = ui.olho === c.id;
  return `<div class="resposta${aberta ? ' aberta' : ''}"><button type="button" class="segura" data-segura aria-label="${aberta ? 'Resposta: ' + esc(c.r) : 'Segure para ver a resposta'}">${aberta ? `<span>A resposta</span><b>${esc(c.r)}</b>` : '<b id="segredo">Segure para ver a resposta</b>'}</button><button type="button" class="olho" data-a="olho" aria-pressed="${aberta}">${Arte.traco(aberta ? 'olhoFechado' : 'olho')}${aberta ? 'Esconder' : 'Mostrar'}</button></div>`;
}
let segurando = false;
function mostraResposta() {
  const e = $('#segredo');
  if (!e || !S || !S.carta || meuAssento() !== S.med) return;
  segurando = true;
  e.textContent = cartaDe(S.carta.id).r;
  e.parentNode.classList.add('mostrando');
}
function soltaResposta() {
  if (!segurando) return;
  segurando = false;
  const e = $('#segredo');
  if (e) { e.textContent = 'Segure para ver a resposta'; e.parentNode.classList.remove('mostrando'); }
}

function pe() {                                                // rodapé da partida: reler dicas e desfazer
  const n = S.carta ? S.carta.abertas.length : 0;
  const b = [];
  if (n) b.push(`<button type="button" class="b liso" data-a="dicas">${Arte.traco('lista')}Dicas já abertas (${n})</button>`);
  if (modo === 'mesa' && pilha.length) b.push(`<button type="button" class="b liso" data-a="desfaz">${Arte.traco('desfaz')}Desfazer</button>`);
  return b.length ? `<div class="pe">${b.join('')}</div>` : '';
}
// Aviso de que a jogada é de outro. Quando é da máquina, contra a máquina ou no celular de quem criou a sala, tocar nele apressa.
// Um convidado que está com a mesa não ganha esse botão: ele nem precisa saber que está com ela.
// Não oferece apressar quando quem está decidindo é outra pessoa: na vez dela, ou com ficha azul na mão antes da máquina escolher.
const outraPessoaDecide = () => modo === 'rede' && S.fase === 'numero' && (S.eq[S.vez].tipo === 'gente' || M.donosDeFicha(S).some(i => i !== meuAssento() && S.eq[i].tipo === 'gente'));
const podeApressar = () => !!S && (modo === 'solo' || mando()) && !outraPessoaDecide() && !!R.pensa(S, ctx);
function espera(texto) {
  if (voltando()) return '<p class="espera">Voltando para a partida.</p>';
  if (podeApressar()) return `<button type="button" class="espera" data-a="ja">${texto}<small>Toque aqui para apressar</small></button>`;
  return `<p class="espera">${texto}</p>`;
}
const enviando = '<p class="espera">Enviando a jogada.</p>';

function formPalpite(c, rotulo, passar) {
  const ano = c.cat === 'ano';
  return `<form class="palpite" data-f="palpite" autocomplete="off"><label for="palpite">${rotulo}</label><input class="campo" id="palpite" name="palpite" maxlength="${M.MAX_TEXTO}" ${ano ? 'inputmode="numeric" placeholder="Um ano, com 4 números"' : 'placeholder="Escreva aqui"'} autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-describedby="erro-palpite"><p class="erro" id="erro-palpite" role="alert" hidden></p><button type="submit" class="b prim">Dar o palpite</button></form>${passar}`;
}
const julgarOral = (erro = 'Errou ou passou') => `<div class="acoes julgar"><button type="button" class="b claro" data-a="julgar" data-x="0">${erro}</button><button type="button" class="b prim" data-a="julgar" data-x="1">Acertou</button></div>`;

function tJogo() {
  if (!S) return `<div class="bloco solto"><p class="grande">Carregando a partida.</p></div>`;
  if (semCarta()) return `<div class="bloco solto"><p class="grande">Este celular está com uma versão diferente do jogo.</p><p>Feche a página, abra o convite de novo e ela se acerta.</p><button type="button" class="b prim" data-a="recarrega">Recarregar</button></div>`;
  switch (S.fase) {
    case 'sorteio': return fSorteio();
    case 'numero': return fNumero();
    case 'escolha': return fEscolha();
    case 'perdeu': return fPerdeu();
    case 'palpite': case 'palpiteFicha': return fPalpite();
    case 'julga': case 'bonusJulga': return fJulga();
    case 'bonusNumero': return fBonus();
    case 'fimRodada': case 'fimBonus': return fFimRodada();
    case 'fim': return fFim();
  }
  return '';
}

function fSorteio() {
  const eu = meuAssento();
  const ant = S.ant ? `<p class="nota">A carta anterior era <b>${esc(cartaDe(S.ant.id).r)}</b>${S.ant.quem >= 0 ? `, acerto de ${nm(S.ant.quem)}` : ''}.</p>` : '';
  const monte = `<div class="monte" aria-hidden="true"><svg viewBox="0 0 200 150">${'<rect x="46" y="22" width="108" height="118" rx="12" fill="#ffffff" transform="rotate(-9 100 80)"/><rect x="46" y="22" width="108" height="118" rx="12" fill="#cfe3e4" transform="rotate(5 100 80)"/><rect x="46" y="18" width="108" height="118" rx="12" fill="#ff8a1f"/>'}<g transform="translate(100 78)"><circle r="34" fill="#fff3e0"/>${[0, 1, 2, 3, 4].map(i => `<g transform="rotate(${i * 72}) translate(0 -19)"><circle r="9" fill="${['#ff8fa3', '#6fd08c', '#ffc94a', '#7db8ff', '#c3a6ff'][i]}"/></g>`).join('')}</g></svg></div>`;
  if (modo === 'mesa') {
    return `<section class="centro">${monte}<h1>Passe o celular para ${nm(S.med)}</h1><p>Nesta rodada, quem está com ele sorteia a carta, lê as dicas e só mostra a tela no fim. O primeiro número é de ${nm(S.vez)}.</p>${ant}</section>
    <div class="acoes"><button type="button" class="b prim" data-a="sortear">Sortear a carta</button></div>${pe()}`;
  }
  if (eu === S.med && posso('sortear')) {
    return `<section class="centro">${monte}<h1>A carta é sua</h1><p>Nesta rodada você faz a mediação e vê a resposta. ${modo === 'rede' ? 'Leia cada dica em voz alta. ' : ''}O primeiro número é de ${nm(S.vez)}.</p>${ant}</section>
    <div class="acoes">${minhaAcao ? enviando : '<button type="button" class="b prim" data-a="sortear">Sortear a carta</button>'}</div>`;
  }
  return `<section class="centro">${monte}<h1>Mediação de ${nm(S.med)}</h1><p>Quem faz a mediação sorteia a carta e lê as dicas. ${eu === S.vez ? 'O primeiro número é seu.' : `O primeiro número é de ${nm(S.vez)}.`}</p>${ant}</section><div class="acoes">${espera(`Falta ${nm(S.med)} sortear a carta.`)}</div>`;
}

function fNumero() {
  const eu = meuAssento();
  const c = cartaDe(S.carta.id);
  const meu = posso('numero');
  const primeira = !S.carta.abertas.length;
  const fichas = M.donosDeFicha(S);
  if (meu) {
    const titulo = modo === 'mesa' ? `Vez de ${nm(S.vez)}` : 'Sua vez';
    const guia = modo === 'mesa' ? (primeira ? `Leia em voz alta: <b>${SOU[c.cat].toLowerCase()}</b>. O primeiro número é de ${nm(S.vez)}.` : 'Pergunte o número e colha a laranja.') : 'Colha uma laranja para abrir a dica.';
    const usar = modo === 'mesa' && fichas.length ? `<div class="fichas${fichas.length > 3 ? ' muitos' : ''}"><span>Ficha azul, antes deste número:</span>${fichas.map(i => `<button type="button" class="b azulada" data-a="ficha" data-x="${i}">Palpite de ${nm(i)}</button>`).join('')}</div>` : '';
    return faixa(c) + ultimoLance() + `<div class="chamada"><h1>${titulo}</h1><p>${guia}</p></div>${valor()}${minhaAcao ? enviando : usar + pomar()}${respostaCoberta()}${pe()}`;
  }
  return ultimoLance() + cartaoAberto() + valor()
    + `<div class="acoes">${espera(`Vez de ${nm(S.vez)} escolher um número.`)}</div>${respostaCoberta()}${ditos()}${anteriores()}`;
}
// dicas abertas antes da que está no cartão grande
function anteriores() {
  if (!S.carta || S.carta.abertas.length < 2 || modo === 'mesa') return '';
  const c = cartaDe(S.carta.id);
  return `<h2 class="sub">Dicas anteriores</h2><ol class="abertas">${S.carta.abertas.slice(0, -1).reverse().map(n => { const it = itemDe(n); return `<li class="${it.d === undefined ? 'inst' : ''}"><b>${n}</b><span>${esc(textoItem(c, it))}</span></li>`; }).join('')}</ol>`;
}

function fEscolha() {
  const item = itemDe(S.carta.abertas[S.carta.abertas.length - 1]);
  const avanca = item.i === 'outroAvanca';
  if (!posso('escolher')) return cartaoAberto() + `<div class="acoes">${espera(`Vez de ${nm(S.vez)} escolher quem ${avanca ? 'avança' : 'volta'}.`)}</div>${respostaCoberta()}`;
  if (minhaAcao) return cartaoAberto() + enviando;
  return cartaoAberto() + `<div class="chamada"><h1>${modo === 'mesa' ? `Escolha de ${nm(S.vez)}:` : 'Escolha'} quem ${avanca ? 'avança' : 'volta'} ${casas(item.n)}${modo === 'mesa' ? '?' : ''}</h1></div>
  <div class="alvos${S.eq.length > 6 ? ' muitos' : ''}">${S.eq.map((e, i) => i === S.vez ? '' : `<button type="button" class="b claro" data-a="escolher" data-x="${i}">${Arte.peao(i)}<span>${nm(i)}</span><small>casa ${S.pos[i]}</small></button>`).join('')}</div>${respostaCoberta()}${pe()}`;
}
function fPerdeu() {
  return cartaoAberto() + (posso('ok') ? `<div class="acoes">${minhaAcao ? enviando : '<button type="button" class="b prim" data-a="ok">Passar a vez</button>'}</div>` : `<div class="acoes">${espera(`Vez perdida de ${nm(S.vez)}.`)}</div>`) + valor() + respostaCoberta() + pe();
}

function fPalpite() {
  const ficha = S.fase === 'palpiteFicha';
  const quem = ficha ? S.fichaDe : S.vez;
  const c = cartaDe(S.carta.id);
  const aviso = ficha ? ultimoLance() + `<p class="lance azul-txt">Ficha azul de ${nm(quem)}.</p>` : '';
  if (modo === 'mesa') {
    return aviso + cartaoAberto() + `<div class="chamada"><h1>Palpite de ${nm(quem)}</h1></div>${julgarOral()}${valor()}${respostaCoberta()}${pe()}`;
  }
  if (posso('palpite')) {
    return aviso + cartaoAberto() + (minhaAcao ? enviando : formPalpite(c, 'Seu palpite', '<button type="button" class="b liso" data-a="passar">Passar sem palpite</button>')) + valor() + ditos() + anteriores();
  }
  return aviso + cartaoAberto() + valor() + `<div class="acoes">${espera(`Vez de ${nm(quem)} dar um palpite.`)}</div>` + respostaCoberta() + ditos() + anteriores();
}

function fJulga() {
  const p = S.palpite;
  const c = cartaDe(S.carta.id);
  const frase = `<div class="cartao dito">${faixa(c)}<p class="dica"><small>Palpite de ${nm(p.quem)}</small>${esc(p.texto)}</p></div>`;
  if (!posso('julgar')) return frase + `<div class="acoes">${espera(`Falta ${nm(S.med)} conferir com a resposta.`)}</div>` + valor() + anteriores();
  return frase + `<p class="resposta aberta"><span>A resposta é</span><b>${esc(c.r)}</b></p><div class="chamada"><p>É a mesma coisa?</p></div>${minhaAcao ? enviando : '<div class="acoes julgar"><button type="button" class="b claro" data-a="julgar" data-x="0">Está errado</button><button type="button" class="b claro" data-a="julgar" data-x="1">Aceitar</button></div>'}${valor()}`;
}

function fBonus() {
  const de = S.bonus.de;
  const n = usadasDe(S);
  const c = cartaDe(S.carta.id);
  const cheio = n >= M.MAX_BONUS;
  const eu = meuAssento();
  if (modo === 'mesa') {
    return (n ? cartaoAberto() : faixa(c)) + `<div class="chamada"><h1>Bônus de ${nm(de)}</h1><p>${n ? (cheio ? 'Acabaram os números. Um palpite, ou nada.' : 'Um palpite só, ou mais um número.') : `Leia em voz alta: <b>${SOU[c.cat].toLowerCase()}</b>. Até 5 números e um palpite só.`}</p></div>
    ${n ? julgarOral('Errou ou desistiu') : ''}${valor()}${cheio ? '' : pomar()}${respostaCoberta()}${pe()}`;
  }
  if (posso('numero') || posso('palpite') || (eu === de && posso('desistir'))) {
    if (minhaAcao) return (n ? cartaoAberto() : faixa(c)) + enviando;
    return (n ? cartaoAberto() : faixa(c)) + `<div class="chamada"><h1>Seu bônus</h1><p>${n ? (cheio ? 'Acabaram os números. Dê seu palpite ou desista.' : 'Você tem um palpite só. Arrisque agora ou colha mais uma.') : 'Abra até 5 números e dê um palpite só. Quanto antes, mais casas.'}</p></div>
    ${valor()}${n ? formPalpite(c, 'Seu único palpite', cheio ? '<button type="button" class="b liso" data-a="desistir">Desistir do bônus</button>' : '') : ''}${cheio ? '' : pomar()}${anteriores()}${n && !cheio ? '<button type="button" class="b liso" data-a="desistir">Desistir do bônus</button>' : ''}`;
  }
  return (n ? cartaoAberto() : faixa(c)) + `<div class="chamada"><h1>Bônus de ${nm(de)}</h1><p>Quem acerta e para numa casa com interrogação joga uma carta extra.</p></div>${valor()}<div class="acoes">${espera(`Vez de ${nm(de)} no bônus.`)}</div>${respostaCoberta()}${anteriores()}`;
}

function contaDosPontos(r) {
  const linhas = r.mov.map(m => `<li>${Arte.peao(m.eq)}<span><b>${nm(m.eq)}</b><small>${r.tipo === 'rodada' && m.eq === r.med ? 'mediação, ' : ''}da casa ${m.de} para a ${m.para}${m.para === S.casas ? ', a última' : ''}</small></span><strong>+${r.ganho[m.eq]}</strong></li>`).join('');
  return linhas ? `<ul class="conta">${linhas}</ul>` : '';
}
function fFimRodada() {
  const r = S.res;
  const c = cartaDe(r.id);
  let titulo;
  let texto;
  if (r.tipo === 'bonus') {
    titulo = `Bônus de ${nm(r.quem)}: ${{ acertou: 'certo', errou: 'errado', desistiu: 'desistência', perca: 'Perca a vez' }[r.motivo] || ''}`;
    texto = r.certo ? `Com ${r.usadas} ${plural(r.usadas, 'número aberto', 'números abertos')}, o bônus vale ${casas(r.ganho[r.quem])}.` : 'Ninguém anda nesta carta.';
  } else if (r.quem >= 0) {
    titulo = `Acerto de ${nm(r.quem)}${r.ficha ? ' com a ficha azul' : ''}`;
    texto = r.usadas === 20 ? `Com os 20 números abertos, as 20 casas vão para ${nm(r.med)}, na mediação.` : `Com ${r.usadas} ${plural(r.usadas, 'número aberto', 'números abertos')}: ${r.ganho[r.quem]} para ${nm(r.quem)} e ${r.usadas} para ${nm(r.med)}, na mediação.`;
  } else { titulo = 'Ninguém acertou'; texto = `Os 20 números foram abertos: 20 casas para ${nm(r.med)}, na mediação.`; }
  return `<section class="revela cat-${c.cat}">${Arte.icone(c.cat)}<p>A resposta era</p><h1>${esc(c.r)}</h1></section>
  <div class="resultado"><h2>${titulo}</h2><p>${texto}</p>${contaDosPontos(r)}${r.bonus ? `<p class="premio">Casa com interrogação: carta bônus para ${nm(r.quem)}.</p>` : ''}</div>
  <div class="acoes"><button type="button" class="b prim" data-a="ver-andar">${r.mov.length ? 'Ver os peões andando' : 'Ver o tabuleiro'}</button></div>
  <div class="pe"><button type="button" class="b liso" data-a="dicas">${Arte.traco('lista')}Ler a carta inteira</button>${modo === 'mesa' && pilha.length ? `<button type="button" class="b liso" data-a="desfaz">${Arte.traco('desfaz')}Desfazer</button>` : ''}</div>`;
}
const rotuloSeguir = () => S.fim ? 'Ver o resultado' : S.res && S.res.tipo === 'rodada' && S.res.bonus ? 'Abrir a carta bônus' : 'Próxima rodada';

function fFim() {
  const linhas = M.placar(S);
  const q = M.curiosidades(S);
  const v = S.fim.quem;
  const r = S.res;
  const itens = [];
  if (r && r.tipo === 'instrucao') itens.push(`A chegada veio numa instrução, na carta <b>${esc(cartaDe(r.id).r)}</b>.`);
  if (q.rapida) itens.push(`Carta mais rápida: <b>${esc((cartaDe(q.rapida.c) || { r: '' }).r)}</b>, com ${q.rapida.u} ${plural(q.rapida.u, 'número aberto', 'números abertos')}, acerto de ${nm(q.rapida.q)}.`);
  if (q.acertos) itens.push(`Mais acertos: <b>${lista(q.acertos.quem.map(nm))}</b>, com ${q.acertos.valor}.`);
  if (q.mediador) itens.push(`Melhor mediação: <b>${lista(q.mediador.quem.map(nm))}</b>, com ${q.mediador.valor} ${plural(q.mediador.valor, 'ponto', 'pontos')}.`);
  const media = Math.round(q.media);
  if (media) itens.push(`Em média, a mesa acertou com ${media} ${plural(media, 'número aberto', 'números abertos')}.`);
  if (q.bonus) itens.push(`Cartas bônus acertadas: ${q.bonus}.`);
  const manda = modo !== 'rede' || mando();
  return `<section class="capa final"><div class="capa-topo">${Arte.cartaz(true)}<div class="capa-titulo">${Arte.peao(v, 'campeao')}<h1>Vitória de<br>${nm(v)}!</h1><p>${S.rod} ${plural(S.rod, 'rodada', 'rodadas')} até a casa ${S.casas}.</p></div></div></section>
  <ol class="classifica">${linhas.map(l => `<li><i>${l.lugar}</i>${Arte.peao(l.eq)}<b>${esc(l.nome)}</b><span>casa ${l.pos}</span></li>`).join('')}</ol>
  <div class="curiosos"><h2>Números da partida</h2><ul>${itens.map(t => `<li>${t}</li>`).join('')}</ul></div>
  <div class="acoes solta">${manda ? `<button type="button" class="b prim" data-a="denovo">Jogar de novo com ${modo === 'solo' ? 'os mesmos adversários' : 'as mesmas equipes'}</button>` : `<p class="espera">${souDono ? 'Voltando para a partida.' : `Esperando ${quemCriou()} começar outra partida.`}</p>`}
  ${mando() ? '<button type="button" class="b claro" data-a="volta-sala">Voltar para a sala de espera</button>' : ''}<button type="button" class="b claro" data-a="palco">Ver o tabuleiro</button><button type="button" class="b liso" data-a="fecha-partida">Voltar ao início</button>${modo === 'mesa' && pilha.length ? '<button type="button" class="b liso" data-a="desfaz">Foi engano: desfazer a última ação</button>' : ''}</div>`;
}

function tRegras() {
  return `<div class="barra"><button type="button" class="ic" data-a="fecha-regras" aria-label="Voltar">${Arte.traco('volta')}</button><h1>Como jogar</h1></div>
  <article class="regras">
  <h2>A ideia</h2><p>Cada carta esconde uma pessoa, um lugar, uma coisa, um ano ou algo digital. Descubra a resposta pelas dicas. Quanto menos dicas abertas, mais casas o seu peão anda. Ganha quem chegar primeiro à última casa. Jogam de ${MIN} a ${MAX} participantes: pessoas ou equipes.</p>
  <h2>Uma rodada</h2><ol>
  <li>Uma pessoa fica na mediação: sorteia a carta, diz a categoria e lê as dicas. A cada rodada, a mediação passa para o próximo.</li>
  <li>Quem está na vez escolhe um número de 1 a 20 e ouve a dica.</li>
  <li>Depois pode dar <b>um</b> palpite, ou passar. Errar não custa nada. A vez passa para o próximo.</li>
  <li>Acertou, a rodada acaba. São 20 casas por carta: quem estava na mediação anda uma para cada número aberto, e quem acertou anda o resto. Com 7 números abertos, 7 para a mediação e 13 para quem acertou.</li>
  <li>Se abrirem os 20 números e ninguém acertar, a mediação anda 20.</li></ol>
  <h2>Duas surpresas por carta</h2><p>Dois dos 20 números não são dicas, e só se descobre abrindo. Eles também contam como número aberto.</p><ul>
  <li><b>Perca a vez.</b> Sem palpite agora.</li>
  <li><b>Avance</b> ou <b>volte</b> de 1 a 5 casas. O palpite continua valendo.</li>
  <li><b>Alguém avança</b> ou <b>alguém volta.</b> Quem abriu escolhe outro participante.</li>
  <li><b>Palpite a qualquer hora.</b> Ganha uma ficha azul: um palpite extra, em qualquer momento da rodada. Peça quando quiser, e o palpite entra antes do próximo número, seu ou de outra pessoa. Usou, certo ou errado, a ficha volta para a caixa. Só existem 5, e quem está na mediação não usa.</li></ul>
  <h2>O que entra em cada categoria</h2><ul>
  <li><b>Pessoa.</b> Gente, personagem, dupla, banda, equipe e profissão.</li>
  <li><b>Lugar.</b> Onde dá para estar ou ir, de verdade ou numa história.</li>
  <li><b>Coisa.</b> Objeto, comida, bicho, planta, gesto, brincadeira, música, programa, evento e marca.</li>
  <li><b>Ano.</b> Um ano só.</li>
  <li><b>Digital.</b> O que vive na tela: aplicativo, mensagem, jogo eletrônico e meme.</li></ul>
  <h2>Casas com interrogação</h2><p>Quem acertou a carta e parou exatamente numa delas ganha uma carta bônus: abre até 5 números e dá um palpite só. Acertar com 1, 2, 3, 4 ou 5 números vale 10, 8, 6, 4 ou 2 casas. Se sair Perca a vez, o bônus acaba.</p>
  <h2>Os três jeitos</h2><ul>
  <li><b>Num celular só.</b> O celular fica com quem está na mediação, que toca em Acertou ou Errou. A resposta fica coberta: segure o botão para ver. Errou o toque? Use Desfazer.</li>
  <li><b>Contra a máquina.</b> Você escreve os palpites. A máquina também só vai pelas dicas.</li>
  <li><b>Cada um no seu celular.</b> Uma pessoa cria a sala e manda o código. Cada um só mexe na própria vez.${CFG.rede ? '' : ' Esse jeito só funciona na versão da internet.'}</li></ul>
  <p>Ao escrever, acento, maiúscula e um errinho de digitação não atrapalham. Ano tem de ser exato.</p>
  <p class="miudo">Edição caseira e não oficial, feita para jogar em família, sem fins comerciais. Perfil é um jogo da Grow; as cartas daqui são novas. O lago, as ruas e os prédios do tabuleiro seguem o mapa do OpenStreetMap (© colaboradores do OpenStreetMap, licença ODbL); o Cristo e o pórtico foram postos ali para o jogo. Foto da capa: Lago Municipal de Laranjeiras do Sul, por <a href="https://commons.wikimedia.org/wiki/File:LagoLarajeirasDoSulPR.jpg" target="_blank" rel="noopener">SamirNosteb, no Wikimedia Commons</a>, 2012, licença <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.pt_BR" target="_blank" rel="noopener">CC BY-SA 3.0</a>, recortada.</p></article>`;
}

/* ---------- menu, dicas e confirmações ---------- */

function dialogo() {
  const d = ui.dlg;
  if (!d) return '';
  const folha = (titulo, corpo) => `<div class="veu" data-a="fecha-fora"><div class="folha" role="dialog" aria-modal="true" aria-labelledby="folha-t" tabindex="-1"><h2 id="folha-t">${titulo}</h2>${corpo}</div></div>`;
  if (d.t === 'menu') {
    return folha('Menu', `${modo === 'rede' && cod ? `<p class="nota">Sala ${esc(cod)}.</p>` : ''}
    <button type="button" class="b prim" data-a="fecha">Voltar ao jogo</button>
    ${modo === 'mesa' && pilha.length ? '<button type="button" class="b claro" data-a="desfaz">Desfazer a última ação</button>' : ''}
    <button type="button" class="b claro" data-a="ir" data-x="regras">Como jogar</button>
    ${botaoSom('b claro')}
    <button type="button" class="b claro" data-a="plano">${cfg.plano ? 'Tabuleiro plano. Trocar para 3D' : 'Tabuleiro em 3D. Trocar para plano'}</button>
    ${mando() && S ? '<button type="button" class="b claro" data-a="volta-sala">Voltar para a sala de espera</button>' : ''}
    <button type="button" class="b claro" data-a="sair">Sair da partida</button>`);
  }
  if (d.t === 'dicas') {
    const c = cartaDe(S.carta.id);
    const acabou = S.fase === 'fimRodada' || S.fase === 'fimBonus';
    if (!acabou) return folha('Dicas já abertas', `<div class="rola">${dicasAbertas(false)}${ditos()}</div><button type="button" class="b prim" data-a="fecha">Fechar</button>`);
    const resto = S.carta.ordem.map((it, k) => ({ it, n: k + 1 })).filter(x => !S.carta.abertas.includes(x.n));
    return folha(esc(c.r), `<div class="rola">${dicasAbertas()}${resto.length ? `<h2 class="sub">As que ficaram no pé</h2><ol class="abertas">${resto.map(({ it, n }) => `<li class="${it.d === undefined ? 'inst' : ''}"><b>${n}</b><span>${esc(textoItem(c, it))}</span></li>`).join('')}</ol>` : ''}</div><button type="button" class="b prim" data-a="fecha">Fechar</button>`);
  }
  return folha(esc(d.titulo), `<p>${esc(d.texto)}</p><button type="button" class="b prim" data-a="fecha">${esc(d.nao)}</button><button type="button" class="b claro" data-a="confirma">${esc(d.sim)}</button>`);
}
// confirmação dentro da página: o botão principal é sempre o que não perde nada
function pergunta(titulo, texto, nao, sim, faz) { ui.dlg = { t: 'pergunta', titulo, texto, nao, sim, faz }; desenha(); }

const SEM_GUARDA = 'Este navegador não guarda a partida. Ela só continua enquanto esta página estiver aberta: não feche a página.';
function pedeParaSair() {
  if (tela === 'sala') {
    if (souDono && P && P.gente.length > 1) pergunta('Sair da sala?', `Quem já entrou continua nela, e só você pode começar a partida. ${guardou ? 'Para voltar, toque em Voltar para a partida na tela inicial.' : SEM_GUARDA}`, 'Ficar na sala', 'Sair', sai);
    else sai();
    return;
  }
  if (!S || S.fase === 'fim') { sai(); return; }
  if (modo === 'rede' && souDono) pergunta('Sair da partida?', `${P.gente.length > 1 ? 'A partida continua sem você.' : 'Só há você e as máquinas: a partida espera por você.'} ${guardou ? 'Para voltar, toque em Voltar para a partida na tela inicial.' : SEM_GUARDA}`, 'Continuar jogando', 'Sair', sai);
  else if (modo === 'rede') pergunta('Sair da partida?', 'Os outros continuam. Para voltar ao seu lugar, toque em Voltar para a partida na tela inicial.', 'Continuar jogando', 'Sair', sai);
  else pergunta('Sair da partida?', guardou ? 'Ela fica guardada em Continuar a partida, na tela inicial.' : SEM_GUARDA, 'Continuar jogando', guardou ? 'Sair e guardar' : 'Ir para o início', sai);
}
function sai() {
  desfazTabuleiro();
  if (modo === 'rede') {
    const acabou = tela === 'sala' ? !souDono || !P : !!S && S.fase === 'fim';
    saiDaRede(acabou);
  } else salva();
  modo = null; S = null; pilha = []; op = null;
  vai('inicio');
}

/* ---------- tabuleiro ---------- */

let T = null;                                                  // instância do módulo tabuleiro.js
let tDe = '';
let tFalhou = false;
window.PERFIL_TABULEIRO_FALHOU = () => { tFalhou = true; desfazTabuleiro(); desenhaPalco(); };
const semQuebrar = f => { try { return f(); } catch { tFalhou = true; T = null; return null; } };
function desfazTabuleiro() {
  if (T) { const t = T; T = null; try { t.destroi(); } catch { /* já caiu */ } }
  tDe = '';
  const el = $('#tabuleiro');
  if (el) el.replaceChildren();
}
function montaTabuleiro(pos) {
  if (tFalhou || !window.Tabuleiro) return;
  if (T && tDe === S.semente) { semQuebrar(() => { T.pausa(false); T.redimensiona(); T.posiciona(pos.slice()); }); return; }
  desfazTabuleiro();
  T = semQuebrar(() => window.Tabuleiro.criar($('#tabuleiro'), {
    casas: S.casas, interroga: S.interroga.slice(), pos: pos.slice(), modo: cfg.plano ? 'plano' : 'foto', quieto: quieto(),
    equipes: S.eq.map((e, i) => ({ nome: e.nome, cor: Arte.PEOES[i].cor, forma: Arte.PEOES[i].forma })),
  }));
  tDe = S.semente;
}
function posicionaTabuleiro() { if (T && S) semQuebrar(() => T.posiciona(S.pos.slice())); }

// palco = '' fechado, 'ver' só olhar, 'anda' mostrar os peões andando no fim da rodada
async function abrePalco(como) {
  ui.palco = como;
  ui.dlg = null;
  if (como === 'ver') { ui.chegou = true; desenha(); montaTabuleiro(S.pos); if (S.fase === 'fim' && T) semQuebrar(() => T.festa(S.fim.quem)); return; }
  const r = S.res;
  const v = S.v;
  ui.chegou = !!ui.andou;
  desenha();
  montaTabuleiro(ui.andou ? r.para : r.de);
  if (!ui.andou && T && r.mov.length) {
    const limite = new Promise(ok => setTimeout(ok, 7500));
    const anda = semQuebrar(() => T.anda(r.mov.map(m => ({ eq: m.eq, de: m.de, para: m.para })), { destaque: r.quem }));   // o filme termina em quem acertou
    await Promise.race([Promise.resolve(anda).catch(() => {}), limite]);
  }
  if (!S || S.v !== v || ui.palco !== 'anda') return;
  ui.andou = true;
  ui.chegou = true;
  if (S.fim && T) semQuebrar(() => T.festa(S.fim.quem));
  desenhaPalco();
}
function fechaPalco() { ui.palco = ''; if (T) semQuebrar(() => T.pausa(true)); desenha(); }

function desenhaPalco() {
  const el = $('#palco');
  const aberto = tela === 'jogo' && !!S && !!ui.palco && !semCarta();
  if (!aberto) {
    if (!el.hidden) { el.hidden = true; if (T) semQuebrar(() => T.pausa(true)); }
    pinta($('#palco-topo'), ''); pinta($('#palco-baixo'), ''); pinta($('#palco-avisos'), '');
    return;
  }
  el.hidden = false;
  document.body.dataset.semtab = !window.Tabuleiro || tFalhou ? '1' : '';
  const anda = ui.palco === 'anda' && S.res;
  const pos = anda && !ui.chegou ? S.res.de : S.pos;
  pinta($('#palco-topo'), `<div class="barra"><button type="button" class="ic" data-a="fecha-palco" aria-label="${anda ? 'Voltar para a resposta' : 'Voltar ao jogo'}">${Arte.traco('volta')}</button><h1>Tabuleiro</h1><span class="barra-fim">Chegada na casa ${S.casas}</span></div>`);
  if (pinta($('#palco-avisos'), avisos())) trava();            // quem caiu e o botão de a máquina assumir aparecem aqui também
  const vence = S.fim && pos === S.pos ? S.fim.quem : -1;       // os dois na última casa: quem venceu vem primeiro
  const ordem = S.eq.map((_, i) => i).sort((a, b) => (b === vence) - (a === vence) || pos[b] - pos[a] || a - b);
  const passo = i => { const m = anda && S.res.mov.find(x => x.eq === i); return m ? `da ${m.de} para a ${m.para}` : `casa ${pos[i]}`; };
  let botao;
  if (!anda) botao = `<button type="button" class="b prim" data-a="fecha-palco">${S.fase === 'fim' ? 'Voltar ao resultado' : 'Voltar ao jogo'}</button>`;
  else if (posso('seguir')) botao = minhaAcao ? enviando : `<button type="button" class="b prim" data-a="seguir">${rotuloSeguir()}</button>`;
  else botao = voltando() ? espera('') : `<p class="espera">Falta ${nm(M.quemSegue(S))} tocar em ${rotuloSeguir()}.</p>`;
  pinta($('#palco-baixo'), `<ul class="lugares${S.eq.length > 6 ? ' muitos' : ''}">${ordem.map(i => `<li>${Arte.peao(i)}<b>${nm(i)}</b><span>${passo(i)}</span></li>`).join('')}</ul><div class="acoes">${botao}</div>`);
}

/* ---------- toques ---------- */

function desfazer() {
  if (modo !== 'mesa' || !pilha.length) return;
  const antigo = pilha[pilha.length - 1];
  pilha = pilha.slice(0, -1);
  S = M.desfaz(S, antigo);
  ui = uiNova();
  salva();
  desenha();
}
function atualizaSala(campos) { if (mando() && P && !P.S) trocaP({ ...P, op: { ...P.op, ...campos } }); }
function convida(b) {
  const url = enderecoBase() + '#' + cod;
  const texto = `Vem jogar ${NOME}! Código da sala: ${cod}`;
  const copia = () => {
    const feito = () => { b.textContent = 'Convite copiado'; };
    const falhou = () => { b.textContent = `Diga o código ${cod}`; };
    try { navigator.clipboard.writeText(texto + ' ' + url).then(feito, falhou); } catch { falhou(); }
  };
  if (navigator.share) navigator.share({ title: NOME, text: texto, url }).catch(e => { if (!e || e.name !== 'AbortError') copia(); });
  else copia();
}
const novaCom = (m, faz) => {
  const g = temOutra(m);
  if (g) pergunta('Começar outra partida?', `Há uma partida guardada, na rodada ${g.S.rod}. Ela será apagada.`, 'Não apagar', 'Começar outra', faz);
  else faz();
};
const mexeNaTela = new Set(['mais', 'menos', 'tam', 'cat', 'virada', 'robos', 'nivel', 'sala-robo', 'olho', 'som', 'convida', 'plano']);

const TOQUES = {
  ir(x) { vai(x); },
  'fecha-regras'() { const t = modo === 'rede' ? (S ? 'jogo' : 'sala') : telaAntes; telaAntes = 'inicio'; vai(t === 'regras' ? 'inicio' : t); },
  mais() { cfg.n = Math.min(MAX, cfg.n + 1); salvaCfg(); desenha(); },
  menos() { cfg.n = Math.max(MIN, cfg.n - 1); ui.erro = ''; salvaCfg(); desenha(); },
  tam(x) { if (!TAM[x]) return; cfg.tamanho = x; salvaCfg(); atualizaSala({ tamanho: x }); desenha(); },
  cat(x) {
    const tem = cfg.cats.includes(x);
    if (tem && cfg.cats.length === 1) return;
    cfg.cats = M.CATEGORIAS.filter(c => c === x ? !tem : cfg.cats.includes(c));
    salvaCfg(); atualizaSala({ cats: cfg.cats.slice() }); desenha();
  },
  virada() { cfg.virada = !cfg.virada; cfg.quisVirada = true; salvaCfg(); atualizaSala({ virada: cfg.virada }); desenha(); },
  robos(x) { cfg.robos = Math.max(1, Math.min(MAX - 1, +x || 1)); salvaCfg(); desenha(); },
  nivel(x) { cfg.nivel = [0, 1, 2].includes(+x) ? +x : 1; salvaCfg(); atualizaSala({ nivel: cfg.nivel }); desenha(); },
  'sala-robo'(x) { if (mando() && P && !P.S) trocaP(Sala.comMaquinas(P, P.maquinas + (+x > 0 ? 1 : -1))); },
  som() { comSom = !comSom; guarda.poe('som', comSom); som('colhe'); desenha(); },
  plano() { cfg.plano = !cfg.plano; salvaCfg(); tFalhou = false; desfazTabuleiro(); desenha(); },
  'comeca-mesa'() { ui.erro = ''; novaCom('mesa', comecaMesa); },
  'comeca-solo'() { novaCom('solo', comecaSolo); },
  continua(x) { if (x === 'mesa' || x === 'solo') continua(x); },
  'volta-rede'() { const r = redeGuardada(); if (r) voltaParaRede(r); },

  cria() {
    if (!pedeNome()) return;
    const faz = () => { guarda.poe('rede', null); entraNaRede(Array.from(crypto.getRandomValues(new Uint8Array(4)), v => Sala.LETRAS[v % 24]).join(''), true); };
    const r = redeGuardada();
    if (r && r.anfitriao && r.P && r.P.S && r.P.S.fase !== 'fim') pergunta('Criar outra sala?', `A partida da sala ${r.cod} está guardada neste celular. Ela será apagada daqui, e você perde o seu lugar nela.`, 'Não apagar', 'Criar outra', faz);
    else faz();
  },
  entra() {
    if (!pedeNome()) return;
    const c = codDigitado.toUpperCase().replace(/[^A-Z]/g, '');
    if (!Sala.CODIGO.test(c)) {
      ui.erro = /[IO]/.test(c) ? 'Confira o código: ele nunca tem as letras I e O.' : 'O código tem 4 letras.';
      ui.campoErro = 'cod'; desenha(); focaErro(); return;
    }
    const r = redeGuardada();
    if (r && r.cod === c) { voltaParaRede(r); return; }
    const faz = () => entraNaRede(c, false);
    if (r && r.anfitriao && r.P && r.P.S && r.P.S.fase !== 'fim') pergunta('Entrar em outra sala?', `A partida da sala ${r.cod}, que você criou, está guardada neste celular. Ela será apagada daqui.`, 'Não apagar', 'Entrar', faz);
    else faz();
  },
  convida(x, b) { convida(b); },
  'comeca-rede'() {
    if (!mando() || P.S || Sala.total(P) < MIN) return;
    desfazTabuleiro();
    tela = 'jogo';
    trocaP(Sala.comeca(P, Arte.PEOES.map(p => p.cor), novaSemente(), vistas(), ctx));
  },
  'volta-sala'() {
    if (!mando() || !S) return;
    const faz = () => { if (!mando() || !S) { desenha(); return; } desfazTabuleiro(); ui = uiNova(); tela = 'sala'; trocaP(Sala.voltaParaSala(P)); processa(); };
    if (S.fase === 'fim') faz();
    else pergunta('Voltar para a sala de espera?', 'A partida de agora acaba para todo mundo, e os pontos se perdem. As pessoas continuam na sala, e quem ficou de fora pode entrar.', 'Continuar jogando', 'Acabar e voltar para a sala', faz);
  },
  tira(x) {
    const g = mando() && !P.S && P.gente.find((y, i) => i > 0 && y.id === x);
    if (g) pergunta(`Tirar ${g.nome} da sala?`, 'Se for engano, dá para entrar de novo com o mesmo código.', 'Deixar na sala', 'Tirar', () => { if (mando() && !P.S) { trocaP(Sala.tira(P, x)); processa(); } else desenha(); });
  },
  'da-lugar'(x) {
    const n = mando() && S && chegouDepois();
    if (!n || n.id !== x) return;
    trocaP(Sala.daLugar(P, meuId, n.i, n.id, n.nome, ausentes(), n.mx));
    processa();                                                // a pessoa está presente: o motor passa o lugar da máquina para gente
  },
  'so-assiste'(x) { soAssistem.add(x); desenha(); },
  'usa-aqui'() { nome = Sala.limpaNome(guarda.le('nome')) || nome; const r = redeGuardada(); if (r) voltaParaRede(r); else vai('inicio'); },
  assume(x) { if (mando()) trocaP(Sala.troca(P, meuId, 'assumir', +x, ausentes(), ctx)); },
  'outro-aparelho'(x) {
    const p = mando() && naMesa().find(q => q.id === x);
    if (!p) return;
    const i = P.gente.findIndex((g, k) => k > 0 && Sala.mesmoNome(g.nome, p.nm) && foraDoAr(k));
    if (i > 0) { trocaP(Sala.outroAparelho(P, meuId, i, x, naMesa().filter(q => !q.fora).map(q => q.id), p.mx)); processa(); }
  },
  recarrega() { location.reload(); },

  sortear() { joga({ t: 'sortear' }); },
  numero(x) { joga({ t: 'numero', n: +x }); },
  ficha(x) { if (modo === 'mesa') joga({ t: 'ficha', de: +x }); else pede(); },
  'ficha-nao'() { if (!pedido || Date.now() - pedido.em < TRAVA) return; pedido = null; if (modo === 'rede') anuncia(); desenha(); },      // o segundo toque de quem bateu duas vezes não desfaz o pedido
  escolher(x) { joga({ t: 'escolher', alvo: +x }); },
  ok() { joga({ t: 'ok' }); },
  passar() { joga({ t: 'passar' }); },
  desistir() { joga({ t: 'desistir' }); },
  julgar(x) { joga({ t: 'julgar', certo: x === '1' }); },
  seguir() { joga({ t: 'seguir' }); },
  ja() { if (podeApressar()) rodaMaquina(); },
  desfaz() { desfazer(); },
  olho() { ui.olho = S && S.carta && ui.olho !== S.carta.id ? S.carta.id : ''; desenha(); },

  menu() { ui.dlg = { t: 'menu' }; desenha(); },
  dicas() { if (S && S.carta) { ui.dlg = { t: 'dicas' }; desenha(); } },
  fecha() { ui.dlg = null; desenha(); },
  confirma() { const f = ui.dlg && ui.dlg.faz; ui.dlg = null; if (f) f(); else desenha(); },
  sair() { ui.dlg = null; pedeParaSair(); },
  'fecha-partida'() { sai(); },
  palco() { abrePalco('ver'); },
  'ver-andar'() { if (S && S.res) abrePalco('anda'); },
  'fecha-palco'() { fechaPalco(); },
  denovo() {
    if (!S || S.fase !== 'fim') return;
    if (modo === 'rede') { if (mando()) { desfazTabuleiro(); trocaP(Sala.deNovo(P, novaSemente(), vistas(), ctx)); } return; }
    comeca(modo, S.eq.map(e => ({ ...e })), op || opcoesDaCfg());
  },
};
function pedeNome() {
  nome = Sala.limpaNome(nome);
  if (nome) return true;
  ui.erro = 'Escreva um nome primeiro.'; ui.campoErro = 'nome'; desenha(); focaErro();
  return false;
}

document.addEventListener('click', e => {
  const segura = e.target.closest('[data-segura]');
  if (segura) { if (e.detail === 0 && !travado()) TOQUES.olho(); return; }     // teclado e leitor de tela: tocar mostra e esconde
  const b = e.target.closest('[data-a]');
  if (!b || b.disabled) return;
  const a = b.dataset.a;
  if (a === 'fecha-fora') { if (e.target === b && !travado()) TOQUES.fecha(); return; }
  if (!Object.prototype.hasOwnProperty.call(TOQUES, a)) return;
  // menu e tabuleiro não mudam de lugar: se foi outro (ou a máquina) quem mexeu na mesa, eles respondem na hora
  const semTrava = (a === 'menu' || a === 'palco') && !travaMinha;
  // o botão da ficha azul também não: se já estava parado ali, o toque vale mesmo com a mesa andando por baixo
  const jaEstavaAli = a === 'ficha' && fichaDesde && Date.now() - Math.max(fichaDesde, rolouEm) >= TRAVA;
  if (!semTrava && !jaEstavaAli && travado()) return;
  toqueEm = Date.now();
  TOQUES[a](b.dataset.x, b);
  if (mexeNaTela.has(a) && !(document.activeElement && document.activeElement.closest('[data-a]'))) {      // a tela foi refeita: devolve o foco ao mesmo botão
    const igual = [...document.querySelectorAll(`[data-a="${a}"]`)].find(x => x.dataset.x === b.dataset.x && !x.disabled);
    if (igual) igual.focus({ preventScroll: true });
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.dataset.f !== 'palpite' || travado()) return;
  const campo = $('#palpite');
  const texto = campo ? Sala.corta(campo.value.trim(), M.MAX_TEXTO).trim() : '';
  if (!texto) {
    const erro = $('#erro-palpite');
    erro.textContent = 'Escreva o palpite, ou toque em passar.';
    erro.hidden = false;
    campo.focus();
    return;
  }
  toqueEm = Date.now();
  joga({ t: 'palpite', texto });
});
document.addEventListener('input', e => {
  if (e.target.id === 'palpite') { rascunho = S && posso('palpite') ? { s: S.semente, v: S.v, texto: e.target.value } : null; return; }
  const i = e.target.dataset && e.target.dataset.i;
  if (!i) return;
  if (i === 'nome') { nome = Sala.limpaNome(e.target.value); guarda.poe('nome', nome); }
  else if (i === 'cod') {
    codDigitado = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (e.target.value !== codDigitado) e.target.value = codDigitado;
  } else if (/^n\d$/.test(i) && +i[1] < MAX) { cfg.nomes[+i[1]] = Sala.corta(e.target.value, 14); salvaCfg(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (ui.dlg) TOQUES.fecha(); else if (ui.palco) fechaPalco(); return; }
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.i === 'cod') { e.preventDefault(); if (!travado()) TOQUES.entra(); }
  else if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-i]')) { e.preventDefault(); e.target.blur(); }      // OK do teclado: fecha o teclado
  if (e.key === 'Tab' && ui.dlg) {                             // o foco não sai do diálogo
    const f = [...document.querySelectorAll('.folha button, .folha a')];
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
});
document.addEventListener('pointerdown', e => {
  if (e.target.closest && e.target.closest('[data-segura]')) mostraResposta();      // não mexe na mesa: vale mesmo com a tela recém-aberta
});
for (const ev of ['pointerup', 'pointercancel', 'blur', 'pagehide']) window.addEventListener(ev, soltaResposta);
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-segura]')) e.preventDefault(); });
// Saiu da tela: conta na hora, com a última mesa junto se ela estiver aqui. O iPhone costuma deixar essa mensagem sair antes de congelar.
function some() {
  if (aVista) escondidoEm = Date.now();
  aVista = false;
  if (modo === 'rede' && cod && abaVale()) { anuncia(); processa(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { some(); soltaResposta(); if (ui.olho) { ui.olho = ''; desenha(); } if (T) semQuebrar(() => T.pausa(true)); return; }
  aVista = true;
  if (!abaVale()) return;
  acordou();                                                   // antes de qualquer outra coisa: primeiro escuta, depois age
  acende();
  if (T && ui.palco) semQuebrar(() => T.pausa(false));
});
window.addEventListener('pagehide', some);
// O iPhone só deixa a tela acesa e o som ligado logo depois de um toque, e esquece os dois quando a página some: qualquer toque refaz.
// O toque também prova que a página está à vista, se o aviso do navegador não veio.
for (const ev of ['touchend', 'click']) document.addEventListener(ev, () => {
  if (!aVista && !document.hidden) { aVista = true; if (abaVale()) acordou(); }
  acende();
  if (comSom) acordaSom();
}, { capture: true, passive: true });
window.addEventListener('storage', e => { if (e.key === null || e.key === 'perfil-virada/dona') abaVale(); });
window.addEventListener('pageshow', e => { aVista = !document.hidden; if (abaVale() && e.persisted) acordou(); });
window.addEventListener('resize', () => { if (T && ui.palco) semQuebrar(() => T.redimensiona()); });

/* ---------- botão voltar do navegador e link aberto na mesma aba ---------- */

function guardaVolta() { try { if (!(history.state && history.state.perfil)) history.pushState({ perfil: 1 }, ''); } catch { /* quadro sem histórico */ } }
window.addEventListener('popstate', () => {
  const c = codigoDoLink();
  if (c && c !== cod && c !== hashMeu) return;                 // foi um link: quem cuida é o hashchange
  if (tela === 'inicio') return;
  guardaVolta();
  if (cod) marcaCodigo(cod);
  if (ui.dlg) TOQUES.fecha();
  else if (ui.palco) fechaPalco();
  else if (tela === 'regras') TOQUES['fecha-regras']();
  else if (tela === 'jogo' || tela === 'sala') pedeParaSair();
  else vai('inicio');
});
function codigoDoLink() {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)).toUpperCase(); } catch { /* link quebrado */ }
  return Sala && Sala.CODIGO.test(h) ? h : '';
}
function abreCodigo(c) {
  codDigitado = c;
  if (!CFG.rede) { vai('foraDaRede'); return; }
  const r = redeGuardada();
  if (r && r.cod === c) { voltaParaRede(r); return; }
  vai('rede');
}
window.addEventListener('hashchange', () => {
  const c = codigoDoLink();
  if (!c || c === cod) return;
  hashMeu = c;
  if (tela !== 'jogo' && tela !== 'sala') { abreCodigo(c); return; }
  pergunta(`Abrir a sala ${c}?`, 'A partida de agora fica guardada neste celular.', 'Continuar aqui', `Ir para a sala ${c}`, () => { sai(); abreCodigo(c); });
});

/* ---------- abrir ---------- */

(function abre() {
  if (CARTAS.length < M.MIN_CARTAS) { tela = 'inicio'; }
  const c = codigoDoLink();
  let retoma = false;
  try { retoma = localStorage.getItem('perfil-virada/retoma') === '1'; localStorage.removeItem('perfil-virada/retoma'); } catch { /* sem armazenamento */ }
  hashMeu = location.hash.slice(1).toUpperCase();
  if (c) { abreCodigo(c); return; }
  if (retoma) {
    const m = ['mesa', 'solo'].map(x => [x, guardada(x)]).filter(x => x[1]).sort((a, b) => (b[1].quando || 0) - (a[1].quando || 0))[0];
    if (m) { continua(m[0]); return; }
  }
  desenha();
})();

// Página publicada de novo com o jogo aberto: o quadro recarrega e devolve o estado.
try {
  const quente = window.claude && window.claude.hot;
  if (quente && quente.snapshot) quente.snapshot(() => S && (modo === 'mesa' || modo === 'solo') ? { modo, S, pilha, op, tela } : {});
  const recupera = d => {
    if (!d || !d.S || (d.modo !== 'mesa' && d.modo !== 'solo') || tela !== 'inicio') return;
    const E = conserta(d.S);
    if (!E) return;
    modo = d.modo; S = E; pilha = (d.pilha || []).map(conserta).filter(Boolean); op = d.op || opcoesDaCfg(); ui = uiNova();
    salva();
    vai('jogo');
  };
  if (quente && typeof quente.ready === 'function') quente.ready(recupera);
  else if (quente && quente.ready && quente.ready.then) quente.ready.then(recupera);
  else if (quente && quente.data) recupera(quente.data);
} catch { /* fora do claude.ai */ }

// Só leitura, para os testes olharem a mesa. Não existe porta de escrita.
window.PERFIL = { estado: () => S && JSON.parse(JSON.stringify(S)), sala: () => P && JSON.parse(JSON.stringify(P)), tela: () => tela, modo: () => modo, assento: () => meuAssento(), ligado: () => ligado, pares: () => pares.length,
  papel: () => ({ guarda: guardo(), voltando: voltando(), fora: [...sumiuEm.keys()] }) };
})();
