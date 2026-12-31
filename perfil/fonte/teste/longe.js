// Cartas que se ajudam nunca saem perto uma da outra, e o baralho continua com todas as cartas, sem repetir, com a virada 1 a cada 4.
const M = require('../src/motor.js');
const cartas = require('../cartas/todas.json');
const ctx = { cartas: Object.fromEntries(cartas.map(c => [c.id, c])) };
let juntos = 0, ruim = 0;
const N = +process.argv[2] || 3000;
for (let s = 0; s < N; s++) {
  const virada = s % 3 !== 0;
  const S = M.nova({ eq: [{ nome: 'a', tipo: 'gente' }, { nome: 'b', tipo: 'gente' }], oral: true, tamanho: 'longa', semente: 'l' + s, virada, vistas: s % 5 === 0 ? cartas.slice(0, 40).map(c => c.id) : [] }, ctx);
  const m = S.monte, fim = s % 5 === 0 ? 100 : 45;
  if (new Set(m).size !== m.length || m.length !== cartas.filter(c => virada || !c.v).length) { console.log('BARALHO ERRADO', s); process.exit(1); }
  for (let i = 0; i < fim; i++) for (let j = 0; j < i; j++) if ((ctx.cartas[m[i]].lg || []).includes(m[j]) && i - j <= 45 && i < 45) juntos++;
  if (virada && s % 5) for (let b = 0; b < 24; b += 4) if (m.slice(b, b + 4).filter(id => ctx.cartas[id].v).length !== 1) ruim++;
}
console.log(N, 'baralhos; pares juntos', juntos, '; blocos sem 1 carta da virada', ruim);
process.exit(juntos || ruim ? 1 : 0);
