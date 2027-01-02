// A emoção da mesa: o perigo à vista antes dos dados, a peça que anda com peso e os cinco momentos grandes, com som.
// Só mostra: não sabe jogar, não muda a mesa nem os dados, e não guarda nada da partida. Se algo aqui falhar, o jogo segue sem isto.
//   Emocao.alcance(M, S)        o que há ao alcance dos dados de quem está na vez
//   Emocao.quase(e, lista)      o perigo que passou a uma casa de distância, e aconteceu de verdade
//   Emocao.passo(t, n)          a andada com peso: de 0 a 1 no tempo, devolve em que casa está e em que ponto do pulo
//   Emocao.cria(o)              liga na tela (jogo.js): vista, antes, pousou, depois, som, dura, convite
(function (raiz) {
'use strict';

const SUSTO = 200;                                               // de quanto para cima um aluguel conta como perigo
const RECORDE = 300, SALTO = 1.25;                               // o recorde da partida só vira cena grande daqui para cima, e se passar o anterior com folga
const CENA = 2300;                                               // quanto dura um momento grande, em ms
const entre = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------- contas, sem tela ---------- */

// [{ soma, c, v, dono, bom, que }], uma linha por soma dos dados que leva a algum lugar que dói ou que ajuda.
function alcance(M, S, i = S.vez) {
  const l = [];
  if (!S.vivo[i]) return l;
  M.aluguel(S, 0);                                               // põe em uso o tabuleiro desta partida
  for (let soma = 2; soma <= 12; soma++) {
    if (S.preso[i] && S.preso[i] < 3 && soma % 2) continue;      // no Pátio, só dados iguais andam
    const c = (S.pos[i] + soma) % M.N, k = M.CASAS[c], d = S.dono[c];
    const poe = (v, bom, que, dono = -1) => l.push({ soma, c, v, bom, que, dono });
    if (k.preco && d >= 0 && d !== i) { const v = M.aluguel(S, c, soma); if (v >= SUSTO) poe(v, false, 'aluguel', d); continue; }
    if (k.t === 'cidade') {
      const g = M.grupoDe(c);
      if (d === i && g.every(x => S.dono[x] === i && !S.hip[x]) && g.some(x => S.obra[x] < 5) && S.saldo[i] >= k.casa) poe(0, true, 'construir');
      else if (d < 0 && g.every(x => x === c || S.dono[x] === i) && S.saldo[i] >= k.preco) poe(0, true, 'completar');
    } else if (k.t === 'imposto' && k.valor >= SUSTO) poe(k.valor, false, 'imposto');
    else if (k.t === 'bonus' && k.valor >= SUSTO) poe(k.valor, true, 'bonus');
    else if (k.t === 'descanso' && S.pote >= SUSTO) poe(S.pote, true, 'pote');
    else if (c === 0 && M.parada(S) >= SUSTO) poe(M.parada(S), true, 'partida');
  }
  return l;
}
const PESO_BOM = { completar: 4, pote: 3, construir: 2, partida: 1, bonus: 1 };
// As duas linhas que cabem na tela: o maior perigo e a melhor ajuda, ou os dois maiores perigos. Quem está só olhando vê primeiro a casa dele: é por ela que torce.
function escolhe(l, eu, vez) {
  const maus = l.filter(x => !x.bom).sort((a, b) => b.v - a.v), olhando = eu >= 0 && eu !== vez;
  const minhas = olhando ? maus.filter(x => x.dono === eu) : [];
  const bons = olhando ? [] : l.filter(x => x.bom).sort((a, b) => PESO_BOM[b.que] - PESO_BOM[a.que] || b.v - a.v).slice(0, 1);
  return minhas.concat(maus.filter(x => !minhas.includes(x))).slice(0, 2 - bons.length).concat(bons);
}
// Parou a uma casa de um aluguel alto? Só conta o que aconteceu, com a mesa de antes dos dados. Quem caiu num perigo não "escapou" de outro.
function quase(e, l) {
  if (!l || !l.length || e.k < 2 || e.k > 12 || l.some(x => !x.bom && x.soma === e.k)) return null;
  const p = l.filter(x => x.que === 'aluguel' && Math.abs(x.soma - e.k) === 1).sort((a, b) => b.v - a.v)[0];
  return p ? { ...p, passou: p.soma < e.k } : null;
}
// Quanto dura cada pulo, em relação aos outros: o primeiro sai com esforço, o meio corre e os três últimos freiam.
function pesos(n) { return Array.from({ length: n }, (_, i) => { const falta = n - 1 - i; return falta === 0 ? 1.75 : falta === 1 ? 1.35 : falta === 2 ? 1.1 : i === 0 ? 1.1 : .85; }); }
const SOMAS = new Map();
function marcos(n) {                                             // onde termina cada pulo, de 0 a 1
  if (!SOMAS.has(n)) { const p = pesos(n), T = p.reduce((a, b) => a + b, 0); let s = 0; SOMAS.set(n, p.map(x => (s += x) / T)); }
  return SOMAS.get(n);
}
const duracao = n => pesos(n).reduce((a, b) => a + b, 0);        // em pulos de tamanho 1
// A casa em que a peça está (i), quanto já andou dela (u) e a altura do pulo (h, de 0 a 1). A peça toca o chão entre um pulo e outro.
function passo(t, n) {
  const m = marcos(n), i = t >= 1 ? n - 1 : Math.max(0, m.findIndex(x => t < x)), a = i ? m[i - 1] : 0;
  const u = t >= 1 ? 1 : entre((t - a) / (m[i] - a), 0, 1), x = entre((u - .1) / .8, 0, 1);      // parada no chão antes de sair e depois de chegar
  return { i, u: x * x * (3 - 2 * x), h: 4 * x * (1 - x) };
}
const Emocao = { SUSTO, RECORDE, SALTO, CENA, alcance, escolhe, quase, passo, marcos, duracao, cria };

/* ---------- som: as notas são tocadas por jogo.js ---------- */

const SONS = {
  toque: n => n(430, 0, .035, 'triangle', .022, 250),            // madeira no tabuleiro
  pousa: n => { n(190, 0, .1, 'sine', .11, 95); n(430, 0, .04, 'triangle', .035, 240); },
  ufa: n => { n(620, 0, .16, 'sine', .04, 760); n(760, .15, .34, 'sine', .035, 410); },
  cidade: n => [392, 494, 587, 784].forEach((f, i) => n(f, i * .12, i === 3 ? .7 : .24, 'triangle', .06)),
  hotel: n => [0, .3].forEach(q => { n(1568, q, .9, 'sine', .055); n(3136, q, .3, 'sine', .014); n(2350, q, .12, 'triangle', .02); }),      // a campainha do balcão
  pote: n => { [2093, 2637, 2349, 2794, 2489, 3136, 2637].forEach((f, i) => n(f, i * .07, .09, 'triangle', .03)); n(523, .5, .5, 'triangle', .05); n(784, .58, .6, 'triangle', .05); },
  recorde: n => { n(1200, 0, .05, 'square', .025, 700); n(2093, .11, .6, 'sine', .05); n(2637, .13, .7, 'sine', .04); },      // a gaveta da caixa registradora
  coroa: n => [523, 659, 784, 1046].forEach((f, i) => n(f, i * .13, i === 3 ? .8 : .2, 'triangle', .06)),
  falencia: n => { n(233, 0, .4, 'sine', .08, 220); n(196, .38, .42, 'sine', .08, 185); n(147, .8, .9, 'sine', .09, 110); },
};

/* ---------- na tela ---------- */

const ESTILO = `
#emo-vista { display: grid; gap: 4px; max-width: 100%; }
#emo-vista:empty { display: none; }
.emo-l { display: flex; align-items: center; gap: 7px; max-width: 100%; min-height: 30px; padding: 3px 11px 2px 4px; border-radius: 9px; background: var(--papel); color: var(--tinta); font-size: 15px; font-weight: 600; line-height: 1.1; box-shadow: 0 1px 4px rgb(21 32 43 / .32), inset 0 0 0 2px var(--e); }
.emo-l b { flex: none; display: grid; place-items: center; min-width: 27px; height: 24px; padding: 1px 5px 0; border-radius: 6px; background: var(--e); color: #fff; font-size: 16px; font-weight: 800; font-variant-numeric: tabular-nums; }
.emo-l span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.emo-l em { flex: none; font-weight: 800; white-space: nowrap; }
.emo-l svg { flex: none; }
.emo-mau { --e: #b3261e; } .emo-mau em { color: #a02a1e; }
.emo-bom { --e: #14683e; } .emo-bom em { color: #14683e; }
.emo-minha { --e: #14683e; background: #e3f6ea; } .emo-minha em { color: #14683e; }
.emo-som { display: flex; align-items: center; gap: 8px; }
.emo-som p { flex: 1; }
.emo-som .b { width: auto; flex: none; min-width: 64px; }
#emo-momento { position: fixed; inset: 0; z-index: 18; display: grid; place-items: center; padding: 14px 14px 30dvh; pointer-events: none; background: rgb(21 32 43 / .38); animation: emo-luz .28s ease-out; }
#emo-momento.sai { opacity: 0; transition: opacity .22s ease-in; }
.emo-placa { display: grid; justify-items: center; gap: 3px; width: min(360px, 100%); padding: 17px 18px 15px; border-radius: 16px; background: var(--c); color: var(--t); text-align: center; line-height: 1.14; box-shadow: inset 0 0 0 4px var(--c), inset 0 0 0 7px var(--t), 0 10px 26px rgb(21 32 43 / .42); animation: emo-placa .36s cubic-bezier(.2, .75, .3, 1); }
.emo-placa .emo-figura { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 52px; margin-bottom: 4px; }
.emo-placa .emo-figura .peca { border-radius: 50%; box-shadow: 0 0 0 3px #fff; }
.emo-placa h2 { font-size: 27px; }
.emo-placa p { font-size: 18px; font-weight: 600; }
.emo-placa strong { margin-top: 5px; font-size: 33px; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
.emo-falencia .emo-figura .peca { opacity: .6; }
@keyframes emo-luz { from { background: rgb(21 32 43 / 0); } }
@keyframes emo-placa { from { transform: translateY(26px); opacity: 0; } }
@media (max-height: 620px) { #emo-momento { padding-bottom: 14px; } .emo-l { min-height: 26px; font-size: 14px; } }
`;

// o = { M, Arte, doc, mesa(), vis(), T(), eu(), nome(i), casa(c), rs, esc, tempo(ms), quieto(), som(tipo), tocando(), naTela(), guarda, temSom(), ligaSom(), diz(t) }
function cria(o) {
  const { M, Arte, rs, esc } = o, d = o.doc || raiz.document;
  const seguro = (f, senao) => { try { return f(); } catch { return senao; } };      // nada daqui pode parar o jogo
  const dorme = ms => new Promise(ok => setTimeout(ok, ms));
  let lista = [], acesas = '', recorde = 0, deQual = '', perguntou = o.guarda.le('som-perguntou') === true;
  seguro(() => { const e = d.createElement('style'); e.textContent = ESTILO; d.head.appendChild(e); });

  function lugar() {                                             // as linhas do perigo moram embaixo da frase da mesa
    let el = d.getElementById('emo-vista');
    if (!el) { el = d.createElement('div'); el.id = 'emo-vista'; const f = d.getElementById('fala'); if (!f) return null; f.after(el); }
    return el;
  }
  const minha = x => x.dono >= 0 && x.dono === o.eu() && x.dono !== o.mesa().vez;
  const cor = x => minha(x) || x.bom ? '#1f8a55' : '#d22f27';
  function linha(x) {
    const txt = x.que === 'completar' ? `${o.casa(x.c)}: completa a cidade` : x.que === 'construir' ? `${o.casa(x.c)}: dá para construir` : x.que === 'pote' ? 'Pote do Feriado' : o.casa(x.c);
    return `<div class="emo-l ${minha(x) ? 'emo-minha' : x.bom ? 'emo-bom' : 'emo-mau'}"><b>${x.soma}</b>${x.dono >= 0 ? Arte.ficha(o.mesa().eq[x.dono].peca, 20) : ''}<span>${esc(txt)}</span>${x.v ? `<em>${rs(x.v)}</em>` : ''}</div>`;
  }
  function mostra(l) {
    const S = o.mesa(), v = S ? escolhe(l, o.eu(), S.vez) : [], el = lugar(), T = o.T();
    const h = v.map(linha).join('');
    if (el && el.__html !== h) { el.innerHTML = h; el.__html = h; }
    const luz = l.map(x => ({ c: x.c, cor: cor(x) })), k = JSON.stringify(luz);
    if (T && T.acende && (k !== acesas || T.__emo !== 1)) { acesas = k; T.__emo = 1; T.acende(luz); }
  }
  // A mesa parou e espera os dados: acende o que está ao alcance. Durante as cenas fica como estava, até a peça pousar.
  function vista() {
    seguro(() => {
      const S = o.mesa();
      if (!S || o.tocando()) return;
      if (deQual !== S.semente) { deQual = S.semente; }
      recorde = S.est && S.est.maior ? S.est.maior.v : 0;
      lista = S.fase === 'rolar' && !S.leilao && o.naTela() ? alcance(M, S) : [];
      mostra(lista);
    });
  }
  const apaga = () => { lista = []; mostra([]); };

  // Antes de mostrar o acontecimento e: devolve o que esperar, se for um momento que vem antes do dinheiro.
  function antes(e) {
    return seguro(() => {
      if (!['dados', 'solto', 'anda', 'salario', 'assume', 'volta', 'propoe', 'propFim'].includes(e.t) && lista.length) apaga();
      const m = momento(e), antes = naFrente;
      return m && m.antes ? (antes || Promise.resolve()).then(() => cena(m)) : antes || undefined;
    });
  }
  const depois = e => seguro(() => {
    const m = momento(e);                                        // só olha; o recorde muda aqui, uma vez por pagamento
    if (e.t === 'paga' && e.por === 'aluguel' && e.v > recorde) recorde = e.v;
    return m && !m.antes ? cena(m) : undefined;
  });
  // A peça pousou: apaga as luzes e diz do que ela escapou, se foi por uma casa.
  function pousou(e) {
    return seguro(() => {
      const q = quase(e, lista);
      apaga();
      if (!q) return '';
      o.som('ufa');
      return q.dono === o.eu() ? ` Por uma casa não parou ${o.com('n', q.c)}: você ia receber ${rs(q.v)}.` : ` ${q.passou ? `Passou raspando ${o.com('pel', q.c)}` : `Parou uma casa antes ${o.com('d', q.c)}`} e escapou de ${rs(q.v)}!`;
    }, '');
  }
  // Uma batidinha a cada casa, no ritmo da andada.
  function passos(k, ms) {
    seguro(() => {
      const n = Math.abs(k);
      if (o.quieto() || ms / n < 95) return;
      marcos(n).slice(0, -1).forEach(t => setTimeout(() => o.som('toque'), ms * t));
    });
  }

  function momento(e) {
    const S = o.mesa(), V = o.vis() || S, eu = o.eu();
    const meu = i => i === eu, de = i => meu(i) ? 'sua' : `de ${o.nome(i)}`;
    if (e.t === 'ganha' && e.por === 'cidade') { const g = M.TEMA.grupos[e.g]; return { antes: true, tipo: 'cidade', cor: g.hex, q: [e.q], figura: 'obra', titulo: `${g.nome} completa!`, sub: meu(e.q) ? 'A cidade é toda sua. Parando lá, dá para construir.' : `A cidade é toda ${de(e.q)}.` }; }
    if (e.t === 'ganha' && e.por === 'feriado' && e.v >= SUSTO) return { antes: true, tipo: 'pote', cor: '#0a4da0', q: [e.q], titulo: 'Pote do Feriado!', sub: meu(e.q) ? 'Você levou tudo.' : `${o.nome(e.q)} levou tudo.`, valor: rs(e.v) };
    if (e.t === 'constroi' && e.nv === 5) {
      const g = M.grupoDe(e.c);
      if (g.filter(c => V.obra[c] === 5).length !== 1) return null;      // um por cidade: o primeiro
      return { tipo: 'hotel', cor: '#0a4da0', q: [e.q], figura: 'hotel', titulo: 'Hotel inaugurado!', sub: `${o.casa(e.c)}, ${meu(e.q) ? 'seu' : de(e.q)}.`, valor: `Aluguel ${rs(Math.round(M.alugueis(S, e.c)[5] * M.multiplicador(S)))}` };
    }
    if (e.t === 'paga' && e.por === 'aluguel' && e.v >= RECORDE && e.v >= recorde * SALTO) {
      return { tipo: 'recorde', cor: '#8a1c14', q: [e.q, e.para], titulo: 'Maior aluguel da partida!', sub: `${meu(e.q) ? 'Você pagou' : `${o.nome(e.q)} pagou`} a ${meu(e.para) ? 'você' : o.nome(e.para)}, ${o.casa(e.c)}.`, valor: rs(e.v) };
    }
    if (e.t === 'faliu' && !e.quis) return { tipo: 'falencia', cor: '#3b4550', q: [e.q], titulo: meu(e.q) ? 'Você faliu' : `Falência ${de(e.q)}`, sub: e.para >= 0 ? `Tudo fica com ${meu(e.para) ? 'você' : o.nome(e.para)}.` : 'As propriedades voltam à venda.' };
    return null;
  }
  // Um de cada vez, e nunca por cima do aviso do dinheiro: espera ele sair, e se não sair a cena não vem. Quem mudar esse aviso troca só Emocao.livre.
  let naFrente = null;                                           // o momento que está na tela: o próximo acontecimento espera por ele
  function cena(m) { const p = passa(m).catch(() => {}).then(() => { if (naFrente === p) naFrente = null; }); naFrente = p; return p; }
  async function passa(m) {
    if (!o.naTela() || o.corrida()) return;
    const t0 = Date.now();
    while (!seguro(() => Emocao.livre(o.tempo(1)), true)) { if (Date.now() - t0 > 9000) return; await dorme(100); }
    if (!o.naTela()) return;
    const S = o.mesa(), el = d.createElement('div');
    d.querySelectorAll('#emo-momento').forEach(x => x.remove());
    el.id = 'emo-momento'; el.setAttribute('aria-hidden', 'true');      // a frase da mesa já diz o mesmo em texto
    const figura = m.figura === 'hotel' ? Arte.casinha(5, 40) : m.figura === 'obra' ? Arte.casinha(1, 34) : '';
    el.innerHTML = `<div class="emo-placa emo-${m.tipo}" style="--c:${m.cor};--t:${Arte.sobre(m.cor)}"><div class="emo-figura">${m.q.filter(i => i >= 0).map(i => Arte.ficha(S.eq[i].peca, 48)).join('')}${figura}${m.figuras || ''}</div><h2>${esc(m.titulo)}</h2><p>${esc(m.sub)}</p>${m.valor ? `<strong>${esc(m.valor)}</strong>` : ''}</div>`;
    d.body.appendChild(el);
    o.som(m.tipo); o.vibra(m.tipo === 'falencia' ? [120] : [40, 60, 40]);
    await dorme(Math.max(1500, o.tempo(CENA)) - 220);
    el.classList.add('sai');
    await dorme(220);
    el.remove();
  }
  // Quanto as cenas daqui seguram a mesa: quem está com a tela apagada espera o mesmo que os outros levam para ver.
  const dura = e => (e.t === 'ganha' && (e.por === 'cidade' || (e.por === 'feriado' && e.v >= SUSTO))) || (e.t === 'faliu' && !e.quis) ? CENA : 0;

  /* "Jogar com som?", uma vez por aparelho, sem travar nada */
  const convite = () => perguntou || o.temSom() || o.guarda.le('som') !== null ? '' : `<div class="aviso emo-som"><p>Jogar com som?</p><button type="button" class="b claro" data-a="som-sim">Sim</button><button type="button" class="b claro" data-a="som-nao">Não</button></div>`;
  const respondeu = () => { perguntou = true; o.guarda.poe('som-perguntou', true); };
  const toques = {
    'som-sim'() { respondeu(); if (!o.temSom()) o.ligaSom(); if (/iPhone|iPad/.test(raiz.navigator.userAgent)) o.diz('Som ligado. Se não ouvir, tire o iPhone do silencioso.'); },
    'som-nao'() { respondeu(); o.diz('Sem som. Dá para ligar no menu, a qualquer hora.'); o.desenha(); },
  };
  return { mostra: m => { seguro(() => cena(m)); }, vista, antes, depois, pousou, passos, dura, convite, toques, som: (tipo, nota) => { if (SONS[tipo]) SONS[tipo](nota); } };
}
// O aviso do dinheiro já foi lido? Ele fica o tempo dele; se vem um momento grande, sai um pouco antes: a própria compra, que a pessoa acabou de tocar, em 2,2 s, e o resto em 3,4 s.
// vezes: o ritmo da mesa. el.desde é posto por mostraPago, em jogo.js; aviso sem ele só sai sozinho.
Emocao.livre = (vezes = 1) => {
  const v = [...raiz.document.querySelectorAll('#pagos .pago')], ja = Date.now();
  if (v.some(x => !(ja - x.desde >= (x.classList.contains('curto') ? 2200 : 3400) * vezes))) return false;
  v.forEach(x => x.remove());
  return true;
};

if (typeof module !== 'undefined' && module.exports) module.exports = Emocao; else raiz.Emocao = Emocao;
})(typeof window !== 'undefined' ? window : globalThis);
