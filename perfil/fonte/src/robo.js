// Adversários da máquina. Nenhum joga sabendo a resposta: cada dica aberta vale um tanto (1, 2 ou 3 de força),
// o robô soma esse "conhecimento" e só acerta quando a soma passa do limiar dele naquela carta. Antes disso, passa ou chuta errado.
// Tudo sai da semente da partida: recarregar a página não muda a decisão.
(function (raiz) {
'use strict';
const M = typeof module !== 'undefined' && module.exports ? require('./motor.js') : raiz.Motor;

// Tem de haver ao menos M.MAX_PARTICIPANTES nomes: cada pessoa da mesa pode ter pegado um deles, e nenhum vale como resposta (o build confere).
const NOMES = ['Garça', 'Tamanduá', 'Lontra', 'Sabiá', 'Arara', 'Seriema', 'Quati', 'Cutia', 'Biguá', 'Jaçanã'];   // nenhum pode ser resposta de carta: o build confere
const VALOR = [0, 1, 2.4, 5];                                  // quanto cada força de dica ensina
// limiar = base + sorteio de 0 a variação, ajustado pela dificuldade da carta. Em parte das cartas (branco) deu branco: demora bem mais.
// chute = chance de arriscar um palpite errado quando ainda não sabe.
const NIVEIS = [
  { nome: 'Fácil', base: 17, variacao: 20, branco: 0.35, chute: 0.45 },
  { nome: 'Médio', base: 12, variacao: 18, branco: 0.3, chute: 0.35 },
  { nome: 'Difícil', base: 7, variacao: 14, branco: 0.2, chute: 0.25 },
];
const PESO_DIF = { 1: 0.88, 2: 1, 3: 1.15 };

const dado = (S, quem, assunto) => M.sorteador([S.semente, 'robo', S.sorteadas, quem, assunto].join('|'))();

function conhecimento(S, ctx) {
  const c = ctx.cartas[S.carta.id];
  return S.carta.abertas.reduce((s, n) => {
    const item = S.carta.ordem[n - 1];
    return item.d === undefined ? s : s + VALOR[c.d[item.d][1]];
  }, 0);
}
function limiar(S, quem, ctx) {
  const N = NIVEIS[S.nivel] || NIVEIS[1];
  const c = ctx.cartas[S.carta.id];
  const branco = dado(S, quem, 'branco') < N.branco ? 1.7 : 1;
  const total = (N.base + dado(S, quem, 'limiar') * N.variacao) * branco * (PESO_DIF[c.dif] || 1);
  return S.carta.bonus ? total * 0.6 : total;                  // no bônus só abrem 5 números, então a máquina arrisca antes
}
const sabe = (S, quem, ctx) => conhecimento(S, ctx) >= limiar(S, quem, ctx);

// Um palpite errado e plausível: resposta de outra carta da mesma categoria, que ninguém disse ainda nesta rodada, nem com
// outras palavras, e que não saiu nesta partida (carta não repete: chutar uma já vista pareceria distração).
// Prefere as que estão bem no fim do monte, para não entregar a próxima. Sem nenhuma que sirva, a máquina passa.
function chuteErrado(S, quem, ctx, rnd) {
  const certa = ctx.cartas[S.carta.id];
  const saiu = new Set(S.usadasMonte.concat(S.hist.map(h => h.c)));
  const serve = id => {
    const c = ctx.cartas[id];
    return id !== certa.id && c.cat === certa.cat && !saiu.has(id) && !M.confere(c.r, certa, ctx)
      && !S.carta.palpites.some(p => M.confere(p.t, c, ctx));
  };
  const acha = ids => M.embaralha(ids, rnd).find(serve);
  const id = acha(S.monte.slice(S.mi + 25)) || acha(S.monte.slice(S.mi));
  return id ? ctx.cartas[id].r : '';
}

function numeroLivre(S, quem) {
  const livres = [];
  for (let n = 1; n <= M.NUMEROS; n++) if (!S.carta.abertas.includes(n)) livres.push(n);
  return livres[Math.floor(dado(S, quem, 'numero' + S.carta.abertas.length) * livres.length)];
}

// Quem fica melhor: ajudar o que está mais atrás, atrapalhar o que está mais na frente.
function alvo(S, quem, avanca) {
  const outros = S.eq.map((_, i) => i).filter(i => i !== quem);
  return outros.reduce((m, i) => (avanca ? S.pos[i] < S.pos[m] : S.pos[i] > S.pos[m]) ? i : m, outros[0]);
}

function palpite(S, quem, ctx) {
  const N = NIVEIS[S.nivel] || NIVEIS[1];
  if (sabe(S, quem, ctx)) return { t: 'palpite', texto: ctx.cartas[S.carta.id].r };
  const rnd = M.sorteador([S.semente, 'chute', S.sorteadas, quem, S.carta.abertas.length, S.carta.palpites.length].join('|'));
  if (rnd() < N.chute) {
    const texto = chuteErrado(S, quem, ctx, rnd);
    if (texto) return { t: 'palpite', texto };
  }
  return null;
}

// A próxima jogada de máquina nesta mesa, ou null se quem tem de agir é gente. Devolve {quem, acao}.
function pensa(S, ctx) {
  if (S.oral || S.fase === 'fim') return null;
  const robo = i => i >= 0 && S.eq[i].tipo === 'maquina';
  const faz = (quem, a) => ({ quem, acao: { ...a, v: S.v } });
  // Piloto: o lugar de quem saiu do jogo por um momento. Só faz a mesa andar: não dá palpite, não usa ficha e desiste do bônus.
  const piloto = i => !!S.eq[i].piloto;
  const primeiro = t => { const q = M.donos(S, t).find(robo); return q === undefined ? -1 : q; };
  let q;
  switch (S.fase) {
    case 'sorteio': q = primeiro('sortear'); return q < 0 ? null : faz(q, { t: 'sortear' });
    case 'numero':
      // máquina com ficha azul que já descobriu entra antes da próxima escolha
      q = M.donosDeFicha(S).filter(i => robo(i) && !piloto(i)).find(i => sabe(S, i, ctx));
      if (q !== undefined) return faz(q, { t: 'ficha' });
      return robo(S.vez) ? faz(S.vez, { t: 'numero', n: numeroLivre(S, S.vez) }) : null;
    case 'escolha': return robo(S.vez) ? faz(S.vez, { t: 'escolher', alvo: alvo(S, S.vez, S.evento.i === 'outroAvanca') }) : null;
    case 'perdeu': return robo(S.vez) ? faz(S.vez, { t: 'ok' }) : null;
    case 'palpite': return robo(S.vez) ? faz(S.vez, (!piloto(S.vez) && palpite(S, S.vez, ctx)) || { t: 'passar' }) : null;
    case 'palpiteFicha': return robo(S.fichaDe) ? faz(S.fichaDe, (!piloto(S.fichaDe) && palpite(S, S.fichaDe, ctx)) || { t: 'passar' }) : null;
    // só acontece se a máquina assumiu o lugar do mediador no meio do julgamento: o texto não bateu, então está errado
    case 'julga': case 'bonusJulga': return robo(S.med) ? faz(S.med, { t: 'julgar', certo: false }) : null;
    case 'bonusNumero': {
      const de = S.bonus.de;
      const n = M.usadas(S);
      if (!robo(de)) return null;
      if (piloto(de)) return faz(de, { t: 'desistir' });
      if (n > 0 && sabe(S, de, ctx)) return faz(de, { t: 'palpite', texto: ctx.cartas[S.carta.id].r });
      if (n < M.MAX_BONUS) return faz(de, { t: 'numero', n: numeroLivre(S, de) });
      return faz(de, palpite(S, de, ctx) || { t: 'desistir' });
    }
    case 'fimRodada': case 'fimBonus': q = primeiro('seguir'); return q < 0 ? null : faz(q, { t: 'seguir' });
  }
  return null;
}

// Quanto a tela espera antes desta jogada, para dar tempo de ler o que acabou de acontecer.
function espera(S, ctx) {
  // alguém de carne e osso tem ficha azul e pode usá-la agora: a máquina segura o próximo número para dar tempo de decidir
  const comFicha = S.fase === 'numero' && S.eq[S.vez].tipo === 'maquina' && M.donosDeFicha(S).some(i => S.eq[i].tipo === 'gente');
  return esperaBase(S, ctx) + (comFicha ? 5000 : 0);
}
function esperaBase(S, ctx) {
  if ((S.fase === 'fimRodada' || S.fase === 'fimBonus') && (S.eq[M.quemSegue(S)] || {}).piloto) return 12000;
  const e = S.evento;
  const leitura = texto => Math.max(2500, texto.length * 55);
  if (e && e.t === 'dica') return leitura(ctx.cartas[S.carta.id].d[e.d][0]);
  if (e && e.t === 'instrucao') return 2800;
  if (e && e.t === 'errou') return 1800;
  if (e && e.t === 'passou') return 1200;
  if (e && e.t === 'categoria') return 2600;
  if (S.fase === 'palpiteFicha' || S.fase === 'julga') return 1800;
  return 1500;
}

const api = { NOMES, NIVEIS, pensa, espera, conhecimento, limiar, sabe };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.Robo = api;
})(typeof window !== 'undefined' ? window : globalThis);
