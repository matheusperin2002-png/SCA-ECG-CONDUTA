// Mede o ritmo do jogo com máquinas: quantos números abertos por rodada e quantas rodadas dura cada tabuleiro.
// uso: node teste/ajuste.js [partidas por caso]
const M = require('../src/motor.js');
const R = require('../src/robo.js');
const { carregaCartas } = require('./cartas.js');
const ctx = { cartas: Object.fromEntries(carregaCartas().map(c => [c.id, c])) };
const N = +process.argv[2] || 200;
const media = v => v.reduce((a, b) => a + b, 0) / v.length;
const faixa = v => { const o = v.slice().sort((a, b) => a - b); return [o[Math.floor(o.length * 0.15)], o[Math.floor(o.length * 0.85)]]; };
function joga(n, nivel, tamanho, semente) {
  let S = M.nova({ eq: Array.from({ length: n }, (_, i) => ({ nome: 'M' + i, cor: '#fff', tipo: 'maquina' })), tamanho, semente, nivel }, ctx);
  let k = 0;
  while (S.fase !== 'fim' && k++ < 9000) { const j = R.pensa(S, ctx); S = M.aplica(S, j.quem, j.acao, 'maquina', ctx); }
  return S;
}
console.log('Números abertos por rodada (média), por nível e quantidade de adivinhadores');
for (let nivel = 0; nivel < 3; nivel++) {
  const l = [];
  for (let n = 2; n <= M.MAX_PARTICIPANTES; n++) { const u = []; for (let g = 0; g < N; g++) for (const h of joga(n, nivel, 'normal', `a${g}`).hist) if (!h.b && !h.i) u.push(h.u); l.push(`${n}: ${media(u).toFixed(1)}`); }
  console.log(' ', R.NIVEIS[nivel].nome, l.join('   '));
}
console.log('Rodadas por partida (nível médio), faixa de 70% das partidas e média');
for (const t of Object.keys(M.TAMANHOS)) {
  const l = [];
  for (let n = 2; n <= M.MAX_PARTICIPANTES; n++) { const r = []; for (let g = 0; g < N; g++) r.push(joga(n, 1, t, `b${g}`).rod); const [a, b] = faixa(r); l.push(`${n}: ${a} a ${b} (${media(r).toFixed(1)})`); }
  console.log(' ', t, l.join('   '));
}
let certos = 0, tot = 0;
for (let g = 0; g < N; g++) for (const h of joga(4, 1, 'normal', 'c' + g).hist) if (h.b) { tot++; if (h.q >= 0) certos++; }
console.log('Bônus acertados pela máquina média:', certos, 'de', tot);
// O difícil dá para vencer? Uma "pessoa" que ora descobre na primeira dica forte, ora fica sem ideia, contra as máquinas.
function duelo(n, nivel, base, variacao) {
  let v = 0;
  for (let g = 0; g < N; g++) {
    let S = M.nova({ eq: Array.from({ length: n }, (_, i) => ({ nome: 'P' + i, cor: '#fff', tipo: i ? 'maquina' : 'gente' })), tamanho: 'normal', semente: 'd' + g, nivel }, ctx);
    while (S.fase !== 'fim') {
      const age = M.quemAge(S);
      const eu = S.fase === 'numero' ? S.vez === 0 : age.includes(0);
      const j = eu ? null : R.pensa(S, ctx);
      if (j) { S = M.aplica(S, j.quem, j.acao, 'maquina', ctx); continue; }
      const c = S.carta && ctx.cartas[S.carta.id];
      const sei = S.carta && R.conhecimento(S, ctx) >= base + M.sorteador(S.semente + 'eu' + S.sorteadas)() * variacao;
      const livre = S.carta ? Array.from({ length: 20 }, (_, i) => i + 1).find(x => !S.carta.abertas.includes(x)) : 0;
      const a = { sorteio: { t: 'sortear' }, numero: { t: 'numero', n: livre }, escolha: { t: 'escolher', alvo: 1 }, perdeu: { t: 'ok' },
        palpite: sei ? { t: 'palpite', texto: c && c.r } : { t: 'passar' }, julga: { t: 'julgar', certo: false }, bonusJulga: { t: 'julgar', certo: false },
        fimRodada: { t: 'seguir' }, fimBonus: { t: 'seguir' },
        bonusNumero: sei && S.carta.abertas.length ? { t: 'palpite', texto: c && c.r } : S.carta && S.carta.abertas.length < 5 ? { t: 'numero', n: livre } : { t: 'desistir' } }[S.fase];
      const D = M.aplica(S, 0, { ...a, v: S.v }, 'gente', ctx);
      if (D === S) throw new Error('travou em ' + S.fase + ' ' + M.pode(S, 0, { ...a, v: S.v }, 'gente', ctx));
      S = D;
    }
    if (S.fim.quem === 0) v++;
  }
  return (100 * v / N).toFixed(0) + '%';
}
for (const [nome, b, vr] of [['craque', 5, 18], ['boa', 6, 26], ['mediana', 10, 30]]) {
  console.log('Vitórias de uma pessoa', nome + ':', R.NIVEIS.map((x, i) => `${x.nome} 1x1 ${duelo(2, i, b, vr)}, 1x3 ${duelo(4, i, b, vr)}, 1x5 ${duelo(6, i, b, vr)}, 1x7 ${duelo(8, i, b, vr)}`).join(' | '));
}
