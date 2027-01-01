// O baralho cresceu (de 202 para mais cartas): a página que já estava no ar convivendo com a nova. Partida guardada, sala mista, celular
// que volta à página antiga. Prova com as duas montagens de verdade: nada muda de carta, placar ou vez, nada trava nem aparece em branco.
// uso: node teste/baralho.js [pasta da montagem antiga, com index.html]      padrão: ANTIGA_UNICO ou /tmp/antes-350; sem ela, pula
const path = require('path'), http = require('http'), fs = require('fs');
const { abre, dorme, Relogio, NM } = require('./arnes.js');
const M = require('../src/motor.js');
const { WebSocketServer, createWebSocketStream } = require(path.join(NM, 'ws'));
const VELHA = process.argv[2] || process.env.ANTIGA_UNICO || '/tmp/antes-350';
if (!fs.existsSync(path.join(VELHA, 'index.html'))) { console.log('PULOU: sem a montagem antiga em ' + VELHA); process.exit(0); }
// a página como está, só com o tabuleiro falso e sem three.js, para abrir muitos celulares simulados
const TMP = path.join(__dirname, 'saida', 'baralho' + process.pid);
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
function leve(de, nome) {
  const falso = fs.readFileSync(path.join(__dirname, 'tabuleiro-falso.js'), 'utf8'); const dir = path.join(TMP, nome); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), fs.readFileSync(path.join(de, 'index.html'), 'utf8').split(/(?=<script>)/).map(p => {
    const resto = p.slice(p.indexOf('</script>') + 9);
    return p.includes('//# sourceURL=three.min.js') ? resto : p.includes('//# sourceURL=tabuleiro.js') ? `<script>\n${falso}\n//# sourceURL=tabuleiro.js\n</script>${resto}` : p;
  }).join(''));
  return dir;
}
const V = leve(VELHA, 'velha'), N = leve(path.join(__dirname, '..', 'dist', 'unico'), 'nova');
const F = 5; const falhas = []; let casos = 0; const notas = [];
const ok = (v, m) => { casos++; if (!v) { m = typeof m === 'function' ? m() : m; falhas.push(m); console.log('FALHA', m); } return v; };
const espera = async (f, ms, m) => { const fim = Date.now() + ms; while (Date.now() < fim) { try { if (f()) return m ? ok(true, m) : true; } catch { /* ainda não */ } await dorme(15); } return m ? ok(false, m) : false; };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const est = p => p.estado();
const AVISO = /versão diferente do jogo/;
const ids = p => p.w.CARTAS.map(c => c.id);
let velhas, novas, ctx;                                        // ids da página antiga, só da nova, e as cartas da nova

// um toque de quem tem de agir, na partida de um aparelho só
async function anda(p, modo) {
  const S = est(p); const eu = modo === 'mesa' ? S.med : 0;
  if (!M.quemAge(S).includes(eu) || (S.fase === 'numero' && modo === 'solo' && S.vez)) { await p.toca('[data-a=ja]'); return; }
  if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { await p.toca('[data-a=ver-andar]'); await p.toca('#palco [data-a=seguir]'); return; }
  const u = S.carta ? S.carta.abertas.length : 0;
  await p.toca({ sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', palpite: modo === 'mesa' ? `[data-a=julgar][data-x="${u > 6 ? 1 : 0}"]` : '[data-a=passar]', palpiteFicha: modo === 'mesa' ? '[data-a=julgar][data-x="0"]' : '[data-a=passar]',
    julga: '[data-a=julgar][data-x="0"]', bonusJulga: '[data-a=julgar][data-x="0"]', bonusNumero: u ? modo === 'mesa' ? '[data-a=julgar][data-x="0"]' : '[data-a=desistir]' : '.fruta[data-a=numero]' }[S.fase]);
}
async function comeca(pasta, modo, n, guardado = {}) {
  const p = await abre({ saida: 'unico', pasta, guardado });
  await p.toca(`[data-a=ir][data-x=${modo}]`);
  if (modo === 'mesa') { for (let k = 0; k < 6 && est(p) === null; k++) { const q = +p.um('.passo b').textContent.split(' ')[0]; if (q === n) break; await p.toca(q < n ? '[data-a=mais]' : '[data-a=menos]'); } } else await p.toca(`[data-a=robos][data-x="${n - 1}"]`);
  await p.toca('[data-a=tam][data-x=curta]'); await p.toca(`[data-a=comeca-${modo}]`);
  return p;
}

