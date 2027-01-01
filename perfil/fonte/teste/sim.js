// Partidas inteiras só no motor, com um juiz à parte que refaz as contas de cada rodada sem olhar para o motor.
// uso: node teste/sim.js [partidas]      (padrão 2400)
const fs = require('fs');
const M = require('../src/motor.js');
const R = require('../src/robo.js');
const { carregaCartas } = require('./cartas.js');
const N = +process.argv[2] || 2400;
const lista = carregaCartas();
const ctx = { cartas: Object.fromEntries(lista.map(c => [c.id, c])) };
const falhas = [];
const falha = m => { falhas.push(m); if (falhas.length < 15) console.log('FALHA', m); };
const conta = { partidas: 0, rodadas: 0, acoes: 0, bonus: 0, fichas: 0, semFichaLivre: 0, instrucao: 0, semAcerto: 0, recusas: 0, reembaralhos: 0, vinte: 0 };

// jogada de uma pessoa sorteada: tudo que a fase permite, inclusive as escolhas raras
// 1 em cada 10 partidas é de gente que nunca acerta: exercita os 20 números abertos e as fichas acabando
let burra = false;
function gente(S, rnd) {
  const age = M.quemAge(S);
  const c = S.carta && ctx.cartas[S.carta.id];
  const livres = S.carta ? Array.from({ length: 20 }, (_, i) => i + 1).filter(n => !S.carta.abertas.includes(n)) : [];
  const sorteia = v => v[Math.floor(rnd() * v.length)];
  const outro = () => sorteia(S.eq.map((_, i) => i).filter(i => i !== S.vez));
  const sabido = !burra && rnd() < Math.min(0.5, M.usadas(S) * 0.035);
  // metade dos palpites errados é a resposta de outra carta, com as palavras de quem fala
  const deOutra = () => { const o = sorteia(lista.filter(x => x.cat === c.cat && x.id !== c.id)); const t = sorteia([o.r, ...o.ac]).slice(0, 60); return M.confere(t, c, ctx) ? 'sem ideia' : t; };
  const dizer = () => sabido ? c.r : rnd() < 0.5 ? deOutra() : 'palpite sem sentido ' + Math.floor(rnd() * 99);
  const a = (() => {
    switch (S.fase) {
      case 'sorteio': return { t: 'sortear' };
      case 'numero': {
        const d = M.donosDeFicha(S).filter(i => S.eq[i].tipo === 'gente');
        if (d.length && rnd() < 0.4) { const de = sorteia(d); return S.oral ? { t: 'ficha', de } : { t: 'ficha', quem: de }; }
        return { t: 'numero', n: sorteia(livres) };
      }
      case 'escolha': return { t: 'escolher', alvo: outro() };
      case 'perdeu': return { t: 'ok' };
      case 'palpite': case 'palpiteFicha':
        if (S.oral) return { t: 'julgar', certo: sabido };
        return rnd() < 0.5 && !sabido ? { t: 'passar' } : { t: 'palpite', texto: dizer() };
      case 'julga': case 'bonusJulga': return { t: 'julgar', certo: !burra && rnd() < 0.08 };
      case 'bonusNumero': {
        const n = M.usadas(S);
        if (n > 0 && (n >= 5 || rnd() < 0.3)) {
          if (rnd() < 0.2) return { t: 'desistir' };
          return S.oral ? { t: 'julgar', certo: !burra && rnd() < 0.5 } : { t: 'palpite', texto: !burra && rnd() < 0.5 ? c.r : 'nada a ver' };
        }
        return { t: 'numero', n: sorteia(livres) };
      }
      case 'fimRodada': case 'fimBonus': return { t: 'seguir' };
    }
  })();
  let quem = a.quem !== undefined ? a.quem : S.fase === 'numero' && a.t === 'numero' ? (S.oral ? S.med : S.vez) : age[0];
  delete a.quem;
  return { quem, acao: { ...a, v: S.v } };
}

