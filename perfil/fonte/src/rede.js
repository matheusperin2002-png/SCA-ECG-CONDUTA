// Cada um no seu celular. Duas partes:
//  1. Sala: a mesa da rede. É pura (roda no Node) e é a única porta para uma jogada que vem de fora.
//     O aparelho só diz "quero fazer isto"; quem descobre o assento é a tabela daqui, nunca a mensagem.
//     Dono (P.h) é quem criou a sala: nunca muda. Guardião (P.gu) é o aparelho que está com a mesa agora: quando ele sai da tela,
//     o próximo da lista que estiver à vista assume, e o mandato (P.m) sobe um. Quem decide isso é Sala.passo, também pura.
//  2. salaPublica: a ligação entre os celulares, sem conta e sem servidor próprio, por dois serviços públicos ao mesmo tempo
//     (se um cair, o outro segura). É a mesma ligação que já funcionou no jogo de ontem.
(function (raiz) {
'use strict';
const M = typeof module !== 'undefined' && module.exports ? require('./motor.js') : raiz.Motor;
const R = typeof module !== 'undefined' && module.exports ? require('./robo.js') : raiz.Robo;

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';                     // sem I nem O, que confundem com 1 e 0
const CODIGO = /^[A-HJ-NP-Z]{4}$/;
const ID = /^[0-9a-f]{12}$/;
const MAX = M.MAX_PARTICIPANTES;
const DEGRAUS = [6, 8, MAX];                                   // até quantos cabiam em cada página que já esteve no ar; a de 6 não manda mx
const MAX_ANTIGO = DEGRAUS[0];
const MAX_NOME = 14;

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
const chaveNome = n => M.normaliza(limpaNome(n)) || limpaNome(n).toLowerCase();
const mesmoNome = (a, b) => chaveNome(a) === chaveNome(b);

/* ---------- 1. a mesa ---------- */

const Sala = {
  LETRAS, CODIGO, MAX, MAX_ANTIGO, DEGRAUS, MAX_NOME, corta, limpaNome, mesmoNome,

  TEMPOS,

  nova: (cod, id, nome, op) => ({ cod, h: id, gu: id, m: 0, r: 0, g: 0, gente: [{ id, nome: limpaNome(nome), mx: MAX }], maquinas: 0, op, recusas: {}, tentativas: {}, tirados: {}, assentos: null, S: null }),

  /* Página antiga no meio da sala. mx = até quantos participantes a página daquele celular entende: vai na presença e, na lista da sala, ao lado
     do nome. Quem não manda mx está com a primeira página, que recusa mesa com mais de 6; a segunda manda mx 8 e recusa mais de 8. Por isso:
      - com alguém de página antiga na lista, a sala para no que a página dele entende, e tudo que ele recebe continua igual ao que ele conhece;
      - numa sala maior, quem chega com a página antiga não entra, e não é ouvido em nada. A mesa de verdade vai num campo que ele não lê (G com
        mais de 6, T com mais de 8), e no campo que ele lê vai um aviso: uma mesa vazia com uma carta que não existe, que faz a página antiga
        dizer "versão diferente do jogo" e mostrar Recarregar. */
  total: P => P.assentos ? P.assentos.length : P.gente.length + P.maquinas,
  nivel: p => p && Number.isInteger(p.mx) && p.mx > MAX_ANTIGO ? Math.min(p.mx, MAX) : MAX_ANTIGO,
  pede: n => DEGRAUS.find(d => n <= d) || MAX,                 // o que a página tem de entender para estar numa mesa de n
  entende: (p, P) => !!p && Sala.nivel(p) >= Sala.pede(Sala.total(P)),
  limite(P) { const menor = Math.min(...P.gente.map(Sala.nivel)); return Sala.total(P) > menor ? MAX : menor; },
  // Os aparelhos que contam para esta mesa. Sem mesa ainda, a página antiga só é ouvida se ninguém mostrar uma mesa maior do que ela entende.
  ouvidos(P, pares) {
    const pede = P ? Sala.pede(Sala.total(P)) : pares.reduce((x, p) => p.P && Sala.entende(p, p.P) ? Math.max(x, Sala.pede(Sala.total(p.P))) : x, MAX_ANTIGO);
    return pede > MAX_ANTIGO ? pares.filter(p => Sala.nivel(p) >= pede) : pares;
  },
  // O que vai na presença de quem manda a mesa: {P, G, T}.
  embrulha(P, pares) {
    // quem não pôde ser o próximo também precisa do aviso, até sair da lista das recusas: a página dele não conhece esse motivo
    const velhas = P.S ? [] : pares.filter(p => P.recusas && P.recusas[p.id] === 'velha').map(Sala.nivel);
    const pede = Math.max(Sala.pede(Sala.total(P)), velhas.length ? Sala.pede(Math.max(...velhas) + 1) : 0);
    const aviso = teto => { const a = pares.filter(p => Sala.nivel(p) === teto && typeof p.id === 'string'); return a.length ? Sala.avisoDeVersao(P, a, teto) : null; };
    if (pede === 6) return { P, G: null, T: null };
    if (pede === 8) return { P: aviso(6), G: P, T: null };
    return { P: aviso(6), G: aviso(8), T: P };
  },
  desembrulha: p => p && p.T ? { ...p, P: p.T } : p && p.G ? { ...p, P: p.G } : p,
  avisoDeVersao(P, antigas, teto) {
    const gu = Math.min(teto - 1, Math.max(0, Sala.pos(P, P.gu) % 99));
    const gente = P.gente.slice(0, teto).map(g => ({ id: g.id, nome: g.nome }));
    if (gente[gu]) gente[gu].id = P.gu;                        // quem está com a mesa tem de estar na lista, senão a página antiga não aceita
    // se a página antiga pegou a mesa sozinha enquanto ninguém estava ali, o mandato dela pode ser maior: o aviso passa na frente
    const m = antigas.reduce((x, p) => Sala.chaveCerta(p.x) ? Math.max(x, p.x.u === P.gu ? p.x.m : p.x.m + 1) : x, P.m || 0);
    const vazio = Array(teto).fill(0);
    const S = { v: P.S ? P.S.v : 0, oral: false, casas: M.TAMANHOS.curta, interroga: [], semente: 'versao', nivel: 1, anf: 0, eq: vazio.map(() => ({ nome: '', cor: '#fff', tipo: 'gente' })), pos: vazio, fichas: vazio,
      monte: ['versao'], mi: 0, usadasMonte: [], embaralhos: 0, sorteadas: 0, rod: 1, med: 0, vez: 1, fase: 'sorteio', carta: null, evento: null, palpite: null, fichaDe: -1, res: null, bonus: null, fim: null, ant: { id: 'versao', quem: -1 }, hist: [] };
    return { [teto === 6 ? 'aviso' : 'aviso8']: 1, cod: P.cod, h: P.h, gu: P.gu, m, r: P.r || 0, g: P.g, gente, maquinas: 0, op: P.op, recusas: {}, tentativas: {}, tirados: {}, assentos: [P.h, ...antigas.map(p => p.id)].slice(0, teto), S };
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

  // Um passo do aparelho na troca de guardião. Não mexe em E: devolve o novo.
  // E = o que este aparelho sabe do próprio papel: {id, cod, dono, P, sinc (desde quando está voltando, ou 0), semEm (desde quando falta
  //     guardião), guardaEm (quando pegou a mesa), passei (passou a mesa ao dono e ainda não o ouviu), atrasEm}
  // R = o que ele vê agora: {agora, visivel, escondidoEm, prova (desde quando a ligação está provada; 0 = não está), ouviu (a última prova), pares: presenças ouvidas}
  passo(E, R) {
    const T = TEMPOS;
    const { id } = E;
    const agora = R.agora;
    let { P, sinc, semEm, guardaEm, passei, atrasEm } = E;
    const guardiaoVisto = Q => Q && R.pares.find(p => p.id === Q.gu && !p.fora) || null;
    // 1. fica com a mesa mais nova
    const ouvindo = !!guardiaoVisto(P);
    let veioDe = '';
    for (const p of R.pares) if (p.P && Sala.mesaVale(P && E.P, p, E.cod, E.dono, ouvindo) && (!P || Sala.maisVelha(P, p.P))) { P = p.P; veioDe = p.id; }
    if (!P) return { ...E, P: null, semEm: 0, veio: false };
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
    const visto = guardiaoVisto(P);
    const provado = R.prova > 0;
    // há quanto tempo a ligação vale de verdade: até a última notícia, não até agora (ela pode ter caído de novo sem ninguém perceber)
    const firme = provado ? (R.ouviu === undefined ? agora : R.ouviu) - R.prova : -1;
    // 2. voltando: só escuta, até saber que a mesa que tem é a que vale
    // a desistência conta de quando a ligação voltou, não de quando caiu: sem internet não dava para ouvir a mesa nova.
    // Com a página escondida não se desiste: os outros não repetem a mesa para quem está fora, e ninguém está olhando.
    const desiste = R.visivel && agora - Math.max(sinc, R.prova) >= T.DESISTE;
    if (sinc) {
      if (P.gente.length < 2) sinc = 0;                        // ninguém mais podia estar com a mesa
      else if (!eu && provado && visto && visto.P && !visto.s && (!haNova || desiste)) sinc = 0;
      else if (firme >= T.VOLTA && agora - sinc >= T.VOLTA && (!(haNova || adiante) || desiste)) {
        sinc = 0;
        if (eu) { guardaEm = agora; if (maior !== minha) P = { ...P, m: maior.m + 1, r: P.r + 1 }; }
      }
    }
    if (eu && !sinc) {
      const alta = R.pares.filter(p => p.s && !p.fora && Sala.pos(P, p.id) < 99 && Sala.chaveCerta(p.x)).reduce((m, p) => Sala.compara(p.x, m) > 0 ? p.x : m, Sala.chave(P));
      const c = Sala.chave(P);
      if (Sala.compara(alta, c) > 0 && jogo(alta, c) <= 0) P = { ...P, m: alta.m + 1, r: P.r + 1 };
    }
    // 3. falta guardião: o primeiro da lista à vista assume, se ninguém disser que ainda ouve o guardião
    const falta = P.gu !== id && !visto;
    semEm = falta ? semEm || agora : 0;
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
    return { ...E, P, sinc, semEm, guardaEm, passei, atrasEm, veio: !!veioDe };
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
  trabalha(P, o, ctx) {
    if (!P.S) {
      if (!o.ligado) return P;                                 // sem internet aqui, ninguém sumiu
      return Sala.atualiza(P, [{ id: o.id, nm: o.nome, t: o.t, mx: MAX }].concat(o.pares), o.agora);
    }
    let N = P;
    const aVista = P.assentos.map((id, i) => id && (id === o.id || o.pares.some(p => p.id === id && !p.fora)) ? i : -1).filter(i => i >= 0);
    for (const i of aVista) if (N.S.eq[i].era === 'gente') N = Sala.mesa(N, o.id, 'devolver', i, aVista, ctx);
    const vozes = [[o.id, o.minha], ...o.pares.map(p => [p.id, p.a])].filter(x => x[1]);
    N = Sala.chama(N, vozes, ctx);                             // ficha e número no mesmo instante: a ficha vem antes
    for (const [id, a] of vozes) if (a.t !== 'ficha') N = Sala.recebe(N, id, a, ctx);
    N = Sala.chama(N, vozes, ctx);
    const i = Sala.esperado(N.S);
    if (i >= 0 && N.S.eq[i].tipo === 'gente' && o.sumidos[i] && o.agora - o.sumidos[i] >= TEMPOS.PILOTO && !aVista.includes(i)) N = Sala.mesa(N, o.id, 'assumir', i, [i], ctx);
    return N;
  },
  // O assento sem o qual a mesa não anda (quem só poderia usar uma ficha azul não segura ninguém).
  esperado(S) {
    if (S.fase === 'fim') return -1;
    if (S.fase === 'numero') return S.vez;
    const q = M.quemAge(S);
    return q.length ? q[0] : -1;
  },
  // Piloto e devolução. Só o guardião chama, e nenhum toque de tela chega aqui.
  mesa(P, id, t, alvo, confirmados, ctx) {
    if (!P || !P.S || id !== P.gu) return P;
    const S = M.aplica(P.S, -1, { t, alvo, v: P.S.v, ...(t === 'assumir' ? { mudo: true } : {}) }, 'mesa', { ...ctx, [t === 'assumir' ? 'ausentes' : 'presentes']: confirmados });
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
    const total = Sala.total(P);
    for (const p of presentes) {
      const nome = limpaNome(p.nm);
      if (!ID.test(p.id) || !nome || p.id === P.h) continue;
      const q = { id: p.id, nome, t: Number.isInteger(p.t) ? p.t : 0, ...(Sala.nivel(p) > MAX_ANTIGO ? { mx: p.mx } : {}) };
      if (Object.prototype.hasOwnProperty.call(tirados, q.id) && tirados[q.id] === q.t) recusa(q, 'tirado');
      else vivos.set(q.id, q);
    }
    const dono = presentes.find(p => p.id === P.h);             // a página de quem criou a sala também pode ter mudado de versão
    const { mx, ...semMx } = P.gente[0];
    const gente = [!dono || Sala.nivel(dono) < total || Sala.nivel(dono) === Sala.nivel({ mx }) ? P.gente[0] : Sala.nivel(dono) > MAX_ANTIGO ? { ...semMx, mx: dono.mx } : semMx];
    const entra = p => {
      const n = gente.length + P.maquinas;
      const cabe = Sala.nivel(p) >= Math.max(n + 1, total);      // a página dele entende a mesa com ele dentro
      const menor = Math.min(...gente.map(Sala.nivel));
      const haAntiga = total <= menor && n + 1 > menor;         // com mais um, a sala fica maior do que entende alguém que já está nela
      if (gente.some(g => mesmoNome(g.nome, p.nome))) recusa(p, 'nome');
      else if (n >= MAX || (haAntiga && !cabe)) recusa(p, 'cheia');
      else if (!cabe) recusa(p, 'velha');
      else if (haAntiga) recusa(p, 'antiga');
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
    const N = { ...P, gente, recusas, tentativas };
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
    return { ...P, maquinas: Math.max(0, Math.min(Sala.limite(P) - P.gente.length, n | 0)) };
  },

  // Nomes das máquinas nunca repetem o de uma pessoa.
  nomesDeMaquina: (nomes, n) => R.NOMES.filter(x => !nomes.some(y => mesmoNome(x, y))).slice(0, n),

  comeca(P, cores, semente, vistas, ctx) {
    const nomes = P.gente.map(g => g.nome);
    const todos = nomes.concat(Sala.nomesDeMaquina(nomes, P.maquinas));
    const eq = todos.map((nome, i) => ({ nome, cor: cores[i], tipo: i < nomes.length ? 'gente' : 'maquina' }));
    const S = M.nova({ eq, oral: false, tamanho: P.op.tamanho, nivel: P.op.nivel, cats: P.op.cats, virada: P.op.virada, semente, vistas, anf: 0 }, ctx);
    return { ...P, g: P.g + 1, gente: P.gente.map(g => ({ id: g.id, nome: g.nome, ...(g.mx ? { mx: g.mx } : {}) })), recusas: {}, tentativas: {}, tirados: {}, assentos: P.gente.map(g => g.id).concat(Array(P.maquinas).fill(null)), S };
  },

  // Mesmas equipes, partida nova.
  deNovo(P, semente, vistas, ctx) {
    const eq = P.S.eq.map(e => ({ nome: e.nome, cor: e.cor, tipo: e.era || e.tipo }));
    const S = M.nova({ eq, oral: false, tamanho: P.op.tamanho, nivel: P.op.nivel, cats: P.op.cats, virada: P.op.virada, semente, vistas, anf: 0 }, ctx);
    return { ...P, g: P.g + 1, S };
  },

  voltaParaSala: P => ({ ...P, g: P.g + 1, S: null, assentos: null, recusas: {}, tentativas: {}, tirados: {} }),

  assento: (P, id) => P && P.assentos && typeof id === 'string' ? P.assentos.indexOf(id) : -1,

  // A porta única das jogadas de gente. id = aparelho que mandou. Devolve o MESMO P se a jogada não vale.
  recebe(P, id, a, ctx) {
    if (!P || !P.S || !a || typeof a !== 'object' || a.g !== P.g || (a.m || 0) !== (P.m || 0)) return P;
    const quem = Sala.assento(P, id);
    if (quem < 0) return P;
    if (a.quem !== undefined && a.quem !== quem) return P;     // mensagem que diz ser de outro assento
    if (!M.ACOES.includes(a.t)) return P;                      // assumir e devolver nunca chegam por aqui
    // o pedido da ficha azul fica de pé enquanto a carta é a mesma: a mesa pode ter andado desde que a pessoa tocou
    const dePe = a.t === 'ficha' && a.c === P.S.sorteadas && Number.isInteger(a.v) && a.v <= P.S.v;
    const limpa = { t: a.t, v: dePe ? P.S.v : a.v };
    for (const k of ['n', 'alvo', 'texto', 'certo']) if (a[k] !== undefined) limpa[k] = a[k];
    const S = M.aplica(P.S, quem, limpa, 'gente', ctx);
    return S === P.S ? P : { ...P, S };
  },

  // Ficha azul: chegou a hora (logo antes de um número) e há pedido de pé? Ele entra já, antes que alguém escolha.
  // vozes = [[aparelho, o que ele quer fazer]]. De vários, vale quem pediu primeiro (d); no empate, quem joga antes.
  chama(P, vozes, ctx) {
    if (!P || !P.S || P.S.fase !== 'numero') return P;
    const n = P.S.eq.length;
    const desde = a => Number.isInteger(a.d) ? a.d : Infinity;
    const fila = vozes.filter(([, a]) => a && typeof a === 'object' && a.t === 'ficha').map(([id, a]) => ({ id, a, d: desde(a), longe: (Sala.assento(P, id) - P.S.vez + n) % n }))
      .sort((x, y) => (x.d === y.d ? 0 : x.d - y.d) || x.longe - y.longe);
    for (const x of fila) {
      const N = Sala.recebe(P, x.id, x.a, ctx);
      if (N !== P) return N;
    }
    return P;
  },

  // Jogada decidida pelo robô, no aparelho do guardião.
  maquina(P, jogada, ctx) {
    const S = M.aplica(P.S, jogada.quem, jogada.acao, 'maquina', ctx);
    return S === P.S ? P : { ...P, S };
  },

  troca(P, id, t, alvo, confirmados, ctx) {
    if (!P || !P.S || id !== P.h) return P;
    const S = M.aplica(P.S, Sala.assento(P, id), { t, alvo, v: P.S.v }, 'gente', { ...ctx, [t === 'assumir' ? 'ausentes' : 'presentes']: confirmados });
    return S === P.S ? P : { ...P, S };
  },

  // A pessoa voltou por outro aparelho, com o mesmo nome. Só com o toque de quem criou a sala, e só se o aparelho antigo sumiu.
  outroAparelho(P, id, assento, novo, presentes, mx = 0) {
    if (!P || !P.S || id !== P.h || assento < 1 || !P.assentos[assento] || presentes.includes(P.assentos[assento])) return P;
    if (!ID.test(novo) || P.assentos.includes(novo) || !Sala.entende({ mx }, P)) return P;
    const antigo = P.assentos[assento];
    return { ...P, assentos: P.assentos.map((x, i) => i === assento ? novo : x), gente: P.gente.map(g => g.id === antigo ? Sala.pessoa(novo, g.nome, mx) : g) };
  },

  // Quem chegou com a partida andando ganha um lugar, e só com o toque de quem criou a sala: o da primeira máquina
  // ou, sem máquina, o de alguém fora do ar (ausentes, confirmado pela rede). Devolve o assento, ou -1.
  lugarLivre(P, ausentes) {
    if (!P || !P.S || !P.assentos || P.S.fase === 'fim') return -1;
    const m = P.gente.length;                                  // gente vem antes das máquinas, na mesma ordem dos assentos
    if (P.assentos[m] === null && P.S.eq[m] && P.S.eq[m].tipo === 'maquina' && !P.S.eq[m].era) return m;
    const f = ausentes.find(i => i > 0 && i < m && P.assentos[i]);
    return f === undefined ? -1 : f;
  },
  // Só entrega o lugar. No da máquina, quem passa o assento de máquina para gente é o motor (ação devolver), com a presença confirmada.
  daLugar(P, id, assento, novo, nome, ausentes, mx = 0) {
    nome = limpaNome(nome);
    if (!P || !P.S || !Sala.entende({ mx }, P) || id !== P.h || !ID.test(novo) || novo === P.h || P.assentos.includes(novo) || !nome) return P;
    if (assento < 1 || assento !== Sala.lugarLivre(P, ausentes)) return P;
    if (P.S.eq.some((e, i) => i !== assento && mesmoNome(e.nome, nome))) return P;
    const daMaquina = P.assentos[assento] === null;
    const eq = P.S.eq.map((e, i) => i !== assento ? e : daMaquina ? { ...e, nome, era: 'gente' } : { ...e, nome });
    const gente = P.gente.slice();
    gente[assento] = Sala.pessoa(novo, nome, mx);
    return { ...P, gente, maquinas: P.maquinas - (daMaquina ? 1 : 0), assentos: P.assentos.map((x, i) => i === assento ? novo : x), S: { ...P.S, v: P.S.v + 1, eq } };
  },

  pessoa: (id, nome, mx) => ({ id, nome, ...(Sala.nivel({ mx }) > MAX_ANTIGO ? { mx } : {}) }),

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
const SERVICOS = raiz.PERFIL_SERVICOS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
const RAIZ = 'perfil-da-virada/v1/';
const LIMITE = 90000;                                          // tamanho máximo de uma mensagem aceita

// Identidade desta aba na ligação: continua a mesma se a página recarregar.
const eu = (() => {
  let v = null;
  try { v = sessionStorage.getItem('perfil-virada/aba'); } catch { /* sem armazenamento */ }
  if (!/^[0-9a-f]{16}$/.test(v || '')) {
    v = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
    try { sessionStorage.setItem('perfil-virada/aba', v); } catch { /* sem armazenamento */ }
  }
  return v;
})();
let meu = {};
let canal = '';
let n = Date.now();                                            // sempre cresce, mesmo depois de recarregar
let ligado = false;
let ligada = null;
const gente = new Map();
const ouvePares = [];
const ouveRede = [];
const clientes = [];

// velho = o que se ouviu antes de a página ficar parada: não prova que a pessoa está aí agora
const pares = () => [{ peer: eu, isMe: true, presence: meu }, ...[...gente].filter(([, g]) => !g.velho).map(([peer, g]) => ({ peer, isMe: false, presence: g.p }))];
const avisa = () => { const peers = pares(); ouvePares.forEach(f => f({ peers })); };

// Prova de que a ligação funciona de verdade: a volta de uma mensagem minha, ou uma nova de outro aparelho. Um iPhone que acorda
// pode achar que está ligado com a ligação já morta.
let prova = 0;                                                 // desde quando a ligação está provada (0 = não está)
let ouviu = Date.now();                                        // última prova
let desdeN = 0;                                                // só vale a volta de mensagem mandada depois desta
let acordouEm = 0;
const CALADA = 5500;                                           // sem prova nenhuma por esse tempo, a ligação não vale
const MUDO = 8000;                                             // serviço que não devolve nada por esse tempo é ligação morta
function provou(c, minha) {
  const agora = Date.now();
  if (minha) c.ecoEm = agora;
  else if (agora - acordouEm < 1500) return;                   // pode ser mensagem velha, que esperava na fila
  if (!prova || agora - ouviu > CALADA) { prova = agora; setTimeout(avisa); }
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
  provou(cliente, false);
  const mudou = !g || g.velho || JSON.stringify(g.p) !== JSON.stringify(d.p);
  gente.set(quem, { n: d.n, p: d.p, t: Date.now() });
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
  gente.clear();
  if (c) clientes.forEach(x => { if (x.connected) x.subscribe(RAIZ + c + '/+', { qos: 0 }, () => manda()); });
}

raiz.salaPublica = () => {
  if (ligada) return ligada;
  if (!raiz.mqtt) return null;
  for (const endereco of SERVICOS) {
    const c = raiz.mqtt.connect(endereco, {
      clientId: 'perfil_' + eu + '_' + clientes.length + '_' + Math.floor(Math.random() * 1e6).toString(36),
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
    ouviu: () => ouviu,                                        // última notícia que provou a ligação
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
