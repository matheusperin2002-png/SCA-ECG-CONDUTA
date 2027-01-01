// Tenta burlar a trava de vez na regra: em toda fase, todo assento tenta toda ação, com as duas origens e versões velhas.
// Quem pode vem de uma tabela escrita aqui, à parte do motor (ESPEC, seção 4). Tudo que não está nela tem de ser recusado
// e o estado tem de ficar intacto (mesmo objeto, mesmo conteúdo).
const M = require('../src/motor.js');
const R = require('../src/robo.js');
const Sala = require('../src/rede.js');
const { carregaCartas } = require('./cartas.js');
const ctx = { cartas: Object.fromEntries(carregaCartas().map(c => [c.id, c])) };
let testes = 0;
let recusadas = 0;
let aceitas = 0;
const falhas = [];
const falha = m => { falhas.push(m); if (falhas.length < 20) console.log('FALHA', m); };

/* ---------- a tabela da ESPEC ---------- */
function permitidos(S, t) {
  const o = S.oral;
  const donosFicha = S.eq.map((_, i) => i).filter(i => S.fichas[i] > 0 && i !== S.vez && i !== S.med);
  const aberto = S.carta ? S.carta.abertas.length : 0;
  const vez = o ? S.med : S.vez;
  const T = {
    sorteio: { sortear: S.med },
    numero: { numero: vez, ficha: aberto ? (o ? (donosFicha.length ? S.med : null) : donosFicha) : null },
    escolha: { escolher: vez },
    perdeu: { ok: vez },
    palpite: o ? { julgar: S.med } : { palpite: S.vez, passar: S.vez },
    palpiteFicha: o ? { julgar: S.med } : { palpite: S.fichaDe, passar: S.fichaDe },
    julga: { julgar: S.med },
    bonusJulga: { julgar: S.med },
    fimRodada: { seguir: quemSegue(S) }, fimBonus: { seguir: quemSegue(S) },
    bonusNumero: S.bonus ? { numero: aberto < 5 ? (o ? S.med : S.bonus.de) : null, desistir: o ? S.med : S.bonus.de, [o ? 'julgar' : 'palpite']: aberto ? (o ? S.med : S.bonus.de) : null } : {},
    fim: {},
  }[S.fase];
  const v = T[t];
  return v === undefined || v === null ? [] : [].concat(v);
}
function quemSegue(S) {
  if (S.oral) return S.med;
  const g = i => S.eq[i].tipo === 'gente';
  const p = (S.med + 1) % S.eq.length;
  if (g(p)) return p;
  if (g(S.med)) return S.med;
  return Math.max(0, S.eq.findIndex(e => e.tipo === 'gente'));
}

/* ---------- mesas em toda fase ---------- */
const mesas = [];
const contaFase = {};
for (let g = 0; g < 260; g++) {
  const rnd = M.sorteador('burla' + g);
  const n = 2 + g % (M.MAX_PARTICIPANTES - 1);
  const oral = g % 4 === 0;
  let S = M.nova({ eq: Array.from({ length: n }, (_, i) => ({ nome: 'E' + i, cor: '#fff', tipo: oral || i === 0 || rnd() < 0.5 ? 'gente' : 'maquina' })), oral, tamanho: 'curta', semente: 'q' + g, nivel: 1, anf: oral ? -1 : 0 }, ctx);
  let k = 0;
  while (k++ < 900) {
    const chave = (oral ? 'oral ' : 'digitado ') + S.fase + (S.fichas.some(Boolean) ? ' com ficha' : '');
    contaFase[chave] = (contaFase[chave] || 0) + 1;
    if (contaFase[chave] <= 45) mesas.push(S);
    if (S.fase === 'fim') break;
    let j = R.pensa(S, ctx);
    if (!j) {
      const t = M.ACOES.filter(x => M.donos(S, x).some(i => S.eq[i].tipo === 'gente'));
      const escolhida = t[Math.floor(rnd() * t.length)];
      const quem = M.donos(S, escolhida).find(i => S.eq[i].tipo === 'gente');
      const livre = Array.from({ length: 20 }, (_, i) => i + 1).filter(x => !S.carta || !S.carta.abertas.includes(x));
      j = { quem, acao: { t: escolhida, v: S.v, n: livre[Math.floor(rnd() * livre.length)], texto: rnd() < 0.12 && S.carta ? ctx.cartas[S.carta.id].r : 'chute ' + k, certo: rnd() < 0.15, alvo: (S.vez + 1) % n, de: M.donosDeFicha(S)[0] } };
      if (escolhida === 'desistir' && rnd() < 0.8 && S.carta.abertas.length < 5) j.acao.t = 'numero';
    }
    const N = M.aplica(S, j.quem, j.acao, S.eq[j.quem].tipo, ctx);
    if (N === S) { falha('mesa de teste travou em ' + S.fase + ' ' + JSON.stringify(j) + M.pode(S, j.quem, j.acao, S.eq[j.quem].tipo, ctx)); break; }
    S = N;
  }
}
console.log('mesas', mesas.length, 'fases cobertas:', Object.keys(contaFase).sort().join(', '));

