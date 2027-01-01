// Quem criou a sala (ou qualquer um) sai do jogo por um momento: a mesa segue nos outros celulares, ele volta e retoma, e só ele sabe
// quem saiu. Telas de verdade (jsdom), corretores locais, relógio acelerado e página congelada como no iPhone.
// uso: node teste/troca.js [casos separados por vírgula]      casos: node teste/troca.js lista
//      node teste/troca.js fases [parte] [de]                 divide as saídas por fase em partes que rodam juntas
const L = require('./bancada.js');
const { M, F, est, dorme, espera, ctx } = L;
let ruins = 0;
let feitos = 0;
const conta = {};
const ok = (v, m) => { feitos++; if (!v) ruins++; console.log((v ? 'passou  ' : 'FALHOU  ') + m); return v; };
const papel = p => p.w.PERFIL.papel();
const resumo = p => { const s = p.sala(); return JSON.stringify([papel(p), p.tela(), p.w.PERFIL.pares(), s && [s.m, s.gu.slice(0, 3), s.g, s.S && s.S.v + s.S.fase, s.gente.map(g => g.nome)]]); };
const nome = (p, x) => p.escreve('#campo-nome', x);
async function cria(chave, nm) { const p = await L.celular(chave); await p.toca('[data-a=ir][data-x=rede]'); nome(p, nm); await p.toca('[data-a=cria]'); await p.toca('[data-a=tam][data-x=curta]'); return p; }
async function entra(chave, nm, cod) { const p = await L.celular(chave, { hash: cod }); nome(p, nm); await p.toca('[data-a=entra]'); return p; }

/* ---------- os olhos dos convidados: nada, em tela nenhuma, pode dizer que alguém saiu ---------- */
// palavras das telas que falam de ausência; as dicas e as respostas das cartas ficam de fora da busca
const PROIBIDAS = /\b(fora|ausente|ausência|saiu|sumiu|caiu|caído|desconectad\w*|offline|desligad\w*|do ar|quando (ele|ela) voltar|piloto|guardião|mandato|sincroniz\w*|assum\w*|abandon\w*)\b/i;
const CLASSES = '.fora,.sumiu,[class*=ausente],[data-a=assume],[data-a=da-lugar],[data-a=outro-aparelho],[data-a=ja],[data-a=tira],[data-a=volta-sala],[data-a=denovo],[data-a=comeca-rede]';
const LIMPA = ['.dica', '.abertas', '.revela h1', '.resposta', '.nota', '.lance q', '.curiosos', '.regras'];
let vistorias = 0;
function vistoria(convidados, onde) {
  for (const p of convidados) {
    if (!p || p.morto || p.w.document.hidden) continue;
    vistorias++;
    const c = p.d.body.cloneNode(true);
    c.querySelectorAll('script,style,svg').forEach(e => e.remove());
    const avisos = [...c.querySelectorAll('.nota')].map(e => e.textContent).filter(t => !/carta anterior|Palpites que já|cartas no baralho/.test(t)).join(' ');
    c.querySelectorAll(LIMPA.join(',')).forEach(e => e.remove());
    const rotulos = [...c.querySelectorAll('[aria-label],[title],[placeholder],[alt]')].map(e => ['aria-label', 'title', 'placeholder', 'alt'].map(a => e.getAttribute(a) || '').join(' ')).join(' ');
    const texto = (c.textContent + ' ' + rotulos + ' ' + avisos).replace(/Som desligado/g, '');
    const m = PROIBIDAS.exec(texto);
    if (m) L.falha(`${onde}: convidado lê "${texto.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}"`);
    const e = p.d.querySelector(CLASSES);
    if (e) L.falha(`${onde}: convidado tem ${e.outerHTML.slice(0, 100)}`);
    if (p.erros.length) L.falha(`${onde}: erro de script ${p.erros.splice(0).join('|').slice(0, 300)}`);
  }
}
// olha as telas dos convidados o tempo todo, enquanto o caso roda
function vigia(convidados, onde) { const t = setInterval(() => vistoria(convidados(), onde), 60); return () => clearInterval(t); }