/* ---------- a) partida guardada ---------- */
// o que mudou de propósito entre as páginas: os textos e o botão da ficha azul
const semFicha = x => x.replace('logo antes da vez de outra pessoa', 'quando quiser').replace(/Usar a ficha azul e dar um palpite agora|Dar um palpite com a ficha azul|Este palpite não gasta a sua ficha azul\.|Sua ficha azul fica guardada: quem faz a mediação não palpita\./g, '').replace(/\s+/g, ' ');
async function guardadas() {
  const fases = {};
  for (const modo of ['mesa', 'solo']) for (const n of [2, 4, 8]) for (const passos of [1, 2, 3, 4, 7, 12, 23, 41]) {
    let p = await comeca(V, modo, n); const baralho = est(p).monte;
    for (let k = 0; k < passos && est(p).fase !== 'fim'; k++) await anda(p, modo);
    const antes = JSON.stringify(est(p)), texto = p.texto(), dica = p.d.querySelector('#tela').textContent, onde = `antiga > nova, ${modo} com ${n}, ${est(p).fase}`; fases[est(p).fase] = 1;
    p = await p.recarrega({ pasta: N }); await p.toca(`[data-a=continua][data-x=${modo}]`);
    ok(JSON.stringify(est(p)) === antes && semFicha(p.texto()) === semFicha(texto) && semFicha(p.d.querySelector('#tela').textContent) === semFicha(dica), () => `${onde}: não voltou igual\n  ${texto.slice(0, 200)}\n  ${p.texto().slice(0, 200)}`);
    ok(igual(est(p).monte, baralho) && !est(p).monte.some(id => novas.has(id)), onde + ': o baralho da partida mudou');
    if (modo === 'mesa' && passos === 7) { const v = est(p); await p.toca('[data-a=menu]'); await p.toca('.folha [data-a=desfaz]'); ok(est(p).v === v.v + 1 && est(p).sorteadas <= v.sorteadas && !AVISO.test(p.texto()), onde + ': o Desfazer não valeu depois da troca'); }
    if (passos === 23) { const vistos = new Set(); for (let k = 0; k < 1500 && est(p).fase !== 'fim'; k++) { await anda(p, modo); if (est(p).carta) vistos.add(est(p).carta.id); } ok(est(p).fase === 'fim' && ![...vistos].some(id => novas.has(id)), onde + ': não foi até o fim com as cartas dela');
      const fim = JSON.stringify(est(p)); p = await p.recarrega({ pasta: N }); await p.toca(`[data-a=continua][data-x=${modo}]`); ok(JSON.stringify(est(p)) === fim, onde + ': o resultado guardado mudou'); }
    ok(!p.erros.length, onde + ': ' + p.erros.join('|').slice(0, 300)); p.fecha();
  }
  // e em cada fase da rodada, uma por uma
  for (const [modo, quer] of [['mesa', 'sorteio'], ['mesa', 'numero'], ['mesa', 'palpite'], ['mesa', 'escolha'], ['mesa', 'perdeu'], ['mesa', 'fimRodada'], ['mesa', 'bonusNumero'], ['mesa', 'fimBonus'], ['solo', 'sorteio'], ['solo', 'escolha'], ['solo', 'perdeu'], ['solo', 'julga'], ['solo', 'fimRodada']]) {
    let p; for (let t = 0; t < 12; t++) { p = await comeca(V, modo, 4); for (let k = 0; k < 220 && est(p).fase !== 'fim' && !(k > 4 && est(p).fase === quer); k++) await anda(p, modo); if (est(p).fase === quer) break; p.fecha(); p = null; }
    if (!p) { console.log('   não achei a fase', quer, 'em', modo); continue; }
    fases[quer] = 1; const antes = JSON.stringify(est(p)), dica = p.d.querySelector('#tela').textContent; p = await p.recarrega({ pasta: N }); await p.toca(`[data-a=continua][data-x=${modo}]`);
    ok(JSON.stringify(est(p)) === antes && semFicha(p.d.querySelector('#tela').textContent) === semFicha(dica), `antiga > nova, ${modo} em ${quer}: não voltou igual`); for (let k = 0; k < 8 && est(p).fase !== 'fim'; k++) await anda(p, modo);
    ok(JSON.stringify(est(p)) !== antes && !p.erros.length, `antiga > nova, ${modo} em ${quer}: não seguiu ${p.erros}`); p.fecha();
  }
  // o contrário: começada na nova, aberta na antiga (página guardada pelo navegador) e de volta
  const conta = { conhecida: 0, sumiu: 0 };
  for (const modo of ['mesa', 'solo']) for (let s = 0; s < 14; s++) {
    let p = await comeca(N, modo, 3); for (let k = 0; k < 2 + s * 2 && est(p).fase !== 'fim'; k++) await anda(p, modo);
    const E = est(p), onde = `nova > antiga, ${modo}, ${E.fase}`; const atual = (E.carta || E.res || {}).id;
    p = await p.recarrega({ pasta: V }); const botao = p.tem(`[data-a=continua][data-x=${modo}]`);
    ok(botao === !novas.has(atual), `${onde}: botão de continuar ${botao}, carta de agora ${novas.has(atual) ? 'só da nova' : 'das duas'}`);
    ok(p.texto().includes('Num celular só') && p.texto().includes('Contra a máquina'), onde + ': início em branco');
    if (botao) {
      conta.conhecida++; await p.toca(`[data-a=continua][data-x=${modo}]`); const X = est(p);
      ok(igual([X.pos, X.vez, X.med, X.rod, X.fase, X.fichas, X.carta, X.eq], [E.pos, E.vez, E.med, E.rod, E.fase, E.fichas, E.carta, E.eq]), onde + ': placar, vez ou carta mudou');
      ok(X.monte.every(id => velhas.has(id)) && new Set(X.monte).size === X.monte.length, onde + ': baralho com carta que a antiga não tem');
      for (let k = 0; k < 15 && est(p).fase !== 'fim'; k++) await anda(p, modo);
      ok(p.texto().length > 30 && !p.erros.length, onde + ': parou na antiga ' + p.erros.join('|').slice(0, 200));
      const Y = JSON.stringify(est(p)); p = await p.recarrega({ pasta: N }); await p.toca(`[data-a=continua][data-x=${modo}]`); ok(JSON.stringify(est(p)) === Y, onde + ': na volta à nova, mudou');
    } else {
      conta.sumiu++; p = await p.recarrega({ pasta: N }); ok(p.tem(`[data-a=continua][data-x=${modo}]`), onde + ': a antiga apagou a partida'); await p.toca(`[data-a=continua][data-x=${modo}]`); ok(JSON.stringify(est(p)) === JSON.stringify(E), onde + ': de volta à nova, a partida mudou');
    }
    ok(!p.erros.length, onde + ': ' + p.erros.join('|').slice(0, 300)); p.fecha();
  }
  console.log('a) fases retomadas', Object.keys(fases).join(' '), '| nova > antiga:', JSON.stringify(conta));
}

