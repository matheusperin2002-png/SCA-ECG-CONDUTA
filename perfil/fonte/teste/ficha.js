// O palpite a qualquer hora (ficha azul): quem tem a ficha pede em qualquer momento da rodada, desde a primeira, e o palpite dele entra
// antes do próximo número, por mais depressa que os outros joguem. Uso: node teste/ficha.js [contas,sala,volta,solo,antiga] [semente] [index.html da página antiga]
const L = require('./bancada.js'); const { M, R, Sala, ctx, est, dorme, F, falha, mais } = L;
const quais = (process.argv[2] || 'contas,sala,volta,solo').split(',');
const rnd = M.sorteador('ficha' + (process.argv[3] || 1));
const um = v => v[Math.floor(rnd() * v.length)];
const ok = (c, m) => { mais('conferidos'); if (!c) falha(m); return c; };
const livres = S => Array.from({ length: 20 }, (_, i) => i + 1).filter(n => !S.carta.abertas.includes(n));
const comuns = S => livres(S).filter(n => S.carta.ordem[n - 1].d !== undefined);

// Uma jogada qualquer de quem tem a vez, sem ficha e sem acertar. numero = qual abrir
function segue(S, numero) {
  const q = M.quemAge(S).find(i => S.fase !== 'numero' || i === S.vez);
  const a = { sorteio: { t: 'sortear' }, numero: { t: 'numero', n: numero }, escolha: { t: 'escolher', alvo: (S.vez + 1) % S.eq.length }, perdeu: { t: 'ok' }, palpite: rnd() < 0.5 ? { t: 'passar' } : { t: 'palpite', texto: 'xyz qwe' },
    palpiteFicha: { t: 'passar' }, julga: { t: 'julgar', certo: false }, fimRodada: { t: 'seguir' } }[S.fase];
  const quem = S.fase === 'numero' ? S.vez : q;
  const N = M.aplica(S, quem, { ...a, v: S.v }, 'gente', ctx);
  if (N === S) throw new Error('segue ' + S.fase);
  return N;
}
const nova = (n, semente, maquinas = 0) => M.nova({ eq: Array.from({ length: n }, (_, i) => ({ nome: i < n - maquinas ? 'E' + i : R.NOMES[i - n + maquinas], tipo: i < n - maquinas ? 'gente' : 'maquina', cor: '#fff' })), oral: false, tamanho: 'curta', nivel: 1, semente, anf: 0 }, ctx);

