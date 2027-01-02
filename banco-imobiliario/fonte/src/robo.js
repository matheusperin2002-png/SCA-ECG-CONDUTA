// A máquina. Só escolhe jogadas: quem confere e aplica é o Motor. Mesma mesa, mesma escolha (o acaso sai da semente da partida),
// então recarregar a página não muda o que ela ia fazer.
(function (raiz) {
'use strict';
const M = typeof module !== 'undefined' && module.exports ? require('./motor.js') : raiz.Motor;
const { CASAS, GRUPOS, LOJAS, TITULOS, TEMA } = M;
const NOMES = ['Jacira', 'Waldomiro', 'Neusa', 'Arlindo', 'Zuleica', 'Juvenal', 'Dirce', 'Osvaldo', 'Marlene', 'Genésio', 'Ivonete', 'Adelar'];

const acaso = (S, ...k) => M.passo(M.semente([S.semente, ...k].join('|')))[1];   // 0 a 1, igual para a mesma pergunta
const dez = v => Math.round(v / 10) * 10;

/* ---------- quanto vale ---------- */

// Valor de um conjunto de títulos para a pessoa i. dono = de quem é cada casa.
function carteira(S, i, dono = S.dono) {
  let v = 0;
  for (const g of GRUPOS) {
    const meus = g.filter(c => dono[c] === i);
    if (!meus.length) continue;
    const soma = meus.reduce((t, c) => t + CASAS[c].preco, 0);
    const alheio = new Set(g.filter(c => dono[c] >= 0 && dono[c] !== i).map(c => dono[c]));
    v += soma * (meus.length === 3 ? 2.3 : meus.length === 2 ? (alheio.size ? 1.3 : 1.5) : alheio.size ? 1 : 1.15);
  }
  const l = LOJAS.filter(c => dono[c] === i).length;
  const t = M.tabela(S).vale;
  v += l * 200 * (t.loja[0] + t.loja[2] * (l - 1));
  for (const c of TITULOS) if (dono[c] === i) { if (CASAS[c].t === 'empresa') v += t.empresa; if (S.hip[c]) v -= M.valorResgate(c); }
  return v;
}
// Quanto a casa c vale para i, se for dele.
function vale(S, i, c) {
  const k = CASAS[c];
  if (k.t === 'loja') { const t = M.tabela(S).vale.loja; return 200 * (t[0] + t[1] * LOJAS.filter(x => x !== c && S.dono[x] === i).length); }
  if (k.t === 'empresa') return M.tabela(S).vale.empresa;
  const outros = GRUPOS[k.g].filter(x => x !== c).map(x => S.dono[x]);
  const meus = outros.filter(x => x === i).length;
  let f = meus === 2 ? 2.4 : meus === 1 ? 1.5 : outros.some(x => x >= 0) ? 1 : 1.25;
  if (outros[0] >= 0 && outros[0] === outros[1] && outros[0] !== i) f = 1.5;      // comprar aqui impede alguém de fechar o grupo
  return k.preco * f;
}
// O pior aluguel que pode cair na próxima volta de dados.
function perigo(S, i) {
  let p = 0;
  for (let d = 2; d <= 12; d++) { const c = (S.pos[i] + d) % M.N; if (S.dono[c] >= 0 && S.dono[c] !== i) p = Math.max(p, M.aluguel(S, c, d)); }
  return p;
}
const nivel = (S, i) => S.eq[i].piloto ? 1 : S.eq[i].nivel !== undefined ? S.eq[i].nivel : S.op.nivel;      // eq[i].nivel só existe nos testes
const reserva = (S, i) => nivel(S, i) === 0 ? 300 : nivel(S, i) === 1 ? 150 : Math.min(600, Math.max(100, Math.round(perigo(S, i) * .6)));

/* ---------- querer ou não querer ---------- */

// O que a casa c é para i: fecha o grupo, junta com as dele, barra o grupo de outro, ou não combina com nada dele.
function laco(S, i, c) {
  const k = CASAS[c];
  if (k.t === 'loja') return LOJAS.some(x => x !== c && S.dono[x] === i) ? 'junta' : 'novo';
  if (k.t === 'empresa') return TITULOS.some(x => x !== c && CASAS[x].t === 'empresa' && S.dono[x] === i) ? 'parecida' : 'solta';
  const outros = GRUPOS[k.g].filter(x => x !== c).map(x => S.dono[x]), meus = outros.filter(x => x === i).length;
  if (meus) return meus === 2 ? 'fecha' : 'junta';
  return outros[0] >= 0 && outros[0] === outros[1] ? 'barra' : outros.some(x => x >= 0) ? 'dividido' : 'novo';
}
// A chance de querer, por nível (fácil, média, difícil). Quanto mais difícil, mais ela junta imóvel parecido e menos gasta com o que não combina.
const QUER = { fecha: [.72, .97, 1], junta: [.6, .88, .98], barra: [.35, .6, .85], parecida: [.52, .68, .8], novo: [.5, .48, .48], solta: [.46, .4, .34], dividido: [.48, .32, .2] };
const FORTE = { fecha: 1, junta: 1, barra: 1, parecida: 1 };
function vontade(S, i, c) {
  const n = nivel(S, i), l = laco(S, i, c);
  const q = M.tabela(S).quer || {};
  let p = (q[CASAS[c].t === 'loja' && l === 'novo' ? 'loja' : l] || QUER[l])[n];
  if (n < 2 || !FORTE[l]) p += (acaso(S, 'jeito', i) - .5) * .24 + (acaso(S, 'gosto', i, c) - .5) * [.4, .24, .16][n];      // cada máquina tem o seu jeito e as suas preferências
  if (!FORTE[l] && S.rod > 6 && M.livre(S, i) > 1200) p += .12;                       // dinheiro sobrando
  return p;
}

/* ---------- levantar dinheiro ---------- */

// Uma venda ou hipoteca por vez, começando pelo que faz menos falta. null: não há mais o que vender.
function levanta(S, i, poupa = []) {
  let h = -1, hv = Infinity;
  for (const c of TITULOS) if (S.dono[c] === i && !S.hip[c] && !M.grupoComObra(S, c) && !poupa.includes(c)) { const v = vale(S, i, c); if (v < hv) { hv = v; h = c; } }
  const temObra = TITULOS.some(c => S.dono[c] === i && S.obra[c]);
  if (h >= 0 && (hv < 420 || !temObra)) return { t: 'hipotecar', casa: h };
  if (temObra && !poupa.length) {
    let o = -1;
    for (const c of TITULOS) if (S.dono[c] === i && S.obra[c] && S.obra[c] === Math.max(...M.grupoDe(c).map(k => S.obra[k])) && (o < 0 || CASAS[c].casa < CASAS[o].casa)) o = c;
    if (o >= 0) return { t: 'vender', casa: o, de: S.obra[o] };
  }
  return h >= 0 ? { t: 'hipotecar', casa: h } : null;
}

/* ---------- na vez ---------- */

// Parou numa cidade toda sua: constrói o que der. A chance demora a voltar, então guarda menos dinheiro do que de costume; a difícil ainda resgata o que trava a obra.
function constroi(S, i) {
  const g = M.grupoDe(S.pos[i]), n = nivel(S, i);
  if (!g || !g.every(c => S.dono[c] === i)) return null;
  const sobra = M.livre(S, i) - Math.round(reserva(S, i) * [1, .7, .5][n]);
  const presa = g.find(c => S.hip[c]);
  if (presa !== undefined) return n && sobra >= M.valorResgate(presa) + CASAS[presa].casa ? { t: 'resgatar', casa: presa } : null;
  const min = Math.min(...g.map(c => S.obra[c]));
  const c = g.slice().reverse().find(k => S.obra[k] === min);                     // começa pela mais cara
  return min < 5 && CASAS[c].casa <= sobra ? { t: 'construir', casa: c, de: S.obra[c] } : null;
}
function resgata(S, i) {
  const sobra = M.livre(S, i) - reserva(S, i);
  const c = TITULOS.filter(k => S.dono[k] === i && S.hip[k] && M.valorResgate(k) <= sobra - (M.grupoTodo(S, k) ? 0 : 200)).sort((a, b) => vale(S, i, b) - vale(S, i, a))[0];
  return c === undefined ? null : { t: 'resgatar', casa: c };
}

// Como fica a mesa para cada lado se a troca acontecer.
function saldoDaTroca(S, p) {
  const dono = S.dono.slice();
  p.da.c.forEach(c => { dono[c] = p.para; });
  p.quer.c.forEach(c => { dono[c] = p.de; });
  const caixa = (i, r, e) => (r.r - e.r) + (r.p - e.p) * 40;
  const fecha = (i, antes, depois) => GRUPOS.some(g => g.every(c => depois[c] === i) && !g.every(c => antes[c] === i));
  const g = (i, r, e) => carteira(S, i, dono) - carteira(S, i) + caixa(i, r, e);
  return { de: g(p.de, p.quer, p.da), para: g(p.para, p.da, p.quer), fechaDe: fecha(p.de, S.dono, dono), fechaPara: fecha(p.para, S.dono, dono) };
}
// A troca interessa a quem? Desconta a vantagem que ela dá ao outro lado.
function interessa(S, p, i) {
  const g = saldoDaTroca(S, p), meu = i === p.de ? g.de : g.para, dele = i === p.de ? g.para : g.de;
  const eleFecha = i === p.de ? g.fechaPara : g.fechaDe, euFecho = i === p.de ? g.fechaDe : g.fechaPara;
  const n = nivel(S, i);
  const medo = n === 0 ? 0 : eleFecha ? (euFecho ? .25 : .7) : 0;
  const entrega = i === p.de ? p.da : p.quer;
  if (entrega.r && M.livre(S, i) - entrega.r < (euFecho ? 50 : reserva(S, i))) return -Infinity;
  return meu - medo * Math.max(0, dele) - [0, 20, 50][n];
}
function propoe(S, i) {
  if (S.eq[i].piloto || S.prop.some(p => p.de === i)) return null;
  const doTurno = S.ev.slice(S.ev.map(e => e.t).lastIndexOf('vez') + 1);
  if (doTurno.some(e => e.t === 'propoe' && e.de === i)) return null;
  if (acaso(S, 'troca', i, S.rod) > [.25, .45, .6][nivel(S, i)]) return null;
  const livres = c => !M.grupoComObra(S, c);
  let melhor = null;
  const tenta = (j, da, quer) => {
    const p = { de: i, para: j, da: { c: [], r: 0, p: 0, ...da }, quer: { c: [], r: 0, p: 0, ...quer } };
    if (M.trocaVale(S, p)) return;
    const meu = interessa(S, p, i);
    if (meu < 0) return;
    const g = saldoDaTroca(S, p);
    if (S.eq[j].tipo === 'maquina' ? S.eq[j].piloto || interessa(S, p, j) < 0 : g.para < 30) return;
    if (!melhor || meu > melhor.meu) melhor = { meu, p };
  };
  for (const g of GRUPOS) {
    const falta = g.filter(c => S.dono[c] !== i);
    if (falta.length !== 1 || S.dono[falta[0]] < 0 || !livres(falta[0])) continue;
    const c = falta[0], j = S.dono[c];
    const base = CASAS[c].preco;
    for (const f of [1.3, 1.7, 2.1, 2.6, 3.2]) tenta(j, { r: dez(base * f) }, { c: [c] });
    for (const h of TITULOS) {                                   // uma minha que interessa a ele, com o troco certo
      if (S.dono[h] !== i || !livres(h) || (CASAS[h].t === 'cidade' && CASAS[h].g === CASAS[c].g)) continue;
      for (const r of [0, 50, 100, 200, 350, 500]) { tenta(j, { c: [h], r }, { c: [c] }); if (r) tenta(j, { c: [h] }, { c: [c], r }); }
    }
  }
  return melhor ? { t: 'propor', para: melhor.p.para, da: melhor.p.da, quer: melhor.p.quer } : null;
}

// A jogada do lugar i quando a mesa espera por ele. Sempre devolve alguma coisa que o Motor aceita.
function pensa(S, i) {
  const tk = S.tk;
  if (S.fase === 'divida') {
    const d = S.dividas[0];
    if (M.alcance(S, i) < d.valor) return { t: 'falir', tk };
    return levanta(S, i) || { t: 'falir', tk };
  }
  if (S.fase === 'cobranca') { const d = M.aPagar(S, i)[0]; return d ? { t: 'quitar', id: d.id } : null; }      // a máquina paga sozinha dentro do motor; isto é para quem pensa por uma pessoa
  if (S.fase === 'carta') return { t: 'ok', tk };
  if (S.fase === 'obras') return (!S.eq[i].piloto && constroi(S, i)) || { t: 'seguir', tk };
  if (S.fase === 'comprar') {
    const c = S.pos[i], k = CASAS[c], n = nivel(S, i), l = laco(S, i, c), fecha = l === 'fecha', tenho = M.livre(S, i);
    if (tenho >= k.preco) {
      let p = vontade(S, i, c);
      if (tenho - k.preco < (FORTE[l] ? [100, 40, 10] : [150, 120, 150])[n]) p *= [.5, .4, .25][n];                          // ficaria sem caixa
      else if (!FORTE[l]) p *= 1 - .6 * Math.max(0, k.preco / tenho - .35);                                                  // caro para o que tem
      return acaso(S, 'compra', i, S.tn) < p ? { t: 'comprar', tk } : { t: 'leiloar', tk };
    }
    if (fecha && n > 0 && !S.eq[i].piloto) {            // vale hipotecar para fechar o grupo
      const poupa = GRUPOS[k.g];
      const da = TITULOS.reduce((t, x) => t + (S.dono[x] === i && !S.hip[x] && !M.grupoComObra(S, x) && !poupa.includes(x) ? M.valorHipoteca(x) : 0), tenho);
      if (da >= k.preco) { const a = levanta(S, i, poupa); if (a) return a; }
    }
    return { t: 'leiloar', tk };
  }
  if (S.fase === 'rolar') {
    if (!S.eq[i].piloto) { const a = resgata(S, i) || propoe(S, i); if (a) return a; }
    if (S.preso[i]) {
      const sobrando = TITULOS.filter(c => S.dono[c] < 0).length / TITULOS.length;
      const quer = sobrando > .25 || perigo(S, i) < 120;          // no começo vale sair logo; no fim, ficar parado é mais seguro
      if (quer && S.passes[i]) return { t: 'passe', tk };
      if (quer && S.saldo[i] >= TEMA.fianca + 100) return { t: 'pagar', tk };
    }
    return { t: 'rolar', tk };
  }
  return null;
}

/* ---------- leilão e propostas, a qualquer hora ---------- */

const teto = (S, i) => {
  const c = S.leilao.casa;
  const v = vale(S, i, c) * ([.55, .75, .85][nivel(S, i)] + .35 * acaso(S, 'leilao', S.leilao.casa, S.tn, i));
  const fecha = CASAS[c].t === 'cidade' && GRUPOS[CASAS[c].g].every(x => x === c || S.dono[x] === i);
  return Math.floor(Math.min(v, S.saldo[i] - (fecha ? 0 : [80, 40, 20][nivel(S, i)])) / 10) * 10;
};
// Entra na disputa? O que combina com os dela interessa quase sempre; o resto, só em parte dos leilões: os outros passam sem lance.
function entraNoLeilao(S, i) {
  const l = S.leilao, c = l.casa, q = laco(S, i, c), sorte = acaso(S, 'entra', l.id, i);
  if (i === S.vez && M.livre(S, i) >= CASAS[c].preco) return false;                  // acabou de recusar a compra
  return FORTE[q] ? sorte < vontade(S, i, c) * (q === 'fecha' ? 1 : .7) : acaso(S, 'clima', l.id) < .4 && sorte < vontade(S, i, c) * .8;
}
function noLeilao(S, i) {
  const l = S.leilao;
  if (!l.dentro.includes(i) || l.de === i) return null;
  if (!S.eq[i].piloto && !entraNoLeilao(S, i)) {
    const gente = j => S.eq[j].tipo === 'gente';
    if (l.de < 0 ? l.dentro.some(gente) : gente(l.de)) { if (l.de < 0) return null; }  // com gente na disputa ela espera, e não deixa levar de graça
    else return { t: 'sair', id: l.id };
  }
  const min = l.de < 0 ? TEMA.minimoLeilao : l.lance + TEMA.passoLeilao;
  const max = S.eq[i].piloto ? 0 : teto(S, i);
  if (max < min) return { t: 'sair', id: l.id };
  const passo = Math.max(min, dez(l.lance + (max - l.lance) * .3));
  return { t: 'lance', id: l.id, valor: Math.min(max, passo) };
}

// Recusaria por pouco? Responde com a mesma troca e o dinheiro que a convenceria. Só a uma pessoa, uma vez por conversa, e nunca mais do que a pessoa tem.
function contrapoe(S, p) {
  const i = p.para, j = p.de;
  if (p.maq || S.eq[i].piloto || S.eq[j].tipo !== 'gente' || S.prop.some(x => x.de === i && x.para !== j)) return null;      // a oferta dela a outra pessoa continua na mesa
  const preco = l => l.c.reduce((t, c) => t + CASAS[c].preco, 0), teto = Math.max(100, preco(p.quer), preco(p.da) / 2);
  for (let x = 10; x <= teto; x += 10) {
    const r = p.da.r - p.quer.r + x, a = { t: 'propor', id: p.id, para: j, da: { ...p.quer, r: Math.max(0, -r) }, quer: { ...p.da, r: Math.max(0, r) } };
    if (interessa(S, { de: i, para: j, da: a.da, quer: a.quer }, i) >= 0) return M.pode(S, i, a, 'maquina') ? null : a;
  }
  return null;
}

// A próxima jogada de máquina na mesa: {quem, acao, calma (ms de pausa antes)}, ou null se agora é com as pessoas.
function proxima(S) {
  if (S.fase === 'fim') return null;
  const maq = i => i >= 0 && S.vivo[i] && S.eq[i].tipo === 'maquina';
  for (const p of S.prop) if (maq(p.para)) {
    const bom = !S.eq[p.para].piloto && !M.trocaVale(S, p) && interessa(S, p, p.para) >= 0;
    return { quem: p.para, acao: bom ? { t: 'aceitar', id: p.id } : contrapoe(S, p) || { t: 'recusar', id: p.id }, calma: 2400 };
  }
  if (S.fase === 'leilao') {
    const l = S.leilao;
    const ordem = l.dentro.filter(i => maq(i) && i !== l.de).sort((a, b) => acaso(S, 'ordem', l.id, l.lance, a) - acaso(S, 'ordem', l.id, l.lance, b));
    for (const i of ordem) { const a = noLeilao(S, i); if (a && a.t === 'sair') return { quem: i, acao: a, calma: 500 }; }
    for (const i of ordem) { const a = noLeilao(S, i); if (a) return { quem: i, acao: a, calma: 1800 + Math.floor(1400 * acaso(S, 'pausa', l.id, l.lance)) }; }
    return null;
  }
  const i = S.fase === 'cobranca' ? S.eq.findIndex((_, k) => maq(k) && M.aPagar(S, k).length) : M.esperado(S);
  if (!maq(i)) return null;
  const acao = pensa(S, i);
  return acao ? { quem: i, acao, calma: { rolar: 800, ok: 3600, comprar: 1700, leiloar: 1700, construir: 1100, seguir: 700, propor: 1500 }[acao.t] || 1300 } : null;
}

// Cada entrada põe em uso o tabuleiro da mesa que recebeu.
const com = o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, (S, ...a) => { M.usa(S); return f(S, ...a); }]));
const Robo = { NOMES, ...com({ proxima, pensa, interessa, vale, laco, saldoDaTroca, perigo, carteira }) };
if (typeof module !== 'undefined' && module.exports) module.exports = Robo; else raiz.Robo = Robo;
})(typeof window !== 'undefined' ? window : globalThis);