function confereEstado(S) {
  const soma = S.fichas.reduce((a, b) => a + b, 0);
  if (soma < 0 || soma > 5 || S.fichas.some(f => f < 0)) falha('fichas ' + S.fichas);
  if (S.pos.some(p => p < 0 || p > S.casas)) falha('posição fora do tabuleiro ' + S.pos);
  if (S.fase !== 'fim' && !M.quemAge(S).length) falha('ninguém pode agir na fase ' + S.fase);
  if (soma === 5 && S.fase === 'numero' && S.carta.abertas.length === 0) {
    conta.semFichaLivre++;
    if (S.carta.ordem.some(x => x.i === 'ficha')) falha('sorteou ficha azul sem haver ficha livre');
  }
  if (S.eq.length === 2 && S.carta && S.carta.ordem.some(x => x.i === 'ficha')) falha('sorteou ficha azul com 2 participantes, que nunca poderiam usar');
  if (S.carta) {
    if (new Set(S.carta.abertas).size !== S.carta.abertas.length) falha('número repetido');
    const inst = S.carta.ordem.filter(x => x.i);
    if (S.carta.ordem.length !== 20 || inst.length !== 2 || inst[0].i === inst[1].i) falha('carta montada errado');
    if (new Set(S.carta.ordem.filter(x => x.d !== undefined).map(x => x.d)).size !== 18) falha('dicas repetidas');
    if (S.vez === S.med && !S.bonus) falha('a vez caiu no mediador');
  }
}

// Palpite errado da máquina: resposta de carta que ainda não saiu e que ninguém disse nesta rodada, nem com outras palavras.
const cartaDe = new Map(lista.map(c => [c.r, c]));
function confereChute(S, texto, saiu) {
  const c = cartaDe.get(texto);
  if (!c) return falha('a máquina disse algo que não é resposta de carta: ' + texto);
  if (c.id === S.carta.id) return;
  conta.chutes = (conta.chutes || 0) + 1;
  if (saiu.has(c.id)) falha(`a máquina chutou ${texto}, de carta que já saiu na partida`);
  const dito = S.carta.palpites.find(p => M.confere(p.t, c, ctx));
  if (dito) falha(`a máquina repetiu palpite: "${texto}" depois de "${dito.t}"`);
}

function juizRodada(antes, S, rodPos) {
  const r = S.res;
  const u = S.carta.abertas.length;
  const de = antes.pos;
  if (r.tipo === 'rodada') {
    if (r.ganho.reduce((a, b) => a + b, 0) !== 20) falha('soma dos pontos ' + r.ganho);
    if (r.quem >= 0) {
      if (r.ganho[r.quem] !== 20 - u || r.ganho[S.med] !== u) falha('pontos de quem acertou ou do mediador');
      if (r.quem === S.med) falha('o mediador acertou a própria carta');
    } else { if (r.ganho[S.med] !== 20 || u !== 20) falha('rodada sem acerto'); conta.semAcerto++; }
    if (u === 20) conta.vinte++;
    const parou = r.quem >= 0 && r.ganho[r.quem] > 0 && Math.max(...S.pos) < S.casas && S.interroga.includes(S.pos[r.quem]);
    if (!!r.bonus !== parou) falha('direito ao bônus');
    conta.rodadas++;
  } else if (r.tipo === 'bonus') {
    const total = r.ganho.reduce((a, b) => a + b, 0);
    if (r.certo ? r.ganho[r.quem] !== [0, 10, 8, 6, 4, 2][u] || total !== r.ganho[r.quem] : total !== 0) falha('prêmio do bônus ' + JSON.stringify(r));
    conta.bonus++;
  }
  S.pos.forEach((p, i) => { if (p !== Math.min(S.casas, de[i] + r.ganho[i])) falha('peão parou na casa errada'); });
  if (JSON.stringify(r.de) !== JSON.stringify(de) || JSON.stringify(r.para) !== JSON.stringify(S.pos)) falha('de/para do resultado');
}

