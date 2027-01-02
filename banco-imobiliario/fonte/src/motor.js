// Regras do jogo. Puro: sem tela, sem rede, sem relógio. Mesmo estado + mesma jogada = mesmo resultado (o sorteio mora no estado).
// Toda jogada entra por tenta(S, quem, acao, origem, ctx) e sai como {S, erro}. Recusou: o MESMO S e um motivo para mostrar.
(function (raiz) {
'use strict';
const T = typeof module !== 'undefined' && module.exports ? require('./tema.js') : raiz.TEMA;

/* O tabuleiro. CASAS, GRUPOS, LOJAS, TITULOS, T.grupos e o destino das cartas são sempre os da partida em uso: usa(S) troca o conteúdo deles no lugar,
   sem trocar a lista, então quem guardou a referência continua certo. Toda função pública que recebe a mesa (S) chama usa(S) antes de olhar para eles;
   as que só recebem uma casa valem para a partida em uso. valido(S) usa o tabuleiro da mesa que confere e devolve o que estava. */
const CASAS = T.casas, GRUPOS = [], LOJAS = [], TITULOS = [];
let N = 0, BEIRA = -1, PRECOS = [0, 0];
const MIN = 2, MAX = 10, PECAS = 16;                             // PECAS: quantas peças há para escolher (Arte.PECAS)
const VELHA = 'velha';                                          // recusa calada: toque repetido ou tela que já mudou
const CARTAS = Object.fromEntries(T.cartas.map(([id, t, v, texto]) => [id, { id, t, v, texto }]));
const MAX_EV = 40;
const PARADO = 120000;                                          // uma pausa entre jogadas conta no máximo 2 minutos no tempo de jogo
const VOLTAS_PROPOSTA = 3;

const lista = (v, tam, f) => Array.isArray(v) && v.length === tam && v.every(f);
const inteiro = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const rs = v => 'R$\u00a0' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- o tabuleiro desta partida ---------- */
// S.op.tab diz com que tabela de valores a partida começou, e a tabela diz qual é o tabuleiro. Sem ele, é partida de antes da primeira mudança: segue com os valores antigos até acabar.
const TAB = 5;                                                   // a tabela das partidas novas
const tabela = S => T.tabelas[S.op.tab || 1];
const BASE = { casas: T.casas.slice(), grupos: T.grupos.slice() }, feitos = {};
const onde = (casas, f) => casas.map((c, i) => f(c) ? i : -1).filter(i => i >= 0);
const numero = (c, i) => c.id === undefined ? i : c.id;          // o número que a casa tem em qualquer tabuleiro
function tabuleiro(k) {
  if (feitos[k]) return feitos[k];
  const t = T.tabelas[k], b = t.tabuleiro ? T.tabuleiros[t.tabuleiro] : BASE, grupos = t.obras ? b.grupos.map((g, i) => ({ ...g, casa: t.obras[i] })) : b.grupos, casas = b.casas.map((c, i) => t.casas[i] || c).map(c => t.obras && c.t === 'cidade' ? { ...c, casa: t.obras[c.g] } : c), titulos = onde(casas, c => c.preco), precos = titulos.map(c => casas[c].preco);
  return feitos[k] = {
    casas, grupos, titulos, lojas: onde(casas, c => c.t === 'loja'), porCidade: grupos.map((_, g) => onde(casas, c => c.g === g)),
    patio: casas.findIndex(c => c.t === 'patio'), beira: casas.findIndex(c => c.nome === 'Beira-Rio'), precos: [Math.min(...precos), Math.max(...precos)],
    vai: T.cartas.filter(c => c[1] === 'vai').map(([id, , v]) => [id, casas.findIndex((c, i) => numero(c, i) === v)]),      // em T.cartas, a casa é a do tabuleiro de 60
  };
}
const enche = (v, com) => { v.splice(0, v.length, ...com); };
let emUso = 0, comValor = '', naTela = '';
// v = os valores que o modo criador mudou nas casas que dão ou tiram dinheiro: "34:300,37:0", o número da casa e quanto ela vale ('': os do tabuleiro).
const valores = v => new Map(v ? v.split(',').map(x => x.split(':').map(Number)) : []);
function poe(k, v = '') {
  if (k === emUso && v === comValor) return;
  const b = tabuleiro(k), m = valores(v);
  enche(CASAS, v ? b.casas.map((c, i) => m.has(numero(c, i)) ? { ...c, valor: m.get(numero(c, i)) } : c) : b.casas); enche(T.grupos, b.grupos); enche(GRUPOS, b.porCidade); enche(LOJAS, b.lojas); enche(TITULOS, b.titulos);
  N = CASAS.length; T.patio = b.patio; BEIRA = b.beira; PRECOS = b.precos;
  for (const [id, c] of b.vai) CARTAS[id].v = c;
  emUso = k; comValor = v;
}
const usa = S => poe(S.op.tab || 1, S.op.casas);
// Para a tela: põe o tabuleiro de S e diz se é outro que o da última vez que a tela pediu (o 3D tem de ser refeito).
function veste(S) { usa(S); const agora = emUso + ' ' + comValor, mudou = naTela !== agora; naTela = agora; return mudou; }
// As mesmas casas, de um tabuleiro para outro: a que não existe no outro, ou mudou de tipo, sai da lista.
function passa(v, de, para) {
  if (!Array.isArray(v)) return [];
  const A = tabuleiro(de).casas, B = tabuleiro(para).casas;
  return v.map(c => inteiro(c, 0, A.length - 1) ? B.findIndex((x, i) => numero(x, i) === numero(A[c], c) && x.nome === A[c].nome) : -1).filter(c => c >= 0);
}

/* ---------- sorteio ---------- */

function semente(texto) {                                        // texto -> inteiro de 32 bits
  let h = 2166136261;
  for (const c of String(texto)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15;
  return h >>> 0;
}
function passo(r) {                                              // mulberry32: devolve [novo estado, número de 0 a 1)
  r = (r + 0x6D2B79F5) >>> 0;
  let t = r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [r, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}
function sorteia(S, n) { const [r, x] = passo(S.rnd); S.rnd = r; return Math.floor(x * n); }
function embaralha(S, v) {
  v = v.slice();
  for (let i = v.length - 1; i > 0; i--) { const j = sorteia(S, i + 1); [v[i], v[j]] = [v[j], v[i]]; }
  return v;
}

/* ---------- contas ---------- */

const quantos = S => S.eq.length;
const vivos = S => S.vivo.reduce((n, x) => n + (x ? 1 : 0), 0);
const cidadeToda = (S, g) => S.dono[g[0]] >= 0 && g.every(k => S.dono[k] === S.dono[g[0]]);
const grupoDe = c => CASAS[c].t === 'cidade' ? GRUPOS[CASAS[c].g] : null;
const grupoTodo = (S, c) => { const g = grupoDe(c); return !!g && S.dono[c] >= 0 && g.every(k => S.dono[k] === S.dono[c]); };
const grupoComObra = (S, c) => { const g = grupoDe(c); return !!g && g.some(k => S.obra[k] > 0); };
const lojasDe = (S, i) => LOJAS.reduce((n, c) => n + (S.dono[c] === i ? 1 : 0), 0);
// O dinheiro do maior lance fica reservado até o martelo.
const livre = (S, i) => S.saldo[i] - (S.leilao && S.leilao.de === i ? S.leilao.lance : 0);
const valorHipoteca = c => CASAS[c].preco / 2;
const valorResgate = c => Math.ceil(CASAS[c].preco * 55 / 100);
const valorVenda = c => CASAS[c].casa / 2;
// A rodada em que o aluguel começa a subir; 0: nunca. S.op.alta só existe se a mesa mudou o de costume, que é subir na regra rápida e não subir na clássica.
const altaPadrao = regra => regra === 'rapida' ? T.altaDe : 0;
const altaDe = S => S.op.alta === undefined ? altaPadrao(S.op.regra) : S.op.alta;
function multiplicador(S, rod = S.rod) {
  const de = altaDe(S);
  if (!de || rod < de) return 1;
  return 1 + 0.5 * (1 + Math.floor((rod - de) / T.altaCada));
}
/* ---------- os valores desta partida ---------- */
const ALUG = [1, 1.5, 2];                                        // ALUG: aluguel normal, alto e roubado, à escolha de quem liga o modo criador
const redondo = v => v < 20 ? Math.round(v) : v < 100 ? 5 * Math.round(v / 5) : 10 * Math.round(v / 10);
const alugueis = (S, c) => S.op.tab || S.op.alug ? CASAS[c].aluguel.map((v, k) => redondo(v * tabela(S).cidade[k] * ALUG[S.op.alug || 0])) : CASAS[c].aluguel;
const alugueisLojas = S => S.op.alug ? tabela(S).lojas.map(v => redondo(v * ALUG[S.op.alug])) : tabela(S).lojas;
const vezesEmpresa = S => tabela(S).vezes * ALUG[S.op.alug || 0];
const volta = S => S.op.volta === undefined ? T.salario : S.op.volta;
// O modo criador pode mudar três coisas que vêm da tabela: quantas vezes a passagem vale para quem para na Partida, o pote do Feriado e o prêmio da cidade completa.
const vezesParada = S => S.op.parada || tabela(S).parada || 1;
const temPote = S => !!tabela(S).pote && S.op.pote !== 0;
const premio = S => S.op.fecha === undefined ? tabela(S).fecha || 0 : S.op.fecha;
const parada = S => volta(S) * vezesParada(S);                   // quem para na Partida, e não só passa

// Aluguel da casa c hoje. soma = dados que trouxeram a pessoa (só conta nas empresas).
function aluguel(S, c, soma = S.soma || 0) {
  const k = CASAS[c];
  const d = S.dono[c];
  if (!k.preco || d < 0 || S.hip[c]) return 0;
  let v;
  if (k.t === 'cidade') { const a = alugueis(S, c); v = S.obra[c] ? a[S.obra[c]] : a[0] * (grupoTodo(S, c) ? 2 : 1); }
  else if (k.t === 'loja') v = alugueisLojas(S)[lojasDe(S, d) - 1];
  else v = vezesEmpresa(S) * soma;
  return Math.round(v * multiplicador(S));
}
function patrimonio(S, i) {
  return TITULOS.reduce((v, c) => S.dono[c] !== i ? v : v + (S.hip[c] ? valorHipoteca(c) : CASAS[c].preco) + S.obra[c] * (CASAS[c].casa || 0), S.saldo[i]);
}
// Quanto a pessoa junta se vender todas as obras e hipotecar tudo, sem negociar.
function alcance(S, i) {
  return TITULOS.reduce((v, c) => S.dono[c] !== i ? v : v + (S.hip[c] ? 0 : valorHipoteca(c)) + S.obra[c] * (S.obra[c] ? valorVenda(c) : 0), livre(S, i));
}
const devendo = (S, i) => S.dividas.some(d => d.de === i);
const devedor = S => S.fase === 'divida' && S.dividas.length ? S.dividas[0].de : -1;
// O lugar sem o qual a mesa não anda. -1: ninguém em especial (leilão ou fim).
/* Modo criador. S.op.criador diz qual: 2 = quem abriu a partida fez os ajustes antes de começar, e durante o jogo ninguém mexe em nada.
   1 = partida começada na versão 52, em que essa pessoa ainda podia dar e tirar durante o jogo, à vista de todos: segue assim até o fim dela.
   Só para essas, criador(S) diz de quem é o botão (a primeira pessoa da lista); -1: ninguém mexe. */
const criador = S => S.op.criador === 1 ? S.eq.findIndex(e => (e.era || e.tipo) === 'gente') : -1;
// Nas partidas com S.op.pix, a pessoa só paga a outra quando toca em Pagar: a mesa espera na fase 'cobranca'. Máquina paga sozinha, e a conta com o banco continua automática.
const naMao = (S, d) => S.op.pix === 1 && d.para >= 0 && S.eq[d.de].tipo === 'gente';
// A conta de quem está fora espera a pessoa: o piloto, que só guarda o lugar de quem apagou a tela, não paga ninguém nem declara falência. Só faz isso a máquina que alguém
// da mesa pôs de propósito no lugar (assumir sem mudo).
const esperaPessoa = (S, i) => S.op.pix === 1 && S.dividas.some(d => d.de === i && (d.para >= 0 || alcance(S, i) < d.valor));
const cabe = (S, d) => S.saldo[d.de] >= d.valor;
const cobrada = S => S.dividas.find(d => naMao(S, d) && cabe(S, d));
// O que a pessoa i paga com um toque só: todas as contas dela com os outros que o saldo cobre, na ordem. Vazio, se não há o que pagar agora.
function aPagar(S, i) { let r = S.saldo[i]; return S.fase !== 'cobranca' ? [] : S.dividas.filter(d => d.de === i && d.para >= 0 && r >= d.valor && (r -= d.valor, true)); }
const comConta = S => S.fase === 'divida' || S.fase === 'cobranca';
const esperado = S => S.fase === 'fim' || S.fase === 'leilao' ? -1 : S.fase === 'divida' ? S.dividas[0].de : S.fase === 'cobranca' ? cobrada(S).de : S.vez;
const restante = S => S.op.fim === 'tempo' ? Math.max(0, S.op.minutos * 60000 - S.jogado) : null;

/* ---------- partida nova ---------- */

const muda = (op, de, para) => ({ ...op, ...(Array.isArray(op.alvo) ? { alvo: op.alvo.map(v => passa(v, de, para)) } : {}), ...(Array.isArray(op.larg) ? { larg: op.larg.map(l => l && typeof l === 'object' ? { ...l, casas: passa(l.casas, de, para) } : null) } : {}) });
// O que o modo criador deixa ajustar antes da partida. sx = a sorte de cada lugar, em décimos; alvo = as casas marcadas para cada lugar; puxa = as casas de quem não tem nenhuma marcada; mostra = a mesa vê os ajustes; revela = a sorte aparece no fim.
const PUXA = ['lojas', 'empresas', 'beira', 'dinheiro'];
const FINS = ['ultimo', 'tempo', 'falencia', 'rodadas'];
const daDinheiro = c => c.t === 'bonus' || c.t === 'imposto';
// op.casas, conferida casa a casa: só as que dão ou tiram dinheiro neste tabuleiro, só o que é diferente do valor de sempre, e na ordem.
function casasCertas(v, tab) {
  if (typeof v !== 'string' || v.length > 400) return '';
  const m = new Map(v.split(',').map(x => /^(\d{1,3}):(\d{1,4})$/.exec(x)).filter(Boolean).map(x => [+x[1], +x[2]]));
  return tabuleiro(tab).casas.map((c, i) => [numero(c, i), c]).filter(([k, c]) => daDinheiro(c) && m.has(k) && m.get(k) <= 2000 && m.get(k) !== c.valor).sort((a, b) => a[0] - b[0]).map(([k]) => k + ':' + m.get(k)).join();
}
// O que muda no dinheiro do banco: só entra o que é diferente do de sempre nesta tabela.
function dinheiros(op, tab) {
  const t = T.tabelas[tab], casas = casasCertas(op.casas, tab);
  return {
    ...(t.parada && inteiro(op.parada, 1, 5) && op.parada !== t.parada ? { parada: op.parada } : {}), ...(t.pote && op.pote === 0 ? { pote: 0 } : {}),
    ...(t.fecha && inteiro(op.fecha, 0, 2000) && op.fecha !== t.fecha ? { fecha: op.fecha } : {}), ...(casas ? { casas } : {}),
  };
}
const ajustes = (op, n, tab) => {
  const s = Array.from({ length: n }, (_, i) => Array.isArray(op.sx) ? (inteiro(op.sx[i], ...SX) ? op.sx[i] : 10) : Array.isArray(op.sorte) ? NIVEL_SX[op.sorte[i]] || 10 : 10);
  const a = Array.from({ length: n }, (_, i) => Array.isArray(op.alvo) && Array.isArray(op.alvo[i]) && s[i] !== 10 ? [...new Set(op.alvo[i])].filter(c => inteiro(c, 0, N - 1)).sort((x, y) => x - y) : []).map(v => v.length ? v : null);
  // larg = com quanto e com quais imóveis cada lugar começa. Um imóvel vai para uma pessoa só: a primeira da lista que o tiver.
  const dados = new Set(), larg = Array.from({ length: n }, (_, i) => {
    const l = Array.isArray(op.larg) && op.larg[i] && typeof op.larg[i] === 'object' ? op.larg[i] : {};
    const casas = (Array.isArray(l.casas) ? l.casas : []).filter(c => TITULOS.includes(c) && !dados.has(c) && dados.add(c)), rs = inteiro(l.rs, 0, 20000) ? l.rs : undefined;
    return casas.length || rs !== undefined ? { ...(rs === undefined ? {} : { rs }), casas } : null;
  });
  return {
    criador: 2, saldo: inteiro(op.saldo, 100, 20000) ? op.saldo : T.saldo, volta: inteiro(op.volta, 0, 2000) ? op.volta : T.salario,
    alug: inteiro(op.alug, 0, 2) ? op.alug : 0, ritmo: inteiro(op.ritmo, 0, 2) ? op.ritmo : 1,
    ...dinheiros(op, tab),
    ...(larg.some(Boolean) ? { larg } : {}),
    ...(s.some(x => x !== 10) ? { sx: s, ...(a.some(Boolean) ? { alvo: a } : {}), puxa: Array.isArray(op.puxa) && op.puxa.some(x => PUXA.includes(x)) ? PUXA.filter(x => op.puxa.includes(x)) : PUXA.slice(0, 3) } : {}),
    mostra: op.mostra ? 1 : 0, revela: op.revela === undefined || op.revela ? 1 : 0,
  };
};
const dinheirosCertos = o => { const d = dinheiros(o, o.tab || 1); return ['parada', 'pote', 'fecha', 'casas'].every(k => o[k] === d[k]); };      // forma única: o que nova() não poria ali, não entra
// Como acaba e quando o aluguel sobe, à escolha da mesa, com ou sem modo criador.
const fimCerto = o => FINS.includes(o.fim) && (o.fim === 'falencia' ? inteiro(o.falidos, 1, MAX - 1) : o.falidos === undefined) && (o.fim === 'rodadas' ? inteiro(o.rodadas, 5, 200) : o.rodadas === undefined);
const altaCerta = o => o.alta === undefined || (o.alta === 0 || inteiro(o.alta, 2, 100)) && o.alta !== altaPadrao(o.regra);
const ajustesCertos = (o, n) => !o.criador ? ['saldo', 'volta', 'alug', 'ritmo', 'larg', 'sorte', 'sx', 'alvo', 'puxa', 'mostra', 'revela', 'parada', 'pote', 'fecha', 'casas'].every(k => o[k] === undefined)
  : dinheirosCertos(o) && (o.saldo === undefined || inteiro(o.saldo, 100, 20000)) && (o.volta === undefined || inteiro(o.volta, 0, 2000)) && [o.alug, o.ritmo].every(x => x === undefined || inteiro(x, 0, 2)) && [o.mostra, o.revela].every(x => x === undefined || x === 0 || x === 1)
    && (o.larg === undefined || lista(o.larg, n, l => l === null || !!l && (l.rs === undefined || inteiro(l.rs, 0, 20000)) && Array.isArray(l.casas) && l.casas.every(c => TITULOS.includes(c))))
    && !(o.sorte && o.sx) && (o.alvo === undefined || !!o.sx && lista(o.alvo, n, v => v === null || Array.isArray(v) && v.length > 0 && v.length <= N && v.every((c, k) => inteiro(c, 0, N - 1) && (!k || c > v[k - 1])))) && (o.sorte === undefined && o.sx === undefined ? o.puxa === undefined : (o.sx === undefined || lista(o.sx, n, x => inteiro(x, ...SX))) && (o.sorte === undefined || lista(o.sorte, n, x => inteiro(x, 0, 3))) && Array.isArray(o.puxa) && o.puxa.length > 0 && o.puxa.every(x => PUXA.includes(x)));
/* A sorte (modo criador), um número por lugar: 1,0 é a de sempre. S.op.sx guarda em décimos, de 5 a 50. Em todo sorteio, uma coisa boa pesa o número da sorte, uma ruim pesa 1 dividido por ele,
   e o resto pesa 1. Abaixo de 1,0, então, é o contrário. As contas são em inteiros, para dar igual em todos os aparelhos: 1, s e 1/s viram 10s, s² e 100.
   Onde a pessoa para. Boa: casa marcada para ela (alvo), enquanto não é de outra; cidade completa dela em que ainda dá para construir; a que falta, sem dono, numa cidade que ela já começou; e casa que dá dinheiro
   (na tabela 4, também o Feriado com alguma coisa no pote e a Partida).
   Ruim: casa marcada que já é de outra pessoa, IPVA, IPTU e blitz. Para quem não tem nenhuma marcada, valem as de puxa, e a que já é dela não conta.
   Dados iguais, que dão outra jogada, pesam a média entre 1 e o número; o terceiro igual, que manda ao Pátio, é ruim. A soma dos dados só desempata: a maior pesa mais (com sorte abaixo de 1,0, a menor), no máximo
   o bastante para nunca passar à frente de uma casa melhor. Preso no Pátio, os dados são os de sempre.
   Cartas: boa a que dá dinheiro ou leva a uma casa boa; ruim a que cobra, prende ou leva a uma casa ruim. Na largada: a chance de começar é proporcional ao número, e na regra rápida os imóveis sorteados tendem aos marcados e aos mais caros. */
const SX = [5, 50];
const sx = (S, i) => S.op.sx ? S.op.sx[i] : 10;
const pesa = (s, b) => b > 0 ? s * s : b < 0 ? 100 : 10 * s;
function sorteiaPeso(S, peso) { let r = sorteia(S, peso.reduce((v, p) => v + p, 0)), k = 0; while (r >= peso[k]) r -= peso[k++]; return k; }
const puxada = (S, c) => { const k = CASAS[c], p = S.op.puxa; return k.t === 'loja' ? p.includes('lojas') : k.t === 'empresa' ? p.includes('empresas') : c === BEIRA ? p.includes('beira') : k.t === 'bonus' && k.valor > 0 && p.includes('dinheiro'); };
const marcada = (S, i, c) => S.op.alvo && S.op.alvo[i] ? S.op.alvo[i].includes(c) : puxada(S, c);
function casaBoa(S, i, c) {
  const g = grupoDe(c), d = S.dono[c], t = CASAS[c].t;
  if (g && (d === i ? grupoTodo(S, c) && !g.some(k => S.hip[k]) && g.some(k => S.obra[k] < 5) : d < 0 && g.some(k => S.dono[k] === i))) return 1;
  if (marcada(S, i, c)) return !CASAS[c].preco || d < 0 ? 1 : d === i ? (S.op.alvo && S.op.alvo[i] ? 1 : 0) : S.hip[c] ? 0 : -1;
  return (t === 'bonus' && CASAS[c].valor > 0) || (t === 'descanso' && S.pote > 0) || (t === 'partida' && vezesParada(S) > 1) ? 1 : (t === 'imposto' && CASAS[c].valor > 0) || (t === 'blitz' && !soVisita(S, i)) ? -1 : 0;
}
function jogaDados(S, i) {
  const s = sx(S, i);
  if (S.preso[i] || (s === 10 && !S.op.sorte)) return [1 + sorteia(S, 6), 1 + sorteia(S, 6)];
  if (S.op.sorte) return dadosPorNivel(S, i);
  const peso = [], par = s > 10 ? [s + 10, 20] : [2 * s, s + 10];
  for (let x = 1; x <= 6; x++) for (let y = 1; y <= 6; y++) {
    const tres = x === y && S.duplas === 2, b = tres ? -1 : casaBoa(S, i, (S.pos[i] + x + y) % N), extra = x === y && !tres && !(tabela(S).uma && S.duplas);
    peso.push(pesa(s, b) * (5 * (s + 10) + (x + y - 7) * (s - 10)) * (extra ? par[0] : par[1]));
  }
  const k = sorteiaPeso(S, peso);
  return [1 + Math.floor(k / 6), 1 + k % 6];
}
// A próxima carta do monte. Com sorte, ela é escolhida por peso entre as que ainda não saíram e troca de lugar com a de cima: o monte continua com as mesmas cartas.
function cartaBoa(S, i, id) {
  const { t, v } = CARTAS[id], p = S.pos[i];
  if (t === 'ganha' || t === 'cada' || (t === 'vai' && v === 0)) return 1;
  if (t === 'paga' || t === 'paraCada' || (t === 'patio' && !soVisita(S, i)) || (t === 'obras' && TITULOS.some(c => S.dono[c] === i && S.obra[c]))) return -1;
  if (t === 'vai') return casaBoa(S, i, v);
  if (t === 'volta') return casaBoa(S, i, (p - v + N) % N);
  if (t === 'proxima') { let c = p; do c = (c + 1) % N; while (CASAS[c].t !== v); return casaBoa(S, i, c); }
  return 0;
}
function tiraCarta(S, i) {
  const s = sx(S, i);
  if (s !== 10) { const k = S.mi + sorteiaPeso(S, S.monte.slice(S.mi).map(id => pesa(s, cartaBoa(S, i, id)))); [S.monte[S.mi], S.monte[k]] = [S.monte[k], S.monte[S.mi]]; }
  return S.monte[S.mi++];
}
// O imóvel sorteado da largada rápida. livres = os que sobraram, já embaralhados.
function tiraImovel(S, i, livres) {
  const s = sx(S, i), [a, z] = PRECOS;
  if (s === 10) return livres.pop();
  return livres.splice(sorteiaPeso(S, livres.map(c => pesa(s, marcada(S, i, c) ? 1 : 0) * ((z - a) * (s + 10) + (2 * CASAS[c].preco - a - z) * (s - 10)))), 1)[0];
}
// As partidas começadas com a sorte em níveis (S.op.sorte, de 0 a 3) seguem como eram: às vezes a pessoa joga duas vezes por baixo e fica com a melhor.
const SORTE = [0, 30, 60, 100], NIVEL_SX = [10, 12, 13, 15];     // e quanto cada nível vale em número, se a mesma mesa jogar de novo
function dadosPorNivel(S, i) {
  const joga = () => [1 + sorteia(S, 6), 1 + sorteia(S, 6)];
  const gosto = ([x, y]) => {
    if (x === y && S.duplas === 2) return -1;
    const c = (S.pos[i] + x + y) % N;
    return !puxada(S, c) ? 0 : !CASAS[c].preco ? 2 : S.dono[c] < 0 ? 2 : S.dono[c] === i ? 0 : S.hip[c] ? 0 : -2;
  };
  let d = joga();
  const chance = SORTE[S.op.sorte[i] || 0];
  if (chance && sorteia(S, 100) < chance) { const o = joga(); if (gosto(o) > gosto(d)) d = o; }
  return d;
}

// o = {eq:[{nome, cor, peca, tipo, nivel (só da máquina, se for outro que o da mesa)}], semente, op:{regra, fim, minutos, falidos, rodadas, alta, nivel, juntos}, agora}
function nova(o) {
  const n = o.eq.length;
  if (!inteiro(n, MIN, MAX)) throw new Error('De 2 a 10 participantes.');
  const tab = o.tab || TAB, antes = o.op || {};                  // o.tab: só os testes escolhem a tabela
  poe(tab);
  // Jogar de novo com os ajustes de uma partida mais velha: os imóveis e as casas marcadas vêm pelo número de outro tabuleiro.
  const veio = antes.tab !== undefined && tem(T.tabelas, antes.tab) ? antes.tab : antes.criador === 1 || antes.criador === 2 ? 1 : tab;
  const op = {
    regra: o.op && o.op.regra === 'rapida' ? 'rapida' : 'classica',
    fim: FINS.includes(antes.fim) ? antes.fim : 'ultimo',
    minutos: o.op && inteiro(o.op.minutos, 5, 600) ? o.op.minutos : 60,
    nivel: o.op && inteiro(o.op.nivel, 0, 2) ? o.op.nivel : 1,
    juntos: !!(o.op && o.op.juntos), ...(tab > 1 ? { tab } : {}), ...(tab > 3 ? { pix: 1 } : {}),      // pix: quem deve a outra pessoa toca em Pagar
    ...(antes.fim === 'falencia' ? { falidos: inteiro(antes.falidos, 1, MAX - 1) ? antes.falidos : 1 } : antes.fim === 'rodadas' ? { rodadas: inteiro(antes.rodadas, 5, 200) ? antes.rodadas : 40 } : {}),
    ...((antes.alta === 0 || inteiro(antes.alta, 2, 100)) && antes.alta !== altaPadrao(antes.regra) ? { alta: antes.alta } : {}),
    ...(!antes.criador && (antes.rit === 0 || antes.rit === 2) ? { rit: antes.rit } : {}),                // o ritmo que a mesa escolheu, sem modo criador: 0 lento, 2 rápido. Só muda quanto cada aviso fica na tela
    ...(antes.criador ? ajustes(veio === tab ? antes : muda(antes, veio, tab), n, tab) : {}),             // sem ele, a partida é igual à de sempre, até na forma
  };
  poe(tab, op.casas);
  const zeros = () => Array(n).fill(0);
  const S = {
    f: 1, v: 1, semente: String(o.semente), rnd: semente(o.semente), op,
    eq: o.eq.map(e => ({ nome: String(e.nome), cor: e.cor, peca: e.peca, tipo: e.tipo === 'maquina' ? 'maquina' : 'gente', ...(e.tipo === 'maquina' && inteiro(e.nivel, 0, 2) && e.nivel !== op.nivel ? { nivel: e.nivel } : {}) })),
    saldo: Array(n).fill(op.saldo || T.saldo), pos: zeros(), preso: zeros(), passes: zeros(), vivo: Array(n).fill(true), saiu: [],
    dono: Array(N).fill(-1), obra: Array(N).fill(0), hip: Array(N).fill(0),
    monte: [], mi: 0, ini: 0, rod: 1, tn: 1, vez: 0, rep: false, duplas: 0, tk: 1, fase: 'rolar', dados: null, soma: 0,
    carta: null, dividas: [], dv: 0, nd: 0, cont: null, leilao: null, nl: 0, prop: [], np: 0,
    ev: [], evn: 0, jogado: 0, ag: Number.isFinite(o.agora) ? o.agora : 0, ultima: false, fim: null,
    est: { rec: zeros(), pag: zeros(), vol: zeros(), maior: null },
  };
  S.monte = embaralha(S, T.cartas.map(c => c[0]));
  S.ini = S.vez = op.sx ? sorteiaPeso(S, op.sx) : sorteia(S, n);
  if (op.larg) op.larg.forEach((l, i) => { if (!l) return; if (l.rs !== undefined) S.saldo[i] = l.rs; l.casas.forEach(c => { S.dono[c] = i; }); });
  if (op.regra === 'rapida') {
    const m = embaralha(S, TITULOS).filter(c => S.dono[c] < 0);
    // os que o modo criador já deu contam nos 2
    for (let k = 0; k < 2; k++) for (let i = 0; i < n && m.length; i++) { if (op.larg && op.larg[i] && op.larg[i].casas.length > k) continue; const c = tiraImovel(S, i, m); S.dono[c] = i; ev(S, { t: 'ganhou', q: i, c }); }
  }
  if (op.fim === 'falencia') S.faliram = 0;
  if (temPote(S)) S.pote = 0;
  if (tabela(S).visita) S.foi = zeros();                         // quem já foi mandado ao Pátio nesta partida
  if (premio(S)) S.feitas = GRUPOS.map(g => cidadeToda(S, g) ? 1 : 0);      // a que já larga completa não paga
  if (op.criador) ev(S, { t: 'modoCriador' });
  ev(S, { t: 'vez', q: S.vez, rod: 1 });
  return S;
}

/* ---------- o que acontece na mesa ---------- */

function ev(S, e) { S.ev.push({ ...e, n: ++S.evn }); if (S.ev.length > MAX_EV) S.ev.shift(); }
function decide(S, fase) { S.fase = fase; S.tk++; }
// Uma mexida do modo criador: vira acontecimento, como os outros, e fica no registro da partida (S.cria) mesmo depois de sair da lista curta.
const MAX_CRIA = 60, MAX_DINHEIRO = 10000;
function mexeu(S, e) { ev(S, e); S.cria = (S.cria || []).concat({ ...e, rod: S.rod, k: S.cn = (S.cn || 0) + 1 }).slice(-MAX_CRIA); }
function deve(S, de, para, valor, por, c) { S.dividas.push({ id: ++S.nd, de, para, valor, por, ...(c === undefined ? {} : { c }) }); }

function acerta(S, d) {
  S.dividas.splice(S.dividas.indexOf(d), 1);
  S.saldo[d.de] -= d.valor;
  if (d.para >= 0) S.saldo[d.para] += d.valor;
  else if (S.pote !== undefined && (d.por === 'imposto' || d.por === 'carta')) S.pote += d.valor;      // espera quem parar no Feriado
  if (d.por === 'aluguel') {
    S.est.pag[d.de] += d.valor; S.est.rec[d.para] += d.valor;
    if (!S.est.maior || d.valor > S.est.maior.v) S.est.maior = { v: d.valor, de: d.de, para: d.para, c: d.c };
  }
  ev(S, { t: 'paga', q: d.de, para: d.para, v: d.valor, por: d.por, ...(d.c === undefined ? {} : { c: d.c }) });
}
// Paga o que der para pagar, de qualquer pessoa: quem tem saldo não fica preso atrás de quem não tem. O que a pessoa paga com a mão espera o toque dela.
// Sobrando só dívida sem saldo, para em quem deve; sem dívida, a partida segue.
function segue(S) {
  for (const d of S.dividas) if (S.eq[d.de].piloto && esperaPessoa(S, d.de)) devolve(S.eq[d.de]);      // o piloto devolve o lugar, e a mesa espera a pessoa
  while (S.dividas.length) {
    if (S.fase === 'fim') return;
    const sozinha = S.dividas.find(x => cabe(S, x) && !naMao(S, x));
    if (sozinha) { acerta(S, sozinha); continue; }
    const toque = cobrada(S), d = toque || S.dividas[0], fase = toque ? 'cobranca' : 'divida';
    if (S.dv !== d.id || S.fase !== fase) {
      S.dv = d.id;
      decide(S, fase);
      ev(S, { t: fase, q: d.de, para: d.para, v: d.valor, ...(toque ? { por: d.por, ...(d.c === undefined ? {} : { c: d.c }) } : {}) });
    }
    return;
  }
  if (S.fase === 'fim') return;
  if (S.cont) { const n = S.cont.n; S.cont = null; if (S.vivo[S.vez]) return anda(S, n); }
  if (S.vivo[S.vez] && S.rep && !S.preso[S.vez]) { S.rep = false; return decide(S, 'rolar'); }
  proxima(S);
}

const devolve = e => { e.tipo = 'gente'; delete e.era; delete e.piloto; };
// A rodada em curso passa a ser a última: todos jogam o mesmo número de vezes, e vence o maior patrimônio.
function ultimaRodada(S) { if (!S.ultima) { S.ultima = true; ev(S, { t: 'ultima' }); } }
function proxima(S) {
  let i = S.vez, virou = false;
  const n = quantos(S);
  S.rep = false; S.duplas = 0; S.carta = null;
  do { i = (i + 1) % n; if (i === S.ini) virou = true; } while (!S.vivo[i]);
  if (virou) {
    if (S.ultima) return acaba(S, S.op.fim);
    const antes = multiplicador(S);
    S.rod++;
    if (S.op.fim === 'rodadas' && S.rod >= S.op.rodadas) ultimaRodada(S);
    if (multiplicador(S) > antes) ev(S, { t: 'alta', m: multiplicador(S) });
  }
  S.vez = i;
  S.tn++;
  for (const p of S.prop.filter(p => p.ate <= S.tn)) tiraProposta(S, p, 'venceu');
  ev(S, { t: 'vez', q: i, rod: S.rod });
  decide(S, 'rolar');
}

function acaba(S, motivo) {
  const ficam = S.vivo.map((x, q) => x ? { q, pat: patrimonio(S, q) } : null).filter(Boolean).sort((a, b) => b.pat - a.pat || a.q - b.q);
  const saiu = S.saiu.slice().reverse().map(q => ({ q, pat: 0 }));
  ficam.forEach((x, k) => { x.lugar = k && ficam[k - 1].pat === x.pat ? ficam[k - 1].lugar : k + 1; });
  saiu.forEach((x, k) => { x.lugar = ficam.length + k + 1; });
  S.fim = { motivo, placar: ficam.concat(saiu), venc: ficam.filter(x => x.lugar === 1).map(x => x.q) };
  S.leilao = null; S.prop = []; S.dividas = []; S.cont = null; S.carta = null;
  ev(S, { t: 'fim', motivo, venc: S.fim.venc });
  decide(S, 'fim');
}

// em = 1: parou na Partida, e recebeu por isso mais do que quem só passa.
function salario(S, i, parou) { const v = parou ? parada(S) : volta(S); S.saldo[i] += v; S.est.vol[i]++; ev(S, { t: 'salario', q: i, v, ...(parou && vezesParada(S) > 1 ? { em: 1 } : {}) }); }
// Quem acabou de completar uma cidade recebe do banco, uma vez por cidade em toda a partida. Vem logo depois do acontecimento que trouxe o imóvel, e antes de a mesa seguir: o dinheiro já ajuda numa dívida.
function completa(S) {
  if (!S.feitas) return;
  GRUPOS.forEach((g, k) => {
    if (S.feitas[k] || !cidadeToda(S, g)) return;
    const q = S.dono[g[0]], v = premio(S);
    S.feitas[k] = 1; S.saldo[q] += v; ev(S, { t: 'ganha', q, v, por: 'cidade', g: k });
  });
}

function anda(S, n) {
  const i = S.vez, de = S.pos[i], para = (de + n) % N;
  S.pos[i] = para;
  ev(S, { t: 'anda', q: i, de, para, k: n });
  if (de + n >= N) salario(S, i, para === 0);
  chega(S);
}
function salta(S, para) {                                        // a carta manda ir até lá, sempre para a frente
  const i = S.vez, de = S.pos[i];
  S.pos[i] = para;
  ev(S, { t: 'anda', q: i, de, para, k: (para - de + N) % N || N });
  if (para <= de) salario(S, i, para === 0);
  chega(S);
}
const soVisita = (S, i) => !!tabela(S).visita && !S.foi[i];      // a primeira vez que mandam a pessoa ao Pátio é só um aviso: ela não fica presa
function prende(S, i) {
  const de = S.pos[i], visita = soVisita(S, i);
  S.pos[i] = T.patio; S.preso[i] = visita ? 0 : 1; S.rep = false; S.duplas = 0;
  if (visita) { S.foi[i] = 1; ev(S, { t: 'visita', q: i, de, para: T.patio }); return; }
  ev(S, { t: 'preso', q: i, de, para: T.patio });
}

function chega(S) {
  const i = S.vez, c = S.pos[i], k = CASAS[c];
  if (k.preco) {
    const d = S.dono[c];
    if (d < 0) { ev(S, { t: 'vaga', q: i, c }); return decide(S, 'comprar'); }
    if (d !== i && S.hip[c]) ev(S, { t: 'semAluguel', q: i, c, para: d });
    else if (d !== i) deve(S, i, d, aluguel(S, c), 'aluguel', c);
    else if (k.t === 'cidade' && grupoTodo(S, c) && grupoDe(c).some(x => S.obra[x] < 5)) { ev(S, { t: 'obras', q: i, c }); return decide(S, 'obras'); }      // parou numa cidade toda sua: hora de construir
    return segue(S);
  }
  if (k.t === 'carta') {
    if (S.mi >= S.monte.length) { S.monte = embaralha(S, S.monte); S.mi = 0; }
    S.carta = tiraCarta(S, i);
    ev(S, { t: 'carta', q: i, id: S.carta });
    return decide(S, 'carta');
  }
  if (k.t === 'imposto' && k.valor) deve(S, i, -1, k.valor, 'imposto', c);
  // c diz qual das duas casas que dão dinheiro. Nas partidas do tabuleiro de 60, o acontecimento fica como era
  if (k.t === 'bonus' && k.valor) { S.saldo[i] += k.valor; ev(S, { t: 'ganha', q: i, v: k.valor, por: 'bonus', ...(tabela(S).tabuleiro ? { c } : {}) }); }
  if (k.t === 'descanso' && S.pote) { const v = S.pote; S.pote = 0; S.saldo[i] += v; ev(S, { t: 'ganha', q: i, v, por: 'feriado' }); }
  if (k.t === 'blitz') prende(S, i);
  segue(S);
}

function abreLeilao(S, c) {
  const dentro = S.vivo.map((x, i) => x && S.saldo[i] >= T.minimoLeilao ? i : -1).filter(i => i >= 0);
  if (!dentro.length) { ev(S, { t: 'semLance', c }); return segue(S); }
  S.leilao = { id: ++S.nl, casa: c, lance: 0, de: -1, dentro };
  ev(S, { t: 'leilao', c, id: S.nl });
  decide(S, 'leilao');
}
function bate(S) {
  const l = S.leilao;
  S.leilao = null;
  if (l.de >= 0) { S.saldo[l.de] -= l.lance; S.dono[l.casa] = l.de; ev(S, { t: 'arremata', q: l.de, c: l.casa, v: l.lance }); completa(S); }
  else ev(S, { t: 'semLance', c: l.casa });
  segue(S);
}
function confereLeilao(S) {
  const l = S.leilao;
  if (l && (!l.dentro.length || (l.de >= 0 && l.dentro.length === 1))) bate(S);
}

// i sai da partida. para = com quem fica tudo (-1: banco). porque = 1 se a pessoa quis sair.
function quebra(S, i, para, porque = 0) {
  const levou = [], faliu = !porque || devendo(S, i);              // quem só quis ir embora, sem dever, não conta como falência
  for (const c of TITULOS) if (S.dono[c] === i) {
    if (S.obra[c]) { S.saldo[i] += S.obra[c] * valorVenda(c); S.obra[c] = 0; }
    if (para >= 0) { S.dono[c] = para; levou.push(c); } else { S.dono[c] = -1; S.hip[c] = 0; }
  }
  const v = S.saldo[i];
  if (para >= 0) { S.saldo[para] += v; S.passes[para] += S.passes[i]; }
  S.saldo[i] = 0; S.passes[i] = 0; S.preso[i] = 0; S.vivo[i] = false; S.saiu.push(i);
  if (porque) S.eq[i].saiu = 1;
  S.dividas = S.dividas.filter(d => d.de !== i && d.para !== i);
  ev(S, { t: 'faliu', q: i, para, v: para >= 0 ? v : 0, cs: levou.length, ...(porque ? { quis: 1 } : {}) });
  for (const p of S.prop.filter(p => p.de === i || p.para === i)) tiraProposta(S, p, '');
  if (i === S.vez) { S.cont = null; S.rep = false; S.carta = null; }
  const l = S.leilao;
  if (l) {
    l.dentro = l.dentro.filter(x => x !== i);
    if (l.de === i) { l.de = -1; l.lance = 0; l.id = ++S.nl; }   // o maior lance saiu com a pessoa: recomeça do zero
  }
  if (vivos(S) < 2) return acaba(S, 'ultimo');
  if (!S.eq.some((e, k) => S.vivo[k] && (e.tipo === 'gente' || e.era === 'gente'))) return acaba(S, 'maquinas');
  if (S.op.fim === 'falencia' && faliu && ++S.faliram >= S.op.falidos) ultimaRodada(S);
  completa(S);                                                   // só se a partida continua: no fim, o prêmio não muda nada e atrasaria o resultado
  if (l) return confereLeilao(S);
  if (comConta(S) || i === S.vez) segue(S);
}

/* ---------- negociação ---------- */

const VAZIO = () => ({ c: [], r: 0, p: 0 });
function lado(x) {                                               // só deixa passar o que tem forma certa
  if (!x || typeof x !== 'object') return null;
  const c = x.c === undefined ? [] : x.c, r = x.r === undefined ? 0 : x.r, p = x.p === undefined ? 0 : x.p;
  if (!Array.isArray(c) || c.length > TITULOS.length || !c.every(k => inteiro(k, 0, N - 1) && CASAS[k].preco) || new Set(c).size !== c.length) return null;
  if (!inteiro(r, 0, 1e7) || !inteiro(p, 0, 99)) return null;
  return { c: c.slice().sort((a, b) => a - b), r, p };
}
const nada = l => !l.c.length && !l.r && !l.p;
const mesmoLado = (a, b) => a.r === b.r && a.p === b.p && a.c.join() === b.c.join();
// Contraproposta: a proposta nova leva em id a que ela responde, e uma jogada só tira a antiga e põe a nova.
function podeResponder(S, quem, a, da, quer) {
  const p = S.prop.find(x => x.id === a.id);
  if (!p) return 'Essa proposta não vale mais.';
  if (p.para !== quem || p.de !== a.para) return 'Essa proposta não é para você.';
  return mesmoLado(da, lado(p.quer)) && mesmoLado(quer, lado(p.da)) ? 'Mude alguma coisa antes de mandar.' : '';
}
// '' se a troca ainda é possível; senão, o motivo. paraFicar: a proposta de quem ainda vai tocar em Pagar não cai por isso; só não pode ser aceita antes.
function trocaVale(S, p, paraFicar) {
  if (!S.vivo[p.de] || !S.vivo[p.para]) return 'Uma das pessoas já saiu da partida.';
  for (const [l, i, j] of [[p.da, p.de, p.para], [p.quer, p.para, p.de]]) {
    const outro = l === p.da ? p.quer : p.da;
    for (const c of l.c) {
      if (S.dono[c] !== i) return `${CASAS[c].nome} mudou de dono.`;
      if (grupoComObra(S, c)) return `${CASAS[c].nome} está num grupo com obra.`;
    }
    if (l.p > S.passes[i]) return 'Falta a carta de liberação.';
    if (l.r > livre(S, i)) return `${S.eq[i].nome} não tem ${rs(l.r)} livres.`;
    if (devendo(S, i) && l.r > outro.r && !(paraFicar && S.fase === 'cobranca')) return `${S.eq[i].nome} precisa acertar uma dívida antes.`;
  }
  return '';
}
function tiraProposta(S, p, por) {
  S.prop = S.prop.filter(x => x !== p);
  if (por) ev(S, { t: 'propFim', id: p.id, de: p.de, para: p.para, por });
}

/* ---------- quem pode o quê ---------- */

const DA_VEZ = { rolar: 'rolar', pagar: 'rolar', passe: 'rolar', comprar: 'comprar', leiloar: 'comprar', ok: 'carta', seguir: 'obras' };
const DA_MESA = ['martelo', 'assumir', 'devolver'];

// valor > 0 dá, < 0 tira. No imóvel, de = quem é o dono agora (a tela pode estar atrasada) e para = -1 devolve ao banco.
function podeCriar(S, quem, a) {
  if (S.op.criador !== 1) return S.op.criador ? 'Os ajustes do modo criador travam quando a partida começa.' : 'O modo criador está desligado nesta partida.';
  if (quem !== criador(S)) return 'Só quem abriu a partida usa o modo criador.';
  if (!inteiro(a.para, a.t === 'daImovel' ? -1 : 0, quantos(S) - 1) || (a.para >= 0 && !S.vivo[a.para])) return 'Essa pessoa não está em jogo.';
  if (a.t === 'daDinheiro') {
    if (!inteiro(a.valor, -MAX_DINHEIRO, MAX_DINHEIRO) || !a.valor) return 'Escolha um valor.';
    const tem0 = livre(S, a.para);
    if (a.valor < 0 && -a.valor > tem0) return tem0 > 0 ? `${S.eq[a.para].nome} só tem ${rs(tem0)} livres.` : `${S.eq[a.para].nome} não tem dinheiro livre.`;
    return S.saldo[a.para] + a.valor > 1e7 ? 'Esse saldo já está no limite.' : '';
  }
  const c = a.casa;
  if (!inteiro(c, 0, N - 1) || !CASAS[c].preco) return 'Essa casa não tem dono.';
  if (a.de !== S.dono[c] || a.para === a.de) return 'Essa propriedade mudou de dono. Confira e toque de novo.';
  if (S.leilao && S.leilao.casa === c) return `${CASAS[c].nome} está em leilão. Espere o martelo.`;
  if (S.fase === 'comprar' && S.pos[S.vez] === c) return `${S.eq[S.vez].nome} está decidindo se compra. Espere um instante.`;
  return '';
}
function pode(S, quem, a, origem, ctx = {}) {
  if (!a || typeof a !== 'object' || typeof a.t !== 'string' || !tem(FAZ, a.t)) return 'Essa jogada não existe.';
  const t = a.t;
  if (S.fase === 'fim') return 'A partida já acabou.';
  if (DA_MESA.includes(t)) {
    const batendoJuntos = t === 'martelo' && origem === 'gente' && S.op.juntos;
    if (!batendoJuntos && (origem !== 'mesa' || quem !== -1)) return 'Essa jogada é da mesa.';
    if (t === 'martelo') return !S.leilao || a.id !== S.leilao.id || a.lance !== S.leilao.lance ? VELHA : '';
    if (!inteiro(a.alvo, 0, quantos(S) - 1) || !S.vivo[a.alvo]) return 'Esse lugar não está em jogo.';
    const e = S.eq[a.alvo];
    if (t === 'assumir') return e.tipo !== 'gente' && !(e.piloto && !a.mudo) ? 'Esse lugar já é da máquina.' : !(ctx.ausentes || []).includes(a.alvo) ? 'Essa pessoa está presente.' : a.mudo && esperaPessoa(S, a.alvo) ? 'Essa conta espera a pessoa.' : '';
    return e.era !== 'gente' ? 'Esse lugar não é de uma pessoa.' : !(ctx.presentes || []).includes(a.alvo) ? 'Essa pessoa não voltou.' : '';
  }
  if (origem !== 'gente' && origem !== 'maquina') return 'Origem desconhecida.';
  if (!inteiro(quem, 0, quantos(S) - 1)) return 'Esse lugar não existe.';
  if (S.eq[quem].tipo !== origem) return origem === 'gente' ? 'Agora quem joga por esse lugar é a máquina.' : 'Esse lugar é de uma pessoa.';
  if (t === 'daDinheiro' || t === 'daImovel') return podeCriar(S, quem, a);      // vale também para quem já faliu: continua sendo quem abriu a partida
  if (!S.vivo[quem]) return 'Você já saiu da partida.';

  if (tem(DA_VEZ, t)) {
    if (quem !== S.vez) return 'Não é a sua vez.';
    if (a.tk !== S.tk || S.fase !== DA_VEZ[t]) return VELHA;
    if (t === 'pagar') return !S.preso[quem] ? 'Você não está no Pátio.' : S.saldo[quem] < T.fianca ? `Falta dinheiro: a liberação custa ${rs(T.fianca)}.` : '';
    if (t === 'passe') return !S.preso[quem] ? 'Você não está no Pátio.' : S.passes[quem] < 1 ? 'Você não tem carta de liberação.' : '';
    if (t === 'comprar') return livre(S, quem) < CASAS[S.pos[quem]].preco ? 'Seu saldo não cobre o preço.' : '';
    return '';
  }
  if (t === 'falir') return S.fase !== 'divida' || S.dividas[0].de !== quem || a.tk !== S.tk ? VELHA : '';
  if (t === 'quitar') return !aPagar(S, quem).some(d => d.id === a.id) ? VELHA : '';      // o número da conta, que não se repete: o segundo toque não acha mais o que pagar
  if (t === 'desistir') return '';

  if (t === 'construir' || t === 'vender' || t === 'hipotecar' || t === 'resgatar') {
    const c = a.casa;
    if (!inteiro(c, 0, N - 1) || !CASAS[c].preco) return 'Essa casa não tem dono.';
    if (S.dono[c] !== quem) return 'Essa propriedade não é sua.';
    const g = grupoDe(c);
    if (t === 'construir') {
      if (!g) return 'Só dá para construir nas propriedades de cidade.';
      if (a.de !== S.obra[c]) return VELHA;
      if (!grupoTodo(S, c)) return `Falta completar o grupo ${T.grupos[CASAS[c].g].nome}.`;
      if (S.fase !== 'obras' || S.vez !== quem || CASAS[S.pos[quem]].g !== CASAS[c].g) return `Para construir, pare na sua vez numa das 3 propriedades de ${T.grupos[CASAS[c].g].nome}.`;
      if (g.some(k => S.hip[k])) return 'Tem hipoteca no grupo. Resgate antes de construir.';
      if (S.obra[c] >= 5) return 'Aqui já tem hotel.';
      if (S.obra[c] > Math.min(...g.map(k => S.obra[k]))) return 'A construção é por igual. Construa antes na que tem menos.';
      if (devendo(S, quem)) return 'Acerte a sua dívida antes de construir.';
      return livre(S, quem) < CASAS[c].casa ? `Falta dinheiro: a obra custa ${rs(CASAS[c].casa)}.` : '';
    }
    if (t === 'vender') {
      if (!g) return 'Só as propriedades de cidade têm obra.';
      if (a.de !== S.obra[c]) return VELHA;
      if (!S.obra[c]) return 'Não há obra para vender aqui.';
      return S.obra[c] < Math.max(...g.map(k => S.obra[k])) ? 'A venda é por igual. Venda antes na que tem mais.' : '';
    }
    if (t === 'hipotecar') {
      if (S.hip[c]) return 'Já está hipotecada.';
      return grupoComObra(S, c) ? 'Venda as obras do grupo antes de hipotecar.' : '';
    }
    if (!S.hip[c]) return 'Não está hipotecada.';
    if (devendo(S, quem)) return 'Acerte a sua dívida antes de resgatar.';
    return livre(S, quem) < valorResgate(c) ? `Falta dinheiro: o resgate custa ${rs(valorResgate(c))}.` : '';
  }

  if (t === 'lance' || t === 'sair') {
    const l = S.leilao;
    if (!l || a.id !== l.id) return 'Esse leilão já acabou.';
    if (!l.dentro.includes(quem)) return 'Você está fora deste leilão.';
    if (l.de === quem) return t === 'sair' ? 'O maior lance é seu. Não dá para sair agora.' : 'O maior lance já é seu.';
    if (t === 'sair') return '';
    if (!inteiro(a.valor, 1, 1e7)) return 'Lance sem valor.';
    const minimo = l.de < 0 ? T.minimoLeilao : l.lance + T.passoLeilao;
    if (a.valor < minimo) return l.de < 0 ? `O lance mínimo é ${rs(minimo)}.` : `${S.eq[l.de].nome} já deu ${rs(l.lance)}. Agora é de ${rs(minimo)} para cima.`;
    return a.valor > S.saldo[quem] ? 'Seu saldo não cobre esse lance.' : '';
  }

  if (t === 'propor') {
    if (!inteiro(a.para, 0, quantos(S) - 1) || a.para === quem || !S.vivo[a.para]) return 'Escolha outra pessoa da partida.';
    const da = lado(a.da), quer = lado(a.quer);
    if (!da || !quer) return 'Essa proposta está incompleta.';
    if (nada(da) || nada(quer)) return 'Ponha alguma coisa dos dois lados.';
    if (da.r && quer.r) return 'Ponha dinheiro só de um lado.';
    return (a.id === undefined ? '' : podeResponder(S, quem, a, da, quer)) || trocaVale(S, { de: quem, para: a.para, da, quer });
  }
  const p = S.prop.find(x => x.id === a.id);
  if (!p) return 'Essa proposta não vale mais.';
  if (t === 'retirar') return p.de !== quem ? 'Essa proposta não é sua.' : '';
  if (p.para !== quem) return 'Essa proposta não é para você.';
  return t === 'aceitar' ? trocaVale(S, p) : '';
}

const FAZ = {
  rolar(S, i, a, ctx) {
    const [x, y] = ctx.dados || jogaDados(S, i);
    S.dados = [x, y]; S.soma = x + y;
    ev(S, { t: 'dados', q: i, a: x, b: y });
    if (S.preso[i]) {
      S.rep = false;
      if (x === y) { S.preso[i] = 0; ev(S, { t: 'solto', q: i, como: 'iguais' }); return anda(S, S.soma); }
      if (S.preso[i] >= 3) {
        S.preso[i] = 0; ev(S, { t: 'solto', q: i, como: 'terceira' });
        deve(S, i, -1, T.fianca, 'fianca'); S.cont = { t: 'anda', n: S.soma };
        return segue(S);
      }
      S.preso[i]++; ev(S, { t: 'segue', q: i });
      return segue(S);
    }
    if (x === y) {
      if (++S.duplas === 3) { prende(S, i); return segue(S); }
      S.rep = !tabela(S).uma || S.duplas === 1;                  // nas partidas de agora, dados iguais dão uma jogada extra só
    } else S.rep = false;
    anda(S, S.soma);
  },
  pagar(S, i) { S.saldo[i] -= T.fianca; S.preso[i] = 0; ev(S, { t: 'paga', q: i, para: -1, v: T.fianca, por: 'fianca' }); ev(S, { t: 'solto', q: i, como: 'pagou' }); decide(S, 'rolar'); },
  passe(S, i) { S.passes[i]--; S.preso[i] = 0; ev(S, { t: 'solto', q: i, como: 'carta' }); decide(S, 'rolar'); },
  comprar(S, i) { const c = S.pos[i]; S.saldo[i] -= CASAS[c].preco; S.dono[c] = i; ev(S, { t: 'compra', q: i, c, v: CASAS[c].preco }); completa(S); segue(S); },
  leiloar(S, i) { abreLeilao(S, S.pos[i]); },
  ok(S, i) {
    const k = CARTAS[S.carta];
    S.carta = null;
    const outros = []; for (let d = 1; d < quantos(S); d++) { const j = (i + d) % quantos(S); if (S.vivo[j]) outros.push(j); }
    if (k.t === 'ganha') { S.saldo[i] += k.v; ev(S, { t: 'ganha', q: i, v: k.v, por: 'carta' }); }
    else if (k.t === 'paga') deve(S, i, -1, k.v, 'carta');
    else if (k.t === 'cada') outros.forEach(j => deve(S, j, i, k.v, 'carta'));
    else if (k.t === 'paraCada') outros.forEach(j => deve(S, i, j, k.v, 'carta'));
    else if (k.t === 'obras') { const v = custoObras(S, i, k); if (v) deve(S, i, -1, v, 'carta'); else ev(S, { t: 'semObra', q: i }); }
    else if (k.t === 'passe') { S.passes[i]++; ev(S, { t: 'passe', q: i }); }
    else if (k.t === 'patio') prende(S, i);
    else if (k.t === 'vai') return salta(S, k.v);
    else if (k.t === 'proxima') return salta(S, proximaDe(S.pos[i], k.v));
    else if (k.t === 'volta') { const de = S.pos[i], para = (de - k.v + N) % N; S.pos[i] = para; ev(S, { t: 'anda', q: i, de, para, k: -k.v }); return chega(S); }
    segue(S);
  },
  construir(S, i, a) { S.saldo[i] -= CASAS[a.casa].casa; S.obra[a.casa]++; ev(S, { t: 'constroi', q: i, c: a.casa, nv: S.obra[a.casa], v: CASAS[a.casa].casa }); if (grupoDe(a.casa).every(c => S.obra[c] === 5)) segue(S); },
  seguir(S) { segue(S); },
  vender(S, i, a) { S.obra[a.casa]--; S.saldo[i] += valorVenda(a.casa); ev(S, { t: 'desfaz', q: i, c: a.casa, nv: S.obra[a.casa], v: valorVenda(a.casa) }); if (comConta(S)) segue(S); },
  hipotecar(S, i, a) { S.hip[a.casa] = 1; S.saldo[i] += valorHipoteca(a.casa); ev(S, { t: 'hipoteca', q: i, c: a.casa, v: valorHipoteca(a.casa) }); if (comConta(S)) segue(S); },
  resgatar(S, i, a) { S.hip[a.casa] = 0; S.saldo[i] -= valorResgate(a.casa); ev(S, { t: 'resgata', q: i, c: a.casa, v: valorResgate(a.casa) }); },
  lance(S, i, a) { S.leilao.lance = a.valor; S.leilao.de = i; ev(S, { t: 'lance', q: i, v: a.valor, c: S.leilao.casa }); confereLeilao(S); },
  sair(S, i) { S.leilao.dentro = S.leilao.dentro.filter(x => x !== i); ev(S, { t: 'saiLeilao', q: i }); confereLeilao(S); },
  martelo(S) { bate(S); },
  propor(S, i, a) {
    const velha = S.prop.find(p => p.de === i), r = a.id === undefined ? null : S.prop.find(p => p.id === a.id);      // r: a que esta responde
    if (velha) tiraProposta(S, velha, '');
    if (r) tiraProposta(S, r, '');
    const p = { id: ++S.np, de: i, para: a.para, da: lado(a.da), quer: lado(a.quer), ate: S.tn + VOLTAS_PROPOSTA * vivos(S) };
    if (r) { p.era = { da: r.da, quer: r.quer }; if (r.maq || S.eq[i].tipo === 'maquina') p.maq = 1; }      // era: a oferta de antes, para a tela dizer o que mudou. maq: a máquina já respondeu uma vez nesta conversa
    S.prop.push(p);
    ev(S, { t: 'propoe', id: p.id, de: i, para: a.para, ...(r ? { contra: 1 } : {}) });
  },
  aceitar(S, i, a) {
    const p = S.prop.find(x => x.id === a.id);
    for (const [l, x, y] of [[p.da, p.de, p.para], [p.quer, p.para, p.de]]) {
      for (const c of l.c) S.dono[c] = y;
      S.saldo[x] -= l.r; S.saldo[y] += l.r;
      S.passes[x] -= l.p; S.passes[y] += l.p;
    }
    S.prop = S.prop.filter(x => x !== p);
    ev(S, { t: 'troca', de: p.de, para: p.para, da: p.da, quer: p.quer });
    completa(S);
    if (comConta(S)) segue(S);
  },
  recusar(S, i, a) { tiraProposta(S, S.prop.find(x => x.id === a.id), 'recusou'); },
  retirar(S, i, a) { tiraProposta(S, S.prop.find(x => x.id === a.id), 'retirou'); },
  quitar(S, i) { for (const d of aPagar(S, i)) acerta(S, d); segue(S); },
  falir(S, i) { quebra(S, i, S.dividas[0].para); },
  desistir(S, i) { const d = S.dividas.find(x => x.de === i); quebra(S, i, d ? d.para : -1, 1); },
  daDinheiro(S, i, a) {
    S.saldo[a.para] += a.valor;
    mexeu(S, { t: 'criaRs', q: i, para: a.para, v: Math.abs(a.valor), tira: a.valor < 0 ? 1 : 0 });
    if (comConta(S)) segue(S);
  },
  // A cidade só tem obra com as três na mesma mão: mudou o dono de uma, as obras das três voltam ao banco pelo preço de venda.
  daImovel(S, i, a) {
    const c = a.casa, de = S.dono[c];
    let v = 0;
    if (de >= 0) for (const k of grupoDe(c) || []) { v += S.obra[k] * valorVenda(k); S.obra[k] = 0; }
    if (v) S.saldo[de] += v;
    S.dono[c] = a.para;
    if (a.para < 0) S.hip[c] = 0;
    mexeu(S, { t: 'criaCasa', q: i, c, de, para: a.para, v });
    completa(S);
    if (comConta(S) || (S.fase === 'obras' && !grupoTodo(S, S.pos[S.vez]))) segue(S);
  },
  assumir(S, _, a) { const e = S.eq[a.alvo]; e.tipo = 'maquina'; e.era = 'gente'; if (a.mudo) e.piloto = 1; else delete e.piloto; ev(S, { t: 'assume', q: a.alvo, mudo: a.mudo ? 1 : 0 }); if (S.fase === 'cobranca') segue(S); },      // alguém tocou em seguir sem a pessoa: a máquina joga e paga no lugar dela
  devolver(S, _, a) { devolve(S.eq[a.alvo]); ev(S, { t: 'volta', q: a.alvo }); },
};
const custoObras = (S, i, k) => TITULOS.reduce((v, c) => S.dono[c] !== i || !S.obra[c] ? v : v + (S.obra[c] === 5 ? k.v[1] : S.obra[c] * k.v[0]), 0);
function proximaDe(pos, tipo) { for (let d = 1; d <= N; d++) if (CASAS[(pos + d) % N].t === tipo) return (pos + d) % N; return pos; }

// A porta única. ctx = {agora, ausentes, presentes, dados (só nos testes)}
function tenta(S, quem, a, origem, ctx = {}) {
  usa(S);
  const erro = pode(S, quem, a, origem, ctx);
  if (erro) return { S, erro };
  const X = JSON.parse(JSON.stringify(S));
  X.v++;
  if (Number.isFinite(ctx.agora)) {
    X.jogado += Math.max(0, Math.min(PARADO, ctx.agora - X.ag));
    X.ag = ctx.agora;
    if (X.op.fim === 'tempo' && !X.ultima && X.jogado >= X.op.minutos * 60000) { X.ultima = true; ev(X, { t: 'ultima' }); }
  }
  FAZ[a.t](X, quem, a, ctx);
  if (X.fase !== 'fim') for (const p of X.prop.slice()) if (trocaVale(X, p, true)) tiraProposta(X, p, 'caiu');
  return { S: X, erro: '' };
}

// Volta para um estado anterior (só no aparelho compartilhado). Os números que só crescem continuam crescendo, para nada antigo voltar a valer.
function desfaz(S, antigo) {
  const X = JSON.parse(JSON.stringify(antigo));
  X.v = S.v + 1; X.tk = S.tk + 1; X.evn = S.evn; X.nl = Math.max(S.nl, X.nl); X.np = Math.max(S.np, X.np); X.nd = Math.max(S.nd, X.nd); X.ag = S.ag;
  if (X.cn !== undefined) X.cn = S.cn;
  ev(X, { t: 'desfez' });
  return X;
}

/* ---------- conferência de um estado que veio de fora (rede ou aparelho) ---------- */

// Um acontecimento só entra se os campos que a tela usa tiverem a forma certa: lugares, casas, valores e os dois lados da troca.
const andou = e => e.t === 'anda' || e.t === 'preso' || e.t === 'visita';      // nestes, de e para são casas, e não pessoas
const evento = n => e => {
  const q = x => x === undefined || inteiro(x, -1, n - 1), c = x => x === undefined || inteiro(x, 0, N - 1), v = x => x === undefined || inteiro(x, 0, 1e9);
  if (!q(e.q) || !q(e.para) && !andou(e) || !q(e.de) && !andou(e) || !c(e.c) || !v(e.v)) return false;
  if (andou(e) && !(inteiro(e.de, 0, N - 1) && inteiro(e.para, 0, N - 1) && inteiro(e.q, 0, n - 1))) return false;
  if (e.t === 'anda' && !inteiro(e.k, -N, N)) return false;
  if (e.t === 'dados' && !(inteiro(e.a, 1, 6) && inteiro(e.b, 1, 6))) return false;
  if (e.t === 'troca' && ![e.da, e.quer].every(l => lado(l) && Array.isArray(l.c) && inteiro(l.r, 0, 1e7) && inteiro(l.p, 0, 99))) return false;
  if (e.t === 'fim' && !(Array.isArray(e.venc) && e.venc.every(x => inteiro(x, 0, n - 1)))) return false;
  if (['compra', 'arremata', 'vaga', 'leilao', 'semLance', 'semAluguel', 'obras', 'constroi', 'desfaz', 'hipoteca', 'resgata', 'ganhou', 'criaCasa'].includes(e.t) && e.c === undefined) return false;
  if (e.em !== undefined && !(e.t === 'salario' && e.em === 1)) return false;
  if (e.contra !== undefined && !(e.t === 'propoe' && e.contra === 1)) return false;
  if (e.t === 'ganha' && (e.por === 'cidade' ? !inteiro(e.g, 0, GRUPOS.length - 1) || !inteiro(e.q, 0, n - 1) : e.g !== undefined)) return false;
  return !(['paga', 'cobranca'].includes(e.t) && ['imposto', 'aluguel'].includes(e.por) && e.c === undefined);
};
// Confere com o tabuleiro da própria mesa, e deixa em uso o que estava: uma mesa que chega pela rede não mexe na que está na tela.
function valido(S) {
  const estava = [emUso, comValor];
  try { return !!(S && S.op) && tabelaCerta(S.op.tab) && (S.op.casas === undefined || !!S.op.casas && S.op.casas === casasCertas(S.op.casas, S.op.tab || 1)) && (usa(S), formaCerta(S)); } catch { return false; } finally { poe(...estava); }
}
const tabelaCerta = t => t === undefined || (Number.isInteger(t) && t > 1 && tem(T.tabelas, t));
function formaCerta(S) {
  try {
    if (!S || typeof S !== 'object' || S.f !== 1 || !inteiro(S.v, 1, 1e9) || !Array.isArray(S.eq) || !inteiro(S.eq.length, MIN, MAX)) return false;
    const n = S.eq.length;
    const lugar = i => inteiro(i, 0, n - 1);
    if (!S.eq.every(e => e && typeof e.nome === 'string' && e.nome.length <= 40 && (e.tipo === 'gente' || e.tipo === 'maquina') && inteiro(e.cor, 0, PECAS - 1) && inteiro(e.peca, 0, PECAS - 1) && (e.nivel === undefined || inteiro(e.nivel, 0, 2)))) return false;
    if (!S.op || !['classica', 'rapida'].includes(S.op.regra) || !fimCerto(S.op) || !altaCerta(S.op) || !inteiro(S.op.minutos, 5, 600) || !inteiro(S.op.nivel, 0, 2)) return false;
    if (![undefined, 0, 2].includes(S.op.rit) || ![undefined, 1].includes(S.op.pix) || ![undefined, 1, 2].includes(S.op.criador) || !tabelaCerta(S.op.tab) || !ajustesCertos(S.op, n)) return false;
    if (S.cria !== undefined && !(S.op.criador === 1 && Array.isArray(S.cria) && S.cria.length <= MAX_CRIA && inteiro(S.cn, 0, 1e9) && S.cria.every(e => e && ['criaRs', 'criaCasa'].includes(e.t) && lugar(e.q) && inteiro(e.rod, 1, 1e6) && inteiro(e.k, 1, 1e9) && inteiro(e.para, e.t === 'criaRs' ? 0 : -1, n - 1) && inteiro(e.v, 0, 1e9) && evento(n)(e)))) return false;
    if (!lista(S.saldo, n, x => inteiro(x, 0, 1e9)) || !lista(S.pos, n, x => inteiro(x, 0, N - 1)) || !lista(S.preso, n, x => inteiro(x, 0, 3)) || !lista(S.passes, n, x => inteiro(x, 0, 999)) || !lista(S.vivo, n, x => typeof x === 'boolean')) return false;
    if (!lista(S.dono, N, x => inteiro(x, -1, n - 1)) || !lista(S.obra, N, x => inteiro(x, 0, 5)) || !lista(S.hip, N, x => x === 0 || x === 1)) return false;
    if (!CASAS.every((c, i) => (c.preco || S.dono[i] === -1) && (c.t === 'cidade' || !S.obra[i]) && (S.dono[i] < 0 ? !S.hip[i] && !S.obra[i] : S.vivo[S.dono[i]]))) return false;
    if (!GRUPOS.every(g => { const o = g.map(c => S.obra[c]), m = Math.max(...o); return !m || (m - Math.min(...o) < 2 && g.every(c => S.dono[c] === S.dono[g[0]] && !S.hip[c])); })) return false;
    if (S.op.fim === 'falencia' ? !inteiro(S.faliram, 0, MAX) : S.faliram !== undefined) return false;
    if (temPote(S) ? !inteiro(S.pote, 0, 1e9) : S.pote !== undefined) return false;
    if (premio(S) ? !lista(S.feitas, GRUPOS.length, x => x === 0 || x === 1) || (S.fase !== 'fim' && GRUPOS.some((g, k) => !S.feitas[k] && cidadeToda(S, g))) : S.feitas !== undefined) return false;      // cidade completa já foi paga
    if (!S.preso.every((x, i) => !x || (S.vivo[i] && S.pos[i] === T.patio))) return false;
    if (tabela(S).visita ? !lista(S.foi, n, x => x === 0 || x === 1) || S.preso.some((x, i) => x && !S.foi[i]) : S.foi !== undefined) return false;
    if (![S.nl, S.np, S.nd, S.dv].every(x => inteiro(x, 0, 1e9)) || ![0, 1, 2].includes(S.duplas) || typeof S.rep !== 'boolean' || typeof S.ultima !== 'boolean' || !inteiro(S.soma, 0, 12)) return false;
    if (S.fase !== 'fim' && (vivos(S) < 2 || (!S.vivo[S.vez] && !['leilao', 'divida', 'cobranca'].includes(S.fase)))) return false;      // no leilão e na dívida dos outros, quem está na vez pode ter saído
    if (S.fase === 'obras' && CASAS[S.pos[S.vez]].t !== 'cidade') return false;
    if (S.fase === 'comprar' && (!CASAS[S.pos[S.vez]].preco || S.dono[S.pos[S.vez]] !== -1)) return false;
    if (!Array.isArray(S.saiu) || !S.saiu.every(lugar) || !Array.isArray(S.monte) || !S.monte.every(x => tem(CARTAS, x)) || !S.monte.length || !inteiro(S.mi, 0, S.monte.length)) return false;
    if (!lugar(S.ini) || !lugar(S.vez) || !inteiro(S.rod, 1, 1e6) || !inteiro(S.tn, 1, 1e8) || !inteiro(S.tk, 1, 1e9) || !inteiro(S.rnd, 0, 4294967295)) return false;
    if (!['rolar', 'comprar', 'leilao', 'carta', 'obras', 'divida', 'cobranca', 'fim'].includes(S.fase)) return false;
    if (S.carta !== null && !tem(CARTAS, S.carta)) return false;
    if (S.fase === 'carta' && !S.carta) return false;
    if (S.dados !== null && !lista(S.dados, 2, x => inteiro(x, 1, 6))) return false;
    if (!Array.isArray(S.dividas) || !S.dividas.every(d => d && lugar(d.de) && inteiro(d.para, -1, n - 1) && inteiro(d.valor, 0, 1e9))) return false;
    if (S.fase === 'divida' && !S.dividas.length) return false;
    if (S.fase === 'cobranca' && !cobrada(S)) return false;
    if (S.cont !== null && !(S.cont && inteiro(S.cont.n, 2, 12))) return false;
    if ((S.fase === 'leilao') !== !!S.leilao) return false;
    if (S.leilao && !(inteiro(S.leilao.casa, 0, N - 1) && CASAS[S.leilao.casa].preco && S.dono[S.leilao.casa] === -1 && inteiro(S.leilao.lance, 0, 1e9) && inteiro(S.leilao.de, -1, n - 1) && inteiro(S.leilao.id, 1, 1e9) && Array.isArray(S.leilao.dentro) && S.leilao.dentro.every(lugar) && (S.leilao.de < 0 || (S.leilao.dentro.includes(S.leilao.de) && S.leilao.lance <= S.saldo[S.leilao.de])))) return false;
    if (!Array.isArray(S.prop) || S.prop.length > MAX || !S.prop.every(p => p && inteiro(p.id, 1, 1e9) && lugar(p.de) && lugar(p.para) && inteiro(p.ate, 0, 1e9) && (p.maq === undefined || p.maq === 1 && p.era !== undefined) && (p.era === undefined || p.era && typeof p.era === 'object') && [p.da, p.quer, ...(p.era ? [p.era.da, p.era.quer] : [])].every(l => lado(l) && Array.isArray(l.c) && inteiro(l.r, 0, 1e7) && inteiro(l.p, 0, 99)))) return false;
    if (!Array.isArray(S.ev) || S.ev.length > MAX_EV || !S.ev.every(e => e && inteiro(e.n, 1, 1e9) && typeof e.t === 'string') || !inteiro(S.evn, 0, 1e9)) return false;
    if (!S.est || !lista(S.est.rec, n, x => inteiro(x, 0, 1e9)) || !lista(S.est.pag, n, x => inteiro(x, 0, 1e9)) || !lista(S.est.vol, n, x => inteiro(x, 0, 1e6))) return false;
    const e = S.est.maior; if (e !== null && !(e && inteiro(e.v, 0, 1e9) && lugar(e.de) && lugar(e.para) && inteiro(e.c, 0, N - 1))) return false;
    if (!S.ev.every(evento(n))) return false;
    if (!Number.isFinite(S.jogado) || !Number.isFinite(S.ag)) return false;
    if ((S.fase === 'fim') !== !!S.fim) return false;
    if (S.fim && !(Array.isArray(S.fim.placar) && S.fim.placar.length === n && S.fim.placar.every(x => x && lugar(x.q) && inteiro(x.lugar, 1, n) && inteiro(x.pat, 0, 1e9)) && Array.isArray(S.fim.venc) && S.fim.venc.every(lugar))) return false;
    return true;
  } catch { return false; }
}

// As funções públicas que recebem a mesa põem antes o tabuleiro dela em uso.
const com = o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, (S, ...a) => { usa(S); return f(S, ...a); }]));
const Motor = {
  TEMA: T, CASAS, get N() { return N; }, MIN, MAX, PECAS, VELHA, GRUPOS, LOJAS, TITULOS, CARTAS, DA_VEZ, ACOES: Object.keys(FAZ).filter(t => !DA_MESA.includes(t)),
  rs, semente, passo, nova, tenta, desfaz, valido, grupoDe, valorHipoteca, valorResgate, valorVenda, tabela, usa, veste, passa, numero: c => numero(CASAS[c], c), PUXA, TAB, lado, nada, VAZIO,
  FINS, altaPadrao, casasCertas: v => casasCertas(v, TAB), casasDoBanco: () => tabuleiro(TAB).casas.map((c, i) => ({ k: numero(c, i), t: c.t, nome: c.nome, valor: c.valor })).filter(daDinheiro),      // das partidas novas, com os valores de sempre
  ...com({ pode, vivos, grupoTodo, grupoComObra, lojasDe, livre, multiplicador, aluguel, patrimonio, alcance, devendo, devedor, aPagar, criador, esperado, alugueis, alugueisLojas, vezesEmpresa, volta, parada, temPote, premio, altaDe, jogaDados, tiraCarta, restante, trocaVale, custoObras }),
};
poe(1);
if (typeof module !== 'undefined' && module.exports) module.exports = Motor; else raiz.Motor = Motor;
})(typeof window !== 'undefined' ? window : globalThis);
