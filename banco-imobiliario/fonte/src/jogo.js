// Telas, toques e a cola com a rede. Não decide regra: toda jogada passa por Motor.tenta.
(function () {
'use strict';
const M = window.Motor, R = window.Robo, Sala = window.Sala, Arte = window.Arte, Cartao = window.Cartao, TEMA = window.TEMA;
const NOME = TEMA.nome;
const CFG = Object.assign({ rede: false, enderecoPublico: '' }, window.DONOS_CONFIG);
const VERSAO = CFG.versao || 1;
// Página do claude.ai: lá a sala não usa a internet comum, e só existe se a própria página responder que tem uma. CFG.privada = está sendo usada.
const Privada = !CFG.rede && window.SalaClaude || null;
const { CASAS, rs } = M;

const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const plural = (n, um, varios) => n === 1 ? um : varios;
const junta = v => v.length < 2 ? v.join('') : v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1];
const quieto = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const dorme = ms => new Promise(ok => setTimeout(ok, ms));
const MIN = M.MIN, MAX = M.MAX;
const SUGERIDOS = ['Jogador 1', 'Jogador 2', 'Jogador 3', 'Jogador 4', 'Jogador 5', 'Jogador 6', 'Jogador 7', 'Jogador 8', 'Jogador 9', 'Jogador 10'];

const ELENCO = Sala.elenco();                                    // os personagens que dá para escolher, na ordem da tela de escolha

/* ---------- o que este aparelho guarda ---------- */

const soAqui = new Map();                                        // o que o navegador não deixou gravar: vale enquanto a página estiver aberta
const guarda = {
  le(k) { try { return JSON.parse(soAqui.has(k) ? soAqui.get(k) : localStorage.getItem('donos/' + k)); } catch { return null; } },
  poe(k, v) {
    const texto = JSON.stringify(v);
    try {
      if (v === null) localStorage.removeItem('donos/' + k); else localStorage.setItem('donos/' + k, texto);
      soAqui.delete(k);
      return true;
    } catch { soAqui.set(k, texto); return false; }
  },
};
let guardou = true;
window.DONOS_GUARDA = () => guardou;
const sorteiaHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');

const cfg = Object.assign({ regra: 'classica', fim: 'ultimo', minutos: 60, falidos: 1, rodadas: 40, nivel: 1, niveis: [], robos: 3, lugares: null, peca: 0, plano: false, rapido: false }, guarda.le('cfg'), { rapido: false, criador: false, aj: {} });      // acelerar a máquina vale só para a partida em que foi pedido
// As regras da mesa, com ou sem modo criador. O que veio do aparelho com outra forma volta ao de sempre. alta só existe se for diferente do costume da regra.
function arrumaRegras(o) {
  if (!['classica', 'rapida'].includes(o.regra)) o.regra = 'classica';
  if (!M.FINS.includes(o.fim)) o.fim = 'ultimo';
  if (![30, 45, 60, 90, 120].includes(o.minutos)) o.minutos = 60;
  if (![1, 2].includes(o.falidos)) o.falidos = 1;
  if (![20, 30, 40, 50, 60].includes(o.rodadas)) o.rodadas = 40;
  if (![0, 10, 15, 25].includes(o.alta) || o.alta === M.altaPadrao(o.regra)) delete o.alta;
  if (![0, 1, 2].includes(o.nivel)) o.nivel = 1;
  if (![0, 2].includes(o.rit)) delete o.rit;                      // ritmo da mesa: 0 lento, 2 rápido; sem ele, normal
  return o;
}
(function arrumaCfg() {
  arrumaRegras(cfg);
  cfg.niveis = Array.isArray(cfg.niveis) ? cfg.niveis.slice(0, MAX).map(x => [0, 1, 2].includes(x) ? x : null) : [];
  cfg.robos = Math.max(1, Math.min(MAX - 1, cfg.robos | 0 || 3));
  cfg.peca = ELENCO.includes(cfg.peca) ? cfg.peca : ELENCO[0];      // o último personagem escolhido neste aparelho: é onde o cursor começa
  const usadas = new Set();
  const L = Array.isArray(cfg.lugares) ? cfg.lugares.filter(x => x && typeof x === 'object').slice(0, MAX) : [];
  cfg.lugares = L.map((x, i) => { const p = ELENCO.includes(x.peca) && !usadas.has(x.peca) ? x.peca : ELENCO.find(k => !usadas.has(k)); usadas.add(p); return { nome: String(x.nome || '').slice(0, 14), peca: p, maq: !!x.maq, k: 'l' + i }; });
  while (cfg.lugares.length < 3) novoLugar();
})();
function novoLugar(maq = false) { const u = new Set(cfg.lugares.map(x => x.peca)); cfg.lugares.push({ nome: '', peca: ELENCO.find(k => !u.has(k)), maq, k: 'l' + (1 + Math.max(-1, ...cfg.lugares.map(x => +x.k.slice(1)))) }); }
const salvaCfg = () => guarda.poe('cfg', cfg);
const opcoes = chaves => ({ regra: cfg.regra, fim: cfg.fim, minutos: cfg.minutos, falidos: cfg.falidos, rodadas: cfg.rodadas, ...(cfg.alta === undefined ? {} : { alta: cfg.alta }), ...(cfg.rit === undefined ? {} : { rit: cfg.rit }), nivel: cfg.nivel, niveis: cfg.niveis, ...(cfg.criador ? chaves ? Sala.ajustes(cfg.aj, chaves, cfg.rit) : { criador: true } : {}) });

let nome = Sala.limpaNome(guarda.le('nome'));
let meuId = guarda.le('id');
if (!/^[0-9a-f]{12}$/.test(meuId || '')) { meuId = sorteiaHex(6); guarda.poe('id', meuId); }
let comSom = guarda.le('som') === true;

let tela = 'inicio';
let modo = null;                                                 // 'juntos' (um aparelho só), 'solo' (contra a máquina), 'rede'
let S = null;
let pilha = [];                                                  // estados anteriores, para o Desfazer
let ui = uiNova();
// dlg = confirmação ou menu; folha = gaveta aberta; neg = proposta em montagem; passo = quanto sobe o lance num aparelho só;
// quem = de quem é a gaveta, num aparelho só; ultimo = a última pessoa que jogou nele
function uiNova() { return { dlg: null, folha: null, neg: null, erro: '', campoErro: '', passo: 0, passoEm: -1, quem: -1, ultimo: -1, verFim: false, geral: false, cria: null }; }

function salva() {
  if (modo === 'rede') {
    if (P) {                                                     // nunca grava uma mesa mais velha por cima de uma mais nova
      const r = guarda.le('rede');
      if (r && r.cod === cod && r.P && r.P.h === P.h && Number.isInteger(r.P.g) && Array.isArray(r.P.gente) && Sala.maisVelha(P, r.P)) { paraAba(); return; }
    }
    guardou = guarda.poe('rede', cod ? { cod, anfitriao: souDono, idAnfitriao: idDono, P, nUlt, quando: Date.now() } : null);
    return;
  }
  if (!modo) return;
  if (!S) { guarda.poe(modo, null); return; }
  const tudo = { S, pilha: modo === 'juntos' ? pilha : [], quando: Date.now() };
  guardou = guarda.poe(modo, tudo);
  if (!guardou && tudo.pilha.length) { guardou = guarda.poe(modo, { ...tudo, pilha: [] }); if (!guardou) guarda.poe(modo, tudo); }
}
function guardada(m) {
  const g = guarda.le(m);
  return g && M.valido(g.S) ? { ...g, pilha: Array.isArray(g.pilha) ? g.pilha.filter(M.valido) : [] } : null;
}
function redeGuardada() {
  const r = guarda.le('rede');
  return CFG.rede && r && Sala.CODIGO.test(r.cod || '') && nome ? r : null;
}

/* ---------- som, vibração, tela acesa ---------- */

let ac = null;
function acordaSom() {
  if (!comSom) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } } catch { /* sem som neste aparelho */ }
}
function som(tipo) {
  if (!comSom || document.hidden) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    const t = ac.currentTime;
    const nota = (f, quando, dura, forma = 'sine', forca = .06, ate = f) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = forma; o.frequency.setValueAtTime(f, t + quando); o.frequency.exponentialRampToValueAtTime(ate, t + quando + dura);
      g.gain.setValueAtTime(.0001, t + quando); g.gain.exponentialRampToValueAtTime(forca, t + quando + .01); g.gain.exponentialRampToValueAtTime(.0001, t + quando + dura);
      o.connect(g); g.connect(ac.destination); o.start(t + quando); o.stop(t + quando + dura + .03);
    };
    if (tipo === 'dados') for (let i = 0; i < 6; i++) nota(190 + 60 * (i % 3), i * .07, .05, 'square', .025, 120);
    else if (tipo === 'passo') nota(420, 0, .05, 'triangle', .035, 300);
    else if (tipo === 'entra') { nota(880, 0, .09, 'triangle'); nota(1320, .07, .16, 'triangle'); }
    else if (tipo === 'sai') { nota(500, 0, .1, 'triangle', .06, 360); nota(360, .09, .14, 'triangle', .05, 240); }
    else if (tipo === 'compra') { nota(660, 0, .1, 'triangle'); nota(990, .09, .2, 'triangle'); }
    else if (tipo === 'lance') nota(740, 0, .08, 'square', .025);
    else if (tipo === 'martelo') { nota(160, 0, .09, 'square', .07, 90); nota(160, .16, .12, 'square', .07, 80); }
    else if (tipo === 'vez') { nota(660, 0, .12, 'triangle'); nota(880, .12, .2, 'triangle'); }
    else if (tipo === 'ruim') nota(260, 0, .28, 'sawtooth', .03, 130);
    else if (tipo === 'fim') [523, 523, 659, 784, 659, 784, 1046].forEach((f, i) => nota(f, i * .13, .3, 'triangle', .07));
    else if (EMO) EMO.som(tipo, nota);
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
// O que nasce sob o dedo não responde por meio segundo, para o toque duplo não acertar o botão seguinte. Cada parte da tela tem a sua.

const travas = {};
function trava(parte, ms = 480) {
  const t = travas[parte] = travas[parte] || { ini: 0, ate: 0, rel: 0 };
  t.ini = Date.now(); t.ate = t.ini + ms; t.leve = false;
  const el = $(PARTES[parte]); if (el) el.classList.add('travado');
  solta(parte);
}
const PARTES = { tela: '#app', topo: '#jogo-topo', painel: '#painel', pe: '#pe', mando: '#tab-mando', folha: '#folha', camada: '#camada', anuncio: '#anuncio' };
function solta(parte) {
  const t = travas[parte];
  clearTimeout(t.rel);
  t.rel = setTimeout(() => { if (Date.now() < t.ate && Date.now() >= t.ini) solta(parte); else { const el = $(PARTES[parte]); if (el) el.classList.remove('travado'); } }, Math.min(1400, Math.max(20, t.ate - Date.now())));
}
function travado(alvo) {
  const parte = Object.keys(PARTES).find(p => alvo.closest(PARTES[p]));
  const t = parte && travas[parte];
  if (!t || Date.now() >= t.ate || Date.now() < t.ini) return false;      // ini: o relógio do celular foi atrasado, e a trava não pode durar até ele alcançar
  t.ate = Math.min(t.ini + 1400, Math.max(t.ate, Date.now() + 250));
  return true;
}

/* ---------- quem está neste aparelho e por onde a jogada sai ---------- */

const gente = i => i >= 0 && !!S.eq[i] && S.eq[i].tipo === 'gente' && S.vivo[i];
// O lugar de quem está com o aparelho na mão.
function meuLugar() {
  if (!S) return -1;
  if (modo === 'rede') return Sala.assento(P, meuId);
  if (modo === 'solo') return 0;
  const e = M.esperado(S);
  if (gente(e)) ui.ultimo = e;
  return gente(e) ? e : gente(ui.ultimo) ? ui.ultimo : S.eq.findIndex((_, i) => gente(i));
}
// Nas folhas do aparelho compartilhado dá para dizer quem está mexendo.
const euNaFolha = () => modo === 'juntos' && gente(ui.quem) ? ui.quem : meuLugar();
const possoJogar = i => gente(i) && S.fase !== 'fim' && (modo === 'juntos' || i === meuLugar()) && !voltando();
const mandaNasMaquinas = () => modo === 'solo' || modo === 'juntos' || guardo();

// ÚNICA saída das jogadas de gente. Recusou: diz por quê, sempre.
function joga(a, quem = meuLugar()) {
  if (!S || tela !== 'jogo' || !abaVale()) return false;
  if (quem < 0) return false;
  if (voltando()) { diz(papel.espera.length ? 'Veja o aviso no alto: falta quem estava jogando.' : 'Voltando para a partida. Tente de novo em um instante.'); return false; }
  const erro = M.pode(S, quem, a, 'gente');
  if (erro) { if (erro !== M.VELHA) diz(erro); fila = soJogadas(); desenha(); return false; }
  if (modo === 'rede') {
    if (quem !== meuLugar()) return false;
    if (pedido && ['hipotecar', 'resgatar'].includes(a.t) && pedido.casa === a.casa) return false;      // toque duplo
    if (pedido) { if (fila.length < 20) fila.push({ a, quem }); else diz('Espere a resposta da jogada anterior.'); desenha(); return false; }      // espera a resposta da anterior
    nUlt = Math.max(nUlt + 1, Date.now(), (P.feito[meuId] || { n: 0 }).n + 1);
    const p = { n: nUlt, g: P.g, ...a };
    if (guardo()) { pedido = p; trocaP(Sala.recebe(P, meuId, p, { agora: horaDaMesa() })); return true; }      // a mesa está aqui: a mesma porta das jogadas de fora
    pedido = p; pedidoEm = Date.now();
    anuncia(); desenha();
    return true;
  }
  const antes = S, d = M.tenta(S, quem, a, 'gente', { agora: Date.now() });
  if (modo === 'juntos') pilha = pilha.concat(antes).slice(-30);
  S = d.S;
  mudou(antes);
  salva();
  segueFila();
  desenha();
  return true;
}
// Várias obras seguidas: cada toque entra na fila, e a próxima só sai quando a anterior foi respondida.
let fila = [];
const daVezT = t => !!M.DA_VEZ[t] || t === 'falir' || t === 'quitar';
const soJogadas = () => fila.filter(f => f.a);                    // uma recusa para a série de obras, e mais nada: as outras jogadas da fila ainda vão dar o seu resultado
const vezNaFila = () => fila.some(f => f.a && daVezT(f.a.t));
const proximaObra = (g, i, sobe) => {
  const v = M.GRUPOS[g].slice().reverse(), n = v.map(c => S.obra[c]), alvo = sobe ? Math.min(...n) : Math.max(...n);
  const c = sobe ? v[n.indexOf(alvo)] : v.slice().reverse()[n.slice().reverse().indexOf(alvo)];
  return { t: sobe ? 'construir' : 'vender', casa: c, de: S.obra[c] };
};
function obra(g, sobe, quem) { if (fila.length < 12) fila.push({ g, sobe, quem }); segueFila(); }
function segueFila() {
  if (!fila.length || !S || S.fase === 'fim') { fila = []; return; }
  if (pedido) return;
  const f = fila.shift();
  joga(f.a || proximaObra(f.g, f.quem, f.sobe), f.quem);
}

let dizRel = 0;
function diz(t) {
  const el = $('#torrada');
  el.textContent = t; el.className = 'vista';
  clearTimeout(dizRel); dizRel = setTimeout(() => { el.className = ''; el.textContent = ''; }, 4200);
}

const caladoJa = () => { clearTimeout(dizRel); const el = $('#torrada'); el.className = ''; el.textContent = ''; };

/* ---------- o banco na tela (banco.js) ---------- */

const Bc = window.Banco({
  M, Arte, esc, rs, junta, get S() { return S; }, get vis() { return vis; }, get modo() { return modo; }, get eu() { return meuLugar(); }, get pedido() { return pedido; },
  b: (...a) => b(...a), nm: i => nm(i), nm0: i => nm0(i), com: (p, c) => com(p, c), dito2: (...a) => dito2(...a), motivo: e => motivo(e), maiuscula: t => maiuscula(t), comObra: c => comObra(c), noPote: e => noPote(e),
  possoJogar: i => possoJogar(i), fora: i => ausentes().includes(i), esperaMaquina: () => esperaMaquina(), cartinha: (...a) => cartinha(...a), botaoHipoteca: (...a) => botaoHipoteca(...a), tresObras: g => tresObras(g), grupo: g => TEMA.grupos[g].nome,
});
// A tela de quem tem um aluguel para pagar, e saldo para isso, fica trancada: a única jogada é o botão Pagar.
const trancada = () => !!S && tela === 'jogo' && S.fase === 'cobranca' && !ocupado() && Bc.contasDaqui().length > 0;
const TRANCA = ['abre', 'pessoa', 'titulos-de', 'cartao'];
function chamaPagar() {
  diz('Primeiro o pagamento: toque em Pagar.');
  const el = document.querySelector('#painel .pagar');
  if (el) { el.classList.remove('chama'); void el.offsetWidth; el.classList.add('chama'); }
}

/* ---------- jogadas da máquina ---------- */

let robo = null;
function paraMaquina() { if (robo) { clearTimeout(robo.id); robo = null; } }
function agendaMaquina() {
  if (!S || (tela !== 'jogo' && modo !== 'rede') || !mandaNasMaquinas() || S.fase === 'fim') { paraMaquina(); return; }
  const espera = resposta => modo !== 'rede' && (ui.dlg || (ui.folha && !resposta));      // com uma folha aberta, a mesa espera; em rede, os outros estão esperando
  if (robo && robo.S === S && robo.calmo === !tocando && !espera(robo.resposta)) return;
  paraMaquina();
  if (tocando) return;                                           // primeiro todo mundo vê o que aconteceu
  const j = R.proxima(S);
  if (!j) return;
  const resposta = ['aceitar', 'recusar'].includes(j.acao.t) || (j.acao.t === 'propor' && j.acao.id !== undefined);
  if (espera(resposta)) return;
  const ms = (j.calma * ritmoDaMesa() + Math.max(0, livreEm - Date.now())) * (modo !== 'rede' && cfg.rapido ? DEPRESSA : 1);
  robo = { S, calmo: true, resposta, id: setTimeout(() => rodaMaquina(j), ms) };
}
// ÚNICA saída das jogadas de máquina.
function rodaMaquina(j) {
  if (relogioParou() || !abaVale() || !robo || robo.S !== S || !mandaNasMaquinas()) { paraMaquina(); return; }
  paraMaquina();
  if (modo === 'rede') { trocaP(Sala.maquina(P, j, { agora: horaDaMesa() })); return; }
  const antes = S;
  S = M.tenta(S, j.quem, j.acao, 'maquina', { agora: Date.now() }).S;
  if (S !== antes) { mudou(antes); salva(); }
  desenha();
}

/* ---------- a mesa anda: animação do que aconteceu ---------- */

let T = null;                                                    // a mesa desenhada (mesa.js)
let vis = null;                                                  // o que a tela mostra agora; corre atrás de S
let visto = 0;                                                   // último acontecimento já na fila
let cenas = [];
let tocando = false;
let cenaAgora = '';
let geracao = 0;                                                 // sobe quando a tela muda de partida: animação velha para
let fala = '';
let leilaoChave = '', leilaoDesde = 0;
const trocouHip = {};                                            // casa -> quando a hipoteca dela mudou: o toque duplo em Hipotecar não resgata
let livreEm = 0;                                                 // a mesa andou sem animação neste aparelho: a máquina espera o tempo que os outros levam para ver
let chegouEm = Date.now();                                       // quando este aparelho recebeu a mesa de agora, para o relógio

// A hora da partida anda pelo intervalo medido neste aparelho: o relógio de outro celular pode estar adiantado ou atrasado.
const horaDaMesa = () => S.ag + Math.max(0, Date.now() - chegouEm);
const copiaVis = () => ({ eq: S.eq, pos: S.pos.slice(), preso: S.preso.slice(), vivo: S.vivo.slice(), dono: S.dono.slice(), obra: S.obra.slice(), hip: S.hip.slice(), saldo: S.saldo.slice(), vez: S.vez, rod: S.rod, pote: S.pote });

function mudou(antes) {
  if (!S) return;
  chegouEm = Date.now();
  const k = S.leilao ? S.leilao.id + '|' + S.leilao.lance : '';
  if (antes && antes.hip.length === S.hip.length) S.hip.forEach((h, c) => { if (h !== antes.hip[c]) trocouHip[c] = Date.now(); });
  if (k !== leilaoChave) { leilaoChave = k; leilaoDesde = k ? Date.now() : 0; }
  const trocou = M.veste(S); acertaPartida(!trocou);
  if (trocou) desmontaMesa();                                // o tabuleiro desta partida tem casas diferentes das da anterior: desenha de novo
  const nova = !antes || antes.semente !== S.semente;
  if (nova) { tiraPagos(); contaDesde = 0; livreEm = 0; ui = uiNova(); fila = []; visto = S.evn; sincroniza(); falaDe(S.ev); return; }
  // Se a mesa voltou e seguiu por outro caminho (quem a guardava perdeu a ligação), os números se repetem com acontecimentos diferentes: conta do ponto em que mudou.
  const virou = antes.evn === S.evn && antes.ev === S.ev ? 0 : ondeMudou(antes.ev, S.ev, antes.evn, S.evn);
  if (virou) visto = Math.min(visto, virou - 1);
  const novos = S.ev.filter(e => e.n > visto);
  const pulou = !!virou || S.evn - visto > novos.length || novos.some(e => e.t === 'desfez');
  visto = S.evn;
  if (!vis || pulou || document.hidden || cenas.length + novos.length > 22) { novos.forEach(e => avisaMeu(e)); falaDe(novos); tiraPagos(); livreEm = Math.min(Date.now() + 9000, Math.max(livreEm, Date.now()) + novos.reduce((n, e) => n + duracao(e), 0)); sincroniza(); return; }
  if (!novos.length) { if (!tocando) sincroniza(); return; }
  cenas.push(...novos);
  if (!tocando) toca();
}
const mesmoEv = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
// Número do primeiro acontecimento que não é mais o mesmo; 0 = tudo o que já se sabia continua valendo.
function ondeMudou(velhos, novos, nVelho, nNovo) {
  const m = new Map(novos.map(e => [e.n, e])), k = velhos.find(e => m.has(e.n) && !mesmoEv(m.get(e.n), e));
  const v = [k ? k.n : 0, nNovo < nVelho ? nNovo + 1 : 0].filter(Boolean);
  return v.length ? Math.min(...v) : 0;
}
function sincroniza() {
  geracao++; cenas = []; tocando = false;
  if (!S) { vis = null; mostrando = null; return; }
  anotaNaoVisto();
  vis = copiaVis();
  Bc.Conta.poe(vis.saldo, false);
  paraDados();
  if (T) semQuebrar(() => { T.pausa(true); T.pausa(false); T.mostra(vis); T.brilha(casaEmFoco()); T.foca(focoDaMesa()); });
}
const casaEmFoco = () => S.leilao ? S.leilao.casa : ['comprar', 'obras'].includes(S.fase) ? S.pos[S.vez] : null;
const focoDaMesa = () => S.leilao ? S.leilao.casa : S.pos[S.fase === 'divida' ? S.dividas[0].de : S.vez];
function falaDe(evs) { const f = evs.map(frase).filter(Boolean); if (f.length) fala = f[f.length - 1]; }

// A emoção da mesa (emocao.js): perigo à vista, peça com peso e momentos grandes. Só mostra; sem o arquivo, o jogo anda igual.
const EMO = window.Emocao ? window.Emocao.cria({
  M, Arte, rs, esc, guarda, quieto, diz, som, vibra, desenha: () => desenha(), mesa: () => S, vis: () => vis, T: () => T, eu: () => modo === 'juntos' ? -1 : meuLugar(), nome: i => nm0(i), casa: c => casa0(c), com: (p, c) => com(p, c),
  tempo: ms => tempo(ms), tocando: () => tocando, corrida: () => cenas.length > 6, naTela: () => tela === 'jogo' && !document.hidden, temSom: () => comSom, ligaSom: () => TOQUES.som(),
}) : null;
// O campeonato (campeao.js): quem venceu cada partida, a coroa, os recordes e a revanche. Só lembra; sem o arquivo, o jogo anda igual.
const CAMP = window.Campeao ? window.Campeao.cria({
  M, Arte, rs, esc, plural, guarda, diz, junta, titulo: NOME, b: (...x) => b(...x), mesa: () => S, sala: () => P, modo: () => modo, tela: () => tela, T: () => T, pares: () => pares, nome: i => nm0(i), momento: m => { if (EMO) EMO.mostra(m); },
  desenha: () => desenha(), semQuebrar: f => semQuebrar(f), abre: x => { ui.dlg = null; abreFolha({ t: x }); }, avisaSala: () => processa(), pergunta: (...x) => pergunta(...x),
}) : null;

async function toca() {
  const g = geracao;
  tocando = true;
  try {
    cenaAgora = cenas[0].t;                                      // antes de redesenhar: cena leve não pode travar o painel de quem está na vez
    desenha();
    while (cenas.length && g === geracao) {
      const e = cenas.shift();
      cenaAgora = e.t;
      if (ocupado()) pinta($('#painel'), painel()); else desenha();      // só restou cena leve: os botões de quem decide aparecem já
      if (SEGUIU.has(e.t)) await tiraAvisos(e, g);
      if (g !== geracao) break;
      const serie = somaCena(e), f = serie || frase(e), anda = e.t === 'anda';
      let mais = '', disse = false;                              // onde a peça parou só se diz quando ela para
      const dizCena = () => { disse = true; if (anda && EMO) mais = EMO.pousou(e) || ''; if (f || mais) { fala = (f + mais).trim(); pinta($('#fala'), esc(fala)); } };
      if (EMO) await EMO.antes(e);
      if (g !== geracao) break;
      if (!anda) dizCena();
      avisaMeu(e);
      const t0 = Date.now();
      mostrando = { e, desde: document.hidden ? Infinity : t0 };
      mostraPago(e);
      try { await Promise.race([cena(e, g, dizCena), dorme(Math.max(6500, tempo(duracao(e)) + 2000))]); } catch { /* a animação falhou: o jogo segue */ }
      if (!disse && g === geracao) dizCena();
      if (mais && g === geracao) await pausa(RITMO.raspou);
      const segue = SOMAM.has(e.t) && cenas.length && cenas[0].t === e.t && cenas[0].q === e.q;      // na sequência só o número muda: a leitura inteira é da primeira, e a última fica um segundo
      const falta = segue ? 0 : tempo(serie ? Math.min(1100, leitura(e, f)) : leitura(e, f)) - (Date.now() - t0);
      if (falta > 0 && g === geracao) await dorme(falta);
      if (g === geracao && mostrando && mostrando.desde !== Infinity) viu(e);
      if (EMO && g === geracao) await EMO.depois(e);
    }
  } catch { /* um erro na animação nunca deixa a mesa sem botões: mostra o estado certo e segue */ }
  if (g !== geracao) return;
  tocando = false;
  sincroniza();
  desenha();
}
// Sons e vibração que interessam a este aparelho.
function avisaMeu(e) {
  const eu = modo === 'juntos' ? -1 : meuLugar();
  if (e.t === 'vez' && e.q === eu && S.fase !== 'fim') { som('vez'); vibra([70, 50, 70]); }
  if (e.t === 'propoe' && e.para === eu) { som('vez'); vibra(60); if (e.contra) diz(`${nm0(e.de)} respondeu com outra oferta.`); }
  if (e.t === 'cobranca' && eu >= 0 && Bc.contasDaqui().length) { som('vez'); vibra(60); }
  if (e.t === 'paga' && eu >= 0 && e.para === eu) vibra(45);
  if (e.t === 'propFim' && e.de === eu && ['recusou', 'caiu', 'venceu'].includes(e.por)) diz({ recusou: `${nm0(e.para)} não aceitou a proposta.`, caiu: 'Sua proposta caiu: alguma coisa dela mudou.', venceu: `${nm0(e.para)} não respondeu, e a proposta caiu.` }[e.por]);
  const fechou = eu < 0 ? [] : (e.t === 'troca' && (e.de === eu || e.para === eu) ? (e.de === eu ? e.quer : e.da).c : ['compra', 'arremata'].includes(e.t) && e.q === eu ? [e.c] : []).filter(c => CASAS[c].t === 'cidade' && S.dono[c] === eu && M.grupoTodo(S, c));
  if (fechou.length && !(EMO && S.ev.some(x => x.t === 'ganha' && x.por === 'cidade' && x.n > e.n))) diz(`${TEMA.grupos[CASAS[fechou[0]].g].nome} é toda sua! Quando parar lá, dá para construir.`);
  else if (e.t === 'troca' && e.de === eu) diz(`${nm0(e.para)} aceitou a sua proposta.`);
  if (e.t === 'criaRs' || e.t === 'criaCasa') {
    if (modo !== 'juntos' && e.q === eu) diz(fraseCria(e));       // quem mexeu já sabe: para ele basta a linha de baixo. Os outros recebem o anúncio
    else if (e.para === eu || e.de === eu) { som('vez'); vibra([70, 50, 70]); }
  }
  if (e.t === 'fim') som('fim');
}
/* O ritmo da mesa. Quem joga tem de conseguir acompanhar cada jogada, inclusive várias seguidas da máquina: aqui fica, em milésimos de segundo,
   quanto cada acontecimento segura a mesa. A pausa da máquina antes de cada jogada é a `calma` de robo.js. */
const RITMO = {
  vez: 700, minhaVez: 300, dados: 1700, giro: 800, casa: 300, anda: 450, pulo: 1500, preso: 900, visita: 1600, solto: 900, segue: 1100, obras: 700, salario: 1000, ganha: 1200, paga: 1600,
  compra: 1400, arremata: 1400, vaga: 500, leilao: 900, lance: 350, saiLeilao: 250, semLance: 1300, semAluguel: 1200, semObra: 1200, passe: 1200, constroi: 400, desfaz: 500,
  hipoteca: 600, resgata: 600, troca: 1800, propoe: 700, propFim: 900, faliu: 2200, carta: 500, parou: 900, raspou: 900, alta: 2200, ultima: 2200, divida: 1000, voo: 1100, criaRs: 1600, criaCasa: 1600, cobranca: 500,
};
const DEPRESSA = .5;                                             // Acelerar a máquina
const andaMs = k => Math.max(900, Math.min(4200, (EMO ? window.Emocao.duracao(Math.abs(k)) : Math.abs(k)) * RITMO.casa));      // a peça sai com peso e freia no fim
// O aviso do que outra pessoa ou a máquina fez fica na tela o bastante para ser lido, antes do próximo. Quem fez a jogada aqui não precisa esperar por ela.
const fezAqui = e => { const q = e.q === undefined ? e.de : e.q; return q >= 0 && gente(q) && (modo === 'juntos' || q === meuLugar()); };
// Quem junta dinheiro hipoteca ou vende várias seguidas: é um aviso só, que vai somando. O histórico continua com uma linha para cada uma.
const SOMAM = new Set(['hipoteca', 'resgata', 'desfaz']);
let somando = null;                                                 // {t, q, n, v}: a sequência que está na tela agora
function somaCena(e) {
  if (!SOMAM.has(e.t)) { somando = null; return ''; }
  somando = somando && somando.t === e.t && somando.q === e.q ? { ...somando, n: somando.n + 1, v: somando.v + e.v } : { t: e.t, q: e.q, n: 1, v: e.v };
  return somando.n < 2 ? '' : `${nm0(e.q)} ${{ hipoteca: `hipotecou ${somando.n} propriedades e levantou`, resgata: `resgatou ${somando.n} propriedades por`, desfaz: `vendeu ${somando.n} obras e levantou` }[e.t]} ${rs(somando.v)}.`;
}
const leitura = (e, f) => !f || e.t === 'lance' || e.t === 'vez' || fezAqui(e) ? 0 : e.t === 'saiLeilao' ? 600 : Math.min(4000, 650 + 30 * f.length);
const duracao = e => Math.max(leitura(e, frase(e)), (RITMO[e.t] || 0) + (e.t === 'anda' ? andaMs(e.k) : e.t === 'preso' || e.t === 'visita' ? RITMO.pulo : 0)) + (EMO ? EMO.dura(e) : 0);
// Fila comprida é aparelho atrasado: corre até alcançar a mesa.
const RITMOS = [1.5, 1, .6];                                     // lento, normal e rápido: a mesa escolhe nas regras, e o administrador, nos ajustes do modo criador
const ritmoDe = o => o.ritmo !== undefined ? o.ritmo : o.rit !== undefined ? o.rit : 1;
const ritmoDaMesa = () => RITMOS[S ? ritmoDe(S.op) : 1];
const tempo = ms => ms * ritmoDaMesa() * (modo !== 'rede' && cfg.rapido ? DEPRESSA : 1) * (cenas.length > 8 ? .4 : 1);
const passoDe = ms => quieto() ? 0 : tempo(ms);                  // o que se mexe: nada, para quem pediu menos movimento
const pausa = ms => dorme(tempo(ms));                            // o que se lê: o mesmo tempo para todos
// g = a geração desta animação: se a mesa mudou no meio (desfazer, recarregar), a cena velha não escreve mais nada.
const noPote = e => e.t === 'paga' && e.para < 0 && ['imposto', 'carta'].includes(e.por) && !!vis && vis.pote !== undefined;
async function cena(e, g, pousou) {
  const mexe = f => { f(); if (T) semQuebrar(() => T.mostra(vis)); Bc.Conta.poe(vis.saldo, !quieto(), tempo(1)); pintaFila(); };
  const din = (i, v) => { if (i >= 0) vis.saldo[i] += v; };
  switch (e.t) {
    case 'vez': vis.vez = e.q; vis.rod = e.rod; mexe(() => {}); if (T) semQuebrar(() => { T.brilha(null); T.foca(vis.pos[e.q]); }); pinta($('#jogo-topo'), topo()); return pausa(modo !== 'juntos' && e.q === meuLugar() ? RITMO.minhaVez : RITMO.vez);
    case 'dados': som('dados'); mostraDados(e.a, e.b); return pausa(RITMO.dados);
    case 'anda': {
      if (T) { if (EMO) EMO.passos(e.k, passoDe(andaMs(e.k))); await semQuebrar(() => T.anda(e.q, e.de, e.para, e.k, passoDe(andaMs(e.k)))); }
      if (!T || quieto()) await pausa(900);
      if (g !== geracao) return undefined;
      vis.pos[e.q] = e.para; som(EMO ? 'pousa' : 'passo'); paraDados(); pousou();
      return pausa(fezAqui(e) ? RITMO.anda : RITMO.parou);
    }
    case 'preso': som('ruim'); if (T) await semQuebrar(() => T.pula(e.q, e.para, passoDe(RITMO.pulo))); if (g !== geracao) return undefined; mexe(() => { vis.pos[e.q] = e.para; vis.preso[e.q] = 1; }); return pausa(RITMO.preso);
    case 'visita': som('ruim'); if (T) await semQuebrar(() => T.pula(e.q, e.para, passoDe(RITMO.pulo))); if (g !== geracao) return undefined; mexe(() => { vis.pos[e.q] = e.para; }); return pausa(RITMO.visita);
    case 'solto': mexe(() => { vis.preso[e.q] = 0; }); return pausa(RITMO.solto);
    case 'segue': paraDados(); return pausa(RITMO.segue);
    case 'salario': som('entra'); voa(-1, e.q); mexe(() => din(e.q, e.v)); return pausa(RITMO.salario);
    case 'ganha': som('entra'); voa(-1, e.q); mexe(() => { din(e.q, e.v); if (e.por === 'feriado') vis.pote = 0; }); return pausa(RITMO.ganha);
    case 'paga': som(e.para === meuLugar() && modo !== 'juntos' ? 'entra' : 'sai'); voa(e.q, e.para); mexe(() => { din(e.q, -e.v); din(e.para, e.v); if (noPote(e)) vis.pote += e.v; }); return pausa(RITMO.paga);
    case 'compra': case 'arremata': som(e.t === 'compra' ? 'compra' : 'martelo'); voa(e.q, -1); mexe(() => { din(e.q, -e.v); vis.dono[e.c] = e.q; }); return pausa(RITMO.compra);
    case 'vaga': case 'obras': if (T) semQuebrar(() => T.brilha(e.c)); return pausa(RITMO[e.t]);
    case 'leilao': if (T) semQuebrar(() => { T.foca(e.c); T.brilha(e.c); }); return pausa(RITMO.leilao);
    case 'lance': som('lance'); return pausa(RITMO.lance);
    case 'constroi': som('compra'); mexe(() => { din(e.q, -e.v); vis.obra[e.c] = e.nv; }); if (T) { semQuebrar(() => T.foca(e.c)); await semQuebrar(() => T.cresce(e.c)); } return pausa(RITMO.constroi);
    case 'desfaz': mexe(() => { din(e.q, e.v); vis.obra[e.c] = e.nv; }); return pausa(RITMO.desfaz);
    case 'hipoteca': mexe(() => { din(e.q, e.v); vis.hip[e.c] = 1; }); return pausa(RITMO.hipoteca);
    case 'resgata': mexe(() => { din(e.q, -e.v); vis.hip[e.c] = 0; }); return pausa(RITMO.resgata);
    case 'troca': som('compra'); if (e.da.r) voa(e.de, e.para); if (e.quer.r) voa(e.para, e.de); mexe(() => { e.da.c.forEach(c => { vis.dono[c] = e.para; }); e.quer.c.forEach(c => { vis.dono[c] = e.de; }); din(e.de, e.quer.r - e.da.r); din(e.para, e.da.r - e.quer.r); }); return pausa(RITMO.troca);
    case 'criaRs': som(e.tira ? 'sai' : 'entra'); if (e.tira) voa(e.para, -1); else voa(-1, e.para); mexe(() => din(e.para, e.tira ? -e.v : e.v)); return pausa(RITMO.criaRs);
    case 'criaCasa': som('compra'); if (T) semQuebrar(() => T.foca(e.c)); mexe(() => {
      if (e.v) { M.GRUPOS[CASAS[e.c].g].forEach(c => { vis.obra[c] = 0; }); din(e.de, e.v); }
      vis.dono[e.c] = e.para; if (e.para < 0) vis.hip[e.c] = 0;
    }); return pausa(RITMO.criaCasa);
    case 'faliu': som('ruim'); mexe(() => { M.TITULOS.forEach(c => { if (vis.dono[c] === e.q) { vis.obra[c] = 0; vis.dono[c] = e.para; if (e.para < 0) vis.hip[c] = 0; } }); vis.vivo[e.q] = false; vis.saldo[e.q] = 0; din(e.para, e.v); }); return pausa(RITMO.faliu);
    case 'carta': som('lance'); return pausa(RITMO.carta);
    case 'alta': case 'ultima': som('vez'); return pausa(RITMO.alta);
    case 'divida': som('ruim'); return pausa(RITMO.divida);
    default: return RITMO[e.t] ? pausa(RITMO[e.t]) : undefined;
  }
}
/* ---------- o dinheiro na tela ---------- */