const tams = ['curta', 'normal', 'longa'];
const t0 = Date.now();
const porTamanho = {};
for (let g = 0; g < N; g++) {
  const rnd = M.sorteador('sim' + g);
  const n = M.MIN_PARTICIPANTES + g % (M.MAX_PARTICIPANTES - 1);
  porTamanho[n] = (porTamanho[n] || 0) + 1;
  burra = g % 10 === 9;
  const oral = g % 3 === 0;
  const eq = Array.from({ length: n }, (_, i) => ({ nome: 'E' + i, cor: '#fff', tipo: oral || burra ? 'gente' : g % 3 === 1 ? (i ? 'maquina' : 'gente') : rnd() < 0.5 ? 'gente' : 'maquina' }));
  let S = M.nova({ eq, oral, tamanho: tams[g % 3 === 0 ? (g / 3) % 3 : Math.floor(rnd() * 3)], semente: 's' + g, nivel: g % 3, virada: g % 2 === 0, cats: g % 11 === 0 ? ['coisa', 'lugar'] : undefined }, ctx);
  const espera = JSON.parse(JSON.stringify(S));
  let passos = 0;
  const saiu = new Set();
  while (S.fase !== 'fim') {
    if (++passos > 6000) { falha('partida não acaba ' + g); break; }
    const robo = R.pensa(S, ctx);
    const j = robo && (S.fase !== 'numero' || S.eq[S.vez].tipo === 'maquina' || rnd() < 0.7) ? robo : gente(S, rnd);
    // sobrou a vez de máquina mas quem sorteou foi gente? então a jogada certa é a da máquina
    const jog = S.eq[j.quem].tipo === 'maquina' && !robo ? null : j;
    if (!jog) { falha('jogada sem dono na fase ' + S.fase); break; }
    const origem = S.eq[jog.quem].tipo;
    if (S.carta) saiu.add(S.carta.id);
    if (origem === 'maquina' && jog.acao.t === 'palpite') confereChute(S, jog.acao.texto, saiu);
    const antes = JSON.stringify(S);
    const motivo = M.pode(S, jog.quem, jog.acao, origem, ctx);
    if (motivo) { falha(`recusou jogada boa: ${motivo} ${S.fase} ${JSON.stringify(jog)}`); break; }
    const D = M.aplica(S, jog.quem, jog.acao, origem, ctx);
    if (JSON.stringify(S) !== antes) { falha('aplica mudou o estado antigo'); break; }
    if (D.v !== S.v + 1) falha('versão');
    // a mesma jogada de novo, já velha, não faz nada
    if (M.aplica(D, jog.quem, jog.acao, origem, ctx) !== D) falha('jogada repetida valeu');
    conta.recusas++;
    if (jog.acao.t === 'ficha') conta.fichas++;
    if (['fimRodada', 'fimBonus'].includes(D.fase) && D.fase !== S.fase) juizRodada(S, D);
    if (D.fase === 'fim' && D.res && D.res.tipo === 'instrucao') conta.instrucao++;
    if (D.embaralhos > S.embaralhos) conta.reembaralhos++;
    if (D.sorteadas > S.sorteadas && !D.embaralhos && new Set(D.usadasMonte).size !== D.usadasMonte.length) falha('carta repetida na partida');
    S = JSON.parse(JSON.stringify(D));                         // o estado tem de sobreviver ao JSON
    confereEstado(S);
    conta.acoes++;
  }
  if (!S.fim || S.pos[S.fim.quem] !== S.casas) falha('fim sem ninguém na chegada');
  if (M.placar(S)[0].eq !== S.fim.quem) falha('placar não começa pelo vencedor');
  M.curiosidades(S);
  // mesma semente, mesma mesa
  if (JSON.stringify(M.nova({ eq, oral, tamanho: Object.keys(M.TAMANHOS).find(k => M.TAMANHOS[k] === S.casas), semente: 's' + g, nivel: g % 3, virada: g % 2 === 0, cats: g % 11 === 0 ? ['coisa', 'lugar'] : undefined }, ctx)) !== JSON.stringify(espera)) falha('semente não repete');
  conta.partidas++;
}
for (const n of [1, M.MAX_PARTICIPANTES + 1]) try { M.nova({ eq: Array.from({ length: n }, (_, i) => ({ nome: 'E' + i, tipo: 'gente' })), oral: true, semente: 'x' }, ctx); falha('aceitou ' + n + ' participantes'); } catch (e) { if (!/^participantes/.test(e.message)) throw e; }
console.log('partidas por número de participantes', JSON.stringify(porTamanho));
if (N >= 50 && Object.keys(porTamanho).length !== 9) falha('faltou tamanho de mesa');
console.log(JSON.stringify(conta), ((Date.now() - t0) / 1000).toFixed(1) + ' s');
console.log(falhas.length ? 'FALHAS ' + falhas.length : 'SIMULAÇÃO OK');
process.exit(falhas.length ? 1 : 0);