// a mesa nunca volta para trás aos olhos de ninguém: guarda a maior versão vista por cada um
function semRecuo(m, onde) {
  const topo = new Map();
  // uma versão, um conteúdo: se dois guardiões jogassem, haveria duas mesas com o mesmo número. A jogada que o aparelho fez e congelou
  // antes de alguém receber não conta: só ele a viu. Conta se dois aparelhos viram cada uma, ou se duas estão acesas ao mesmo tempo.
  const cara = new Map();
  let avisou = '';
  const t = setInterval(() => { for (const p of m.c) { const S = p && !p.morto && est(p); if (!S) continue; const k = p.chave + S.semente; const kv = S.semente + '|' + S.v; const J = JSON.stringify(S); if (!cara.has(kv)) cara.set(kv, new Map()); const vistas = cara.get(kv); if (!vistas.has(J)) vistas.set(J, new Set()); vistas.get(J).add(p.chave);
    const viva = q => q && !q.morto && !q.w.__gelo && !q.w.document.hidden && !papel(q).voltando; const outra = viva(p) && m.c.find(q => q !== p && viva(q) && est(q) && est(q).v === S.v && est(q).semente === S.semente && JSON.stringify(est(q)) !== J);
    if (avisou !== kv && (outra || [...vistas.values()].filter(x => x.size > 1).length > 1)) { avisou = kv; L.falha(`${onde}: duas mesas com o número v${S.v}, vistas por ${[...vistas.values()].map(x => [...x].join('+'))}`); } if (topo.has(k) && S.v < topo.get(k)) { L.falha(`${onde}: ${p.chave} viu v${topo.get(k)} e depois v${S.v}`); } topo.set(k, S.v); } }, 25);
  return () => clearInterval(t);
}
const guardiao = m => m.c.filter(p => p && !p.morto && !p.w.__gelo && papel(p).guarda);
const juntos = (m, quem, ms, msg) => espera(() => { const g = guardiao(m); const v = m.c.filter(p => p && !p.morto && !p.w.document.hidden); return g.length === 1 && (!quem || g[0] === quem) && v.every(p => est(p) && L.igual(est(p), est(g[0]))); }, ms, () => `${msg}: ${m.c.map(resumo)}`);
// some avisando (o iPhone deixou a mensagem sair) ou congela sem ninguém saber
function some(p, aviso) {
  p.w.__oculto(true);
  if (!aviso) L.buraco(p.chave);
  p.w.document.dispatchEvent(new p.w.Event('visibilitychange'));
  return dorme(aviso ? 900 / F : 0).then(() => { p.w.__gelo = true; L.buraco(p.chave); });
}
// joga na tela de quem tem a vez, pulando quem está fora (aí a mesa espera o piloto)
async function jogaUma(m, onde, fora = []) {
  const aqui = m.c.filter((p, i) => !fora.includes(i));
  const S = est(aqui[0]);
  if (S.fase === 'fim') return false;
  const e = L.Sala.esperado(S);
  const v = S.v;
  const andou = () => aqui.some(p => est(p) && (est(p).v > v || est(p).semente !== S.semente));
  if (S.eq[e].tipo === 'gente' && !fora.includes(e)) {
    const p = m.c[e];
    await espera(() => est(p) && est(p).v === v && !papel(p).voltando, 3000);
    for (let k = 0; k < 8 && !andou(); k++) { await dorme(720 / F); if (!andou()) toque(p); await espera(andou, 1500 / F + 60); }
    return ok1(await espera(andou, 14000 / F), `${onde}: a jogada de ${L.NOMES[e]} em ${S.fase} não valeu; ${m.c.map(resumo)} ${p.texto().slice(0, 200)}`);
  }
  return ok1(await espera(andou, (S.eq[e].tipo === 'gente' ? 90000 : 22000) / F, null), `${onde}: a mesa parou em ${S.fase} esperando ${S.eq[e].nome} (${S.eq[e].tipo}); ${m.c.map(resumo)}`);
}
const ok1 = (v, m) => { if (!v) L.falha(m); return v; };
function toque(p) {
  const S = est(p);
  try {
    if (!p.d.querySelector('#palco').hidden && !p.tem('[data-a=seguir]')) { p.dedo('[data-a=fecha-palco]'); return; }
    const f = { sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', julga: '[data-a=julgar][data-x="0"]', bonusJulga: '[data-a=julgar][data-x="0"]' }[S.fase];
    if (f) p.dedo(f);
    else if (S.fase === 'fimRodada' || S.fase === 'fimBonus') p.dedo(p.tem('[data-a=ver-andar]') ? '[data-a=ver-andar]' : '[data-a=seguir]');
    else if (S.fase === 'bonusNumero' && !S.carta.abertas.length) p.dedo('.fruta[data-a=numero]');
    else if (p.tem('#palpite')) { if (Math.random() < 0.5) { p.escreve('#palpite', 'nada disso'); p.dedo('form.palpite button[type=submit]'); } else p.dedo(S.fase === 'bonusNumero' ? '[data-a=desistir]' : '[data-a=passar]'); }
  } catch { /* a tela estava no meio de uma troca */ }
}
const semente = () => 'tr' + Math.random().toString(36).slice(2, 8);

const casos = {
  // o caso mais comum: cria a sala e sai para mandar o convite
  async convite() {
    const h = await cria('ch', 'Ana'); const cod = h.sala().cod;
    await some(h, true);
    const b = await entra('cb', 'Beto', cod); const pv = vigia(() => [b], 'procurando'); await dorme(14000 / F); pv();
    ok(b.tela() === 'sala' && /Procurando a sala/.test(b.texto()) && /Confira o código com quem criou/.test(b.texto()), 'dono fora e sala vazia: quem chega lê ' + b.texto().slice(15, 95));
    h.acorda(); ok(await espera(() => b.sala() && b.sala().gente.length === 2, 9000), 'o dono volta e quem esperava entra sozinho');
    await some(h, false); const fim = vigia(() => [b, c, d], 'sala com o dono fora'); let c = null; let d = null;
    c = await entra('cc', 'Caio', cod); ok(await espera(() => c.sala() && c.sala().gente.length === 3, 12000), 'com 1 convidado dentro e o dono fora, Caio entra'); d = await entra('cd', 'Dora', cod);
    ok(await espera(() => [b, c, d].every(p => p.sala() && p.sala().gente.length === 4), 12000), 'e Dora também'); ok(!b.tem('[data-a=comeca-rede],[data-a=tira]') && /Esperando Ana começar/.test(b.texto()), 'quem está com a sala não ganha botão de dono: ' + b.texto().slice(-60));
    await dorme(70000 / F); h.acorda(); ok(await espera(() => papel(h).guarda && h.sala().gente.length === 4 && h.tem('[data-a=comeca-rede]'), 12000), 'o dono volta depois de 70 s, vê os 4 e o botão de começar');
    await some(h, true); await dorme(3000 / F); h.acorda(true); ok(await espera(() => papel(h).guarda, 14000), 'volta com a ligação morta por dentro e retoma'); fim();
    const f2 = vigia(() => [b, c, d], 'partida'); await h.toca('[data-a=comeca-rede]'); const m = { c: [h, b, c, d] }; ok(await espera(() => m.c.every(p => est(p)), 6000), 'começa em todos');
    m.c.sort((x, y) => x.w.PERFIL.assento() - y.w.PERFIL.assento()); for (let k = 0; k < 6; k++) await jogaUma(m, 'depois do convite'); ok(await juntos(m, h, 6000, 'convite'), 'a partida anda com todos'); f2(); L.fechaTudo(m);
  },
  // o dono sai em cada fase, na vez dele e na dos outros, por tempos diferentes, com e sem aviso
  async fases(parte = '0', de = '1') {
    const FASES = ['sorteio', 'numero', 'palpite', 'palpiteFicha', 'julga', 'escolha', 'perdeu', 'bonusNumero', 'bonusJulga', 'fimRodada', 'fimBonus', 'fim'];
    const TEMPOS = [3000, 15000, 70000, 300000]; const lista = [];
    FASES.forEach((fase, i) => ['dono', 'convidado'].forEach((quem, j) => TEMPOS.forEach((t, k) => { if (t < 300000 || (i + j) % 3 === 0) lista.push([fase, quem, t, (i + j + k) % 2 === 0, (i + k) % 3 === 0 ? 1 : 0]); })));
    for (const [n, [fase, quem, t, aviso, nm]] of lista.entries()) {
      if (n % +de !== +parte) continue;
      const S = L.estadoNa(fase, quem, 3, nm, semente()); if (!S) { ok(false, `sem mesa em ${fase} ${quem}`); continue; }
      const onde = `${fase}, vez ${quem === 'dono' ? 'do dono' : 'de outro'}, fora ${t / 1000} s ${aviso ? 'com' : 'sem'} aviso${nm ? ', com máquina' : ''}`; const antes = ruins + L.falhas.length;
      const m = await L.mesaEm(S, 3, nm); const [h, b, c] = m.c;
      if (!await juntos(m, h, 9000, onde + ': antes de sair')) { L.fechaTudo(m); continue; }
      const p1 = vigia(() => [b, c], onde); const p2 = semRecuo(m, onde); const v0 = est(b).v;
      const t0 = Date.now(); await some(h, aviso);
      if (t > 3000) { await espera(() => guardiao(m).some(p => p !== h), 26000 / F, onde + ': ninguém pegou a mesa'); conta.pegou = Math.max(conta.pegou || 0, (Date.now() - t0) * F); } else await dorme(t / F);      // 3 s: às vezes ninguém chega a pegar
      let jogou = 0; while ((Date.now() - t0) * F < t && est(b).fase !== 'fim') { const e = L.Sala.esperado(est(b)); if (est(b).eq[e].tipo === 'gente' && e === 0) { await dorme(120); continue; } if (jogou > 9) { await dorme(120); continue; } if (await jogaUma(m, onde, [0])) jogou++; else break; }
      const S1 = est(b); if (t >= 70000 && fase !== 'fim' && S1.v === v0) L.falha(onde + ': a mesa não andou');
      if (S1.carta && S1.carta.palpites.some(x => x.q === 0) && !(S.carta && S.carta.id === S1.carta.id)) L.falha(onde + ': palpite do dono fora');
      const volta = Date.now(); h.acorda(n % 4 === 1, n % 2 === 1);
      if (n % 5 !== 4) {
        await juntos(m, h, 15000, onde + ': o dono voltou e não retomou'); conta.retomou = Math.max(conta.retomou || 0, (Date.now() - volta) * F);
        if (est(h).v < S1.v) L.falha(onde + ': perdeu jogada na volta');
        if (est(h).eq[0].tipo !== 'gente') L.falha(onde + ': o dono voltou e o lugar dele não');
        if (fase === 'fim') { if (await espera(() => h.tem('[data-a=denovo]'), 3000, onde + ': sem Jogar de novo')) { await h.toca('[data-a=denovo]'); await espera(() => m.c.every(p => est(p).fase === 'sorteio'), 6000, onde + ': jogar de novo não chegou'); } }
        for (let k = 0; k < 3 && est(h).fase !== 'fim'; k++) await jogaUma(m, onde + ', depois da volta');
      }
      p1(); p2(); L.fechaTudo(m); ok(ruins + L.falhas.length === antes, `${onde}; ${jogou} jogadas sem ele`);
    }
    console.log(`mesa parada no máximo ${Math.round(conta.pegou / 1000)} s até outro pegar; o dono retomou em até ${Math.round(conta.retomou / 1000)} s (relógio do jogo, com a lentidão do teste)`);
  },
  // o dono e depois o sucessor saem; voltam em ordem trocada, ou no mesmo instante
  async cadeia() {
    for (const jeito of ['ordem trocada', 'mesmo instante', 'todos fora']) for (const nm of [0, 1]) {
      const S = L.estadoNa('numero', 'convidado', 4, nm, semente()); const m = await L.mesaEm(S, 4, nm); const [h, b, c, d] = m.c; const onde = `cadeia, ${jeito}, ${nm} máquina`; await juntos(m, h, 9000, onde);
      const f1 = vigia(() => [b, c, d], onde); const f2 = semRecuo(m, onde); await some(h, true); ok(await espera(() => papel(b).guarda, 4000), onde + ': o segundo da lista pega a mesa');
      for (let k = 0; k < 2; k++) await jogaUma(m, onde, [0]); await some(b, false); ok(await espera(() => papel(c).guarda, 5000), 'o segundo sai e o terceiro pega'); for (let k = 0; k < 3; k++) await jogaUma(m, onde, [0, 1]);
      if (jeito === 'todos fora') { const v = est(c).v; await some(c, true); await some(d, true); await dorme(20000 / F); h.acorda(); c.acorda(); ok(await espera(() => papel(h).guarda && est(h).v >= v, 5000), `todos saem; voltam o dono e quem tinha a mesa: segue de v${est(h).v} (era v${v})`); b.acorda(); d.acorda(); }
      else if (jeito === 'mesmo instante') { h.acorda(); b.acorda(); } else { b.acorda(); await dorme(2500 / F); h.acorda(); }
      ok(await juntos(m, h, 6000, onde + ': não se juntou'), onde + ': todos com a mesma mesa, de volta com o dono'); for (let k = 0; k < 4; k++) await jogaUma(m, onde + ' depois'); f1(); f2(); L.fechaTudo(m);
    }
  },
  // a jogada sai no instante em que o guardião some
  async instante() {
    let valeu = 0; const N = 8;
    for (let k = 0; k < N; k++) {
      const fase = ['palpite', 'numero', 'julga', 'fimRodada'][k % 4]; const S = L.estadoNa(fase, 'convidado', 3, 0, semente()); const m = await L.mesaEm(S, 3, 0); const onde = `jogada no instante da troca, ${fase}`; await juntos(m, m.c[0], 9000, onde);
      const i = L.Sala.esperado(S); const p = m.c[i]; const f2 = semRecuo(m, onde); await dorme(800 / F); if (fase === 'fimRodada') { p.dedo('[data-a=ver-andar]'); await dorme(1500 / F); }
      if (k % 2) L.buraco(m.c[0].chave);                       // o dono já não ouvia: a jogada sai para ninguém
      if (fase === 'palpite') { p.escreve('#palpite', 'chute unico'); p.dedo('form.palpite button[type=submit]'); } else toque(p);
      some(m.c[0], k % 4 === 0); ok1(await espera(() => est(m.c[1]).v > S.v && est(m.c[2]).v > S.v, 14000 / F * 1.6), `${onde}: a jogada se perdeu ${m.c.map(resumo)} ${p.texto().slice(0, 300)}`) && valeu++;
      const E = est(m.c[1]); if (fase === 'palpite' && E.carta && E.carta.palpites.filter(x => x.t === 'chute unico').length !== 1) L.falha(onde + ': palpite valeu ' + E.carta.palpites.filter(x => x.t === 'chute unico').length + ' vezes'); if (E.v !== S.v + 1) L.falha(`${onde}: uma jogada andou ${E.v - S.v}`);
      m.c[0].acorda(); await juntos(m, m.c[0], 9000, onde + ', volta'); f2(); L.fechaTudo(m);
    }
    ok(valeu === N, `jogada enviada no instante da troca: valeu uma vez só em ${valeu} de ${N}`);
  },
  // um convidado ligado a um serviço só, e o dono só ao outro: ele não ouve o dono, mas não pode abrir uma segunda mesa
  async isolado() {
    const S = L.estadoNa('numero', 'dono', 3, 0, semente()); const m = await L.mesaEm(S, 3, 0); await juntos(m, m.c[0], 9000, 'isolado'); const [h, b, c] = m.c; const f2 = semRecuo(m, 'isolado');
    L.rede[h.chave] = { A: 'fora', B: 'ok' }; L.corta(h.chave, 'A'); L.rede[b.chave] = { A: 'ok', B: 'fora' }; L.corta(b.chave, 'B');
    let segundo = false; const t = setInterval(() => { segundo = segundo || papel(b).guarda || papel(c).guarda; }, 20); await dorme(30000 / F);
    ok(!segundo && h.sala().m === b.sala().m, 'convidado que não ouve o dono, mas vê quem ouve, não pega a mesa'); for (let k = 0; k < 3 && L.Sala.esperado(est(h)) !== 1; k++) { const v = est(h).v; await jogaUma(m, 'isolado'); ok(await espera(() => est(b).v > v, 9000 / F * 2), 'e a mesa nova chega a ele por quem ouve os dois'); }
    clearInterval(t); delete L.rede[h.chave]; delete L.rede[b.chave]; L.corta(b.chave); await dorme(5000 / F); ok(await juntos(m, h, 6000, 'isolado, de volta'), 'os serviços voltam e a mesa é uma só'); f2(); L.fechaTudo(m);
  },
  // o dono fica sem internet com o jogo na tela, os outros jogam, e ele volta bem na hora em que cai a internet de quem pegou a mesa
  async semrede() {
    for (const [k, nm] of [[0, 0], [1, 1], [2, 0]]) {
      const S = L.estadoNa('numero', 'convidado', 4, nm, semente()); const m = await L.mesaEm(S, 4, nm); const [h, b, c, d] = m.c; await juntos(m, h, 9000, 'sem internet'); const f1 = vigia(() => [b, c, d], 'sem internet'); const antes = L.falhas.length;
      L.semNet(h.chave); await espera(() => guardiao(m).some(p => p !== h), 26000 / F, 'sem internet: ninguém pegou a mesa'); const v0 = est(c).v; for (let i = 0; i < 4 && est(c).fase !== 'fim'; i++) await jogaUma(m, 'sem internet ' + k, [0]); await espera(() => L.igual(est(b), est(c)) && L.igual(est(b), est(d)), 3000);
      const v = est(c).v; const f2 = semRecuo(m, 'sem internet'); L.semNet(b.chave); L.comNet(h.chave);
      ok(await espera(() => est(h).v >= v, 16000 / F * 2), `o dono voltou depois de ${v - v0} jogadas e ficou com a mesa nova (v${v}): está na v${est(h).v}`); ok(est(c).v >= v && est(d).v >= v, `e ninguém voltou para trás: v${est(c).v} e v${est(d).v}`);
      L.comNet(b.chave); ok(await juntos(m, h, 20000, 'sem internet, todos de volta'), 'todos com internet: a mesa é uma só, com o dono'); ok(est(h).v >= v, `e nenhuma jogada se perdeu (v${v} e agora v${est(h).v})`); for (let i = 0; i < 2 && est(h).fase !== 'fim'; i++) await jogaUma(m, 'sem internet, depois'); ok(L.falhas.length === antes, 'sem recuo no caminho'); f1(); f2(); L.fechaTudo(m);
    }
  },
  // rede ruim (perde, repete e entrega fora de ordem) com o dono saindo e voltando; e página escondida que continua viva (Android, computador)
  async ruim() {
    const S = L.estadoNa('numero', 'convidado', 4, 1, semente()); const m = await L.mesaEm(S, 4, 1); const [h, b, c, d] = m.c; await juntos(m, h, 9000, 'ruim'); const f1 = vigia(() => [b, c, d], 'rede ruim');
    Object.assign(L.caos, { liga: true, atraso: 60, dup: 0.3, perde: 0.1 });
    for (let k = 0; k < 4; k++) { await some(h, k % 2 === 0); for (let i = 0; i < 3 && est(b).fase !== 'fim'; i++) await jogaUma(m, 'rede ruim ' + k, [0]); h.acorda(k % 2 === 1); await dorme(900); }
    const v = est(b).v; ok(await juntos(m, h, 15000, 'rede ruim'), `rede ruim: 4 saídas, todos na mesma mesa (v${v})`); Object.assign(L.caos, { liga: false }); for (let i = 0; i < 3; i++) await jogaUma(m, 'rede ruim, depois'); f1(); L.fechaTudo(m);
    const S2 = L.estadoNa('numero', 'convidado', 2, 1, semente()); const n = await L.mesaEm(S2, 2, 1); const [x, y] = n.c; await juntos(n, x, 9000, 'viva'); const f2 = semRecuo(n, 'página viva'); const esconde = (p, q) => { p.w.__oculto(q); p.w.document.dispatchEvent(new p.w.Event('visibilitychange')); };
    esconde(x, true); ok(await espera(() => papel(y).guarda && !papel(x).guarda, 4000), 'dono com a página escondida e viva: o outro pega a mesa'); esconde(y, true); ok(await espera(() => papel(y).guarda, 6000 / F * 2), 'os dois escondidos: quem está com a mesa continua'); esconde(x, false); ok(await espera(() => papel(x).guarda, 14000 / F * 2), 'o dono volta à vista e pega de quem está escondido'); esconde(y, false); ok(await juntos(n, x, 6000, 'página viva'), 'e a mesa é uma só'); f2(); L.fechaTudo(n);
  },
  // três máquinas e o guardião trocando sem parar
  async maquinas() {
    const S = L.estadoNa('numero', 'convidado', 3, 3, semente()); const m = await L.mesaEm(S, 3, 3); const [h, b, c] = m.c; await juntos(m, h, 9000, 'maquinas'); const f1 = vigia(() => [b, c], 'maquinas'); const f2 = semRecuo(m, 'maquinas'); let trocas = 0;
    for (let k = 0; k < 10 && est(b).fase !== 'fim'; k++) { const p = [h, b][k % 2]; if (!p.w.document.hidden) { await some(p, k % 3 !== 0); trocas++; } else p.acorda(); for (let i = 0; i < 2; i++) await jogaUma(m, 'maquinas ' + k, m.c.map((x, q) => x.w.document.hidden ? q : -1).filter(x => x >= 0)); if (p.w.document.hidden && k % 4 !== 2) p.acorda(k % 2 === 0); await dorme(600); }
    for (const p of m.c) if (p.w.document.hidden) p.acorda(); ok(await juntos(m, h, 8000, 'maquinas'), `${trocas} trocas com 3 máquinas na mesa: nenhuma jogou duas vezes nem parou`); ok(!b.tem('[data-a=ja]') && !c.tem('[data-a=ja]'), 'convidado nunca ganha o botão de apressar'); f1(); f2(); L.fechaTudo(m);
  },
  // quem some segura a mesa por um minuto; depois ela anda sem palpite dele; ele volta e joga
  async piloto() {
    for (const [fase, quem, qual] of [['numero', 'dono', 'dono na vez'], ['palpite', 'dono', 'dono no palpite'], ['julga', 'convidado', 'mediador convidado'], ['julga', 'dono', 'mediador dono'], ['bonusNumero', 'convidado', 'bônus de convidado'], ['sorteio', 'dono', 'dono no sorteio'], ['palpiteFicha', 'convidado', 'ficha azul de convidado']]) {
      const S = L.estadoNa(fase, quem, 3, 0, semente()); if (!S) { ok(false, 'sem mesa: ' + qual); continue; } const m = await L.mesaEm(S, 3, 0); const [h] = m.c; await juntos(m, h, 9000, qual); const i = L.Sala.esperado(S); const p = m.c[i]; const olho = m.c.find((x, k) => k && k !== i); const f1 = vigia(() => m.c.slice(1).filter(x => x !== p), qual); const f2 = semRecuo(m, qual);
      const t0 = Date.now(); await some(p, true); let cedo = false; while ((Date.now() - t0) * F < 55000) { if (est(olho).eq[i].tipo !== 'gente') cedo = true; await dorme(25); }
      const pos = est(olho).pos[i]; const entrou = await espera(() => est(olho).eq[i].piloto === 1, 40000 / F); const quando = Math.round((Date.now() - t0) * F / 1000); await espera(() => est(olho).v > S.v + 1, 12000 / F);
      const E = est(olho); const dele = E.carta && S.carta && E.carta.id === S.carta.id ? E.carta.palpites.slice(S.carta.palpites.length).filter(x => x.q === i).length : 0;
      ok(!cedo && entrou && E.v > S.v + 1 && !dele, `${qual}: a mesa esperou um minuto (${quando} s) e andou sem palpite dele; ${S.fase} para ${E.fase}`); if (fase === 'bonusNumero' && E.pos[i] !== pos) L.falha(qual + ': pontuou no bônus');
      if (p !== h && !ok(h.d.querySelector('.placar .fora .sumiu') !== null || est(h).fase === 'fim', qual + ': o dono vê "fora" no placar')) console.log(h.texto().slice(0, 200));
      p.acorda(); ok(await espera(() => est(p) && est(p).eq[i].tipo === 'gente' && !est(p).eq[i].piloto && L.igual(est(p), est(olho)), 6000), qual + ': voltou e o lugar é dele de novo'); await juntos(m, h, 6000, qual); for (let k = 0; k < 3; k++) await jogaUma(m, qual + ' depois'); f1(); f2(); L.fechaTudo(m);
    }
  },
  // o convidado que está com a mesa não ganha poder nenhum, nem forjando botão na própria página
  async poderes() {
    for (const [fase, q] of [['numero', 'dono'], ['palpite', 'dono'], ['julga', 'dono'], ['fimRodada', 'dono'], ['numero', 'convidado']]) {
      const S = L.estadoNa(fase, q, 3, 1, semente()); const m = await L.mesaEm(S, 3, 1); const [h, b, c] = m.c; await juntos(m, h, 9000, 'poderes'); await dorme(6000 / F);      // Beto só assume com a ligação provada há 4 s: recém-aberto, quem pega a mesa é Caio
      await some(h, true); await espera(() => papel(b).guarda, 4000, 'poderes: Beto não pegou a mesa'); await dorme(900 / F);
      const S1 = est(b); const minhaVez = M.quemAge(S1).includes(1); const antes = JSON.stringify([S1.eq, b.sala().assentos, b.sala().gente]); const bx = (a, x) => { const e = b.d.createElement('button'); e.dataset.a = a; if (x !== undefined) e.dataset.x = x; b.d.querySelector('#tela').append(e); e.dispatchEvent(new b.w.MouseEvent('click', { bubbles: true, detail: 1 })); e.remove(); };
      for (const [a, x] of [['assume', '0'], ['assume', '2'], ['da-lugar', 'eeeeeeeeeeee'], ['outro-aparelho', 'eeeeeeeeeeee'], ['volta-sala'], ['denovo'], ['comeca-rede'], ['sala-robo', '1'], ['tira', h.sala().h], ['ja'], ...(minhaVez ? [] : [['sortear'], ['numero', '3'], ['numero', '17'], ['ok'], ['passar'], ['desistir'], ['julgar', '1'], ['julgar', '0'], ['seguir'], ['escolher', '0']])]) bx(a, x);
      if (!minhaVez && S1.eq[S1.vez].tipo === 'gente') ok(est(b).v === S1.v, `${fase}: nenhum toque de quem está com a mesa mexeu nela na vez de outro`); ok(JSON.stringify([est(b).eq, b.sala().assentos, b.sala().gente]) === antes, `${fase}: nem assumiu, nem devolveu, nem deu lugar`);
      if (S1.carta && S1.med !== 1 && !['fimRodada', 'fimBonus', 'fim'].includes(S1.fase)) { const r = ctx.cartas[S1.carta.id].r; const c2 = b.d.body.cloneNode(true); c2.querySelectorAll('script,style,.dica,.abertas,.lance,.nota').forEach(e => e.remove()); ok(!c2.textContent.includes(r) && !b.d.querySelector('.resposta'), `${fase}: quem está com a mesa e não faz a mediação não vê a resposta`); }
      vistoria([b, c], 'poderes'); L.fechaTudo(m);
    }
  },
  // o que só o dono vê, na sala e na partida; e as palavras de quem sai pelo menu
  async dono() {
    const h = await cria('dh', 'Ana'); const cod = h.sala().cod; await h.toca('.barra [data-a=sair]').catch(() => {}); ok(h.tela() === 'inicio', 'sozinho na sala, sair não pergunta nada'); await h.toca('[data-a=ir][data-x=rede]'); ok(/Você pode sair do navegador por um momento/.test(h.texto()), 'a tela de criar diz que dá para sair por um momento'); void cod;
    await h.toca('[data-a=cria]'); const cod2 = h.sala().cod; const b = await entra('db', 'Beto', cod2); const c = await entra('dc', 'Caio', cod2); await espera(() => h.sala().gente.length === 3 && c.sala() && c.sala().gente.length === 3, 5000); await some(c, false); ok(await espera(() => /Caio fora/.test(h.texto()) && h.d.querySelector('.sala-lista .fora'), 14000 / F * 2), 'na sala, o dono vê Caio apagado, com "fora"'); vistoria([b], 'sala'); c.acorda(); ok(await espera(() => !h.d.querySelector('.sala-lista .fora'), 5000), 'e deixa de ver quando ele volta');
    await h.toca('[data-a=comeca-rede]'); await espera(() => [b, c].every(p => est(p)), 5000); const m = { c: [h, b, c] }; const pv = vigia(() => [b, c], 'dono'); await some(c, true); ok(await espera(() => h.d.querySelectorAll('.placar .fora .sumiu').length === 1, 3000), 'na partida, o placar do dono marca na hora'); ok(!h.d.querySelector('#avisos .aviso'), 'sem aviso antes de 20 s'); ok(await espera(() => h.tem('[data-a=assume]') || est(h).eq[2].piloto, 34000 / F), 'depois de 20 s, o botão da máquina: ' + h.d.querySelector('#avisos').textContent); await h.toca('[data-a=assume]'); ok(est(h).eq[2].tipo === 'maquina' && !est(h).eq[2].piloto, 'e ele funciona'); c.acorda(); ok(await espera(() => est(c) && est(c).eq[2].tipo === 'gente', 6000), 'Caio volta e joga');
    await h.toca('[data-a=menu]'); await h.toca('.folha [data-a=sair]'); ok(/A partida continua sem você/.test(h.texto()) && /Voltar para a partida/.test(h.texto()), 'ao sair pelo menu: ' + h.texto().slice(0, 150)); await h.toca('.folha [data-a=confirma]'); ok(await espera(() => papel(b).guarda, 3000), 'outro pega a mesa na hora'); for (let k = 0; k < 2; k++) await jogaUma(m, 'dono saiu pelo menu', [0]); await h.toca('[data-a=volta-rede]'); ok(await juntos(m, h, 7000, 'volta pelo início'), 'Voltar para a partida: retoma a mesa mais nova');
    m.c[1] = await b.recarrega(); ok(await juntos(m, h, 7000, 'recarga'), 'convidado recarrega e volta igual'); await dorme(6000 / F); await some(h, true); await espera(() => papel(m.c[1]).guarda, 4000, 'Beto não pegou'); m.c[1] = await m.c[1].recarrega(); await dorme(500); h.acorda(); ok(await juntos(m, h, 9000, 'recarga do guardião'), 'recarregar o celular que está com a mesa não perde nada'); pv(); L.fechaTudo(m);
    const s = await cria('ds', 'Ana'); await s.toca('[data-a=sala-robo][data-x="1"]'); await s.toca('[data-a=comeca-rede]'); await s.toca('[data-a=menu]'); await s.toca('.folha [data-a=sair]'); ok(/Só há você e as máquinas: a partida espera por você/.test(s.texto()), 'só com máquinas: ' + s.texto().slice(0, 120)); await s.toca('.folha [data-a=fecha]'); const v = est(s).v; await some(s, true); await dorme(10000 / F); s.acorda(); ok(est(s) && est(s).v >= v && papel(s).guarda, 'só com máquinas, ele volta e a mesa está com ele na hora'); L.fechaTudo({ c: [s] });
  },
};
module.exports = { casos, ok };
(async () => {
  await L.liga();
  const args = process.argv.slice(2);
  if (args[0] === 'lista') { console.log(Object.keys(casos).join(' ')); process.exit(); }
  const t0 = Date.now();
  for (const k of args[0] ? args[0].split(',') : Object.keys(casos)) { console.log('- ' + k); try { await casos[k](...args.slice(1)); } catch (e) { ok(false, k + ' quebrou: ' + String(e.stack).slice(0, 400)); } }
  console.log(`${feitos} conferências, ${vistorias} telas de convidado vistoriadas, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(ruins || L.falhas.length ? `FALHAS ${ruins} e ${L.falhas.length} da bancada` : 'TROCA OK');
  process.exit(ruins || L.falhas.length ? 1 : 0);
})();