/* Nenhum pagamento de quem joga neste aparelho passa sem aparecer. Quando a cena passa, sai um aviso grande (mostraPago). Quando ela não passa
   (tela apagada, página recarregada, aparelho atrasado), o que mexeu no saldo fica anotado aqui e aparece na volta, até a pessoa tocar em Entendi.
   contas = { s: semente, n: até onde já se anotou, r: saldo de quando estava em dia mais o que a pessoa viu, itens: o que ela não viu, meus: o que viu há pouco, ev: os últimos
   acontecimentos anotados, para saber se a mesa voltou atrás } */
const LIDO = 1200;                                               // em ms: com menos tempo que isso na tela, não conta como visto
let mostrando = null;                                            // a cena que está na tela: { e, desde }
let contas = null, contasDe = '';
const gravaContas = () => { if (contas && contasDe) guarda.poe(contasDe + '-contas', contas); };
// Quanto este acontecimento mexeu no saldo de i.
function mexeu(e, i) {
  switch (e.t) {
    case 'paga': return (e.para === i ? e.v : 0) - (e.q === i ? e.v : 0);
    case 'salario': case 'ganha': case 'desfaz': case 'hipoteca': return e.q === i ? e.v : 0;
    case 'compra': case 'arremata': case 'constroi': case 'resgata': return e.q === i ? -e.v : 0;
    case 'troca': return e.de === i ? e.quer.r - e.da.r : e.para === i ? e.da.r - e.quer.r : 0;
    case 'faliu': return e.para === i ? e.v : 0;
    case 'criaRs': return e.para === i ? (e.tira ? -e.v : e.v) : 0;
    default: return 0;
  }
}
const igualA = (x, e) => !!x && x.t === e.t && x.q === e.q && x.de === e.de && x.para === e.para && x.c === e.c && x.v === e.v;
// O saldo até onde já se anotou: o que está na fila das cenas ainda vai aparecer.
const saldoAnotado = eu => S.saldo[eu] - S.ev.reduce((n, e) => n + (e.n > contas.n ? mexeu(e, eu) : 0), 0);
function viu(e) {
  if (!S || !contas || contas.s !== S.semente || e.n <= contas.n) return;
  const eu = contas.eu, meio = S.ev.filter(x => x.n > contas.n && x.n < e.n);      // se algum ficou para trás sem cena, não conta como visto
  contas.itens = contas.itens.concat(meio.filter(x => mexeu(x, eu)));
  if (mexeu(e, eu)) { contas.meus = contas.meus.concat(e).slice(-16); contas.r += mexeu(e, eu); }
  contas.ev = contas.ev.filter(x => x.n <= contas.n).concat(meio, e).slice(-40);
  contas.n = e.n;
  gravaContas();
}
function anotaNaoVisto() {
  const eu = modo === 'juntos' ? -1 : meuLugar();
  if (!S || eu < 0 || S.saldo[eu] === undefined) return;
  if (contasDe !== modo) { contas = guarda.le(modo + '-contas'); contasDe = modo; }
  if (!contas || contas.s !== S.semente || contas.eu !== eu || ![contas.itens, contas.meus, contas.ev].every(Array.isArray)) { contas = { s: S.semente, eu, n: S.evn, r: S.saldo[eu], itens: [], meus: [], ev: S.ev, falta: 0 }; gravaContas(); return; }
  if (mostrando) { if (!document.hidden && Date.now() - mostrando.desde >= LIDO) viu(mostrando.e); mostrando = null; }
  const mudou = ondeMudou(contas.ev, S.ev, contas.n, Math.max(S.evn, 0)), chave = [contas.n, contas.itens.length, contas.meus.length].join();
  if ((S.ev.length && S.ev[0].n > (mudou || contas.n + 1)) || (mudou && contas.ev.length && mudou < contas.ev[0].n)) contas.falta = 1;      // ficou fora tempo demais: a mesa só guarda os últimos acontecimentos
  if (mudou) {                                                   // a mesa voltou atrás: o que a pessoa já tinha visto e não valeu também se conta
    contas.itens = contas.itens.filter(e => e.desfeito || e.n < mudou).concat(contas.meus.filter(e => e.n >= mudou).map(e => ({ ...e, desfeito: 1 })));
    contas.meus = contas.meus.filter(e => e.n < mudou);
    contas.n = Math.min(contas.n, mudou - 1);
  }
  const novos = S.ev.filter(e => e.n > contas.n && mexeu(e, eu));
  for (const e of novos) { const k = contas.itens.findIndex(x => x.desfeito && igualA(x, e)); if (k >= 0) { contas.itens.splice(k, 1); contas.meus = contas.meus.concat(e).slice(-16); } else contas.itens.push(e); }      // foi desfeito e aconteceu igual de novo: valeu
  if (contas.itens.length > 30) contas.itens = contas.itens.slice(-30);
  contas.n = S.evn; contas.ev = S.ev;
  if (!contas.itens.length && !contas.falta) contas.r = S.saldo[eu];
  if (chave !== [contas.n, contas.itens.length, contas.meus.length].join()) gravaContas();
}
const comObra = c => { const n = CASAS[c].t === 'cidade' ? (vis || S).obra[c] : 0; return n ? `, com ${obraTxt(n)}` : ''; };
const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
// Por que o dinheiro andou, em poucas palavras.
function motivo(e) {
  switch (e.t) {
    case 'paga': return e.por === 'aluguel' ? `Aluguel ${com('d', e.c)}` : e.por === 'imposto' ? maiuscula(casa0(e.c)) : e.por === 'fianca' ? 'Liberação do Pátio' : e.por === 'obras' ? 'Carta: conserto das obras' : 'Carta';
    case 'salario': return e.em ? 'Parou na Partida' : 'Passou pela Partida';
    case 'ganha': return e.por === 'feriado' ? 'Pote do Feriado' : e.por === 'cidade' ? `${TEMA.grupos[e.g].nome} completa` : e.por === 'bonus' ? (e.c !== undefined ? casa0(e.c) : 'Casa que dá dinheiro') : 'Carta';
    case 'troca': return 'Negociação';
    case 'faliu': return `Falência de ${nm0(e.q)}`;
    case 'compra': return `Compra ${com('d', e.c)}`;
    case 'arremata': return `Leilão ${com('d', e.c)}`;
    case 'constroi': return `Obra ${com('n', e.c)}`;
    case 'desfaz': return `Venda de obra ${com('n', e.c)}`;
    case 'hipoteca': return `Hipoteca ${com('d', e.c)}`;
    case 'resgata': return `Resgate ${com('d', e.c)}`;
    case 'criaRs': return 'Modo criador';
    default: return '';
  }
}
const sinalRs = v => `${v < 0 ? '−' : '+'} ${rs(Math.abs(v))}`;
// O "Enquanto você não via" fica até a pessoa tocar em Entendi ou até a partida andar, o que vier antes, e nunca menos que o tempo de ler. contaDesde: desde quando está à vista.
let contaDesde = 0;
const contaLe = () => Math.min(8000, 2500 + 1300 * Math.min(8, contas ? contas.itens.length : 0));
const contaLida = () => { contaDesde = 0; if (contas && S) { contas.itens = []; contas.falta = 0; contas.r = saldoAnotado(contas.eu); gravaContas(); } };
function anuncioDinheiro() {
  if (!S || !contas || (!contas.itens.length && !(contas.falta && saldoAnotado(contas.eu) !== contas.r)) || tela !== 'jogo' || modo === 'juntos' || contas.s !== S.semente || (S.fase === 'fim' && !tocando)) return '';
  const eu = meuLugar();
  if (eu !== contas.eu) return '';
  const linha = e => {
    const v = mexeu(e, eu) * (e.desfeito ? -1 : 1), outro = e.t === 'paga' ? (e.para === eu ? e.q : e.para) : e.t === 'troca' ? (e.de === eu ? e.para : e.de) : -1;
    return `<li><b class="${v < 0 ? 'sai' : 'entra'}">${sinalRs(v)}</b><span>${esc(motivo(e))}${outro >= 0 ? `, ${v * (e.desfeito ? -1 : 1) > 0 ? 'de' : 'para'} ${nm(outro)}` : ''}${e.desfeito ? '. Não valeu: a ligação caiu e a mesa voltou' : ''}</span></li>`;
  };
  const v = contas.itens.slice(-8), resto = contas.itens.length - v.length, soma = saldoAnotado(eu) - contas.r, dito = v.reduce((n, e) => n + mexeu(e, eu) * (e.desfeito ? -1 : 1), 0);
  if (!contaDesde && !document.hidden) contaDesde = Date.now();
  return `<div class="cria-aviso conta"><h2>Enquanto você não via</h2><ul>${v.map(linha).join('')}${soma !== dito ? `<li><b class="${soma - dito < 0 ? 'sai' : 'entra'}">${sinalRs(soma - dito)}</b><span>${resto > 0 ? `Mais ${resto} ${plural(resto, 'movimento', 'movimentos')} antes` : contas.falta ? 'Movimentos mais antigos' : 'Outros movimentos'}</span></li>` : ''}</ul><p>Seu saldo: <b>${rs((vis || S).saldo[eu])}</b></p>${b('claro', 'conta-vi', 'Entendi')}</div>`;
}
// O aviso de cada pagamento, feito em banco.js: quem pagou, quem recebeu, quanto, por quê, e o saldo contando. Sobe do painel até embaixo da frase da mesa.
// Não segura a mesa: fica o tempo de ler enquanto ela anda.
function mostraPago(e) {
  if (document.hidden || tela !== 'jogo') return;
  const a = Bc.aviso(e), V = $('#pagos');
  if (!a || !V || !V.appendChild) return;
  const el = document.createElement('div');
  el.className = a.classe;
  el.desde = Date.now();                                        // Emocao.livre lê daqui há quanto tempo ele está na tela
  el.le = a.meu && !/curto/.test(a.classe) ? 3000 : 1500;       // o tempo de ler, que tiraAvisos respeita
  el.innerHTML = a.html;
  const r = lugarDosPagos();
  if (r) { V.style.top = r[0] + 'px'; V.style.left = r[1] + 'px'; V.style.width = r[2] + 'px'; const p = $('#painel').getBoundingClientRect(); V.style.setProperty('--sobe', Math.round(Math.max(40, Math.min(320, p.top - r[0] - 60))) + 'px'); }
  while (V.children && V.children.length > 1) V.children[0].remove();      // dois por vez: o terceiro tira o mais antigo
  V.appendChild(el);
  Bc.Conta.escreve(el);
  setTimeout(() => el.remove(), (a.meu ? 5200 : 2600) * ritmoDaMesa());
}
const tiraPagos = () => { const V = $('#pagos'); if (V && V.replaceChildren) V.replaceChildren(); };
/* Nenhum aviso fica na tela depois que a partida anda. Antes da próxima jogada saem o aviso do dinheiro, o "Enquanto você não via" e o cartão grande. Quem ainda não teve tempo
   de ler tem: as cenas deste aparelho esperam o que falta, e a mesa não. Quem tocou para jogar já leu, e não espera. */
