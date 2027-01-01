// Regras do Perfil da Virada. Tudo aqui é puro: estado + ação -> estado novo, sem tela, sem relógio, sem rede.
// O mesmo arquivo roda no celular e nas simulações do Node.
//
// A trava de vez mora em pode(): toda ação chega com o assento de quem age e a origem ('gente' ou 'maquina'),
// e só passa se aquele assento é o dono daquela ação nesta fase E se a origem bate com o tipo do assento.
(function (raiz) {
'use strict';

const TAMANHOS = { curta: 50, normal: 80, longa: 120 };
const CATEGORIAS = ['pessoa', 'lugar', 'coisa', 'ano', 'digital'];
const NUMEROS = 20;
const DICAS = 18;
const MIN_PARTICIPANTES = 2;
const MAX_PARTICIPANTES = 10;                                  // o número mora só aqui: telas, rede, máquinas e peões contam por ele
const TOTAL_FICHAS = 5;
const MAX_TEXTO = 60;
const MIN_CARTAS = 15;
const MAX_BONUS = 5;
const ACOES = ['sortear', 'numero', 'ficha', 'palpite', 'passar', 'julgar', 'escolher', 'ok', 'seguir', 'desistir'];

/* ---------- sorteio com semente ---------- */

function sorteador(texto) {
  texto = String(texto);
  let h = 1779033703 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353);
    h = h << 13 | h >>> 19;
  }
  h = Math.imul(h ^ h >>> 16, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  let a = (h ^ h >>> 16) >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function embaralha(lista, rnd) {
  const v = lista.slice();
  for (let i = v.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [v[i], v[j]] = [v[j], v[i]];
  }
  return v;
}

/* ---------- preparo da partida ---------- */

// Uma casa "?" em cada bloco de 9, nunca na largada nem na chegada.
function sorteiaInterrogacoes(casas, rnd) {
  const lista = [];
  for (let inicio = 1; inicio + 8 < casas; inicio += 9) {
    lista.push(inicio + 1 + Math.floor(rnd() * 7));
  }
  return lista;
}

// Mistura as cartas da virada (1 a cada 4) no meio das outras, enquanto houver das duas.
function intercala(outras, virada, rnd) {
  const saida = [];
  let i = 0;
  let j = 0;
  while (i < outras.length || j < virada.length) {
    if (i >= outras.length) { saida.push(...virada.slice(j)); break; }
    if (j >= virada.length) { saida.push(...outras.slice(i)); break; }
    const grupo = outras.slice(i, i + 3);
    i += 3;
    grupo.splice(Math.floor(rnd() * (grupo.length + 1)), 0, virada[j++]);
    saida.push(...grupo);
  }
  return saida;
}

// Quais cartas entram com estas opções. Desligar "Cartas da virada" tira essas cartas do baralho.
function cartasDoJogo(ctx, cats, virada) {
  return Object.values(ctx.cartas).filter(c => cats.includes(c.cat) && (virada || !c.v)).map(c => c.id);
}

function montaMonte(ctx, ids, virada, vistas, rnd) {
  const ordemVista = new Map(vistas.map((id, i) => [id, i]));
  const sorteadas = embaralha(ids, rnd);
  const novas = sorteadas.filter(id => !ordemVista.has(id));
  // as que já saíram neste aparelho vão para o fim, da vista há mais tempo para a mais recente
  const velhas = sorteadas.filter(id => ordemVista.has(id)).sort((a, b) => ordemVista.get(a) - ordemVista.get(b));
  if (!virada) return afasta(ctx, novas).concat(velhas);
  const daVirada = id => !!ctx.cartas[id].v;
  return afasta(ctx, intercala(novas.filter(id => !daVirada(id)), novas.filter(daVirada), rnd)).concat(velhas);
}

// Cartas que se ajudam (campo lg: uma dica de uma cita a resposta da outra) não saem na mesma partida: a segunda troca de lugar
// com outra do mesmo tipo (da virada ou não), mais adiante. LONGE cobre a partida mais comprida que se espera (10 na longa: até umas 62 cartas).
const LONGE = 72;
function afasta(ctx, monte) {
  const m = monte.slice();
  const briga = (id, i) => { for (let j = Math.max(0, i - LONGE); j < i; j++) if ((ctx.cartas[id].lg || []).includes(m[j])) return true; return false; };
  for (let i = 1; i < Math.min(m.length, 2 * LONGE); i++) {
    if (!briga(m[i], i)) continue;
    const v = !!ctx.cartas[m[i]].v;
    for (let k = m.length - 1; k > i; k--) {
      if (!!ctx.cartas[m[k]].v !== v || briga(m[k], i)) continue;
      [m[i], m[k]] = [m[k], m[i]];
      break;
    }
  }
  return m;
}

// opcoes: {eq:[{nome,cor,tipo}], oral, tamanho | casas, semente, nivel, cats, virada, vistas, med, anf}
function nova(opcoes, ctx) {
  const n = opcoes.eq.length;
  if (n < MIN_PARTICIPANTES || n > MAX_PARTICIPANTES) throw new Error(`participantes: de ${MIN_PARTICIPANTES} a ${MAX_PARTICIPANTES}`);
  const eq = opcoes.eq.map(e => ({ nome: String(e.nome), cor: e.cor, tipo: e.tipo === 'maquina' ? 'maquina' : 'gente' }));
  const oral = !!opcoes.oral;
  if (oral && eq.some(e => e.tipo !== 'gente')) throw new Error('num celular só, todos são gente');
  const casas = opcoes.casas || TAMANHOS[opcoes.tamanho] || TAMANHOS.normal;
  const semente = String(opcoes.semente || '');
  if (!semente) throw new Error('falta a semente');
  const cats = (opcoes.cats || CATEGORIAS).filter(c => CATEGORIAS.includes(c));
  const virada = opcoes.virada !== false;
  const ids = cartasDoJogo(ctx, cats, virada);
  if (ids.length < MIN_CARTAS) throw new Error('poucas cartas');
  const rnd = sorteador(semente + '|mesa');
  const med = Number.isInteger(opcoes.med) ? ((opcoes.med % n) + n) % n : Math.floor(rnd() * n);
  const S = {
    v: 1, oral, casas, interroga: sorteiaInterrogacoes(casas, rnd), semente,
    nivel: [0, 1, 2].includes(opcoes.nivel) ? opcoes.nivel : 1,
    anf: Number.isInteger(opcoes.anf) ? opcoes.anf : -1,        // assento do anfitrião (só em rede)
    eq, pos: Array(n).fill(0), fichas: Array(n).fill(0),
    monte: montaMonte(ctx, ids, virada, opcoes.vistas || [], rnd), mi: 0, usadasMonte: [], embaralhos: 0,
    sorteadas: 0,                                               // quantas cartas já saíram (entra na semente de cada carta)
    rod: 1, med, vez: 0, fase: 'sorteio',
    carta: null, evento: null, palpite: null, fichaDe: -1, res: null, bonus: null, fim: null, ant: null, hist: [],
  };
  S.vez = depoisDe(S, med);
  return S;
}

/* ---------- consultas ---------- */

// próximo assento à esquerda, pulando o mediador
function depoisDe(S, assento) {
  const n = S.eq.length;
  let i = (assento + 1) % n;
  if (i === S.med) i = (i + 1) % n;
  return i;
}
const fichasLivres = S => TOTAL_FICHAS - S.fichas.reduce((a, b) => a + b, 0);
const usadas = S => S.carta ? S.carta.abertas.length : 0;
const valeAgora = S => NUMEROS - usadas(S);
const premioBonus = abertos => 12 - 2 * abertos;               // 10, 8, 6, 4, 2

// quem pode usar a ficha azul agora: tem ficha, não é o mediador, e já há número aberto. Vale antes de qualquer número, o dele também.
function donosDeFicha(S) {
  if (S.fase !== 'numero' || usadas(S) < 1) return [];
  return S.eq.map((_, i) => i).filter(i => S.fichas[i] > 0 && i !== S.med);
}
// quem pode pedir a ficha azul, cada um no seu celular: a qualquer hora da carta, com alguém escolhendo, palpitando ou conferindo.
// O pedido não muda a mesa. Ele espera de pé (Sala.chama, na rede) e vira palpite assim que a fase volta a ser 'numero'.
function podePedir(S) {
  if (S.oral || S.bonus || !S.carta || !['numero', 'escolha', 'perdeu', 'palpite', 'palpiteFicha', 'julga'].includes(S.fase) || usadas(S) >= NUMEROS) return [];
  return S.eq.map((_, i) => i).filter(i => S.fichas[i] > 0 && i !== S.med && i !== S.fichaDe);
}

// quem toca em "Próxima rodada": nunca são dois, nunca trava
function quemSegue(S) {
  if (S.oral) return S.med;
  const n = S.eq.length;
  const proximo = (S.med + 1) % n;
  const pessoa = e => e.tipo === 'gente' || !!e.piloto;
  if (pessoa(S.eq[proximo])) return proximo;
  if (pessoa(S.eq[S.med])) return S.med;
  const gente = S.eq.findIndex(pessoa);
  return gente >= 0 ? gente : proximo;
}

// Lista de assentos que podem fazer a ação t na fase atual. Vazia = ninguém pode.
function donos(S, t) {
  const oral = S.oral;
  const daVez = oral ? S.med : S.vez;                          // num celular só, o aparelho está com o mediador
  switch (S.fase) {
    case 'sorteio': return t === 'sortear' ? [S.med] : [];
    case 'numero':
      if (t === 'numero') return [daVez];
      if (t === 'ficha') { const d = donosDeFicha(S); return oral ? (d.length ? [S.med] : []) : d; }
      return [];
    case 'escolha': return t === 'escolher' ? [daVez] : [];
    case 'perdeu': return t === 'ok' ? [daVez] : [];
    case 'palpite':
      if (oral) return t === 'julgar' ? [S.med] : [];
      return t === 'palpite' || t === 'passar' ? [S.vez] : [];
    case 'palpiteFicha':
      if (oral) return t === 'julgar' ? [S.med] : [];
      return t === 'palpite' || t === 'passar' ? [S.fichaDe] : [];
    case 'julga': return t === 'julgar' ? [S.med] : [];
    case 'fimRodada': case 'fimBonus': return t === 'seguir' ? [quemSegue(S)] : [];
    case 'bonusNumero':
      if (t === 'desistir' || (t === 'numero' && usadas(S) < MAX_BONUS)) return [oral ? S.med : S.bonus.de];
      if (t === (oral ? 'julgar' : 'palpite')) return usadas(S) > 0 ? [oral ? S.med : S.bonus.de] : [];
      return [];
    case 'bonusJulga': return t === 'julgar' ? [S.med] : [];
  }
  return [];
}

function quemAge(S) {
  const lista = [];
  for (const t of ACOES) for (const i of donos(S, t)) if (!lista.includes(i)) lista.push(i);
  return lista;
}

/* ---------- a trava ---------- */

// '' se a ação vale, ou o motivo de não valer
function pode(S, quem, a, origem, ctx) {
  if (!S || !a || typeof a !== 'object' || typeof a.t !== 'string') return 'acao';
  if (origem === 'mesa') return podeMesa(S, quem, a, ctx);
  if (!Number.isInteger(quem) || quem < 0 || quem >= S.eq.length) return 'assento';
  if (origem !== 'gente' && origem !== 'maquina') return 'origem';
  if (S.eq[quem].tipo !== origem) return 'origem';
  if (a.v !== S.v) return 'velha';
  if (a.t === 'assumir' || a.t === 'devolver') return podeTrocar(S, quem, a, ctx);
  if (S.fase === 'fim') return 'acabou';
  if (!ACOES.includes(a.t)) return 'acao';
  const lista = donos(S, a.t);
  if (!lista.length) return 'fase';
  if (!lista.includes(quem)) return 'vez';
  switch (a.t) {
    case 'numero':
      if (!Number.isInteger(a.n) || a.n < 1 || a.n > NUMEROS) return 'numero';
      if (S.carta.abertas.includes(a.n)) return 'usado';
      return '';
    case 'palpite': {
      if (typeof a.texto !== 'string') return 'texto';
      const t = a.texto.trim();
      return t.length > 0 && t.length <= MAX_TEXTO ? '' : 'texto';
    }
    case 'julgar': return typeof a.certo === 'boolean' ? '' : 'certo';
    case 'escolher': return Number.isInteger(a.alvo) && a.alvo >= 0 && a.alvo < S.eq.length && a.alvo !== S.vez ? '' : 'alvo';
    case 'ficha': return S.oral ? (donosDeFicha(S).includes(a.de) ? '' : 'ficha') : '';
  }
  return '';
}

// Origem 'mesa': nem gente nem máquina. É o aparelho que está com a mesa pondo no piloto o lugar de quem saiu, ou devolvendo.
// Só conhece essas duas ações, não tem assento (quem = -1) e só vale com a ausência ou a volta confirmada pela rede (em ctx).
function podeMesa(S, quem, a, ctx) {
  if (quem !== -1 || (a.t !== 'assumir' && a.t !== 'devolver')) return 'origem';
  if (a.v !== S.v || S.oral || S.anf < 0) return 'mesa';
  const e = Number.isInteger(a.alvo) && S.eq[a.alvo];
  if (!e) return 'alvo';
  const tem = lista => !!ctx && Array.isArray(lista) && lista.includes(a.alvo);
  if (a.t === 'assumir') return S.fase === 'fim' ? 'acabou' : e.tipo !== 'gente' ? 'alvo' : a.mudo !== true ? 'mudo' : tem(ctx && ctx.ausentes) ? '' : 'presente';
  return e.tipo !== 'maquina' || e.era !== 'gente' ? 'alvo' : tem(ctx && ctx.presentes) ? '' : 'ausente';
}

// Só o anfitrião da rede troca gente por máquina, e só com ausência ou volta confirmada pela rede (vem em ctx, nunca na ação).
function podeTrocar(S, quem, a, ctx) {
  if (S.oral || S.anf < 0 || quem !== S.anf) return 'anfitriao';
  if (!Number.isInteger(a.alvo) || a.alvo < 0 || a.alvo >= S.eq.length || a.alvo === S.anf) return 'alvo';
  const e = S.eq[a.alvo];
  if (a.t === 'assumir') {
    if (S.fase === 'fim') return 'acabou';
    if (e.tipo !== 'gente' && !e.piloto) return 'alvo';        // do piloto, quem criou a sala pode passar para a máquina de vez
    return ctx && Array.isArray(ctx.ausentes) && ctx.ausentes.includes(a.alvo) ? '' : 'presente';
  }
  if (e.tipo !== 'maquina' || e.era !== 'gente') return 'alvo';
  return ctx && Array.isArray(ctx.presentes) && ctx.presentes.includes(a.alvo) ? '' : 'ausente';
}

/* ---------- ações ---------- */

// Devolve o MESMO S se a ação não vale. ctx = {cartas:{id:carta}, ausentes?, presentes?}
function aplica(S, quem, a, origem, ctx) {
  if (pode(S, quem, a, origem, ctx)) return S;
  const N = { ...S, v: S.v + 1 };
  if (a.t === 'assumir' || a.t === 'devolver') {
    N.eq = S.eq.map((e, i) => {
      if (i !== a.alvo) return e;
      return a.t === 'assumir' ? { nome: e.nome, cor: e.cor, tipo: 'maquina', era: 'gente', ...(origem === 'mesa' ? { piloto: 1 } : {}) } : { nome: e.nome, cor: e.cor, tipo: 'gente' };
    });
    return N;
  }
  N.pos = S.pos.slice();
  N.fichas = S.fichas.slice();
  if (S.carta) N.carta = { ...S.carta, abertas: S.carta.abertas.slice(), palpites: S.carta.palpites.slice() };
  switch (a.t) {
    case 'sortear':
      sorteiaCarta(N, false);
      N.fase = 'numero';
      N.evento = { t: 'categoria' };
      break;
    case 'numero': abreNumero(N, a.n); break;
    case 'ok': passaVez(N, { t: 'perdeu', quem: N.vez }); break;
    case 'escolher': {
      const item = itemAberto(N);
      const passo = anda(N, a.alvo, item.i === 'outroAvanca' ? item.n : -item.n);
      N.evento = { t: 'instrucao', i: item.i, n: item.n, num: ultimoAberto(N), alvo: a.alvo, mov: [passo] };
      if (!chegouPorInstrucao(N, a.alvo)) N.fase = 'palpite';
      break;
    }
    case 'ficha':
      N.fichaDe = S.oral ? a.de : quem;
      N.fichas[N.fichaDe]--;                                   // certo ou errado, ela volta para o estoque
      N.fase = 'palpiteFicha';
      // o palpite que acabou de errar continua contado na tela de todos: a ficha pode entrar no mesmo instante
      N.evento = { t: 'ficha', quem: N.fichaDe, ...(S.evento && ['errou', 'passou', 'perdeu'].includes(S.evento.t) ? { antes: S.evento } : {}) };
      break;
    case 'palpite': {
      const texto = a.texto.trim();
      const ficha = S.fase === 'palpiteFicha';
      const certo = confere(texto, ctx.cartas[S.carta.id], ctx);
      N.carta.palpites.push({ q: quem, t: texto, f: ficha ? 1 : 0, c: certo ? 1 : 0 });
      if (certo) acertou(N, quem, ficha);
      else if (S.eq[S.med].tipo === 'gente' || S.eq[S.med].piloto) {
        N.palpite = { quem, texto, ficha };
        N.fase = S.bonus ? 'bonusJulga' : 'julga';
        N.evento = { t: 'julgando', quem };
      } else errou(N, quem, texto, ficha);
      break;
    }
    case 'julgar': {
      const p = S.palpite || { quem: S.bonus ? S.bonus.de : S.fase === 'palpiteFicha' ? S.fichaDe : S.vez, texto: '', ficha: S.fase === 'palpiteFicha' };
      N.palpite = null;
      if (a.certo) {
        if (S.palpite) N.carta.palpites[N.carta.palpites.length - 1] = { ...N.carta.palpites[N.carta.palpites.length - 1], c: 1 };
        acertou(N, p.quem, p.ficha);
      } else errou(N, p.quem, p.texto, p.ficha);
      break;
    }
    case 'passar': {
      const ficha = S.fase === 'palpiteFicha';
      if (ficha) { N.fase = 'numero'; N.fichaDe = -1; N.evento = { t: 'passou', quem, ficha: true }; }
      else passaVez(N, { t: 'passou', quem, ficha: false });
      break;
    }
    case 'desistir': fechaBonus(N, 'desistiu'); break;
    case 'seguir': segue(N); break;
  }
  return N;
}

const ultimoAberto = S => S.carta.abertas[S.carta.abertas.length - 1];
const itemAberto = S => S.carta.ordem[ultimoAberto(S) - 1];

function sorteiaCarta(N, bonus) {
  if (N.mi >= N.monte.length) {                                // acabou o baralho: volta o que já saiu, menos a carta de agora
    const atual = N.usadasMonte[N.usadasMonte.length - 1];
    N.embaralhos = N.embaralhos + 1;
    N.monte = embaralha(N.usadasMonte.filter(id => id !== atual), sorteador(N.semente + '|baralho|' + N.embaralhos));
    N.usadasMonte = [atual];
    N.mi = 0;
  }
  const id = N.monte[N.mi];
  N.mi = N.mi + 1;
  N.usadasMonte = N.usadasMonte.concat(id);
  N.sorteadas = N.sorteadas + 1;
  const rnd = sorteador(N.semente + '|carta|' + N.sorteadas + '|' + id);
  const passos = () => 1 + Math.floor(rnd() * 5);
  let instrucoes;
  if (bonus) instrucoes = [{ i: 'perca' }, { i: 'avance', n: passos() }];
  else {
    const tipos = ['perca', 'avance', 'volte', 'outroAvanca', 'outroVolta'];
    if (N.eq.length > 2 && fichasLivres(N) > 0) tipos.push('ficha');   // com 2, um está na vez e o outro na mediação: ninguém poderia usar
    instrucoes = embaralha(tipos, rnd).slice(0, NUMEROS - DICAS)
      .map(i => i === 'perca' || i === 'ficha' ? { i } : { i, n: passos() });
  }
  const dicas = Array.from({ length: DICAS }, (_, d) => ({ d }));
  N.carta = { id, bonus, ordem: embaralha(dicas.concat(instrucoes), rnd), abertas: [], palpites: [] };
}

// Move o peão, com a trava nas duas pontas, e devolve o passo para a tela animar.
function anda(N, eq, casas) {
  const de = N.pos[eq];
  const para = Math.max(0, Math.min(N.casas, de + casas));
  N.pos[eq] = para;
  return { eq, de, para };
}

function chegouPorInstrucao(N, eq) {
  if (N.pos[eq] < N.casas) return false;
  const de = N.pos.slice();
  de[eq] = N.evento.mov[0].de;
  N.fim = { quem: eq, como: 'instrucao' };
  N.res = {
    tipo: 'instrucao', rod: N.rod, id: N.carta.id, med: N.med, quem: eq, usadas: usadas(N),
    ganho: N.pos.map((p, i) => p - de[i]), de, para: N.pos.slice(), mov: N.evento.mov,
  };
  N.hist = N.hist.concat({ r: N.rod, c: N.carta.id, m: N.med, q: -1, u: usadas(N), i: 1 });
  N.fase = 'fim';
  return true;
}

function abreNumero(N, numero) {
  N.carta.abertas.push(numero);
  const item = N.carta.ordem[numero - 1];
  const dono = N.bonus ? N.bonus.de : N.vez;
  const segue = N.bonus ? 'bonusNumero' : 'palpite';
  if (item.d !== undefined) {
    N.evento = { t: 'dica', num: numero, d: item.d, quem: dono };
    N.fase = segue;
    return;
  }
  N.evento = { t: 'instrucao', i: item.i, n: item.n, num: numero, quem: dono };
  switch (item.i) {
    case 'perca':
      if (N.bonus) fechaBonus(N, 'perca');
      else N.fase = 'perdeu';
      break;
    case 'avance': case 'volte':
      N.evento.mov = [anda(N, dono, item.i === 'avance' ? item.n : -item.n)];
      if (!chegouPorInstrucao(N, dono)) N.fase = segue;
      break;
    case 'ficha':
      N.fichas[dono]++;
      N.fase = segue;
      break;
    default:                                                   // outroAvanca, outroVolta
      N.fase = 'escolha';
  }
}

function passaVez(N, evento) {
  N.evento = evento;
  if (usadas(N) >= NUMEROS) { fechaRodada(N, -1, false); return; }
  N.vez = depoisDe(N, N.vez);
  N.fase = 'numero';
}

function errou(N, quem, texto, ficha) {
  if (N.bonus) { N.evento = { t: 'errou', quem, texto }; fechaBonus(N, 'errou'); return; }
  const evento = { t: 'errou', quem, texto, ficha };
  if (ficha) { N.evento = evento; N.fichaDe = -1; N.fase = 'numero'; }   // a vez continua de quem estava
  else passaVez(N, evento);
}

function acertou(N, quem, ficha) {
  N.evento = { t: 'acertou', quem, ficha };
  if (N.bonus) fechaBonus(N, 'acertou');
  else fechaRodada(N, quem, ficha);
}

// quem = -1: abriram os 20 números e ninguém acertou
function fechaRodada(N, quem, ficha) {
  const n = usadas(N);
  const de = N.pos.slice();
  const ganho = N.eq.map(() => 0);
  if (quem >= 0) ganho[quem] = NUMEROS - n;
  ganho[N.med] = quem >= 0 ? n : NUMEROS;
  const mov = [];
  for (const eq of quem >= 0 ? [quem, N.med] : [N.med]) {       // quem acertou anda antes do mediador
    if (!ganho[eq]) continue;
    mov.push(anda(N, eq, ganho[eq]));
    if (N.pos[eq] >= N.casas && !N.fim) N.fim = { quem: eq, como: 'pontos' };
  }
  const bonus = !N.fim && quem >= 0 && ganho[quem] > 0 && N.interroga.includes(N.pos[quem]);
  N.res = { tipo: 'rodada', rod: N.rod, id: N.carta.id, med: N.med, quem, ficha: !!ficha, usadas: n, ganho, de, para: N.pos.slice(), mov, bonus };
  N.hist = N.hist.concat({ r: N.rod, c: N.carta.id, m: N.med, q: quem, u: n, f: ficha ? 1 : 0 });
  N.fichaDe = -1;
  N.fase = 'fimRodada';
}

function fechaBonus(N, motivo) {
  const n = usadas(N);
  const eq = N.bonus.de;
  const de = N.pos.slice();
  const ganho = N.eq.map(() => 0);
  const mov = [];
  if (motivo === 'acertou') {
    ganho[eq] = premioBonus(n);
    mov.push(anda(N, eq, ganho[eq]));
    if (N.pos[eq] >= N.casas) N.fim = { quem: eq, como: 'bonus' };
  }
  N.res = { tipo: 'bonus', rod: N.rod, id: N.carta.id, med: N.med, quem: eq, certo: motivo === 'acertou', motivo, usadas: n, ganho, de, para: N.pos.slice(), mov, bonus: false };
  N.hist = N.hist.concat({ r: N.rod, c: N.carta.id, m: N.med, q: motivo === 'acertou' ? eq : -1, u: n, b: 1 });
  N.fase = 'fimBonus';
}

function segue(N) {
  N.evento = null;
  if (N.fim) { N.fase = 'fim'; return; }
  if (N.res.tipo === 'rodada' && N.res.bonus) {
    N.bonus = { de: N.res.quem };
    N.res = null;
    sorteiaCarta(N, true);
    N.vez = N.bonus.de;
    N.fase = 'bonusNumero';
    N.evento = { t: 'categoria' };
    return;
  }
  N.ant = { id: N.res.id, quem: N.res.tipo === 'bonus' && !N.res.certo ? -1 : N.res.quem, bonus: N.res.tipo === 'bonus' };
  N.bonus = null;
  N.res = null;
  N.carta = null;
  N.rod = N.rod + 1;
  N.med = (N.med + 1) % N.eq.length;
  N.vez = depoisDe(N, N.med);
  N.fase = 'sorteio';
}

// Volta para um estado guardado. A versão continua subindo, para um toque antigo não valer de novo.
const desfaz = (S, antigo) => ({ ...antigo, v: S.v + 1 });

/* ---------- placar e números curiosos ---------- */

function placar(S) {
  const linhas = S.eq.map((e, i) => ({
    eq: i, nome: e.nome, pos: S.pos[i],
    acertos: S.hist.filter(h => h.q === i && !h.b).length,
    mediou: S.hist.filter(h => h.m === i && !h.b && !h.i).reduce((s, h) => s + h.u, 0),
  }));
  const vence = S.fim ? S.fim.quem : -1;
  linhas.sort((a, b) => (b.eq === vence) - (a.eq === vence) || b.pos - a.pos || a.eq - b.eq);
  linhas.forEach((l, k) => {
    const antes = linhas[k - 1];
    l.lugar = antes && antes.pos === l.pos && antes.eq !== vence ? antes.lugar : k + 1;
  });
  return linhas;
}

function curiosidades(S) {
  const rodadas = S.hist.filter(h => !h.b && !h.i);
  const certas = rodadas.filter(h => h.q >= 0);
  const rapida = certas.reduce((m, h) => !m || h.u < m.u ? h : m, null);
  const linhas = placar(S);
  const maior = campo => {
    const topo = Math.max(...linhas.map(l => l[campo]));
    return topo > 0 ? { quem: linhas.filter(l => l[campo] === topo).map(l => l.eq).sort((a, b) => a - b), valor: topo } : null;
  };
  return {
    rodadas: rodadas.length,
    media: certas.length ? certas.reduce((s, h) => s + h.u, 0) / certas.length : 0,
    rapida, mediador: maior('mediou'), acertos: maior('acertos'),
    bonus: S.hist.filter(h => h.b && h.q >= 0).length,
  };
}

/* ---------- conferência do palpite digitado ---------- */

const ARTIGOS = new Set('o a os as um uma uns umas de da do das dos e the'.split(' '));
const ROMANOS = /^(?=[ivx])x{0,3}(ix|iv|v?i{0,3})$/;
const VIZINHAS = (() => {                                      // teclas encostadas no teclado do celular
  const linhas = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const pares = new Set();
  linhas.forEach((l, y) => [...l].forEach((c, x) => {
    for (const [lin, col] of [[y, x - 1], [y, x + 1], [y + 1, x - 1], [y + 1, x]]) {
      const outra = linhas[lin] && linhas[lin][col];
      if (outra) { pares.add(c + outra); pares.add(outra + c); }
    }
  }));
  return pares;
})();
const PARECIDAS = new Set(['ei', 'ie', 'ou', 'uo', 'sz', 'zs', 'cs', 'sc', 'gj', 'jg', 'lu', 'ul', 'mn', 'nm', 'bv', 'vb']);

function normaliza(t) {
  return String(t).replace(/(^|[^a-z0-9])@(?![a-z0-9])/gi, '$1 arroba ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d)\.(?=\d{3}(\D|$))/g, '$1')                   // 1.994 -> 1994
    .replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
}
// Jeitos de dizer "acho que é..." antes e depois da resposta.
const ENCHIMENTO = /^(((eu )?(acho|axo|chuto)( (que|q|ki))?( (e|eh|seja|foi))? )|(tem|so pode|deve|vai|pode) (que |de )?ser |a resposta (e|eh) |(voce|vc|tu|isso|entao|ja sei|claro que|com certeza) (e|eh) |ja sei |com certeza |sera( que( (e|eh))?)? |seria |e |eh |foi |(em |no |o )?ano (de |em )?|em (?=\d))+/;
const RABICHO = /( (eu acho|acho( (eu|que sim))?|ne|neh|hein|viu|(com )?certeza|sera|talvez|mesmo))+$/;
// Palavras que só dizem que tipo de coisa é ("cantora Simone", "cidade de Bonito", "jogo de bocha"). Valem só na categoria delas:
// "ilhas Maurício" não é o Mauricio de Sousa.
const ENFEITES = (() => {
  const listas = {
    todas: 'em no na eu acho mesmo aquele aquela esse essa famoso famosa brasileiro brasileira brasil',
    pessoa: 'cantor cantora ator atriz jogador jogadora atacante craque goleiro ginasta surfista atleta corredor maratonista medico medica cientista psiquiatra engenheira locutor apresentador apresentadora astronauta cosmonauta tenor profeta vidente artista pintor pintora piloto lutador ditador imperador time grafiteiro humorista comediante desenhista cartunista marinheiro personagem dj banda dupla conjunto grupo povo',
    lugar: 'cidade municipio estado pais ilha praia torre edificio predio planeta estadio rio lago',
    coisa: 'filme musica cancao seriado serie novela programa instrumento fruta planta passaro ave bicho bichinho inseto jogo jogar joguinho brincadeira brincar comida comer doce esporte simpatia tenis',
    digital: 'meme jogo jogar joguinho whatsapp whats zap celular computador pc internet aplicativo app video site rede social',
  };
  const de = t => new Set(t.split(' '));
  return Object.fromEntries(CATEGORIAS.map(c => [c, de(listas.todas + ' ' + (listas[c] || ''))]));
})();
// Palavras de verdade parecidas com alguma resposta: não podem passar por erro de digitação.
const OUTRAS_PALAVRAS = ('brocha escorregador loiro coqueiro caruru calda sinopse titica lasca vietna simon marisa bombardi lombada vanderleia tronco bronco nadja luana mimeografar sucia binoculo banksia pular ' +
  'birita bucha casquinha mantilha centelha cupom tacada cacada brincar escalar estrado sensacao separacao narracao geracao coracao aquecimento milicia residencia correio corredor pequim luva cabra ' +
  'cristiana cristiane cristina patricio fabricio maurilio simoes elton milton hilton nelson maezinha bebedeira dentista esquimo caramujo').split(' ');
const singular = p => p.length > 6 && p.endsWith('ais') ? p.slice(0, -2) + 'l' : p.length > 3 && p.endsWith('s') ? p.slice(0, -1) : p;   // digitais -> digital
const POR_EXTENSO = { 2: 'dois', 3: 'tres', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove', 10: 'dez', 11: 'onze', 12: 'doze' };   // "3 reis" = "três reis"
function pecas(t) {
  const todas = normaliza(t).split(' ').filter(Boolean);
  const boas = todas.filter(p => !ARTIGOS.has(p));
  return (boas.length ? boas : todas).map(p => singular(POR_EXTENSO[p] || p));
}

// Como a palavra soa: quem escreve de ouvido não perde o ponto por isso.
const jaOuvidas = new Map();
function som(p) {
  let s = jaOuvidas.get(p);
  if (s === undefined) {
    if (jaOuvidas.size > 20000) jaOuvidas.clear();
    jaOuvidas.set(p, s = fazSom(p));
  }
  return s;
}
function fazSom(p) {
  return p.replace(/lh/g, 'L').replace(/nh/g, 'N').replace(/([aeiou])rr/g, '$1R')     // sons que não se confundem com l, n e r
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/y/g, 'i').replace(/w/g, 'u').replace(/qu(?=[ei])/g, 'k')
    .replace(/[cs]h/g, 'x').replace(/ss|sc(?=[ei])|c(?=[ei])|z/g, 's').replace(/g(?=[ei])/g, 'j').replace(/c/g, 'k').replace(/h/g, '')
    .replace(/l(?=[^aeiouy]|$)/g, 'u').replace(/m(?=[^aeiou]|$)/g, 'n').replace(/(.)\1+/g, '$1');
}

// Distância de edição que conta troca de letras vizinhas como um erro só; também diz qual letra foi trocada.
function distancia(a, b) {
  const L = a.length;
  const C = b.length;
  if (Math.abs(L - C) > 2) return 9;
  const m = Array.from({ length: L + 1 }, (_, i) => [i]);
  for (let j = 0; j <= C; j++) m[0][j] = j;
  for (let i = 1; i <= L; i++) for (let j = 1; j <= C; j++) {
    const custo = a[i - 1] === b[j - 1] ? 0 : 1;
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + custo);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1);
  }
  return m[L][C];
}

// Uma letra no lugar de outra que não é vizinha no teclado nem soa parecido: mais fácil ser outra palavra do que tropeço.
function trocaEstranha(dig, resp) {
  if (dig.length !== resp.length) return false;
  const i = [...dig].findIndex((c, k) => c !== resp[k]);
  const trocou = dig[i] === resp[i + 1] && dig[i + 1] === resp[i];
  return !trocou && !VIZINHAS.has(dig[i] + resp[i]) && !PARECIDAS.has(dig[i] + resp[i]);
}

// Erros entre a palavra digitada e a da resposta, ou 9 se não dá para chamar de erro de digitação.
function erroDePalavra(dig, resp, vocab) {
  if (dig === resp) return 0;
  if (/\d/.test(dig + resp) || ROMANOS.test(dig) || ROMANOS.test(resp)) return 9;       // número e "Pedro II" têm de ser exatos
  if (resp.length >= 3 && som(dig) === som(resp)) return 0.5;
  if (resp.length < 5) return 9;
  if (vocab && vocab.has(dig)) return 9;                       // é outra palavra de verdade, não um tropeço
  const d = distancia(dig, resp);
  if (d > (resp.length <= 7 ? 1 : 2)) return 9;
  if (resp.length <= 6 && d === 1 && trocaEstranha(dig, resp)) return 9;
  return d;
}

function erroDeTexto(dig, resp, vocab) {
  if (dig.length !== resp.length) return dig.join('') === resp.join('') ? 0 : 9;
  let soma = 0;
  for (let i = 0; i < dig.length && soma <= 2; i++) soma += erroDePalavra(dig[i], resp[i], vocab);
  return soma <= 2 ? soma : 9;
}

// O espaço ou o hífen caiu no lugar errado ("cab-ode-guerra"), ou o tropeço foi numa palavra curta ("vaga lune"):
// compara as letras corridas, só em resposta comprida, e nunca quando a diferença está numa palavra que existe.
function erroCorrido(texto, resp, vocab) {                    // os dois já normalizados
  const [x, y] = [texto.replace(/ /g, ''), resp.replace(/ /g, '')];
  if (y.length < 7 || Math.abs(x.length - y.length) > 2) return 9;
  const a = texto.split(' ');
  const b = resp.split(' ');
  if (b.length < 2 || a.concat(b).some(p => /\d/.test(p) || (p.length > 1 && ROMANOS.test(p)))) return 9;
  const novas = a.filter(p => !b.includes(p));
  if (vocab && novas.length && novas.every(p => vocab.has(singular(p)))) return 9;
  const d = distancia(x, y);
  // com 7 ou 8 letras, só letra a mais, a menos, fora de ordem ou encostada no teclado
  if (y.length < 9) return y.length >= 7 && a.length === b.length && d === 1 && !trocaEstranha(x, y) ? 1 : 9;
  return d <= (y.length >= 12 ? 2 : 1) ? Math.max(1, d) : 9;
}

const textosDe = c => [c.r].concat(c.ac || []);
// Só para comparar o som: "suíssa" vale por "Suíça"
const pecasDeSom = t => pecas(t.replace(/ç/gi, 'ss'));
// Tudo que se usa para comparar com uma carta, calculado uma vez só por carta.
const preparos = new WeakMap();
function preparo(c) {
  let p = preparos.get(c);
  if (!p) {
    const textos = textosDe(c).map(normaliza);
    p = { textos, formas: textosDe(c).map(pecas), sons: textosDe(c).map(pecasDeSom) };
    preparos.set(c, p);
  }
  return p;
}
const mesmoSom = (a, b) => a.length === b.length && a.every((p, i) => p === b[i] || (b[i].length >= 3 && !/\d/.test(p + b[i]) && !ROMANOS.test(p) && !ROMANOS.test(b[i]) && som(p) === som(b[i])));

// Índice das cartas (respostas de todas e palavras que existem), feito uma vez só.
const indices = new WeakMap();
function indice(ctx) {
  let ix = indices.get(ctx.cartas);
  if (ix) return ix;
  const formas = new Map();
  const exatas = new Map();                                    // texto exato -> cartas em que ele vale
  const vocab = new Set(OUTRAS_PALAVRAS.map(singular));
  for (const c of Object.values(ctx.cartas)) {
    formas.set(c.id, preparo(c).formas);
    for (const f of formas.get(c.id)) exatas.set(f.join(''), (exatas.get(f.join('')) || new Set()).add(c.id));
    for (const p of normaliza(c.r).split(' ')) if (p.length > 3) vocab.add(singular(p));
    for (const [texto] of c.d) for (const p of normaliza(texto).split(' ')) vocab.add(singular(p));
  }
  ix = { formas, exatas, vocab };
  indices.set(ctx.cartas, ix);
  return ix;
}

// Ano tem de ser exato, em número ou por extenso; o que vem em volta ("em", "o ano de", "né") não conta.
const VOLTA_DO_ANO = new Set('em no na o a ano de do da foi e eh acho axo que q eu ne neh la so pode deve ser tem ter sido seja seria sera resposta mesmo certeza com hein viu talvez'.split(' '));
function confereAno(limpo, carta) {
  const junto = t => normaliza(t).split(' ').filter(p => !VOLTA_DO_ANO.has(p)).join('');
  const nums = limpo.match(/\d+/g) || [];
  if (nums.length === 1 && nums[0].length === 4) {             // "não é 1994", "antes de 1994" e "anos 1990" são outra coisa
    return nums[0] === carta.r && !/\b(nao|nem|sem|antes|depois|apos|ate|menos|mais|ou|quase|decada|seculo|anos)\b/.test(limpo.replace('mais ou menos', ''));
  }
  const meu = junto(limpo);
  return !!meu && textosDe(carta).some(f => junto(f) === meu || (!nums.length && som(junto(f)) === som(meu)));
}

function confere(texto, carta, ctx) {
  texto = String(texto);
  const limpo = normaliza(texto);
  if (!limpo) return false;
  const ix = ctx && ctx.cartas ? indice(ctx) : { formas: new Map(), exatas: new Map(), vocab: null };
  const deOutra = p => ix.exatas.has(p.join('')) && !ix.exatas.get(p.join('')).has(carta.id);
  if (carta.cat === 'ano') return !deOutra(pecas(texto)) && confereAno(limpo, carta);
  const junto = t => t.replace(/ /g, '');
  const { textos, formas, sons } = preparo(carta);
  const igual = p => formas.some(f => f.join('') === p.join(''));
  // o texto como veio, sem o "acho que é", e sem o "são" ("são os Vikings"; "são Joaquim" já valeu antes de chegar aqui)
  const direto = limpo.replace(RABICHO, '').replace(ENCHIMENTO, '').replace(/^o (?=.)/, '');
  const inteiras = [...new Map([texto, direto, direto.replace(/^sao (?=.)/, '')].map(t => pecas(t)).map(p => [p.join(' '), p])).values()];
  if (textos.some(f => junto(f) === junto(limpo)) || inteiras.some(igual)) return true;
  if (inteiras.some(deOutra)) return false;                    // é a resposta de outra carta, sem tirar nem pôr
  const enxuta = inteiras[inteiras.length - 1].filter(p => !(ENFEITES[carta.cat] || ENFEITES.coisa).has(p));
  if (enxuta.join('').length >= 3 && igual(enxuta)) return true;
  const melhor = lista => Math.min(...lista.flatMap(p => formas.map(f => erroDeTexto(p, f, ix.vocab))));
  const ouvido = pecasDeSom(texto);
  let usadas = inteiras;
  let meu = sons.some(f => mesmoSom(ouvido, f)) ? 0.5 : Math.min(melhor(inteiras), ...textos.map(f => erroCorrido(limpo, f, ix.vocab)));
  if (meu >= 9) { usadas = [enxuta]; meu = melhor(usadas); }
  if (meu >= 9) return false;
  // parece com esta, mas pode ser a resposta de outra carta
  for (const [id, outras] of ix.formas) {
    if (id === carta.id) continue;
    if (usadas.some(p => outras.some(f => erroDeTexto(p, f, null) <= meu))) return false;
  }
  return true;
}

const api = {
  TAMANHOS, CATEGORIAS, NUMEROS, DICAS, TOTAL_FICHAS, MIN_PARTICIPANTES, MAX_PARTICIPANTES, MAX_TEXTO, MIN_CARTAS, MAX_BONUS, ACOES,
  sorteador, embaralha, nova, pode, aplica, desfaz, quemAge, quemSegue, donos, donosDeFicha, podePedir, depoisDe,
  usadas, valeAgora, premioBonus, fichasLivres, cartasDoJogo, placar, curiosidades, confere, normaliza,
};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.Motor = api;
})(typeof window !== 'undefined' ? window : globalThis);