/* ---------- 1. as contas, sem tela ---------- */
function contas() {
  const fases = {};
  for (let n = 3; n <= M.MAX_PARTICIPANTES; n++) for (let g = 0; g < 60; g++) {
    let S = nova(n, `c${n}.${g}`);
    const P0 = { cod: 'ABCD', h: L.hexid(0), g: 1, m: 2, assentos: S.eq.map((_, i) => L.hexid(i)), gente: S.eq.map((e, i) => ({ id: L.hexid(i), nome: e.nome })) };
    const voz = (i, mais2 = {}) => [L.hexid(i), { t: 'ficha', v: S.v, g: 1, m: 2, c: S.sorteadas, d: S.v, ...mais2 }];
    S = segue(S);
    const rodadas = 1 + g % 3;
    for (let k = 0; k < 400 && S.fase !== 'fim' && S.rod <= rodadas; k++) {
      if (S.fase === 'fimRodada' || S.fase === 'sorteio') { S = segue(S); continue; }
      const dono = Math.floor(rnd() * n);
      const T = { ...S, fichas: S.eq.map((_, i) => i === dono ? 1 : 0) };
      const P = { ...P0, S: T };
      const pode = M.podePedir(T).includes(dono);
      ok(pode === (dono !== S.med && dono !== S.fichaDe && M.usadas(S) < 20), `podePedir em ${S.fase}`);
      // forjados: de outro lugar, de outra carta, do futuro, de outra partida, de outro mandato, sem lugar nenhum
      const ruins = [[L.hexid((dono + 1) % n), voz(dono)[1]], voz(dono, { c: S.sorteadas + 1, v: S.v - 1 }), voz(dono, { v: S.v + 1 }), voz(dono, { g: 2 }), voz(dono, { m: 1 }), ['f'.repeat(16), voz(dono)[1]], voz(dono, { quem: (dono + 1) % n }), voz(dono, { v: null }), voz(dono, { v: S.v - 1, c: undefined }), [L.hexid(dono), 'ficha'], [L.hexid(dono), null]];
      for (const r of ruins) ok(Sala.chama(P, [r], ctx) === P, `pedido forjado valeu em ${S.fase}: ${JSON.stringify(r)}`);
      const J = Sala.chama(P, [voz(dono)], ctx);
      const jaPode = S.fase === 'numero' && M.usadas(S) > 0 && dono !== S.med;
      ok((J !== P) === jaPode, `pedido ${jaPode ? 'não entrou' : 'entrou antes da hora'} em ${S.fase}, ${M.usadas(S)} abertos, assento ${dono}, vez ${S.vez}, mediação ${S.med}`);
      if (jaPode) ok(J.S.fase === 'palpiteFicha' && J.S.fichaDe === dono && J.S.vez === S.vez && J.S.fichas[dono] === 0, 'o pedido não abriu o palpite de quem pediu');
      if (pode) {                                              // de pé: a mesa anda sozinha até o próximo número, e o pedido velho entra
        fases[S.fase] = (fases[S.fase] || 0) + 1;
        const pedido = voz(dono); let A = Sala.chama(P, [pedido], ctx); let abertos = -1;
        for (let z = 0; z < 12 && !(A.S.fase === 'palpiteFicha' && A.S.fichaDe === dono) && A.S.sorteadas === S.sorteadas && A.S.fase !== 'fimRodada' && A.S.fase !== 'fim'; z++) {
          if (A.S.fase === 'numero') { ok(M.usadas(A.S) === 0 && abertos < 0, `abriu outro número com pedido de pé (pedido em ${S.fase})`); abertos = 0; }
          A = { ...A, S: segue(A.S, um(comuns(A.S).length ? comuns(A.S) : livres(A.S))) };
          A = Sala.chama(A, [pedido], ctx);
        }
        ok((A.S.fase === 'palpiteFicha' && A.S.fichaDe === dono) || (M.usadas(A.S) >= 20 || A.S.fase === 'fim'), `o pedido feito em ${S.fase} não virou palpite: ${A.S.fase}, ${M.usadas(A.S)} abertos`);
        if (A.S.fase === 'palpiteFicha') {
          const e = A.S.evento; ok(e.t === 'ficha' && (!e.antes || ['errou', 'passou', 'perdeu'].includes(e.antes.t)), 'evento da ficha');
          ok(Sala.chama(A, [pedido], ctx) === A, 'o mesmo pedido entrou duas vezes');
          const depois = { ...A, S: segue(A.S) };
          ok(Sala.chama(depois, [pedido], ctx) === depois, 'o pedido voltou sem haver ficha');
          ok(depois.S.fase === 'numero' && depois.S.vez === A.S.vez, 'depois da ficha a vez mudou de dono');
        }
      }
      // vários ao mesmo tempo: quem pediu antes entra antes; empatou, quem joga antes
      if (S.fase === 'numero' && M.usadas(S) > 0) {
        const quem = S.eq.map((_, i) => i).filter(i => i !== S.med).slice(0, 5);
        const V = { ...P0, S: { ...S, fichas: S.eq.map((_, i) => quem.includes(i) ? 1 : 0) } };
        const d = quem.map(() => S.v - Math.floor(rnd() * 3));
        const vz = quem.map((i, j) => voz(i, { d: d[j] })); const menor = Math.min(...d);
        const certo = quem.filter((_, j) => d[j] === menor).sort((a, b) => ((a - S.vez + n) % n) - ((b - S.vez + n) % n))[0];
        ok(Sala.chama(V, M.embaralha(vz, rnd), ctx).S.fichaDe === certo, 'ordem dos pedidos');
        // número e ficha na mesma batida: a ficha vem antes
        const o = { id: L.hexid(0), nome: 'E0', t: 1, minha: null, pares: S.eq.map((_, i) => ({ id: L.hexid(i), a: i === S.vez ? { t: 'numero', n: um(livres(S)), v: S.v, g: 1, m: 2 } : i === certo ? voz(i)[1] : null })).slice(1), sumidos: [], agora: Date.now(), ligado: true };
        if (certo !== S.vez && certo && S.vez) { const W = Sala.trabalha({ ...V, gu: L.hexid(0) }, o, ctx); ok(W.S.fase === 'palpiteFicha' && W.S.fichaDe === certo && M.usadas(W.S) === M.usadas(S), 'o número passou na frente da ficha'); }
      }
      S = segue(S, um(livres(S)));
    }
  }
  console.log('pedidos conferidos por fase:', JSON.stringify(fases));
  for (const f of ['numero', 'escolha', 'perdeu', 'palpite', 'julga']) ok(fases[f] > 20, 'fase pouco testada: ' + f);
}