const SEGUIU = new Set(['vez', 'dados', 'leilao', 'cobranca', 'divida', 'propoe', 'fim']);
async function tiraAvisos(e, g) {
  const eu = modo === 'juntos' ? -1 : meuLugar(), V = $('#pagos'), temConta = !!anuncioDinheiro();
  if (e.t === 'propoe' && e.para !== eu) return;
  if (ui.dlg && ui.dlg.t === 'cartao' && !['cobranca', 'divida'].includes(e.t)) { ui.dlg = null; desenha(); }      // com conta a pagar, quem fecha o cartão é a tranca da tela
  if (e.t === 'propoe') return;
  const falta = () => Math.max(0, ...[...(V && V.children || [])].map(x => tempo(x.le || 0) - (Date.now() - x.desde)), temConta ? contaLe() - (Date.now() - contaDesde) : 0);
  if (!(e.t === 'dados' && fezAqui(e)) && falta() > 0) await dorme(Math.min(9000, falta()));
  if (g !== geracao || document.hidden) return;
  tiraPagos();
  if (temConta && anuncioDinheiro() && (e.t !== 'cobranca' || Date.now() - contaDesde >= contaLe())) { contaLida(); desenha(); }
}
// Embaixo da frase da mesa; com uma folha aberta, no alto da tela, por cima dela.
function lugarDosPagos() {
  const a = $('#tab'), b = $('#tab-topo');
  if (!a || !b || !a.getBoundingClientRect || !b.getBoundingClientRect) return null;
  const R = a.getBoundingClientRect(), T0 = b.getBoundingClientRect();
  if (!R.width || ui.folha || ui.dlg) { const w = Math.min(460, innerWidth - 16); return [Math.max(8, R.top || 8), (innerWidth - w) / 2, w]; }
  const w = Math.min(460, R.width - 16);
  return [Math.min(T0.bottom + 6, R.top + R.height * .55), R.left + (R.width - w) / 2, w];
}
// Notinhas voando de um cartão para o outro. -1 é o banco, no meio do tabuleiro.
function voa(de, para) {
  if (quieto() || document.hidden || tela !== 'jogo' || ui.geral) return;
  const onde = i => {
    const el = i < 0 ? $('#tab') : (modo !== 'juntos' && i === meuLugar() && $('#painel .cartao')) || document.querySelector(`#fila [data-q="${i}"]`) || $('#painel .cartao');
    if (!el || !el.getBoundingClientRect) return null;
    const r = el.getBoundingClientRect();
    return r.width ? [Math.max(20, Math.min(innerWidth - 20, r.left + r.width / 2)), i < 0 ? r.top + r.height * .3 : r.top + r.height / 2] : null;
  };
  const a = onde(de), b = onde(para);
  if (!a || !b) return;
  const V = $('#voo'), longe = Math.hypot(b[0] - a[0], b[1] - a[1]), alto = Math.min(110, 46 + longe * .16), Q = 14;
  for (let i = 0; i < 5; i++) {
    const n = document.createElement('i');
    n.style.backgroundImage = nota(i % 3);
    V.appendChild(n);
    if (!n.animate) { n.remove(); return; }
    // papel de verdade: sobe no impulso, plana, balança de lado e vira no ar antes de chegar
    const lado = i % 2 ? 1 : -1, fase = i * 1.7, abre = (i - 2) * 15, quadros = [];
    for (let q = 0; q <= Q; q++) {
      const t = q / Q, k = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, ar = Math.sin(Math.PI * t), bal = Math.sin(t * 7.5 + fase) * ar;
      const x = a[0] + (b[0] - a[0]) * k + abre * ar + bal * 13, y = a[1] + (b[1] - a[1]) * k - alto * ar * (.8 + .1 * i) + Math.cos(t * 7.5 + fase) * 6 * ar;
      quadros.push({ offset: t, opacity: t === 0 || t === 1 ? 0 : 1, transform: `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotateZ(${(lado * 16 * ar + bal * 20).toFixed(1)}deg) rotateX(${(lado * 200 * k + bal * 34).toFixed(1)}deg) rotateY(${(bal * 42).toFixed(1)}deg) scale(${(1 - .35 * t * t).toFixed(3)})` });
    }
    const an = n.animate(quadros, { duration: passoDe(RITMO.voo) * 1.1, delay: i * 60, easing: 'linear', fill: 'both' });
    an.onfinish = an.oncancel = () => n.remove();
    setTimeout(() => n.remove(), 2900);
  }
}
// A nota do jogo, desenho próprio: a capivara no meio, em três cores.
const NOTAS = [];
function nota(i) {
  if (NOTAS[i]) return NOTAS[i];
  const [f, c, e] = [['#dff1e2', '#7cbd92', '#1e6b43'], ['#dcebf6', '#82b3d6', '#1f5480'], ['#fbeed0', '#dcb765', '#80560f']][i], ondas = [0, 1, 2, 3, 4, 5].map(k => `M2 ${5 + k * 4.4}q13-5 26 0t26 0t26 0t26 0`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 52"><rect width="108" height="52" rx="3" fill="${f}"/><path d="${ondas}" transform="translate(0 8)" fill="none" stroke="${c}" stroke-width=".9" opacity=".8"/><rect x="3" y="3" width="102" height="46" rx="2" fill="none" stroke="${e}" stroke-width="1.6"/><ellipse cx="54" cy="26" rx="21" ry="19" fill="${f}" stroke="${e}" stroke-width="1.600"/><path transform="translate(39.600 11.600) scale(1.2)" fill="${e}" fill-rule="evenodd" d="${Arte.PECAS[0].d}"/><g fill="${e}"><rect x="8" y="8" width="13" height="8" rx="1.500"/><rect x="87" y="36" width="13" height="8" rx="1.500"/><circle cx="92" cy="13" r="4.500"/><circle cx="16" cy="39" r="4.500"/></g></svg>`;
  return NOTAS[i] = `linear-gradient(100deg,rgb(255 255 255/.55),rgb(255 255 255/0) 30%,rgb(21 32 43/.14) 52%,rgb(255 255 255/.28) 74%,rgb(21 32 43/.1)),url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const PONTOS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const faceDado = n => `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="1.500" y="1.500" width="45" height="45" rx="10" fill="#fff" stroke="#15202B" stroke-width="2"/>${PONTOS[n].map(p => `<circle cx="${12 + (p - 1) % 3 * 12}" cy="${12 + Math.floor((p - 1) / 3) * 12}" r="4.600" fill="#15202B"/>`).join('')}</svg>`;
let giraDados = 0;
// Na mesa em 3D os dados são de verdade: caem e rolam no tabuleiro (T.agitaDados, T.dados e T.guardaDados, em mesa.js). Sem 3D, ou com menos movimento, os desenhados.
const naMesa = f => { if (!T || !T.dados || quieto()) return false; try { return !!f(T); } catch { return false; } };
function rolaDados() {                                           // giram até o resultado chegar
  if (naMesa(m => m.agitaDados())) return;
  const el = $('#dados');
  el.hidden = false; el.classList.add('girando');
  clearInterval(giraDados);
  const f = () => { el.innerHTML = faceDado(1 + Math.floor(Math.random() * 6)) + faceDado(1 + Math.floor(Math.random() * 6)); };
  f(); giraDados = setInterval(f, 90);
}
function escondeDados() { clearInterval(giraDados); giraDados = 0; const el = $('#dados'); if (!el.hidden) { el.hidden = true; el.classList.remove('girando'); } }
function paraDados() { escondeDados(); if (T && T.guardaDados) semQuebrar(() => T.guardaDados()); }
function mostraDados(a, b) {
  if (naMesa(m => m.dados(a, b, passoDe(RITMO.giro) * 1.15))) { escondeDados(); return; }
  rolaDados();
  const g = geracao;
  setTimeout(() => { if (g !== geracao) return; clearInterval(giraDados); const el = $('#dados'); el.classList.remove('girando'); el.innerHTML = faceDado(a) + faceDado(b); }, passoDe(RITMO.giro));
}

const daMesa = () => S || { op: M.TAB > 1 ? { tab: M.TAB } : {} };      // sem partida na tela, os textos usam os valores de uma partida nova
const nm0 = i => S && S.eq[i] ? S.eq[i].nome : '';
const nm = i => esc(nm0(i));
const casa0 = c => CASAS[c].nome;
// O artigo de cada casa: a Av. Brasil, o Cristo, as Marinas. com('n', c) = 'na Av. Brasil'; com('d', c) = 'do Cristo'; com('', c) = 'as Marinas'.
const artigo = c => /^(Termas|Marinas|Cataratas)/.test(casa0(c)) ? 'as' : /^(Vaquinha|Rua|Av\.|Sorte|Santa|Ilha|Vila|Catedral|Ponte|Usina|Orla|Blitz|Partida|Coamo|Havan|Apple|Fancar|Restituição)/.test(casa0(c)) ? 'a' : 'o';
const com = (p, c) => `${p}${artigo(c)} ${casa0(c).replace(/^O /, '')}`;
const ondeEsta = i => S.preso[i] ? 'preso no Pátio' : com('n', S.pos[i]);
const listaCasas = l => l.c.map(casa0).concat(l.r ? [rs(l.r)] : [], l.p ? [l.p === 1 ? 'uma carta de liberação' : `${l.p} cartas de liberação`] : []);
// Dados iguais pela segunda vez na mesma vez: nas partidas de agora, não dão outra jogada.
function deNovo(e) {
  if (e.a !== e.b || !M.tabela(S).uma) return false;
  for (let k = S.ev.findIndex(x => x.n === e.n) - 1; k >= 0 && S.ev[k].t !== 'vez'; k--) if (S.ev[k].t === 'dados') return S.ev[k].a === S.ev[k].b;
  return false;
}
// Um acontecimento em palavras, para a faixa do tabuleiro e para o histórico.
function frase(e) {
  const q = nm0(e.q);
  switch (e.t) {
    case 'ganhou': return `${q} começa com ${com('', e.c)}.`;
    case 'vez': return `Vez de ${q}.`;
    case 'dados': return `${q} tirou ${e.a} e ${e.b}${deNovo(e) ? ' de novo. Só vale uma jogada extra' : ''}.`;
    case 'anda': return CASAS[e.para].t === 'carta' ? '' : CASAS[e.para].t === 'patio' ? `${q} está no Pátio do Detran, só de visita.` : `${q} parou ${com('n', e.para)}.`;
    case 'salario': return `${q} ${e.em ? 'parou na' : 'passou pela'} Partida e recebeu ${rs(e.v)}.`;
    case 'vaga': return `À venda: ${casa0(e.c)}.`;
    case 'obras': return `${q} pode construir em ${TEMA.grupos[CASAS[e.c].g].nome}.`;
    case 'compra': return `${q} comprou ${com('', e.c)} por ${rs(e.v)}.`;
    case 'semAluguel': return `${q} não paga aluguel: a propriedade está hipotecada.`;
    case 'paga': return e.por === 'aluguel' ? `${q} pagou ${rs(e.v)} de aluguel a ${nm0(e.para)}.` : e.para >= 0 ? `${q} pagou ${rs(e.v)} a ${nm0(e.para)}.` : e.por === 'imposto' ? `${q} pagou ${rs(e.v)} de ${casa0(e.c)}.` : e.por === 'fianca' ? `${q} pagou ${rs(e.v)} pela liberação.` : `${q} pagou ${rs(e.v)}.`;
    case 'ganha': return e.por === 'feriado' ? `${q} parou no Feriado e levou o pote: ${rs(e.v)}.` : e.por === 'cidade' ? `${q} completou ${TEMA.grupos[e.g].nome} e recebeu ${rs(e.v)} do banco.` : `${q} recebeu ${rs(e.v)}.`;
    case 'carta': return `${q} tirou uma carta.`;
    case 'semObra': return `${q} não tem obras para consertar.`;
    case 'passe': return `${q} guardou uma carta de liberação.`;
    case 'preso': return `${q} foi para o Pátio do Detran.`;
    case 'visita': return `${q} foi ao Pátio do Detran e é a primeira vez: só um aviso. Na próxima, fica lá.`;
    case 'solto': return e.como === 'iguais' ? `${q} tirou dados iguais e saiu do Pátio.` : e.como === 'carta' ? `${q} usou a carta e saiu do Pátio.` : e.como === 'terceira' ? `${q} saiu na terceira tentativa.` : `${q} saiu do Pátio.`;
    case 'segue': return `${q} continua no Pátio.`;
    case 'leilao': return `Leilão ${com('d', e.c)}.`;
    case 'lance': return `${q} deu ${rs(e.v)}.`;
    case 'saiLeilao': return `${q} saiu do leilão.`;
    case 'arremata': return `${q} levou ${com('', e.c)} por ${rs(e.v)}.`;
    case 'semLance': return `Ninguém quis ${com('', e.c)}.`;
    case 'constroi': return e.nv === 5 ? `${q} fez um hotel ${com('n', e.c)}.` : `${q} construiu ${com('n', e.c)}.`;
    case 'desfaz': return `${q} vendeu uma obra ${com('d', e.c)}.`;
    case 'hipoteca': return `${q} hipotecou ${com('', e.c)}.`;
    case 'resgata': return `${q} resgatou ${com('', e.c)}.`;
    case 'propoe': return e.contra ? `${nm0(e.de)} respondeu a ${nm0(e.para)} com outra oferta.` : `${nm0(e.de)} fez uma proposta a ${nm0(e.para)}.`;
    case 'propFim': return e.por === 'recusou' ? `${nm0(e.para)} não aceitou a proposta de ${nm0(e.de)}.` : e.por === 'retirou' ? `${nm0(e.de)} retirou a proposta.` : `A proposta de ${nm0(e.de)} a ${nm0(e.para)} caiu.`;
    case 'troca': return `${nm0(e.de)} deu ${junta(listaCasas(e.da))}, e ${nm0(e.para)} deu ${junta(listaCasas(e.quer))}.`;
    case 'cobranca': return `${q} deve ${rs(e.v)} a ${nm0(e.para)}: ${motivo({ ...e, t: 'paga' }).toLowerCase() === 'carta' ? 'carta' : `aluguel ${com('d', e.c)}`}.`;
    case 'divida': return `${q} precisa de ${rs(e.v)} para pagar ${e.para >= 0 ? nm0(e.para) : 'o banco'}.`;
    case 'faliu': return `${e.quis ? `${q} saiu da partida.` : `Falência de ${q}.`} ${e.para >= 0 ? `Tudo fica com ${nm0(e.para)}.` : 'As propriedades voltam a ficar à venda.'}`;
    case 'alta': return `Alta temporada: os aluguéis agora valem ${String(e.m).replace('.', ',')} vezes.`;
    case 'ultima': return S.op.fim === 'falencia' ? `Veio a ${ordinal(S.op.falidos)} falência. Esta é a última rodada.` : S.op.fim === 'rodadas' ? 'Esta é a última rodada.' : 'O tempo acabou. Esta é a última rodada.';
    case 'assume': return e.mudo ? '' : `A máquina assumiu o lugar de ${q}.`;
    case 'volta': return '';
    case 'modoCriador': return S.op.criador === 1 ? `Modo criador ligado: ${q} pode dar e tirar dinheiro e imóveis.` : AVISO_CRIADOR;
    case 'criaRs': case 'criaCasa': return 'Modo criador: ' + fraseCria(e);
    case 'desfez': return 'A última jogada foi desfeita.';
    case 'fim': return `Fim da partida. Vitória de ${junta(e.venc.map(nm0))}.`;
    default: return '';
  }
}

/* ---------- modo criador ---------- */
// Quem abre a partida faz os ajustes antes de começar, e só essa pessoa os vê. Quando a partida começa, tudo trava.
// AVISO_CRIADOR aparece em todos os aparelhos, na espera e na mesa, sempre que o modo está ligado. Não há opção de esconder.
// O botão Criador e o anúncio de cada mexida são só das partidas começadas na versão 52 (S.op.criador === 1), até elas acabarem.

const AVISO_CRIADOR = 'Modo criador ligado: o administrador pode ter mexido nas regras e na sorte.';
const VE_AJUSTES = 88;                                           // a primeira versão com as regras de agora (fim por falência ou rodadas, aluguel que sobe, nível por máquina e dinheiro das casas), que página mais velha não entende: a sala espera todos recarregarem, para ninguém jogar com valores antigos
const NIVEL_SORTE = ['', 'um pouco de sorte', 'boa sorte', 'muita sorte'], num1 = x => (x / 10).toFixed(1).replace('.', ',');      // níveis: só nas partidas começadas antes do número
const NOME_ALUG = ['Normal', 'Alto', 'Roubado'], NOME_RITMO = ['Lento', 'Normal', 'Rápido'];
const NOME_PUXA = { lojas: 'Lojas Fancar', empresas: 'Empresas', beira: 'Beira-Rio', dinheiro: 'Casas que dão dinheiro' };
const ajustando = () => tela === 'sala' ? mando() && !!P && !P.S && !!P.op.criador : (tela === 'juntos' || tela === 'solo') && cfg.criador;
const aj = () => Sala.ajHoje(tela === 'sala' ? P.op.aj : cfg.aj);      // com as casas no tabuleiro de agora, mesmo se a sala veio de uma página antiga
function mudaAj(campos) { const novo = { ...aj(), ...campos }; if (tela === 'sala') atualizaSala({ aj: novo }); else cfg.aj = novo; desenha(); }
function mudaPessoa(k, campos) { const g = { ...(aj().gente || {}) }; g[k] = { ...(g[k] || {}), ...campos }; mudaAj({ gente: g }); }
// Quem está na lista para jogar, na ordem dos lugares. k = a chave dos ajustes dessa pessoa.
function participantes() {
  if (tela === 'sala') { const n = P.gente.map(g => g.nome).concat(Sala.nomesDeMaquina(P.gente.map(g => g.nome), P.maquinas)), pc = Sala.pecas(P.gente, n.length); return Sala.chaves(P).map((k, i) => ({ k, nome: n[i], peca: pc[i] })); }
  if (tela === 'juntos') { let m = 0; const robos = nomesDasMaquinas(cfg.lugares.map((x, i) => x.maq ? '' : nomeDoLugar(i)).filter(Boolean), MAX); return cfg.lugares.map((x, i) => ({ k: x.k, nome: x.maq ? robos[m++] : nomeDoLugar(i), peca: x.peca })); }
  const pc = Sala.pecas([{ pc: cfg.peca }], cfg.robos + 1), eu = nome || SUGERIDOS[0];
  return [eu, ...nomesDasMaquinas([eu], cfg.robos)].map((x, i) => ({ k: i ? 'm' + (i - 1) : 'eu', nome: x, peca: pc[i] }));
}
const dele = k => (aj().gente || {})[k] || {};
const donoNaLargada = (c, v = participantes()) => v.find(p => (dele(p.k).casas || []).includes(c));
const saldoNaLargada = k => dele(k).rs === undefined ? aj().saldo || TEMA.saldo : dele(k).rs;
// As casas que dá para marcar para a sorte, em grupos: as lojas, as empresas, as que dão dinheiro, cada cidade e o resto.
const PADRAO = 'as lojas Fancar, as empresas e o Beira-Rio';
function gruposDeCasas() {
  const daDinheiro = c => c.t === 'bonus' || c.t === 'partida' || (c.t === 'descanso' && !!c.novo);
  const de = f => CASAS.map((c, i) => f(c) ? i : -1).filter(i => i >= 0), g = (nome, casas) => ({ nome, casas });
  return [g('Lojas Fancar', de(c => c.t === 'loja')), g('Empresas', de(c => c.t === 'empresa')), g('Casas que dão dinheiro', de(daDinheiro)),
    ...M.GRUPOS.map((v, i) => g(TEMA.grupos[i].nome, v)).reverse(), g('Outras casas', de(c => !c.preco && !daDinheiro(c)))];
}
function alvosEmPalavras(v) {
  const x = []; let sobra = v.slice();
  for (const g of gruposDeCasas()) if (g.casas.every(c => v.includes(c))) { x.push(g.nome); sobra = sobra.filter(c => !g.casas.includes(c)); }
  return junta(x.concat(sobra.map(casa0)).filter((n, i, w) => w.indexOf(n) === i));
}
// Os ajustes em palavras. o = as opções da partida (em listas, na ordem dos lugares); nomes = os nomes nessa ordem.
function ajustesEmPalavras(o, nomes) {
  const v = []; let semAlvo = false;
  if (o.saldo !== undefined && o.saldo !== TEMA.saldo) v.push(`Cada um começa com ${rs(o.saldo)}.`);
  if (o.volta !== undefined && o.volta !== TEMA.salario) v.push(`Cada volta no tabuleiro dá ${rs(o.volta)}.`);
  if (o.alug) v.push(`Aluguel ${NOME_ALUG[o.alug].toLowerCase()}.`);
  if (o.parada !== undefined) v.push(o.parada === 1 ? 'Parar na Partida paga o mesmo que passar.' : `Parar na Partida paga ${o.parada} vezes a passagem.`);
  if (o.pote === 0) v.push('O Feriado não paga nada.');
  if (o.fecha !== undefined) v.push(o.fecha ? `Completar uma cidade dá ${rs(o.fecha)}.` : 'Completar uma cidade não dá dinheiro.');
  if (o.casas) { const m = valorDasCasas(o.casas); M.casasDoBanco().filter(c => m.has(c.k)).forEach(c => v.push(`${c.nome}: ${m.get(c.k) ? `${c.t === 'bonus' ? 'recebe' : 'paga'} ${rs(m.get(c.k))}` : 'não vale nada'}.`)); }
  if (o.ritmo !== undefined && o.ritmo !== 1) v.push(`Ritmo ${NOME_RITMO[o.ritmo].toLowerCase()}.`);
  nomes.forEach((n, i) => {
    const l = (o.larg || [])[i] || {}, s = (o.sorte || [])[i] || 0, t = (o.sx || [])[i] || 10, x = [];
    if (l.rs !== undefined) x.push(`começa com ${rs(l.rs)}`);
    if (l.casas && l.casas.length) x.push(`larga com ${junta(l.casas.map(casa0))}`);
    const alvo = (o.alvo || [])[i] || [];
    if (s) x.push(`tem ${NIVEL_SORTE[s]}`); else if (t !== 10) { x.push(`tem sorte ${num1(t)}${alvo.length ? ` para ${alvosEmPalavras(alvo)}` : ''}`); semAlvo = semAlvo || !alvo.length; }
    if (x.length) v.push(`${n} ${junta(x)}.`);
  });
  if (semAlvo) v.push(`Sem casa marcada, a sorte vale para ${PADRAO}.`);
  if ((o.sorte || []).some(Boolean)) v.push(`A sorte puxa para ${junta((o.puxa || M.PUXA.slice(0, 3)).map(x => NOME_PUXA[x].replace(/^[LEC](?!\S*-)/, y => y.toLowerCase())))}.`);
  return v;
}
const listaDeAjustes = (o, nomes) => { const v = ajustesEmPalavras(o, nomes); return v.length ? `<ul class="numeros">${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="nota">Nada foi mexido.</p>'; };
// O que a sala de espera mostra a todos: o aviso, sempre; os ajustes, só se quem criou a sala quiser.
const avisoDoModo = () => `<div class="aviso fixo"><p>${AVISO_CRIADOR}</p>${(P.op.aj || {}).mostra ? listaDeAjustes(Sala.ajustes(P.op.aj, Sala.chaves(P)), participantes().map(p => p.nome)) : ''}</div>`;
function gAjustes() {
  const v = participantes(), a = aj(), f = ui.folha, quatro = (acao, lista, atual, txt = x => rs(x)) => `<div class="quatro">${lista.map(x => op(acao, x, x === atual, txt(x))).join('')}</div>`;
  const quem = f.k !== undefined && v.find(p => p.k === f.k);
  if (quem) {
    const d = dele(quem.k), meus = d.casas || [], alvo = d.alvo || [], r = saldoNaLargada(quem.k);
    return { titulo: esc(quem.nome), volta: ['aj-volta'], corpo: `
    <section class="lado"><h3>Dinheiro na largada</h3><p class="din-txt" role="status">${rs(r)}</p><div class="din-b">${[-500, -100, 100, 500].map(x => `<button type="button" class="op" data-a="aj-rs" data-x="${x}" data-repete="1" aria-label="${x > 0 ? 'Aumentar' : 'Diminuir'} ${rs(Math.abs(x))}"><b>${x > 0 ? '+' : '−'}${Math.abs(x)}</b></button>`).join('')}</div></section>
    <section class="lado"><h3>Sorte</h3><p class="din-txt sorte-txt" role="status">${num1(d.sx || 10)}</p><div class="din-b">${[-10, -1, 1, 10].map(x => `<button type="button" class="op" data-a="aj-sx" data-x="${x}" data-repete="1" aria-label="${x > 0 ? 'Aumentar' : 'Diminuir'} ${num1(Math.abs(x))}"><b>${x > 0 ? '+' : '−'}${num1(Math.abs(x))}</b></button>`).join('')}</div>${quatro('aj-sorte', [5, 10, 12, 15, 20, 25, 30, 50], d.sx || 10, num1)}<p class="nota">1,0 é a sorte normal. Acima disso, a pessoa para mais nas casas marcadas aqui embaixo e nas cidades dela, escapa da blitz, dos impostos e das marcadas que já são de outra, tira cartas melhores e números maiores, repete mais os dados e larga na frente. Abaixo, é o contrário.</p></section>
    <section class="lado"><h3>Casas que a sorte procura</h3><p class="nota">${(d.sx || 10) === 10 ? 'Com a sorte em 1,0, marcar não muda nada: mude a sorte também. ' : ''}${alvo.length ? `${alvo.length === 1 ? 'Uma marcada' : alvo.length + ' marcadas'}. Enquanto a casa está livre ou é da pessoa, a sorte leva a ela. Se outra comprar, a sorte ajuda a escapar.` : `Nenhuma marcada: valem ${PADRAO}. Marque um grupo inteiro, ou abra e escolha uma casa só.`}</p>
    <ul class="marca grupos">${gruposDeCasas().map((g, i) => { const n = g.casas.filter(c => alvo.includes(c)).length, aberto = f.g === i; return `<li><div class="dupla"><button type="button" role="checkbox" aria-checked="${n === g.casas.length ? 'true' : n ? 'mixed' : 'false'}" data-a="aj-alvos" data-x="${i}" style="--c:${corFundo(g.casas[0]) || 'var(--tinta2)'}"><i></i><span><b>${esc(g.nome)}</b><small>${n ? `${n} de ${g.casas.length} marcadas` : `${g.casas.length} casas`}</small></span></button><button type="button" class="abre" data-a="aj-abre" data-x="${i}" aria-expanded="${aberto}" aria-label="${aberto ? 'Fechar' : 'Abrir'} ${esc(g.nome)}">${Arte.traco(aberto ? 'menos' : 'mais', 22)}</button></div>${aberto ? `<ul>${g.casas.map(c => `<li><button type="button" role="checkbox" aria-checked="${alvo.includes(c)}" data-a="aj-alvo" data-x="${c}" style="--c:${corFundo(c) || 'var(--tinta2)'}"><i></i><span><b>${esc(casa0(c))}</b></span></button></li>`).join('')}</ul>` : ''}</li>`; }).join('')}</ul></section>
    <section class="lado"><h3>Imóveis na largada</h3><p class="nota">Toque para dar ou tirar.${(tela === 'sala' ? P.op : cfg).regra === 'rapida' ? ' Na regra rápida, contam nos 2 da largada.' : ''} ${meus.length ? `Com ${meus.length} agora.` : 'Nenhum por enquanto.'}</p><ul class="marca">${M.TITULOS.map(c => { const x = donoNaLargada(c, v), eh = x && x.k === quem.k; return `<li><button type="button" role="checkbox" aria-checked="${!!eh}" data-a="aj-casa" data-x="${c}" style="--c:${corFundo(c)}"><i></i><span><b>${esc(casa0(c))}</b><small>${esc(tipoTxt(c))}${x && !eh ? `. Está com ${esc(x.nome)}` : ''}</small></span><em>${rs(CASAS[c].preco)}</em></button></li>`; }).join('')}</ul></section>` };
  }
  return { titulo: 'Ajustar a partida', corpo: `<p class="nota">${modo === 'rede' ? 'Só você vê estes ajustes.' : 'Estes ajustes só aparecem aqui.'} Quando a partida começa, tudo trava, até para você.</p>
  <section class="lado"><h3>Cada pessoa</h3><p class="nota">Toque em alguém para mudar o dinheiro, a sorte e os imóveis da largada.</p><div class="com-quem">${v.map(p => { const d = dele(p.k), n = (d.casas || []).length; return `<button type="button" data-a="aj-quem" data-x="${esc(p.k)}">${Arte.ficha(p.peca, 30)}<span><b>${esc(p.nome)}</b><small>${rs(saldoNaLargada(p.k))}, sorte ${num1(d.sx || 10)}, ${n} ${plural(n, 'imóvel', 'imóveis')}</small></span></button>`; }).join('')}</div></section>
  <section class="lado"><h3>Dinheiro de todos na largada</h3>${quatro('aj-saldo', [1000, 1500, 2000, 3000], a.saldo || TEMA.saldo)}</section>
  <section class="lado"><h3>Dinheiro a cada volta</h3>${quatro('aj-volta-rs', [100, 200, 300, 400], a.volta === undefined ? TEMA.salario : a.volta)}<p class="nota">Vale para quem passa pela Partida. Quem para bem nela recebe ${rs((a.parada || TEMA.tabelas[M.TAB].parada || 1) * (a.volta === undefined ? TEMA.salario : a.volta))}.</p></section>
  <section class="lado"><h3>Aluguel</h3><div class="tres">${NOME_ALUG.map((x, i) => op('aj-alug', i, (a.alug || 0) === i, x, ['Como está', 'Uma vez e meia', 'O dobro'][i])).join('')}</div></section>
  ${ajustaCasas(a, quatro)}
  <section class="lado"><h3>Ritmo da mesa</h3><div class="tres">${NOME_RITMO.map((x, i) => op('aj-ritmo', i, (a.ritmo === undefined ? ritmoDe(tela === 'sala' ? P.op : cfg) : a.ritmo) === i, x)).join('')}</div></section>
  ${modo === 'rede' ? `<section class="lado"><h3>A sala de espera mostra os ajustes?</h3><div class="duas">${op('aj-mostra', 0, !a.mostra, 'Não', 'Só o aviso de que o modo está ligado')}${op('aj-mostra', 1, a.mostra, 'Sim', 'Todos leem o que mudou')}</div></section>` : ''}
  <section class="lado"><h3>No fim da partida</h3><div class="duas">${op('aj-revela', 1, a.revela !== 0, 'Revelar', 'O resultado conta o que mudou')}${op('aj-revela', 0, a.revela === 0, 'Não revelar', 'Fica só o aviso')}</div></section>
  ${b('liso', 'aj-zera', 'Voltar tudo ao normal')}`, pe: b('prim', 'fecha', 'Pronto') };
}


const VE_CRIADOR = 52;                                           // páginas mais velhas não sabem mostrar o anúncio: com uma delas na mesa, o modo espera
function fraseCria(e) {
  const q = nm0(e.q), a = i => i === e.q ? 'para si' : `a ${nm0(i)}`, d = i => i === e.q ? 'de si' : `de ${nm0(i)}`;
  if (e.t === 'criaRs') return e.tira ? `${q} tirou ${rs(e.v)} ${d(e.para)}.` : e.para === e.q ? `${q} pegou ${rs(e.v)} para si.` : `${q} deu ${rs(e.v)} a ${nm0(e.para)}.`;
  const obras = e.v ? ` As obras da cidade voltaram ao banco, e ${nm0(e.de)} recebeu ${rs(e.v)}.` : '';
  return (e.para < 0 ? `${q} tirou ${com('', e.c)} ${d(e.de)} e devolveu ao banco.` : e.de < 0 ? (e.para === e.q ? `${q} pegou ${com('', e.c)} para si.` : `${q} deu ${com('', e.c)} a ${nm0(e.para)}.`) : `${q} tirou ${com('', e.c)} ${d(e.de)} e deu ${a(e.para)}.`) + obras;
}
const podeMexer = () => { const i = S ? M.criador(S) : -1; return i >= 0 && S.fase !== 'fim' && S.eq[i].tipo === 'gente' && !voltando() && (modo !== 'rede' || Sala.assento(P, meuId) === i); };
const paginasVelhas = (min = VE_CRIADOR) => modo !== 'rede' || !P ? [] : pares.filter(p => !p.fora && !(p.ve >= min) && P.gente.some(g => g.id === p.id)).map(p => P.gente.find(g => g.id === p.id).nome);
const recarreguem = v => `${esc(junta(v))} ${v.length > 1 ? 'precisam' : 'precisa'} recarregar a página do jogo: a que está aberta é antiga.`;
// O anúncio fica na tela até a pessoa tocar em Entendi, e volta se a página for recarregada antes disso.
let criaVisto = guarda.le('cria') || {};
function anuncio() { return anuncioCriador() || anuncioDinheiro(); }
function anuncioCriador() {
  if (!S || !S.op.criador || tela !== 'jogo' || S.fase === 'fim') return '';
  if (criaVisto.s !== S.semente) criaVisto = { s: S.semente, k: -1 };
  if (S.op.criador === 2) return criaVisto.k >= 0 || modo === 'solo' ? '' : `<div class="cria-aviso"><h2>${Arte.traco('coroa', 20)}Modo criador</h2><p>${AVISO_CRIADOR}</p>${b('claro', 'cria-vi', 'Entendi')}</div>`;
  const eu = modo === 'juntos' ? -2 : meuLugar(), i = M.criador(S), liga = criaVisto.k < 0;
  const novas = (S.cria || []).filter(e => e.k > criaVisto.k && e.q !== eu).reverse();
  if (!liga && !novas.length) return '';
  const resto = novas.length - 3;
  return `<div class="cria-aviso"><h2>${Arte.traco('coroa', 20)}Modo criador</h2>${novas.length ? `<ul>${novas.slice(0, 3).map(e => `<li>${esc(fraseCria(e))}</li>`).join('')}</ul>${resto > 0 ? `<p>E mais ${resto} ${plural(resto, 'mexida', 'mexidas')}. Estão todas no Histórico.</p>` : ''}` : `<p>Ligado nesta partida. ${eu === i ? 'Você pode' : `${nm(i)} pode`} dar e tirar dinheiro e imóveis de qualquer pessoa, e cada mexida aparece para todos.</p>`}${b('claro', 'cria-vi', 'Entendi')}</div>`;
}
function listaCria() {
  const v = (S.cria || []).slice().reverse();
  if (S.op.criador === 2) { const abre = S.op.mostra || (S.op.revela && S.fase === 'fim' && !tocando); return `<section class="bloco"><h2>Modo criador</h2>${abre ? `<p class="nota">O que o administrador ajustou antes de começar:</p>${listaDeAjustes(S.op, S.eq.map(e => e.nome))}` : `<p class="nota">${AVISO_CRIADOR}</p>`}</section>`; }
  return !S.op.criador ? '' : `<section class="bloco"><h2>Modo criador</h2>${v.length ? `<ul class="numeros">${v.map(e => `<li>Rodada ${e.rod}: ${esc(fraseCria(e))}</li>`).join('')}</ul>${S.cn > v.length ? `<p class="nota">São as últimas ${v.length} de ${S.cn} mexidas.</p>` : ''}` : '<p class="nota">Ligado nesta partida. Nenhuma mexida até agora.</p>'}</section>`;
}
function gCriador() {
  const i = M.criador(S), n = ui.cria || (ui.cria = { para: -1, r: 200 }), velhas = paginasVelhas(), pronto = podeMexer() && !velhas.length && !pedido;
  const vivos = S.eq.map((_, k) => k).filter(k => S.vivo[k]);
  if (!vivos.includes(n.para)) n.para = vivos.find(k => k !== i) === undefined ? vivos[0] : vivos.find(k => k !== i);
  const q = n.para, tem = Math.max(0, M.livre(S, q)), tira = Math.min(n.r, tem), off = x => !pronto || x ? ' disabled' : '';
  const carta = (c, para) => { const e = M.pode(S, i, { t: 'daImovel', casa: c, de: S.dono[c], para }, 'gente'); return cartinha(c, { a: para < 0 ? 'cria-tira' : 'cria-da', falta: para >= 0 && !e, desliga: e ? 'Agora não' : pronto ? '' : 'Espere' }); };
  const suas = M.TITULOS.filter(c => S.dono[c] === q), outras = M.TITULOS.filter(c => S.dono[c] !== q);
  return { titulo: 'Modo criador', corpo: `${velhas.length ? `<p class="aviso fixo">${recarreguem(velhas)}</p>` : ''}${pedido ? '<p class="nota centro" role="status">Mandando a jogada.</p>' : ''}
  <p class="nota">${modo === 'juntos' ? `Quem manda é ${nm(i)}.` : 'Só você vê este botão.'} Cada mexida aparece na tela de todos, com o seu nome.</p>${escolhePessoa(q, 'cria-quem', vivos)}
  <section class="lado"><h3>Dinheiro de ${nm(q)}: ${rs(S.saldo[q])}</h3><p class="din-txt" role="status">${rs(n.r)}</p><div class="din-b">${[-100, -10, 10, 100].map(v => `<button type="button" class="op" data-a="cria-din" data-x="${v}" data-repete="1" aria-label="${v > 0 ? 'Aumentar' : 'Diminuir'} ${rs(Math.abs(v))}"><b>${v > 0 ? '+' : '−'}${Math.abs(v)}</b></button>`).join('')}</div>
  <div class="duas">${b('prim', 'cria-rs', `Dar ${rs(n.r)}`, 1, off())}${b('claro', 'cria-rs', tira ? `Tirar ${rs(tira)}` : 'Nada a tirar', -1, off(!tira))}</div></section>
  <section class="lado"><h3>Tirar um imóvel de ${nm(q)}</h3>${suas.length ? `<p class="nota">Toque na cartinha. Ela volta ao banco, e fica à venda.</p><div class="tits">${suas.map(c => carta(c, -1)).join('')}</div>` : '<p class="nota">Nenhuma cartinha.</p>'}</section>
  <section class="lado"><h3>Dar um imóvel a ${nm(q)}</h3><p class="nota">Toque na cartinha: do banco ou de outra pessoa.</p><div class="tits">${outras.map(c => carta(c, q)).join('')}</div></section>` };
}
function mexe(a, titulo, texto, sim) {
  if (!podeMexer() || paginasVelhas().length) { desenha(); return; }
  pergunta(titulo, `${texto ? texto + ' ' : ''}Todos vão ver.`, 'Cancelar', sim, () => { if (!podeMexer() || paginasVelhas().length || !joga(a, M.criador(S))) desenha(); });
}
function mexeCasa(c, para) {
  const de = S.dono[c], obras = de >= 0 && M.grupoComObra(S, c);
  mexe({ t: 'daImovel', casa: c, de, para }, para < 0 ? `Tirar ${com('', c)} de ${nm0(de)}?` : `Dar ${com('', c)} a ${nm0(para)}?`,
    `${para < 0 ? 'Volta ao banco, e fica à venda.' : de < 0 ? 'Sai do banco, sem custo.' : `Sai de ${nm0(de)}, sem nada em troca.`}${obras ? ` As obras de ${TEMA.grupos[CASAS[c].g].nome} são desfeitas, e ${nm0(de)} recebe metade do que custaram.` : ''}${S.hip[c] && para >= 0 ? ' Continua hipotecada.' : ''}`, para < 0 ? 'Tirar' : 'Dar');
}

/* ---------- cada um no seu celular ---------- */
// Um aparelho por vez está com a mesa (o guardião) e a anuncia inteira; os outros só anunciam a jogada que querem fazer.
//   souDono    quem criou a sala: nunca muda. Só ele tem os botões de dono.
//   guardo()   a mesa está neste aparelho agora: aplica as jogadas, roda as máquinas, bate o martelo, publica.
//   mando()    dono com a mesa na mão: é quando os botões de dono funcionam.
// As contas de quem assume, quem espera e quem devolve são de Sala.passo (rede.js).

let ligacao = null;
let ligado = false;
let pares = [];                                                  // aparelhos presentes na sala, menos este
const donosDeId = new Map();
let P = null;
let souDono = false;
let idDono = '';
const papelNovo = () => ({ sinc: 0, semEm: 0, guardaEm: 0, passei: 0, atrasEm: 0, segue: 0, espera: [], esperou: 0, topo: null });
let papel = papelNovo();                                         // sinc: desde quando este aparelho está voltando para a partida; espera: quem pode ter jogado sem ele; segue: tocou em Continuar daqui
let junto = [];                                                  // quem estava com o jogo na tela na última vez em que este aparelho estava em dia
let soltoEm = 0;                                                 // quando ele acabou de voltar: por um instante ainda não ouviu todo mundo
let aVista = !document.hidden;                                   // só muda nos avisos do navegador, para um relógio atrasado não se enganar
let escondidoEm = 0;
let tiqueEm = Date.now();                                        // última batida do relógio daqui: se atrasar, a página ficou parada
let relogio = 0;
let guardando = false;
let dito = '';                                                   // resumo da última presença anunciada
let desenhado = '';
let cod = '';
let codDigitado = '';
let pedido = null;                                               // a jogada que este aparelho pediu e ainda não teve resposta
let pedidoEm = 0;
let feitas = [];                                                 // as minhas jogadas aceitas há pouco: se a mesa que ficar valendo não as tiver, uma só é pedida de novo; mais de uma, a tela avisa
const DESFEITA = 'A ligação caiu, e o que você fez por último não valeu. Confira a mesa e jogue de novo.';
let nUlt = 0;                                                    // número do último pedido: só cresce, mesmo depois de recarregar
let entrouEm = 0;
let tinhaLugar = -1;                                             // a partida (g) em que este celular tinha lugar: se perder, a tela explica
const soAssistem = new Set();                                    // aparelhos que quem criou a sala deixou só assistindo
const sumiuEm = new Map();                                       // aparelho -> desde quando está fora
const AUSENTE = 20000;
const SOLTA_LUGAR = 120000;                                      // só depois de 2 min fora o lugar de uma pessoa pode ir para outra
const NAO_CHEGOU = 12000;                                        // uma troca de guardião pode levar até uns 8 s

// Uma aba só por aparelho. A última que abriu a sala manda; a outra para e avisa.
const minhaAba = sorteiaHex(6);
const tomaAba = () => guarda.poe('dona', { aba: minhaAba, quando: Date.now() });
function abaVale() {
  if (modo !== 'rede' || !cod) return true;
  const d = guarda.le('dona');
  if (!d || d.aba === minhaAba) return true;
  paraAba();
  return false;
}
function paraAba() {                                             // para sem mexer no que está guardado: é da outra aba
  paraMaquina();
  saiDaRede(false);
  vai('outraAba');
}

const eDaVista = () => aVista && !document.hidden;
const euNaMesa = () => ({ id: meuId, cod, dono: idDono, P, junto, ...papel });
const oQueVejo = () => ({ agora: Date.now(), visivel: eDaVista(), escondidoEm, prova: ligacao ? ligacao.prova() : 0, firme: ligacao ? ligacao.firme() : 0, pares });
const guardo = () => modo === 'rede' && !!P && Sala.guarda(euNaMesa(), oQueVejo());
const mando = () => souDono && guardo();
const voltando = () => modo === 'rede' && papel.sinc > 0;
const porQueEspera = () => papel.espera.length ? 'Esperando quem estava jogando.' : 'Esperando a ligação com a mesa.';
// Quem está com o jogo na tela junto com este aparelho. Fica gravado: o iPhone pode fechar a página de quem sai.
function anotaJunto() {
  if (!P) return;
  const v = P.gente.map(g => g.id).filter(x => x !== meuId && (!sumiuEm.has(x) || (Date.now() - soltoEm < 3000 && junto.includes(x))));
  if (v.join() === junto.join()) return;
  junto = v; guarda.poe('junto', { cod, v });
}

// O iPhone congela a página de quem sai e, na volta, solta todos os relógios de uma vez, com a mesa velha na mão. Por isso tudo que
// mexe na mesa ou fala na rede passa antes por aqui: se o relógio daqui ficou parado, primeiro se escuta, depois se age.
function relogioParou() {
  const faz = Date.now() - tiqueEm;
  if (modo !== 'rede' || (faz > -1000 && faz < (eDaVista() ? 3000 : 1500))) return false;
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
  if (pedido) pedidoEm = Date.now();
  if (leilaoDesde) leilaoDesde = Date.now();                     // o leilão não acaba por causa de um tempo que ninguém viu passar
  if (ligacao) ligacao.acordou();
  anuncia();
  desenha();
}
function tique() {
  if (relogioParou()) return;
  tiqueEm = Date.now();
  if (pedido && Date.now() - pedidoEm >= NAO_CHEGOU) {           // não chegou: solta para tentar de novo
    pedido = null; fila = []; diz('Sem resposta da mesa. Confira se a jogada valeu antes de repetir.'); anuncia(); desenha();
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
    pares = Sala.filtraPares(peers, cod, meuId, donosDeId).map(p => p.P && !formaBoa(p.P) ? { ...p, P: null } : p);
    processa();
  });
  ligacao.onConnection(v => { ligado = v; processa(); });
}
const formas = new WeakMap();                                    // a mesma mesa não precisa ser conferida de novo a cada volta
function formaBoa(X) {
  if (!X || typeof X !== 'object') return false;
  if (!formas.has(X)) formas.set(X, Sala.formaCerta(X));
  return formas.get(X);
}
const SEM_PRESENCA = { j: null, id: null, nm: null, pc: null, h: null, ve: null, P: null, a: null, t: null, x: null, o: null, s: null, w: null, fora: null, f: null };
function anuncia() {
  if (!ligacao) return;
  if (!cod) { ligacao.presence(SEM_PRESENCA); return; }
  const p = presenca();
  dito = resumo(p);
  ligacao.presence(p);
}
// t = a qual entrada na sala esta mensagem pertence; x = a mesa mais nova que este aparelho já viu; o = o guardião que ele ouve à vista;
// s = está voltando; w = quem estava à vista quando este aparelho saiu, e pode ter jogado sem ele; fora = saiu da tela; a = a jogada que quer fazer; f = quem ele dá por fora, e há quanto tempo;
// rv = pediu revanche desta partida; sr = partidas do campeonato que a mesa ainda não tem;
// P = a mesa inteira, só de quem deve mandá-la; pc = a peça que quer (-1 = ainda não escolheu); ve = versão desta página
function presenca() {
  const E = euNaMesa();
  const V = oQueVejo();
  return { j: cod, id: meuId, nm: nome, pc: quer, h: souDono ? 1 : null, ve: VERSAO, t: entrouEm, x: P ? Sala.chave(P) : null, o: Sala.ouve(E, V), s: voltando() ? 1 : null, w: voltando() && P.S ? junto : null,
    fora: eDaVista() ? null : 1, a: pedido, f: Sala.contaSumidos(sumiuEm, V.agora), P: Sala.publica(E, V) ? P : null, ...(CAMP ? { rv: CAMP.pediu(), sr: CAMP.paraMandar() } : {}) };
}
const resumo = p => JSON.stringify([p.x, p.o, p.s, p.w, p.fora, p.a, p.f, p.pc, p.nm, !!p.P, p.rv, p.sr && p.sr.map(r => r.id)]);
const foraDoAr = i => modo === 'rede' && !!P && !!P.assentos && sumiuEm.has(P.assentos[i]);
function anotaAusencias() {
  const prova = ligacao ? ligacao.prova() : 0;
  if (modo !== 'rede' || !P || !prova) { sumiuEm.clear(); return; }        // quem está sem internet é este aparelho
  if (voltando() || Date.now() - prova < 3000) return;
  const agora = Sala.sumidos(sumiuEm, P, meuId, pares, Date.now());
  sumiuEm.clear();
  for (const [id, desde] of agora) sumiuEm.set(id, desde);
  anotaJunto();
}
const ausentes = (ha = AUSENTE) => P && P.assentos ? P.assentos.map((id, i) => foraDoAr(i) && Date.now() - sumiuEm.get(id) >= ha ? i : -1).filter(i => i >= 0) : [];

// A resposta do meu pedido veio junto com a mesa.
function resolvePedido() {
  if (!pedido) return;
  if (!P || !P.S || pedido.g !== P.g) { pedido = null; fila = []; return; }
  const f = Object.prototype.hasOwnProperty.call(P.feito, meuId) ? P.feito[meuId] : null;
  if (!f || f.n < pedido.n) return;
  const e = f.n === pedido.n ? f.e : '', t = pedido.t, repetida = pedido.outraVez;
  if (f.n === pedido.n && !e) feitas = feitas.concat({ p: pedido, em: Date.now() }).slice(-20);
  pedido = null;
  if (t === 'propor' && ui.neg && ui.neg.foi) { ui.neg.foi = 0; if (!e) ui.neg = null; else if (ui.folha && ui.folha.t === 'negociar') ui.folha = { t: 'negociar', passo: 'monta' }; }
  if (e) { fila = soJogadas(); if (repetida) diz(DESFEITA); else if (e !== M.VELHA) diz(e); }
}
// Troca a mesa daqui. Só quem está com ela troca, e nunca por uma que não saiu das regras.
function trocaP(N) {
  if (N === P || !guardo()) { resolvePedido(); desenha(); return; }
  const antes = S;
  P = Sala.sobe(P, N);
  S = P.S;
  if (S !== antes) mudou(S && antes && antes.semente === S.semente ? antes : null);
  resolvePedido();
  salva();
  if (modo !== 'rede') return;                                   // havia mesa mais nova guardada: esta aba parou
  anuncia();
  desenha();
  segueFila();
}
const RECUSAS = {
  tirado: () => 'Quem criou a sala tirou este celular da lista. Se foi engano, entre de novo com o código.',
  cheia: () => `Essa sala já está completa, com ${Sala.total(P)} participantes.`,
  nome: () => `Já tem alguém com o nome ${nome} nessa sala. Escolha outro nome e entre de novo.`,
};
// Fica com a mesa mais nova que ouviu (ou com a mesma, quando só mudou quem a guarda). Devolve false se este aparelho saiu da sala.
function adota(N) {
  const antes = S, guardiao = P && P.gu;
  const mesma = !!antes && !!N.S && JSON.stringify(antes) === JSON.stringify(N.S);
  P = mesma ? { ...N, S: antes } : N;
  if (leilaoDesde && guardiao !== P.gu) leilaoDesde = Date.now();      // outro celular pegou a mesa: o martelo conta de novo
  idDono = P.h;
  S = P.S || null;
  if (S && Sala.assento(P, meuId) >= 0) tinhaLugar = P.g;
  // só vale a recusa desta entrada: a de antes de trocar o nome pode chegar atrasada
  if (!S && P.recusas && P.recusas[meuId] && P.tentativas && P.tentativas[meuId] === entrouEm) {
    const motivo = P.recusas[meuId], texto = (RECUSAS[motivo] || RECUSAS.nome)();
    codDigitado = cod;
    saiDaRede(true);
    vai('rede');
    ui.erro = texto; ui.campoErro = motivo === 'nome' ? 'nome' : '';
    desenha();
    return false;
  }
  if (S && !mesma) mudou(antes && antes.semente === S.semente ? antes : null);
  if (!S && antes) { ui = uiNova(); fila = []; sincroniza(); desmontaMesa(); jaAbriu = false; }  // a mesa voltou para a sala de espera
  if (S && !antes && tela === 'sala') contaPersonagem();
  if (feitas.length && S) {
    const n0 = (P.feito[meuId] || { n: 0 }).n, perdi = Sala.assento(P, meuId) < 0 ? [] : feitas.filter(x => x.p.g === P.g && x.p.n > n0);      // sem lugar, as jogadas valeram: o lugar é que passou
    feitas = feitas.filter(x => x.p.g === P.g && x.p.n <= n0);
    if (perdi.length === 1 && !pedido && S.fase !== 'fim' && Date.now() - perdi[0].em < 20000) { pedido = { ...perdi[0].p, outraVez: 1 }; pedidoEm = Date.now(); } else if (perdi.length && S.fase !== 'fim') diz(DESFEITA);
  }
  resolvePedido();
  if (tela === 'sala' || tela === 'jogo') tela = S ? 'jogo' : 'sala';
  salva();
  return modo === 'rede';
}
// Uma volta completa: ouve, decide o papel, trabalha se estiver com a mesa, conta aos outros o que mudou e redesenha se preciso.
function processa() {
  if (modo !== 'rede' || !cod || relogioParou() || !abaVale()) return;
  if (P && P.gente.length > 1 && !papel.sinc && ligacao && !ligacao.prova()) { papel = papelNovo(); papel.sinc = Date.now(); }      // a ligação caiu: a mesa pode seguir sem mim
  const E = Sala.passo(euNaMesa(), oQueVejo());
  if (papel.sinc && !E.sinc) soltoEm = Date.now();
  papel = { sinc: E.sinc, semEm: E.semEm, guardaEm: E.guardaEm, passei: E.passei, atrasEm: E.atrasEm, segue: E.sinc ? papel.segue : 0, espera: E.espera, esperou: E.esperou, topo: E.topo || null };
  if (E.P && E.P !== P && !adota(E.P)) return;
  anotaAusencias();
  const guardava = guardando;
  guardando = guardo();
  if (guardando) {
    if (!guardava && leilaoDesde) leilaoDesde = Date.now();      // quem pega a mesa no meio de um leilão dá o tempo inteiro
    // o relógio de quem pega a mesa na espera começa agora: quem estava sumindo ganha o tempo inteiro
    if (!guardava && !P.S && P.gente.some(g => g.fora)) trocaP({ ...P, gente: P.gente.map(g => g.fora ? { ...g, fora: Date.now() } : g) });
    const o = { id: meuId, nome, pc: quer, t: entrouEm, minha: pedido, pares, sumidos: (P.assentos || []).map(id => sumiuEm.get(id) || 0), agora: Date.now(), hora: S ? horaDaMesa() : 0, ligado: P.gente.length < 2 ? ligado : !!ligacao.prova(), leilaoDesde: tocando ? 0 : leilaoDesde };
    const N = Sala.trabalha(P, o);
    if (N !== P) { trocaP(N); if (modo !== 'rede') return; }
    const C = CAMP ? CAMP.recolhe(P, pares) : P;
    if (C !== P) { trocaP(C); if (modo !== 'rede') return; }
  }
  confereEscolha();
  if (resumo(presenca()) !== dito) anuncia();
  const cara = JSON.stringify([P && Sala.chave(P), papel.sinc > 0, papel.espera, guardo(), ligado, pedido && pedido.n, [...sumiuEm.keys()], ausentes(), ausentes(SOLTA_LUGAR), pares.map(p => [p.id, souDono && p.nm, p.fora, p.ve > VERSAO, p.ve >= VE_CRIADOR, p.ve >= VE_AJUSTES, p.rv]), Date.now() - entrouEm > 9000, Date.now() - entrouEm > 5000, Date.now() - entrouEm > 15000]);
  if (cara !== desenhado) { desenhado = cara; desenha(); }
  segueFila();
}

const enderecoBase = () => location.href.split('#')[0];
let hashMeu = '';
function marcaCodigo(c) {
  hashMeu = c;
  if (CFG.privada) { try { if (c) sessionStorage.setItem('donos/sala', c); else sessionStorage.removeItem('donos/sala'); } catch { /* sem armazenamento */ } return; }      // o endereço de dentro do quadro não serve para ninguém
  try { history.replaceState(history.state, '', enderecoBase() + (c ? '#' + c : '')); } catch { /* quadro sem histórico */ }
}
function saiDaRede(apaga) {
  cod = ''; P = null; S = null; souDono = false; idDono = ''; papel = papelNovo(); pedido = null; feitas = []; tinhaLugar = -1; fila = []; pares = [];
  quer = -1; jaAbriu = false; donosDeId.clear(); sumiuEm.clear(); soAssistem.clear(); clearInterval(relogio); guardando = false; dito = ''; desenhado = '';
  anuncia();
  if (apaga) guarda.poe('rede', null);
  marcaCodigo('');
  modo = null;
  sincroniza();
  desmontaMesa();
}
// volta = o que estava guardado neste aparelho, quando ele retoma uma sala: a mesa guardada pode estar velha, e primeiro se escuta
function entraNaRede(c, dono, volta) {
  desmontaMesa();
  modo = 'rede'; cod = c; souDono = dono; pedido = null; fila = []; pares = []; pilha = [];
  tomaAba();
  donosDeId.clear(); sumiuEm.clear();
  entrouEm = Date.now();
  idDono = dono ? meuId : volta && (volta.P ? volta.P.h : volta.idAnfitriao) || '';
  P = volta && volta.P ? volta.P : dono ? Sala.nova(c, meuId, nome, -1, opcoes()) : null;
  quer = minhaNaSala(); jaAbriu = false;
  nUlt = volta && Number.isSafeInteger(volta.nUlt) ? volta.nUlt : 0;
  papel = papelNovo();
  if (volta && P) papel.sinc = Date.now();
  const j = volta && P ? guarda.le('junto') : null;              // sem a anotação, qualquer um pode ter ficado
  junto = j && j.cod === c && Array.isArray(j.v) ? j.v.filter(x => typeof x === 'string') : volta && P ? P.gente.map(g => g.id).filter(x => x !== meuId) : [];
  soltoEm = 0;
  aVista = !document.hidden;
  tiqueEm = Date.now();
  guardando = false;
  S = P ? P.S : null;
  if (S && Sala.assento(P, meuId) >= 0) tinhaLugar = P.g;
  ui = uiNova();
  if (S) mudou(null);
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
  const vale = !!X && Sala.formaCerta(X) && X.cod === r.cod && (X.h === meuId) === dono;
  if (dono && !vale) { guarda.poe('rede', null); vai('inicio'); return; }
  entraNaRede(r.cod, dono, { idAnfitriao: typeof r.idAnfitriao === 'string' ? r.idAnfitriao : '', P: vale ? X : null, nUlt: r.nUlt });
}

/* ---------- começar e terminar partidas ---------- */

const novaSemente = () => sorteiaHex(8);
const nomeDoLugar = i => Sala.limpaNome(cfg.lugares[i].nome) || SUGERIDOS[i];
const nomesDasMaquinas = (nomes, n) => R.NOMES.filter(x => !nomes.some(y => Sala.mesmoNome(x, y))).slice(0, n);
function comeca(m, eq, op) {
  desmontaMesa();
  modo = m; pilha = []; cfg.rapido = false; cfg.criador = false; cfg.aj = {};      // o modo criador vale para a partida em que foi ligado
  S = M.nova({ eq, op: { ...op, juntos: m === 'juntos' }, semente: novaSemente(), agora: Date.now() });
  mudou(null);
  salva();
  vai('jogo');
}
const pessoasDaqui = () => cfg.lugares.map((x, i) => x.maq ? null : nomeDoLugar(i));
function nomesRepetidos() {
  const pessoas = pessoasDaqui();
  for (let i = 0; i < pessoas.length; i++) {
    const k = pessoas.findIndex(x => x && pessoas[i] && Sala.mesmoNome(x, pessoas[i]));
    if (k >= 0 && k < i) { ui.erro = `Dois participantes com o nome ${pessoas[i]}. Mude um deles.`; ui.campoErro = 'l' + i; desenha(); focaErro(); return true; }
  }
  return false;
}
function comecaJuntos() {
  if (nomesRepetidos()) return;
  const L = cfg.lugares, pessoas = pessoasDaqui();
  for (const x of L) delete x.ok;                                // na próxima partida, cada um escolhe de novo
  const robos = nomesDasMaquinas(pessoas.filter(Boolean), L.length);
  let k = 0;
  comeca('juntos', L.map((x, i) => ({ cor: x.peca, peca: x.peca, ...(x.maq ? { tipo: 'maquina', nivel: cfg.niveis[k], nome: robos[k++] } : { tipo: 'gente', nome: pessoas[i] }) })), opcoes(L.map(x => x.k)));
}
function comecaSolo() {
  jaEscolhi = false;
  const eu = nome || SUGERIDOS[0];
  const pecas = Sala.pecas([{ pc: cfg.peca }], cfg.robos + 1);
  comeca('solo', [eu, ...nomesDasMaquinas([eu], cfg.robos)].map((x, i) => ({ nome: x, cor: pecas[i], peca: pecas[i], ...(i ? { tipo: 'maquina', nivel: cfg.niveis[i - 1] } : { tipo: 'gente' }) })), opcoes(pecas.map((_, i) => i ? 'm' + (i - 1) : 'eu')));
}
function continua(m) {
  const g = guardada(m);
  if (!g) { guarda.poe(m, null); desenha(); return; }
  desmontaMesa();
  modo = m; S = g.S; pilha = m === 'juntos' ? g.pilha : [];
  mudou(null);
  vai('jogo');
}
function temOutra(m) { const g = guardada(m); return g && g.S.fase !== 'fim' ? g : null; }

/* ---------- desenhar ---------- */

// Enquanto o dedo está num botão, o pedaço da tela onde ele está não é refeito: o iPhone descarta o toque se o botão for trocado
// entre encostar e soltar, e num leilão a tela muda o tempo todo. Ao soltar, primeiro vale o toque, depois a tela se atualiza.
let dedo = null, adiou = false;
function soltaDedo(redesenha = true) {
  if (!dedo) return;
  clearTimeout(dedo.rel); dedo = null;
  if (adiou && redesenha) { adiou = false; desenha(); }
}
function poeDedo(el) {
  soltaDedo(false);
  dedo = { el, rel: setTimeout(soltaDedo, el.dataset.repete ? 20000 : 3000) };
}
// Troca o conteúdo só se mudou, sem perder a rolagem nem o foco de um campo.
function pinta(el, html) {
  if (el.__html === html) return false;
  if (dedo && el.contains(dedo.el)) { adiou = true; return false; }
  const a = document.activeElement, dentro = a && el.contains(a) && (a.id || a.dataset.a);
  const onde = dentro ? (a.id ? '#' + CSS.escape(a.id) : `[data-a="${a.dataset.a}"]` + (a.dataset.x === undefined ? '' : `[data-x="${a.dataset.x}"]`)) : '';
  const sel = dentro && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null;
  const rola = [...el.querySelectorAll('[data-rola]')].map(x => [x.dataset.rola, x.scrollTop]);
  el.innerHTML = html;
  el.__html = html;
  Bc.Conta.escreve(el);                                          // um saldo no meio da contagem continua do número em que estava
  for (const [k, y] of rola) { const x = el.querySelector(`[data-rola="${k}"]`); if (x) x.scrollTop = y; }
  if (onde) { const x = el.querySelector(onde); if (x) { x.focus({ preventScroll: true }); if (sel) { try { x.setSelectionRange(sel[0], sel[1]); } catch { /* campo sem seleção */ } } } }
  return true;
}
const antes = { tela: '', painel: '', folha: '', camada: '', sala: '' };
let faltaTrava = false;                                          // o painel mudou com o dedo nele e só vai ser refeito ao soltar: a trava conta a partir daí
const acabou = () => !!S && S.fase === 'fim' && !tocando;
function desenha() {
  const outra = M.veste(daMesa()); acertaPartida(!outra);
  if (outra) desmontaMesa();                          // outra partida lida do aparelho pode ter trocado as casas
  if (CAMP) CAMP.olha();
  const noJogo = tela === 'jogo' && !!S && !(acabou() && !ui.verFim);
  const nomeTela = noJogo ? 'jogo' : tela === 'jogo' ? 'fim' : tela;
  if (escolha() && !escolhaVale()) ui.dlg = null;                // a partida começou, ou a tela de trás é outra
  document.body.dataset.tela = nomeTela;
  $('#app').hidden = noJogo;
  $('#jogo').hidden = !noJogo;
  const trocou = nomeTela !== antes.tela;
  if (!tocando && !pedido) paraDados();
  if (noJogo) {
    montaMesa();
    pinta($('#jogo-topo'), topo());
    pinta($('#avisos'), avisos());
    pinta($('#fala'), esc(fala));
    arrumaMesa();
    pintaFila();
    const chave = chaveDoPainel();
    const novo = trocou || chave !== antes.painel || faltaTrava;
    if (novo) {
      const t = travas.painel, mesmo = S.leilao ? 'leilao|' + S.leilao.id + '|' : S.fase === 'obras' ? 'obras|' + S.tk + '|' : '', leve = !!mesmo && !trocou && antes.painel.startsWith(mesmo) && (!t || Date.now() >= t.ate || !!t.leve);
      trava('painel', leve ? 320 : 480); travas.painel.leve = leve;      // leve: só mudou o valor do lance, ou ficou pronta mais uma obra
    }
    antes.painel = chave;
    faltaTrava = novo && !!dedo && $('#painel').contains(dedo.el);
    pinta($('#painel'), painel());
    pinta($('#pe'), pe());
    $('#jogo').classList.toggle('tranca', trancada());
    if (EMO) EMO.vista();
    if (T) semQuebrar(() => { T.pausa(false); if (!tocando) { T.brilha(casaEmFoco()); } if (T.pulsa) T.pulsa(podeRolar()); });
  } else {
    ui.geral = false;
    if (T) { arrumaMesa(); semQuebrar(() => T.pausa(true)); }
    const telas = { inicio: tInicio, juntos: tJuntos, solo: tSolo, rede: tRede, foraDaRede: tForaDaRede, sala: tSala, outraAba: tOutraAba, fim: tFim };
    const gente = nomeTela === 'sala' && P ? P.gente.length + (souDono && !mando() ? 100 : 0) + '' : '';
    if (trocou || gente !== antes.sala) trava('tela');           // alguém entrou ou saiu da lista, e os botões mudaram de altura
    antes.sala = gente;
    pinta($('#tela'), (telas[nomeTela] || tInicio)());
  }
  arrumaCapa(nomeTela);
  if (ui.folha && !folhaVale()) ui.folha = null;
  if (!ui.folha) ui.quem = -1;
  const f = ui.folha ? [ui.folha.t, ui.folha.c, ui.folha.q, ui.folha.passo, ui.folha.k, ui.folha.t === 'negociar' && !ui.folha.passo ? S.prop.map(p => p.id) : '', modo === 'juntos' && S && ui.folha.t !== 'regras' ? euNaFolha() : ''].join('|') : '';
  if (f !== antes.folha) trava('folha', 420);
  pinta($('#folha'), folha());
  if (ui.dlg && ui.dlg.t === 'cartao' && (!S || tela !== 'jogo' || !S.eq[ui.dlg.q] || trancada())) ui.dlg = null;      // chegou uma conta: o cartão dá lugar ao botão Pagar
  const d = ui.dlg ? ui.dlg.t + '|' + (ui.dlg.titulo || (ui.dlg.i === undefined ? '' : ui.dlg.i)) : '';
  if (d !== antes.camada) trava('camada');
  if ((antes.folha && !f) || (antes.camada && !d)) { trava('tela', 260); trava('painel', 260); trava('topo', 260); }      // fechou: o segundo toque não vale no que estava atrás
  if (pinta($('#camada'), dialogo())) Cartao.liga($('#camada'));
  arrumaPalco();
  const an = anuncio();
  if (an && an !== $('#anuncio').__html) trava('anuncio', 600);      // acabou de aparecer: o toque que vinha para o tabuleiro não fecha o anúncio
  pinta($('#anuncio'), an);
  document.body.classList.toggle('coberto', !!(ui.dlg || ui.folha));
  if (trocou) { try { scrollTo(0, 0); } catch { /* sem rolagem */ } }
  if (trocou || f.split('|')[0] !== antes.folha.split('|')[0] || d !== antes.camada) {
    const foco = ui.dlg ? $('#camada .caixa') : ui.folha ? $('#folha .gaveta') : noJogo ? $('#painel') : $('#tela');
    if (foco && !foco.contains(document.activeElement)) foco.focus({ preventScroll: true });
  }
  antes.tela = nomeTela; antes.folha = f; antes.camada = d;
  agendaMaquina();
  acende();
}
function vai(t) {
  if (t !== 'jogo') ui = uiNova();
  tela = t;
  if (t !== 'inicio') guardaVolta();
  desenha();
}

/* ---------- a mesa desenhada ---------- */

let olhou = 0;
let falhou3d = false, quedas3d = 0, quedasPlano = 0, semMesa = false;
// A mesa caiu: a 3D dá lugar à plana, e a plana, se cair de novo e de novo, aos textos. O iPhone às vezes derruba o 3D de quem troca de aplicativo:
// nas duas primeiras quedas ele é tentado de novo, com a página à vista.
function caiuMesa() {
  if (!T) return;
  if (T.modo === 'plano') semMesa = ++quedasPlano > 3; else { falhou3d = true; quedas3d++; }
  desmontaMesa();
  setTimeout(() => { if (S && tela === 'jogo') { sincroniza(); desenha(); } });
  setTimeout(volta3d, 1500);
}
function volta3d() {
  if (!falhou3d || quedas3d > 2 || cfg.plano || document.hidden || tela !== 'jogo' || !S) return;
  falhou3d = false; desmontaMesa(); sincroniza(); desenha();
}
function semQuebrar(f) {
  const cai = caiuMesa;
  try {
    const r = f();
    return r && r.then ? r.then(x => x, cai) : r;
  } catch { cai(); return null; }
}
// O dinheiro escrito na casa Partida é o desta partida: o administrador pode ter mudado.
function acertaPartida(redesenha) {
  const v = [M.volta(daMesa()), M.parada(daMesa())];
  if (v.join() === Arte.PARTIDA.join()) return;
  Arte.PARTIDA.splice(0, 2, ...v);
  if (redesenha && T) semQuebrar(() => T.redesenha());
}
function desmontaMesa() {
  if (!T) return;
  const t = T; T = null;
  try { t.destroi(); } catch { /* já caiu */ }
  $('#tab-mesa').replaceChildren();
}
window.DONOS_MESA_FALHOU = () => { if (!T && palco && palco.v) noPalco(() => { throw 0; }); else caiuMesa(); };      // na escolha do personagem, quem caiu foi o palco, não o tabuleiro
function montaMesa() {
  if (T || semMesa || !window.Mesa) return;
  let t = null;
  const op = plano => ({ plano, quieto: quieto(), aoMudar: () => { clearTimeout(olhou); olhou = setTimeout(pintaMando, 30); }, aoTocar: c => { if (!ui.dlg && !ui.folha) TOQUES.casa(c); }, aoTocarBola: () => { if (!podeRolar()) return false; TOQUES.rolar(S.tk); return true; }, aoFalhar: window.DONOS_MESA_FALHOU });
  try { t = window.Mesa.cria($('#tab-mesa'), op(cfg.plano || falhou3d)); }
  catch { $('#tab-mesa').replaceChildren(); try { t = window.Mesa.cria($('#tab-mesa'), op(true)); } catch { return; } }
  T = t;
  if (!vis) vis = copiaVis();
  try { T.redimensiona(); T.mostra(vis); T.foca(focoDaMesa(), true); } catch { /* sem mesa: o jogo segue pelos textos */ }
}
try { if (window.ResizeObserver) new ResizeObserver(() => { if (T) semQuebrar(() => T.redimensiona()); }).observe($('#tab')); } catch { /* navegador antigo: vale o resize da janela */ }
try { if (document.fonts && document.fonts.load) Promise.all(['700', '800'].map(p => document.fonts.load(p + ' 20px "Overpass Variable"'))).then(() => { if (T) semQuebrar(() => T.redesenha()); }, () => {}); } catch { /* sem aviso de fonte */ }

// As fotos das lojas de cada marca: uma regra de estilo para cada uma, e o tabuleiro redesenhado quando todas abrirem.
const FOTOS = window.FOTOS || {};
try {
  const e = document.createElement('style'); e.textContent = Object.keys(FOTOS).map(c => `.foto-${c}{background-image:url("${FOTOS[c].src}")}`).join('\n'); document.head.appendChild(e);
  Arte.carregaFotos(() => { if (T) semQuebrar(() => T.redesenha()); });
} catch { /* sem foto: ficam a logo, o nome e a cor */ }
const fotoDe = c => FOTOS[Arte.numero(c)];                      // as fotos têm o número da casa no tabuleiro de 60
const foto = (c, classe = '') => fotoDe(c) ? `<span class="foto foto-${Arte.numero(c)}${classe}" role="img" aria-label="${esc(fotoDe(c).loja)}"></span>` : '';
const licenca = l => l === 'CC0' ? ['CC0', 'publicdomain/zero/1.0'] : l === 'domínio público' ? [l, 'publicdomain/mark/1.0'] : ['CC ' + l, 'licenses/' + l.toLowerCase().replace(' ', '/')];

/* ---------- pedaços que se repetem ---------- */

const seta = (x = 'inicio') => `<button type="button" class="ic" data-a="ir" data-x="${x}" aria-label="Voltar">${Arte.traco('volta')}</button>`;
const topoSimples = titulo => `<header class="barra">${seta()}<h1>${titulo}</h1></header>`;
const erroHTML = campo => ui.erro && ui.campoErro === campo ? `<p class="erro" id="erro-${campo}" role="alert">${esc(ui.erro)}</p>` : '';
function focaErro() { const e = document.getElementById('campo-' + ui.campoErro); if (e) e.focus(); }
const b = (classe, a, txt, x, extra = '') => `<button type="button" class="b ${classe}" data-a="${a}"${x === undefined ? '' : ` data-x="${x}"`}${extra}>${txt}</button>`;
const op = (a, x, ligado, titulo, texto = '') => `<button type="button" class="op" data-a="${a}" data-x="${x}" aria-pressed="${!!ligado}"><b>${titulo}</b>${texto ? `<span>${texto}</span>` : ''}</button>`;
const botaoSom = classe => `<button type="button" class="${classe}" data-a="som" aria-pressed="${comSom}">${Arte.traco(comSom ? 'som' : 'mudo')}${comSom ? 'Som ligado' : 'Som desligado'}</button>`;
const passador = (menos, mais, x, txt, minimo, maximo, r1, r2) => `<div class="passador"><button type="button" data-a="${menos}" data-x="-1" aria-label="${r1}"${minimo ? ' disabled' : ''}>${Arte.traco('menos')}</button><b>${txt}</b><button type="button" data-a="${mais}" data-x="1" aria-label="${r2}"${maximo ? ' disabled' : ''}>${Arte.traco('mais')}</button></div>`;
const corFundo = c => Arte.corDaCasa(c);
const tipoTxt = c => { const k = CASAS[c]; return k.t === 'cidade' ? k.cidade : k.t === 'loja' ? 'Loja Fancar, ' + k.cidade : 'Empresa'; };
// A casa do tabuleiro em miniatura: a mesma faixa de cor e o mesmo nome, para a pessoa achar na mesa o que lê no painel.
// A cartinha de uma propriedade: a faixa da cor em cima, o nome e o aluguel de agora. Toque nela para abrir inteira.
const nomeCurto = c => CASAS[c].t === 'loja' ? casa0(c).replace(/^Fancar /, '') : casa0(c);
function cartinha(c, { a = 'casa', marca = null, falta = false, preco = false, desliga = '' } = {}) {
  const k = CASAS[c], h = S.hip[c], cor = corFundo(c), d = S.dono[c];
  const pe = falta ? `<em>${d < 0 ? 'Sem dono' : 'De ' + nm(d)}</em>` : desliga ? `<em>${desliga}</em>` : preco ? `<em>Preço<b>${rs(k.preco)}</b></em><em${h ? ' class="presa"' : ''}>${h ? 'Hipotecada' : `Aluguel<b>${aluguelTxt(c)}</b>`}</em>` : h ? '<em class="presa">Hipotecada</em>' : `<em>Aluguel<b>${aluguelTxt(c)}</b></em>`;
  return `<button type="button" class="tit${k.t === 'loja' ? ' loja' : k.t === 'empresa' ? ' loja emp' : ''}${falta ? ' falta' : ''}${h && !falta ? ' hipo' : ''}" data-a="${a}" data-x="${c}"${marca === null ? '' : ` role="checkbox" aria-checked="${marca}"`}${desliga ? ' disabled' : ''} style="--c:${cor};--t:${Arte.sobre(cor)}"><span class="tit-topo">${k.t === 'loja' ? Arte.logoFancar(64) : Arte.simbolo(c, 22)}${S.obra[c] && !falta ? `<span class="obras" role="img" aria-label="${obraTxt(S.obra[c])}">${Arte.casinha(S.obra[c], 13)}</span>` : ''}</span>${foto(c)}<strong>${esc(nomeCurto(c))}</strong><span class="tit-pe">${pe}</span></button>`;
}
// As cores das cartinhas de alguém, em miniatura.
const leque = (q, max = 12) => { const v = M.TITULOS.filter(c => S.dono[c] === q); return v.slice(0, max).map(c => `<i style="--c:${corFundo(c)}"${S.hip[c] ? ' class="hipo"' : ''}></i>`).join('') + (v.length > max ? `<u>+${v.length - max}</u>` : ''); };
const quantasCartas = q => M.TITULOS.filter(c => S.dono[c] === q).length;
const placa = (c, extra = '') => `<div class="placa${fotoDe(c) ? ' com-foto' : ''}" style="--c:${corFundo(c)};--t:${Arte.sobre(corFundo(c))}">${Arte.simbolo(c, 28)}${foto(c)}<i>${esc(tipoTxt(c))}</i><b>${esc(nomeCurto(c))}</b>${extra}</div>`;

// Quanto tempo leva, pelas partidas simuladas (em minutos, com gente jogando no ritmo de família).
// Medido em 02/01/2027, na versão 85: 20,5 s por vez com cada um no seu celular, contados em partidas inteiras, vezes o número de vezes de uma partida.
const DURA = { classica: [0, 0, 65, 80, 95, 100, 105, 120, 130, 140, 150], rapida: [0, 0, 40, 50, 60, 70, 80, 90, 100, 110, 120] };
const VARIA = [.72, 1.28];                                       // oito em cada dez partidas ficam mais ou menos entre um e outro
const DURA_RITMO = [1.25, 1, .8];                                // quase metade do tempo é aviso na tela, e é ela que o ritmo muda
function tempoTxt(min) { const h = Math.floor(min / 60), m = Math.round(min % 60 / 10) * 10; return (m === 60 ? `${h + 1} h` : h ? (m ? `${h} h ${m}` : `${h} h`) : `${m} min`).replace(/ /g, '\u00a0'); }
function escolheRegras(o, n) {
  const min = preveDuracao(o, n), dura = o.fim === 'tempo' ? `Dura cerca de ${tempoTxt(o.minutos + n * 1.5)}: quando o tempo acaba, a rodada termina.` : `Com ${n} participantes, costuma durar ${o.fim === 'rodadas' ? `perto de ${tempoTxt(min)}` : `de ${tempoTxt(min * VARIA[0])} a ${tempoTxt(min * VARIA[1])}`}.`;
  return `<section class="bloco" role="group"><h2>Regra</h2><div class="duas">${op('regra', 'classica', o.regra === 'classica', 'Clássica', 'Todos começam do zero')}${op('regra', 'rapida', o.regra === 'rapida', 'Rápida', 'Largada com 2 propriedades e aluguel que sobe')}</div></section>
  ${escolheCriador(o)}${escolheAlta(o)}<section class="bloco" role="group"><h2>Como acaba</h2><div class="duas">${op('fim', 'ultimo', o.fim === 'ultimo', 'Até sobrar um', 'Os outros vão à falência')}${op('fim', 'tempo', o.fim === 'tempo', 'Com tempo', 'Vence quem tiver mais patrimônio')}${op('fim', 'falencia', o.fim === 'falencia', 'Na falência', 'Alguém quebrou, a rodada termina')}${op('fim', 'rodadas', o.fim === 'rodadas', 'Por rodadas', 'Um número certo de rodadas')}</div>
  ${o.fim === 'tempo' ? `<div class="cinco">${[30, 45, 60, 90, 120].map(m => op('minutos', m, o.minutos === m, m < 60 ? m + ' min' : tempoTxt(m))).join('')}</div>` : ''}${o.fim === 'falencia' ? `<div class="duas">${[1, 2].map(k => op('falidos', k, o.falidos === k, k === 1 ? 'Na primeira' : 'Na segunda')).join('')}</div>` : o.fim === 'rodadas' ? `<div class="cinco">${[20, 30, 40, 50, 60].map(k => op('rodadas', k, o.rodadas === k, k)).join('')}</div>` : ''}<p class="nota">${['falencia', 'rodadas'].includes(o.fim) ? comoAcaba(o, n) + ' ' : ''}${dura}</p>${o.fim !== 'tempo' && Math.round(min) < CURTA ? '<p class="aviso fixo">Com essa combinação, a partida fica curta demais. Para durar mais, deixe o aluguel normal, sem subir, ou mude como acaba.</p>' : ''}</section>${o.criador ? '' : escolheRitmo(o)}${escolheModelo()}`;
}
const escolheRitmo = o => `<section class="bloco" role="group"><h2>Ritmo da mesa</h2><div class="tres">${NOME_RITMO.map((x, i) => op('rit', i, ritmoDe(o) === i, x)).join('')}</div><p class="nota">${['Cada aviso fica mais tempo na tela.', 'Tempo de ler cada jogada com calma.', 'Os avisos passam mais depressa. Nenhum deixa de aparecer.'][ritmoDe(o)]}</p></section>`;
const escolheCriador = o => `<section class="bloco" role="group"><h2>Modo criador</h2><div class="duas">${op('criador', 0, !o.criador, 'Desligado', 'Partida normal')}${op('criador', 1, o.criador, 'Ligado', `Você ajusta a partida`)}</div>${o.criador ? `${b('claro', 'ajustes', 'Ajustar a partida')}<p class="nota">Dinheiro, imóveis, sorte e regras, só antes de começar. Depois tudo trava.${modo === 'rede' ? ' A mesa vê apenas que o modo está ligado.' : ''}</p>` : ''}</section>`;
const NIVEIS = ['Fácil', 'Média', 'Difícil'];
// Um nível para todas, e um botão por máquina para mudar só o dela. o.niveis = o de cada uma, na ordem dos nomes; vazio, é o da mesa.
const nivelDe = (o, i) => (o.niveis || [])[i] === undefined || o.niveis[i] === null ? o.nivel : o.niveis[i];
const asMaquinas = () => participantes().filter(tela === 'juntos' ? (_, i) => cfg.lugares[i].maq : p => /^m\d+$/.test(p.k));
const escolheNivel = o => { const v = asMaquinas(), um = v.every((_, i) => nivelDe(o, i) === o.nivel); return `<section class="bloco" role="group"><h2>A máquina joga</h2><div class="tres">${NIVEIS.map((x, i) => op('nivel', i, um && o.nivel === i, x)).join('')}</div>${v.length > 1 ? `<p class="nota">Para misturar, toque no nível de cada uma.</p><ul class="sala-lista">${v.map((p, i) => `<li>${retrato(p.peca, 30)}<div><b>${esc(p.nome)}</b></div><button type="button" class="mini" data-a="nivel-maq" data-x="${i}" aria-label="${esc(p.nome)}: ${NIVEIS[nivelDe(o, i)]}. Trocar o nível">${NIVEIS[nivelDe(o, i)]}</button></li>`).join('')}</ul>` : ''}</section>`; };
const botaoPeca = (p, a, x, rotulo) => `<button type="button" class="peca-b" data-a="${a}" data-x="${x}" aria-label="${rotulo}">${p < 0 ? '<span class="sem-peca" aria-hidden="true">?</span>' : retrato(p, 44)}</button>`;

/* ---------- a escolha do personagem ---------- */
// Tela inteira: o personagem grande girando em cima, os dez embaixo. Serve às três maneiras de jogar:
//   juntos = um aparelho só, um de cada vez, antes de começar;  solo = contra a máquina, antes de começar;
//   sala = cada um no seu celular, na sala de espera;  lugar e eu = trocar antes, pela lista.
// Na sala, quem decide é Sala.reparte, no aparelho que está com a mesa. Aqui só se pede (quer) e se espera a mesa nova: se ela vier com
// a peça na mão de outra pessoa, este aparelho avisa e sugere a livre mais perto.

let quer = -1;                                                   // a peça que este celular pede à sala; -1 = ainda não escolheu
let jaAbriu = false;                                             // a tela de escolha já se abriu sozinha nesta espera
let jaEscolhi = false;                                           // contra a máquina: escolheu antes de tocar em Começar
const Peoes = window.Peoes || null;
const FEMININAS = new Set([0, 2, 3, 6, 7, 8, 10, 12]);
const oPeao = p => `${FEMININAS.has(p) ? 'a' : 'o'} ${Arte.PECAS[p].nome}`;
const OPeao = p => oPeao(p).replace(/^./, c => c.toUpperCase());

// O retrato vira uma regra de estilo por personagem: a tela é refeita a toda hora, e a imagem não pode piscar nem ir junto no texto.
let comRetrato = null;
function retratos() {
  if (comRetrato) return comRetrato;
  comRetrato = new Set();
  if (!Peoes || typeof Peoes.retrato !== 'function') return comRetrato;
  const regras = [];
  for (let p = 0; p < Arte.PECAS.length; p++) { let u = ''; try { u = Peoes.retrato(p) || ''; } catch { /* sem retrato deste */ } if (/^data:image\/[\w+.-]+;base64,[\w+/=]+$/.test(u)) { regras.push(`.retrato-${p}{background-image:url("${u}")}`); comRetrato.add(p); } }
  try { const e = document.createElement('style'); e.textContent = regras.join('\n'); document.head.appendChild(e); } catch { comRetrato.clear(); }
  return comRetrato;
}
// O rosto redondo, para a lista de quem joga. Sem retrato, a ficha de sempre.
const retrato = (p, tam) => retratos().has(p) ? `<span class="retrato redondo retrato-${p}" style="--c:${Arte.PECAS[p].cor};width:${tam}px;height:${tam}px" aria-hidden="true"></span>` : Arte.ficha(p, tam);

const escolha = () => ui.dlg && ui.dlg.t === 'escolha' ? ui.dlg : null;
const escolhaVale = () => { const d = ui.dlg; return d.como === 'sala' ? tela === 'sala' && !!P && !P.S && P.gente.some(g => g.id === meuId) : d.como === 'solo' || d.como === 'eu' ? tela === 'solo' : tela === 'juntos' && d.fila.every(l => !!cfg.lugares[l]); };
const minhaNaSala = () => { const g = P && P.gente.find(x => x.id === meuId); return g && Sala.donoDaPeca(P, g.pc) === g ? g.pc : -1; };
// A peça que já é da pessoa que está escolhendo, ou -1.
const jaMinha = d => d.como === 'sala' ? minhaNaSala() : d.como === 'lugar' ? cfg.lugares[d.fila[0]].peca : d.como === 'eu' && jaEscolhi ? cfg.peca : -1;
// Quem já ficou com cada peça: peça -> nome. Na lista de lugares as peças se trocam; nos outros jeitos, peça com nome não se escolhe.
function tomadas(d) {
  const v = new Map();
  if (d.como === 'sala') { for (const g of P.gente) if (g.id !== meuId && Sala.donoDaPeca(P, g.pc) === g) v.set(g.pc, g.nome); }
  else if (d.como === 'juntos' || d.como === 'lugar') cfg.lugares.forEach((x, l) => { if (!x.maq && l !== d.fila[d.i] && (x.ok || d.como === 'lugar')) v.set(x.peca, nomeDoLugar(l)); });
  return v;
}
// A livre mais perto de p na grade de 5 por 2.
function livrePerto(p, d) {
  const t = tomadas(d), i = Math.max(0, ELENCO.indexOf(p)), longe = k => Math.abs(k % 5 - i % 5) + Math.abs((k / 5 | 0) - (i / 5 | 0));
  return ELENCO.map((x, k) => [x, k]).filter(([x]) => !t.has(x)).sort((a, b) => longe(a[1]) - longe(b[1]) || a[1] - b[1]).map(x => x[0])[0];
}
function abreEscolha(como, fila = [0], faz = null) {
  const d = { t: 'escolha', como, fila, i: 0, cur: ELENCO[0], aviso: '', alerta: false, indo: false, espera: -1, faz };
  ui.dlg = d;
  if (!escolhaVale()) { ui.dlg = null; desenha(); return null; }
  comecaCursor(d);
  if (como === 'sala') jaAbriu = true;
  desenha();
  return d;
}
function comecaCursor(d) {
  const p = d.como === 'juntos' || d.como === 'lugar' ? cfg.lugares[d.fila[d.i]].peca : d.como === 'sala' && jaMinha(d) >= 0 ? jaMinha(d) : cfg.peca;
  d.cur = ELENCO.includes(p) && (d.como === 'lugar' || !tomadas(d).has(p)) ? p : livrePerto(p, d);
  if (d.cur === undefined) d.cur = ELENCO[0];
}
// Antes de começar: pergunta só a quem ainda não escolheu pela lista, e depois começa.
function escolheAntes(m, faz) {
  const fila = m === 'solo' ? (jaEscolhi ? [] : [0]) : cfg.lugares.map((x, l) => x.maq || x.ok ? -1 : l).filter(l => l >= 0);
  if (fila.length) abreEscolha(m, fila, faz); else faz();
}
function poeNoLugar(l, p) {                                      // quem estava com ela fica com a do lugar l
  const outro = cfg.lugares.find(y => y.peca === p);
  if (outro) outro.peca = cfg.lugares[l].peca;
  cfg.lugares[l].peca = p; cfg.lugares[l].ok = true;
}
function escolhe(d, p) {
  if (d.como !== 'lugar' && tomadas(d).has(p)) { disputada(d, p); return; }
  d.cur = p; d.aviso = ''; d.alerta = false;
  if (d.como === 'sala') {
    if (minhaNaSala() === p) { ui.dlg = null; desenha(); return; }
    cfg.peca = p; salvaCfg();
    quer = p; d.espera = p;
    anuncia(); processa(); desenha();                            // se a mesa está aqui, a resposta sai na hora
    return;
  }
  if (d.como === 'solo' || d.como === 'eu') { cfg.peca = p; jaEscolhi = true; } else poeNoLugar(d.fila[d.i], p);
  salvaCfg(); som('compra');
  if (!d.faz) { ui.dlg = null; desenha(); return; }
  d.indo = true; festeja(p); desenha();
  setTimeout(() => {
    if (ui.dlg !== d) return;
    d.indo = false;
    if (d.i < d.fila.length - 1) { d.i++; comecaCursor(d); d.aviso = `Passe o celular para ${nomeDoLugar(d.fila[d.i])}.`; desenha(); return; }
    ui.dlg = null; d.faz();
  }, passoDe(950));
}
function voltaEscolha(d) {
  if (d.como === 'juntos' && d.i > 0) { d.i--; const x = cfg.lugares[d.fila[d.i]]; delete x.ok; d.cur = x.peca; d.aviso = ''; desenha(); return; }
  ui.dlg = null; desenha();
}
// A peça é de outra pessoa: diz de quem, e põe o cursor na livre mais perto.
function disputada(d, p) {
  const n = tomadas(d).get(p), livre = livrePerto(p, d);
  d.aviso = `${n} pegou ${oPeao(p)} antes.${livre === undefined ? '' : ` ${OPeao(livre)} está livre.`}`; d.alerta = true;
  if (livre !== undefined) d.cur = livre;
  trava('camada');
  desenha();
}
// A cada volta da sala: abre a escolha para quem acabou de entrar, confirma a peça que chegou e avisa quem perdeu a disputa.
function confereEscolha() {
  if (modo !== 'rede' || tela !== 'sala' || !P || P.S || !P.gente.some(g => g.id === meuId)) return;
  const minha = minhaNaSala();
  let d = escolha();
  if (quer >= 0 && quer !== minha) {
    const dono = Sala.donoDaPeca(P, quer);
    if (!dono || dono.id === meuId) return;                      // a sala ainda não respondeu
    const p = quer;
    quer = minha;                                                // fica com a que tinha antes, se tinha
    if (!d) { if (ui.dlg || ui.folha) { diz(`${dono.nome} pegou ${oPeao(p)} antes.`); return; } d = abreEscolha('sala'); }
    if (d) { d.espera = -1; disputada(d, p); }
    return;
  }
  if (d && d.como === 'sala' && d.alerta && d.espera < 0 && tomadas(d).has(d.cur)) { disputada(d, d.cur); return; }      // a que foi sugerida também acabou de sair
  if (d && d.como === 'sala' && d.espera >= 0 && d.espera === minha) { d.espera = -1; som('compra'); festeja(minha); trava('camada'); desenha(); }
  if (!souDono && !jaAbriu && quer < 0 && !ui.dlg && !ui.folha) abreEscolha('sala');      // quem criou a sala manda o código primeiro, e escolhe pelo botão
}
function contaPersonagem() {                                     // quem não escolheu descobre com quem ficou
  const i = quer < 0 && P && P.S ? Sala.assento(P, meuId) : -1;
  if (i >= 0) diz(`Você ficou com ${oPeao(P.S.eq[i].peca)}.`);
}
const SETAS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 };
function andaNaGrade(passo) {
  const d = escolha(), i = ELENCO.indexOf(d.cur), n = ELENCO.length, k = i + passo;
  if (d.indo) return;
  d.cur = ELENCO[(k % n + n) % n]; d.aviso = '';
  desenha();
  const e = document.querySelector(`#camada [data-a="mira-peca"][data-x="${d.cur}"]`); if (e) e.focus({ preventScroll: true });
}

function telaEscolha(d) {
  const p = d.cur, t = tomadas(d), dono = t.get(p), minha = jaMinha(d), x = Arte.PECAS[p], f = Peoes && Peoes.INFO && Peoes.INFO[p] || {};
  const ultima = d.i === d.fila.length - 1, pessoas = d.como === 'sala' ? P.gente.length : d.como === 'juntos' ? cfg.lugares.filter(y => !y.maq).length : 0;
  const prontos = d.como === 'sala' ? t.size + (minha >= 0) : t.size + (d.indo ? 1 : 0);
  const titulo = d.como === 'juntos' ? `Vez de ${esc(nomeDoLugar(d.fila[d.i]))} escolher` : d.como === 'lugar' ? `Personagem de ${esc(cfg.lugares[d.fila[0]].maq ? 'uma máquina' : nomeDoLugar(d.fila[0]))}` : 'Quem você vai ser?';
  const quem = esc(oPeao(p)), comeca = d.faz && ultima ? '<small>e começar a partida</small>' : '';
  const [txt, desliga] = d.indo ? [`${esc(OPeao(p))} entrou no jogo`, true]
    : d.como === 'sala' && d.espera === p && minha !== p ? ['Guardando a escolha', true]
    : minha === p ? [d.como === 'sala' ? 'Pronto<small>voltar para a sala</small>' : `Ficar com ${quem}`, false]
    : dono ? d.como === 'lugar' ? [`Trocar com ${esc(dono)}`, false] : [`Já é de ${esc(dono)}`, true]
    : [`Escolher ${quem}${comeca}`, false];
  return `<div class="veu v-escolha"><div class="caixa escolha${d.indo ? ' indo' : ''}" role="dialog" aria-modal="true" aria-labelledby="caixa-t" tabindex="-1" style="--c:${x.cor};--t:${Arte.sobre(x.cor)}">
  <header><button type="button" class="ic" data-a="escolha-volta" aria-label="Voltar">${Arte.traco('volta')}</button><h2 id="caixa-t">${titulo}</h2>${pessoas > 1 ? `<span class="esc-conta">${prontos} de ${pessoas}<span> ${plural(prontos, 'pronto', 'prontos')}</span></span>` : ''}</header>
  <div class="esc-palco"><div id="esc-3d" aria-hidden="true"></div>${d.aviso ? `<p class="esc-aviso${d.alerta ? ' alerta' : ''}" role="alert">${esc(d.aviso)}</p>` : ''}</div>
  <div class="esc-nome" role="status"><h3>${x.nome}</h3>${f.apelido ? `<b>${esc(f.apelido)}</b>` : ''}${f.frase ? `<p>${esc(f.frase)}</p>` : ''}</div>
  <div class="esc-grade" role="radiogroup" aria-label="Personagens">${ELENCO.map(i => { const q = t.get(i), meu = i === minha || (d.indo && i === p), c = Arte.PECAS[i]; return `<button type="button" role="radio" class="esc-p${q ? ' tomada' : ''}${meu ? ' minha' : ''}" data-a="mira-peca" data-x="${i}" aria-checked="${i === p}" tabindex="${i === p ? 0 : -1}" aria-label="${c.nome}${q ? `, já é de ${esc(q)}` : meu ? ', é o seu' : ''}" style="--c:${c.cor};--t:${Arte.sobre(c.cor)}">${retratos().has(i) ? `<span class="retrato retrato-${i}"></span>` : Arte.ficha(i, 46)}${q || meu ? `<i>${q ? esc(q) : d.como === 'juntos' || d.como === 'lugar' ? esc(cfg.lugares[d.fila[d.i]].maq ? 'Máquina' : nomeDoLugar(d.fila[d.i])) : 'Você'}</i>` : ''}</button>`; }).join('')}</div>
  <footer>${(d.como === 'sala' ? P.op.criador : ajustando()) ? `<p class="esc-modo">${AVISO_CRIADOR}</p>` : ''}${b('prim', 'escolhe-peca', txt, p, desliga ? ' disabled' : '')}</footer></div></div>`;
}

// A abertura: a caixa do jogo em 3D. Aparece primeiro a imagem parada, e a cena entra por cima quando fica pronta; sem 3D, fica a imagem.
let capa = null, semCapa = !window.Capa;
function arrumaCapa(t) {
  const onde = t === 'inicio' && $('#capa-3d');
  if (!onde) { if (capa) { const c = capa; capa = null; clearTimeout(c.h); if (c.olho) c.olho.disconnect(); try { if (c.v) c.v.destroi(); } catch { /* já caiu */ } } return; }
  const nasceu = !capa;
  if (nasceu) { capa = { el: document.createElement('div'), v: null, olho: null, h: 0 }; capa.el.className = 'capa-cena'; if (window.Capa) capa.el.style.backgroundImage = `url(${Capa.FOTO})`; else { const h = $('.capa h1'); if (h) h.classList.remove('so-leitor'); } }
  if (capa.el.parentNode !== onde) onde.appendChild(capa.el);
  if (!nasceu) return;
  const minha = capa, mede = () => { if (window.Capa) Capa.encaixa(minha.el); if (minha.v) minha.v.redimensiona(); }, cai = () => { semCapa = true; try { if (minha.v) minha.v.destroi(); } catch { /* já caiu */ } minha.v = null; minha.el.classList.remove('viva'); };
  mede();
  try { if (window.ResizeObserver) { minha.olho = new ResizeObserver(mede); minha.olho.observe(minha.el); } } catch { /* navegador antigo: vale o resize da janela */ }
  if (semCapa) return;
  capa.h = setTimeout(() => {                                    // depois do primeiro desenho da tela, para os botões responderem na hora
    if (capa !== minha) return;
    try { minha.v = Capa.monta(minha.el, { quieto: quieto(), aoFalhar: () => { if (capa === minha) cai(); } }); } catch { cai(); }
  }, 260);
}

// O palco em 3D vive fora do texto da tela: a cada atualização ele volta para o lugar, sem recomeçar.
let palco = null, semVitrine = false;
const noPalco = f => { if (!palco || !palco.v) return; try { f(palco.v); } catch { semVitrine = true; try { palco.v.destroi(); } catch { /* já caiu */ } palco.v = null; palco.p = -1; palco.el.textContent = ''; arrumaPalco(); } };
function arrumaPalco() {
  const d = escolha();
  if (!d) { if (palco) { const v = palco.v, o = palco.olho; palco = null; if (o) o.disconnect(); try { if (v) v.destroi(); } catch { /* já caiu */ } } return; }
  const onde = $('#esc-3d');
  if (!onde) return;
  const nasceu = !palco;
  if (nasceu) { palco = { el: document.createElement('div'), v: null, p: -1, olho: null }; palco.el.className = 'esc-tela'; }
  if (palco.el.parentNode !== onde) onde.appendChild(palco.el);
  if (nasceu && !semVitrine && Peoes && typeof Peoes.vitrine === 'function') {
    const meu = palco;
    try { palco.v = Peoes.vitrine(palco.el, { quieto: quieto(), aoFalhar: () => { if (palco === meu) noPalco(() => { throw 0; }); } }); } catch { semVitrine = true; palco.el.textContent = ''; }
    try { if (palco.v && window.ResizeObserver) { palco.olho = new ResizeObserver(medePalco); palco.olho.observe(palco.el); } } catch { /* navegador antigo: vale o resize da janela */ }
  }
  if (palco.p === d.cur) return;
  palco.p = d.cur;
  if (palco.v) noPalco(v => v.mostra(d.cur));
  else palco.el.innerHTML = retratos().has(d.cur) ? `<span class="retrato esc-foto retrato-${d.cur}"></span>` : `<span class="esc-foto">${Arte.ficha(d.cur, 200)}</span>`;
}
function festeja(p) { arrumaPalco(); noPalco(v => v.mostra(p, { festa: true })); }
function medePalco() { noPalco(v => { if (v.redimensiona) v.redimensiona(); }); }
function pausaPalco(b) { noPalco(v => { if (v.pausa) v.pausa(!!b); }); }

/* ---------- o visual do tabuleiro ---------- */
// Só deste aparelho: guardado aqui, e nunca passa pela sala. mesa.js lê window.DONOS_VISUAL quando a mesa é criada.
const temas = () => Array.isArray(Arte.TEMAS) ? Arte.TEMAS : [];
const temVisual = () => temas().length > 0;
const visual = (() => { const v = guarda.le('visual') || {}, t = temas(); return { tema: t.some(x => x.id === v.tema) ? v.tema : t.length ? t[0].id : '', cidades: v.cidades === 'miniatura' ? 'miniatura' : 'desenho' }; })();
window.DONOS_VISUAL = { ...visual };
function mudaVisual(campos) {
  Object.assign(visual, campos);
  guarda.poe('visual', visual);
  window.DONOS_VISUAL = { ...visual };
  desmontaMesa();                                                // com partida aberta, a mesa nasce de novo já no visual novo
  desenha();
}
const CIDADES_NO_MEIO = [{ id: 'desenho', nome: 'Desenhadas' }, { id: 'miniatura', nome: 'Em miniatura', texto: 'Só no tabuleiro em 3D' }];
const opcoesVisual = () => `<div class="uma">${temas().map(t => op('vis-tema', t.id, visual.tema === t.id, esc(t.nome), t.texto ? esc(t.texto) : '')).join('')}</div><h3 class="sub">Cidades no meio do tabuleiro</h3><div class="duas">${(Array.isArray(Arte.CIDADES) ? Arte.CIDADES : CIDADES_NO_MEIO).filter(c => c.id === 'desenho' || c.id === 'miniatura').map(c => op('vis-cidades', c.id, visual.cidades === c.id, esc(c.nome), c.texto ? esc(c.texto) : '')).join('')}</div><p class="nota">Vale só neste aparelho. Cada um pode ter o seu.</p>`;
const blocoVisual = () => temVisual() ? `<section class="bloco" role="group"><h2>Visual do tabuleiro</h2>${opcoesVisual()}</section>` : '';

/* ---------- ajustes da mesa: fim, aluguel que sobe, dinheiro das casas, duração e os guardados ---------- */

const ordinal = k => ['', 'primeira', 'segunda'][k] || k + 'ª';
const comoAcaba = (o, n) => o.fim === 'rodadas' ? `Depois de ${o.rodadas} rodadas, vence o maior patrimônio.` : n && o.falidos >= n - 1 ? `Com ${n} participantes, é o mesmo que até sobrar um.` : `Na ${ordinal(o.falidos)} falência, a rodada termina e vence o maior patrimônio.`;
const altaDaMesa = o => o.alta === undefined ? M.altaPadrao(o.regra) : o.alta;
const escolheAlta = o => { const k = altaDaMesa(o); return `<section class="bloco" role="group"><h2>Aluguel que sobe</h2><div class="quatro">${[0, 10, 15, 25].map(x => op('alta', x, x === k, x ? x + 'ª' : 'Nunca', x ? 'rodada' : 'não sobe')).join('')}</div><p class="nota">${k ? `Da rodada ${k} em diante, o aluguel vale uma vez e meia, e sobe mais a cada ${TEMA.altaCada} rodadas.` : 'O aluguel fica igual do começo ao fim.'}</p></section>`; };

// "34:300,37:0", o formato do motor, e um mapa da casa para o valor.
const valorDasCasas = v => new Map(v ? v.split(',').map(x => x.split(':').map(Number)) : []);
function ajustaCasas(a, quatro) {
  const t = TEMA.tabelas[M.TAB], m = valorDasCasas(a.casas), nada = x => x ? rs(x) : 'Nada', lado = (h, c) => `<section class="lado"><h3>${h}</h3>${c}</section>`;
  return (t.parada ? lado('Parar na Partida', `<div class="tres">${[['1', 'Como passar'], ['2', 'O dobro'], ['3', 'O triplo']].map(([x, y]) => op('aj-parada', x, +x === (a.parada || t.parada), y)).join('')}</div>`) : '')
    + (t.pote ? lado('Feriado', `<div class="duas">${op('aj-pote', 1, a.pote !== 0, 'Paga o pote', 'O que se pagou de imposto e carta')}${op('aj-pote', 0, a.pote === 0, 'Não paga nada', 'Só descanso')}</div>`) : '')
    + (t.fecha ? lado('Completar uma cidade', quatro('aj-fecha', [0, 1, 2, 3].map(x => x * t.fecha), a.fecha === undefined ? t.fecha : a.fecha, nada)) : '')
    + M.casasDoBanco().map(c => lado(`${esc(c.nome)}: ${c.t === 'bonus' ? 'recebe' : 'paga'}`, `<div class="quatro">${[0, .5, 1, 2].map(x => Math.round(c.valor * x)).map(x => op('aj-banco', c.k + ':' + x, x === (m.has(c.k) ? m.get(c.k) : c.valor), nada(x))).join('')}</div>`)).join('');
}

/* Quanto costuma durar com estes ajustes. MEDIDO: partidas só de máquinas, em minutos a 18 s por vez, por número de participantes, por aluguel (normal, alto, roubado) e por rodada em que ele começa a subir
   (nunca, 10, 15, 25): a partida inteira, até a primeira e até a segunda falência. DURA já traz o ritmo de gente; daqui sai só a proporção. Refazer com teste/duracao.js se as regras mudarem muito. */
const MEDIDO = {
  2: [[[49,49,49], [25,25,25], [26,26,26], [31,31,31]], [[39,39,39], [23,23,23], [23,23,23], [26,26,26]], [[33,33,33], [20,20,20], [23,23,23], [24,24,24]]],
  3: [[[58,48,58], [37,28,37], [37,31,37], [43,36,43]], [[48,38,48], [29,24,29], [33,26,33], [37,32,37]], [[40,32,40], [27,23,27], [29,24,29], [33,29,33]]],
  4: [[[77,54,63], [45,34,40], [46,38,42], [53,42,48]], [[59,41,49], [37,29,33], [42,30,36], [45,37,42]], [[49,34,41], [34,25,31], [34,28,31], [43,32,38]]],
  6: [[[91,58,63], [54,40,45], [58,43,49], [67,52,56]], [[68,45,52], [47,34,40], [50,40,42], [57,45,50]], [[61,38,45], [45,31,36], [46,34,39], [52,38,45]]],
  8: [[[101,62,68], [66,46,51], [75,50,57], [84,60,65]], [[82,48,54], [60,38,45], [62,45,50], [72,48,54]], [[72,41,47], [54,34,40], [59,38,44], [65,41,47]]],
  10: [[[109,63,70], [79,54,59], [84,57,60], [92,63,70]], [[90,54,61], [71,45,51], [75,51,56], [84,54,61]], [[84,45,54], [64,39,47], [71,45,50], [77,45,54]]] };
const CURTA = 35;                                                // em minutos: abaixo disto, a tela avisa
function preveDuracao(o, n) {
  const a = o.criador ? aj() : {}, k = [0, 10, 15, 25].indexOf(altaDaMesa(o)), perto = Object.keys(MEDIDO).map(Number), x = perto.filter(y => y <= n).pop(), y = perto.find(z => z >= n);
  const le = (alug, alta, q) => (MEDIDO[x][alug][alta][q] + MEDIDO[y][alug][alta][q]) / 2;
  const base = DURA[o.regra][n] / le(0, o.regra === 'rapida' ? 2 : 0, 0) * DURA_RITMO[ritmoDe({ ritmo: a.ritmo, rit: o.rit })], cheia = le(a.alug || 0, Math.max(0, k), 0) * base;
  return o.fim === 'falencia' ? Math.min(cheia, le(a.alug || 0, Math.max(0, k), o.falidos) * base) : o.fim === 'rodadas' ? Math.min(cheia, o.rodadas * n * .3 * base) : cheia;
}

// Os ajustes guardados neste aparelho, com nome: só os da mesa. Nada do que é de cada pessoa (dinheiro, imóveis, sorte) entra, porque na outra sala as pessoas são outras.
const DA_MESA_TODA = ['saldo', 'volta', 'alug', 'ritmo', 'parada', 'pote', 'fecha', 'casas', 'mostra', 'revela'], MAX_MODELOS = 12, MAX_NOME_MODELO = 24;
const nomeDoModelo = t => Sala.corta(String(t || '').replace(/\s+/g, ' ').trim(), MAX_NOME_MODELO).trim();
function modeloCerto(m) {
  if (!m || typeof m !== 'object' || !nomeDoModelo(m.nome)) return null;
  const { regra, fim, minutos, falidos, rodadas, alta, nivel, rit } = m, novo = { nome: nomeDoModelo(m.nome), ...arrumaRegras({ regra, fim, minutos, falidos, rodadas, alta, nivel, rit }) };
  if (!m.aj || typeof m.aj !== 'object') return novo;
  const int = (x, a, z) => Number.isInteger(x) && x >= a && x <= z, j = m.aj, casas = M.casasCertas(j.casas), e01 = x => x === 0 || x === 1;
  const serve = { saldo: int(j.saldo, 100, 20000), volta: int(j.volta, 0, 2000), alug: int(j.alug, 0, 2), ritmo: int(j.ritmo, 0, 2), parada: int(j.parada, 1, 5), pote: j.pote === 0, fecha: int(j.fecha, 0, 2000), casas: !!casas, mostra: e01(j.mostra), revela: e01(j.revela) };
  return { ...novo, aj: Object.fromEntries(DA_MESA_TODA.filter(k => serve[k]).map(k => [k, k === 'casas' ? casas : j[k]])) };
}
const modelos = () => { const v = guarda.le('modelos'); return (Array.isArray(v) ? v : []).map(modeloCerto).filter(Boolean).slice(0, MAX_MODELOS); };
const mexendoNaMesa = () => tela === 'sala' ? mando() && !!P && !P.S : tela === 'juntos' || tela === 'solo';
function escolheModelo() {
  const v = modelos();
  return `<section class="bloco" role="group"><h2>Ajustes guardados</h2>${v.length ? `<ul class="sala-lista">${v.map((m, i) => `<li><div><b>${esc(m.nome)}</b><span>${esc(regrasTxt({ ...m, criador: !!m.aj }))}</span></div><button type="button" class="mini" data-a="modelo-usa" data-x="${i}" aria-label="Usar ${esc(m.nome)}">Usar</button><button type="button" class="ic fino" data-a="modelo-apaga" data-x="${i}" aria-label="Apagar ${esc(m.nome)}">${Arte.traco('fecha', 20)}</button></li>`).join('')}</ul>` : '<p class="nota">Guarde as regras desta mesa com um nome, para usar em outra partida sem escolher tudo de novo.</p>'}${b('claro', 'modelo-novo', 'Guardar os ajustes de agora')}</section>`;
}
function gGuardar() {
  return { titulo: 'Guardar os ajustes', corpo: `<section class="lado"><h3>Nome</h3><input class="campo" id="campo-modelo" data-i="modelo" maxlength="${MAX_NOME_MODELO}" placeholder="Noite em família" value="${esc(ui.modelo || '')}" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Nome destes ajustes"${ui.campoErro === 'modelo' && ui.erro ? ' aria-invalid="true" aria-describedby="erro-modelo"' : ''}>${erroHTML('modelo')}<p class="nota">Fica só neste celular. Entram as regras e os ajustes da mesa. O dinheiro, os imóveis e a sorte de cada pessoa não entram.</p></section>`, pe: b('prim', 'modelo-guarda', 'Guardar') };
}
function usaModelo(m) {
  mudaCfg({ regra: m.regra, fim: m.fim, minutos: m.minutos, falidos: m.falidos, rodadas: m.rodadas, alta: m.alta, rit: m.rit, nivel: m.nivel, niveis: [], criador: !!m.aj });
  if (m.aj) mudaAj({ ...Object.fromEntries(DA_MESA_TODA.map(k => [k, undefined])), ...m.aj });
  diz(`Ajustes de ${m.nome} na mesa.`);
}

/* ---------- telas fora da partida ---------- */

const SEM_LIGACAO = 'Jogo caseiro, sem fins comerciais. Não tem ligação com a Estrela nem com a Anthropic.';
function tInicio() {
  const saves = [['juntos', 'Num aparelho só'], ['solo', 'Contra a máquina']].map(([m, t]) => ({ m, t, g: guardada(m) })).filter(x => x.g)
    .map(x => ({ q: x.g.quando || 0, a: 'continua', x: x.m, acabou: x.g.S.fase === 'fim', t: x.g.S.fase === 'fim' ? 'Ver o resultado da partida' : 'Continuar a partida', s: x.g.S.fase === 'fim' ? `${x.t}, vitória de ${esc(junta(x.g.S.fim.venc.map(i => x.g.S.eq[i].nome)))}` : `${x.t}, rodada ${x.g.S.rod}` }));
  const r = redeGuardada();
  if (r) saves.push({ q: r.quando || 0, a: 'volta-rede', x: '', t: 'Voltar para a partida', s: `Sala ${esc(r.cod)}` });
  saves.sort((x, y) => y.q - x.q);
  const abertas = saves.filter(s => !s.acabou);
  const botao = (s, c) => b(c, s.a, `${s.t}<small>${s.s}</small>`, s.x);
  const cartao = (classe, a, x, traco, t) => b(classe, a, `<i>${Arte.traco(traco, 26)}</i><span>${t}</span>`, x);
  return `<section class="capa${abertas.length ? ' com-partida' : ''}"><div class="capa-topo"><div id="capa-3d" aria-hidden="true"></div><h1 class="so-leitor">${esc(NOME)}</h1><p>Compre, construa, cobre aluguel e negocie com a família.</p></div>
  <div class="capa-acoes">${abertas.map((s, i) => botao(s, i ? 'jogo' : 'ouro')).join('')}
  ${cartao(abertas.length ? 'jogo' : 'ouro', 'ir', CFG.rede ? 'rede' : 'foraDaRede', 'celulares', 'Cada um no seu celular')}<div class="duas">${cartao('jogo alto', 'ir', 'juntos', 'roda', 'Todos num aparelho só')}${cartao('jogo alto', 'ir', 'solo', 'maquina', 'Contra a máquina')}</div>
  ${saves.filter(s => s.acabou).map(s => botao(s, 'vidro')).join('')}<div class="capa-pe">${CAMP && CAMP.temHistoria() ? cartao('vidro', 'campeonato', undefined, 'taca', 'Campeonato') : ''}${cartao('vidro', 'regras', undefined, 'livro', 'Como jogar')}${botaoSom('b vidro')}</div><p class="aviso-casa">${SEM_LIGACAO}</p></div></section>`;
}
const conviteSom = () => EMO ? EMO.convite() : '';               // a pergunta do som, uma vez por aparelho
function tJuntos() {
  const L = cfg.lugares, n = L.length, gentes = L.filter(x => !x.maq).length;
  return topoSimples('Todos num aparelho só') + `<section class="bloco" role="group"><h2>Quem joga</h2><ul class="lugares">${L.map((x, i) => `<li>${botaoPeca(x.peca, 'peca', i, `Personagem de ${esc(x.maq ? 'uma máquina' : nomeDoLugar(i))}: ${Arte.PECAS[x.peca].nome}. Trocar`)}${x.maq ? '<span class="campo maq">Máquina</span>' : `<input class="campo" id="campo-l${i}" data-i="l${i}" maxlength="14" placeholder="${SUGERIDOS[i]}" value="${esc(x.nome)}" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Nome do participante ${i + 1}"${ui.campoErro === 'l' + i && ui.erro ? ` aria-invalid="true" aria-describedby="erro-l${i}"` : ''}>`}<button type="button" class="ic fino" data-a="tira-lugar" data-x="${i}" aria-label="Tirar ${esc(x.maq ? 'a máquina' : nomeDoLugar(i))}"${n <= MIN || (!x.maq && gentes < 2) ? ' disabled' : ''}>${Arte.traco('fecha', 20)}</button></li>${erroHTML('l' + i)}`).join('')}</ul>
  <div class="duas">${b('claro', 'mais-pessoa', 'Mais uma pessoa', undefined, n >= MAX ? ' disabled' : '')}${b('claro', 'mais-maquina', 'Mais uma máquina', undefined, n >= MAX ? ' disabled' : '')}</div>
  <p class="nota">Escrevam na ordem em que estão sentados. Antes de começar, cada pessoa escolhe o seu personagem.</p></section>
  ${escolheRegras(cfg, n)}${L.some(x => x.maq) ? escolheNivel(cfg) : ''}${blocoVisual()}${conviteSom()}${b('prim', 'comeca-juntos', `Começar com ${n} participantes`)}`;
}
const campoNome = comPeca => `<section class="bloco" role="group"><h2>${comPeca ? 'Seu nome e seu personagem' : 'Seu nome'}</h2><div class="nome-peca${comPeca ? '' : ' so-nome'}">${comPeca ? botaoPeca(cfg.peca, 'peca', 'eu', `Seu personagem: ${Arte.PECAS[cfg.peca].nome}. Trocar`) : ''}<input class="campo" id="campo-nome" data-i="nome" maxlength="14" placeholder="Como vão te chamar" value="${esc(nome)}" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Seu nome"${ui.campoErro === 'nome' && ui.erro ? ' aria-invalid="true" aria-describedby="erro-nome"' : ''}></div>${erroHTML('nome')}</section>`;
function tSolo() {
  return topoSimples('Contra a máquina') + `${campoNome(true)}
  <section class="bloco" role="group"><h2>Adversários</h2>${passador('robos', 'robos', 0, `${cfg.robos} ${plural(cfg.robos, 'máquina', 'máquinas')}`, cfg.robos <= 1, cfg.robos >= MAX - 1, 'Tirar uma máquina', 'Pôr mais uma máquina')}</section>
  ${escolheNivel(cfg)}${escolheRegras(cfg, cfg.robos + 1)}${blocoVisual()}${conviteSom()}${b('prim', 'comeca-solo', 'Começar a partida')}`;
}
// A sala da página privada: a resposta pode demorar, e pode ser não.
function salaPrivada(e) {
  if (e === 'tem') {
    CFG.rede = CFG.privada = true;
    let c = ''; try { c = sessionStorage.getItem('donos/sala') || ''; } catch { /* sem armazenamento */ }
    const r = tela === 'inicio' && !modo && !ui.folha && !ui.dlg && c ? redeGuardada() : null;
    if (r && r.cod === c) { voltaParaRede(r); return; }        // a página recarregou no meio da partida
    if (tela === 'foraDaRede') { vai('rede'); return; }
  } else if (modo !== 'rede') { CFG.rede = false; if (tela === 'rede') { vai('foraDaRede'); return; } }
  desenha();
}
function tForaDaRede() {
  const p = Privada ? Privada.estado() : 'fora', outros = `${b('claro', 'ir', 'Todos num aparelho só', 'juntos')}${b('claro', 'ir', 'Contra a máquina', 'solo')}`;
  if (p === 'procura') return topoSimples('Cada um no seu celular') + `<div class="bloco solto"><p class="grande" role="status">Abrindo a sala desta página.</p><p>Leva alguns segundos. Se não abrir, dá para jogar com todos num aparelho só.</p>${outros}</div>`;
  if (p === 'negada') return topoSimples('Cada um no seu celular') + `<div class="bloco solto"><p class="grande">Este celular não pôde entrar na sala.</p><p>Entre com a sua conta do Claude e peça para quem mandou o link convidar você pelo nome ou pelo e-mail, em Compartilhar. Com link aberto a sala não funciona.</p>${b('prim', 'recarrega', 'Tentar de novo')}${outros}</div>`;
  return topoSimples('Cada um no seu celular') + `<div class="bloco solto"><p class="grande">Esta página não deixa um celular conversar com o outro.</p><p>Para jogar cada um no seu, é preciso a versão publicada na internet.</p>
  ${CFG.enderecoPublico ? `<a class="b prim" href="${esc(CFG.enderecoPublico)}" target="_blank" rel="noopener">Abrir a versão da internet</a>` : ''}<p>Aqui dá para jogar com todos num aparelho só ou contra a máquina.</p>${b(CFG.enderecoPublico ? 'claro' : 'prim', 'ir', 'Todos num aparelho só', 'juntos')}${b('claro', 'ir', 'Contra a máquina', 'solo')}</div>`;
}
function tRede() {
  return topoSimples('Cada um no seu celular') + `${ui.erro && !ui.campoErro ? `<p class="erro solto" role="alert">${esc(ui.erro)}</p>` : ''}${campoNome()}
  <section class="bloco" role="group"><h2>Entrar numa sala</h2><input class="campo codigo" id="campo-cod" data-i="cod" maxlength="4" placeholder="ABCD" value="${esc(codDigitado)}" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Código da sala, 4 letras"${ui.campoErro === 'cod' && ui.erro ? ' aria-invalid="true" aria-describedby="erro-cod"' : ''}>${erroHTML('cod')}${b('prim', 'entra', 'Entrar na sala')}</section>
  <section class="bloco" role="group"><h2>Ou criar uma sala</h2><p class="nota">Você escolhe as regras e manda o código para os outros. Se você sair do navegador por um momento, a partida segue nos outros celulares.</p>${b('claro', 'cria', 'Criar uma sala')}</section>`;
}
function tOutraAba() {
  return `<div class="bloco solto"><h1>O jogo está aberto em outra aba</h1><p>Só uma aba por celular joga. Esta parou, para a partida não se misturar.</p>${b('prim', 'usa-aqui', 'Usar nesta aba')}${b('liso', 'ir', 'Voltar ao início', 'inicio')}</div>`;
}
const quemCriou = () => P && P.gente[0] ? esc(P.gente[0].nome) : 'quem criou a sala';
function avisoDaRede() {
  const passou = Date.now() - entrouEm;
  if (modo !== 'rede' || ligado || passou < 5000) return '';
  if (navigator.onLine === false) return '<p class="aviso">Sem internet neste celular. Tentando ligar de novo.</p>';
  if (CFG.privada && Privada.estado() === 'negada') return '<p class="aviso">Este celular perdeu o acesso à sala. Abra o jogo de novo pelo convite. Se não voltar, peça para quem convidou conferir o Compartilhar.</p>';
  return `<p class="aviso">A ligação com a sala ${P && P.S ? 'caiu' : 'ainda não abriu'}.${CFG.privada && !P && passou > 15000 ? ' Confira se você entrou no Claude com a conta que foi convidada.' : passou > 15000 ? ' Troque o Wi-Fi pelos dados do celular, ou o contrário.' : ' Tentando de novo.'}</p>`;
}
// iPhone antigo não deixa a página manter a tela acesa: a pessoa precisa saber, ou some da partida sem entender.
const telaApaga = () => 'wakeLock' in navigator ? '' : '<p class="nota">Este celular apaga a tela sozinho, e quem some por um minuto é trocado pela máquina até voltar. Durante o jogo, deixe o Bloqueio Automático em Nunca, nos ajustes de tela.</p>';
const regrasTxt = o => `Regra ${o.regra === 'rapida' ? 'rápida' : 'clássica'}, ${o.fim === 'tempo' ? `com tempo de ${tempoTxt(o.minutos)}` : o.fim === 'falencia' ? `até a ${ordinal(o.falidos)} falência` : o.fim === 'rodadas' ? `em ${o.rodadas} rodadas` : 'até sobrar um'}.${o.alta === undefined ? '' : o.alta ? ` O aluguel sobe da rodada ${o.alta} em diante.` : ' O aluguel não sobe.'}${o.criador || o.rit === undefined ? '' : ` Ritmo ${NOME_RITMO[o.rit].toLowerCase()}.`}${o.criador ? ' Modo criador ligado.' : ''}`;
const esperaPagina = () => !!P && paginasVelhas(VE_AJUSTES).length > 0;
function tSala() {
  const barra = `<header class="barra"><button type="button" class="ic" data-a="sair" aria-label="Sair da sala">${Arte.traco('volta')}</button><h1>Sala de espera</h1></header>${avisoDaRede()}`;
  if (!P) {
    const demora = Date.now() - entrouEm > 9000;
    return barra + `<div class="bloco solto"><p class="grande">Procurando a sala ${esc(cod)}.</p>${demora && ligado ? `<p>Ninguém respondeu com esse código ainda. Confira as letras e peça para quem criou a sala deixar o jogo aberto na tela.</p>${b('claro', 'troca-codigo', 'Trocar o código')}` : ''}</div>`;
  }
  const total = P.gente.length + P.maquinas;
  const pcs = Sala.pecas(P.gente, total);
  const dentro = P.gente.some(g => g.id === meuId);
  const robos = Sala.nomesDeMaquina(P.gente.map(g => g.nome), P.maquinas);
  const sumiu = g => g.id !== meuId && sumiuEm.has(g.id);
  const tem = g => Sala.donoDaPeca(P, g.pc) === g ? g.pc : -1, faltam = P.gente.filter(g => tem(g) < 0), minha = minhaNaSala();
  const quem = `<ul class="sala-lista">${P.gente.map((g, i) => `<li${sumiu(g) ? ' class="fora"' : ''}>${g.id === meuId ? botaoPeca(tem(g), 'peca', 'eu', tem(g) < 0 ? 'Escolher o seu personagem' : `Seu personagem: ${Arte.PECAS[tem(g)].nome}. Trocar`) : tem(g) < 0 ? '<span class="sem-peca" aria-hidden="true">?</span>' : retrato(tem(g), 40)}<div><b>${esc(g.nome)}</b><span>${[i === 0 ? 'criou a sala' : '', g.id === meuId ? 'este celular' : '', tem(g) < 0 ? 'ainda sem personagem' : Arte.PECAS[tem(g)].nome, sumiu(g) ? 'fora' : ''].filter(Boolean).join(', ')}</span></div>${mando() && i ? `<button type="button" class="mini" data-a="tira" data-x="${esc(g.id)}" aria-label="Tirar ${esc(g.nome)} da sala">Tirar</button>` : ''}</li>`).join('')}${robos.map((x, i) => `<li>${retrato(pcs[P.gente.length + i], 40)}<div><b>${esc(x)}</b><span>máquina ${NIVEIS[nivelDe(P.op, i)].toLowerCase()}</span></div></li>`).join('')}</ul>`;
  const codigo = `<div class="codigo-grande"><span>Código da sala</span><b>${esc(cod)}</b>${b('prim', 'convida', 'Mandar o convite')}</div>${CFG.privada && souDono ? '<p class="nota centro">Os outros abrem este mesmo jogo na conta deles do Claude e digitam o código. Cada um precisa ter sido convidado em Compartilhar.</p>' : ''}` + conviteSom() + (CAMP ? CAMP.naSala() : '');
  const titulo = `<h2>Na sala, ${total} de ${MAX}</h2>`;
  const falta = dentro && minha < 0 ? `<section class="bloco chama-escolha"><h2>Falta o seu personagem</h2>${b('prim', 'peca', 'Escolher o personagem', 'eu')}</section>` : '';
  if (!souDono) return barra + falta + codigo + `<section class="bloco">${titulo}${quem}<p class="nota">${regrasTxt(P.op)}</p>${P.op.criador ? avisoDoModo() : ''}${telaApaga()}</section>${blocoVisual()}<p class="espera">${!dentro ? 'Entrando na sala.' : sumiu(P.gente[0]) ? `${quemCriou()} está fora agora. Só quem criou a sala pode começar.` : `Esperando ${quemCriou()} começar.`}</p>`;
  if (!mando()) return barra + codigo + `<section class="bloco">${titulo}${quem}</section><p class="espera">Voltando para a sala.</p>`;
  return barra + codigo + falta + `<section class="bloco">${titulo}${quem}${P.gente.some(sumiu) ? '<p class="nota">O lugar de quem está fora fica guardado. Se a partida começar antes, a pessoa entra quando voltar.</p>' : ''}
  ${passador('sala-robo', 'sala-robo', 0, `${P.maquinas} ${plural(P.maquinas, 'máquina', 'máquinas')}`, P.maquinas < 1, total >= MAX, 'Tirar uma máquina', 'Pôr uma máquina')}${telaApaga()}</section>
  ${P.op.criador ? `<p class="aviso fixo">${AVISO_CRIADOR}</p>` : ''}${escolheRegras(P.op, Math.max(2, total))}${P.maquinas ? escolheNivel(P.op) : ''}${blocoVisual()}${faltam.length && total > 1 ? `<p class="nota centro">Ainda sem personagem: ${esc(junta(faltam.map(g => g.nome)))}. Quem não escolher recebe um livre.</p>` : ''}${esperaPagina() ? `<p class="aviso fixo">${recarreguem(paginasVelhas(VE_AJUSTES))}</p>` : ''}${b('prim', 'comeca-rede', total < 2 ? 'Esperando mais alguém entrar' : `Começar com ${total} participantes`, undefined, total < 2 || esperaPagina() ? ' disabled' : '')}`;
}

/* ---------- a tela da partida ---------- */

// Enquanto a mesa mostra o que acabou de acontecer, os botões da vez esperam. Lance, proposta e obra dos outros não seguram nada.
const LEVES = new Set(['leilao', 'lance', 'saiLeilao', 'propoe', 'propFim', 'assume', 'volta', 'hipoteca', 'resgata', 'constroi', 'desfaz', 'troca', 'desfez', 'criaRs', 'criaCasa', 'modoCriador', 'cobranca']);
// O pagamento de um não tira da tela o botão de quem ainda vai pagar, e a bolinha de quem joga acende junto com o aviso de que a vez chegou.
// Num aparelho só ela espera o aviso: o celular ainda está na mão de quem acabou de jogar.
const leve = t => LEVES.has(t) || (t === 'paga' && S.fase === 'cobranca') || (t === 'vez' && S.fase === 'rolar' && modo !== 'juntos' && possoJogar(M.esperado(S)));
const ocupado = () => tocando && (!leve(cenaAgora) || cenas.some(e => !leve(e.t)));
const minutosQueFaltam = () => { const r = M.restante(S); return r === null ? null : Math.max(0, r - Math.min(120000, Date.now() - chegouEm)); };
function relogioTxt() {
  if (S.fase === 'fim') return '';
  if (S.ultima) return 'Última rodada';
  if (S.op.fim !== 'tempo') return '';
  const ms = minutosQueFaltam();
  return ms < 60000 ? 'Menos de 1 min' : `${tempoCurto(ms)}`;
}
const tempoCurto = ms => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 : ''}` : `${m} min`; };
function topo() {
  const m = M.multiplicador(S), t = relogioTxt();
  return `<button type="button" class="ic" data-a="menu" aria-label="Menu">${Arte.traco('menu')}</button><div class="topo-meio"><b>${S.fase === 'fim' ? 'Fim da partida' : `Rodada ${vis ? vis.rod : S.rod}${S.op.fim === 'rodadas' ? ` de ${S.op.rodadas}` : ''}`}</b>${m > 1 ? `<span>Aluguéis ${String(m).replace('.', ',')} vezes</span>` : ''}${S.op.criador ? '<span>Modo criador</span>' : ''}</div>${t ? `<span class="topo-tempo">${Arte.traco('relogio', 17)}${t}</span>` : ''}${modo === 'juntos' && pilha.length ? `<button type="button" class="ic" data-a="desfaz" aria-label="Desfazer a última jogada">${Arte.traco('desfaz')}</button>` : ''}`;
}
// O tabuleiro em tela cheia: inteiro, de perto, girado, inclinado. A partida segue por trás, e o botão de baixo avisa quando ela espera alguém daqui.
const vistaDaMesa = () => { try { return T && T.vista ? T.vista() : { modo: 'segue', casa: -1, deCima: false }; } catch { return { modo: 'segue', casa: -1, deCima: false }; } };
function botoesDaMesa() {
  if (!T || ui.geral) return '';
  return (vistaDaMesa().modo === 'segue' ? '' : `<button type="button" class="tab-b" data-a="de-perto">${Arte.traco('mira', 20)}Voltar à peça</button>`) + `<button type="button" class="tab-b abre" data-a="geral">${Arte.traco('cheia', 20)}Ver o tabuleiro</button>`;
}
function esperaAqui() {                                          // o que a partida espera de quem está com este aparelho
  if (!S || S.fase === 'fim' || ocupado()) return '';
  if (S.leilao) return S.leilao.dentro.some(i => i !== S.leilao.de && possoJogar(i)) ? 'Tem leilão aberto.' : '';
  const e = M.esperado(S);
  if (Bc.contasDaqui().length) return modo === 'juntos' ? `Falta ${nm(e)} pagar.` : 'Falta o seu pagamento.';
  return !possoJogar(e) ? '' : modo === 'juntos' ? `Vez de ${nm(e)}.` : 'É a sua vez.';
}
function mandoDaMesa() {
  if (!T || !ui.geral) return '';
  const o = vistaDaMesa(), plana = T.modo === 'plano', c = o.casa, k = CASAS[c], v = vis || copiaVis();
  const bt = (a, x, icone, txt, nome, off) => `<button type="button" data-a="${a}"${x === undefined ? '' : ` data-x="${x}"`} aria-label="${nome}"${off ? ' disabled' : ''}>${Arte.traco(icone)}<span>${txt}</span></button>`;
  const sub = c < 0 ? '' : k.preco ? `${tipoTxt(c)}, ${v.dono[c] >= 0 ? 'de ' + S.eq[v.dono[c]].nome : 'à venda'}` : '';
  const chama = esperaAqui();
  const rola = podeRolar() ? `<div class="com-bolinha">${bolinha('Jogar os dados')}<p class="recado"><b>${modo === 'juntos' ? `Vez de ${nm(M.esperado(S))}` : 'Sua vez'}</b><span>Toque na bolinha, aqui ou no meio do tabuleiro.</span></p></div>` : '';
  return rola + (c >= 0
    ? `<button type="button" class="mando-casa" data-a="casa" data-x="${c}" style="--c:${k.preco ? corFundo(c) : 'var(--azul)'}"><span><b>${esc(casa0(c))}</b>${sub ? `<i>${esc(sub)}</i>` : ''}</span><em>Ver a ficha</em></button>`
    : podeRolar() ? '' : `<p class="mando-casa">${o.modo === 'inteiro' ? 'Toque numa casa para chegar perto. Arraste para girar.' : 'Arraste para passear. Com dois dedos, aproxime e gire.'}</p>`) +
    `<div class="mando-bts">${bt('zoom', -1, 'menos', 'Afastar', 'Afastar', o.modo === 'inteiro')}${bt('zoom', 1, 'mais', 'Aproximar', 'Aproximar')}${bt('girar', 1, 'girar', 'Girar', 'Girar o tabuleiro')}${plana ? '' : bt('inclinar', undefined, o.deCima ? 'cubo' : 'mapa', o.deCima ? 'Inclinar' : 'De cima', o.deCima ? 'Inclinar o tabuleiro' : 'Ver de cima')}${bt('inteiro', undefined, 'cheia', 'Inteiro', 'Ver o tabuleiro inteiro', o.modo === 'inteiro')}</div>` +
    b(chama ? 'prim' : 'claro', 'geral', `${chama ? chama + ' ' : ''}Voltar ao jogo`);
}
function pintaMando() {
  if (!S || tela !== 'jogo') return;
  pinta($('#tab-botoes'), botoesDaMesa());
  pinta($('#tab-mando'), mandoDaMesa());
}
// Põe a tela no estado certo (cheia ou não), e conta à mesa que parte dela ficou livre, para o tabuleiro caber ali.
function arrumaMesa() {
  const cheia = !!ui.geral && !!T, mudouCheia = !!T && !!T.cheia !== cheia;
  $('#jogo').classList.toggle('aberta', cheia);
  for (const x of ['#jogo-topo', '#fila', '#painel', '#pe']) $(x).inert = cheia;
  pintaMando();
  if (!T || !T.margens) return;
  semQuebrar(() => {
    if (mudouCheia) T.redimensiona();
    const c = cheia && $('#tab').getBoundingClientRect(), m = cheia && $('#tab-mando').getBoundingClientRect(), f = cheia && $('#tab-topo').getBoundingClientRect();
    const lado = cheia && m.left - c.left > c.width * .4;        // celular deitado: os botões ficam à direita
    T.margens(!cheia ? { c: 0, b: 0, e: 0, d: 0 } : { c: lado ? 6 : f.top - c.top + 42, b: lado ? 6 : Math.max(0, c.bottom - m.top), e: 0, d: lado ? c.right - m.left : 0 });
    if (mudouCheia) { T.cheia = cheia; T.geral(cheia); }
  });
  if (mudouCheia) pintaMando();
}

function avisos() {
  let h = avisoDaRede();
  const eu = meuLugar();
  if (modo === 'rede') {
    if (voltando() && !h) h += papel.espera.length ? avisoDeEspera() : '<p class="aviso">Voltando para a partida.</p>';
    if (!h && pares.some(p => p.ve > VERSAO)) h += `<div class="aviso"><p>Há uma versão mais nova do jogo.</p>${b('claro', 'recarrega', 'Atualizar a página')}</div>`;
    if (eu < 0 && tinhaLugar === P.g) h += '<p class="aviso">Você ficou fora, e o seu lugar passou para outro celular. Aqui dá para assistir.</p>';
    else if (eu < 0) h += `<p class="aviso">Esta partida já tinha começado, e você está assistindo.${semLugar()}</p>`;
    if (mando() && S.fase !== 'fim') {
      const fora = ausentes().filter(i => S.vivo[i] && (S.eq[i].tipo === 'gente' || S.eq[i].piloto));
      const outro = pares.find(p => !P.assentos.includes(p.id) && P.gente.some((g, i) => i > 0 && Sala.mesmoNome(g.nome, p.nm) && foraDoAr(i)));
      const novo = !outro && chegouDepois();
      if (outro) h += `<div class="aviso"><p>Outro celular entrou com o nome ${esc(Sala.limpaNome(outro.nm))}. É a mesma pessoa?</p>${b('prim', 'outro-aparelho', `Devolver o lugar de ${esc(Sala.limpaNome(outro.nm))}`, esc(outro.id))}</div>`;
      else if (novo) h += `<div class="aviso"><p>${esc(novo.nome)} chegou com a partida andando.</p>${b('prim', 'da-lugar', `Dar o lugar de ${nm(novo.i)}${S.eq[novo.i].tipo === 'maquina' && !S.eq[novo.i].era ? ' (máquina)' : ''}`, esc(novo.id))}${b('liso', 'so-assiste', 'Deixar só assistindo', esc(novo.id))}</div>`;
      else if (fora.length) h += avisoDeFora(fora);
    } else if (podeSeguirSem() && S.fase !== 'fim') {            // quem criou a sala saiu, e a mesa espera por alguém que não está
      const fora = ausentes().filter(i => S.vivo[i] && (S.eq[i].tipo === 'gente' || S.eq[i].piloto) && (M.esperado(S) === i || devePara(i)));
      if (fora.length) h += avisoDeFora(fora);
    }
  }
  const p = propostasParaMim()[0];
  if (p && !(ui.folha && ui.folha.t === 'negociar')) h += `<button type="button" class="aviso proposta" data-a="abre" data-x="negociar">${Arte.ficha(S.eq[p.de].peca, 26)}<span><b>${nm(p.de)}</b> ${p.era ? 'respondeu' : 'fez uma proposta'}${modo === 'juntos' ? ` a <b>${nm(p.para)}</b>` : ''}${p.era ? ' com outra oferta' : ''}.</span><em>Ver</em></button>`;
  return h;
}
// Quem está fora, e o botão para a mesa seguir sem a pessoa. É do criador da sala; se foi o criador que saiu, de quem guarda a mesa no lugar.
const devePara = i => S.op.pix === 1 && S.dividas.some(d => d.de === i);
const podeSeguirSem = () => modo === 'rede' && !!P && !!P.S && guardo() && (souDono || ausentes().includes(P.assentos.indexOf(P.h)));
function avisoDeFora(fora) {
  const d = fora.find(devePara), i = d === undefined ? fora[0] : d;
  return d === undefined ? `<div class="aviso"><p>${nm(i)} está fora.</p>${b('claro', 'assume', `A máquina joga por ${nm(i)}`, i)}</div>`
    : `<div class="aviso"><p>A partida espera ${nm(i)} voltar para pagar.</p>${b('claro', 'assume', `Seguir sem ${nm(i)}: a máquina joga e paga`, i)}</div>`;
}
// Este aparelho voltou, e quem ficou jogando ainda não apareceu: só a pessoa decide seguir da mesa que está aqui.
function avisoDeEspera() {
  const v = papel.espera.map(id => { const g = P.gente.find(x => x.id === id); return g ? g.nome : ''; }).filter(Boolean);
  const nomes = v.length > 3 ? v.slice(0, 2).concat(`mais ${v.length - 2}`) : v;
  return `<div class="aviso"><p>Esperando ${esc(junta(nomes))} ${v.length > 1 ? 'abrirem' : 'abrir'} o jogo. Se alguém jogou sem você, continuar daqui apaga essas jogadas.</p>${b('claro', 'segue-daqui', 'Continuar daqui')}</div>`;
}
// O que dizer a quem está só assistindo: nunca prometer um lugar que quem criou a sala não tem como dar.
function semLugar() {
  const i = S.eq.findIndex(e => Sala.mesmoNome(e.nome, nome));
  if (i > 0 && P.assentos[i] && foraDoAr(i)) return ` ${quemCriou()} pode te devolver o lugar.`;
  if (i >= 0) return ` Já tem alguém com o nome ${esc(nome)}. Para ganhar um lugar, saia e entre de novo com outro nome.`;
  return Sala.lugarLivre(P, []) >= 0 ? ` ${quemCriou()} pode te dar o lugar de uma máquina.` : '';
}
const propostasParaMim = () => S ? S.prop.filter(p => modo === 'juntos' ? gente(p.para) : p.para === meuLugar()) : [];
// Aparelho presente, sem lugar na mesa, e o assento que ele poderia ocupar: o de uma máquina ou o de quem está fora há mais de 2 min.
function chegouDepois() {
  const i = Sala.lugarLivre(P, ausentes(SOLTA_LUGAR));
  if (i < 0) return null;
  const p = pares.find(q => !q.h && !P.assentos.includes(q.id) && !soAssistem.has(q.id) && Sala.daLugar(P, meuId, i, q.id, q.nm, ausentes(SOLTA_LUGAR)) !== P);
  return p ? { id: p.id, nome: Sala.limpaNome(p.nm), i } : null;
}

function pintaFila() {
  const n = S.eq.length, v = vis || copiaVis();
  const cols = n <= 5 ? n : Math.ceil(n / 2);
  const el = $('#fila');
  if (el.style) el.style.setProperty('--cols', cols);
  const cheia = cols > 4;                                        // 5 por linha: a cor da borda já diz de quem é, e o saldo fica com a largura toda
  pinta(el, S.eq.map((e, i) => {
    const estado = !v.vivo[i] ? 'fora do jogo' : foraDoAr(i) ? 'sem sinal' : v.preso[i] ? 'no Pátio' : '';
    return `<button type="button" class="cartinha${cheia ? ' cheia' : ''}${i === v.vez && v.vivo[i] && S.fase !== 'fim' ? ' vez' : ''}${v.vivo[i] ? '' : ' caiu'}" data-a="pessoa" data-x="${i}" data-q="${i}" style="--c:${Arte.PECAS[e.peca].cor}" aria-label="${nm(i)}, ${rs(v.saldo[i])}${estado ? ', ' + estado : ''}${i === v.vez ? ', está na vez' : ''}"><span${e.nome.length > (cheia ? 8 : cols > 3 ? 10 : 99) ? ' class="fino"' : ''}>${CAMP ? CAMP.marca(i, 14) : ''}${nm(i)}</span>${cheia ? '' : Arte.ficha(e.peca, 18)}${v.vivo[i] ? Bc.saldo(i, true) : `<b>${e.saiu ? 'Saiu' : 'Faliu'}</b>`}${estado && v.vivo[i] ? `<em>${Arte.traco(foraDoAr(i) ? 'semSinal' : 'grade', 15)}</em>` : ''}</button>`;
  }).join(''));
}
function cartaoHTML(i) {
  const v = vis || copiaVis();
  return Bc.faixa(i, S.leilao && S.leilao.de === i ? `${rs(S.leilao.lance)} no lance` : S.passes[i] ? `${S.passes[i]} ${plural(S.passes[i], 'carta', 'cartas')} de liberação` : v.preso[i] ? 'No Pátio do Detran' : '');
}
const quemMostra = () => {                                       // de quem é o cartão do painel
  if (modo !== 'juntos') return meuLugar();
  const e = M.esperado(S);
  return gente(e) ? e : -1;
};
const chaveDoPainel = () => S.fase === 'cobranca' ? ['cobranca', meuLugar(), Bc.contasDaqui().map(d => d.id).join() || S.dividas.length, ocupado(), !!pedido && daVezT(pedido.t), vezNaFila()].join('|') : S.leilao ?      // o pagamento de outra pessoa não mexe no botão de quem ainda vai pagar
  ['leilao', S.leilao.id, S.leilao.lance, S.leilao.de, ocupado()].join('|') : [S.fase, S.tk, S.vez, ocupado(), meuLugar(), !!pedido && daVezT(pedido.t), vezNaFila(), S.fase === 'rolar' ? S.preso[S.vez] : S.fase === 'divida' ? Math.max(0, S.dividas.findIndex(d => d.de === meuLugar())) : S.fase === 'obras' ? M.grupoDe(S.pos[S.vez]).reduce((n, c) => n + S.obra[c], 0) : 0].join('|');

function painel() {
  const q = quemMostra(), cab = q >= 0 && S.eq[q] ? cartaoHTML(q) : '', n = cab && ['rolar', 'comprar', 'carta'].includes(S.fase) && S.vivo[q] ? quantasCartas(q) : 0;      // no leilão, na dívida e na obra, o espaço é dos botões da hora
  const mao = n ? `<button type="button" class="mao" data-a="abre" data-x="titulos"><span class="leque" aria-hidden="true">${leque(q, 10)}</span><b>${n === 1 ? 'Ver 1 cartinha' : `Ver ${n} cartinhas`}</b></button>` : '';
  return cab + `<div class="acao">${acao()}</div>` + mao;
}
const dito2 = (t, sub = '') => `<p class="recado"><b>${t}</b>${sub ? `<span>${sub}</span>` : ''}</p>`;
// É a hora de alguém deste aparelho jogar os dados? A bolinha do meio do tabuleiro e a do painel fazem a mesma coisa, e só nesta hora.
const podeRolar = () => !!S && tela === 'jogo' && S.fase === 'rolar' && !S.leilao && !ocupado() && !ui.dlg && !ui.folha && possoJogar(M.esperado(S)) && !(pedido && daVezT(pedido.t)) && !vezNaFila();
const bolinha = nome => `<button type="button" class="bolinha" data-a="rolar" data-x="${S.tk}" aria-label="${nome}"><span>Claude</span></button>`;
const comBolinha = (t, sub, nome) => `<div class="com-bolinha">${bolinha(nome)}${dito2(t, sub)}</div>`;
function acao() {
  if (S.fase === 'fim') return b('prim', 'ver-fim', 'Ver o resultado');
  const eu = meuLugar(), e = M.esperado(S);
  if (modo !== 'juntos' && eu >= 0 && !S.vivo[eu]) { if (!S.leilao) return dito2('Você saiu da partida.', 'Dá para continuar assistindo.') + esperaMaquina(); }
  if (ocupado()) return dito2(S.leilao ? `Leilão ${esc(com('d', S.leilao.casa))}` : vis && vis.vivo[vis.vez] ? `Vez de ${nm(vis.vez)}` : 'Um instante', '');
  if (S.leilao) return painelLeilao();
  const meu = possoJogar(e), tk = S.tk;
  if ((pedido && daVezT(pedido.t)) || vezNaFila()) return pedido && pedido.t === 'quitar' ? dito2('Mandando o Pix', 'Um instante.') : dito2('Um instante', '');
  if (S.fase === 'cobranca' || S.fase === 'divida') return Bc.painel();
  if (S.fase === 'rolar') {
    if (!meu) return dito2(e === eu ? 'É a sua vez' : `Vez de ${nm(e)}`, voltando() ? porQueEspera() : eu >= 0 && S.eq[e].tipo === 'gente' ? 'Enquanto isso, dá para ver as cartinhas, hipotecar e negociar.' : '') + esperaMaquina();
    if (S.preso[e]) {
      const podePagar = S.saldo[e] >= TEMA.fianca;
      return comBolinha(`${modo === 'juntos' ? nm(e) + ' está' : 'Você está'} no Pátio do Detran`, 'Toque na bolinha para tentar dados iguais. ' + (S.preso[e] === 3 ? `Última tentativa: sem dados iguais, paga ${rs(TEMA.fianca)} e anda.` : `Tentativa ${S.preso[e]} de 3, e eles liberam de graça.`), 'Tentar dados iguais') + `<div class="duas">${b('claro', 'pagar', `Pagar ${rs(TEMA.fianca)}`, tk, podePagar ? '' : ' disabled')}${S.passes[e] ? b('claro', 'passe', 'Usar a carta', tk) : ''}</div>`;
    }
    const dupla = S.duplas > 0;
    return comBolinha(modo === 'juntos' ? `Vez de ${nm(e)}` : 'Sua vez', `${dupla ? M.tabela(S).uma ? 'Dados iguais: mais uma jogada. ' : `Dados iguais: joga de novo.${S.duplas === 2 ? ' Na terceira vez seguida, vai para o Pátio.' : ''} ` : ''}Toque na bolinha do Claude para jogar os dados.`, 'Jogar os dados');
  }
  if (S.fase === 'comprar') {
    const c = S.pos[e], preco = CASAS[c].preco;
    if (!meu) return placa(c, `<em>${rs(preco)}</em>`) + dito2(`${nm(e)} decide se compra`) + esperaMaquina();
    const falta = preco - M.livre(S, e);
    return placa(c, `<em>${rs(preco)}</em><u>${aluguelCurto(c)}</u>`) + (falta > 0
      ? dito2(`Faltam ${rs(falta)} para comprar`) + `<div class="duas">${b('claro', 'abre', 'Levantar dinheiro', 'titulos')}${b('claro', 'leiloar', 'Mandar a leilão', tk)}</div>`
      : `<div class="duas">${b('prim', 'comprar', 'Comprar', tk)}${b('claro', 'leiloar', 'Mandar a leilão', tk)}</div>`);
  }
  if (S.fase === 'obras') return painelObras(e, meu, tk);
  if (S.fase === 'carta') {
    const k = M.CARTAS[S.carta];
    return `<div class="sorte"><b>${esc(k.texto)}</b><span>${efeito(k, e)}</span></div>` + (meu ? b('prim', 'ok', 'Certo', tk) : dito2(`Carta de ${nm(e)}`) + esperaMaquina());
  }
  return '';
}
// As três propriedades da cidade, com o que já foi construído em cada uma.
const tresObras = g => `<ul class="tres-obras" style="--c:${TEMA.grupos[g].hex};--t:${Arte.sobre(TEMA.grupos[g].hex)}">${M.GRUPOS[g].map(c => `<li><span>${esc(casa0(c))}</span><em>${S.hip[c] ? 'Hipotecada' : S.obra[c] ? Arte.casinha(S.obra[c], 14) : 'Terreno'}</em></li>`).join('')}</ul>`;
// Quem parou numa cidade toda sua constrói quanto quiser antes de passar a vez.
function painelObras(e, meu, tk) {
  const g = CASAS[S.pos[e]].g, nome = TEMA.grupos[g].nome, faixa = tresObras(g);
  if (!meu && modo !== 'juntos' && e === meuLugar()) return dito2('É a sua vez', voltando() ? porQueEspera() : '') + faixa;
  if (!meu) return dito2(`${nm(e)} parou em ${esc(nome)}`, 'A cidade é toda de quem parou: dá para construir.') + faixa + esperaMaquina();
  const todo = M.GRUPOS[g].every(c => S.dono[c] === e), j = proximaObra(g, e, true), erro = M.pode(S, e, j, 'gente'), hotel = S.obra[j.casa] === 4;
  const indo = !!pedido && pedido.t === 'construir' || fila.some(x => x.a && x.a.t === 'construir');      // a obra está a caminho da mesa: outro toque não manda mais uma
  const fez = S.ev.slice(S.ev.map(x => x.t).lastIndexOf('obras') + 1).some(x => x.t === 'constroi' && x.q === e);
  return dito2(todo ? `${esc(nome)} é toda ${modo === 'juntos' ? 'de ' + nm(e) : 'sua'}. Hora de construir!` : `${esc(nome)} não está mais completa`, erro ? esc(erro) : `Agora: ${hotel ? 'hotel' : `${S.obra[j.casa] + 1}ª casinha`} ${esc(com('n', j.casa))}. O aluguel sobe para ${rs(Math.round(M.alugueis(S, j.casa)[S.obra[j.casa] + 1] * M.multiplicador(S)))}.`) + faixa +
    `<div class="duas">${erro ? b('claro', 'abre', 'Ver as cartinhas', 'titulos') : b('prim', 'sobe', `Construir ${hotel ? 'hotel' : 'casinha'}<small>${rs(CASAS[j.casa].casa)}</small>`, g, indo ? ' disabled' : '')}${b('claro', 'seguir', fez ? 'Pronto' : 'Não construir', tk)}</div>`;
}
// Contra a máquina e num aparelho só, quem tem pressa não espera a pausa dela.
const esperaMaquina = () => modo !== 'rede' && mandaNasMaquinas() && R.proxima(S) ? b('liso', 'rapido', cfg.rapido ? 'Máquina rápida. Voltar ao normal' : 'Acelerar a máquina') : '';
function aluguelCurto(c) {
  const k = CASAS[c];
  const v = x => rs(Math.round(x * M.multiplicador(S)));          // já com a alta temporada
  if (k.t === 'cidade') return `Aluguel ${v(M.alugueis(S, c)[0])}, com hotel ${v(M.alugueis(S, c)[5])}`;
  return k.t === 'loja' ? `Aluguel de ${v(M.alugueisLojas(daMesa())[0])} a ${v(M.alugueisLojas(daMesa())[7])}, pelo número de lojas` : `Aluguel de ${aluguelTxt(c)}`;
}
function efeito(k, i) {
  const v = typeof k.v === 'number' ? rs(k.v) : '';
  if (k.t === 'obras') { const t = M.custoObras(S, i, k); return `Pague ${rs(k.v[0])} por casinha e ${rs(k.v[1])} por hotel. ${t ? `Dá ${rs(t)}.` : 'Sem obras, não paga nada.'}`; }
  switch (k.t) {
    case 'ganha': return `Receba ${v}.`;
    case 'paga': return `Pague ${v}.`;
    case 'cada': return `Receba ${v} de cada participante.`;
    case 'paraCada': return `Pague ${v} a cada participante.`;
    case 'passe': return 'Guarde esta carta. Ela libera do Pátio do Detran uma vez.';
    case 'patio': return S.foi && !S.foi[i] ? 'Vá ao Pátio do Detran, sem receber na Partida. É a primeira vez: vai só de visita.' : 'Vá para o Pátio do Detran, sem receber na Partida.';
    case 'vai': return k.v === 0 ? `Vá até a Partida e receba ${rs(M.parada(daMesa()))}.` : `Vá até ${esc(com('', k.v))}.${k.v <= S.pos[i] ? ` Passa pela Partida e recebe ${rs(M.volta(daMesa()))}.` : ''}`;
    case 'proxima': return 'Vá até a próxima loja Fancar.';
    case 'volta': return `Volte ${k.v} casas.`;
    default: return '';
  }
}
// De quanto em quanto o leilão sobe: de 50 em 50, e de 10 em 10 no imóvel barato. O passo que a mesa escolhe fica para os próximos; no barato, só para aquele.
const BARATO = 100;
// Se ninguém da disputa alcança esse lance, desce sozinho para o passo que alguém alcança.
function passoDoLeilao(l) {
  const caro = CASAS[l.casa].preco > BARATO, quero = ui.passo && (caro || ui.passoEm === l.id) ? ui.passo : caro ? 50 : 10;
  const alguem = p => l.dentro.some(i => gente(i) && i !== l.de && S.saldo[i] >= (l.de < 0 ? 0 : l.lance) + p);
  return [100, 50, 10].find(p => p <= quero && alguem(p)) || quero;
}
// Os três lances de quem está no próprio celular. Para abrir: o mínimo, um quarto e metade do preço; depois, 10, 50 ou 100 a mais.
function lancesDe(l, min, saldo) {
  const p = CASAS[l.casa].preco, dez = x => Math.round(x / 10) * 10;
  return [...new Set(l.de < 0 && p > BARATO ? [min, dez(p / 4), dez(p / 2)] : [min, min + 40, min + 90])].filter(v => v <= saldo);
}
function painelLeilao() {
  const l = S.leilao, eu = meuLugar(), c = l.casa;
  const cab = placa(c, `<em>${l.de < 0 ? 'Sem lance' : rs(l.lance)}</em><u>${l.de < 0 ? `Preço de tabela: ${rs(CASAS[c].preco)}` : `Maior lance: ${nm(l.de)}`}</u>`);
  const min = l.de < 0 ? TEMA.minimoLeilao : l.lance + TEMA.passoLeilao;
  if (modo === 'juntos') {
    const passo = passoDoLeilao(l), deu = (l.de < 0 ? 0 : l.lance) + passo, valor = Math.max(min, deu);
    const pessoas = l.dentro.filter(i => gente(i));
    const maquinas = !!R.proxima(S);                             // a máquina que só observa não prende o martelo
    return cab + `<div class="quanto"><b>Quem dá ${rs(valor)}?</b>${[10, 50, 100].map(x => op('passo', x, passo === x, '+' + x)).join('')}</div>
    <div class="quem-da${pessoas.length > 6 ? ' muitos' : ''}">${pessoas.map(i => `<button type="button" class="da" data-a="lance-de" data-x="${i}" data-v="${valor}"${i === l.de || S.saldo[i] < valor ? ' disabled' : ''}>${Arte.ficha(S.eq[i].peca, 22)}<span>${nm(i)}</span></button>`).join('')}</div>
    ${b('claro gruda', 'martelo', maquinas ? 'Esperando os lances da máquina' : l.de < 0 ? 'Ninguém quer' : `Vendido a ${nm(l.de)} por ${rs(l.lance)}`, l.lance, maquinas ? ' disabled' : '')}`;
  }
  const rel = modo === 'rede' ? `<p class="martelo" id="rel-leilao">${marteloTxt()}</p>` : '';
  if (eu < 0 || !l.dentro.includes(eu)) return cab + dito2(eu >= 0 && S.vivo[eu] ? 'Você está fora deste leilão' : 'Leilão', `Na disputa: ${junta(l.dentro.map(nm))}.`) + rel;
  if (l.de === eu) return cab + dito2('O maior lance é seu', 'Esperando os outros.') + rel;
  const pode = S.saldo[eu] >= min;
  const valores = lancesDe(l, min, S.saldo[eu]), forte = Math.min(CASAS[c].preco > BARATO ? 1 : 0, valores.length - 1);      // o lance do meio é o que chama: é ele que faz o leilão andar
  return cab + (pode ? `<div class="tres lances">${valores.map((v, i) => b(i === forte ? 'prim' : 'claro', 'lance', rs(v), v, pedido ? ' disabled' : '')).join('')}</div>` : dito2('Seu saldo não cobre o próximo lance')) +
    `<div class="duas">${b('claro', 'sair-leilao', l.de < 0 ? 'Não quero' : 'Sair do leilão', l.id, pedido ? ' disabled' : '')}${pode ? '' : b('claro', 'abre', 'Levantar dinheiro', 'titulos')}</div>` + rel;
}
function marteloTxt() {
  if (!S || !S.leilao || modo !== 'rede') return '';
  const falta = Math.ceil(((S.leilao.de < 0 ? Sala.TEMPOS.SEM_LANCE : Sala.TEMPOS.MARTELO) - (Date.now() - leilaoDesde)) / 1000);
  return falta > 0 ? `${S.leilao.de < 0 ? 'Sem lance, acaba' : 'Vendido'} em ${falta} s` : falta > -3 ? 'Batendo o martelo' : 'Esperando a mesa responder';
}
setInterval(() => {                                              // os relógios da tela, sem redesenhar o resto
  if (tela !== 'jogo' || !S || document.hidden) return;
  const r = $('#rel-leilao'); if (r) { const t = marteloTxt(); if (r.textContent !== t) { r.textContent = t; $('#painel').__html = null; } }
  if (S.op.fim === 'tempo') pinta($('#jogo-topo'), topo());
}, 500);

function pe() {
  const n = propostasParaMim().length;
  const bt = (t, icone, nomeB, extra = '') => `<button type="button" data-a="abre" data-x="${t}" aria-expanded="${!!ui.folha && ui.folha.t === t}">${Arte.traco(icone)}<span>${nomeB}</span>${extra}</button>`;
  return bt('titulos', 'titulos', 'Cartinhas') + bt('negociar', 'troca', 'Negociar', n ? `<i aria-label="${n} ${plural(n, 'proposta', 'propostas')}">${n}</i>` : '') + bt('mesa', 'mesa', 'Placar') + bt('historico', 'lista', 'Histórico') + (podeMexer() ? bt('criador', 'coroa', 'Criador') : '');
}

/* ---------- gavetas: propriedades, casa, negociar, placar, histórico, regras ---------- */

function folhaVale() {
  const f = ui.folha;
  if (f.t === 'regras' || f.t === 'campeonato') return true;
  if (f.t === 'ajustes') return ajustando();
  if (f.t === 'guardar') return mexendoNaMesa();
  if (!S || tela !== 'jogo') return false;
  if (f.t === 'criador' && !podeMexer()) return false;
  if (f.t === 'juntar' && !Bc.juntarVale()) return false;        // juntou e pagou, ou a conta não existe mais
  return S.fase !== 'fim' || tocando || ui.verFim;
}
function folha() {
  const f = ui.folha;
  if (!f) return '';
  const g = { titulos: gTitulos, casa: gCasa, negociar: gNegociar, mesa: gMesa, historico: gHistorico, juntar: () => Bc.gJuntar(f.x), regras: gRegras, criador: gCriador, ajustes: gAjustes, guardar: gGuardar, campeonato: () => CAMP.folha() }[f.t]();
  return `<div class="veu" data-a="fecha-fora"><section class="gaveta" role="dialog" aria-modal="true" aria-labelledby="gaveta-t" tabindex="-1"><header>${g.volta ? `<button type="button" class="ic" data-a="${g.volta[0]}"${g.volta[1] === undefined ? '' : ` data-x="${g.volta[1]}"`} aria-label="Voltar">${Arte.traco('volta')}</button>` : ''}<h2 id="gaveta-t">${g.titulo}</h2><button type="button" class="ic" data-a="fecha" aria-label="Fechar">${Arte.traco('fecha')}</button></header>${chamado()}<div class="rola" data-rola="${f.t}${f.k === undefined ? '' : ' ' + esc(f.k)}">${g.corpo}</div>${g.pe ? `<footer>${g.pe}</footer>` : ''}</section></div>`;
}
// Com a gaveta aberta, a pessoa não vê o painel: se a mesa espera por ela, a gaveta avisa.
function chamado() {
  if (!S || S.fase === 'fim' || tela !== 'jogo' || modo === 'juntos' || ocupado()) return '';
  const eu = meuLugar(), l = S.leilao;
  const contas = Bc.contasDaqui(), semRs = Bc.semSaldo();
  const t = contas.length ? (ui.folha.t === 'juntar' ? '' : Bc.textoPagar(contas)) : semRs ? (['titulos', 'juntar'].includes(ui.folha.t) ? '' : `Faltam ${rs(semRs.valor - S.saldo[eu])} para pagar ${semRs.para >= 0 ? nm(semRs.para) : 'o banco'}`) : l ? (l.dentro.includes(eu) && l.de !== eu ? `Leilão ${esc(com('d', l.casa))}: ${l.de < 0 ? 'sem lance' : rs(l.lance)}` : '') : M.esperado(S) !== eu || !possoJogar(eu) ? '' : S.fase === 'obras' ? `Você pode construir em ${esc(TEMA.grupos[CASAS[S.pos[eu]].g].nome)}` : 'É a sua vez';
  return t ? `<button type="button" class="chamado" data-a="fecha-tudo"><span>${t}</span><em>Ir para a mesa</em></button>` : '';
}
// Num aparelho só, a gaveta pergunta de quem se trata.
function escolhePessoa(q, a, lista = S.eq.map((_, i) => i).filter(gente)) {
  return lista.length < 2 ? '' : `<div class="quem">${lista.map(i => `<button type="button" class="chip" data-a="${a}" data-x="${i}" aria-pressed="${i === q}">${Arte.ficha(S.eq[i].peca, 22)}${nm(i)}</button>`).join('')}</div>`;
}
const obraTxt = n => n === 5 ? 'hotel' : n ? `${n} ${plural(n, 'casinha', 'casinhas')}` : '';
const aluguelTxt = c => CASAS[c].t === 'empresa' ? `${String(M.vezesEmpresa(daMesa()) * M.multiplicador(S)).replace('.', ',')} vezes os dados` : rs(M.aluguel(S, c));
// O que falta para construir na cidade g, para quem é dono de alguma coisa nela: [cumprido, texto].
function passosDaObra(g, q) {
  const v = M.GRUPOS[g], nome = TEMA.grupos[g].nome, faltam = v.filter(c => S.dono[c] !== q), presas = v.filter(c => S.dono[c] === q && S.hip[c]);
  const la = S.fase === 'obras' && S.vez === q && CASAS[S.pos[q]].g === g;
  return [[!faltam.length, faltam.length ? `Ter as 3 de ${nome}. Falta${faltam.length > 1 ? 'm' : ''} ${junta(faltam.map(c => `${casa0(c)} (${S.dono[c] >= 0 ? 'de ' + nm0(S.dono[c]) : 'sem dono'})`))}.` : `Ter as 3 de ${nome}.`],
    [!faltam.length && !presas.length, presas.length ? `Nenhuma hipotecada. Resgate ${junta(presas.map(casa0))}.` : 'Nenhuma hipotecada.'],
    [la, `Parar numa delas, na própria vez. Aí a mesa abre o botão Construir.`]];
}
const botaoHipoteca = (c, q, classe = 'mini') => S.hip[c]
  ? `<button type="button" class="${classe}" data-a="resgatar" data-x="${c}"${M.pode(S, q, { t: 'resgatar', casa: c }, 'gente') ? ' disabled' : ''}>Resgatar por ${rs(M.valorResgate(c))}</button>`
  : M.grupoComObra(S, c) ? '' : `<button type="button" class="${classe}" data-a="hipotecar" data-x="${c}">Hipotecar +${rs(M.valorHipoteca(c))}</button>`;
function gTitulos() {
  const f = ui.folha;
  let q = f.q;
  if (q === undefined || !S.eq[q]) q = euNaFolha();
  if (q < 0) q = S.vez;
  const meu = possoJogar(q);
  const meus = M.TITULOS.filter(c => S.dono[c] === q);
  const esperando = pedido && pedido.casa !== undefined || fila.length;
  const conta = meu ? Bc.semSaldo() : null, aperto = !!conta && conta.de === q;      // precisando de dinheiro: hipotecar e vender ficam logo embaixo de cada cartinha
  const lugarDa = (c, op) => `<div class="vaga-t">${cartinha(c, op)}${aperto && !(op && op.falta) ? botaoHipoteca(c, q) : ''}</div>`;
  const blocos = [];
  TEMA.grupos.forEach((gr, g) => {
    const todas = M.GRUPOS[g], tenho = todas.filter(c => S.dono[c] === q);
    if (!tenho.length) return;
    const passos = passosDaObra(g, q), falta = passos.find(x => !x[0]), n = todas.reduce((x, c) => x + S.obra[c], 0);
    const dica = n === 15 ? 'Hotel nas três: não dá para construir mais.' : tenho.length < 3 ? passos[0][1].replace(/^Ter as 3 de .*?\. /, '') + ' Com as 3, dá para construir.' : !passos[1][0] ? 'Cidade completa, mas com hipoteca: resgate para poder construir.' : S.fase === 'obras' && !falta ? 'Dá para construir agora.' : `Cidade completa! Quando parar numa das 3, dá para construir${n ? ' mais' : ''}.`;
    blocos.push(`<section class="grupo" style="--c:${gr.hex};--t:${Arte.sobre(gr.hex)}"><h3>${esc(gr.nome)}<span>${tenho.length} de 3</span></h3><div class="tits">${todas.map(c => lugarDa(c, { falta: S.dono[c] !== q })).join('')}</div>${aperto && n ? `<div class="obrar"><button type="button" class="mini" data-a="desce" data-x="${g}">Vender uma obra +${rs(M.valorVenda(todas[0]))}</button></div>` : ''}<p class="nota">${esc(dica)}</p></section>`);
  });
  const lojas = M.LOJAS.filter(c => S.dono[c] === q), L = M.alugueisLojas(daMesa()).map(v => rs(Math.round(v * M.multiplicador(S))));
  if (lojas.length) blocos.push(`<section class="grupo" style="--c:#20242B;--t:#fff"><h3>Lojas Fancar<span>${lojas.length} de ${M.LOJAS.length}</span></h3><div class="tits">${lojas.map(c => lugarDa(c)).join('')}</div><p class="nota">Cada loja vale sozinha: compra, cobra e hipoteca sem depender das outras. Com ${lojas.length}, cada uma cobra ${L[lojas.length - 1]}.${lojas.length < 8 ? ` Com ${lojas.length + 1}, ${L[lojas.length]}.` : ''}</p></section>`);
  const emp = meus.filter(c => CASAS[c].t === 'empresa');
  if (emp.length) blocos.push(`<section class="grupo" style="--c:#6C7480;--t:#fff"><h3>Empresas<span>${emp.length} de ${CASAS.filter(c => c.t === 'empresa').length}</span></h3><div class="tits">${emp.map(c => lugarDa(c)).join('')}</div><p class="nota">Cada empresa vale sozinha e cobra ${aluguelTxt(emp[0])} de quem parar nela.</p></section>`);
  const d = aperto ? conta : null;
  const livre = M.livre(S, q);
  const resumo = `<div class="resumo">${Bc.abreCartao(q)}<span>Saldo<b>${rs(S.saldo[q])}</b></span>${livre !== S.saldo[q] ? `<span>Livre<b>${rs(livre)}</b></span>` : ''}<span>Patrimônio<b>${rs(M.patrimonio(S, q))}</b></span>${S.passes[q] ? `<span>Liberação<b>${S.passes[q]}</b></span>` : ''}</div>`;
  const podeDesistir = meu && S.fase !== 'fim';
  return { titulo: meu && modo !== 'juntos' ? 'Suas cartinhas' : `Cartinhas de ${nm(q)}`, corpo: `${modo === 'juntos' ? escolhePessoa(q, 'troca-quem', S.eq.map((_, i) => i).filter(i => S.vivo[i])) : ''}${resumo}${d ? `<p class="aviso fixo">Faltam ${rs(Math.max(0, d.valor - S.saldo[q]))} para pagar ${d.para >= 0 ? nm(d.para) : 'o banco'}.</p>` : ''}${esperando ? '<p class="nota centro" role="status">Mandando a jogada.</p>' : ''}${blocos.length ? `<p class="nota">${aperto ? 'Hipoteque ou venda obras até juntar o que falta.' : 'Toque numa cartinha para ver todos os aluguéis' + (meu ? ', hipotecar ou resgatar.' : '.')}</p>${blocos.join('')}` : `<p class="vazio">${meu ? 'Nenhuma cartinha por enquanto. Pare numa casa sem dono para comprar.' : 'Nenhuma cartinha por enquanto.'}</p>`}${podeDesistir ? b('liso perigo', 'desistir', modo === 'juntos' ? `${nm(q)} sai da partida` : 'Desistir da partida', q) : ''}` };
}
function gCasa() {
  const c = ui.folha.c, k = CASAS[c];
  const volta = ui.folha.de ? ['volta-folha'] : null;
  if (!k.preco) {
    const pote = S.pote === undefined ? '' : `Quem parar aqui leva o que está no pote: ${rs(S.pote)}. Ele junta o que todos pagam ao banco em IPVA, IPTU e cartas.`;      // o Feriado e a Partida das partidas de 64 casas
    const txt = { partida: M.parada(daMesa()) === M.volta(daMesa()) ? `Quem passa ou para aqui recebe ${rs(M.volta(daMesa()))}.` : `Quem passa por aqui recebe ${rs(M.volta(daMesa()))}. Quem para bem aqui recebe ${rs(M.parada(daMesa()))}.`, patio: `Quem só está de visita não paga nada. Quem está preso tem três saídas: pagar ${rs(TEMA.fianca)} antes de jogar, usar a carta de liberação ou tirar dados iguais. Na terceira tentativa sem dados iguais, paga ${rs(TEMA.fianca)} e anda.`, descanso: pote || 'Parou aqui, não acontece nada. Bom descanso.', blitz: 'Parou na blitz, vai direto para o Pátio do Detran, sem receber na Partida.' + (M.tabela(daMesa()).visita ? ' Na primeira vez de cada pessoa, é só visita. Da segunda em diante, a pessoa fica presa.' : ''), carta: 'Parou aqui, tira uma carta de Sorte na estrada.', imposto: k.valor ? `Parou aqui, paga ${rs(k.valor)} ao banco.` : 'Nesta partida, quem para aqui não paga nada.', bonus: k.valor ? `Parou aqui, recebe ${rs(k.valor)}.` : 'Nesta partida, quem para aqui não recebe nada.' }[k.t];
    return { titulo: esc(k.nome), volta, corpo: `<p class="grande">${txt}</p>` };
  }
  const d = S.dono[c];
  const q = euNaFolha();
  const atual = d >= 0 && !S.hip[c];
  let tabela;
  if (k.t === 'cidade') {
    const mult = M.multiplicador(S), todo = M.grupoTodo(S, c), v = x => rs(Math.round(x * mult)), al = M.alugueis(S, c);
    const nivel = !atual ? -1 : S.obra[c] ? S.obra[c] + 1 : todo ? 1 : 0;
    tabela = [['Só o terreno', v(al[0])], ['Com o grupo completo', v(al[0] * 2)], ['1 casinha', v(al[1])], ['2 casinhas', v(al[2])], ['3 casinhas', v(al[3])], ['4 casinhas', v(al[4])], ['Hotel', v(al[5])]].map((x, i) => [...x, i === nivel]);
  } else if (k.t === 'loja') {
    const n = atual ? M.lojasDe(S, d) : 0;
    tabela = M.alugueisLojas(daMesa()).map((v, i) => [`${i + 1} ${plural(i + 1, 'loja', 'lojas')}`, rs(Math.round(v * M.multiplicador(S))), i + 1 === n]);
  } else tabela = [['Quem parar paga', aluguelTxt(c), atual], ['Por exemplo, tirou 7', rs(Math.round(7 * M.vezesEmpresa(daMesa()) * M.multiplicador(S))), false]];
  const meu = possoJogar(d), cor = corFundo(c);
  const dono = d < 0 ? 'Sem dono' : meu && modo !== 'juntos' ? 'É sua' : `De ${nm(d)}`;
  const extra = [['Preço', rs(k.preco)], ['Hipoteca', rs(M.valorHipoteca(c))], ['Resgate', rs(M.valorResgate(c))]].concat(k.casa ? [['Cada casinha', rs(k.casa)], ['Hotel', rs(k.casa)]] : []);
  const quero = d >= 0 && !meu && q >= 0 && possoJogar(q) && S.fase !== 'fim' && !M.grupoComObra(S, c);
  // as outras cartinhas da mesma pessoa, para passar de uma em uma
  const maco = d >= 0 ? TEMA.grupos.flatMap((_, g) => M.GRUPOS[g]).concat(M.LOJAS, M.TITULOS.filter(x => CASAS[x].t === 'empresa')).filter(x => S.dono[x] === d) : [], n = maco.indexOf(c);
  const passa = maco.length > 1 ? `<div class="passa"><button type="button" class="ic" data-a="casa" data-x="${maco[(n + maco.length - 1) % maco.length]}" aria-label="Cartinha anterior">${Arte.traco('volta')}</button><span>${n + 1} de ${maco.length}${modo === 'juntos' || !meu ? ` de ${nm(d)}` : ''}</span><button type="button" class="ic vira" data-a="casa" data-x="${maco[(n + 1) % maco.length]}" aria-label="Próxima cartinha">${Arte.traco('volta')}</button></div>` : '';
  let obras = '';
  if (k.t === 'cidade') {
    const todo = d >= 0 && M.grupoTodo(S, c);
    obras = `<section class="como"><h3>${todo && meu ? 'Construir aqui' : 'Como construir aqui'}</h3>${todo ? tresObras(k.g) : ''}<ol>${(d >= 0 ? passosDaObra(k.g, d) : [[false, `Ter as 3 de ${TEMA.grupos[k.g].nome}.`], [false, 'Nenhuma hipotecada.'], [false, 'Parar numa delas, na própria vez.']]).map(([ok, x]) => `<li${ok ? ' class="ok"' : ''}>${esc(x)}${ok ? '<span class="so-leitor"> Cumprido.</span>' : ''}</li>`).join('')}</ol><p class="nota">Cada casinha custa ${rs(k.casa)}. São até 4 em cada propriedade, e depois um hotel. As três sobem por igual.</p></section>`;
  } else obras = `<section class="como"><h3>Vale sozinha</h3><p class="nota">${k.t === 'loja' ? 'Não precisa das outras para comprar, cobrar ou hipotecar. Quanto mais lojas da mesma pessoa, maior o aluguel de cada uma.' : 'Não precisa de outras empresas para comprar, cobrar ou hipotecar.'} Aqui não se constrói.</p></section>`;
  const temObra = meu && k.t === 'cidade' && M.grupoComObra(S, c), jaPode = meu && k.t === 'cidade' && S.fase === 'obras' && !passosDaObra(k.g, d).some(x => !x[0]);
  const prox = jaPode ? proximaObra(k.g, d, true) : null, custa = prox && !M.pode(S, d, prox, 'gente');
  const acoes = !meu || S.fase === 'fim' ? '' : (custa ? b('prim', 'sobe', `Construir ${esc(com('n', prox.casa))} por ${rs(CASAS[prox.casa].casa)}`, k.g) : '') + (temObra ? b('claro', 'desce', `Vender uma obra +${rs(M.valorVenda(c))}`, k.g) : '') + botaoHipoteca(c, d, 'b claro');
  return { titulo: esc(casa0(c)), volta, corpo: `${passa}<article class="escritura${k.t === 'loja' ? ' loja' : k.t === 'empresa' ? ' loja emp' : ''}" style="--c:${cor};--t:${Arte.sobre(cor)}"><header>${k.t === 'loja' ? `<div class="loja-topo">${Arte.logoFancar(104)}<i>${esc(k.cidade)}</i></div>` : k.t === 'empresa' ? `<div class="loja-topo">${Arte.simbolo(c, 34)}<i>Empresa</i></div>` : `${Arte.simbolo(c, 34)}<i>${esc(tipoTxt(c))}</i>`}<h3>${esc(nomeCurto(c))}</h3>${foto(c)}</header><p class="de-quem"><b>${dono}</b>${S.hip[c] ? '<em>Hipotecada, não cobra</em>' : S.obra[c] ? `<span class="obras" role="img" aria-label="${obraTxt(S.obra[c])}">${Arte.casinha(S.obra[c], 17)}</span>` : ''}</p><table class="alugueis"><caption>Aluguel${M.multiplicador(S) > 1 ? ', já com o aumento da rodada' : ''}</caption><tbody>${tabela.map(([a, v, on]) => `<tr${on ? ' class="on"' : ''}><th scope="row">${a}${on ? '<span class="so-leitor">, vale agora</span>' : ''}</th><td>${v}</td></tr>`).join('')}</tbody></table><dl class="dados-casa">${extra.map(([a, v]) => `<div><dt>${a}</dt><dd>${v}</dd></div>`).join('')}</dl>${fotoDe(c) ? `<p class="credito">${esc(fotoDe(c).loja)}. ${fotoDe(c).credito ? esc(maiuscula(fotoDe(c).credito)) : `Foto: ${esc(fotoDe(c).autor)}, ${licenca(fotoDe(c).lic)[0]}`}.</p>` : ''}</article>${obras}`,
    pe: acoes || (quero ? b('prim', 'quero', `Fazer uma proposta a ${nm(d)}`, c) : '') };
}

/* ---------- negociação ---------- */

const pecaT = c => `<button type="button" class="t-nome" data-a="casa" data-x="${c}" style="--c:${corFundo(c)}">${esc(casa0(c))}<small>${S.hip[c] ? 'Hipotecada' : `Aluguel ${aluguelTxt(c)}`}</small></button>`;
const ladoHTML = l => `<div class="lado-l">${l.c.map(pecaT).join('')}${l.r ? `<span class="t-nome din">${rs(l.r)}</span>` : ''}${l.p ? `<span class="t-nome din">${l.p} ${plural(l.p, 'carta', 'cartas')} de liberação</span>` : ''}</div>`;
// O que a troca muda, em palavras: quem completa ou perde uma cidade, e quanto vale cada lado no preço de tabela.
function efeitoDaTroca(p) {
  const dono = S.dono.slice(); p.da.c.forEach(c => { dono[c] = p.para; }); p.quer.c.forEach(c => { dono[c] = p.de; });
  const voce = i => modo !== 'juntos' && i === meuLugar(), quem = i => voce(i) ? 'Você' : nm(i), v = [];
  for (const i of [p.de, p.para]) {
    const fecha = M.GRUPOS.map((g, k) => g.every(c => dono[c] === i) && !g.every(c => S.dono[c] === i) ? TEMA.grupos[k].nome : '').filter(Boolean);
    const abre = M.GRUPOS.map((g, k) => !g.every(c => dono[c] === i) && g.every(c => S.dono[c] === i) ? TEMA.grupos[k].nome : '').filter(Boolean);
    if (fecha.length) v.push(`<b>${quem(i)} completa ${esc(junta(fecha))}.</b>`);
    if (abre.length) v.push(`${quem(i)} deixa de ter ${esc(junta(abre))} completa.`);
  }
  const vale = l => l.c.reduce((n, c) => n + (S.hip[c] ? M.valorHipoteca(c) : CASAS[c].preco), 0) + l.r;
  if (p.da.c.length || p.quer.c.length) v.push(`No preço de tabela, ${voce(p.de) ? 'você' : nm(p.de)} dá ${rs(vale(p.da))} e recebe ${rs(vale(p.quer))}.`);
  return v.join(' ');
}
// Contraproposta: o que mudou em relação à oferta que a pessoa tinha feito (p.era), do ponto de vista dela, que agora é quem responde.
const pagava = l => l.da.r - l.quer.r;                           // quanto em dinheiro sai de quem fez a oferta; negativo, entra
function oQueMudou(p) {
  const eu = modo === 'juntos' ? nm(p.para) : 'Você', v = [], tira = (x, y) => x.filter(c => !y.includes(c));
  const casas = (l, t) => { if (l.length) v.push(`${eu} ${t} <b>${esc(junta(l.map(casa0)))}</b>.`); };
  casas(tira(p.da.c, p.era.quer.c), 'também recebe'); casas(tira(p.era.quer.c, p.da.c), 'não recebe mais');
  casas(tira(p.quer.c, p.era.da.c), 'também dá'); casas(tira(p.era.da.c, p.quer.c), 'não dá mais');
  const carta = (antes, hoje, t) => { if (antes !== hoje) v.push(`${eu} ${hoje > antes ? 'também ' + t : `não ${t} mais`} ${Math.abs(hoje - antes) > 1 ? 'cartas' : 'a carta'} de liberação.`); };
  carta(p.era.quer.p, p.da.p, 'recebe'); carta(p.era.da.p, p.quer.p, 'dá');
  const r0 = pagava(p.era), r1 = p.quer.r - p.da.r, era = r => r > 0 ? `pagava ${rs(r)}` : `recebia ${rs(-r)}`, agora = r => r > 0 ? `paga <b>${rs(r)}</b>` : `recebe <b>${rs(-r)}</b>`;
  if (r0 !== r1) v.push(!r0 ? `Antes não tinha dinheiro. Agora ${eu === 'Você' ? 'você' : eu} ${agora(r1)}.` : !r1 ? `${eu} ${era(r0)}. Agora não tem dinheiro na troca.` : `${eu} ${era(r0)} e agora ${agora(r1)}.`);
  return v;
}
// A fala da máquina, que só muda o dinheiro.
function falaDoPreco(p) {
  if (S.eq[p.de].tipo !== 'maquina') return '';
  const r0 = pagava(p.era), r1 = p.quer.r - p.da.r, d = r1 - r0;
  return d <= 0 ? '' : r0 >= 0 ? `Por mais ${rs(d)}, eu fecho.` : r1 <= 0 ? `Por ${rs(d)} a menos, eu fecho.` : `Se você pagar ${rs(r1)}, eu fecho.`;
}
function propostaHTML(p) {
  const minha = possoJogar(p.de), paraMim = possoJogar(p.para);
  const e = paraMim ? M.pode(S, p.para, { t: 'aceitar', id: p.id }, 'gente') : '';
  const nomeA = nm(p.de), nomeB = nm(p.para), ef = efeitoDaTroca(p);
  const fala = p.era ? falaDoPreco(p) : '', resposta = !p.era ? '' : `<p class="contra-t">${minha && modo !== 'juntos' ? `Você respondeu a ${nomeB} com outra oferta.` : `<b>${nomeA}</b> respondeu${paraMim && modo !== 'juntos' ? '' : ` a <b>${nomeB}</b>`} com outra oferta.`}${fala ? `<q>${fala}</q>` : ''}</p>${paraMim ? `<div class="contra-m"><h4>O que mudou</h4><ul>${oQueMudou(p).map(t => `<li>${t}</li>`).join('')}</ul></div>` : ''}`;
  return `<article class="proposta-c">${resposta}${paraMim && modo === 'juntos' ? `<p class="nota">Quem responde é ${nomeB}.</p>` : ''}<div class="troca"><div><h3>${Arte.ficha(S.eq[p.de].peca, 22)}${minha && modo !== 'juntos' ? 'Você dá' : nomeA + ' dá'}</h3>${ladoHTML(p.da)}</div><div><h3>${Arte.ficha(S.eq[p.para].peca, 22)}${paraMim && modo !== 'juntos' ? 'Você dá' : nomeB + ' dá'}</h3>${ladoHTML(p.quer)}</div></div>${ef ? `<p class="nota">${ef}</p>` : ''}
  ${paraMim ? `${e ? `<p class="nota">${esc(e)}</p>` : ''}<div class="duas">${b('prim', 'aceitar', 'Aceitar', p.id, e || pedido ? ' disabled' : '')}${b('claro', 'recusar', 'Não aceitar', p.id, pedido ? ' disabled' : '')}</div>${b('claro', 'contra', 'Quase! Mudar a oferta', p.id, pedido ? ' disabled' : '')}` : ''}${minha ? b('claro', 'retirar', 'Retirar a proposta', p.id, pedido ? ' disabled' : '') : ''}</article>`;
}
function gNegociar() {
  const f = ui.folha;
  if (f.passo === 'monta') return gMonta();
  const q = euNaFolha(), posso = possoJogar(q);
  const ordem = S.prop.slice().sort((x, y) => (possoJogar(y.para) ? 2 : possoJogar(y.de) ? 1 : 0) - (possoJogar(x.para) ? 2 : possoJogar(x.de) ? 1 : 0));
  const outros = S.eq.map((_, i) => i).filter(i => i !== q && S.vivo[i]);
  // o que está com os outros e faz falta para completar uma cidade minha, primeiro as que fecham na hora
  const ideias = !posso ? [] : M.GRUPOS.flatMap((g, k) => { const tenho = g.filter(c => S.dono[c] === q).length; return !tenho || tenho === 3 ? [] : g.filter(c => S.dono[c] >= 0 && S.dono[c] !== q && !M.grupoComObra(S, c)).map(c => ({ c, k, tenho })); }).sort((x, y) => y.tenho - x.tenho || CASAS[x.c].preco - CASAS[y.c].preco).slice(0, 4);
  const nova = `<section class="nova-p"><h3>Fazer uma proposta</h3>${guarda.le('negociou') ? '' : '<ol class="passos"><li>Escolha com quem, ou a cartinha que falta.</li><li>Marque o que você quer e o que oferece.</li><li>Junte dinheiro, se quiser, e mande.</li></ol>'}${modo === 'juntos' && S.eq.filter((_, i) => gente(i)).length > 1 ? `<p class="nota">Quem propõe:</p>${escolhePessoa(q, 'troca-quem')}` : ''}
  ${ideias.length ? `<h4>Faz falta para ${modo === 'juntos' ? nm(q) : 'você'}</h4><div class="com-quem">${ideias.map(({ c, k, tenho }) => `<button type="button" data-a="quero" data-x="${c}" style="--c:${corFundo(c)}" class="ideia"><span><b>${esc(casa0(c))}</b><small>De ${nm(S.dono[c])}. ${tenho === 2 ? 'Completa' : 'Ajuda a completar'} ${esc(TEMA.grupos[k].nome)}.</small></span><em>${rs(CASAS[c].preco)}</em></button>`).join('')}</div>` : ''}
  <h4>Com quem</h4><div class="com-quem">${outros.map(i => `<button type="button" data-a="com" data-x="${i}">${Arte.ficha(S.eq[i].peca, 30)}<span><b>${nm(i)}</b><small>${rs(S.saldo[i])}, ${(n => `${n} ${plural(n, 'cartinha', 'cartinhas')}`)(quantasCartas(i))}</small></span><span class="leque" aria-hidden="true">${leque(i, 8)}</span></button>`).join('')}</div>
  <p class="nota">Vale a qualquer hora, mesmo fora da sua vez. A outra pessoa decide se aceita. Cada um tem uma proposta aberta por vez.</p></section>`;
  return { titulo: 'Negociar', corpo: `${ordem.length ? ordem.map(propostaHTML).join('') : ''}${posso && S.fase !== 'fim' ? nova : `<p class="vazio">${S.fase === 'fim' ? 'A partida acabou.' : voltando() ? porQueEspera() : 'Você está só assistindo.'}</p>`}` };
}
function negNovo(q, para, quer = [], r = 0) { ui.neg = { q, para, da: [], quer, r, pd: 0, pq: 0 }; }
function propostaDoRascunho() {
  const n = ui.neg;
  return { t: 'propor', ...(n.id ? { id: n.id } : {}), para: n.para, da: { c: n.da.slice(), r: Math.max(0, n.r), p: n.pd }, quer: { c: n.quer.slice(), r: Math.max(0, -n.r), p: n.pq } };
}
function arrumaRascunho() {                                      // a mesa andou com a proposta pela metade: sai o que não dá mais
  const n = ui.neg;
  const serve = (c, i) => S.dono[c] === i && !M.grupoComObra(S, c);
  n.da = n.da.filter(c => serve(c, n.q)); n.quer = n.quer.filter(c => serve(c, n.para));
  n.r = Math.max(-M.livre(S, n.para), Math.min(M.livre(S, n.q), n.r));
  n.pd = Math.min(n.pd, S.passes[n.q]); n.pq = Math.min(n.pq, S.passes[n.para]);
  if (n.id && !n.foi && !S.prop.some(p => p.id === n.id)) { n.id = 0; n.so = 1; }      // a oferta que eu estava mudando saiu da mesa: a minha segue como proposta nova
}
function dinTxt() { const n = ui.neg, eu = modo === 'juntos' ? nm0(n.q) : 'Você'; return n.r > 0 ? `${eu} paga ${rs(n.r)}` : n.r < 0 ? `${eu} recebe ${rs(-n.r)}` : 'Sem dinheiro'; }
function gMonta() {
  const n = ui.neg;
  if (!n || !possoJogar(n.q) || !S.vivo[n.para]) { ui.folha = { t: 'negociar' }; return gNegociar(); }
  arrumaRascunho();
  const lista = (i, sel, a) => {
    const v = M.TITULOS.filter(c => S.dono[c] === i);
    const passes = S.passes[i];
    const np = a === 'da' ? n.pd : n.pq;
    if (!v.length && !passes) return '<p class="nota">Nenhuma cartinha.</p>';
    return `${v.length ? `<div class="tits">${v.map(c => cartinha(c, { a: 'marca-' + a, marca: sel.includes(c), preco: true, desliga: M.grupoComObra(S, c) ? 'Cidade com obra' : '' })).join('')}</div>` : ''}${passes ? `<ul class="marca"><li><button type="button" role="checkbox" aria-checked="${np > 0}" data-a="passe-${a}" data-x="0" style="--c:#FFC400"><i></i><span><b>Carta de liberação</b><small>Tira do Pátio do Detran</small></span><em></em></button></li></ul>` : ''}`;
  };
  const a = propostaDoRascunho();
  const e = M.pode(S, n.q, a, 'gente');
  const eu = modo === 'juntos' ? nm(n.q) : 'Você';
  const diz1 = l => [...l.c.map(casa0), ...(l.r ? [rs(l.r)] : []), ...(l.p ? ['carta de liberação'] : [])];
  const recebe = diz1(a.quer), entrega = diz1(a.da), ef = recebe.length || entrega.length ? efeitoDaTroca({ de: n.q, para: n.para, da: a.da, quer: a.quer }) : '';
  const guia = n.id ? `<p class="nota">A oferta de ${nm(n.para)} já está marcada. Mude o que quiser e mande.</p>` : n.so ? `<p class="nota" role="status">A oferta de ${nm(n.para)} saiu da mesa. A sua vai como proposta nova.</p>` : '';
  return { titulo: n.id ? `Mudar a oferta de ${nm(n.para)}` : `Troca com ${nm(n.para)}`, volta: ['volta-neg'], corpo: `${guia}<section class="lado"><h3><u>1</u>O que ${eu === 'Você' ? 'você' : eu} quer de ${nm(n.para)}</h3>${lista(n.para, n.quer, 'quer')}</section><section class="lado"><h3><u>2</u>O que ${eu === 'Você' ? 'você' : eu} oferece</h3>${lista(n.q, n.da, 'da')}</section>
  <section class="lado"><h3><u>3</u>Dinheiro, se quiser</h3><p class="din-txt" role="status">${esc(dinTxt())}</p><div class="din-b">${[-100, -10, 10, 100].map(v => `<button type="button" class="op" data-a="din" data-x="${v}" data-repete="1" aria-label="${v > 0 ? 'Pagar' : 'Receber'} mais ${rs(Math.abs(v))}"><b>${v > 0 ? '+' : '−'}${Math.abs(v)}</b></button>`).join('')}</div><p class="nota">Com + ${eu === 'Você' ? 'você' : eu} paga. Com − recebe. ${eu === 'Você' ? 'Seu saldo livre' : 'Saldo livre de ' + eu}: ${rs(M.livre(S, n.q))}. De ${nm(n.para)}: ${rs(M.livre(S, n.para))}.</p></section>`,
  pe: `<div class="resumo-t"><p><span>${eu} recebe</span><b>${recebe.length ? esc(junta(recebe)) : 'nada ainda'}</b></p><p><span>${eu} entrega</span><b>${entrega.length ? esc(junta(entrega)) : 'nada ainda'}</b></p></div>${ef ? `<p class="nota">${ef}</p>` : ''}<p class="nota" role="status">${esc(e || `${nm0(n.para)} decide se aceita. ${n.id ? 'Esta entra no lugar da oferta anterior' : 'A proposta vale por 3 voltas da mesa'}.`)}</p>${b('prim', 'mandar', n.id ? 'Mandar a minha oferta' : 'Mandar a proposta', undefined, e || pedido ? ' disabled' : '')}` };
}

/* ---------- placar, histórico, regras ---------- */

function gMesa() {
  const v = S.eq.map((_, i) => ({ i, p: M.patrimonio(S, i) })).sort((x, y) => S.vivo[y.i] - S.vivo[x.i] || y.p - x.p || x.i - y.i);
  const semDono = M.TITULOS.filter(c => S.dono[c] < 0).length;
  return { titulo: 'Placar', corpo: `<ol class="ranking">${v.map(({ i, p }) => `<li class="${S.vivo[i] ? '' : 'caiu'}"><button type="button" data-a="pessoa" data-x="${i}">${Arte.ficha(S.eq[i].peca, 34)}<div><b>${CAMP ? CAMP.marca(i, 17) : ''} ${nm(i)}</b><span>${[S.eq[i].tipo === 'maquina' ? 'máquina' + (S.eq[i].era ? '' : ' ' + NIVEIS[S.eq[i].nivel === undefined ? S.op.nivel : S.eq[i].nivel].toLowerCase()) : '', !S.vivo[i] ? (S.eq[i].saiu ? 'saiu da partida' : 'faliu') : '', foraDoAr(i) ? 'sem sinal' : '', S.vivo[i] ? [ondeEsta(i), (k => `${k} ${plural(k, 'propriedade', 'propriedades')}`)(M.TITULOS.filter(c => S.dono[c] === i).length)].join(', ') : ''].filter(Boolean).join(', ')}</span></div><div class="val"><b>${rs(p)}</b><span>saldo ${rs(S.saldo[i])}</span></div></button></li>`).join('')}</ol>${['falencia', 'rodadas'].includes(S.op.fim) ? `<p class="nota">${comoAcaba(S.op)}</p>` : ''}<p class="nota">Patrimônio: saldo, mais o preço das propriedades (metade, se hipotecada), mais o que foi gasto nas obras.</p><p class="nota">${semDono ? `${semDono} ${plural(semDono, 'propriedade ainda sem dono', 'propriedades ainda sem dono')}.` : 'Todas as propriedades têm dono.'} ${regrasTxt(S.op)}</p>` };
}
function gHistorico() {
  const v = S.ev.filter(e => e.n <= visto || !tocando).map(e => [e, frase(e)]).filter(x => x[1]).reverse();
  return { titulo: 'O que aconteceu', corpo: `${listaCria()}<ol class="hist">${v.map(([e, t]) => `<li class="${e.t === 'vez' ? 'vez' : ''}">${esc(t)}</li>`).join('')}</ol>` };
}
const linkFora = (u, txt) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${txt}</a>`;
function gRegras() {
  M.veste(daMesa());
  const L = M.alugueisLojas(daMesa());
  return { titulo: 'Como jogar', corpo: `<article class="regras">
  <h3>A ideia</h3><p>Dê a volta pelo tabuleiro, compre propriedades e cobre aluguel de quem parar nelas. Quem fica sem ter como pagar vai à falência. Jogam de ${MIN} a ${MAX} participantes, pessoas ou máquinas. Cada um começa com ${rs(TEMA.saldo)}.</p>
  <h3>A sua vez</h3><ul><li>Toque na bolinha do Claude para jogar os dois dados, e ande. Ela fica no meio do tabuleiro e aparece também embaixo, na sua vez. Passou pela Partida, recebe ${rs(M.volta(daMesa()))}.</li><li>${M.tabela(daMesa()).uma ? 'Dados iguais: mais uma jogada. Se saírem iguais outra vez, a vez passa.' : 'Dados iguais: joga de novo. Três vezes seguidas: vai para o Pátio do Detran.'}</li><li>Casa sem dono: compre pelo preço ou mande a leilão. Casa com dono: ${S && !S.op.pix ? 'o aluguel sai sozinho do seu saldo.' : 'toque em Pagar, e o aluguel vai para a pessoa. A mesa espera. O que é do banco sai sozinho.'}</li><li>Resolvida a casa, a vez passa sozinha.</li></ul>
  <h3>Casas que dão dinheiro</h3><ul>${CASAS.filter(c => c.t === 'bonus' && c.valor).map(c => `<li><b>${esc(c.nome)}.</b> Quem parar nela recebe ${rs(c.valor)}.</li>`).join('')}<li><b>Partida.</b> ${M.parada(daMesa()) === M.volta(daMesa()) ? `Quem passa ou para nela recebe ${rs(M.volta(daMesa()))}.` : `Quem passa por ela recebe ${rs(M.volta(daMesa()))}. Quem para bem nela recebe ${rs(M.parada(daMesa()))}.`}</li>${M.temPote(daMesa()) ? `<li><b>Feriado.</b> O que todos pagam ao banco em IPVA, IPTU e cartas junta num pote. Quem parar no Feriado leva tudo.</li>` : ''}${M.premio(daMesa()) ? `<li><b>Cidade completa.</b> Quem junta as 3 propriedades de uma cidade recebe ${rs(M.premio(daMesa()))} do banco, uma vez por cidade em cada partida.</li>` : ''}</ul>
  <h3>Suas cartinhas</h3><p>O botão Cartinhas mostra tudo o que você tem. Toque numa para ver os aluguéis, hipotecar ou resgatar.</p>
  <h3>A qualquer hora</h3><p>Negociar, hipotecar, resgatar e vender obra valem sempre, mesmo na vez dos outros. Construir é só na sua vez, parando na cidade.</p>
  <h3>Leilão</h3><p>Todo mundo que tem dinheiro participa, também quem mandou a leilão. O lance mínimo é ${rs(TEMA.minimoLeilao)}. Ganha o maior lance. Cada um no seu celular, o martelo bate sozinho ${Sala.TEMPOS.MARTELO / 1000} segundos depois do último lance. Num aparelho só, vocês batem o martelo.</p>
  <h3>Aluguéis</h3><ul><li><b>Cidades.</b> O valor está em cada casa. Com as 3 da mesma cidade, o terreno sem obra cobra o dobro.</li><li><b>Lojas Fancar.</b> Cada uma vale sozinha. Uma loja cobra ${rs(L[0])}. Com mais lojas da mesma pessoa, ${junta(L.slice(1).map(rs))}.</li><li><b>Empresas.</b> Cada uma vale sozinha e cobra ${M.vezesEmpresa(daMesa())} vezes a soma dos dados.</li></ul>
  <h3>Construir</h3><p>Primeiro, tenha as 3 propriedades da cidade, sem nenhuma hipotecada. Depois, pare numa delas na sua vez: a mesa abre o botão Construir, e você constrói quanto quiser antes de passar a vez. São até 4 casinhas em cada uma, e depois um hotel. As três sobem por igual. Vender devolve metade. Nas lojas Fancar e nas empresas não se constrói.</p>
  <h3>Hipoteca</h3><p>O banco paga metade do preço, e a propriedade para de cobrar. Para resgatar, paga-se essa metade mais 10% dela.</p>
  <h3>Negociar</h3><p>Troque propriedades, dinheiro e cartas de liberação com qualquer pessoa. Cidade com obra não entra. A proposta cai se ninguém responder em 3 voltas da mesa. Recebeu uma proposta quase boa? Toque em Quase! Mudar a oferta, mude o que quiser e mande de volta. A máquina também responde assim, uma vez, quando falta pouco para ela aceitar.</p>
  <h3>Pátio do Detran</h3><p>${M.tabela(daMesa()).visita ? 'Vai para lá quem para na Blitz ou tira a carta errada. A primeira vez de cada pessoa é só um aviso: ela vai de visita e joga normalmente na vez seguinte. Da segunda em diante, fica presa.' : 'Vai para lá quem para na Blitz, tira a carta errada ou três dados iguais seguidos.'} Para sair: pagar ${rs(TEMA.fianca)} antes de jogar, usar a carta de liberação ou tirar dados iguais. Na terceira tentativa sem dados iguais, paga ${rs(TEMA.fianca)} e anda. De lá, os aluguéis continuam entrando.</p>
  <h3>Sem dinheiro</h3><p>Venda obras, hipoteque ou negocie: a tela mostra quanto falta e o que dá para fazer. Juntou, toque em Pagar. Se não der, declare falência. Devendo a uma pessoa, ela fica com tudo. Devendo ao banco, as propriedades voltam a ficar à venda.</p>
  <h3>Regra rápida</h3><p>Cada um começa com 2 propriedades sorteadas, e a alta temporada vem da rodada ${TEMA.altaDe} em diante.</p>
  <h3>Alta temporada</h3><p>Os aluguéis passam a valer uma vez e meia, e sobem mais a cada ${TEMA.altaCada} rodadas. Quem abre a partida escolhe de que rodada em diante, em qualquer regra, ou que não suba.</p>
  <h3>Ritmo da mesa</h3><p>Antes de começar, a mesa escolhe: lento, normal ou rápido. Só muda quanto tempo cada aviso fica na tela, e é igual para todos.</p>
  <h3>Como acaba</h3><p>A partida vai até sobrar um, ou acaba antes: com tempo, na primeira ou na segunda falência, ou depois de um número certo de rodadas. Quem só sai da partida, sem dever, não conta como falência. Acabando antes, a rodada termina e vence o maior patrimônio: saldo, mais o preço das propriedades (metade, se hipotecada), mais o que foi gasto em obras.</p>
  <h3>Modo criador</h3><p>É opcional, e fica junto das regras. Quem abre a partida é o administrador: antes de começar, toca em Ajustar a partida e escolhe o dinheiro e os imóveis de cada pessoa na largada, a sorte de cada uma, de 0,5 a 5,0, o aluguel, o dinheiro por volta, o dinheiro das casas e o ritmo. Só essa pessoa vê os ajustes, e quando a partida começa tudo trava. Em todos os celulares aparece que o modo está ligado.</p>
  <h3>Campeonato</h3><p>Quem vence leva a coroa e entra com ela na partida seguinte. Conta a partida entre duas pessoas ou mais, sem modo criador. No fim aparecem o placar de hoje e os recordes da família, e o botão Revanche começa outra com a mesma mesa. A coroa não dá dinheiro nem vantagem, e quem falta não perde nada.</p>
  <h3>Ver o tabuleiro</h3><p>O botão Ver o tabuleiro abre a mesa inteira em tela cheia. Arraste para girar, toque numa casa para chegar perto e toque de novo para abrir a ficha dela. Com dois dedos, aproxime, afaste e gire. Os botões de baixo fazem o mesmo.</p>
  <h3>Cada um no seu celular</h3><p>Uma pessoa cria a sala e manda o código. Se alguém sair por mais de um minuto, a máquina joga no lugar até a pessoa voltar. Só não paga aluguel a ninguém: essa conta espera a pessoa voltar e tocar em Pagar. A partida não para nem se quem criou a sala sair.</p>
  ${Object.keys(FOTOS).length ? `<h3>Fotos das lojas, das empresas e dos lugares</h3><p>Cada loja da Fancar mostra uma loja da marca, com o letreiro. As empresas mostram uma loja, um restaurante ou a própria usina. As cidades mostram a rua ou o lugar de verdade. As fotos vêm do Wikimedia Commons, com licença livre, e três imagens a própria família mandou. Obrigado a quem fotografou.</p><ul>${Object.values(FOTOS).map(f => f.credito ? `<li>${esc(f.loja)}, ${esc(f.credito)}</li>` : `<li>${linkFora(`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.pag)}`, esc(f.loja))}, de ${esc(f.autor)}, licença ${linkFora(`https://creativecommons.org/${licenca(f.lic)[1]}/`, licenca(f.lic)[0])}</li>`).join('')}</ul><p>Foram recortadas e reduzidas, e em algumas as placas dos carros ou um trecho foram borrados. As versões recortadas das fotos do Commons seguem com a mesma licença. Os nomes e os letreiros são das marcas, que não têm ligação com o jogo.</p>` : ''}
  <p class="miudo">${SEM_LIGACAO} Tabuleiro, cartas, peças e valores foram feitos para a família. Os nomes de lugares e empresas aparecem só como referência, sem ligação com eles. Preços e aluguéis são inventados.</p></article>` };
}

/* ---------- fim ---------- */

function tFim() {
  const f = S.fim, v = f.venc, e = S.est;
  const itens = [];
  if (e.maior) itens.push(`Maior aluguel: <b>${rs(e.maior.v)}</b>, pago por ${nm(e.maior.de)} a ${nm(e.maior.para)} ${esc(com('n', e.maior.c))}.`);
  const maior = w => { const m = Math.max(...w); return m > 0 ? [junta(w.map((x, i) => x === m ? nm(i) : '').filter(Boolean)), m] : null; };
  const r = maior(e.rec), p = maior(e.pag), g = maior(e.vol);
  if (r) itens.push(`Quem mais recebeu aluguel: <b>${r[0]}</b>, ${rs(r[1])}.`);
  if (p) itens.push(`Quem mais pagou aluguel: <b>${p[0]}</b>, ${rs(p[1])}.`);
  if (g) itens.push(`Mais voltas no tabuleiro: <b>${g[0]}</b>, ${g[1]}.`);
  const porque = { ultimo: S.eq.some(x => x.saiu) ? 'Todos os outros saíram ou foram à falência.' : 'Todos os outros foram à falência.', tempo: 'O tempo acabou, e venceu o maior patrimônio.', falencia: `Veio a ${ordinal(S.op.falidos)} falência, e venceu o maior patrimônio.`, rodadas: 'As rodadas acabaram, e venceu o maior patrimônio.', maquinas: 'Só sobraram máquinas, e venceu o maior patrimônio.' }[f.motivo] || '';
  const manda = modo !== 'rede' || mando();
  return `${avisoDaRede()}<section class="vitoria"><div class="pecas">${v.map(i => CAMP ? CAMP.ficha(S.eq[i].peca, 76, CAMP.levou(), retrato(S.eq[i].peca, 76)) : retrato(S.eq[i].peca, 76)).join('')}</div><h1>${v.length > 1 ? 'Empate de' : 'Vitória de'} ${junta(v.map(nm))}</h1><p>${porque} ${plural(S.rod, 'Foi', 'Foram')} ${S.rod} ${plural(S.rod, 'rodada', 'rodadas')}.</p></section>${CAMP ? `${CAMP.noFim()}<div class="capa-acoes solta">${CAMP.revanche(manda, modo === 'rede' ? quemCriou() : '', souDono)}</div>` : ''}
  <ol class="ranking final">${f.placar.map(x => `<li><i>${x.lugar}</i>${Arte.ficha(S.eq[x.q].peca, 34)}<div><b>${nm(x.q)}</b><span>${S.vivo[x.q] ? `saldo ${rs(S.saldo[x.q])}` : S.eq[x.q].saiu ? 'saiu da partida' : 'faliu'}</span></div><div class="val"><b>${S.vivo[x.q] ? rs(x.pat) : ''}</b></div></li>`).join('')}</ol>
  ${itens.length ? `<section class="bloco"><h2>Números da partida</h2><ul class="numeros">${itens.map(t => `<li>${t}</li>`).join('')}</ul></section>` : ''}
  ${listaCria()}<div class="capa-acoes solta">${CAMP ? '' : manda ? b('prim', 'denovo', 'Jogar de novo com a mesma mesa') : `<p class="espera">${souDono ? 'Voltando para a partida.' : `Esperando ${quemCriou()} começar outra partida.`}</p>`}${mando() ? b('claro', 'volta-sala', 'Voltar para a sala de espera') : ''}${b('claro', 'ver-mesa', 'Ver o tabuleiro')}${modo === 'juntos' && pilha.length ? b('liso', 'desfaz', 'Foi engano: desfazer a última jogada') : ''}${b('liso', 'fecha-partida', 'Voltar ao início')}</div>`;
}

/* ---------- menu e confirmações ---------- */

function dialogo() {
  const d = ui.dlg;
  if (!d) return '';
  const caixa = (titulo, corpo) => `<div class="veu" data-a="fecha-fora"><div class="caixa" role="dialog" aria-modal="true" aria-labelledby="caixa-t" tabindex="-1"><h2 id="caixa-t">${titulo}</h2>${corpo}</div></div>`;
  if (d.t === 'cartao') return Bc.cartao(d.q);
  if (d.t === 'menu') {
    return caixa('Menu', `${modo === 'rede' && cod ? `<p class="nota">Sala ${esc(cod)}. ${S ? regrasTxt(S.op) : ''}</p>` : S ? `<p class="nota">${regrasTxt(S.op)}</p>` : ''}${b('prim', 'fecha', 'Voltar ao jogo')}
    ${modo === 'juntos' && pilha.length ? b('claro', 'desfaz', 'Desfazer a última jogada') : ''}${b('claro', 'regras', 'Como jogar')}${CAMP && CAMP.temHistoria() ? b('claro', 'campeonato', 'Campeonato') : ''}${botaoSom('b claro')}
    ${b('claro', 'plano', cfg.plano || falhou3d ? 'Tabuleiro plano. Trocar para 3D' : 'Tabuleiro em 3D. Trocar para plano')}
    ${temVisual() ? b('claro', 'visual', 'Visual do tabuleiro') : ''}
    ${modo !== 'rede' && S && S.eq.some(e => e.tipo === 'maquina') ? b('claro', 'rapido', cfg.rapido ? 'Máquina rápida. Voltar ao normal' : 'Acelerar a máquina') : ''}
    ${mando() && S ? b('claro', 'volta-sala', 'Voltar para a sala de espera') : ''}${b('claro', 'sair', 'Sair da partida')}`);
  }
  if (d.t === 'escolha') return telaEscolha(d);
  if (d.t === 'visual') return caixa('Visual do tabuleiro', `${opcoesVisual()}${b('prim', 'fecha', 'Pronto')}`);
  return caixa(esc(d.titulo), `<p>${esc(d.texto)}</p>${b('prim', 'fecha', esc(d.nao))}${b('claro', 'confirma', esc(d.sim))}`);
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
  if (modo === 'rede') {
    const acabou = tela === 'sala' ? !souDono || !P : !!S && S.fase === 'fim';
    saiDaRede(acabou);
  } else salva();
  desmontaMesa();
  geracao++; cenas = []; tocando = false; vis = null;
  modo = null; S = null; pilha = []; fila = [];
  vai('inicio');
}

/* ---------- toques ---------- */

function desfazer() {
  if (modo !== 'juntos' || !pilha.length) return;
  const antigo = pilha[pilha.length - 1];
  pilha = pilha.slice(0, -1);
  paraMaquina();
  const eraFim = S;
  S = M.desfaz(S, antigo);
  ui.dlg = null; ui.folha = null; ui.neg = null; ui.verFim = false; fila = [];
  caladoJa();
  mudou(eraFim);
  salva();
  desenha();
  trava('topo', 700);                                            // o toque duplo não desfaz duas
}
const comPlacar = N => CAMP ? CAMP.leva(N, S) : N;               // a partida que acabou entra no campeonato que anda com a mesa
function atualizaSala(campos) { if (mando() && P && !P.S) trocaP({ ...P, op: { ...P.op, ...campos } }); }
function mudaCfg(campos) { Object.assign(cfg, campos); salvaCfg(); atualizaSala(campos); desenha(); }
function convida(bt) {
  const url = CFG.privada ? CFG.enderecoSala || '' : enderecoBase() + '#' + cod;
  const texto = CFG.privada ? `Vem jogar ${NOME}! Abra o ${url ? 'link' : 'jogo'} com a sua conta do Claude, toque em Cada um no seu celular e digite o código ${cod}.` : `Vem jogar ${NOME}! Código da sala: ${cod}`;
  const copia = () => {
    const feito = () => { bt.textContent = 'Convite copiado'; };
    const falhou = () => { bt.textContent = `Diga o código ${cod}`; };
    try { navigator.clipboard.writeText(url ? texto + ' ' + url : texto).then(feito, falhou); } catch { falhou(); }
  };
  if (navigator.share) navigator.share({ title: NOME, text: texto, ...(url ? { url } : {}) }).catch(e => { if (!e || e.name !== 'AbortError') copia(); });
  else copia();
}
function novaCom(m, faz) {
  const g = temOutra(m);
  if (g) pergunta('Começar outra partida?', `Há uma partida guardada, na rodada ${g.S.rod}. Ela será apagada.`, 'Não apagar', 'Começar outra', faz);
  else faz();
}
const redeValendo = () => { const r = redeGuardada(); return r && r.anfitriao && r.P && r.P.S && r.P.S.fase !== 'fim' ? r : null; };
const abreFolha = f => { ui.folha = f; desenha(); };

const TOQUES = {
  ir(x) { vai(x); },
  regras() { ui.dlg = null; abreFolha({ t: 'regras' }); },
  som() { comSom = !comSom; guarda.poe('som', comSom); som('compra'); desenha(); },
  ...(EMO ? EMO.toques : {}), ...(CAMP ? CAMP.toques : {}),
  plano() { cfg.plano = !(cfg.plano || falhou3d); falhou3d = false; quedas3d = 0; quedasPlano = 0; semMesa = false; salvaCfg(); desmontaMesa(); desenha(); },
  rapido() { cfg.rapido = !cfg.rapido; salvaCfg(); paraMaquina(); desenha(); },
  recarrega() { location.reload(); },

  regra(x) { if (['classica', 'rapida'].includes(x)) mudaCfg({ regra: x, alta: undefined }); },      // cada regra volta com o aluguel de costume dela
  fim(x) { if (M.FINS.includes(x)) mudaCfg({ fim: x }); },
  rit(x) { if ([0, 1, 2].includes(+x)) mudaCfg({ rit: +x === 1 ? undefined : +x }); },
  falidos(x) { if ([1, 2].includes(+x)) mudaCfg({ falidos: +x }); },
  rodadas(x) { if ([20, 30, 40, 50, 60].includes(+x)) mudaCfg({ rodadas: +x }); },
  alta(x) { const o = tela === 'sala' ? P.op : cfg; if ([0, 10, 15, 25].includes(+x)) mudaCfg({ alta: +x === M.altaPadrao(o.regra) ? undefined : +x }); },
  'nivel-maq'(x) {
    const o = tela === 'sala' ? P.op : cfg, i = +x, n = asMaquinas().length, novo = (nivelDe(o, i) + 1) % 3;
    if (i < n) mudaCfg({ niveis: Array.from({ length: n }, (_, k) => { const v = k === i ? novo : nivelDe(o, k); return v === o.nivel ? null : v; }) });
  },
  'modelo-novo'() { if (!mexendoNaMesa()) return; ui.erro = ''; ui.campoErro = ''; ui.modelo = ''; abreFolha({ t: 'guardar' }); },
  'modelo-guarda'() {
    if (!mexendoNaMesa()) return;
    const n = nomeDoModelo(ui.modelo), v = modelos(), o = tela === 'sala' ? P.op : cfg, igual = v.findIndex(m => Sala.mesmoNome(m.nome, n));
    const erro = !n ? 'Escreva um nome primeiro.' : igual < 0 && v.length >= MAX_MODELOS ? `Já há ${MAX_MODELOS} guardados. Apague um antes.` : '';
    if (erro) { ui.erro = erro; ui.campoErro = 'modelo'; desenha(); focaErro(); return; }
    const m = modeloCerto({ ...o, nome: n, aj: o.criador ? aj() : undefined });
    const faz = () => { guarda.poe('modelos', igual < 0 ? v.concat(m) : v.map((y, k) => k === igual ? m : y)); ui.folha = null; ui.erro = ''; diz(`Guardado: ${m.nome}.`); desenha(); };
    if (igual < 0) faz(); else pergunta(`Trocar ${v[igual].nome}?`, 'Já existe um com esse nome. O que estava guardado nele será trocado pelos ajustes de agora.', 'Não trocar', 'Trocar', faz);
  },
  'modelo-usa'(x) { const m = modelos()[+x]; if (m && mexendoNaMesa()) usaModelo(m); },
  'modelo-apaga'(x) { const v = modelos(), m = v[+x]; if (m) pergunta(`Apagar ${m.nome}?`, 'Só os ajustes guardados com esse nome saem deste celular.', 'Não apagar', 'Apagar', () => { guarda.poe('modelos', modelos().filter(y => y.nome !== m.nome)); desenha(); }); },
  minutos(x) { if ([30, 45, 60, 90, 120].includes(+x)) mudaCfg({ minutos: +x }); },
  criador(x) { mudaCfg({ criador: x === '1' }); },
  ajustes() { if (ajustando()) abreFolha({ t: 'ajustes' }); },
  'aj-quem'(x) { abreFolha({ t: 'ajustes', k: x }); },
  'aj-volta'() { abreFolha({ t: 'ajustes' }); },
  'aj-rs'(x) {
    const k = ui.folha && ui.folha.k;
    if (k === undefined || !ajustando()) return;
    mudaPessoa(k, { rs: Math.max(0, Math.min(20000, saldoNaLargada(k) + +x)) });
    const el = $('#folha .din-txt:not(.sorte-txt)'); if (el) el.textContent = rs(saldoNaLargada(k));
  },
  'aj-sorte'(x) { if (ui.folha && ajustando()) mudaPessoa(ui.folha.k, { sx: Math.max(5, Math.min(50, +x)) }); },
  'aj-sx'(x) {
    const k = ui.folha && ui.folha.k;
    if (k === undefined || !ajustando()) return;
    TOQUES['aj-sorte']((dele(k).sx || 10) + +x);
    const el = $('#folha .sorte-txt'); if (el) el.textContent = num1(dele(k).sx || 10);
  },
  'aj-casa'(x) {
    if (!ui.folha || !ajustando()) return;
    const c = +x, k = ui.folha.k, tinha = (dele(k).casas || []).includes(c), g = { ...(aj().gente || {}) };
    for (const y of Object.keys(g)) if ((g[y].casas || []).includes(c)) g[y] = { ...g[y], casas: g[y].casas.filter(z => z !== c) };      // um imóvel é de uma pessoa só
    if (!tinha) g[k] = { ...(g[k] || {}), casas: ((g[k] || {}).casas || []).concat(c) };
    mudaAj({ gente: g });
  },
  'aj-alvo'(x) { if (!ui.folha || !ajustando()) return; const c = +x, v = dele(ui.folha.k).alvo || []; mudaPessoa(ui.folha.k, { alvo: v.includes(c) ? v.filter(y => y !== c) : v.concat(c) }); },
  'aj-alvos'(x) { const g = gruposDeCasas()[x]; if (!g || !ui.folha || !ajustando()) return; const v = dele(ui.folha.k).alvo || [], resto = v.filter(c => !g.casas.includes(c)); mudaPessoa(ui.folha.k, { alvo: g.casas.every(c => v.includes(c)) ? resto : resto.concat(g.casas) }); },
  'aj-abre'(x) { if (ui.folha) { ui.folha.g = ui.folha.g === +x ? undefined : +x; desenha(); } },
  'aj-saldo'(x) { mudaAj({ saldo: +x }); },
  'aj-volta-rs'(x) { mudaAj({ volta: +x }); },
  'aj-alug'(x) { mudaAj({ alug: +x }); },
  'aj-parada'(x) { mudaAj({ parada: +x === TEMA.tabelas[M.TAB].parada ? undefined : +x }); },
  'aj-pote'(x) { mudaAj({ pote: +x ? undefined : 0 }); },
  'aj-fecha'(x) { mudaAj({ fecha: +x === TEMA.tabelas[M.TAB].fecha ? undefined : +x }); },
  'aj-banco'(x) { const [k, v] = x.split(':').map(Number), m = valorDasCasas(aj().casas); m.set(k, v); mudaAj({ casas: M.casasCertas([...m].map(y => y.join(':')).join()) || undefined }); },
  'aj-ritmo'(x) { mudaAj({ ritmo: +x }); },
  'aj-mostra'(x) { mudaAj({ mostra: +x }); },
  'aj-revela'(x) { mudaAj({ revela: +x }); },
  'aj-zera'() { if (tela === 'sala') atualizaSala({ aj: {} }); else cfg.aj = {}; desenha(); },
  nivel(x) { if ([0, 1, 2].includes(+x)) mudaCfg({ nivel: +x, niveis: [] }); },
  robos(x) { cfg.robos = Math.max(1, Math.min(MAX - 1, cfg.robos + (+x > 0 ? 1 : -1))); salvaCfg(); desenha(); },
  'sala-robo'(x) { if (mando() && P && !P.S) trocaP(Sala.comMaquinas(P, P.maquinas + (+x > 0 ? 1 : -1))); },
  'mais-pessoa'() { if (cfg.lugares.length < MAX) { novoLugar(); ui.erro = ''; salvaCfg(); desenha(); } },
  'mais-maquina'() { if (cfg.lugares.length < MAX) { novoLugar(true); ui.erro = ''; salvaCfg(); desenha(); } },
  'tira-lugar'(x) { const L = cfg.lugares; if (L[+x] && L.length > MIN && (L[+x].maq || L.filter(y => !y.maq).length > 1)) { L.splice(+x, 1); ui.erro = ''; salvaCfg(); desenha(); trava('tela'); } },
  peca(x) { abreEscolha(tela === 'sala' ? 'sala' : tela === 'juntos' ? 'lugar' : 'eu', x === 'eu' ? [0] : [+x]); },
  'mira-peca'(x) { const d = escolha(); if (d && !d.indo && ELENCO.includes(+x)) { d.cur = +x; d.aviso = ''; desenha(); } },
  'escolhe-peca'(x) { const d = escolha(); if (d && !d.indo && ELENCO.includes(+x)) escolhe(d, +x); },
  'escolha-volta'() { const d = escolha(); if (d && !d.indo) voltaEscolha(d); },
  visual() { ui.dlg = { t: 'visual' }; desenha(); },
  'vis-tema'(x) { if (temas().some(t => t.id === x)) mudaVisual({ tema: x }); },
  'vis-cidades'(x) { if (['desenho', 'miniatura'].includes(x)) mudaVisual({ cidades: x }); },
  'comeca-juntos'() { ui.erro = ''; if (!nomesRepetidos()) novaCom('juntos', () => escolheAntes('juntos', comecaJuntos)); },
  'comeca-solo'() { nome = Sala.limpaNome(nome); novaCom('solo', () => escolheAntes('solo', comecaSolo)); },
  continua(x) { if (x === 'juntos' || x === 'solo') continua(x); },
  'volta-rede'() { const r = redeGuardada(); if (r) voltaParaRede(r); },

  cria() {
    if (!pedeNome()) return;
    const faz = () => { guarda.poe('rede', null); cfg.criador = false; cfg.aj = {}; entraNaRede(Array.from(crypto.getRandomValues(new Uint8Array(4)), v => Sala.LETRAS[v % 24]).join(''), true); };
    const r = redeValendo();
    if (r) pergunta('Criar outra sala?', `A partida da sala ${r.cod} está guardada neste celular. Ela será apagada daqui, e você perde o seu lugar nela.`, 'Não apagar', 'Criar outra', faz);
    else faz();
  },
  entra() {
    if (!pedeNome()) return;
    const c = codDigitado.toUpperCase().replace(/[^A-Z]/g, '');
    if (!Sala.CODIGO.test(c)) {
      ui.erro = /[IO]/.test(c) ? 'Confira o código: ele nunca tem as letras I e O.' : 'O código tem 4 letras.';
      ui.campoErro = 'cod'; desenha(); focaErro(); return;
    }
    const g = redeGuardada();
    if (g && g.cod === c) { voltaParaRede(g); return; }
    const faz = () => entraNaRede(c, false);
    const r = redeValendo();
    if (r) pergunta('Entrar em outra sala?', `A partida da sala ${r.cod}, que você criou, está guardada neste celular. Ela será apagada daqui.`, 'Não apagar', 'Entrar', faz);
    else faz();
  },
  convida(x, bt) { convida(bt); },
  'comeca-rede'() {
    if (!mando() || P.S || Sala.total(P) < MIN || esperaPagina()) return;
    desmontaMesa();
    tela = 'jogo';
    trocaP(Sala.comeca(P, novaSemente(), Date.now()));
    contaPersonagem();
  },
  'volta-sala'() {
    if (!mando() || !S) return;
    const faz = () => { if (!mando() || !S) { desenha(); return; } desmontaMesa(); ui = uiNova(); tela = 'sala'; trocaP(comPlacar(Sala.voltaParaSala(P))); sincroniza(); processa(); };
    if (S.fase === 'fim') faz();
    else pergunta('Voltar para a sala de espera?', 'A partida de agora acaba para todo mundo. As pessoas continuam na sala, e quem ficou de fora pode entrar.', 'Continuar jogando', 'Acabar e voltar para a sala', faz);
  },
  tira(x) {
    const g = mando() && !P.S && P.gente.find((y, i) => i > 0 && y.id === x);
    if (g) pergunta(`Tirar ${g.nome} da sala?`, 'Se for engano, dá para entrar de novo com o mesmo código.', 'Deixar na sala', 'Tirar', () => { if (mando() && !P.S) { trocaP(Sala.tira(P, x)); processa(); } else desenha(); });
  },
  'da-lugar'(x) {
    const n = mando() && S && chegouDepois();
    if (!n || n.id !== x) return;
    const faz = () => {
      const k = mando() && S && chegouDepois();
      if (!k || k.id !== x || k.i !== n.i) { diz('A mesa mudou. Confira e toque de novo.'); desenha(); return; }
      trocaP(Sala.daLugar(P, meuId, k.i, k.id, k.nome, ausentes(SOLTA_LUGAR)));
      processa();                                                // a pessoa está presente: o motor passa o lugar da máquina para gente
    };
    if (P.assentos[n.i] === null) faz();                         // o lugar de uma máquina não tira nada de ninguém
    else pergunta(`Dar o lugar de ${nm0(n.i)} a ${n.nome}?`, `${n.nome} fica com o saldo e as propriedades de ${nm0(n.i)}. Se ${nm0(n.i)} voltar, só assiste.`, 'Guardar o lugar', 'Dar o lugar', faz);
  },
  'troca-codigo'() { saiDaRede(true); codDigitado = ''; vai('rede'); const c = $('#campo-cod'); if (c) c.focus(); },
  'so-assiste'(x) { soAssistem.add(x); desenha(); },
  'segue-daqui'() { if (voltando() && papel.espera.length) { papel.segue = 1; processa(); } },
  'usa-aqui'() { nome = Sala.limpaNome(guarda.le('nome')) || nome; const r = redeGuardada(); if (r) voltaParaRede(r); else vai('inicio'); },
  assume(x) { if (podeSeguirSem()) trocaP(Sala.troca(P, meuId, +x, ausentes(), { agora: horaDaMesa() })); },
  'outro-aparelho'(x) {
    const p = mando() && pares.find(q => q.id === x);
    if (!p) return;
    const i = P.gente.findIndex((g, k) => k > 0 && Sala.mesmoNome(g.nome, p.nm) && foraDoAr(k));
    if (i > 0) { trocaP(Sala.outroAparelho(P, meuId, i, x, pares.filter(q => !q.fora).map(q => q.id))); processa(); }
  },

  rolar(x) { if (joga({ t: 'rolar', tk: +x }) && pedido && !quieto()) rolaDados(); },        // em rede, os dados giram até a resposta chegar
  pagar(x) { joga({ t: 'pagar', tk: +x }); },
  quitar(x) { if (joga({ t: 'quitar', id: +x }) && ui.folha && ui.folha.t === 'juntar') { ui.folha = null; desenha(); } },
  juntar(x) { abreFolha({ t: 'juntar', x }); },
  passe(x) { joga({ t: 'passe', tk: +x }); },
  comprar(x) { joga({ t: 'comprar', tk: +x }); },
  leiloar(x) { joga({ t: 'leiloar', tk: +x }); },
  ok(x) { joga({ t: 'ok', tk: +x }); },
  seguir(x) { joga({ t: 'seguir', tk: +x }); },
  falir(x) {
    const q = meuLugar(), d = S.dividas[0];
    if (!d || d.de !== q) return;
    pergunta('Declarar falência?', `${modo === 'juntos' ? nm0(q) + ' sai' : 'Você sai'} da partida, e ${d.para >= 0 ? `tudo fica com ${nm0(d.para)}` : 'as propriedades voltam a ficar à venda'}.`, 'Continuar tentando', 'Declarar falência', () => { if (!joga({ t: 'falir', tk: +x }, q)) desenha(); });
  },
  desistir(x) {
    const q = +x;
    if (!possoJogar(q)) return;
    const d = S.dividas.find(x => x.de === q);
    pergunta(modo === 'juntos' ? `${nm0(q)} sai da partida?` : 'Desistir da partida?', `As obras são desfeitas, e ${d && d.para >= 0 ? `tudo fica com ${nm0(d.para)}, que espera um pagamento` : 'as propriedades voltam a ficar à venda'}.${modo === 'juntos' ? '' : ' Não dá para voltar atrás.'}`, 'Continuar jogando', modo === 'juntos' ? 'Sair da partida' : 'Desistir', () => { ui.folha = null; if (!joga({ t: 'desistir' }, q)) desenha(); });
  },
  lance(x) { if (S.leilao) joga({ t: 'lance', id: S.leilao.id, valor: +x }); },
  'lance-de'(x, bt) { if (S.leilao) joga({ t: 'lance', id: S.leilao.id, valor: +bt.dataset.v }, +x); },
  'sair-leilao'(x) { joga({ t: 'sair', id: +x }); },
  passo(x) { if (!S || !S.leilao || ![10, 50, 100].includes(+x)) return; ui.passo = +x; ui.passoEm = S.leilao.id; desenha(); },
  martelo(x) { if (S.leilao) joga({ t: 'martelo', id: S.leilao.id, lance: +x }); },

  sobe(x) { obra(+x, true, S.vez); },                              // só constrói quem parou na cidade, na própria vez
  desce(x) { const q = S.dono[M.GRUPOS[+x][0]]; if (q >= 0) obra(+x, false, q); },
  // Hipotecar vira Resgatar no mesmo lugar: o segundo toque de um toque duplo não pode desfazer o primeiro e custar os 10%.
  hipotecar(x) { if (!(Date.now() - trocouHip[+x] < 500)) joga({ t: 'hipotecar', casa: +x }, S.dono[+x]); },
  resgatar(x) { if (!(Date.now() - trocouHip[+x] < 500)) joga({ t: 'resgatar', casa: +x }, S.dono[+x]); },

  menu() { ui.dlg = { t: 'menu' }; desenha(); },
  cartao(x) { if (trancada()) chamaPagar(); else if (S && S.eq[+x]) { ui.dlg = { t: 'cartao', q: +x }; desenha(); } },
  'vira-cartao'() { Cartao.viraFace(); },
  geral() { ui.geral = !ui.geral && !!T; for (const p of ui.geral ? ['mando'] : ['painel', 'pe']) trava(p, 420); desenha(); const e = $(ui.geral ? '#tab-mando' : '#painel'); if (e.focus) e.focus({ preventScroll: true }); },
  'de-perto'() { if (T) semQuebrar(() => T.acompanha()); pintaMando(); },
  zoom(x) { if (T) semQuebrar(() => T.zoom(+x > 0 ? .6 : 1.7)); },
  girar(x) { if (T) semQuebrar(() => T.gira(+x)); },
  inclinar() { if (T) semQuebrar(() => T.inclina()); },
  inteiro() { if (T) semQuebrar(() => T.inteira()); },
  abre(x) { ui.quem = modo === 'juntos' ? meuLugar() : -1; abreFolha({ t: x }); },      // num aparelho só, a gaveta é de quem abriu, mesmo se a vez passar
  pessoa(x) { ui.quem = +x; abreFolha({ t: 'titulos', q: +x }); },
  'troca-quem'(x) { ui.quem = +x; if (ui.folha && ui.folha.t === 'titulos') ui.folha = { t: 'titulos', q: +x }; desenha(); },
  'titulos-de'(x) { ui.quem = +x; abreFolha({ t: 'titulos', q: +x }); },
  casa(x) { abreFolha({ t: 'casa', c: +x, de: ui.folha ? ui.folha.t !== 'casa' ? ui.folha : ui.folha.de : null }); },
  'volta-folha'() { abreFolha(ui.folha && ui.folha.de || null); },
  'volta-neg'() { abreFolha({ t: 'negociar' }); },
  com(x) { negNovo(euNaFolha(), +x); abreFolha({ t: 'negociar', passo: 'monta' }); },
  quero(x) { const q = euNaFolha(); negNovo(q, S.dono[+x], [+x], CASAS[+x].preco); ui.quem = q; abreFolha({ t: 'negociar', passo: 'monta' }); },
  'marca-da'(x) { marca('da', +x); },
  'marca-quer'(x) { marca('quer', +x); },
  'passe-da'() { if (ui.neg) { ui.neg.pd = ui.neg.pd ? 0 : 1; desenha(); } },
  'passe-quer'() { if (ui.neg) { ui.neg.pq = ui.neg.pq ? 0 : 1; desenha(); } },
  din(x) {
    if (!ui.neg) return;
    ui.neg.r += +x; desenha();
    const el = $('#folha .din-txt'); if (el && ui.neg) el.textContent = dinTxt();      // com o dedo apertado a gaveta não é refeita: só o número anda
  },
  'conta-vi'() { contaLida(); desenha(); },
  'cria-vi'() { if (S) { criaVisto = { s: S.semente, k: S.cn || 0 }; guarda.poe('cria', criaVisto); } desenha(); },
  'cria-quem'(x) { if (ui.cria) ui.cria.para = +x; desenha(); },
  'cria-din'(x) {
    if (!ui.cria) return;
    ui.cria.r = Math.max(10, Math.min(10000, ui.cria.r + +x)); desenha();
    const el = $('#folha .din-txt'); if (el) el.textContent = rs(ui.cria.r);
  },
  'cria-rs'(x) {
    const n = ui.cria;
    if (!n || !S.vivo[n.para]) return;
    const v = +x > 0 ? n.r : Math.min(n.r, Math.max(0, M.livre(S, n.para)));
    if (v) mexe({ t: 'daDinheiro', para: n.para, valor: +x > 0 ? v : -v }, `${+x > 0 ? 'Dar' : 'Tirar'} ${rs(v)} ${+x > 0 ? 'a' : 'de'} ${nm0(n.para)}?`, '', `${+x > 0 ? 'Dar' : 'Tirar'} ${rs(v)}`);
  },
  'cria-da'(x) { if (ui.cria) mexeCasa(+x, ui.cria.para); },
  'cria-tira'(x) { mexeCasa(+x, -1); },
  mandar() {
    const n = ui.neg;
    if (!n || !joga(propostaDoRascunho(), n.q)) return;
    n.foi = 1;
    guarda.poe('negociou', true);                                // quem já mandou uma proposta não precisa mais dos três passos
    if (modo !== 'rede' || !pedido) ui.neg = null;               // em rede, o rascunho espera a resposta: recusada, a pessoa não refaz tudo
    ui.folha = ui.folha ? { t: 'negociar' } : null;
    diz(n.id ? 'Oferta mandada.' : 'Proposta mandada.');
    desenha();
  },
  aceitar(x) { const p = S.prop.find(y => y.id === +x); if (p) joga({ t: 'aceitar', id: p.id }, p.para); },
  recusar(x) { const p = S.prop.find(y => y.id === +x); if (p) joga({ t: 'recusar', id: p.id }, p.para); },
  contra(x) {                                                    // responder com outra oferta: a montagem abre com os dois lados já marcados, do ponto de vista de quem responde
    const p = S.prop.find(y => y.id === +x);
    if (!p || !possoJogar(p.para)) return;
    ui.neg = { q: p.para, para: p.de, da: p.quer.c.slice(), quer: p.da.c.slice(), r: p.quer.r - p.da.r, pd: p.quer.p, pq: p.da.p, id: p.id };
    ui.quem = p.para; abreFolha({ t: 'negociar', passo: 'monta' });
  },
  retirar(x) { const p = S.prop.find(y => y.id === +x); if (p) joga({ t: 'retirar', id: p.id }, p.de); },

  desfaz() { desfazer(); },
  fecha() { if (ui.dlg) ui.dlg = null; else ui.folha = null; desenha(); },
  'fecha-tudo'() { ui.dlg = null; ui.folha = null; desenha(); },
  confirma() { const f = ui.dlg && ui.dlg.faz; ui.dlg = null; if (f) f(); else desenha(); },
  sair() { ui.dlg = null; pedeParaSair(); },
  'fecha-partida'() { sai(); },
  'ver-mesa'() { ui.verFim = true; desenha(); },
  'ver-fim'() { ui.verFim = false; ui.folha = null; if (tocando) sincroniza(); desenha(); },
  denovo() {
    if (!S || S.fase !== 'fim') return;
    if (modo === 'rede') { if (mando() && esperaPagina()) { diz(recarreguem(paginasVelhas(VE_AJUSTES))); return; } if (mando()) { desmontaMesa(); trocaP(comPlacar(Sala.deNovo(P, novaSemente(), Date.now()))); } return; }
    comeca(modo, S.eq.map(e => ({ nome: e.nome, cor: e.cor, peca: e.peca, tipo: e.era || e.tipo, nivel: e.nivel })), S.op);
  },
};
const donoDaFolha = () => ui.folha && ui.folha.q !== undefined ? ui.folha.q : euNaFolha();
function marca(l, c) { const n = ui.neg; if (!n) return; n[l] = n[l].includes(c) ? n[l].filter(x => x !== c) : n[l].concat(c); desenha(); }
function pedeNome() {
  nome = Sala.limpaNome(nome);
  if (nome) return true;
  ui.erro = 'Escreva um nome primeiro.'; ui.campoErro = 'nome'; desenha(); focaErro();
  return false;
}

document.addEventListener('click', e => {
  const bt = e.target.closest('[data-a]');
  if (!bt || bt.disabled) return;
  const a = bt.dataset.a;
  soltaDedo(false);                                              // o toque vale primeiro; a tela se atualiza logo depois
  try { toque(e, bt, a); } finally { if (adiou) { adiou = false; desenha(); } }
});
function toque(e, bt, a) {
  if (a === 'fecha-fora') { if (e.target === bt && !travado(bt) && !Cartao.acabouDeGirar()) TOQUES.fecha(); return; }      // soltar o cartão fora dele não fecha
  if (!Object.prototype.hasOwnProperty.call(TOQUES, a)) return;
  if (!(a === 'sair-leilao' && travas.painel && travas.painel.leve) && travado(bt)) {                                                  // o número mudou sob o dedo: avisa, nunca cala
    if (['lance', 'lance-de', 'sair-leilao'].includes(a)) diz(S && S.leilao ? 'O lance acabou de subir. Confira o valor e toque de novo.' : 'Esse leilão já acabou.');
    return;
  }
  if (repetiu) { repetiu = false; return; }                      // o dedo ficou apertado: já valeu
  if (TRANCA.includes(a) && !ui.folha && trancada()) { chamaPagar(); return; }
  TOQUES[a](bt.dataset.x, bt);
}
// Os botões de dinheiro repetem enquanto o dedo fica apertado.
let repete = 0, repetiu = false;
document.addEventListener('pointerdown', e => {
  repetiu = false;
  clearTimeout(repete);
  const no = e.target.closest && e.target.closest('[data-a]');
  if (no) poeDedo(no); else soltaDedo();
  const bt = no && no.dataset.repete ? no : null;
  if (!bt || bt.disabled || travado(bt)) return;
  const { a, x } = bt.dataset;
  const volta = () => { if (!ui.folha || !(ui.folha.t === 'ajustes' || (ui.folha.t === 'criador' ? ui.cria : ui.neg))) return; repetiu = true; TOQUES[a](x); repete = setTimeout(volta, 110); };
  repete = setTimeout(volta, 450);
});
for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur', 'pagehide']) window.addEventListener(t, () => {
  clearTimeout(repete);
  if (!dedo) return;
  clearTimeout(dedo.rel);
  dedo.rel = setTimeout(soltaDedo, t === 'pointercancel' ? 1500 : t === 'pointerup' || t === 'touchend' ? 400 : 0);      // o clique chega logo depois de soltar; pointercancel é o começo de uma rolagem, e a lista não pode ser trocada no meio
}, { passive: true });
document.addEventListener('touchstart', () => {}, { passive: true });      // sem um ouvinte de toque, o Safari não mostra o botão afundando
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-repete]')) e.preventDefault(); });
document.addEventListener('input', e => {
  const i = e.target.dataset && e.target.dataset.i;
  if (!i) return;
  if (i === 'nome') { nome = Sala.limpaNome(e.target.value); guarda.poe('nome', nome); }
  else if (i === 'modelo') ui.modelo = Sala.corta(e.target.value, MAX_NOME_MODELO);
  else if (i === 'cod') {
    codDigitado = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (e.target.value !== codDigitado) e.target.value = codDigitado;
  } else if (/^l\d$/.test(i) && cfg.lugares[+i[1]]) { cfg.lugares[+i[1]].nome = Sala.corta(e.target.value, 14); salvaCfg(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (ui.dlg || ui.folha) TOQUES.fecha(); else if (ui.geral) TOQUES.geral(); return; }
  if (escolha() && SETAS[e.key] !== undefined) { e.preventDefault(); andaNaGrade(SETAS[e.key]); return; }
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.i === 'cod') { e.preventDefault(); if (!travado(e.target)) TOQUES.entra(); }
  else if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-i]')) { e.preventDefault(); e.target.blur(); }      // OK do teclado: fecha o teclado
  if (e.key === 'Tab' && (ui.dlg || ui.folha)) {                 // o foco não sai do que está aberto
    const f = [...document.querySelectorAll(ui.dlg ? '#camada .caixa button, #camada .caixa a' : '#folha .gaveta button')].filter(x => !x.disabled);
    const i = f.indexOf(document.activeElement);
    if (f.length && (e.shiftKey ? i <= 0 : i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
});
// Saiu da tela: conta na hora, com a última mesa junto se ela estiver aqui. O iPhone costuma deixar essa mensagem sair antes de congelar.
function some() {
  if (aVista) escondidoEm = Date.now();
  if (mostrando) { if (Date.now() - mostrando.desde >= LIDO) viu(mostrando.e); mostrando = null; }      // o que já tinha dado tempo de ler conta como visto; o resto aparece na volta
  aVista = false;
  if (modo === 'rede' && cod && abaVale()) { anuncia(); processa(); }
}
document.addEventListener('visibilitychange', () => {
  pausaPalco(document.hidden);
  tiraPagos(); contaDesde = 0;                                   // aviso de antes não espera a volta; e com a tela apagada ninguém leu nada
  if (document.hidden) { some(); if (T) semQuebrar(() => T.pausa(true)); return; }
  aVista = true;
  if (S && tela === 'jogo') { sincroniza(); if (modo !== 'rede') chegouEm = Date.now(); }        // o que passou na animação já passou: mostra a mesa como está
  setTimeout(volta3d, 600);
  if (!abaVale()) return;
  acordou();                                                     // antes de qualquer outra coisa: primeiro escuta, depois age
  desenha();
});
window.addEventListener('pagehide', some);
// O iPhone só deixa a tela acesa e o som ligado logo depois de um toque, e esquece os dois quando a página some: qualquer toque refaz.
// O toque também prova que a página está à vista, se o aviso do navegador não veio.
for (const t of ['touchend', 'click']) document.addEventListener(t, () => {
  if (!aVista && !document.hidden) { aVista = true; if (abaVale()) acordou(); }
  acende();
  acordaSom();
}, { capture: true, passive: true });
window.addEventListener('storage', e => { if (e.key === null || e.key === 'donos/dona') abaVale(); });
window.addEventListener('pageshow', e => { aVista = !document.hidden; if (abaVale() && e.persisted) acordou(); });
window.addEventListener('resize', () => { if (T) semQuebrar(() => T.redimensiona()); if (T && ui.geral) arrumaMesa(); medePalco(); });

/* ---------- botão voltar do navegador e link aberto na mesma aba ---------- */

function guardaVolta() { try { if (!(history.state && history.state.donos)) history.pushState({ donos: 1 }, ''); } catch { /* quadro sem histórico */ } }
window.addEventListener('popstate', () => {
  const c = codigoDoLink();
  if (c && c !== cod && c !== hashMeu) return;                   // foi um link: quem cuida é o hashchange
  if (tela === 'inicio' && !ui.folha && !ui.dlg) return;
  guardaVolta();
  if (cod) marcaCodigo(cod);
  if (ui.dlg || ui.folha) TOQUES.fecha();
  else if (ui.geral) TOQUES.geral();
  else if (tela === 'jogo' || tela === 'sala') pedeParaSair();
  else vai('inicio');
});
function codigoDoLink() {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)).toUpperCase(); } catch { /* link quebrado */ }
  return Sala.CODIGO.test(h) ? h : '';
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

// Só leitura, para os testes olharem a mesa. Não existe porta de escrita.
window.DONOS = { estado: () => S && JSON.parse(JSON.stringify(S)), sala: () => P && JSON.parse(JSON.stringify(P)), tela: () => tela, modo: () => modo, lugar: () => S ? meuLugar() : -1, ligado: () => ligado, pares: () => pares.length,
  papel: () => ({ guarda: guardo(), voltando: voltando(), espera: papel.espera.length, fora: [...sumiuEm.keys()] }), tocando: () => tocando, pedido: () => pedido, versao: VERSAO };

(function abre() {
  const c = codigoDoLink();
  let retoma = false;
  try { retoma = localStorage.getItem('donos/retoma') === '1'; localStorage.removeItem('donos/retoma'); } catch { /* sem armazenamento */ }
  hashMeu = location.hash.slice(1).toUpperCase();
  if (c) { abreCodigo(c); return; }
  if (retoma) {
    const m = ['juntos', 'solo'].map(x => [x, guardada(x)]).filter(x => x[1]).sort((x, y) => (y[1].quando || 0) - (x[1].quando || 0))[0];
    if (m) { continua(m[0]); return; }
  }
  desenha();
})();

if (Privada) Privada.procura(salaPrivada);

// Página publicada de novo com o jogo aberto: o quadro recarrega e devolve o estado.
try {
  const quente = window.claude && window.claude.hot;
  if (quente && quente.snapshot) quente.snapshot(() => S && (modo === 'juntos' || modo === 'solo') ? { modo, S, pilha } : {});
  const recupera = d => {
    if (!d || !M.valido(d.S) || (d.modo !== 'juntos' && d.modo !== 'solo') || tela !== 'inicio') return;
    modo = d.modo; S = d.S; pilha = Array.isArray(d.pilha) ? d.pilha.filter(M.valido) : [];
    mudou(null); salva(); vai('jogo');
  };
  if (quente && typeof quente.ready === 'function') quente.ready(recupera);
  else if (quente && quente.ready && quente.ready.then) quente.ready.then(recupera);
  else if (quente && quente.data) recupera(quente.data);
} catch { /* fora do claude.ai */ }
})();
