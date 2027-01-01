// Uma página de antes (a de até 6 ou a de até 8 participantes) convivendo com a de agora (até 10): partida guardada, sala já aberta e celular que não recarregou.
// uso: node teste/antiga.js [pasta com a montagem de TESTE da versão antiga]      padrão: ANTIGA ou /tmp/antes-8/teste/saida; sem ela, pula
const path = require('path'), http = require('http'), fs = require('fs');
const { abre, dorme, NM } = require('./arnes.js');
const M = require('../src/motor.js'), R = require('../src/robo.js');
const { WebSocketServer, createWebSocketStream } = require(path.join(NM, 'ws'));
const NOVA = path.join(__dirname, 'saida');
const VELHA = process.argv[2] || process.env.ANTIGA || '/tmp/antes-8/teste/saida';
if (!fs.existsSync(path.join(VELHA, 'unico', 'index.html'))) { console.log('PULOU: sem a versão antiga em ' + VELHA); process.exit(0); }
const F = 6;
// até quantos a página antiga aceita, e de quantos é a mesa grande demais para ela
const VELHO = +(/const MAX_PARTICIPANTES = (\d+)/.exec(fs.readFileSync(path.join(VELHA, 'unico', 'index.html'), 'utf8')) || [0, 6])[1], GRANDE = VELHO === 6 ? 8 : 10;
const falhas = []; let casos = 0;
const ok = (v, m) => { casos++; if (!v) { falhas.push(m); console.log('FALHA', m); } return v; };
const espera = async (f, ms, m) => { const fim = Date.now() + ms; while (Date.now() < fim) { try { if (f()) return ok(true, m); } catch { /* ainda não */ } await dorme(15); } return ok(false, typeof m === 'function' ? m() : m); };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const est = p => p.estado();

async function guardadas() {                                   // partida começada na página antiga abre igual na nova, e vai até o fim
  for (const [modo, n] of [['mesa', 2], ['mesa', VELHO], ['solo', 2], ['solo', VELHO]]) {
    let p = await abre({ pasta: path.join(VELHA, 'artefato') });
    await p.toca(`[data-a=ir][data-x=${modo}]`);
    if (modo === 'mesa') { for (let k = 0; k < 4; k++) await p.toca(n > 4 ? '[data-a=mais]' : '[data-a=menos]').catch(() => {}); } else await p.toca(`[data-a=robos][data-x="${n - 1}"]`);
    await p.toca('[data-a=tam][data-x=curta]'); await p.toca(`[data-a=comeca-${modo}]`);
    const anda = async () => {
      const S = est(p); const eu = modo === 'mesa' ? S.med : 0;
      if (!M.quemAge(S).includes(eu) || (S.fase === 'numero' && modo === 'solo' && S.vez)) { await p.toca('[data-a=ja]'); return; }
      if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { await p.toca('[data-a=ver-andar]'); await p.toca('#palco [data-a=seguir]'); return; }
      const u = S.carta ? S.carta.abertas.length : 0;
      await p.toca({ sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', palpite: modo === 'mesa' ? `[data-a=julgar][data-x="${u > 6 ? 1 : 0}"]` : '[data-a=passar]', palpiteFicha: modo === 'mesa' ? '[data-a=julgar][data-x="0"]' : '[data-a=passar]',
        julga: '[data-a=julgar][data-x="0"]', bonusJulga: '[data-a=julgar][data-x="0"]', bonusNumero: u ? modo === 'mesa' ? '[data-a=julgar][data-x="0"]' : '[data-a=desistir]' : '.fruta[data-a=numero]' }[S.fase]);
    };
    for (let k = 0; k < 40 && est(p).fase !== 'fim'; k++) await anda();
    const antes = JSON.stringify(est(p)); const texto = p.texto();
    ok(est(p).eq.length === n, `${modo}: ${est(p).eq.length} participantes`);
    p = await p.recarrega({ pasta: path.join(NOVA, 'artefato') });
    ok(p.w.Motor.MAX_PARTICIPANTES === 10, 'não abriu a página nova');
    await p.toca(`[data-a=continua][data-x=${modo}]`);
    ok(JSON.stringify(est(p)) === antes && p.texto() === texto, `${modo} com ${n}: a partida guardada não voltou igual:\n  ${texto.slice(0, 200)}\n  ${p.texto().slice(0, 200)}`);
    for (let k = 0; k < 1500 && est(p).fase !== 'fim'; k++) await anda();
    ok(est(p).fase === 'fim' && !p.erros.length, `${modo} com ${n}: não chegou ao fim ${p.erros}`);
    p.fecha();
  }
}

