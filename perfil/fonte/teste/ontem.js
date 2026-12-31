// Cada falha do relatório de ontem (pato/fonte/conferencia/teste-independente.md) e as armadilhas da página, uma por uma.
// Formato: como estava antes, o toque, como ficou depois.
const path = require('path');
const fs = require('fs');
const { abre } = require('./arnes.js');
const M = require('../src/motor.js');
const DIST = process.argv.includes('--dist');
const RAIZ = process.env.RAIZ_TESTE || path.join(__dirname, DIST ? '../dist' : 'saida');   // RAIZ_TESTE: outra montagem, para ver um teste falhar na versão antiga
const falhas = [];
let feitos = 0;
async function caso(nome, f) {
  const antes = falhas.length;
  const paginas = [];
  const abrir = async (o = {}) => { const p = await abre({ pasta: path.join(RAIZ, o.saida || 'artefato'), ...o }); paginas.push(p); return p; };
  try { await f((c, m) => { if (!c) falhas.push(nome + ': ' + m); }, abrir); } catch (e) { falhas.push(nome + ': ' + e.stack.slice(0, 400)); }
  for (const p of paginas) { try { if (p.erros.length) falhas.push(nome + ': erro na página: ' + p.erros.join(' | ').slice(0, 300)); p.fecha(); } catch { /* já fechada */ } }
  feitos++;
  console.log((falhas.length === antes ? 'passou  ' : 'FALHOU  ') + nome);
}
const comecaMesa = async (p, n = 4) => {
  await p.toca('[data-a=ir][data-x=mesa]');
  while (+p.um('.passo b').textContent.split(' ')[0] < n) await p.toca('[data-a=mais]');
  while (+p.um('.passo b').textContent.split(' ')[0] > n) await p.toca('[data-a=menos]');
  await p.toca('[data-a=tam][data-x=curta]');
  await p.toca('[data-a=comeca-mesa]');
};
const comecaSolo = async p => { await p.toca('[data-a=ir][data-x=solo]'); await p.toca('[data-a=tam][data-x=curta]'); await p.toca('[data-a=comeca-solo]'); };
const ate = async (p, faz, cond, max = 900) => { for (let k = 0; k < max; k++) { const S = p.estado(); if (cond(S)) return S; await faz(S); } throw new Error('não chegou na situação do teste'); };
const vizinho = async (p, S, certo = false) => {               // joga uma rodada qualquer no celular único
  const a = { sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', palpite: `[data-a=julgar][data-x="${certo ? 1 : 0}"]`, palpiteFicha: '[data-a=julgar][data-x="0"]', bonusNumero: S.carta && S.carta.abertas.length ? '[data-a=julgar][data-x="0"]' : '.fruta[data-a=numero]' }[S.fase];
  if (a) { await p.toca(a); return; }
  if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { await p.toca('[data-a=ver-andar]'); await p.toca('#palco [data-a=seguir]'); }
};
const batidas = async (p, n, ms) => { for (let k = 0; k < n; k++) { await p.anda(ms); for (const b of p.acha('[data-a],button[type=submit]')) p.dedo(b); } };

(async () => {
  await caso('toque duplo em Acertou não pula a revelação', async (ok, abrir) => {
    for (const [ms, n] of [[60, 2], [90, 5], [160, 6], [300, 4]]) {
      const p = await abrir();
      await comecaMesa(p);
      await ate(p, S => vizinho(p, S), S => S.fase === 'palpite');
      await p.toca('[data-a=julgar][data-x="1"]');
      const v = p.estado().v;
      ok(p.estado().fase === 'fimRodada', 'antes: não chegou à revelação');
      await batidas(p, n, ms);
      ok(p.estado().fase === 'fimRodada' && p.estado().v === v && p.camada().id === 'app', `${n} toques a cada ${ms} ms mudaram a tela`);
      ok(p.tem('.revela h1'), 'a resposta sumiu');
      await p.anda(1600); p.dedo('[data-a=ver-andar]'); await p.anda(30);
      ok(p.camada().id === 'palco', 'depois da espera, o botão não respondeu');
      await batidas(p, 4, 110);
      ok(p.estado().v === v, 'toque repetido em Ver os peões pulou para a rodada seguinte');
    }
  });
  await caso('três toques em Dar o palpite não agem pelo próximo', async (ok, abrir) => {
    const p = await abrir();
    await comecaSolo(p);
    await ate(p, async S => { if (M.quemAge(S).includes(0) && !(S.fase === 'numero' && S.vez)) await vizinhoSolo(p, S); else await p.toca('[data-a=ja]'); }, S => S.fase === 'palpite' && S.vez === 0);
    const S = p.estado();
    await p.anda(700);
    p.escreve('#palpite', 'zzz errado');
    const b = p.um('form.palpite button[type=submit]');
    p.dedo(b); p.dedo(b); p.dedo(b);
    await p.anda(150); for (const x of p.acha('[data-a],button')) p.dedo(x);
    const D = p.estado();
    ok(D.v === S.v + 1, `andou ${D.v - S.v} versões`);
    ok(D.carta.palpites.filter(x => x.q === 0 && x.t === 'zzz errado').length === 1, 'palpite gravado mais de uma vez');
  });
  await caso('três toques na laranja abrem uma dica só', async (ok, abrir) => {
    const p = await abrir();
    await comecaMesa(p, 6);
    await ate(p, S => vizinho(p, S), S => S.fase === 'numero');
    const v = p.estado().v;
    await p.anda(700);
    const f = p.acha('.fruta[data-a=numero]')[4];
    p.dedo(f); p.dedo(f); p.dedo(p.d.querySelector('.fruta[data-a=numero]') || f);
    ok(p.estado().v === v + 1 && p.estado().carta.abertas.length === 1, 'abriu ' + p.estado().carta.abertas.length);
  });
  await caso('na vez da máquina não existe campo nem laranja, e o texto digitado some', async (ok, abrir) => {
    const p = await abrir();
    await comecaSolo(p);
    await ate(p, async S => { if (M.quemAge(S).includes(0) && !(S.fase === 'numero' && S.vez)) await vizinhoSolo(p, S); else await p.toca('[data-a=ja]'); }, S => S.fase === 'palpite' && S.vez === 0);
    await p.anda(700); p.escreve('#palpite', 'texto pela metade');
    await p.toca('[data-a=passar]');
    const S = await ate(p, async S => { await p.anda(300); }, S => S.fase === 'palpite' && S.eq[S.vez].tipo === 'maquina');
    ok(!p.d.querySelector('input,.fruta[data-a=numero],[data-a=passar],form'), 'há controle na vez da máquina');
    ok(!p.d.body.innerHTML.includes('texto pela metade'), 'o texto digitado ficou');
    // nem forjando um formulário na página
    const f = p.d.createElement('form'); f.dataset.f = 'palpite'; f.innerHTML = '<input id="palpite" value="pela máquina"><button type="submit">x</button>';
    p.d.querySelector('#tela').append(f);
    await p.anda(700); f.dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }));
    const b = p.d.createElement('button'); b.dataset.a = 'numero'; b.dataset.x = '3'; p.d.querySelector('#tela').append(b); b.click();
    ok(p.estado().v === S.v, 'formulário forjado jogou pela máquina');
    ok(p.w.PERFIL.assento() === 0, 'assento do aparelho');
  });
  await caso('nomes iguais são recusados', async (ok, abrir) => {
    const p = await abrir();
    await p.toca('[data-a=ir][data-x=mesa]');
    p.escreve('#campo-n0', 'José'); p.escreve('#campo-n2', 'JOSE ');
    await p.toca('[data-a=comeca-mesa]');
    ok(p.tela() === 'mesa' && /Dois participantes com o nome/.test(p.texto()), 'aceitou');
    p.escreve('#campo-n2', 'Pé direito');                      // igual ao sugerido de outro que ficou em branco
    await p.toca('[data-a=comeca-mesa]');
    ok(p.tela() === 'mesa', 'aceitou nome igual ao sugerido');
    p.escreve('#campo-n2', 'Rute'); await p.toca('[data-a=comeca-mesa]');
    ok(p.tela() === 'jogo', 'não começou com nomes diferentes');
  });
  await caso('recarregar na tela final não perde o resultado', async (ok, abrir) => {
    let p = await abrir();
    await comecaMesa(p, 2);
    const S = await ate(p, x => vizinho(p, x, x.carta && x.carta.abertas.length > 6), x => x.fase === 'fim');
    const t = p.texto();
    p = await p.recarrega();
    ok(/Ver o resultado da partida/.test(p.texto()), 'o início não oferece o resultado');
    await p.toca('[data-a=continua]');
    ok(p.texto() === t && p.estado().fase === 'fim' && p.estado().v === S.v, 'o resultado voltou diferente');
    p.fecha();
  });
  await caso('botão voltar do navegador não sai do jogo sem perguntar', async (ok, abrir) => {
    const p = await abrir();
    const volta = async () => { p.w.history.back(); await new Promise(r => setTimeout(r, 30)); await p.anda(50); };
    await p.toca('[data-a=ir][data-x=mesa]'); await volta();
    ok(p.tela() === 'inicio', 'na preparação, voltar não levou ao início: ' + p.tela());
    await comecaMesa(p); await p.toca('[data-a=sortear]');
    const v = p.estado().v;
    await volta();
    ok(p.tela() === 'jogo' && /Sair da partida\?/.test(p.texto()), 'no jogo, voltar não perguntou');
    await volta();
    ok(p.tela() === 'jogo' && !p.tem('.folha'), 'voltar com a pergunta aberta não fechou a pergunta');
    await p.toca('.barra [data-a=palco]'); await volta();
    ok(p.camada().id === 'app' && p.tela() === 'jogo', 'voltar no tabuleiro não voltou ao jogo');
    await p.toca('[data-a=menu]'); await p.toca('.folha [data-a=ir]'); ok(p.tela() === 'regras', 'regras'); await volta();
    ok(p.tela() === 'jogo' && p.estado().v === v, 'voltar das regras não voltou ao jogo');
    await volta(); await p.toca('.folha [data-a=confirma]');
    ok(p.tela() === 'inicio' && /Continuar a partida/.test(p.texto()), 'sair não guardou a partida');
  });
  await caso('começar outra com uma guardada pede confirmação', async (ok, abrir) => {
    const p = await abrir();
    await comecaMesa(p); await p.toca('[data-a=sortear]');
    const s = p.estado().semente;
    await p.toca('[data-a=menu]'); await p.toca('.folha [data-a=sair]'); await p.toca('.folha [data-a=confirma]');
    await p.toca('[data-a=ir][data-x=mesa]'); await p.toca('[data-a=comeca-mesa]');
    ok(/Começar outra partida\?/.test(p.texto()), 'não perguntou');
    await p.toca('.folha [data-a=fecha]'); ok(JSON.parse(p.guardado()['perfil-virada/mesa']).S.semente === s, 'apagou sem confirmar');
    await p.toca('[data-a=comeca-mesa]'); await p.toca('.folha [data-a=confirma]');
    ok(p.tela() === 'jogo' && p.estado().semente !== s, 'confirmar não começou outra');
  });
  await caso('link de sala aberto com o jogo já aberto na mesma aba', async (ok, abrir) => {
    const muda = async (p, h) => { p.w.location.hash = h; await new Promise(r => setTimeout(r, 30)); await p.anda(50); };
    const serv = { antes: w => { w.PERFIL_SERVICOS = []; } };
    const p = await abrir({ saida: 'unico', ...serv });
    await muda(p, '#kxyz');
    ok(p.tela() === 'rede' && p.um('#campo-cod').value === 'KXYZ', 'no início: ' + p.tela());
    await p.toca('[data-a=ir][data-x=inicio]'); await comecaMesa(p); await p.toca('[data-a=sortear]');
    const v = p.estado().v;
    await muda(p, '#ABCD');
    ok(/Abrir a sala ABCD\?/.test(p.texto()) && p.estado().v === v, 'no meio do jogo não perguntou');
    await p.toca('.folha [data-a=confirma]');
    ok(p.tela() === 'rede' && p.um('#campo-cod').value === 'ABCD' && !!p.guardado()['perfil-virada/mesa'], 'não foi para a sala ou perdeu a partida');
    const q = await abrir({ url: 'https://jogo.teste/index.html#ABCD' });
    ok(q.tela() === 'foraDaRede', 'na página sem rede, o link leva a ' + q.tela());
    ok(!q.d.querySelector('a[href]') || /^https:/.test(q.d.querySelector('a[href]').href), 'link ruim');
  });
  await caso('página sem armazenamento funciona', async (ok, abrir) => {
    const p = await abrir({ antes: w => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(w, k, { configurable: true, get() { throw new Error('bloqueado'); } }); } });
    await comecaMesa(p);
    await ate(p, x => vizinho(p, x), x => x.fase === 'palpite');
    ok(p.tela() === 'jogo', 'não jogou');
  });
  await caso('erro de script mostra aviso e Continuar a partida volta para ela', async (ok, abrir) => {
    let p = await abrir();
    await comecaMesa(p); await p.toca('[data-a=sortear]');
    const antes = JSON.stringify(p.estado());
    p.w.dispatchEvent(new p.w.ErrorEvent('error', { message: 'x', error: new Error('teste'), filename: 'jogo.js' }));
    ok(!p.d.querySelector('#pane').hidden && /Continuar a partida/.test(p.texto()), 'sem aviso');
    p.dedo('#pane-ok');
    p = await p.recarrega();
    ok(p.tela() === 'jogo' && JSON.stringify(p.estado()) === antes, 'não voltou direto para a partida: ' + p.tela());
    p.w.dispatchEvent(new p.w.ErrorEvent('error', { message: 'x', error: new Error('de novo'), filename: 'jogo.js' }));
    ok(/Voltar ao início/.test(p.texto()), 'erro repetido não oferece o início');
    p.fecha();
  });
  await caso('tabuleiro quebrado não para o jogo', async (ok, abrir) => {
    const ruins = {
      'criar lança erro': () => ({ criar() { throw new Error('sem WebGL'); } }),
      'anda nunca termina': () => ({ criar: () => ({ posiciona() {}, anda: () => new Promise(() => {}), festa() {}, pausa() {}, redimensiona() {}, destroi() {} }) }),
      'anda rejeita': () => ({ criar: () => ({ posiciona() {}, anda: () => Promise.reject(new Error('x')), festa() { throw new Error('y'); }, pausa() { throw new Error('z'); }, redimensiona() {}, destroi() { throw new Error('w'); } }) }),
      'não existe': () => undefined,
    };
    for (const [nome, faz] of Object.entries(ruins)) {
      const p = await abrir({ antes: w => { Object.defineProperty(w, 'Tabuleiro', { get: () => faz(), set() {} }); } });
      await comecaMesa(p, 2);
      await ate(p, x => vizinho(p, x, true), x => x.rod >= 3 || x.fase === 'fim');
      ok(p.estado().rod >= 3 || p.estado().fase === 'fim', nome);
      await p.toca('.barra [data-a=palco]'); ok(/casa/.test(p.texto()), nome + ': sem posições em texto');
    }
    const p = await abrir();
    await comecaMesa(p, 2); await p.toca('.barra [data-a=palco]');
    p.w.dispatchEvent(new p.w.ErrorEvent('error', { message: 'x', error: new Error('perdeu o contexto'), filename: 'tabuleiro.js' }));
    ok(p.d.querySelector('#pane').hidden && p.tem('.lugares li'), 'erro do tabuleiro derrubou a página');
  });
  await caso('volta do quadro republicado (claude.hot)', async (ok, abrir) => {
    let tira = null;
    const p = await abrir({ antes: w => { w.claude = { hot: { snapshot: f => { tira = f; }, ready: f => f({}) } }; } });
    await comecaMesa(p); await p.toca('[data-a=sortear]');
    const foto = JSON.parse(JSON.stringify(tira()));
    const q = await abrir({ antes: w => { w.claude = { hot: { snapshot() {}, ready: f => w.setTimeout(() => f(foto), 10) } }; } });
    await q.anda(50);
    ok(q.tela() === 'jogo' && JSON.stringify(q.estado()) === JSON.stringify(p.estado()), 'não recuperou');
  });
  await caso('categorias: sobra ao menos uma e ao menos 15 cartas', async (ok, abrir) => {
    const p = await abrir();
    await p.toca('[data-a=ir][data-x=mesa]');
    for (const c of ['pessoa', 'lugar', 'coisa', 'digital', 'ano']) await p.toca(`[data-a=cat][data-x=${c}]`);
    ok(p.acha('.cat[aria-pressed=true]').length === 1, 'ficou sem categoria');
    const n = p.w.CARTAS.filter(c => c.cat === 'ano').length;
    ok(p.um('[data-a=comeca-mesa]').disabled === (n < 15), `com ${n} cartas de ano, o botão está ${p.um('[data-a=comeca-mesa]').disabled ? 'desligado' : 'ligado'}`);
    if (n < 15) ok(/Faltam cartas/.test(p.texto()), 'sem explicar');
    await p.toca('[data-a=cat][data-x=lugar]'); await p.toca('[data-a=virada]'); await p.toca('[data-a=comeca-mesa]');
    const S = p.estado(); const c = id => p.w.CARTAS.find(x => x.id === id);
    ok(S.monte.every(id => ['ano', 'lugar'].includes(c(id).cat) && !c(id).v), 'entrou carta desligada');
  });
  await caso('cartas da virada saem cerca de 1 a cada 4, e as já vistas vão para o fim', async (ok, abrir) => {
    const p = await abrir();
    await comecaMesa(p);
    const c = id => p.w.CARTAS.find(x => x.id === id);
    const m = p.estado().monte;
    const tot = m.filter(id => c(id).v).length;
    const ate40 = m.slice(0, Math.min(40, tot * 4)).filter(id => c(id).v).length;
    ok(ate40 >= Math.min(40, tot * 4) / 4 - 1 && ate40 <= Math.min(40, tot * 4) / 4 + 1, `${ate40} da virada no começo do monte`);
    await p.toca('[data-a=sortear]');
    const vista = p.estado().carta.id;
    await p.toca('[data-a=menu]'); await p.toca('.folha [data-a=sair]'); await p.toca('.folha [data-a=confirma]');
    await p.toca('[data-a=ir][data-x=mesa]'); await p.toca('[data-a=comeca-mesa]'); await p.toca('.folha [data-a=confirma]');
    ok(p.estado().monte.at(-1) === vista, 'a carta já vista não foi para o fim');
  });
  await caso('teclado: segurar a resposta com Enter, Esc fecha, foco preso no diálogo', async (ok, abrir) => {
    const p = await abrir();
    await comecaMesa(p); await p.toca('[data-a=sortear]'); await p.anda(700);
    const c = p.w.CARTAS.find(x => x.id === p.estado().carta.id);
    p.um('[data-segura]').dispatchEvent(new p.w.MouseEvent('click', { bubbles: true, detail: 0 }));
    ok(p.um('[data-segura]').textContent.includes(c.r), 'Enter não mostrou');
    await p.toca('[data-a=menu]');
    ok(p.d.activeElement.closest('.folha'), 'o foco não entrou no menu');
    p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await p.anda(20);
    ok(!p.tem('.folha'), 'Esc não fechou');
  });
  await caso('som desligado por padrão, liga e desliga sem erro', async (ok, abrir) => {
    const p = await abrir();
    ok(/Som desligado/.test(p.texto()), 'padrão');
    await p.toca('[data-a=som]'); ok(/Som ligado/.test(p.texto()), 'ligar');
    await comecaMesa(p); await p.toca('[data-a=sortear]'); await p.toca('.fruta[data-a=numero]');
  });
  // situações raras: o motor joga até elas aparecerem, a partida entra pelo armazenamento, e a tela é conferida
  const R = require('../src/robo.js');
  const cartas = JSON.parse(fs.readFileSync(path.join(__dirname, '../cartas', DIST ? 'todas.json' : 'exemplo.json'), 'utf8'));
  const ctx = { cartas: Object.fromEntries(cartas.map(c => [c.id, c])) };
  const procura = quer => {
    for (let g = 0; g < 4000; g++) {
      const rnd = M.sorteador('rara' + g);
      let S = M.nova({ eq: ['Ana', 'Garça', 'Lontra'].map((nome, i) => ({ nome, cor: '#fff', tipo: i ? 'maquina' : 'gente' })), tamanho: 'curta', semente: 'r' + g, nivel: 0 }, ctx);
      for (let k = 0; k < 600 && S.fase !== 'fim'; k++) {
        const j = R.pensa(S, ctx) || (() => { const livre = S.carta ? [...Array(20)].map((_, i) => i + 1).filter(n => !S.carta.abertas.includes(n)) : [0]; const t = M.ACOES.find(x => M.donos(S, x).includes(0) && x !== 'ficha' && x !== 'palpite'); return { quem: 0, acao: { t, v: S.v, n: livre[Math.floor(rnd() * livre.length)], alvo: 1 + Math.floor(rnd() * 2), certo: false } }; })();
        S = M.aplica(S, j.quem, j.acao, S.eq[j.quem].tipo, ctx);
        if (quer(S)) return S;
      }
    }
    throw new Error('não achei a situação');
  };
  const entraCom = async (abrir, S) => { const p = await abrir({ guardado: { 'perfil-virada/solo': JSON.stringify({ S, op: null, pilha: [], quando: 1 }) } }); await p.toca('[data-a=continua]'); return p; };
  await caso('máquina erra o bônus com a pessoa na mediação', async (ok, abrir) => {
    const S = procura(x => x.fase === 'bonusJulga' && x.med === 0);
    const p = await entraCom(abrir, S);
    ok(JSON.stringify(p.estado()) === JSON.stringify(S), 'a mesa guardada voltou diferente');
    ok(p.texto().includes(S.palpite.texto) && p.texto().includes(ctx.cartas[S.carta.id].r), 'sem palpite ou resposta na tela');
    await p.toca('[data-a=julgar][data-x="0"]');
    ok(p.estado().fase === 'fimBonus' && /errado/.test(p.texto()) && !p.estado().res.certo, 'julgar o bônus');
    await p.toca('[data-a=ver-andar]'); await p.toca('#palco [data-a=seguir]');
    ok(p.estado().fase === 'sorteio' && p.estado().rod === S.rod + 1, 'não seguiu depois do bônus');
  });
  await caso('máquina no bônus e a pessoa só vendo', async (ok, abrir) => {
    const p = await entraCom(abrir, procura(x => x.fase === 'bonusNumero' && x.bonus.de !== 0 && x.med !== 0 && x.carta.abertas.length === 1));
    ok(!p.d.querySelector('.fruta[data-a=numero],form,[data-a=desistir]') && /Bônus de/.test(p.texto()), 'há controle no bônus de outro');
    const v = p.estado().v; await p.anda(9000); ok(p.estado().v > v, 'a máquina parou no bônus');
  });
  await caso('chegada por instrução encerra na hora e conta como foi', async (ok, abrir) => {
    const S = procura(x => x.fase === 'fim' && x.res.tipo === 'instrucao');
    const p = await abrir({ guardado: { 'perfil-virada/solo': JSON.stringify({ S, op: null, pilha: [], quando: 1 }) } });
    await p.toca('[data-a=continua]');
    ok(/A chegada veio numa instrução/.test(p.texto()) && p.texto().includes(ctx.cartas[S.res.id].r) && p.texto().includes(S.eq[S.fim.quem].nome), p.texto().slice(0, 200));
    ok(S.pos[S.fim.quem] === S.casas, 'posição');
  });
  await caso('ficha azul na mão: dá tempo de usar antes da máquina', async (ok, abrir) => {
    const S = procura(x => x.fase === 'numero' && x.eq[x.vez].tipo === 'maquina' && M.donosDeFicha(x).includes(0) && !(R.pensa(x, ctx).acao.t === 'ficha'));
    const p = await entraCom(abrir, S);
    await p.anda(4000);
    ok(p.estado().v === S.v, 'a máquina jogou antes de 4 s');
    await p.toca('[data-a=ficha]');
    ok(p.estado().fase === 'palpiteFicha' && p.estado().fichas[0] === S.fichas[0] - 1 && p.tem('#palpite'), 'a ficha não abriu o palpite');
    p.escreve('#palpite', ctx.cartas[S.carta.id].r); await p.toca('form.palpite button[type=submit]');
    const D = p.estado();
    ok(D.fase === 'fimRodada' && D.res.quem === 0 && D.res.ficha && D.res.ganho[0] === 20 - S.carta.abertas.length && D.res.ganho[S.med] === S.carta.abertas.length, 'pontos com a ficha azul');
  });
  /* ---------- achados de quem atacou o jogo (ataque/tela, ataque/vez, ataque/pontos) ---------- */
  await caso('nome sugerido não é resposta de carta nenhuma, e o de equipe nem aparece em dica', async (ok, abrir) => {
    const p = await abrir();
    await p.toca('[data-a=ir][data-x=mesa]'); for (let k = 0; k < 6; k++) await p.toca('[data-a=mais]').catch(() => {});
    const equipes = p.acha('.nomes input').map(e => e.placeholder);
    const nomes = equipes.concat(p.w.Robo.NOMES);
    ok(equipes.length === M.MAX_PARTICIPANTES && p.w.Robo.NOMES.length >= M.MAX_PARTICIPANTES && new Set(nomes.map(M.normaliza)).size === nomes.length, 'nomes: ' + nomes);
    const verdade = JSON.parse(fs.readFileSync(path.join(__dirname, '../cartas/todas.json'), 'utf8'));
    const cx = { cartas: Object.fromEntries(verdade.map(c => [c.id, c])) };
    for (const n of nomes) for (const c of verdade) {
      ok(!M.confere(n, c, cx), `${n} vale como resposta de ${c.id}`);
      if (equipes.includes(n)) ok(!c.d.some(([d]) => (' ' + M.normaliza(d) + ' ').includes(' ' + M.normaliza(n) + ' ')), `${n} aparece em dica de ${c.id}`);
    }
  });
  await caso('sem lugar para guardar, Sair não perde a partida enquanto a página está aberta', async (ok, abrir) => {
    for (const tipo of ['proibido', 'cheio no meio']) {
      const p = await abrir({ antes: w => { if (tipo === 'proibido') Object.defineProperty(w, 'localStorage', { configurable: true, get() { throw new Error('bloqueado'); } }); } });
      await comecaMesa(p); await p.toca('[data-a=sortear]');
      if (tipo !== 'proibido') p.w.Storage.prototype.setItem = () => { throw new Error('cheio'); };
      for (let k = 0; k < 5; k++) await vizinho(p, p.estado());
      const antes = JSON.stringify(p.estado());
      await p.toca('[data-a=menu]'); await p.toca('.folha [data-a=sair]');
      ok(/não guarda a partida/.test(p.texto()), tipo + ': promete guardar: ' + p.texto().slice(0, 120));
      await p.toca('.folha [data-a=confirma]');
      ok(p.tem('[data-a=continua]'), tipo + ': sem Continuar a partida'); if (!p.tem('[data-a=continua]')) continue;
      await p.toca('[data-a=continua]'); ok(JSON.stringify(p.estado()) === antes, tipo + ': voltou para outra jogada');
    }
  });
  await caso('erro de script que não é do jogo não cobre a tela', async (ok, abrir) => {
    const p = await abrir(); await comecaMesa(p);
    const erro = (message, filename, lineno, error) => p.w.dispatchEvent(new p.w.ErrorEvent('error', { message, filename, lineno, error }));
    erro("ReferenceError: Can't find variable: _AutofillCallbackHandler", '', 1); erro('Script error.', '', 0); erro('x', p.w.location.href, 1); erro('x', 'https://outro.site/extensao.js', 80);
    ok(p.d.querySelector('#pane').hidden, 'cobriu a tela');
    erro('x', p.w.location.href, 4000); ok(!p.d.querySelector('#pane').hidden, 'erro do jogo na montagem de um arquivo só ficou sem aviso');
  });
  await caso('erro do jogo sem lugar para guardar: o aviso não joga a partida fora', async (ok, abrir) => {
    const p = await abrir({ antes: w => { Object.defineProperty(w, 'localStorage', { configurable: true, get() { throw new Error('bloqueado'); } }); } });
    await comecaMesa(p); await p.toca('[data-a=sortear]'); const antes = JSON.stringify(p.estado());
    p.w.dispatchEvent(new p.w.ErrorEvent('error', { message: 'x', filename: 'jogo.js' }));
    ok(/não guarda a partida/.test(p.texto()), 'promete o que não faz'); p.dedo('#pane-ok');
    ok(p.d.querySelector('#pane').hidden && JSON.stringify(p.estado()) === antes, 'não seguiu de onde parou');
  });
  await caso('segurar a resposta logo que a tela abre mostra; trocar de aplicativo cobre a que ficou aberta', async (ok, abrir) => {
    const p = await abrir(); await comecaMesa(p); await p.toca('[data-a=sortear]');
    const r = p.w.CARTAS.find(x => x.id === p.estado().carta.id).r; const b = p.um('[data-segura]');
    b.dispatchEvent(new p.w.MouseEvent('pointerdown', { bubbles: true })); await p.anda(1500);
    ok(b.textContent.includes(r), 'segurou e não apareceu'); b.dispatchEvent(new p.w.MouseEvent('pointerup', { bubbles: true })); ok(!b.textContent.includes(r), 'soltou e continuou');
    await p.toca('[data-a=olho]'); ok(p.tem('.resposta.aberta'), 'Mostrar não abriu');
    Object.defineProperty(p.d, 'hidden', { configurable: true, get: () => true }); p.d.dispatchEvent(new p.w.Event('visibilitychange'));
    ok(!p.tem('.resposta.aberta') && !p.texto().includes('Esconder'), 'continuou aberta com a tela apagada');
  });
  await caso('teclado: OK no nome fecha o teclado; palpite comprido sai; texto pela metade sobrevive a Como jogar', async (ok, abrir) => {
    const p = await abrir(); await p.toca('[data-a=ir][data-x=mesa]'); const e = p.um('#campo-n0'); e.focus();
    e.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); ok(p.d.activeElement !== e, 'o campo ficou com o teclado');
    const q = await abrir(); await comecaSolo(q); ok(q.estado().eq[0].nome === 'Pé Quente', 'sem nome escrito: ' + q.estado().eq[0].nome);
    await ate(q, async S => { if (q.tem('[data-a=ja]')) await q.toca('[data-a=ja]'); else await vizinhoSolo(q, S); }, () => q.tem('#palpite'));
    q.escreve('#palpite', 'meio palpite'); await q.toca('[data-a=menu]'); await q.toca('.folha [data-x=regras]'); await q.toca('[data-a=fecha-regras]'); ok(q.um('#palpite').value === 'meio palpite', 'o texto sumiu');
    await q.toca('[data-a=palco]'); ok(q.d.activeElement.id === 'palco-baixo', 'com o tabuleiro aberto, o foco ficou em ' + q.d.activeElement.id); await q.toca('#palco-baixo [data-a=fecha-palco]');
    const v = q.estado().v; q.escreve('#palpite', '🎉'.repeat(31)); await q.toca('form.palpite [type=submit]'); ok(q.estado().v !== v, 'palpite de 31 emojis não saiu nem avisou'); ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(q.texto()), 'emoji partido ao meio');
  });
  await caso('dois na última casa: quem venceu vem primeiro no tabuleiro; números da noite', async (ok, abrir) => {
    let S = null;
    for (let g = 0; g < 400 && !S; g++) {                      // só máquinas, até os dois chegarem juntos com quem venceu num assento maior
      let E = M.nova({ eq: ['Ana', 'Beto', 'Caio'].map(nome => ({ nome, cor: '#fff', tipo: 'maquina' })), tamanho: 'curta', semente: 'dois' + g, nivel: 1 }, ctx);
      for (let k = 0; k < 900 && E.fase !== 'fim'; k++) { const j = R.pensa(E, ctx); E = M.aplica(E, j.quem, j.acao, 'maquina', ctx); }
      if (E.fase === 'fim' && E.pos.some((x, i) => x === E.casas && i < E.fim.quem)) S = E;
    }
    ok(S, 'não achei a situação'); S.eq = S.eq.map((e, i) => ({ ...e, tipo: i ? 'maquina' : 'gente' }));
    const p = await abrir({ guardado: { 'perfil-virada/solo': JSON.stringify({ S, op: { tamanho: 'curta', cats: M.CATEGORIAS, virada: true, nivel: 1 }, pilha: [], quando: 1 }) } });
    await p.toca('[data-a=continua]'); ok(!/ 1,0 números| com [\d.,]+ casas?\./.test(p.texto().split('Números da noite')[1]), 'números da noite: ' + p.texto().split('Números da noite')[1]);
    await p.toca('.barra [data-a=palco]'); ok(p.acha('.lugares li')[0].textContent.includes(S.eq[S.fim.quem].nome), 'primeiro da lista: ' + p.acha('.lugares li')[0].textContent);
  });
  await caso('medidas e letras: o que só se vê no iPhone fica travado no código', async ok => {
    const css = fs.readFileSync(path.join(RAIZ, 'artefato/estilo.css'), 'utf8'), html = fs.readFileSync(path.join(RAIZ, 'artefato/index.html'), 'utf8');
    ok(/#palco \{[^}]*overflow-y: auto/.test(css), 'tabuleiro sem rolagem: deitado, o botão sai da tela');
    ok(!/\(max-height: [67]\d\dpx\)/.test(css), 'medida que muda quando as barras do Safari encolhem');
    ok(/\.veu \{[^}]*cursor: pointer/.test(css), 'tocar fora do menu não chega no iPhone');
    ok(/\.final \{[^}]*margin-top: \d+px/.test(css), 'o desenho do fim cobre os botões de cima');
    ok(!/<link rel="stylesheet" href="https:/.test(html), 'letra de fora segurando a tela branca');
  });
  await caso('a página do claude.ai não tenta conexão nenhuma', async ok => {
    const art = path.join(RAIZ, 'artefato');
    const arqs = fs.readdirSync(art);
    ok(!arqs.some(f => /mqtt/.test(f)), 'mqtt foi junto');
    const html = fs.readFileSync(path.join(art, 'index.html'), 'utf8');
    ok(/"rede": false/.test(html), 'rede ligada');
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) ok(/^(data:|https:\/\/fonts\.(googleapis|gstatic)\.com|[a-z.]+\.(js|css)$)/.test(m[1]), 'endereço ' + m[1].slice(0, 60));
    for (const f of arqs.filter(x => /\.js$/.test(x) && x !== 'three.min.js')) ok(!/\b(alert|confirm|prompt)\(|window\.open|\bfetch\(|XMLHttpRequest|serviceWorker/.test(fs.readFileSync(path.join(art, f), 'utf8')), 'chamada proibida em ' + f);
    ok(html.startsWith('<!DOCTYPE html>') && /<title>Perfil do Lago<\/title>\n<meta name="claude:search" content="[^"]{80,599}">/.test(html), 'título e descrição de busca');
    ok(!/tst-/.test(fs.readFileSync(path.join(RAIZ, 'unico/index.html'), 'utf8')) || !DIST, 'carta falsa no jogo final');
  });
  console.log(`${feitos} casos`);
  for (const f of falhas) console.log('FALHA', f);
  console.log(falhas.length ? 'FALHAS ' + falhas.length : 'ONTEM OK');
  process.exit(falhas.length ? 1 : 0);
})();
async function vizinhoSolo(p, S) {
  const a = { sorteio: '[data-a=sortear]', numero: '.fruta[data-a=numero]', escolha: '[data-a=escolher]', perdeu: '[data-a=ok]', palpite: '[data-a=passar]', palpiteFicha: '[data-a=passar]', julga: '[data-a=julgar][data-x="0"]', bonusJulga: '[data-a=julgar][data-x="0"]', bonusNumero: '[data-a=desistir]' }[S.fase];
  if (a) await p.toca(a); else { await p.toca('[data-a=ver-andar]'); await p.toca('#palco [data-a=seguir]'); }
}