/* ---------- b) sala ---------- */
async function salas() {
  const { Aedes } = await import(path.join(NM, 'aedes', require(path.join(NM, 'aedes', 'package.json')).main || 'aedes.js'));
  const broker = Aedes.createBroker ? await Aedes.createBroker() : new Aedes();
  let maior = 0, comResposta = 0; broker.on('publish', x => { if (x.topic.startsWith('perfil-da-virada')) { maior = Math.max(maior, x.payload.length); const t = x.payload.toString(); if (Object.values(ctx).some(c => t.includes(JSON.stringify(c.d[0][0])))) comResposta++; } });
  const servidor = http.createServer(); new WebSocketServer({ server: servidor }).on('connection', s => broker.handle(createWebSocketStream(s)));
  await new Promise(r => servidor.listen(0, '127.0.0.1', r)); const url = `ws://127.0.0.1:${servidor.address().port}`;
  const prepara = w => { w.PERFIL_SERVICOS = [url]; let real; Object.defineProperty(w, 'mqtt', { configurable: true, set(v) { real = { ...v, connect: (u, o) => v.connect(u, { ...o, timerVariant: 'native' }) }; }, get: () => real }); };
  const novo = (pasta, hash = '', mais = {}) => abre({ saida: 'unico', pasta, relogio: null, escala: F, url: 'https://jogo.teste/index.html' + (hash ? '#' + hash : ''), antes: prepara, ...mais });
  const cria = async (pasta, nome, mais) => { const p = await novo(pasta, '', mais); await p.toca('[data-a=ir][data-x=rede]'); p.escreve('#campo-nome', nome); await p.toca('[data-a=cria]'); await p.toca('[data-a=tam][data-x=curta]'); return p; };
  const entra = async (pasta, cod, nome) => { const p = await novo(pasta, cod); p.escreve('#campo-nome', nome); await p.toca('[data-a=entra]'); return p; };
  const gente = p => p.sala().gente.length;
  const solta = p => espera(() => !p.d.body.classList.contains('travado'), 3000, 'tela travada');
  const avisado = p => AVISO.test(p.texto()) && p.tem('[data-a=recarrega]');
  const desconhece = p => { const S = est(p), tem = new Set(ids(p)); return [S.carta, S.res, S.ant].some(x => x && !tem.has(x.id)); };
  // tudo que está escrito na tela de um celular, até o que está por baixo: resposta só para quem faz a mediação
  const tudo = p => ['#topo', '#avisos', '#tela', '#camada', '#palco'].map(s => p.d.querySelector(s).innerHTML).join('\n');
  const conta = { lances: 0, avisos: 0, olhadas: 0 };
  function olha(c, onde) {
    for (const p of c) {
      const S = est(p); if (!S) continue; conta.olhadas++;
      if (S.carta && !['fimRodada', 'fimBonus', 'fim'].includes(S.fase) && p.w.PERFIL.assento() !== S.med) { const r = ctx[S.carta.id].r; const limpo = tudo(p).replace(/<h2 class="sub">Dicas anteriores[\s\S]*/, ''); if (new RegExp('[>"]' + r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[<"]').test(limpo) && !(S.ant && ctx[S.ant.id].r === r)) ok(false, `${onde}: resposta ${r} à vista no assento ${p.w.PERFIL.assento()}`); if (tudo(p).includes(S.carta.id)) ok(false, `${onde}: id da carta na tela`); }
      if (p.texto().length < 25) ok(false, `${onde}: tela em branco no assento ${p.w.PERFIL.assento()}: "${p.texto()}"`);
      if (desconhece(p)) { conta.avisos++; if (!avisado(p) && !p.d.querySelector('#palco:not([hidden])')) ok(false, `${onde}: carta que a página não tem, e sem o aviso: ${p.texto().slice(0, 160)}`); } else if (AVISO.test(p.texto())) ok(false, onde + ': aviso sem motivo');
      if (p.erros.length) ok(false, `${onde}: erro de script ${p.erros.splice(0).join('|').slice(0, 300)}`);
    }
  }
  async function joga(c, n, onde, aoAvisar) {
    for (let k = 0; k < n; k++) {
      const S = c.map(est).filter(Boolean).sort((a, b) => b.v - a.v)[0]; if (S.fase === 'fim') return;
      const ag = M.quemAge(S).filter(i => S.eq[i].tipo === 'gente'); const andou = () => c.every(p => est(p) && est(p).v > S.v);
      olha(c, onde);
      if (!ag.length || (S.fase === 'numero' && S.eq[S.vez].tipo === 'maquina')) { if (!await espera(andou, 9000, `${onde}: a máquina não jogou em ${S.fase}`)) return; continue; }
      const i = S.fase === 'numero' ? S.vez : ag[0]; let p = c[i];
      await espera(() => est(p).v >= S.v, 4000, `${onde}: quem joga não recebeu a mesa`); await p.anda(650); await solta(p); await espera(() => !p.w.PERFIL.papel().voltando, 6000, onde + ': ficou preso em Voltando para a partida');      // com a máquina do teste cheia, o relógio do celular pula e ele escuta de novo
      if (est(p).v !== S.v) continue;
      if (desconhece(p)) { ok(avisado(p), onde + ': é a vez dele, sem a carta e sem o botão de recarregar'); if (!aoAvisar) return 'parou'; p = c[i] = await aoAvisar(p, i); continue; }
      const u = S.carta ? S.carta.abertas.length : 0;
      if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { await p.toca('[data-a=ver-andar]'); await p.toca('[data-a=seguir]'); }
      else if (S.fase === 'palpite' && u > 3) { p.escreve('#palpite', u > 5 ? ctx[S.carta.id].r : 'xyz qwe'); p.dedo('form.palpite button[type=submit]'); }
      else p.dedo({ sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', palpite: '[data-a=passar]', palpiteFicha: '[data-a=passar]', julga: '[data-a=julgar][data-x="0"]', bonusJulga: '[data-a=julgar][data-x="0"]', bonusNumero: u ? '[data-a=desistir]' : '.fruta[data-a=numero]' }[S.fase]);
      conta.lances++;
      if (!await espera(andou, 6000, () => `${onde}: a jogada em ${S.fase} não chegou a todos: ${c.map(q => est(q) && est(q).v)}`)) return;
    }
    await espera(() => c.every(p => igual(est(p), est(c[0]))), 4000, onde + ': mesas diferentes'); olha(c, onde);
  }
  const memoria = p => ({ guardado: p.guardado(), sessao: p.sessao(), url: p.w.location.href });
  const volta = async (p, pasta) => { const q = await p.recarrega({ pasta }); if (q.tela() !== 'jogo' && q.tem('[data-a=volta-rede]')) await q.toca('[data-a=volta-rede]'); return q; };
  const jaViu = lista => ({ guardado: { 'perfil-virada/vistas': JSON.stringify(lista) } });

  { // 1. quem criou está na antiga, convidado na nova: tudo igual, e a mesa passa de mão
    const a = await cria(V, 'Ana'); const cod = a.sala().cod; const c = [a, await entra(N, cod, 'Beto'), await entra(V, cod, 'Caio')];
    await espera(() => gente(a) === 3, 5000, 'sala antiga: não entraram'); await a.toca('[data-a=comeca-rede]'); await espera(() => c.every(est), 5000, 'sala antiga: não começou');
    const baralho = est(a).monte; await joga(c, 45, '1 dono na antiga'); ok(est(c[1]).monte.every(id => velhas.has(id)) && conta.avisos === 0, '1: apareceu carta nova ou aviso');
    const m = memoria(c[0]); const g = est(c[0]); c[0].fecha(); await espera(() => c[1].w.PERFIL.papel().guarda, 6000, '1: a nova não segurou a mesa');
    c[0] = await novo(N, '', m); await espera(() => est(c[0]) && c[0].w.PERFIL.papel().guarda && est(c[0]).v >= g.v, 8000, '1: o dono recarregou para a nova e a mesa não voltou');
    ok(igual(est(c[0]).pos, est(c[1]).pos) && c[0].w.PERFIL.assento() === 0, '1: placar ou lugar mudou'); await joga(c, 30, '1 dono passou para a nova no meio'); ok(igual(est(c[0]).monte, baralho), '1: o baralho da partida em andamento mudou');
    c[2] = await volta(c[2], N); await espera(() => c[2].w.PERFIL.assento() === 2 && igual(est(c[2]), est(c[0])), 8000, '1: convidado recarregou e não voltou ao lugar'); await joga(c, 15, '1 todos na nova'); c.forEach(p => p.fecha());
    console.log('b1) dono na antiga, convidado na nova: ok', JSON.stringify(conta));
  }
  for (const quem of ['convidado', 'mediador']) { // 2. quem criou está na nova; o celular antigo recebe carta que não tem
    conta.avisos = 0; const a = await cria(N, 'Ana', jaViu([...velhas])); const cod = a.sala().cod; const c = [a, await entra(V, cod, 'Beto'), await entra(N, cod, 'Caio')];
    await espera(() => gente(a) === 3, 5000, 'sala nova: não entraram'); await a.toca('[data-a=comeca-rede]'); await espera(() => c.every(est), 5000, 'sala nova: não começou');
    ok(est(a).monte.slice(0, 40).filter(id => novas.has(id)).length >= 28, '2: o teste queria cartas novas na frente');
    let recargas = 0; await joga(c, quem === 'convidado' ? 50 : 14, '2 dono na nova, um celular antigo', async (p, i) => {
      recargas++; const S = est(p); ok(!p.w.PERFIL.papel().guarda, '2: a antiga pegou a mesa');
      const q = await volta(p, N); await espera(() => q.w.PERFIL.assento() === i && est(q) && est(q).v >= S.v && igual(est(q).carta, est(c[0]).carta), 8000, '2: recarregou e não voltou ao lugar com a carta'); ok(!AVISO.test(q.texto()), '2: depois de recarregar, ainda avisa'); return q; });
    ok(conta.avisos > 0 && recargas === 1, `2: avisos ${conta.avisos}, recargas ${recargas}`);
    c.forEach(p => p.fecha()); console.log('b2) dono na nova, celular antigo:', JSON.stringify(conta), 'recargas', recargas); if (quem === 'convidado') continue;
  }
  { // 3. o dono sai com carta nova na mesa e só fica o celular antigo: ele não pega a mesa; com outro da nova ali, é esse que pega
    const a = await cria(N, 'Ana', jaViu([...velhas])); const cod = a.sala().cod; const v = await entra(V, cod, 'Beto'); await espera(() => gente(a) === 2, 5000, '3: não entrou');
    await a.toca('[data-a=comeca-rede]'); await espera(() => est(a) && est(v), 5000, '3: não começou'); const m = memoria(a); const g = est(a); a.fecha(); await dorme(25000 / F);
    ok(!v.w.PERFIL.papel().guarda && !v.erros.length && v.texto().length > 25, '3: a antiga pegou a mesa ou quebrou ' + v.erros); const b = await novo(N, '', m);
    await espera(() => b.w.PERFIL.papel().guarda && igual(est(b), g), 9000, '3: o dono voltou e a mesa não é a mesma'); olha([b, v], '3'); [b, v].forEach(p => p.fecha()); console.log('b3) só o celular antigo na sala: a mesa esperou o dono');
  }
  { // 4. o dono volta pela página antiga (aba esquecida ou guardada) numa partida da nova: o que acontece em cada caso
    for (const carta of ['conhecida', 'nova']) {
      const a = await cria(N, 'Ana', jaViu(carta === 'nova' ? [...velhas] : [...novas])); const cod = a.sala().cod; const b = await entra(N, cod, 'Beto'); await espera(() => gente(a) === 2, 5000, '4: não entrou');
      await a.toca('[data-a=comeca-rede]'); let c = [a, b]; await espera(() => c.every(est), 5000, '4: não começou'); await joga(c, 4, '4 antes'); const g = est(b);
      c[0] = await volta(c[0], V); await dorme(30000 / F); const x = c[0];
      notas.push(`dono volta pela antiga com carta ${carta}: tela ${x.tela()}, sala guardada ${!!x.w.localStorage.getItem('perfil-virada/rede') && x.w.localStorage.getItem('perfil-virada/rede') !== 'null'}, mesa com ${x.w.PERFIL.papel().guarda ? 'o dono' : b.w.PERFIL.papel().guarda ? 'o convidado' : 'ninguém'}, aviso ${AVISO.test(x.texto())}, erros ${x.erros.length} ${x.erros.join('|').slice(0, 120)}; convidado em ${est(b).fase}, v${g.v}>${est(b).v}: ${b.texto().slice(0, 90)}`); x.erros.length = 0;
      ok(igual(est(b).pos, g.pos) && b.texto().length > 25 && !b.erros.length, '4: o convidado perdeu a mesa ' + b.erros);
      const y = await volta(x, N); if (y.tela() !== 'jogo') { if (y.tem('[data-a=entra]')) await y.toca('[data-a=entra]').catch(() => {}); }
      const voltou = await espera(() => est(y) && y.w.PERFIL.assento() === 0 && igual(est(y).pos, est(b).pos), 9000);
      notas.push(`   depois recarrega para a nova: tela ${y.tela()}, ${voltou ? 'volta ao lugar' : 'não volta sozinho: ' + y.texto().slice(0, 120)}`); [y, b].forEach(p => p.fecha());
    }
  }
  ok(maior < 90000, 'mensagem grande demais ' + maior); ok(!comResposta, 'texto de carta pela rede ' + comResposta);
  console.log('b) maior mensagem da rede', maior, 'bytes; mensagens com texto de carta', comResposta, JSON.stringify(conta)); notas.forEach(x => console.log('  ', x));
}
(async () => {
  const p = await abre({ saida: 'unico', pasta: V }), q = await abre({ saida: 'unico', pasta: N }); velhas = new Set(ids(p)); novas = new Set(ids(q).filter(id => !velhas.has(id))); ctx = Object.fromEntries(q.w.CARTAS.map(c => [c.id, JSON.parse(JSON.stringify(c))]));
  ok(p.w.CARTAS.every(c => { const x = q.w.CARTAS.find(y => y.id === c.id); return x && igual([c.cat, c.r, c.d, c.v], [x.cat, x.r, x.d, x.v]); }), 'uma carta antiga mudou de texto ou de ordem de dicas: a partida guardada mostraria outra dica'); ok(novas.size > 0, 'as duas páginas têm as mesmas cartas'); p.fecha(); q.fecha();
  console.log(`${velhas.size} cartas na antiga, ${novas.size} só na nova`);
  const so = process.env.SO || 'ab'; if (so.includes('a')) await guardadas(); if (so.includes('b')) await salas();
  console.log(`${casos} conferências; ${falhas.length ? 'FALHAS ' + falhas.length : 'BARALHO NOVO OK'}`); process.exit(falhas.length ? 1 : 0);
})().catch(e => { console.log('QUEBROU', e); process.exit(2); });