(async () => {
  await guardadas();
  const { Aedes } = await import(path.join(NM, 'aedes', require(path.join(NM, 'aedes', 'package.json')).main || 'aedes.js'));
  const broker = Aedes.createBroker ? await Aedes.createBroker() : new Aedes();
  const servidor = http.createServer();
  new WebSocketServer({ server: servidor }).on('connection', s => broker.handle(createWebSocketStream(s)));
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const url = `ws://127.0.0.1:${servidor.address().port}`;
  const prepara = w => { w.PERFIL_SERVICOS = [url]; let real; Object.defineProperty(w, 'mqtt', { configurable: true, set(v) { real = { ...v, connect: (u, o) => v.connect(u, { ...o, timerVariant: 'native' }) }; }, get: () => real }); };
  const UN = velha => path.join(velha ? VELHA : NOVA, 'unico');
  const novo = (velha, hash = '', mais = {}) => abre({ saida: 'unico', pasta: UN(velha), relogio: null, escala: F, url: 'https://jogo.teste/index.html' + (hash ? '#' + hash : ''), antes: prepara, ...mais });
  const cria = async (velha, nome) => { const p = await novo(velha); await p.toca('[data-a=ir][data-x=rede]'); p.escreve('#campo-nome', nome); await p.toca('[data-a=cria]'); await p.toca('[data-a=tam][data-x=curta]'); return p; };
  const entra = async (velha, cod, nome) => { const p = await novo(velha, cod); p.escreve('#campo-nome', nome); await p.toca('[data-a=entra]'); return p; };
  const nomes = p => p.sala().gente.map(g => g.nome);
  const solta = p => espera(() => !p.d.body.classList.contains('travado'), 3000, 'tela travada');
  // joga n lances pela tela de quem está na vez; c[i] é o celular do assento i
  async function joga(c, n, onde) {
    for (let k = 0; k < n; k++) {
      const vivos = c.filter(p => p && !p.morto); const S = vivos.map(est).filter(Boolean).sort((a, b) => b.v - a.v)[0];
      if (S.fase === 'fim') return;
      const ag = M.quemAge(S).filter(i => S.eq[i].tipo === 'gente'); const andou = () => vivos.every(p => est(p) && est(p).v > S.v);
      if (!ag.length || (S.fase === 'numero' && S.eq[S.vez].tipo === 'maquina')) { if (!await espera(andou, 9000, `${onde}: a máquina não jogou em ${S.fase}`)) return; continue; }
      const p = c[S.fase === 'numero' ? S.vez : ag[0]];
      await espera(() => est(p).v >= S.v, 4000, `${onde}: quem joga não recebeu a mesa`); await p.anda(650); await solta(p);
      if (est(p).v !== S.v) continue;
      if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { await p.toca('[data-a=ver-andar]'); await p.toca('[data-a=seguir]'); } else p.dedo({ sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', palpite: '[data-a=passar]', palpiteFicha: '[data-a=passar]', julga: '[data-a=julgar][data-x="0"]', bonusJulga: '[data-a=julgar][data-x="0"]', bonusNumero: S.carta && S.carta.abertas.length ? '[data-a=desistir]' : '.fruta[data-a=numero]' }[S.fase]);
      if (!await espera(andou, 6000, () => `${onde}: a jogada em ${S.fase} não chegou a todos: ${vivos.map(q => est(q) && est(q).v)}`)) return;
    }
    const v = c.filter(p => p && !p.morto); await espera(() => v.every(p => igual(est(p), est(v[0]))), 4000, onde + ': mesas diferentes');
  }
  const semErro = (c, onde) => c.forEach(p => ok(!p || !p.erros.length, `${onde}: erro de script ${p && p.erros.join('|').slice(0, 300)}`));

  /* ---------- 1. sala criada na página nova, com um celular antigo na lista ---------- */
  {
    const a = await cria(false, 'Ana'); const cod = a.sala().cod;
    const v = await entra(true, cod, 'Velha');
    await espera(() => nomes(a).length === 2 && v.tela() === 'sala' && v.sala() && igual(nomes(v), ['Ana', 'Velha']), 5000, 'a página antiga não entrou na sala nova');
    for (let k = 0; k < VELHO - 2; k++) await a.toca('[data-a=sala-robo][data-x="1"]');
    ok(a.sala().maquinas === VELHO - 2 && a.um('[data-a=sala-robo][data-x="1"]').disabled, 'com a página antiga na lista, a sala tem de parar em 6');
    ok(a.texto().includes(`Na sala, ${VELHO} de ${VELHO}`) && /a página do jogo está antiga no celular de Velha/.test(a.texto()), 'quem criou não sabe por que parou em 6: ' + a.texto().slice(0, 400));
    const s = await entra(false, cod, 'Setima');
    await espera(() => s.tela() === 'rede' && s.texto().includes(`só aceita ${VELHO} participantes`), 5000, () => 'a sétima pessoa não soube o motivo: ' + s.texto().slice(0, 200));
    // partida mista de 6: anda igual para os dois, com quem criou saindo e voltando
    await a.toca('[data-a=comeca-rede]'); await espera(() => est(v) && est(a) && igual(est(a), est(v)), 5000, 'a partida mista não começou igual');
    let c = [a, v]; await joga(c, 25, 'mista');
    const mem = { guardado: a.guardado(), sessao: a.sessao(), url: a.w.location.href }; a.fecha(); a.morto = true;
    await espera(() => v.w.PERFIL.papel().guarda, 5000, 'a página antiga não segurou a mesa de 6'); const g = est(v).v;
    c = [await novo(false, '', mem), v]; await espera(() => est(c[0]) && est(c[0]).v >= g && c[0].w.PERFIL.papel().guarda, 6000, 'a mesa não voltou para quem criou'); await joga(c, 10, 'mista, depois da volta');
    // a página antiga recarrega e vira nova no meio da partida: mesmo lugar, mesma mesa
    c[1] = await v.recarrega({ pasta: UN(false) }); if (c[1].tela() !== 'jogo') await c[1].toca('[data-a=volta-rede]').catch(() => {});
    await espera(() => c[1].w.PERFIL.assento() === 1 && igual(est(c[1]), est(c[0])), 6000, 'recarregou para a página nova e não voltou ao lugar'); await joga(c, 10, 'recarregada');
    // de volta à espera, agora cabem 8
    await c[0].toca('[data-a=menu]'); await c[0].toca('.folha [data-a=volta-sala]'); await c[0].toca('.folha [data-a=confirma]');
    await espera(() => c[0].tela() === 'sala' && /de 10/.test(c[0].texto()), 6000, () => 'todos com a página nova e a sala não passou para 8: ' + c[0].texto().slice(0, 300));
    await solta(c[0]); for (let k = VELHO; k < 10; k++) await c[0].toca('[data-a=sala-robo][data-x="1"]'); ok(c[0].sala().maquinas === 8, 'máquinas ' + c[0].sala().maquinas);
    semErro([...c, s], 'caso 1'); [...c, s].forEach(p => p.fecha());
  }

  /* ---------- 2. sala com mais de 6: a página antiga é mandada recarregar e não mexe na mesa ---------- */
  {
    const a = await cria(false, 'Ana'); const cod = a.sala().cod; const b = await entra(false, cod, 'Beto');
    await espera(() => nomes(a).length === 2, 4000, 'Beto não entrou');
    for (let k = 0; k < GRANDE - 2; k++) await a.toca('[data-a=sala-robo][data-x="1"]'); ok(a.sala().maquinas === GRANDE - 2, 'sala grande');
    const v = await entra(true, cod, 'Velha');
    const manda = () => /versão diferente do jogo/.test(v.texto()) && v.tem('[data-a=recarrega]') && !/Dá para assistir/.test(v.texto());
    await espera(manda, 5000, () => 'a página antiga não foi mandada recarregar (sala de espera): ' + v.tela() + ' ' + v.texto().slice(0, 300));
    ok(igual(nomes(a), ['Ana', 'Beto']) && a.sala().maquinas === GRANDE - 2, 'a página antiga mexeu na lista');
    await a.toca('[data-a=comeca-rede]'); await espera(() => est(b) && est(b).eq.length === GRANDE && igual(est(a), est(b)), 5000, 'a partida de 8 não começou');
    let c = [a, b]; await joga(c, 20, 'mesa de 8'); ok(manda(), 'a página antiga perdeu o aviso no meio da partida: ' + v.texto().slice(0, 200));
    // quem criou sai: Beto segura a mesa, e não a página antiga; depois Beto sai também e só ela fica ali
    const ma = { guardado: a.guardado(), sessao: a.sessao(), url: a.w.location.href }; a.fecha(); a.morto = true;
    await espera(() => b.w.PERFIL.papel().guarda, 5000, 'ninguém segurou a mesa de 8'); const vb = est(b).v; ok(!v.w.PERFIL.papel().guarda, 'a página antiga pegou a mesa');
    const mb = { guardado: b.guardado(), sessao: b.sessao(), url: b.w.location.href }; b.fecha(); b.morto = true;
    await dorme(20000 / F); ok(!v.w.PERFIL.papel().guarda && !v.erros.length, 'sozinha, a página antiga pegou a mesa ' + v.erros);
    c = [await novo(false, '', ma), await novo(false, '', mb)];
    await espera(() => c.every(p => est(p) && est(p).eq.length === GRANDE && est(p).v >= vb) && igual(est(c[0]), est(c[1])) && c[0].w.PERFIL.papel().guarda, 9000, () => 'a mesa de 8 não voltou inteira: ' + c.map(p => est(p) && est(p).v + '/' + vb)); await joga(c, 12, 'mesa de 8, depois da volta');
    // recarregou: agora entende a sala, e só assiste até ganhar um lugar
    const n = await v.recarrega({ pasta: UN(false) }); if (n.tela() === 'inicio' && n.tem('[data-a=volta-rede]')) await n.toca('[data-a=volta-rede]'); else if (n.tem('[data-a=entra]')) await n.toca('[data-a=entra]');
    await espera(() => est(n) && est(n).eq.length === GRANDE && /já tinha começado/.test(n.texto()), 6000, () => 'recarregada, não abriu a sala de 8: ' + n.tela() + ' ' + n.texto().slice(0, 200));
    await espera(() => c[0].tem('[data-a=da-lugar]'), 5000, 'quem criou não pode dar lugar a quem recarregou'); await solta(c[0]); await c[0].toca('[data-a=da-lugar]');
    await espera(() => n.w.PERFIL.assento() === 2 && est(n).eq[2].tipo === 'gente', 5000, 'não ganhou o lugar'); await joga([c[0], c[1], n], 12, 'mesa de 8 com quem recarregou');
    semErro([...c, n], 'caso 2'); [...c, n].forEach(p => p.fecha());
  }

  /* ---------- 3. seis páginas novas na espera, e a sétima é antiga ---------- */
  {
    const a = await cria(false, 'Ana'); const cod = a.sala().cod; for (let k = 0; k < VELHO - 1; k++) await a.toca('[data-a=sala-robo][data-x="1"]');
    const v = await entra(true, cod, 'Velha');
    await espera(() => /versão diferente do jogo/.test(v.texto()) && v.tem('[data-a=recarrega]'), 5000, () => 'a sétima, com página antiga, não foi avisada: ' + v.texto().slice(0, 200));
    ok(nomes(a).length === 1 && a.sala().maquinas === VELHO - 1, 'entrou e estourou a sala');
    await a.toca('[data-a=sala-robo][data-x="-1"]'); await espera(() => nomes(a).length === 2 && v.tela() === 'sala', 6000, () => 'com lugar em 6, a página antiga devia entrar: ' + v.tela() + JSON.stringify(a.sala().recusas));
    semErro([a, v], 'caso 3'); a.fecha(); v.fecha();
  }

  /* ---------- 4. sala já aberta na página antiga: quem recarrega vira novo, um por um, no meio da partida ---------- */
  {
    const a = await cria(true, 'Ana'); const cod = a.sala().cod; const c = [a];
    for (const x of ['Beto', 'Caio']) { c.push(await entra(x === 'Caio' ? false : true, cod, x)); await espera(() => nomes(a).length === c.length, 5000, x + ' não entrou na sala antiga'); }
    for (let k = 0; k < VELHO - 3; k++) await a.toca('[data-a=sala-robo][data-x="1"]');
    const s = await entra(false, cod, 'Setima'); await espera(() => s.texto().includes(`já está completa, com ${VELHO} participantes`), 5000, () => 'sala antiga cheia: ' + s.texto().slice(0, 200)); s.fecha();
    await a.toca('[data-a=comeca-rede]'); await espera(() => c.every(p => est(p)), 5000, 'não começou'); await joga(c, 12, 'sala antiga');
    for (const i of [1, 0]) {
      const v = est(c[i]).v; c[i] = await c[i].recarrega({ pasta: UN(false) }); if (c[i].tela() !== 'jogo') await c[i].toca('[data-a=volta-rede]').catch(() => {});
      await espera(() => c[i].w.PERFIL.assento() === i && est(c[i]).v >= v && c.every(p => igual(est(p), est(c[0]))), 9000, `assento ${i} recarregou para a página nova e a mesa mudou`); await joga(c, 10, `sala antiga, ${i} já com a página nova`);
    }
    semErro(c, 'caso 4'); c.forEach(p => p.fecha());
  }
  console.log(`${casos} conferências; ${falhas.length ? 'FALHAS ' + falhas.length : 'PÁGINA ANTIGA OK'}`);
  process.exit(falhas.length ? 1 : 0);
})().catch(e => { console.log('QUEBROU', e); process.exit(2); });