function tenta(S, quem, a, origem, esperaValer, nota, c = ctx) {
  testes++;
  const antes = JSON.stringify(S);
  const motivo = M.pode(S, quem, a, origem, c);
  const N = M.aplica(S, quem, a, origem, c);
  if (JSON.stringify(S) !== antes) falha('mexeu no estado antigo: ' + nota);
  if (esperaValer) { aceitas++; if (motivo || N === S) falha(`recusou o que valia (${motivo}): ${nota}`); }
  else { recusadas++; if (!motivo) falha('pode() deixou: ' + nota); if (N !== S) falha('aplica() deixou: ' + nota); }
}

for (const S of mesas) {
  const livre = Array.from({ length: 20 }, (_, i) => i + 1).find(x => !S.carta || !S.carta.abertas.includes(x));
  const outro = (S.vez + 1) % S.eq.length;
  const ficha = S.eq.map((_, i) => i).find(i => S.fichas[i] > 0 && i !== S.vez && i !== S.med);
  const boa = t => ({ t, n: livre, texto: 'qualquer coisa', certo: false, alvo: outro, de: ficha });
  for (const t of M.ACOES) {
    const dono = permitidos(S, t);
    for (let quem = -1; quem <= S.eq.length; quem++) for (const origem of ['gente', 'maquina']) {
      const vale = dono.includes(quem) && S.eq[quem] && S.eq[quem].tipo === origem;
      const nota = `${S.oral ? 'oral' : 'digitado'} ${S.fase}: assento ${quem} (${S.eq[quem] ? S.eq[quem].tipo : 'não existe'}) tenta ${t} como ${origem}; vez ${S.vez}, mediação ${S.med}`;
      tenta(S, quem, { ...boa(t), v: S.v }, origem, vale, nota);
      if (vale) {
        for (const v of [S.v - 1, S.v + 1, undefined, null, String(S.v), 0]) tenta(S, quem, { ...boa(t), v }, origem, false, nota + ' com versão ' + v);
        // toque duplo e triplo: a segunda e a terceira cópias da mesma ação morrem
        const N = M.aplica(S, quem, { ...boa(t), v: S.v }, origem, ctx);
        for (let r = 0; r < 2; r++) tenta(N, quem, { ...boa(t), v: S.v }, origem, false, nota + ' de novo');
      }
    }
    for (const origem of ['', undefined, 'Gente', 'anfitriao', 'mesa']) for (const quem of dono) tenta(S, quem, { ...boa(t), v: S.v }, origem, false, `${S.fase}: ${t} com origem ${origem}`);
  }
  // conteúdo ruim vindo do dono certo
  const g = t => permitidos(S, t).find(i => S.eq[i].tipo === 'gente');
  const ruim = (t, lista) => { const q = g(t); if (q !== undefined) for (const x of lista) tenta(S, q, { ...boa(t), ...x, v: S.v }, 'gente', false, `${S.fase}: ${t} com ${JSON.stringify(x)}`); };
  ruim('numero', [{ n: 0 }, { n: 21 }, { n: 1.5 }, { n: '3' }, { n: null }, { n: NaN }].concat(S.carta ? S.carta.abertas.map(n => ({ n })) : []));
  ruim('palpite', [{ texto: '' }, { texto: '   ' }, { texto: null }, { texto: 7 }, { texto: 'a'.repeat(61) }, { texto: { a: 1 } }]);
  ruim('julgar', [{ certo: 1 }, { certo: 'true' }, { certo: undefined }]);
  ruim('escolher', [{ alvo: S.vez }, { alvo: -1 }, { alvo: S.eq.length }, { alvo: '1' }, { alvo: undefined }]);
  if (S.oral) ruim('ficha', [{ de: S.vez }, { de: S.med }, { de: undefined }, { de: 99 }]);
  for (const a of [null, undefined, 'sortear', 5, {}, { t: 5, v: S.v }, { t: 'fim', v: S.v }, { t: '__proto__', v: S.v }, { t: 'constructor', v: S.v }]) for (let q = 0; q < S.eq.length; q++) tenta(S, q, a, S.eq[q].tipo, false, 'ação sem sentido');
  // origem 'mesa' (o piloto de quem saiu): só assumir com mudo e devolver, sem assento nenhum, e só com a rede confirmando
  for (let quem = -1; quem < S.eq.length; quem++) {
    for (const t of M.ACOES) tenta(S, quem, { ...boa(t), v: S.v, mudo: true }, 'mesa', false, `${S.fase}: ${t} com origem mesa`, { ...ctx, ausentes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], presentes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] });
    for (let alvo = -1; alvo <= S.eq.length; alvo++) for (const mudo of [true, undefined, 1]) for (const [t, c] of [['assumir', ctx], ['assumir', { ...ctx, ausentes: [alvo] }], ['assumir', { ...ctx, presentes: [alvo] }], ['devolver', { ...ctx, presentes: [alvo] }]]) for (const v of [S.v, S.v - 1]) {
      const e = S.eq[alvo];
      const vale = !S.oral && quem === -1 && mudo === true && v === S.v && !!e && t === 'assumir' && !!c.ausentes && e.tipo === 'gente' && S.fase !== 'fim';
      tenta(S, quem, { t, alvo, mudo, v }, 'mesa', vale, `${S.fase}: mesa ${t} ${alvo} mudo ${mudo}, assento ${quem}`, c);
    }
  }
  // assumir e devolver: só quem criou a sala, só com a rede confirmando, nunca o próprio lugar
  for (let quem = 0; quem < S.eq.length; quem++) for (let alvo = -1; alvo <= S.eq.length; alvo++) for (const [t, c] of [['assumir', ctx], ['devolver', ctx], ['assumir', { ...ctx, ausentes: [alvo] }], ['devolver', { ...ctx, presentes: [alvo] }]]) for (const origem of ['gente', 'maquina']) {
    const e = S.eq[alvo];
    const vale = !S.oral && quem === S.anf && origem === 'gente' && alvo !== S.anf && !!e && t === 'assumir' && !!c.ausentes && e.tipo === 'gente' && S.fase !== 'fim';
    tenta(S, quem, { t, alvo, v: S.v }, origem, vale, `${S.fase}: ${quem} ${t} ${alvo} como ${origem}`, c);
  }
}

