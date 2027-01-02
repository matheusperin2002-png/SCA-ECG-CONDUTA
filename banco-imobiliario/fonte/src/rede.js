// Cada um no seu celular. Duas partes:
//  1. Sala: a mesa da rede. É pura (roda no Node) e é a única porta para uma jogada que vem de fora.
//     O aparelho só diz "quero fazer isto"; quem descobre o assento é a tabela daqui, nunca a mensagem.
//     Dono (P.h) é quem criou a sala: nunca muda. Guardião (P.gu) é o aparelho que está com a mesa agora: quando ele sai da tela,
//     o próximo da lista que estiver à vista assume, e o mandato (P.m) sobe um. Quem decide isso é Sala.passo, também pura.
//  2. salaPublica: a ligação entre os celulares, sem conta e sem servidor próprio, por dois serviços públicos ao mesmo tempo
//     (se um cair, o outro segura). Base: a sala do jogo Perfil do Lago, que aguentou uma festa inteira.
//     Na página privada do claude.ai, onde esses serviços são bloqueados, a mesma ligação passa por sala-claude.js.
(function (raiz) {
'use strict';
const M = typeof module !== 'undefined' && module.exports ? require('./motor.js') : raiz.Motor;
const R = typeof module !== 'undefined' && module.exports ? require('./robo.js') : raiz.Robo;

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';                     // sem I nem O, que confundem com 1 e 0
const CODIGO = /^[A-HJ-NP-Z]{4}$/;
const ID = /^[0-9a-f]{12}$/;
const MAX = M.MAX, PECAS = M.PECAS;
const MAX_NOME = 14;
// ESCOLHA DO PERSONAGEM (1 de 4). Quem dá para escolher, na ordem da tela de escolha (peoes.js manda; a lista daqui vale se ele faltar).
// As outras peças continuam valendo: partida guardada e página antiga podem trazer qualquer uma das PECAS.
const ELENCO = [0, 11, 13, 12, 14, 9, 10, 1, 3, 2];
const elenco = () => raiz.Peoes && Array.isArray(raiz.Peoes.ELENCO) ? raiz.Peoes.ELENCO : ELENCO;

const ESPERA_SALA = 600000;                                    // na sala de espera, quem some guarda o lugar por este tempo
const EXPIRA = 7500;                                           // sem notícia por esse tempo, o aparelho saiu do ar
const TEMPOS = {
  EXPIRA,
  FILA: 300,                                                   // o sucessor espera isto para cada pessoa à vista na frente dele
  ESTAVEL: 4000,                                               // só assume a mesa quem está ligado há mais que isto
  SEGURA: 3000,                                                // escondido, o guardião para por este tempo, para o sucessor não partir de mesa velha
  ASSENTA: 800,                                                // quem assume ouve um instante antes de mexer: dois podem ter assumido juntos
  VOLTA: 3000,                                                 // quem volta escuta por este tempo antes de acreditar na própria mesa
  DESISTE: 10000,                                              // alguém diz que viu mesa mais nova, mas ela não aparece: segue com a que tem
  DEVOLVE: 1500,                                               // tempo mínimo com a mesa antes de passar de volta ao dono
  ATRASADO: 3500,                                              // alguém à vista com mesa velha e sem ouvir o guardião: quem tem a nova repete
  PILOTO: 60000,                                               // a mesa espera só quem está fora: depois disso ela anda sem a pessoa
  MARTELO: 10000,                                              // leilão parado por este tempo depois de um lance: vendido
  SEM_LANCE: 15000,                                            // leilão que ninguém abriu
};

// Corta sem partir um emoji ao meio.
function corta(t, max) {
  if (t.length <= max) return t;
  try {
    let s = '';
    for (const { segment } of new Intl.Segmenter('pt', { granularity: 'grapheme' }).segment(t)) {
      if (s.length + segment.length > max) break;
      s += segment;
    }
    if (s) return s;
  } catch { /* navegador antigo */ }
  return t.slice(0, max).replace(/[\ud800-\udbff]$/, '');
}
const limpaNome = n => typeof n === 'string' ? corta(n.replace(/\s+/g, ' ').trim(), MAX_NOME).trim() : '';
const chaveNome = n => limpaNome(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') || limpaNome(n).toLowerCase();
const mesmoNome = (a, b) => chaveNome(a) === chaveNome(b);

/* ---------- 1. a mesa ---------- */

const Sala = {
  LETRAS, CODIGO, MAX, MAX_NOME, corta, limpaNome, mesmoNome, chaveNome,

  TEMPOS,

  nova: (cod, id, nome, pc, op) => ({ cod, h: id, gu: id, m: 0, r: 0, g: 0, gente: [{ id, nome: limpaNome(nome), pc }], maquinas: 0, op, recusas: {}, tentativas: {}, tirados: {}, assentos: null, feito: {}, S: null }),
  total: P => P.assentos ? P.assentos.length : P.gente.length + P.maquinas,

  elenco,

  // A peça (e a cor) de cada um: a que pediu, se estiver livre; senão, a primeira livre do elenco. Quem chegou antes escolhe antes.
  pecas(gente, n = gente.length) {
    const usadas = new Set(), v = [];
    for (let i = 0; i < n; i++) {
      let p = gente[i] && Number.isInteger(gente[i].pc) && gente[i].pc >= 0 && gente[i].pc < PECAS && !usadas.has(gente[i].pc) ? gente[i].pc : -1;
      if (p < 0) { const querem = new Set(gente.slice(i + 1).map(g => g.pc)); const livres = elenco().concat([...Array(PECAS).keys()]).filter(x => !usadas.has(x)); p = livres.find(x => !querem.has(x)); if (p === undefined) p = livres[0]; }
      usadas.add(p); v.push(p);
    }
    return v;
  },

  // ESCOLHA DO PERSONAGEM (2 de 4). De quem é a peça p na sala de espera: o primeiro da lista que a tem. null = está livre.
  donoDaPeca: (P, p) => p >= 0 && P.gente.find(g => g.pc === p) || null,
  // ESCOLHA DO PERSONAGEM (3 de 4). Quem está com a mesa reparte as peças: cada um fica com a que já tinha até conseguir outra, e peça que já é
  // de alguém não muda de mão. Dois pedidos na mesma volta: vale a ordem da lista. Sem pedido (pc -1), a pessoa fica sem peça e recebe uma
  // livre quando a partida começa. antes = a lista de antes; gente = a lista nova, com o que cada um pede em pc.
  reparte(antes, gente) {
    const pediu = gente.map(g => Number.isInteger(g.pc) ? g.pc : -1), tem = gente.map((g, i) => { const a = antes.find(x => x.id === g.id); return a && Number.isInteger(a.pc) && pediu[i] >= 0 ? a.pc : -1; });
    tem.forEach((p, i) => { if (p >= 0 && tem.indexOf(p) < i) tem[i] = -1; });      // página antiga pode ter deixado duas pessoas com a mesma
    for (let volta = 0; volta < 2; volta++) pediu.forEach((p, i) => { if (p >= 0 && p !== tem[i] && !tem.includes(p)) tem[i] = p; });      // duas voltas: a segunda pega o que alguém largou na primeira
    return gente.map((g, i) => g.pc === tem[i] ? g : { ...g, pc: tem[i] });
  },

  // Ordem das mesas de uma sala, do que pesa mais para o que pesa menos: mandato; com o mesmo mandato, o guardião que vem antes
  // na lista; a partida (g sobe a cada partida e a cada volta para a espera); a jogada (S.v); e r, que conta qualquer outra mudança.
  // Todo aparelho fica com a mais nova que ouvir. A chave da mesa vai na presença (x), para um saber o que o outro já viu.
  pos(P, id) { const i = P.gente.findIndex(g => g.id === id); return i < 0 ? 99 : i; },
  comGuarda: P => ({ ...P, m: Number.isInteger(P.m) ? P.m : 0, gu: typeof P.gu === 'string' ? P.gu : P.h, r: Number.isInteger(P.r) ? P.r : 0 }),
  chave: P => ({ m: P.m || 0, q: Sala.pos(P, P.gu || P.h), u: P.gu || P.h, g: P.g, v: P.S ? P.S.v : 0, r: P.r || 0 }),
  chaveCerta: x => !!x && typeof x === 'object' && typeof x.u === 'string' && ['m', 'q', 'g', 'v', 'r'].every(k => Number.isInteger(x[k]) && x[k] >= 0 && x[k] < 1e9),
  compara(a, b) {                                              // < 0: a é mais velha que b
    return a.m - b.m || b.q - a.q || (a.u < b.u ? 1 : a.u > b.u ? -1 : 0) || a.g - b.g || a.v - b.v || a.r - b.r;
  },
  maisVelha: (A, B) => Sala.compara(Sala.chave(A), Sala.chave(B)) < 0,
  // A mesa mudou na mão do guardião: sobe r. Devolve o mesmo P se nada mudou.
  sobe: (P, N) => N === P ? P : { ...N, r: (P.r || 0) + 1 },

  // De quem eu aceito uma mesa: alguém da lista dela, da mesma sala e do mesmo dono. Quem eu ainda não conhecia só vale se o
  // guardião que eu conheço não estiver à vista.
  mesaVale(P, p, cod, dono, ouvindo) {
    const X = p.P;
    if (!X || X.cod !== cod || (dono && X.h !== dono) || Sala.pos(X, p.id) > 9 || Sala.pos(X, X.gu) > 9) return false;
    return !P || !ouvindo || Sala.pos(P, p.id) < 99;
  },

  // Quem volta pode estar com a mesa velha, e quem ficou jogando pode ter apagado a tela depois. Aqui saem os aparelhos que talvez tenham
  // jogado sem este e ainda não apareceram: quem estava à vista quando este saiu (junto) e, de cada um que também está voltando, quem
  // estava à vista quando ele saiu (w). Vale a conta de quem saiu por último: se ele me viu sair e eu o deixei aqui, ele sabe mais do que eu.
  // Lista vazia: não há como existir mesa mais nova fora dos que estão aqui.
  faltam(E, R, P = E.P) {
    if (!E.junto || !P || !P.S || P.S.fase === 'fim' || P.gente.length < 2 || Sala.pos(P, E.id) > 98) return [];
    const ouvidos = R.pares.filter(p => !p.cedo && Sala.pos(P, p.id) < 99 && Sala.chaveCerta(p.x));
    if (ouvidos.some(p => !p.fora && !p.s)) return [];         // alguém com o jogo na tela não saiu: é dele a mesa de agora
    const minha = Sala.chave(P);
    const contas = [{ id: E.id, w: E.junto }].concat(ouvidos.filter(p => !p.fora && Array.isArray(p.w)).map(p => ({ id: p.id, w: p.w.slice(0, MAX) })));
    const ultimas = contas.filter(a => !contas.some(b => a.w.includes(b.id) && !b.w.includes(a.id)));
    const querem = new Set((ultimas.length ? ultimas : contas).flatMap(a => a.w));
    // fora da tela, mas ouvindo: se a mesa dele não é mais nova que a minha, ele não sabe de nada que eu não saiba
    return P.gente.map(g => g.id).filter(x => x !== E.id && querem.has(x) && !ouvidos.some(p => p.id === x && (!p.fora || (!p.s && Sala.compara(p.x, minha) <= 0))));
  },

  // Um passo do aparelho na troca de guardião. Não mexe em E: devolve o novo.
  // E = o que este aparelho sabe do próprio papel: {id, cod, dono, P, sinc (desde quando está voltando, ou 0), semEm (desde quando falta
  //     guardião), guardaEm (quando pegou a mesa), passei (passou a mesa ao dono e ainda não o ouviu), atrasEm,
  //     junto (quem estava à vista quando este saiu; sem ele, não se espera ninguém), segue (a pessoa tocou em Continuar daqui),
  //     espera (quem falta), topo (a melhor mesa vista até agora: por mandato e por jogada) e esperou (quando ela melhorou pela última vez)}
  // R = o que ele vê agora: {agora, visivel, escondidoEm, prova (desde quando a ligação está provada; 0 = não está),
  //     firme (por quanto tempo ela valeu de verdade, sem contar o silêncio de agora), pares: presenças ouvidas}
  passo(E, R) {
    const T = TEMPOS;
    const { id } = E;
    const agora = R.agora;
    let { P, sinc, semEm, guardaEm, passei, atrasEm } = E, espera = [], esperou = E.esperou || 0;
    const guardiaoVisto = Q => Q && R.pares.find(p => p.id === Q.gu && !p.fora) || null;
    // 1. fica com a mesa mais nova
    const ouvindo = !!guardiaoVisto(P) || (!!P && P.gu === id && !sinc && P.gente.length > 1);
    let veioDe = '';
    for (const p of R.pares) if (p.P && Sala.mesaVale(P && E.P, p, E.cod, E.dono, ouvindo) && (!P || Sala.maisVelha(P, p.P))) { P = p.P; veioDe = p.id; }
    if (!P) return { ...E, P: null, semEm: 0, veio: false, espera };
    const eu = P.gu === id;
    if (veioDe) { passei = 0; guardaEm = eu ? agora - T.ASSENTA : 0; semEm = 0; }
    const minha = Sala.chave(P);
    const meuLugar = Sala.pos(P, id);
    const xs = R.pares.filter(p => Sala.pos(P, p.id) < 99 && Sala.chaveCerta(p.x));      // quem só assiste não repete a mesa: não se espera por ele
    const maior = xs.reduce((m, p) => Sala.compara(p.x, m) > 0 ? p.x : m, minha);
    // quem volta com a mesa velha de um mandato alto não passa na frente do jogo de quem está na tela, nem do de quem volta com mais
    const jogo = (a, b) => a.g - b.g || a.v - b.v;
    const haNova = xs.some(p => Sala.compara(p.x, minha) > 0 && !(p.s && jogo(p.x, minha) < 0));
    const adiante = xs.some(p => !p.fora && jogo(p.x, minha) > 0);
    // todos aqui estão voltando, e chega alguém com mesa melhor: ele tem o tempo inteiro para mandá-la
    const topo = [maior, xs.reduce((m, p) => jogo(p.x, m) > 0 ? p.x : m, minha)];
    if (sinc && E.junto && E.topo && !xs.some(p => !p.fora && !p.s) && (Sala.compara(topo[0], E.topo[0]) > 0 || jogo(topo[1], E.topo[1]) > 0)) esperou = agora;
    const visto = guardiaoVisto(P);
    const provado = R.prova > 0;
    // a ligação pode ter voltado por um instante e caído de novo sem ninguém perceber: o silêncio não conta como tempo ligado
    const firme = !provado ? -1 : R.firme === undefined ? agora - R.prova : R.firme;
    // escondido, não desiste de esperar: ninguém repete a mesa nova para quem está fora da tela
    const desiste = R.visivel && agora - Math.max(sinc, R.prova, esperou) >= T.DESISTE;
    // 2. voltando: só escuta, até saber que a mesa que tem é a que vale
    if (sinc) {
      if (P.gente.length < 2) sinc = 0;                        // ninguém mais podia estar com a mesa
      else if (!eu && provado && visto && visto.P && !visto.s && !visto.cedo && (!haNova || desiste)) sinc = 0;
      else if (firme >= T.VOLTA && agora - sinc >= T.VOLTA && (!(haNova || adiante) || desiste)) {
        // quem ficou jogando ainda não apareceu: seguir daqui apagaria o que foi jogado, e isso só com o toque da pessoa
        espera = E.segue ? [] : Sala.faltam(E, R, P);
        // acabou a espera, mas quem está aqui com mesa melhor ainda vai mandá-la: conta de novo
        if (!espera.length && !E.segue && E.espera && E.espera.length && (haNova || adiante)) esperou = agora;
        else if (!espera.length) {
          sinc = 0;
          // com o toque, quem está aqui com mesa mais nova também se solta, e a dele é que vale
          if (eu) { guardaEm = agora; if (maior !== minha && !(E.segue && xs.some(p => !p.fora && Sala.compara(p.x, minha) > 0))) P = { ...P, m: maior.m + 1, r: P.r + 1 }; }
        }
      }
    }
    if (eu && !sinc) {
      const alta = R.pares.filter(p => p.s && !p.fora && Sala.pos(P, p.id) < 99 && Sala.chaveCerta(p.x)).reduce((m, p) => Sala.compara(p.x, m) > 0 ? p.x : m, Sala.chave(P));
      const c = Sala.chave(P);
      if (Sala.compara(alta, c) > 0 && jogo(alta, c) <= 0) P = { ...P, m: alta.m + 1, r: P.r + 1 };
    }
    // 3. falta guardião: o primeiro da lista à vista assume, se ninguém disser que ainda ouve o guardião
    const falta = P.gu !== id && !visto;
    semEm = falta ? Math.max(semEm || agora, R.prova) : 0;    // sem internet, o tempo não conta
    if (falta && !sinc && R.visivel && firme >= T.ESTAVEL && meuLugar < 99) {
      const outros = R.pares.filter(p => !p.fora);
      const ouvem = outros.some(p => p.o && (p.o === P.gu || (Sala.chaveCerta(p.x) && Sala.compara(p.x, minha) >= 0 && !(p.s && jogo(p.x, minha) < 0))));
      const naFrente = outros.filter(p => Sala.pos(P, p.id) < meuLugar).length;
      if (!ouvem && agora - semEm >= T.FILA * naFrente && (!haNova || agora - semEm >= T.DESISTE)) {
        P = { ...P, m: Math.max(P.m, maior.m) + 1, gu: id, r: P.r + 1 };
        guardaEm = agora; semEm = 0; passei = 0;
      }
    }
    // 4. o dono voltou e já está com esta mesma mesa: passa para ele
    if (P.gu === id && id !== P.h && !sinc && agora - guardaEm >= T.DEVOLVE) {
      const d = R.pares.find(p => p.id === P.h && !p.fora && !p.s && Sala.chaveCerta(p.x));
      if (d && Sala.compara(d.x, Sala.chave(P)) === 0) { P = { ...P, m: P.m + 1, gu: P.h, r: P.r + 1 }; passei = agora; guardaEm = 0; }
    }
    if (passei && (P.gu === id || R.pares.some(p => p.id === P.gu && p.P && !Sala.maisVelha(p.P, P)))) passei = 0;
    // 5. alguém à vista está com mesa mais velha e não ouve guardião nenhum
    const agoraMinha = Sala.chave(P);
    const atras = R.pares.some(p => !p.fora && (!p.o || p.id === P.gu) && Sala.pos(P, p.id) < 99 && !(Sala.chaveCerta(p.x) && Sala.compara(p.x, agoraMinha) >= 0));
    atrasEm = atras ? atrasEm || agora : 0;
    return { ...E, P, sinc, semEm, guardaEm, passei, atrasEm, espera, esperou, topo, veio: !!veioDe };
  },
  // Este aparelho está com a mesa e pode mexer nela agora?
  guarda(E, R) {
    const P = E.P;
    if (!P || P.gu !== E.id || E.sinc) return false;
    if (P.gente.length < 2) return true;                       // só ele (e as máquinas): não há quem dispute
    return R.agora - E.guardaEm >= TEMPOS.ASSENTA && (R.visivel || R.agora - R.escondidoEm >= TEMPOS.SEGURA);
  },
  // Este aparelho deve mandar a mesa inteira? O guardião; quem passou a mesa ao dono, até ouvi-lo; e quem vê alguém com mesa velha
  // sem guardião à vista (ou que não o ouve há um tempo).
  publica(E, R) {
    const P = E.P;
    if (!P || E.sinc) return false;
    if (P.gu === E.id || E.passei) return true;
    const minha = Sala.chave(P);                               // o próprio guardião pode ser quem ficou para trás: aí não se espera
    const visto = R.pares.some(p => p.id === P.gu && !p.fora && Sala.chaveCerta(p.x) && Sala.compara(p.x, minha) >= 0);
    return !!E.atrasEm && Sala.pos(P, E.id) < 99 && (!visto || R.agora - E.atrasEm >= TEMPOS.ATRASADO);
  },
  // Quem está fora, e desde quando (Map id -> hora). Quem acabou de voltar aproveita a conta dos outros (f, em dezenas de segundos),
  // para o minuto do piloto não recomeçar a cada troca. Só conta quem este aparelho também não ouve.
  sumidos(antes, P, id, pares, agora) {
    const N = new Map();
    for (const g of P.gente) {
      if (g.id === id || pares.some(p => p.id === g.id && !p.fora)) continue;
      let desde = antes.has(g.id) ? antes.get(g.id) : agora;
      for (const p of pares) {
        const n = p.f && !p.fora && !p.s && Sala.pos(P, p.id) < 99 && Object.prototype.hasOwnProperty.call(p.f, g.id) ? p.f[g.id] : 0;
        if (Number.isInteger(n) && n > 0 && n < 1000) desde = Math.min(desde, agora - n * 10000);
      }
      N.set(g.id, desde);
    }
    return N;
  },
  contaSumidos(mapa, agora) {
    const f = {};
    for (const [id, desde] of mapa) if (agora - desde >= 10000) f[id] = Math.min(999, Math.floor((agora - desde) / 10000));
    return Object.keys(f).length ? f : null;
  },
  // O guardião que este aparelho ouve à vista (o). Vai na presença, para ninguém assumir por estar isolado.
  ouve: (E, R) => { const p = E.P && R.pares.find(q => q.id === E.P.gu && !q.fora); return p ? p.id : null; },

  // O trabalho do guardião numa volta: na espera, a lista de quem entrou; na partida, devolver o lugar de quem voltou, aplicar as jogadas
  // que chegaram e, se a mesa só espera quem está fora há muito tempo, pôr esse lugar no piloto.
  // o = {id, nome, t, minha (jogada deste aparelho), pares, sumidos: [desde quando cada assento está fora, ou 0], agora, ligado}
  trabalha(P, o) {
    if (!P.S) {
      if (!o.ligado) return P;                                 // sem internet aqui, ninguém sumiu
      return Sala.atualiza(P, [{ id: o.id, nm: o.nome, pc: o.pc, t: o.t }].concat(o.pares), o.agora);
    }
    const ctx = { agora: o.hora === undefined ? o.agora : o.hora };
    let N = P;
    const aVista = P.assentos.map((id, i) => id && (id === o.id || o.pares.some(p => p.id === id && !p.fora)) ? i : -1).filter(i => i >= 0);
    for (const i of aVista) if (N.S.eq[i].era === 'gente') N = Sala.mesa(N, o.id, { t: 'devolver', alvo: i }, { ...ctx, presentes: aVista });
    if (o.minha) N = Sala.recebe(N, o.id, o.minha, ctx);
    for (const p of o.pares) if (p.a) N = Sala.recebe(N, p.id, p.a, ctx);
    const l = N.S.leilao;
    if (l && l === (P.S.leilao || null) && o.leilaoDesde && o.agora - o.leilaoDesde >= (l.de < 0 ? TEMPOS.SEM_LANCE : TEMPOS.MARTELO)) N = Sala.mesa(N, o.id, { t: 'martelo', id: l.id, lance: l.lance }, ctx);
    const i = Sala.esperado(N.S);
    if (i >= 0 && N.S.eq[i].tipo === 'gente' && o.sumidos[i] && o.agora - o.sumidos[i] >= TEMPOS.PILOTO && !aVista.includes(i)) N = Sala.mesa(N, o.id, { t: 'assumir', alvo: i, mudo: true }, { ...ctx, ausentes: [i] });
    return N;
  },
  esperado: M.esperado,
  // Martelo, piloto e devolução. Só o guardião chama, e nenhum toque de tela chega aqui.
  mesa(P, id, a, ctx) {
    if (!P || !P.S || id !== P.gu) return P;
    const { S } = M.tenta(P.S, -1, a, 'mesa', ctx);
    return S === P.S ? P : { ...P, S };
  },

  // Sala de espera: fica quem está presente, na ordem em que chegou; quem some guarda o lugar por 60 s, marcado com fora.
  // Nome repetido, sala cheia e quem foi tirado são recusados com o motivo; tentativas diz a qual entrada a recusa responde.
  atualiza(P, presentes, agora = Date.now()) {
    if (P.S) return P;
    const recusas = {};
    const tentativas = {};
    const tirados = P.tirados || {};
    const vivos = new Map();
    const escondidos = new Set(presentes.filter(p => p.fora).map(p => p.id));
    const recusa = (p, motivo) => { recusas[p.id] = motivo; tentativas[p.id] = p.t; };
    for (const p of presentes) {
      const nome = limpaNome(p.nm);
      if (!ID.test(p.id) || !nome || p.id === P.h) continue;
      const q = { id: p.id, nome, t: Number.isInteger(p.t) ? p.t : 0, pc: Number.isInteger(p.pc) && p.pc >= 0 && p.pc < PECAS ? p.pc : -1 };
      if (Object.prototype.hasOwnProperty.call(tirados, q.id) && tirados[q.id] === q.t) recusa(q, 'tirado');
      else vivos.set(q.id, q);
    }
    const dono = presentes.find(p => p.id === P.h);
    const gente = [dono && Number.isInteger(dono.pc) && dono.pc !== P.gente[0].pc ? { ...P.gente[0], pc: dono.pc } : P.gente[0]];
    const entra = p => {
      if (gente.some(g => mesmoNome(g.nome, p.nome))) recusa(p, 'nome');
      else if (gente.length + P.maquinas >= MAX) recusa(p, 'cheia');
      else gente.push(p);
    };
    for (const g of P.gente.slice(1)) {
      // o mesmo nome por outro aparelho, com o antigo fora do ar: é a pessoa que voltou por outro navegador
      const outro = (!vivos.has(g.id) || escondidos.has(g.id)) && [...vivos.values()].find(x => !escondidos.has(x.id) && mesmoNome(x.nome, g.nome) && !P.gente.some(y => y.id === x.id));
      const p = outro || vivos.get(g.id);
      if (p) { vivos.delete(p.id); vivos.delete(g.id); entra(p); continue; }
      const fora = g.fora || agora;
      if (agora - fora < ESPERA_SALA) entra({ ...g, fora });
    }
    for (const p of vivos.values()) entra(p);
    const N = { ...P, gente: Sala.reparte(P.gente, gente), recusas, tentativas };      // ESCOLHA DO PERSONAGEM (4 de 4)
    return JSON.stringify(N) === JSON.stringify(P) ? P : N;
  },
  // Quem criou a sala tira alguém da espera. Vale para esta entrada: se foi engano, a pessoa entra de novo com o código.
  tira(P, id) {
    const g = !P.S && P.gente.find((x, i) => i > 0 && x.id === id);
    if (!g) return P;
    return { ...P, gente: P.gente.filter(x => x !== g), tirados: { ...P.tirados, [id]: g.t || 0 } };
  },

  comMaquinas(P, n) {
    if (P.S) return P;
    return { ...P, maquinas: Math.max(0, Math.min(MAX - P.gente.length, n | 0)) };
  },

  // Nomes das máquinas nunca repetem o de uma pessoa.
  nomesDeMaquina: (nomes, n) => R.NOMES.filter(x => !nomes.some(y => mesmoNome(x, y))).slice(0, n),

  // Os ajustes do modo criador, guardados por pessoa (a chave é o aparelho; m0, m1... são as máquinas) e, na hora de começar, postos na ordem dos lugares.
  chaves: P => P.gente.map(g => g.id).concat(Array.from({ length: P.maquinas }, (_, i) => 'm' + i)),
  // aj.tab = de que tabela são os números das casas. Sem ele, foi uma página de antes do tabuleiro de 64 casas: as casas passam para o de agora.
  ajHoje(aj) {
    const a = aj || {}, de = a.tab === undefined ? 3 : a.tab;
    if (de === M.TAB || !a.gente || typeof a.gente !== 'object' || !Object.prototype.hasOwnProperty.call(M.TEMA.tabelas, de)) return { ...a, tab: M.TAB };
    return { ...a, tab: M.TAB, gente: Object.fromEntries(Object.entries(a.gente).map(([k, g]) => [k, g && typeof g === 'object' ? { ...g, ...(g.alvo ? { alvo: M.passa(g.alvo, de, M.TAB) } : {}), ...(g.casas ? { casas: M.passa(g.casas, de, M.TAB) } : {}) } : g])) };
  },
  ajustes(aj, chaves, rit) {                                     // rit = o ritmo das regras, para quando o administrador não escolheu outro
    const casas = v => Array.isArray(v) ? v : [];                // o motor confere uma a uma, pelo tabuleiro da partida nova
    const a = Sala.ajHoje(aj), g = k => (a.gente && Object.prototype.hasOwnProperty.call(a.gente, k) && a.gente[k]) || {};
    return { criador: true, tab: a.tab, saldo: a.saldo, volta: a.volta, alug: a.alug, ritmo: a.ritmo === undefined ? rit : a.ritmo, parada: a.parada, pote: a.pote, fecha: a.fecha, casas: a.casas, mostra: a.mostra, revela: a.revela, sx: chaves.map(k => g(k).sx || 10), alvo: chaves.map(k => casas(g(k).alvo)), larg: chaves.map(k => ({ rs: g(k).rs, casas: casas(g(k).casas) })) };
  },

  comeca(P, semente, agora) {
    const nomes = P.gente.map(g => g.nome);
    const todos = nomes.concat(Sala.nomesDeMaquina(nomes, P.maquinas));
    const pc = Sala.pecas(P.gente, todos.length);
    const eq = todos.map((nome, i) => ({ nome, cor: pc[i], peca: pc[i], tipo: i < nomes.length ? 'gente' : 'maquina', ...(i < nomes.length ? {} : { nivel: (P.op.niveis || [])[i - nomes.length] }) }));
    const S = M.nova({ eq, op: { ...P.op, juntos: false, ...(P.op.criador ? Sala.ajustes(P.op.aj, Sala.chaves(P), P.op.rit) : {}) }, semente, agora });
    return { ...P, g: P.g + 1, gente: P.gente.map(g => ({ id: g.id, nome: g.nome, pc: g.pc })), recusas: {}, tentativas: {}, tirados: {}, assentos: P.gente.map(g => g.id).concat(Array(P.maquinas).fill(null)), S };
  },

  // Mesmos participantes, partida nova. Quem tinha virado máquina por ter saído volta a ser gente.
  deNovo(P, semente, agora) {
    const eq = P.S.eq.map(e => ({ nome: e.nome, cor: e.cor, peca: e.peca, tipo: e.era || e.tipo, nivel: e.nivel }));
    const S = M.nova({ eq, op: { ...P.op, ...P.S.op, juntos: false }, semente, agora });      // a mesma mesa, com os mesmos ajustes
    return { ...P, g: P.g + 1, S };
  },

  voltaParaSala: P => ({ ...P, g: P.g + 1, S: null, assentos: null, recusas: {}, tentativas: {}, tirados: {} }),

  assento: (P, id) => P && P.assentos && typeof id === 'string' ? P.assentos.indexOf(id) : -1,

  // A porta única das jogadas de gente. id = aparelho que mandou; a = {n, g, t, ...}.
  // Cada pedido tem um número que só cresce e é processado uma vez só: o resultado fica em P.feito[id] = {n, e}, que anda junto com a mesa.
  // Assim o aparelho repete o pedido até ver a resposta, e nem repetição, nem troca de guardião, faz a jogada valer duas vezes ou sumir calada.
  // Devolve o MESMO P se não há nada novo.
  recebe(P, id, a, ctx) {
    if (!P || !P.S || !a || typeof a !== 'object' || a.g !== P.g || !Number.isSafeInteger(a.n) || a.n < 1 || (ctx && Number.isFinite(ctx.agora) && a.n > ctx.agora + 31536e6)) return P;
    const quem = Sala.assento(P, id);
    if (quem < 0) return P;
    const f = Object.prototype.hasOwnProperty.call(P.feito, id) ? P.feito[id] : null;
    if (f && a.n <= f.n) return P;
    if (!M.ACOES.includes(a.t)) return P;                      // martelo, assumir e devolver nunca chegam por aqui
    const limpa = { t: a.t };
    for (const k of ['tk', 'casa', 'de', 'id', 'valor', 'para', 'da', 'quer']) if (a[k] !== undefined) limpa[k] = a[k];
    const { S, erro } = M.tenta(P.S, quem, limpa, 'gente', ctx);
    return { ...P, S, feito: { ...P.feito, [id]: { n: a.n, e: erro } } };
  },

  // Jogada decidida pelo robô, no aparelho do guardião.
  maquina(P, jogada, ctx) {
    const { S } = M.tenta(P.S, jogada.quem, jogada.acao, 'maquina', ctx);
    return S === P.S ? P : { ...P, S };
  },

  // O botão de quem criou a sala: a máquina assume o lugar de quem está fora. Se quem criou também está fora, o botão é de quem guarda a mesa (Sala.mesa confere).
  troca(P, id, alvo, ausentes, ctx) {
    if (!P || !P.S || (id !== P.h && !ausentes.includes(P.assentos.indexOf(P.h)))) return P;
    return Sala.mesa(P, id, { t: 'assumir', alvo }, { ...ctx, ausentes });
  },

  // A pessoa voltou por outro aparelho, com o mesmo nome. Só com o toque de quem criou a sala, e só se o aparelho antigo sumiu.
  outroAparelho(P, id, assento, novo, presentes) {
    if (!P || !P.S || id !== P.h || assento < 1 || !P.assentos[assento] || presentes.includes(P.assentos[assento])) return P;
    if (!ID.test(novo) || P.assentos.includes(novo)) return P;
    const antigo = P.assentos[assento];
    return { ...P, assentos: P.assentos.map((x, i) => i === assento ? novo : x), gente: P.gente.map(g => g.id === antigo ? { ...g, id: novo } : g), feito: Sala.semFeito(P, antigo) };
  },

  // Quem chegou com a partida andando ganha um lugar, e só com o toque de quem criou a sala: o da primeira máquina
  // ou, sem máquina, o de alguém fora do ar (ausentes, confirmado pela rede). Devolve o assento, ou -1.
  lugarLivre(P, ausentes) {
    if (!P || !P.S || !P.assentos || P.S.fase === 'fim') return -1;
    const m = P.gente.length;                                  // gente vem antes das máquinas, na mesma ordem dos assentos
    if (P.assentos[m] === null && P.S.eq[m] && P.S.eq[m].tipo === 'maquina' && !P.S.eq[m].era && P.S.vivo[m]) return m;
    const f = ausentes.find(i => i > 0 && i < m && P.assentos[i] && P.S.vivo[i]);
    return f === undefined ? -1 : f;
  },
  // Só entrega o lugar. No da máquina, quem passa o assento de máquina para gente é o motor (ação devolver), com a presença confirmada.
  daLugar(P, id, assento, novo, nome, ausentes) {
    nome = limpaNome(nome);
    if (!P || !P.S || id !== P.h || !ID.test(novo) || novo === P.h || P.assentos.includes(novo) || !nome) return P;
    if (assento < 1 || assento !== Sala.lugarLivre(P, ausentes)) return P;
    if (P.S.eq.some((e, i) => i !== assento && mesmoNome(e.nome, nome))) return P;
    const daMaquina = P.assentos[assento] === null;
    const antigo = P.assentos[assento];
    const eq = P.S.eq.map((e, i) => i !== assento ? e : daMaquina ? { ...e, nome, era: 'gente' } : { ...e, nome });
    const gente = P.gente.slice();
    gente[assento] = { id: novo, nome, pc: P.S.eq[assento].peca };
    return { ...P, gente, maquinas: P.maquinas - (daMaquina ? 1 : 0), assentos: P.assentos.map((x, i) => i === assento ? novo : x), feito: Sala.semFeito(P, antigo), S: { ...P.S, v: P.S.v + 1, eq } };
  },

  // O que chega da rede, ou do que ficou guardado, só entra se tiver a forma esperada.
  formaCerta(X) {
    try {
      const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
      if (!X || typeof X !== 'object' || !CODIGO.test(X.cod) || !ID.test(X.h) || !ID.test(X.gu) || ![X.m, X.r, X.g].every(v => int(v, 0, 1e9))) return false;
      if (!Array.isArray(X.gente) || !X.gente.length || X.gente.length > MAX || !X.gente.every(g => g && ID.test(g.id) && typeof g.nome === 'string' && g.nome && g.nome.length <= 40 && (g.pc === undefined || int(g.pc, -1, PECAS - 1))) || X.gente[0].id !== X.h) return false;
      if (new Set(X.gente.map(g => g.id)).size !== X.gente.length || !int(X.maquinas, 0, MAX)) return false;
      const op = X.op;
      if (!op || !['classica', 'rapida'].includes(op.regra) || !M.FINS.includes(op.fim) || !int(op.minutos, 5, 600) || !int(op.nivel, 0, 2) || ![undefined, true, false].includes(op.criador)) return false;
      if (!(op.falidos === undefined || int(op.falidos, 1, MAX - 1)) || !(op.rodadas === undefined || int(op.rodadas, 5, 200)) || !(op.alta === undefined || op.alta === 0 || int(op.alta, 2, 100))) return false;
      if (!(op.niveis === undefined || Array.isArray(op.niveis) && op.niveis.length <= MAX && op.niveis.every(x => x === null || int(x, 0, 2)))) return false;
      if (op.aj !== undefined && !(op.aj && typeof op.aj === 'object' && JSON.stringify(op.aj).length < 6000)) return false;
      const caixa = o => !!o && typeof o === 'object' && !Array.isArray(o);
      if (![X.recusas, X.tentativas, X.tirados, X.feito].every(caixa)) return false;
      if (!Object.values(X.feito).every(f => f && Number.isSafeInteger(f.n) && typeof f.e === 'string')) return false;
      if (X.S === null) return X.assentos === null;
      if (!M.valido(X.S) || !Array.isArray(X.assentos) || X.assentos.length !== X.S.eq.length || !X.assentos.every(a => a === null || ID.test(a))) return false;
      const ids = X.assentos.filter(Boolean);
      return new Set(ids).size === ids.length && ids.length === X.gente.length && X.gente.every((g, i) => X.assentos[i] === g.id);
    } catch { return false; }
  },

  semFeito(P, id) { const f = { ...P.feito }; delete f[id]; return f; },

  // Um aparelho por identidade: enquanto o primeiro que usou um id estiver vivo, outro com o mesmo id é ignorado.
  filtraPares(peers, cod, meuId, donos) {
    const vivos = new Set(peers.map(p => p.peer));
    for (const [id, peer] of donos) if (!vivos.has(peer)) donos.delete(id);
    const pares = new Map();
    for (const p of peers) {
      const q = p.presence;
      if (p.isMe || !q || !cod || q.j !== cod || typeof q.id !== 'string' || !ID.test(q.id) || q.id === meuId) continue;
      if (!donos.has(q.id)) donos.set(q.id, p.peer);
      if (donos.get(q.id) === p.peer) pares.set(q.id, q);
    }
    return [...pares.values()];
  },
};

if (typeof module !== 'undefined' && module.exports) { module.exports = Sala; return; }
raiz.Sala = Sala;

/* ---------- 2. a ligação entre os celulares ---------- */

// Três serviços públicos ao mesmo tempo: basta um funcionar. O terceiro usa a porta comum da internet, para o Wi-Fi que fecha as outras.
const SERVICOS = raiz.DONOS_SERVICOS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
const RAIZ = 'donos-da-rua/v2/';                                // v1 = forma das mensagens: muda se uma página antiga não puder entender a nova
const LIMITE = 90000;                                          // tamanho máximo de uma mensagem aceita

// Identidade desta aba na ligação: continua a mesma se a página recarregar.
const eu = (() => {
  let v = null;
  try { v = sessionStorage.getItem('donos/aba'); } catch { /* sem armazenamento */ }
  if (!/^[0-9a-f]{16}$/.test(v || '')) {
    v = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
    try { sessionStorage.setItem('donos/aba', v); } catch { /* sem armazenamento */ }
  }
  return v;
})();
let meu = {};
let canal = '';
let n = Date.now();                                            // sempre cresce, mesmo depois de recarregar
let ligado = false;
let ligada = null;
const gente = new Map();
const atrasos = new Map();                                     // a diferença entre o relógio de cada um e o daqui, medida com a ligação provada
const ouvePares = [];
const ouveRede = [];
const clientes = [];

// velho = o que se ouviu antes de a página ficar parada: não prova que a pessoa está aí agora
const pares = () => [{ peer: eu, isMe: true, presence: meu }, ...[...gente].filter(([, g]) => !g.velho).map(([peer, g]) => ({ peer, isMe: false, presence: g.cedo ? { ...g.p, cedo: 1 } : g.p }))];
const avisa = () => { const peers = pares(); ouvePares.forEach(f => f({ peers })); };

// Prova de que a ligação funciona de verdade: a volta de uma mensagem minha, ou uma nova de outro aparelho. Um iPhone que acorda
// pode achar que está ligado com a ligação já morta.
let prova = 0;                                                 // desde quando a ligação está provada (0 = não está)
let ouviu = Date.now();                                        // última prova
let desdeN = 0;                                                // só vale a volta de mensagem mandada depois desta
let firme = 0;                                                 // por quanto tempo a ligação valeu desde prova: cada silêncio conta 2 s no máximo, menos que uma batida
let acordouEm = 0;
const CALADA = 5500;                                           // sem prova nenhuma por esse tempo, a ligação não vale
const MUDO = 8000;                                             // serviço que não devolve nada por esse tempo é ligação morta
function provou(c, minha) {
  const agora = Date.now();
  if (minha) c.ecoEm = agora;
  else if (agora - acordouEm < 1500) return;                   // pode ser mensagem velha, que esperava na fila
  if (!prova || agora - ouviu > CALADA) { prova = agora; firme = 0; setTimeout(avisa); } else firme += Math.min(agora - ouviu, 2000);
  ouviu = agora;
}
function largaMortos() {
  if (!canal) return;
  for (const c of clientes) if (c.connected && Date.now() - (c.ecoEm || 0) > MUDO && c.stream) { c.ecoEm = Date.now(); c.stream.destroy(); }
}
let vigia = null;                                              // o jogo diz se esta aba ainda pode falar pela sala
function manda(extra) {
  if (!canal || (vigia && !vigia())) return;
  n = Math.max(n + 1, Date.now());                             // pelo relógio: a aba que retoma a sala fala mais alto que a que parou
  const t = JSON.stringify({ n, p: meu, ...extra });
  clientes.forEach(c => { if (c.connected) c.publish(RAIZ + canal + '/' + eu, t, { qos: 0 }); });
}

function chega(topico, dados, cliente) {
  const [c, quem] = topico.slice(RAIZ.length).split('/');
  if (c !== canal || !/^[0-9a-f]{16}$/.test(quem) || dados.length > LIMITE) return;
  if (quem === eu) {
    const m = /^\{"n":(\d+)/.exec(dados.slice(0, 30).toString());
    if (m && +m[1] > desdeN) provou(cliente, true);
    return;
  }
  let d;
  try { d = JSON.parse(dados.toString()); } catch { return; }
  if (!d || typeof d !== 'object' || !Number.isInteger(d.n)) return;
  const g = gente.get(quem);
  if (g && d.n <= g.n) return;                                 // repetida (veio pelos dois serviços) ou atrasada
  if (d.sai) { if (gente.delete(quem)) avisa(); return; }
  if (!d.p || typeof d.p !== 'object') return;
  if (!g && gente.size >= 24) return;
  if (d.db && g && !g.velho) return;                           // a mesa guardada no banco é de quem está aqui: vale o que ele mesmo manda
  if (!d.db) provou(cliente, false);
  // quem acorda recebe de uma vez o que ficou na fila enquanto a página dormia: a mesa serve, mas não prova que a pessoa está aí (cedo)
  const atraso = Date.now() - d.n, cedo = !!d.db || (!prova && atrasos.has(quem) && atraso - atrasos.get(quem) > 5000);      // a do banco também: serve a mesa, não a presença
  if (prova && !d.db) atrasos.set(quem, atrasos.has(quem) ? Math.min(atraso, atrasos.get(quem)) : atraso);
  const mudou = !g || g.velho || !!g.cedo !== cedo || JSON.stringify(g.p) !== JSON.stringify(d.p);
  gente.set(quem, { n: d.n, p: d.p, t: Date.now(), cedo });
  if (!g || g.velho || (d.p.s && !g.p.s)) setTimeout(manda, 40 + Math.random() * 160);         // chegou ou voltou alguém: conto o que tenho
  if (mudou) avisa();
}

function confereRede() {
  const v = clientes.some(c => c.connected);
  if (!v) { prova = 0; desdeN = n; }
  if (v !== ligado) { ligado = v; ouveRede.forEach(f => f(v)); }
}

function entra(c) {
  if (c === canal) return;
  if (canal) { manda({ sai: 1 }); clientes.forEach(x => x.unsubscribe(RAIZ + canal + '/+')); }
  canal = c;
  prova = 0; desdeN = n; ouviu = Date.now();
  clientes.forEach(x => { x.ecoEm = Date.now(); });
  gente.clear(); atrasos.clear();
  if (c) clientes.forEach(x => { if (x.connected) x.subscribe(RAIZ + c + '/+', { qos: 0 }, () => manda()); });
}

raiz.salaPublica = () => {
  if (ligada) return ligada;
  const daPagina = !raiz.mqtt && raiz.SalaClaude ? raiz.SalaClaude.cliente() : null;
  if (!raiz.mqtt && !daPagina) return null;
  for (const endereco of daPagina ? [''] : SERVICOS) {
    const c = daPagina || raiz.mqtt.connect(endereco, {
      clientId: 'donos_' + eu + '_' + clientes.length + '_' + Math.floor(Math.random() * 1e6).toString(36),
      clean: true, keepalive: 20, reconnectPeriod: 1500, connectTimeout: 8000, resubscribe: false, reconnectOnConnackError: true,
    });
    clientes.push(c);
    c.on('connect', () => { c.ecoEm = Date.now(); confereRede(); if (canal) c.subscribe(RAIZ + canal + '/+', { qos: 0 }, () => manda()); });
    c.on('message', (t, d) => chega(t, d, c));
    c.on('close', confereRede);
    c.on('offline', confereRede);
    c.on('error', () => {});
  }
  setInterval(() => {
    manda();
    const limite = Date.now() - EXPIRA;
    let foi = false;
    for (const [k, g] of gente) if (g.t < limite) { gente.delete(k); foi = true; }
    if (foi) avisa();
    largaMortos();
  }, 2500);
  addEventListener('pagehide', () => manda({ sai: 1 }));
  ligada = {
    connected: () => ligado,
    onPeers(f) { ouvePares.push(f); f({ peers: pares() }); },
    onConnection(f) { ouveRede.push(f); setTimeout(() => f(ligado)); },
    vigia(f) { vigia = f; },
    prova: () => Date.now() - ouviu > CALADA ? 0 : prova,      // desde quando a ligação está provada, sem falha (0 = não está)
    firme: () => firme,
    // A página voltou à vista ou ficou parada: nada do que se sabia vale até ouvir de novo. Não manda nada: quem manda é o jogo.
    acordou() {
      acordouEm = Date.now();
      prova = 0; desdeN = n; ouviu = acordouEm;
      for (const g of gente.values()) { g.velho = true; g.t = acordouEm; }
      clientes.forEach(c => { c.ecoEm = acordouEm - MUDO + 2500; if (!c.connected && !c.reconnecting && c.stream) c.stream.destroy(); });
      setTimeout(largaMortos, 2600);
    },
    presence(p) {
      for (const k in p) { if (p[k] === null) delete meu[k]; else meu[k] = p[k]; }
      meu = { ...meu };
      entra(typeof meu.j === 'string' && CODIGO.test(meu.j) ? meu.j : '');
      manda();
    },
  };
  return ligada;
};
})(typeof window !== 'undefined' ? window : globalThis);