/* ---------- 2. celulares de verdade na tela ---------- */
// Mesa já na primeira carta, com a fase pedida; todos menos o mediador têm ficha (no máximo 5)
function mesaNa(n, fase, abertos, semente) {
  for (let t = 0; t < 300; t++) {
    let S = nova(n, `${semente}.${n}.${fase}.${t}`);
    S = { ...S, eq: S.eq.map((e, i) => ({ ...e, nome: NOMES[i] })) };
    S = segue(S);
    for (let k = 0; k < 40; k++) {
      if (S.fase === fase && M.usadas(S) === abertos) return S;
      if (M.usadas(S) > abertos || !['numero', 'palpite', 'julga', 'perdeu', 'escolha'].includes(S.fase)) break;
      let quer = comuns(S);
      if (fase === 'escolha' || fase === 'perdeu') if (M.usadas(S) === abertos - 1) quer = livres(S).filter(x => { const i = S.carta.ordem[x - 1].i; return fase === 'perdeu' ? i === 'perca' : i === 'outroAvanca' || i === 'outroVolta'; });
      if (!quer.length) break;
      S = segue(S, um(quer));
    }
  }
  return null;
}
const NOMES = L.NOMES; NOMES.push('Íris', 'João');
const daFicha = (S, quem) => ({ ...S, fichas: S.eq.map((_, i) => quem.includes(i) ? 1 : 0) });
// Os outros jogam o mais depressa que a tela deixa; para quando a fase muda para palpiteFicha de dono, ou quando abre outro número.
async function correria(m, dono, ate) {
  let parar = false;
  const um1 = async p => {
    while (!parar) {
      const S = est(p); const eu = p.w.PERFIL.assento();
      // quem pediu também joga na vez dele: escolhe o número, passa, e espera a ficha (com número aberto, ela entra antes)
      if (S && !p.dorme && !(eu === dono && S.fase === 'numero' && M.usadas(S) && p.tem('.ficha-azul.pedida'))) try {
        if (S.fase === 'numero' && S.vez === eu) p.dedo(um(p.acha('.fruta[data-a=numero]')));
        else if (S.fase === 'escolha' && S.vez === eu) p.dedo('[data-a=escolher]');
        else if (S.fase === 'perdeu' && S.vez === eu) p.dedo('[data-a=ok]');
        else if (S.fase === 'julga' && S.med === eu) p.dedo('[data-a=julgar][data-x="0"]');
        else if (S.fase === 'palpite' && S.vez === eu) p.dedo('[data-a=passar]');
      } catch { /* a tela estava no meio de uma troca */ }
      await dorme(25);
    }
  };
  const todos = m.c.map(um1);
  const r = await ate();
  parar = true; await Promise.all(todos);
  return r;
}
async function pede(m, dono, onde) {
  const p = m.c[dono];
  if (!await L.espera(() => p.tem('#topo [data-a=ficha]'), 6000, () => `${onde}: ${NOMES[dono]} não tem o botão da ficha; ${p.d.querySelector('#topo').textContent.slice(-120)}`)) return false;
  await dorme(620 / F);
  const v = est(p).v; const usadas = M.usadas(est(p));
  p.dedo('#topo [data-a=ficha]');
  return { v, usadas };
}
const entrou = (m, dono, onde, antes) => correria(m, dono, async () => {
  const p = m.c[dono];
  const r = await L.espera(() => est(p).fase === 'palpiteFicha' && est(p).fichaDe === dono, 9000, () => `${onde}: pediu e o palpite de ${NOMES[dono]} não entrou: ${est(p).fase}, ${M.usadas(est(p))} abertos (${antes && antes.usadas} no pedido), ${p.texto().slice(0, 160)}`);
  if (!r) return false;
  await L.espera(() => p.tem('#palpite'), 3000, onde + ': sem campo para escrever');
  return true;
});
async function usaAFicha(m, dono, onde) {                      // escreve, erra, e a mesa segue com a mesma vez
  const p = m.c[dono]; const S = est(p);
  await dorme(700 / F);
  p.escreve('#palpite', 'nada disso'); p.dedo('form.palpite button[type=submit]');
  await L.espera(() => est(p).fase === 'julga' || est(p).fase === 'numero', 5000, onde + ': o palpite da ficha não saiu');
  if (est(p).fase === 'julga') { const q = m.c[S.med]; await L.espera(() => est(q).fase === 'julga', 4000); for (let k = 0; k < 20 && est(q).fase === 'julga'; k++) { await dorme(700 / F); try { q.dedo('[data-a=julgar][data-x="0"]'); } catch { /**/ } await dorme(300 / F); } }
  await L.espera(() => est(p).fase === 'numero', 5000, onde + ': depois da ficha a mesa não voltou ao número');
  ok(est(p).vez === S.vez && est(p).fichas[dono] === S.fichas[dono] && est(p).carta.palpites.some(x => x.q === dono && x.f === 1), onde + ': conta da ficha usada');
  ok(!p.tem('.ficha-azul.pedida'), onde + ': sobrou pedido na tela');
}
async function sala() {
  const plano = [[3, 3], [4, 4], [5, 5], [10, 9]];
  for (const [n, donos] of plano) {
    // cada participante, na primeira rodada, em cada fase
    for (let k = 0; k < donos; k++) for (const fase of n === 10 ? [um(['numero', 'palpite', 'julga'])] : n === 5 ? [um(['numero', 'palpite', 'julga']), um(['escolha', 'perdeu'])] : ['numero', 'palpite', 'julga', um(['escolha', 'perdeu'])]) {
      const S0 = mesaNa(n, fase, fase === 'numero' ? um([0, 1, 2]) : um([1, 2]), 's' + Math.floor(rnd() * 1e9)); if (!S0) { falha('sem mesa ' + fase); continue; }
      const fora = S0.eq.map((_, i) => i).filter(i => i !== S0.med);
      const dono = fora[k % fora.length];
      if (fase === 'palpite' && dono === S0.vez) continue;     // o palpite normal é dele: o botão não aparece
      const S = daFicha(S0, [dono, S0.med]);
      const onde = `${n} celulares, rodada ${S.rod}, ${fase} com ${M.usadas(S)} abertos, ficha de ${NOMES[dono]}${dono === S.vez ? ' (na vez)' : ''}${dono ? '' : ' (criou a sala)'}`;
      const m = await L.mesaEm(S, n, 0);
      await L.sincro(m, 9000, onde);
      ok(!m.c[S.med].tem('[data-a=ficha]') && /quem faz a mediação não palpita/.test(m.c[S.med].d.querySelector('#topo').textContent), onde + ': aviso para quem faz a mediação');
      m.c.forEach((p, i) => { if (i !== dono && i !== S.med) ok(!p.tem('.ficha-azul'), onde + ': faixa da ficha em quem não tem'); });
      const a = await pede(m, dono, onde); if (!a) { L.fechaTudo(m); continue; }
      const outro = m.c.find((p, i) => i !== dono && p.tem('#palpite'));
      if (await entrou(m, dono, onde, a)) {
        const E = est(m.c[dono]);
        // alguém pode ter tocado num número no mesmo instante, antes de o pedido chegar a quem está com a mesa: o palpite entra logo depois dele
        const abriu = M.usadas(E) - a.usadas - (a.usadas ? 0 : 1); if (abriu === 1) mais('número tocado no mesmo instante');
        ok(abriu <= 1, `${onde}: abriram ${abriu} números a mais antes do palpite`);
        mais('pedidos atendidos'); await usaAFicha(m, dono, onde);
      }
      m.c.forEach(p => p.erros.length && falha(onde + ': erro de script ' + p.erros[0])); void outro;
      L.fechaTudo(m);
    }
  }
}
// Voltas: recarregar antes e depois do pedido, ficar sem internet, trocar quem está com a mesa, rede ruim, toque duplo, desistir, não atrapalhar quem escreve
async function volta() {
  const abre = async (n, fase, abertos, escolhe) => {
    let S; do S = mesaNa(n, fase, abertos, 'v' + Math.floor(rnd() * 1e9)); while (!S || (escolhe && escolhe(S) === undefined));
    const dono = escolhe ? escolhe(S) : S.eq.map((_, i) => i).find(i => i !== S.med && i !== S.vez);
    const m = await L.mesaEm(daFicha(S, [dono]), n, 0); await L.sincro(m, 9000, 'abrir'); return { m, dono, S };
  };
  const recarrega = async (m, i) => { const g = m.c[i].guardado(); m.c[i].fecha(); m.c[i] = await L.celular(m.cod + i, { hash: m.cod, guardado: g }); await L.sincro(m, 9000, 'recarregar'); };
  const convidado = S => S.eq.map((_, i) => i).find(i => i && i !== S.med && i !== S.vez);
  const casos = {
    async 'recarrega antes de pedir'() { const { m, dono } = await abre(4, 'palpite', 1, convidado); await recarrega(m, dono); const a = await pede(m, dono, 'recarrega antes'); if (a && await entrou(m, dono, 'recarrega antes', a)) await usaAFicha(m, dono, 'recarrega antes'); return m; },
    async 'recarrega depois de pedir'() { const { m, dono } = await abre(4, 'palpite', 1, convidado); await pede(m, dono, 'recarrega depois'); await dorme(300 / F); await recarrega(m, dono); const a = await pede(m, dono, 'recarrega depois'); if (a) await entrou(m, dono, 'recarrega depois', a); return m; },
    async 'quem criou a sala recarrega com pedido de pé'() { const { m, dono } = await abre(4, 'palpite', 2, S => S.med && S.vez ? convidado(S) : undefined); const a = await pede(m, dono, 'dono recarrega'); await dorme(200 / F); await recarrega(m, 0); await entrou(m, dono, 'dono recarrega', a); return m; },
    async 'pede sem internet e ela volta'() { const { m, dono } = await abre(4, 'palpite', 1, convidado); L.semNet(m.c[dono].chave); await dorme(400 / F); const a = await pede(m, dono, 'sem internet'); await dorme(1500 / F); L.comNet(m.c[dono].chave); if (a) await entrou(m, dono, 'sem internet', a); return m; },
    async 'quem está com a mesa sai da tela'() { const { m, dono } = await abre(4, 'palpite', 1, S => S.med && S.vez ? convidado(S) : undefined); const a = await pede(m, dono, 'guardião sai'); await dorme(150 / F); m.c[0].dorme = true; m.c[0].congela(); await L.espera(() => est(m.c[dono]).fase === 'palpiteFicha', 1, null); await correria(m, dono, () => L.espera(() => est(m.c[dono]).fase === 'palpiteFicha' && est(m.c[dono]).fichaDe === dono, 40000 / F, 'guardião sai: o pedido não entrou')); void a; return m; },
    async 'rede ruim'() { const { m, dono } = await abre(5, 'palpite', 1, convidado); Object.assign(L.caos, { liga: true, atraso: 900 / F, dup: 0.2, perde: 0.1 }); const a = await pede(m, dono, 'rede ruim'); if (a) await entrou(m, dono, 'rede ruim', a); L.caos.liga = false; return m; },
    async 'dois pedem'() {
      const { m, S } = await abre(5, 'palpite', 1); const [x, y] = S.eq.map((_, i) => i).filter(i => i !== S.med && i !== S.vez); L.fechaTudo(m);
      const m2 = await L.mesaEm(daFicha(S, [x, y]), 5, 0); await L.sincro(m2, 9000, 'dois'); await pede(m2, x, 'dois'); await dorme(200 / F); await pede(m2, y, 'dois'); const quem = [];
      await correria(m2, -1, async () => { for (let k = 0; k < 2; k++) { await L.espera(() => est(m2.c[x]).fase === 'palpiteFicha' && !quem.includes(est(m2.c[x]).fichaDe), 9000, 'dois pedem: entrou só ' + quem); const q = est(m2.c[x]).fichaDe; quem.push(q); ok(M.usadas(est(m2.c[x])) === 1, 'dois pedem: abriu número no meio'); await L.espera(() => m2.c[q].tem('#palpite'), 3000); await dorme(700 / F); m2.c[q].dedo('[data-a=passar]'); } });
      ok(new Set(quem).size === 2, 'dois pedem: ' + quem); return m2;
    },
    async 'toque duplo e desistir'() {
      const { m, dono } = await abre(4, 'palpite', 1, convidado); const p = m.c[dono];
      await pede(m, dono, 'duplo'); await dorme(150 / F); ok(p.tem('.ficha-azul.pedida [data-a=ficha-nao]'), 'duplo: sem pedido na tela'); p.dedo('[data-a=ficha-nao]'); await dorme(80); ok(p.tem('.ficha-azul.pedida'), 'duplo: o segundo toque desfez o pedido');
      await dorme(900 / F); p.dedo('[data-a=ficha-nao]'); await dorme(60); ok(!p.tem('.ficha-azul.pedida') && p.tem('#topo [data-a=ficha]'), 'desistir não voltou ao botão');
      await correria(m, dono, () => L.espera(() => M.usadas(est(p)) >= 2, 9000, 'desistir: a mesa parou')); ok(est(p).fichas[dono] === 1, 'desistir gastou a ficha'); return m;
    },
    async 'não atrapalha quem escreve'() {
      const { m, dono, S } = await abre(4, 'palpite', 1, convidado); const q = m.c[S.vez]; await dorme(700 / F); q.d.querySelector('#palpite').focus(); q.escreve('#palpite', 'pensando em'); const campo = q.d.querySelector('#palpite'); const v = est(q).v;
      const a = await pede(m, dono, 'escreve'); await dorme(1500 / F); ok(q.d.querySelector('#palpite') === campo && campo.value === 'pensando em' && est(q).v === v, 'o pedido mexeu no campo de quem escrevia');
      campo.value = ''; q.escreve('#palpite', 'pensando em nada'); q.dedo('form.palpite button[type=submit]'); await entrou(m, dono, 'escreve', a); ok(/pensando em nada/.test(m.c[dono].texto()), 'o palpite que errou não aparece para quem usa a ficha'); return m;
    },
    async 'pedido morre com a rodada'() {
      const { m, dono, S } = await abre(4, 'palpite', 1, convidado); const p = m.c[dono], q = m.c[S.vez]; await pede(m, dono, 'fim'); await dorme(700 / F);
      q.escreve('#palpite', ctx.cartas[S.carta.id].r); q.dedo('form.palpite button[type=submit]'); await L.espera(() => est(p).fase === 'fimRodada', 9000, 'fim: a rodada não acabou'); ok(est(p).fichas[dono] === 1 && !p.tem('.ficha-azul'), 'fim: a ficha sumiu ou a faixa ficou');
      for (let k = 0; k < 400 && est(p).fase !== 'numero'; k++) { const A = est(p); const z = m.c[M.quemAge(A)[0]]; try { z.dedo(A.fase === 'sorteio' ? '[data-a=sortear]' : z.tem('[data-a=seguir]') ? '[data-a=seguir]' : '[data-a=ver-andar]'); } catch { /**/ } await dorme(60); if (est(p).fase === 'fim') return m; }
      ok(est(p).fase === 'numero' && est(p).fichas[dono] === 1 && !p.tem('.ficha-azul.pedida'), 'o pedido passou para a carta seguinte'); return m;
    },
  };
  for (const [nome, faz] of Object.entries(casos)) { const m = await faz(); m.c.forEach(p => !p.dorme && p.erros.length && falha(nome + ': erro de script ' + p.erros[0])); mais('casos'); L.fechaTudo(m); await dorme(50); }
}
/* ---------- sala com a página de antes do conserto (mesmos 10 participantes, sem pedido de pé) ---------- */
async function antiga() {
  const fonte = process.argv[4]; if (!fonte) { console.log('sem a página antiga: pulei'); return; }
  const pasta = L.leve(fonte, 'velha');
  for (let k = 0; k < 8; k++) {
    let S; do S = mesaNa(4, 'palpite', 1, 'a' + Math.floor(rnd() * 1e9)); while (!S || !S.med || !S.vez);
    const dono = S.eq.map((_, i) => i).find(i => i && i !== S.med && i !== S.vez); // sobra um convidado; a sala é de Ana
    const dele = k % 4; // 0: a mesa está na página antiga e quem pede está na nova; 1: o contrário; 2: só quem pede é novo; 3: só quem pede e quem guarda são novos
    const velhos = [[0], [dono], [0, S.med, S.vez], [S.med, S.vez]][dele];
    const S1 = daFicha(S, [dono]); const m = await L.mesaEm(S1, 4, 0);
    for (const i of velhos) { m.c[i].fecha(); m.c[i] = await L.celular(m.cod + i, { hash: m.cod, guardado: m.guarda(i), pasta }); }
    await L.sincro(m, 9000, 'antiga'); const p = m.c[dono]; const onde = `página antiga em ${velhos.map(i => NOMES[i])}, pede ${NOMES[dono]}`;
    await dorme(700 / F);
    if (dele === 1) {                                          // página antiga com ficha: o botão dela segue valendo na vez dos outros
      const q = m.c[S.vez]; q.dedo('[data-a=passar]'); await L.espera(() => est(p).fase === 'numero', 4000, onde + ': não chegou ao número');
      if (est(p).vez !== dono) { await L.espera(() => p.tem('[data-a=ficha]'), 3000, onde + ': sem o botão antigo'); await dorme(700 / F); p.dedo('[data-a=ficha]'); await L.espera(() => est(p).fase === 'palpiteFicha' && p.tem('#palpite'), 5000, onde + ': a ficha da página antiga não entrou'); mais('antiga atendidos'); }
    } else {
      const a = await pede(m, dono, onde);
      if (a) {                                                 // os outros em ritmo de gente: 1,5 s para escolher o número
        let parar = false;
        const gente = async q => { const eu = q.w.PERFIL.assento(); while (!parar) { const A = est(q); if (M.quemAge(A).includes(eu) && !(A.fase === 'numero' && A.vez !== eu) && !(eu === dono && q.tem('.ficha-azul.pedida') && A.fase === 'numero' && dele !== 0 && dele !== 2)) { const v = A.v; await dorme(1500 / F); if (!parar && est(q).v === v) try { if (A.fase === 'numero') q.dedo(um(q.acha('.fruta[data-a=numero]'))); else if (q.tem('#tela [data-a=passar]')) q.dedo('#tela [data-a=passar]'); else q.dedo(A.fase === 'julga' ? '[data-a=julgar][data-x="0"]' : A.fase === 'escolha' ? '[data-a=escolher]' : '[data-a=ok]'); } catch { /**/ } } await dorme(30); } };
        const todos = m.c.map(gente);
        await L.espera(() => est(p).fase === 'palpiteFicha' && est(p).fichaDe === dono && p.tem('#palpite'), 20000, onde + ': o pedido não entrou');
        parar = true; await Promise.all(todos); await L.sincro(m, 5000, onde); mais('antiga atendidos');
        await dorme(700 / F); p.dedo('[data-a=passar]'); await L.espera(() => m.c.every(q => est(q).fase === 'numero'), 5000, onde + ': não voltou ao número');
      }
    }
    m.c.forEach(q => q.erros.length && falha(onde + ': erro de script ' + q.erros[0])); L.fechaTudo(m);
  }
}
/* ---------- 3. contra a máquina ---------- */
async function solo() {
  for (let k = 0; k < 24; k++) {
    const n = um([3, 4, 5, 10]); let S = null;
    for (let t = 0; t < 400 && !S; t++) {
      let X = nova(n, `solo${k}.${t}.${rnd()}`, n - 1); const alvo = 2 + Math.floor(rnd() * 14);
      for (let z = 0; z < alvo; z++) { const j = R.pensa(X, ctx); if (j) X = M.aplica(X, j.quem, j.acao, 'maquina', ctx); else if (X.fase === 'numero') X = M.aplica(X, 0, { t: 'numero', n: um(livres(X)), v: X.v }, 'gente', ctx); else X = segue(X); if (X.fase === 'fimRodada') break; }
      X = { ...X, fichas: X.eq.map((_, i) => i ? 0 : 1) };
      if (M.podePedir(X).includes(0) && !(X.fase === 'palpite' && X.vez === 0)) S = X;
    }
    if (!S) { falha('solo: sem mesa'); continue; }
    S = { ...S, anf: -1 };
    const p = await L.celular('solo' + k, { guardado: { 'perfil-virada/solo': JSON.stringify({ S, op: null, pilha: [], quando: 1 }) } });
    await p.toca('[data-a=continua]'); await dorme(620 / F);
    const onde = `contra a máquina, ${n} participantes, ${S.fase}, ${M.usadas(S)} abertos, vez ${S.vez}`;
    if (est(p) && p.tem('#topo [data-a=ficha]')) {
      const antes = M.usadas(est(p)); const S1 = est(p); p.dedo('#topo [data-a=ficha]');
      let eu = false;                                          // se a vez é minha no meio do caminho, jogo
      await L.espera(() => { const A = est(p); eu = A.fase === 'palpiteFicha' && A.fichaDe === 0; if (eu || A.fase === 'fimRodada') return true; try { if (A.vez === 0 && A.fase === 'numero') p.dedo(p.acha('.fruta[data-a=numero]')[0]); else if (A.vez === 0 && A.fase === 'palpite') p.dedo('[data-a=passar]'); else if (A.fase === 'escolha' && A.vez === 0) p.dedo('[data-a=escolher]'); else if (A.fase === 'perdeu' && A.vez === 0) p.dedo('[data-a=ok]'); else if (p.tem('[data-a=ja]')) p.dedo('[data-a=ja]'); } catch { /**/ } return false; }, 25000 / F, () => `${onde}: o pedido não entrou: ${est(p).fase}`);
      if (eu) { ok(M.usadas(est(p)) - antes <= (antes ? 0 : 1) && p.tem('#palpite'), onde + ': entrou tarde ou sem campo'); mais('solo atendidos'); } else mais('solo: a rodada acabou antes'); void S1;
    } else if (est(p) && est(p).fase !== 'palpiteFicha') mais('solo: a mesa andou');
    if (p.erros.length) falha(onde + ': ' + p.erros[0]);
    p.fecha();
  }
}
(async () => {
  if (quais.includes('contas')) contas();
  if (quais.some(q => q !== 'contas')) await L.liga();
  if (quais.includes('sala')) await sala();
  if (quais.includes('volta')) await volta();
  if (quais.includes('solo')) await solo();
  if (quais.includes('antiga')) await antiga();
  console.log(JSON.stringify(L.conta), L.falhas.length ? `${L.falhas.length} FALHAS` : 'SEM FALHAS');
  process.exit(L.falhas.length ? 1 : 0);
})().catch(e => { console.log('PAROU', e); process.exit(1); });