/* ---------- o que o dono do pedido viu ontem, ao pé da letra ---------- */
{
  const digit = mesas.filter(S => !S.oral && S.eq.some(e => e.tipo === 'maquina'));
  let vezMaquina = 0;
  for (const S of digit) if (['numero', 'palpite', 'escolha', 'perdeu'].includes(S.fase) && S.eq[S.vez].tipo === 'maquina') {
    vezMaquina++;
    for (const t of ['numero', 'palpite', 'passar', 'escolher', 'ok']) for (const origem of ['gente', 'maquina']) {
      tenta(S, 0, { t, v: S.v, n: 1, texto: 'pela máquina', alvo: 0 }, origem, false, 'anfitrião escreve na vez da máquina');       // com o próprio assento
      tenta(S, S.vez, { t, v: S.v, n: 1, texto: 'pela máquina', alvo: 0 }, 'gente', false, 'anfitrião finge ser a máquina');        // com o assento da máquina
    }
  }
  if (vezMaquina < 30) falha('poucas mesas na vez da máquina');
  console.log('mesas na vez da máquina atacadas:', vezMaquina);
}

/* ---------- a porta da rede: mensagens forjadas ---------- */
const ids = ['a1a1a1a1a1a1', 'b2b2b2b2b2b2', 'c3c3c3c3c3c3'];
const op = { tamanho: 'curta', cats: M.CATEGORIAS, virada: true, nivel: 1 };
let mensagens = 0;
for (let g = 0; g < 9; g++) {
  let P = Sala.nova('ABCD', ids[0], 'Ana', op);
  P = Sala.atualiza(P, [{ id: ids[1], nm: 'Beto', mx: 10 }, { id: ids[2], nm: 'Caio', mx: 10 }]);
  P = Sala.comMaquinas(P, 1 + g % 7);
  if (P.maquinas !== 1 + g % 7) falha('máquinas na sala: ' + P.maquinas);
  P = Sala.comeca(P, ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8', '#9', '#10'], 'rede' + g, [], ctx);
  const rnd = M.sorteador('msg' + g);
  for (let k = 0; k < 500 && P.S.fase !== 'fim'; k++) {
    const S = P.S;
    const livre = Array.from({ length: 20 }, (_, i) => i + 1).find(x => !S.carta || !S.carta.abertas.includes(x));
    // cada aparelho manda toda ação possível, de boa-fé ou dizendo ser outro assento, com partida e versão erradas
    for (const id of ids.concat('ffffffffffff', '', null, undefined, '__proto__')) for (const t of M.ACOES.concat('assumir', 'devolver')) {
      const a = { t, v: S.v, g: P.g, n: livre, texto: 'forjado', certo: true, alvo: (S.vez + 1) % S.eq.length };
      const assento = ids.indexOf(id);
      const vale = assento >= 0 && S.eq[assento].tipo === 'gente' && permitidos(S, t).includes(assento) && M.ACOES.includes(t);
      const provas = [[a, vale], [{ ...a, g: P.g + 1 }, false], [{ ...a, v: S.v - 1 }, false], [{ ...a, origem: 'maquina', quem: S.vez }, vale && assento === S.vez]];
      for (let q = 0; q < S.eq.length; q++) if (q !== assento) provas.push([{ ...a, quem: q }, false]);
      const antes = JSON.stringify(P);
      for (const [msg, ok] of provas) {
        mensagens++;
        const N = Sala.recebe(P, id, msg, ctx);
        if ((N !== P) !== ok) falha(`rede: ${id} manda ${t} (assento ${assento}, diz ${msg.quem}) na fase ${S.fase}: ${N !== P ? 'passou' : 'recusou'}`);
        if (N !== P) { const p = N.S.carta && N.S.carta.palpites; if (p && p.length > (S.carta ? S.carta.palpites.length : 0) && N.S.carta.id === S.carta.id && p[p.length - 1].q !== assento) falha('palpite gravado no assento errado'); }
      }
      if (JSON.stringify(P) !== antes) falha('mensagem mexeu na mesa antiga');
      if (Sala.troca(P, id, 'assumir', 1, [1], ctx) !== P && id !== ids[0]) falha('convidado assumiu o lugar de alguém');
    }
    if (Sala.troca(P, ids[0], 'assumir', 1, [], ctx) !== P) falha('assumiu sem ausência confirmada');
    // segue o jogo
    const j = R.pensa(S, ctx);
    if (j) P = Sala.maquina(P, j, ctx);
    else {
      const t = M.ACOES.filter(x => M.donos(S, x).some(i => S.eq[i].tipo === 'gente'));
      const e = t[Math.floor(rnd() * t.length)];
      const q = M.donos(S, e).find(i => S.eq[i].tipo === 'gente');
      P = Sala.recebe(P, ids[q], { t: e, v: S.v, g: P.g, n: livre, texto: rnd() < 0.2 && S.carta ? ctx.cartas[S.carta.id].r : 'nada', certo: false, alvo: (S.vez + 1) % S.eq.length }, ctx);
    }
    if (P.S === S) { falha('a partida em rede travou em ' + S.fase); break; }
  }
}
// assumir, jogar pela máquina e devolver no meio
{
  let P = Sala.comeca(Sala.atualiza(Sala.nova('ABCD', ids[0], 'Ana', op), [{ id: ids[1], nm: 'Beto' }]), ['#1', '#2'], 'troca', [], ctx);
  const A = Sala.troca(P, ids[0], 'assumir', 1, [1], ctx);
  if (A.S.eq[1].tipo !== 'maquina' || A.S.eq[1].era !== 'gente' || A.S.v !== P.S.v + 1) falha('assumir');
  for (const t of M.ACOES) if (Sala.recebe(A, ids[1], { t, v: A.S.v, g: A.g, n: 1, texto: 'x', certo: false, alvo: 0 }, ctx) !== A) falha('quem foi substituído ainda joga: ' + t);
  if (Sala.troca(A, ids[0], 'devolver', 1, [], ctx) !== A) falha('devolveu sem a pessoa voltar');
  const D = Sala.troca(A, ids[0], 'devolver', 1, [1], ctx);
  if (D.S.eq[1].tipo !== 'gente' || D.S.eq[1].era) falha('devolver');
  // outro aparelho com o mesmo nome só entra se o antigo sumiu e se quem criou a sala tocar
  const novo = 'd4d4d4d4d4d4';
  if (Sala.outroAparelho(P, ids[1], 1, novo, []) !== P) falha('convidado trocou o aparelho de alguém');
  if (Sala.outroAparelho(P, ids[0], 1, novo, [ids[1]]) !== P) falha('trocou o aparelho de quem está presente');
  if (Sala.outroAparelho(P, ids[0], 0, novo, []) !== P) falha('trocou o aparelho de quem criou a sala');
  if (Sala.outroAparelho(P, ids[0], 1, ids[0], []) !== P) falha('um aparelho com dois lugares');
  if (Sala.assento(Sala.outroAparelho(P, ids[0], 1, novo, []), novo) !== 1) falha('devolver o lugar para o aparelho novo');
}
// piloto: só o guardião põe e tira; vale para o dono; a máquina no piloto não dá palpite, não usa ficha e não joga o bônus; quem voltou joga
{
  let pilotos = 0;
  for (const S0 of mesas.filter(S => !S.oral && S.fase !== 'fim')) {
    const P = { ...Sala.nova('ABCD', ids[0], 'Ana', op), g: 1, gu: ids[1], m: 3, assentos: S0.eq.map((_, i) => String(i + 1).repeat(12)), S: S0 };
    const i = Sala.esperado(S0);
    if (i < 0 || S0.eq[i].tipo !== 'gente') continue;
    if (Sala.mesa(P, ids[0], 'assumir', i, [i], ctx) !== P) falha('quem não está com a mesa pôs alguém no piloto');
    if (Sala.mesa(P, ids[1], 'assumir', i, [], ctx) !== P) falha('piloto sem ausência confirmada');
    let A = Sala.mesa(P, ids[1], 'assumir', i, [i], ctx);
    if (A === P || A.S.eq[i].piloto !== 1) { falha('o piloto não entrou em ' + S0.fase); continue; }
    pilotos++;
    for (const t of M.ACOES) if (Sala.recebe(A, P.assentos[i], { t, v: A.S.v, g: 1, m: 3, n: 1, texto: 'x', certo: false, alvo: 0 }, ctx) !== A) falha('assento no piloto ainda joga pelo celular: ' + t);
    for (let k = 0; k < 30 && Sala.esperado(A.S) === i; k++) {
      const j = R.pensa(A.S, ctx);
      if (!j || j.quem !== i) { if (!j) falha('o piloto travou em ' + A.S.fase); break; }
      if (j.acao.t === 'palpite' || j.acao.t === 'ficha' || j.acao.certo === true) falha('o piloto fez ' + JSON.stringify(j.acao));
      const N = Sala.maquina(A, j, ctx);
      if (N === A) { falha('a jogada do piloto não valeu em ' + A.S.fase); break; }
      A = N;
    }
    if (A.S.fase === 'fim') continue;
    if (Sala.mesa(A, ids[1], 'devolver', i, [], ctx) !== A) falha('devolveu sem a pessoa voltar');
    const D = Sala.mesa(A, ids[1], 'devolver', i, [i], ctx);
    if (D.S.eq[i].tipo !== 'gente' || D.S.eq[i].piloto || D.S.eq[i].era) falha('devolver do piloto');
    // jogada com o mandato de antes não vale
    const t = M.ACOES.find(x => M.donos(P.S, x).includes(i));
    const a = { t, v: P.S.v, g: 1, n: Array.from({ length: 20 }, (_, q) => q + 1).find(x => !P.S.carta || !P.S.carta.abertas.includes(x)), texto: 'zz', certo: false, alvo: (P.S.vez + 1) % P.S.eq.length };
    if (Sala.recebe(P, P.assentos[i], { ...a, m: 2 }, ctx) !== P || Sala.recebe(P, P.assentos[i], a, ctx) !== P) falha('jogada de outro mandato valeu');
    if (Sala.recebe(P, P.assentos[i], { ...a, m: 3 }, ctx) === P) falha('jogada do mandato certo não valeu em ' + P.S.fase);
  }
  if (pilotos < 200) falha('poucas mesas com piloto: ' + pilotos);
  console.log('mesas com piloto', pilotos);
}
// sala: nomes repetidos, sala cheia, id repetido
{
  let P = Sala.nova('ABCD', ids[0], 'Ana', op);
  P = Sala.atualiza(P, [{ id: ids[1], nm: ' ána ' }, { id: ids[2], nm: 'Caio' }]);
  if (P.gente.length !== 2 || P.recusas[ids[1]] !== 'nome') falha('nome repetido entrou');
  const nova = () => Sala.nova('ABCD', ids[0], 'Ana', op);
  const gente = (n, mx) => Array.from({ length: n }, (_, i) => ({ id: i.toString(16).repeat(12), nm: 'J' + i, ...(mx ? { mx } : {}) }));
  const quantas = (P, motivo) => Object.values(P.recusas).filter(x => x === motivo).length;
  const outro = (id, mx) => ({ id: id.repeat(12), nm: 'N' + id, t: 1, ...(mx ? { mx } : {}) });
  P = Sala.atualiza(nova(), gente(11, 10));
  if (P.gente.length !== 10 || quantas(P, 'cheia') !== 2) falha('sala de 10: ' + P.gente.length + JSON.stringify(P.recusas));
  if (Sala.comMaquinas(P, 3).maquinas !== 0) falha('máquina na sala cheia');
  P = Sala.comMaquinas(nova(), 99);
  if (P.maquinas !== 9 || Sala.comeca(P, [], 'x', [], ctx).S.eq.length !== 10) falha('uma pessoa e 9 máquinas');
  if (quantas(Sala.atualiza(P, gente(1, 10)), 'cheia') !== 1) falha('entrou na sala cheia de máquinas');
  // página antiga (a de 6 não manda mx; a de 8 manda 8): com ela na lista a sala fica no que ela entende; numa maior ela não entra e não é ouvida
  for (const [teto, mx, pode] of [[6, 0, 'P'], [8, 8, 'G']]) {
    const cheio = teto - 1;                                    // além de quem criou
    P = Sala.atualiza(nova(), gente(teto + 3, mx));
    if (P.gente.length !== teto || quantas(P, 'cheia') !== 4) falha(teto + ': só páginas antigas: ' + P.gente.length + JSON.stringify(P.recusas));
    if (Sala.embrulha(P, gente(teto + 3, mx))[pode] !== P) falha(teto + ': sala do tamanho que a página antiga entende tem de ir como ela conhece');
    P = Sala.atualiza(P, gente(cheio, mx).concat(outro('c', 10)));
    if (P.recusas['c'.repeat(12)] !== 'antiga' || Sala.limite(P) !== teto || Sala.comMaquinas(P, 2).maquinas !== 0) falha(teto + ': com página antiga na lista a sala passou do limite');
    P = Sala.atualiza(P, gente(cheio, 10).concat(outro('c', 10)));       // todos recarregaram: agora cabe
    if (P.gente.length !== teto + 1 || Sala.limite(P) !== 10) falha(teto + ': recarregaram e a sala não cresceu');
    const velha = outro('e', mx);
    const V = Sala.atualiza(P, gente(cheio, 10).concat(outro('c', 10), velha));
    if (V.recusas[velha.id] !== 'velha' || V.gente.length !== teto + 1) falha(teto + ': página antiga entrou numa sala maior');
    let E = Sala.embrulha(V, [velha]);
    if (Sala.desembrulha(E).P !== V || !E[pode] || !(E[pode].aviso || E[pode].aviso8) || E[pode].gente.length > teto || !E[pode].assentos.includes(velha.id)) falha(teto + ': aviso para a página antiga');
    if (Sala.embrulha(V, gente(cheio, 10))[pode] !== null) falha(teto + ': aviso sem ninguém de página antiga');
    if (Sala.ouvidos(V, [velha, ...gente(cheio, 10)]).length !== cheio) falha(teto + ': página antiga ouvida numa sala maior');
    // sala no limite só com páginas novas, e chega uma antiga: ela recebe o aviso, os outros seguem
    P = Sala.atualiza(nova(), gente(cheio, 10)); const W = Sala.atualiza(P, gente(cheio, 10).concat(velha)); E = Sala.embrulha(W, [velha, ...gente(cheio, 10)]);
    if (W.recusas[velha.id] !== 'velha' || Sala.desembrulha(E).P !== W || !(E[pode].aviso || E[pode].aviso8)) falha(teto + ': mais uma, com página antiga');
    const X = { ...Sala.comMaquinas(W, 0), gente: W.gente.slice(0, 3) }; E = Sala.embrulha(X, [velha]); if (Sala.desembrulha(E).P !== X || !E[pode] || E[pode] === X) falha(teto + ': abriu lugar, e a recusa que a página antiga não conhece foi para ela');
  }
  // numa sala de 7 ou 8, a página de 8 joga, e a de 6 recebe o aviso
  P = Sala.atualiza(nova(), gente(6, 8).concat(outro('e')));
  { const E = Sala.embrulha(P, [...gente(6, 8), outro('e')]); if (P.gente.length !== 7 || E.G !== P || E.T || !E.P.aviso || Sala.limite(P) !== 8 || Sala.ouvidos(P, [...gente(6, 8), outro('e')]).length !== 6) falha('sala de 7 com página de 8'); }
  let V;
  // quem está fora guarda o lugar numa sala de 10, também depois de uma partida
  P = Sala.atualiza(nova(), gente(9, 10)); P = Sala.voltaParaSala(Sala.comeca(P, [], 'y', [], ctx));
  V = Sala.atualiza(P, gente(9, 10).filter((_, i) => i !== 3));
  if (V.gente.length !== 10 || !V.gente[4].fora || Object.keys(V.recusas).length) falha('sala de 10 perdeu gente quando um saiu: ' + JSON.stringify(V.recusas));
  const donos = new Map();
  const par = (peer, id, a) => ({ peer, isMe: false, presence: { j: 'ABCD', id, nm: 'X', a } });
  Sala.filtraPares([par('p1', ids[1])], 'ABCD', ids[0], donos);
  for (const ordem of [[par('p2', ids[1], { t: 'forjada' }), par('p1', ids[1])], [par('p1', ids[1]), par('p2', ids[1], { t: 'forjada' })]]) {
    const l = Sala.filtraPares(ordem, 'ABCD', ids[0], donos);
    if (l.length !== 1 || l[0].a) falha('impostor com o id de outro aparelho foi ouvido');
  }
  if (Sala.filtraPares([par('p2', ids[1])], 'ABCD', ids[0], donos).length !== 1) falha('aparelho novo não herdou o id depois que o antigo saiu');
  if (Sala.filtraPares([par('p2', ids[0])], 'ABCD', ids[0], donos).length) falha('impostor com o id de quem criou a sala');
}
console.log(`tentativas no motor ${testes} (recusadas ${recusadas}, aceitas ${aceitas}); mensagens de rede ${mensagens}`);
console.log(falhas.length ? 'FALHAS ' + falhas.length : 'TRAVA DE VEZ OK');
process.exit(falhas.length ? 1 : 0);
