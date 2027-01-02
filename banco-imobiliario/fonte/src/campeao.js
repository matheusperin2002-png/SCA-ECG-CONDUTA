// O campeonato da família: quem venceu cada partida, a coroa que passa de mão em mão, os recordes e a revanche.
// Não muda regra, dinheiro, sorte nem dados: só lembra o que aconteceu. Cada aparelho guarda a sua lista; na sala, a parte que interessa anda junto com a mesa (P.sr).
// Uma linha da lista (r) é uma partida que acabou:
//   { id: a semente da partida, em: quando acabou, n: nomes, q: peças, m: '01..' (1 = máquina), l: em que lugar cada um ficou, rd: rodadas, pat: patrimônio de quem venceu,
//     mx: { v, d, p, c } o maior aluguel, quem pagou, quem recebeu e onde (ou null), cr: 1 = modo criador ligado, ab: 1 = os outros foram embora }
// Conta no campeonato a partida entre pelo menos duas pessoas, sem modo criador, em que alguém além de uma ficou até o fim. Ninguém perde nada por faltar.
// Tudo o que vem da rede ou do que ficou guardado passa por limpa(), campo por campo.
(function (raiz) {
'use strict';

const NA_SALA = 12, GUARDA = 300;                                // quantas partidas andam com a mesa, e quantas cada aparelho lembra
const PAUSA = 8 * 3600000;                                       // mais que isto sem acabar uma partida, e o placar de hoje recomeça
const FUTURO = 600000;                                           // relógio adiantado de outro celular: até aqui passa
const ANTES = Date.UTC(2026, 0, 1);

/* ---------- contas, sem tela ---------- */

const chave = nome => { const s = String(nome).replace(/\s+/g, ' ').trim(); return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') || s.toLowerCase(); };
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const nomeCerto = (x, max) => typeof x === 'string' && x.length <= max && !!x.trim() && !/[\u0000-\u001f\u007f]/.test(x);
// De uma linha de fora, só o que eu conheço e só se tiver a forma certa. null = não entra.
function linhaCerta(x, agora) {
  try {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[\w-]{1,24}$/.test(x.id) || !int(x.em, ANTES, agora + FUTURO)) return null;
    const k = Array.isArray(x.n) ? x.n.length : 0;
    if (!int(k, 2, 10) || !x.n.every(s => nomeCerto(s, 40)) || new Set(x.n.map(chave)).size !== k) return null;
    if (!Array.isArray(x.q) || x.q.length !== k || !x.q.every(v => int(v, 0, 99)) || typeof x.m !== 'string' || x.m.length !== k || !/^[01]+$/.test(x.m)) return null;
    if (!Array.isArray(x.l) || x.l.length !== k || !x.l.every(v => int(v, 1, k)) || !x.l.includes(1) || !int(x.rd, 1, 1e5) || !int(x.pat, 0, 1e9)) return null;
    const a = x.mx, mx = a && typeof a === 'object' && int(a.v, 1, 1e9) && int(a.d, 0, k - 1) && int(a.p, 0, k - 1) && a.d !== a.p && nomeCerto(a.c, 40) ? { v: a.v, d: a.d, p: a.p, c: a.c } : null;
    return { id: x.id, em: x.em, n: x.n.slice(), q: x.q.slice(), m: x.m, l: x.l.slice(), rd: x.rd, pat: x.pat, mx, ...(x.cr ? { cr: 1 } : {}), ...(x.ab ? { ab: 1 } : {}) };
  } catch { return null; }
}
const emOrdem = (a, b) => a.em - b.em || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function limpa(v, max = NA_SALA, agora = Date.now()) {
  if (!Array.isArray(v)) return [];
  const m = new Map();
  for (const x of v.slice(-GUARDA * 2)) { const r = linhaCerta(x, agora); if (r && !m.has(r.id)) m.set(r.id, r); }
  return [...m.values()].sort(emOrdem).slice(-max);
}
// O que eu já tinha vale mais que o que chega com o mesmo número.
function junta(minha, outra, max) {
  const tem = new Set(minha.map(r => r.id)), novas = outra.filter(r => !tem.has(r.id));
  return novas.length ? minha.concat(novas).sort(emOrdem).slice(-max) : minha;
}
const gente = (r, i) => r.m[i] === '0';
const pessoas = r => r.n.filter((_, i) => gente(r, i));
const vale = r => !r.cr && !r.ab && pessoas(r).length >= 2;

// A linha da partida que acabou de acabar. S.ag é a hora da última jogada: a mesma em todos os celulares.
function linha(M, S) {
  if (!S || S.fase !== 'fim' || !S.fim) return null;
  const k = S.eq.length, l = Array(k).fill(k), tipo = S.eq.map(e => e.era || e.tipo), e = S.est && S.est.maior;
  S.fim.placar.forEach(x => { l[x.q] = x.lugar; });
  M.usa(S);
  const ficaram = S.eq.filter((x, i) => tipo[i] === 'gente' && !x.saiu).length, v = S.fim.placar.find(x => x.lugar === 1);
  return linhaCerta({ id: S.semente, em: Math.round(S.ag), n: S.eq.map(x => x.nome), q: S.eq.map(x => x.peca), m: tipo.map(t => t === 'maquina' ? '1' : '0').join(''), l, rd: S.rod, pat: v ? v.pat : 0,
    mx: e ? { v: e.v, d: e.de, p: e.para, c: M.CASAS[e.c].nome } : null, cr: S.op.criador ? 1 : 0, ab: ficaram < 2 ? 1 : 0 }, Infinity);
}
// Acabou: entra, ou troca a linha que já havia. Voltou a andar (desfizeram a última jogada): sai.
function anota(M, lista, S, max) {
  if (!S) return lista;
  const ja = lista.find(r => r.id === S.semente), r = linha(M, S);
  if (!r) return ja ? lista.filter(x => x !== ja) : lista;
  if (ja && JSON.stringify(ja) === JSON.stringify(r)) return lista;
  return lista.filter(x => x !== ja).concat(r).sort(emOrdem).slice(-max);
}
// As partidas de hoje: da última para trás, até uma pausa comprida.
function deHoje(lista, agora = Date.now()) {
  const v = [];
  let t = agora;
  for (const r of lista.slice().reverse()) { if (t - r.em > PAUSA) break; v.unshift(r); t = r.em; }
  return v;
}
// Vitórias de cada um, de quem mais venceu para quem menos. Empatou na partida, cada um leva a sua.
function placar(lista) {
  const m = new Map();
  for (const r of lista) if (vale(r)) r.n.forEach((nome, i) => {
    const k = (gente(r, i) ? '' : '*') + chave(nome), x = m.get(k) || { k, v: 0, j: 0, ult: 0 };
    x.nome = nome; x.peca = r.q[i]; x.maq = !gente(r, i); x.j++;
    if (r.l[i] === 1) { x.v++; x.ult = r.em; }
    m.set(k, x);
  });
  return [...m.values()].filter(x => !x.maq || x.v).sort((a, b) => b.v - a.v || b.ult - a.ult || a.j - b.j || (a.k < b.k ? -1 : 1));
}
const vencedores = r => r.n.map((nome, i) => r.l[i] === 1 ? (gente(r, i) ? '' : '*') + chave(nome) : '').filter(Boolean);
// Quem está com a coroa: quem venceu a última partida que valeu. seguidas = quantas de uma vez.
function coroa(lista) {
  const v = lista.filter(vale), r = v[v.length - 1];
  if (!r) return null;
  const ks = vencedores(r);
  let seguidas = 0;
  for (let i = v.length - 1; i >= 0 && ks.some(k => vencedores(v[i]).includes(k)); i--) seguidas++;
  return { ks, nomes: r.n.filter((_, i) => r.l[i] === 1), seguidas, r };
}
const chaveDoLugar = e => ((e.era || e.tipo) === 'maquina' ? '*' : '') + chave(e.nome);
// Os lugares desta mesa que entram de coroa. A partida em andamento, ou que acabou de acabar, não conta para ela mesma.
function coroados(lista, S) {
  if (!S || S.op.criador) return [];
  const c = coroa(lista.filter(r => r.id !== S.semente && (S.fase === 'fim' || r.em <= S.ag + FUTURO)));
  return c ? S.eq.map((e, i) => c.ks.includes(chaveDoLugar(e)) ? i : -1).filter(i => i >= 0) : [];
}
// Os recordes da família, só das partidas que valeram. freguesia: o par que mais jogou, e quantas vezes um terminou na frente do outro.
function recordes(lista) {
  const v = lista.filter(vale), melhor = (f, maior = true) => v.reduce((a, r) => { const x = f(r); return x === null || (a && (maior ? x <= a.x : x >= a.x)) ? a : { x, r }; }, null);
  let seq = null;
  const atual = new Map();
  for (const r of v) {
    const ks = vencedores(r);
    for (const k of [...atual.keys()]) if (!ks.includes(k)) atual.delete(k);
    ks.forEach(k => { const x = (atual.get(k) || 0) + 1; atual.set(k, x); if (!seq || x > seq.x) seq = { x, nome: r.n.find((n, i) => (gente(r, i) ? '' : '*') + chave(n) === k), r }; });
  }
  const pares = new Map();
  for (const r of v) for (let a = 0; a < r.n.length; a++) for (let b = a + 1; b < r.n.length; b++) if (gente(r, a) && gente(r, b) && r.l[a] !== r.l[b]) {
    const [i, j] = chave(r.n[a]) < chave(r.n[b]) ? [a, b] : [b, a], k = chave(r.n[i]) + '|' + chave(r.n[j]), x = pares.get(k) || { a: 0, b: 0 };
    x.na = r.n[i]; x.nb = r.n[j]; x[r.l[i] < r.l[j] ? 'a' : 'b']++; pares.set(k, x);
  }
  const par = [...pares.values()].sort((x, y) => y.a + y.b - x.a - x.b || Math.abs(y.a - y.b) - Math.abs(x.a - x.b))[0] || null;
  return { partidas: v.length, aluguel: melhor(r => r.mx ? r.mx.v : null), patrimonio: melhor(r => r.pat), curta: melhor(r => r.rd, false), seguidas: seq && seq.x > 1 ? seq : null, par: par && par.a + par.b > 1 ? par : null };
}
// O que esta partida bateu. Só conta contra três partidas ou mais: antes disso, tudo seria recorde.
function bateu(lista, r) {
  const antes = lista.filter(x => x.id !== r.id && vale(x));
  if (!vale(r) || antes.length < 3) return [];
  const a = recordes(antes), v = [];
  if (r.mx && a.aluguel && r.mx.v > a.aluguel.x) v.push({ t: 'aluguel', de: a.aluguel.x, x: r.mx.v });
  if (r.pat > a.patrimonio.x) v.push({ t: 'patrimonio', de: a.patrimonio.x, x: r.pat });
  return v;
}
// As partidas que interessam a quem está nesta sala: duas pessoas dela, pelo menos. Nome de quem não está com ninguém daqui não sai do aparelho.
function daSala(lista, nomes) { const aqui = new Set(nomes.map(chave)); return lista.filter(r => pessoas(r).filter(n => aqui.has(chave(n))).length >= 2); }

const Campeao = { NA_SALA, GUARDA, chave, limpa, junta, linha, anota, vale, deHoje, placar, coroa, coroados, recordes, bateu, daSala, cria };

/* ---------- na tela ---------- */

const OURO = 'M3.200 19.500 1.800 8.200 7.600 12.100 12 4.500l4.400 7.600 5.800-3.900-1.400 11.300z';
const ESTILO = `
.coroa { flex: none; display: inline-block; vertical-align: -.12em; }
.coroado { position: relative; display: inline-grid; flex: none; }
.coroado .coroa { position: absolute; left: 50%; top: 0; transform: translate(-50%, -68%); filter: drop-shadow(0 1px 1px rgb(21 32 43 / .4)); }
.cartinha .coroa { margin-right: 2px; }
.cartinha.vez .coroa path { fill: #fff; }
.vitoria .pecas { padding-top: 20px; }
.emo-coroa .emo-figura { padding-top: 16px; }
.camp-frase { font-weight: 700; }
.camp-placar { display: grid; gap: 5px; }
.camp-placar li { display: flex; align-items: center; gap: 10px; min-height: 36px; font-size: 17px; }
.camp-placar li > span:not(.coroado) { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.camp-placar li b { font-size: 21px; font-weight: 800; font-variant-numeric: tabular-nums; }
.camp-placar .coroado { margin-block: 4px 0; }
.camp-selo { display: inline-block; padding: 2px 8px 1px; border-radius: 6px; background: var(--tinta); color: #fff; font-size: 13.5px; font-weight: 700; }
.camp-lista { display: grid; gap: 7px; }
.camp-lista li { display: grid; gap: 1px; padding-bottom: 7px; border-bottom: 1px solid rgb(21 32 43 / .14); line-height: 1.25; }
.camp-lista li:last-child { border: 0; padding-bottom: 0; }
.camp-lista span { font-size: 14.5px; color: var(--tinta2); }
.camp-lista .camp-selo { justify-self: start; color: #fff; font-size: 13.5px; }
`;

// o = { M, Arte, rs, esc, b, junta(lista), plural, guarda, mesa(), sala(), modo(), tela(), T(), pares(), nome(i), com(p, nome), momento(m), diz(t), desenha(), semQuebrar(f), abre(x), pergunta(...), titulo }
function cria(o) {
  const { M, Arte, rs, esc, b, plural } = o, d = o.doc || raiz.document;
  const seguro = (f, senao) => { try { return f(); } catch { return senao; } };      // o campeonato nunca para o jogo
  let lista = null, visto = null, vistaSr = null, mostrou = '', naPeca = '', pedi = -1;
  seguro(() => { const e = d.createElement('style'); e.textContent = ESTILO; d.head.appendChild(e); });
  const minha = () => { if (!lista) { const g = o.guarda.le('campeonato'); lista = limpa(g && g.l, GUARDA); } return lista; };
  function poe(l) { if (l === lista) return; lista = l; o.guarda.poe('campeonato', { v: 1, l }); }
  const naRede = () => o.modo() === 'rede' && !!o.sala();
  let srDe = null, srLimpa = [];                                 // a mesa chega igual muitas vezes: confere uma vez só
  const daMesa = () => { const sr = o.sala().sr; if (sr !== srDe) { srDe = sr; srLimpa = limpa(sr); } return srLimpa; };
  // A lista que vale agora: na sala, a que anda com a mesa, igual para todos; fora dela, a deste aparelho. A partida que acabou já entra.
  const atual = () => { const S = o.mesa(), base = naRede() ? daMesa() : minha(); return S && o.modo() !== 'solo' ? anota(M, base, S, GUARDA) : base; };

  // Chamada a cada desenho. Anota a partida que acabou, guarda o que a mesa trouxe e põe a coroa na peça.
  function olha() {
    seguro(() => {
      const S = o.mesa(), P = naRede() ? o.sala() : null;
      if (P && P.sr !== vistaSr) { vistaSr = P.sr; poe(junta(minha(), daSala(daMesa(), P.gente.map(g => g.nome)), GUARDA)); }
      if (S !== visto) {
        visto = S;
        if (S && o.modo() && o.modo() !== 'solo') { const l = minha(); if (S.fase === 'fim' || l.some(r => r.id === S.semente)) poe(anota(M, l, S, GUARDA)); }
      }
      if (!S || o.tela() !== 'jogo') return;
      const v = coroaNaMesa(), T = o.T(), k = S.semente + '|' + v;
      if (T && T.coroa && (naPeca !== k || T.__coroa !== k)) { naPeca = T.__coroa = k; o.semQuebrar(() => T.coroa(v)); }
      if (mostrou !== S.semente && S.tn === 1 && S.fase === 'rolar') {
        mostrou = S.semente;
        if (v.length) quandoPronta(S.semente, () => o.momento({ tipo: 'coroa', cor: '#6b4a00', q: [], figuras: v.map(i => ficha(S.eq[i].peca, 52, true)).join(''), titulo: `${o.junta(v.map(o.nome))} ${v.length > 1 ? 'defendem' : 'defende'} a coroa`, sub: resumoDeHoje() || 'Venceu a última partida.' }));
      }
    });
  }
  // A largada espera o tabuleiro aparecer e o aparelho desafogar (o relógio voltou a bater na hora): antes disso, ninguém veria a coroa chegar.
  function quandoPronta(semente, f, vez = 0) {
    const t0 = Date.now();
    setTimeout(() => seguro(() => { const S = o.mesa(); if (!S || S.semente !== semente || S.tn > 1 || vez > 30) return; if (o.T() && vez && Date.now() - t0 < 450) f(); else quandoPronta(semente, f, vez + 1); }), 300);
  }
  let coroaDe = [null, null, []];
  const coroaNaMesa = () => seguro(() => { const S = o.mesa(); if (!S || o.modo() === 'solo') return []; const l = naRede() ? daMesa() : minha(); if (coroaDe[0] !== S || coroaDe[1] !== l) coroaDe = [S, l, coroados(l, S)]; return coroaDe[2]; }, []);
  const svg = tam => `<svg class="coroa" width="${tam}" height="${tam}" viewBox="0 0 24 24" aria-hidden="true"><path d="${OURO}" fill="#ffc400" stroke="#5b3a00" stroke-width="1.700" stroke-linejoin="round"/></svg>`;
  const ficha = (peca, tam, com, rosto = Arte.ficha(peca, tam)) => com ? `<span class="coroado">${rosto}${svg(Math.round(tam * .62))}</span>` : rosto;      // rosto: o retrato do personagem, no fim da partida
  const tem = i => coroaNaMesa().includes(i);
  const marca = (i, tam) => tem(i) ? svg(tam) : '';              // ao lado do nome

  function resumoDeHoje() {
    const v = placar(deHoje(atual())).filter(x => x.v);
    return v.length ? `Placar de hoje: ${v.slice(0, 3).map(x => `${x.nome} ${x.v}`).join(', ')}.` : '';
  }
  function placarHTML(v, c) { return `<ol class="camp-placar">${v.slice(0, 10).map(x => `<li>${ficha(x.peca % Arte.PECAS.length, 30, c && c.ks.includes(x.k))}<span>${esc(x.nome)}</span><b>${x.v}</b></li>`).join('')}</ol>`; }

  // Na sala de espera: o placar de hoje e quem entra de coroa.
  function naSala() {
    return seguro(() => {
      const l = atual(), c = coroa(l), hoje = placar(deHoje(l)), P = o.sala();
      if (!c) return '';
      const aqui = new Set((P ? P.gente : []).map(g => chave(g.nome))), veio = c.ks.some(k => aqui.has(k) || k[0] === '*');
      const quem = esc(o.junta(c.nomes)), um = c.nomes.length < 2;
      return `<section class="bloco"><h2>Campeonato</h2><p class="camp-frase">${svg(20)} ${quem} ${um ? 'está' : 'estão'} com a coroa${c.seguidas > 1 ? `, ${c.seguidas} seguidas` : ''}.${veio ? '' : ' Hoje ela fica com quem vencer.'}</p>${hoje.some(x => x.v) ? placarHTML(hoje, c) : ''}${b('liso', 'campeonato', 'Ver recordes e partidas')}</section>`;
    }, '');
  }
  // No fim: o que aconteceu com a coroa, o placar e os recordes batidos.
  function fraseDaCoroa(r, antes) {
    const c = coroa(antes), ks = vencedores(r), nomes = o.junta(r.n.filter((_, i) => r.l[i] === 1)), varios = ks.length > 1;
    if (!c) return `${nomes} ${varios ? 'levam' : 'leva'} a primeira coroa.`;
    const fica = c.ks.some(k => ks.includes(k)), tinha = r.n.some((n, i) => c.ks.includes((gente(r, i) ? '' : '*') + chave(n)));
    if (fica) { const n = coroa(antes.concat(r)).seguidas; return `${nomes} ${varios ? 'seguem' : 'segue'} com a coroa: ${n} seguidas.`; }
    return tinha ? `${nomes} ${varios ? 'tiraram' : 'tirou'} a coroa de ${o.junta(c.nomes)}.` : `${nomes} ${varios ? 'levam' : 'leva'} a coroa.`;
  }
  const RECORDE = { aluguel: x => `Novo recorde da família, maior aluguel: <b>${rs(x.x)}</b>. Era ${rs(x.de)}.`, patrimonio: x => `Novo recorde da família, maior patrimônio de quem venceu: <b>${rs(x.x)}</b>. Era ${rs(x.de)}.` };
  function noFim() {
    return seguro(() => {
      const S = o.mesa();
      if (!S || S.fase !== 'fim' || o.modo() === 'solo') return '';
      const r = linha(M, S), l = atual(), antes = l.filter(x => x.id !== r.id);
      if (r.cr) return `<section class="bloco"><h2>Campeonato</h2><p><span class="camp-selo">Modo criador</span></p><p>Esta partida teve ajustes do administrador e não conta no campeonato. A coroa fica onde estava.</p></section>`;
      if (!vale(r)) return '';
      const novos = bateu(junta(minha(), antes, GUARDA), r);
      return `<section class="bloco"><h2>Campeonato</h2><p class="camp-frase">${svg(20)} ${esc(fraseDaCoroa(r, antes))}</p>${placarHTML(placar(deHoje(l, r.em)), coroa(l))}${novos.map(x => `<p>${RECORDE[x.t](x)}</p>`).join('')}<div class="duas">${b('claro', 'campeonato', 'Recordes')}${b('claro', 'camp-manda', 'Mandar placar')}</div></section>`;
    }, '');
  }
  // Os botões do fim. Quem está com a mesa começa; os outros pedem, e o pedido aparece para quem começa.
  function revanche(manda, quemCriou, volta) {
    const P = naRede() ? o.sala() : null, querem = P ? o.pares().filter(p => p.rv === P.g && !p.fora).map(p => { const i = P.assentos ? P.assentos.indexOf(p.id) : -1; return i >= 0 ? P.S.eq[i].nome : ''; }).filter(Boolean) : [];
    if (manda) return `${querem.length ? `<p class="espera"><b>${esc(o.junta(querem))}</b> ${querem.length > 1 ? 'querem' : 'quer'} revanche.</p>` : ''}${b('prim', 'denovo', 'Revanche<small>Mesma mesa, mesmas regras</small>')}`;
    if (!P || volta) return `<p class="espera">${volta ? 'Voltando para a partida.' : `Esperando ${quemCriou} começar outra partida.`}</p>`;
    return pedi === P.g ? `<p class="espera">Você pediu revanche. Esperando ${quemCriou} começar.</p>` : b('prim', 'camp-revanche', 'Quero revanche');
  }
  const quando = t => seguro(() => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), '');
  const linhaDoPlacar = () => { const v = placar(deHoje(atual())).filter(x => x.v), c = coroa(atual()); return { v, c }; };
  function texto() {
    const { v, c } = linhaDoPlacar(), R = recordes(minha());
    return [`${o.titulo}, campeonato.`, v.length ? `Placar de hoje: ${v.map(x => `${x.nome} ${x.v}`).join(', ')}.` : '', c ? `A coroa está com ${o.junta(c.nomes)}${c.seguidas > 1 ? `, ${c.seguidas} seguidas` : ''}.` : '',
      R.aluguel ? `Maior aluguel até hoje: ${rs(R.aluguel.x)}, de ${R.aluguel.r.n[R.aluguel.r.mx.d]} para ${R.aluguel.r.n[R.aluguel.r.mx.p]}.` : ''].filter(Boolean).join(' ');
  }
  // A folha do campeonato.
  function folha() {
    const l = o.mesa() || naRede() ? junta(minha(), atual(), GUARDA) : minha(), hoje = placar(deHoje(l)), sempre = placar(l), c = coroa(l), R = recordes(l), ult = l.slice(-12).reverse();
    const itens = [];
    if (R.aluguel) { const r = R.aluguel.r; itens.push(`Maior aluguel: <b>${rs(R.aluguel.x)}</b>, de ${esc(r.n[r.mx.d])} para ${esc(r.n[r.mx.p])}, ${esc(r.mx.c)}, em ${quando(r.em)}.`); }
    if (R.patrimonio && R.patrimonio.x) itens.push(`Maior patrimônio de quem venceu: <b>${rs(R.patrimonio.x)}</b>, ${esc(o.junta(R.patrimonio.r.n.filter((_, i) => R.patrimonio.r.l[i] === 1)))}, em ${quando(R.patrimonio.r.em)}.`);
    if (R.seguidas) itens.push(`Mais vitórias seguidas: <b>${esc(R.seguidas.nome)}</b>, ${R.seguidas.x}.`);
    if (R.curta && R.partidas > 1) itens.push(`Partida mais curta: <b>${R.curta.x} ${plural(R.curta.x, 'rodada', 'rodadas')}</b>, em ${quando(R.curta.r.em)}.`);
    if (R.par) { const [x, y, a, z] = R.par.a >= R.par.b ? [R.par.na, R.par.nb, R.par.a, R.par.b] : [R.par.nb, R.par.na, R.par.b, R.par.a]; itens.push(a === z ? `${esc(x)} e ${esc(y)} estão empatados: cada um terminou ${a} ${plural(a, 'vez', 'vezes')} na frente do outro.` : `<b>${esc(x)}</b> terminou na frente de ${esc(y)} em ${a} de ${a + z} partidas.`); }
    const bloco = (t, h) => `<section class="bloco"><h2>${t}</h2>${h}</section>`;
    return { titulo: 'Campeonato', corpo: !l.length ? '<p class="vazio">As partidas que vocês terminarem aparecem aqui, com a coroa e os recordes.</p>' :
      `${c ? `<p class="camp-frase">${svg(20)} ${esc(o.junta(c.nomes))} ${c.nomes.length > 1 ? 'estão' : 'está'} com a coroa.</p>` : ''}${hoje.some(x => x.v) ? bloco('Vitórias de hoje', placarHTML(hoje, c)) : ''}${sempre.length && R.partidas > deHoje(l).filter(vale).length ? bloco('Vitórias até hoje', placarHTML(sempre, c)) : ''}${itens.length ? bloco('Recordes da família', `<ul class="numeros">${itens.map(t => `<li>${t}</li>`).join('')}</ul>`) : ''}
      ${bloco('Últimas partidas', `<ol class="camp-lista">${ult.map(r => `<li><b>${quando(r.em)}, ${r.l.filter(x => x === 1).length > 1 ? 'empate de' : 'vitória de'} ${esc(o.junta(r.n.filter((_, i) => r.l[i] === 1)))}</b><span>${esc(r.n.join(', '))}. ${r.rd} ${plural(r.rd, 'rodada', 'rodadas')}.</span>${r.cr ? '<span class="camp-selo">Modo criador, não conta</span>' : !vale(r) ? '<span>Não conta: faltou gente até o fim.</span>' : ''}</li>`).join('')}</ol>`)}
      <p class="nota">Conta a partida entre duas pessoas ou mais, sem modo criador. Fica guardado neste aparelho, e quem entra na sala recebe as partidas de quem está nela.</p>${b('liso perigo', 'camp-apaga', 'Apagar deste aparelho')}`,
      pe: sempre.length ? b('prim', 'camp-manda', 'Mandar o placar') : '' };
  }
  const temHistoria = () => seguro(() => minha().length > 0, false);

  /* na sala, a lista que anda com a mesa */
  const nomesDa = P => P.gente.map(g => g.nome);
  // Quem está com a mesa, na sala de espera: junta a sua lista e as que os outros mandaram. Devolve o mesmo P se nada mudou.
  function recolhe(P, pares) {
    return seguro(() => {
      if (!P || P.S) return P;
      const nomes = nomesDa(P), tinha = limpa(P.sr);
      let l = tinha;
      for (const v of [minha(), ...pares.filter(p => p.sr && P.gente.some(g => g.id === p.id)).map(p => limpa(p.sr))]) l = junta(l, daSala(v, nomes).slice(-NA_SALA), NA_SALA);
      return l === tinha ? P : { ...P, sr: l };
    }, P);
  }
  // Os outros: o que tenho de quem está aqui e a mesa ainda não tem. null = nada a mandar.
  function paraMandar() {
    return seguro(() => {
      const P = naRede() ? o.sala() : null;
      if (!P || P.S) return null;
      const tem = new Set(daMesa().map(r => r.id)), cheia = tem.size >= NA_SALA ? daMesa()[0].em : 0, v = daSala(minha(), nomesDa(P)).slice(-NA_SALA).filter(r => !tem.has(r.id) && r.em > cheia);
      return v.length ? v : null;
    }, null);
  }
  // A partida acabou e vai começar outra, ou a mesa volta para a sala: a linha dela passa a andar com a mesa.
  const leva = (N, S) => seguro(() => S && S.fase === 'fim' ? { ...N, sr: anota(M, limpa(N.sr), S, NA_SALA) } : N, N);

  const toques = {
    campeonato() { o.abre('campeonato'); },
    'camp-revanche'() { const P = naRede() ? o.sala() : null; if (P) { pedi = P.g; o.avisaSala(); } o.desenha(); },
    'camp-manda'(x, bt) {
      const t = texto(), copia = () => { const diz = s => { bt.textContent = s; }; try { raiz.navigator.clipboard.writeText(t).then(() => diz('Placar copiado'), () => diz('Não deu para copiar')); } catch { diz('Não deu para copiar'); } };
      if (raiz.navigator.share) raiz.navigator.share({ title: o.titulo, text: t }).catch(e => { if (!e || e.name !== 'AbortError') copia(); }); else copia();
    },
    'camp-apaga'() { o.pergunta('Apagar o campeonato?', 'Somem deste aparelho as vitórias, a coroa e os recordes. Nos outros celulares, nada muda.', 'Deixar como está', 'Apagar', () => { poe([]); o.desenha(); }); },
  };
  // Quem venceu leva a coroa? (a tela do fim)
  const levou = () => seguro(() => { const S = o.mesa(), r = S && o.modo() !== 'solo' ? linha(M, S) : null; return !!r && vale(r); }, false);
  return { olha, marca, ficha, tem, levou, naSala, noFim, revanche, folha, temHistoria, recolhe, paraMandar, leva, toques, pediu: () => { const P = naRede() ? o.sala() : null; return P && pedi === P.g ? P.g : null; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = Campeao; else raiz.Campeao = Campeao;
})(typeof window !== 'undefined' ? window : globalThis);
