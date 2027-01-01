// Quem volta de um tempo sem internet não pode desfazer o que os outros jogaram. Cenas fixas, com o código puro de src/rede.js.
// uso: node teste/semrede.js [outro rede.js]
const path = require('path');
const M = require('../src/motor.js');
const Sala = require(path.resolve(process.argv[2] || path.join(__dirname, '../src/rede.js')));
const { carregaCartas } = require('./cartas.js');
const ctx = { cartas: Object.fromEntries(carregaCartas().map(c => [c.id, c])) };
let ruins = 0;
const ok = (v, m) => { if (!v) ruins++; console.log((v ? 'passou  ' : 'FALHOU  ') + m); };
const T = Sala.TEMPOS;
const ids = n => Array.from({ length: n }, (_, i) => i.toString(16).repeat(12));
function mesa(n) {
  const v = ids(n);
  let P = Sala.nova('ABCD', v[0], 'P0', { tamanho: 'curta', nivel: 1, cats: M.CATEGORIAS, virada: true });
  P = Sala.atualiza(P, v.slice(1).map((id, i) => ({ id, nm: 'P' + (i + 1), t: 1, mx: Sala.MAX })));
  return Sala.comeca(P, v.map((_, i) => '#' + i), 'x', [], ctx);
}
const com = (P, v, o = {}) => ({ ...P, ...o, S: { ...P.S, v } });
const papel = o => ({ sinc: 0, semEm: 0, guardaEm: 0, passei: 0, atrasEm: 0, ...o });
const par = (id, P, o = {}) => ({ id, mx: Sala.MAX, x: Sala.chave(P), o: null, s: null, fora: null, P: null, ...o });
const E = (id, P, o) => ({ id, cod: 'ABCD', dono: P.h, P, ...papel(o) });

// 1. O dono ficou 30 s sem internet com a mesa na v5. Beto assumiu, jogou até a v9 e sumiu. Caio tem a v9 e ainda não a repetiu.
{
  const V = ids(3), P = mesa(3), velha = com(P, 5), nova = com(P, 9, { m: 1, gu: V[1], r: 4 });
  const caiu = 100000, voltou = caiu + 30000;
  const ve = (ms, o = {}) => ({ agora: voltou + ms, visivel: true, escondidoEm: 0, prova: voltou, ouviu: voltou + ms, pares: [par(V[2], nova, o)] });
  const quieto = [3100, 5000, 9000].every(ms => { const N = Sala.passo(E(V[0], velha, { sinc: caiu }), ve(ms)); return N.sinc && N.P.m === 0; });
  ok(quieto, 'o dono volta depois de 30 s, sabe que existe mesa mais nova e espera por ela, sem impor a velha');
  const N = Sala.passo(E(V[0], velha, { sinc: caiu }), ve(4000, { P: nova }));
  ok(N.P.S.v === 9, 'quando a mesa nova chega, o dono fica com ela');
  const D = Sala.passo(E(V[0], velha, { sinc: caiu }), ve(T.DESISTE + 100));
  ok(!D.sinc && D.P.m === 2, 'se ela não chega em 10 s com a internet de volta, a partida segue com a que existe');
  ok(Sala.passo(E(V[0], velha, { sinc: caiu }), { ...ve(T.DESISTE + 100), visivel: false }).sinc > 0, 'com a página escondida ele não desiste de esperar');
}
// 2. Um convidado volta, e quem está com a mesa sumiu: ele não pode assumir com a velha contando o tempo em que esteve sem internet.
{
  const V = ids(4), P = mesa(4), velha = com(P, 5), nova = com(P, 9, { r: 4 });
  const caiu = 100000, voltou = caiu + 30000;
  const R = ms => ({ agora: voltou + ms, visivel: true, escondidoEm: 0, prova: voltou, ouviu: voltou + ms, pares: [par(V[2], nova)] });
  let X = E(V[1], velha, { sinc: caiu, semEm: caiu }); let cedo = false;
  for (let ms = 100; ms <= 9500; ms += 300) { X = Sala.passo(X, R(ms)); if (X.P.gu === V[1]) cedo = true; }
  ok(!cedo, 'um convidado volta, falta quem está com a mesa, e ele não assume com a mesa velha');
}
// 3. Ligação que voltou por um instante e caiu de novo, sem o aparelho perceber: sozinho no escuro, ninguém assume.
{
  const V = ids(3), P = mesa(3), velha = com(P, 5), voltou = 130000;
  const R = { agora: voltou + 4500, visivel: true, escondidoEm: 0, prova: voltou, ouviu: voltou + 1200, pares: [] };
  ok(Sala.passo(E(V[0], velha, { sinc: 100000 }), R).sinc > 0, 'a internet piscou: o dono continua esperando');
  ok(Sala.passo(E(V[1], velha, { semEm: voltou }), R).P.gu === V[0], 'a internet piscou: o convidado não assume');
}
// 4. Mesa de 10: o décimo conta como todo mundo.
{
  const V = ids(10), P = mesa(10), velha = com(P, 5), nova = com(P, 9, { m: 1, gu: V[1], r: 4 });
  const agora = 200000, R = { agora, visivel: true, escondidoEm: 0, prova: 100000, ouviu: agora };
  let X = E(V[9], P, { semEm: 150000 });
  X = Sala.passo(X, { ...R, pares: V.slice(0, 9).map(id => par(id, P, { fora: 1 })) });
  ok(X.P.gu === V[9], 'os nove primeiros saem da tela e o décimo segura a partida');
  const N = Sala.passo(E(V[0], velha, { sinc: 170000 }), { ...R, prova: agora - 5000, pares: [par(V[9], nova)] });
  ok(N.sinc && N.P.m === 0, 'o dono volta e só o décimo sabe da mesa nova: espera por ela');
  const A = Sala.passo(E(V[2], nova, {}), { ...R, pares: [par(V[9], velha)] });
  ok(A.atrasEm > 0, 'o décimo ficou com a mesa velha: alguém repete a nova para ele');
}
console.log(ruins ? ruins + ' FALHAS' : 'SEM REDE OK');
process.exit(ruins ? 1 : 0);
