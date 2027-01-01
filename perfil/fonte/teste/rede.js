// Partidas inteiras com cada participante num celular simulado, ligados por um serviço de mensagens local (aedes).
// Confere que todos veem a mesma mesa, que só quem está na vez tem botão, e aguenta queda, recarga, impostor e quem criou a sala saindo.
// uso: node teste/rede.js [partidas] [semente] [--dist]      a 1ª partida é com 10 celulares; a 2ª, 3 celulares e 7 máquinas
const path = require('path');
const http = require('http');
const { abre, dorme, NM } = require('./arnes.js');
const M = require('../src/motor.js');
const { WebSocketServer, createWebSocketStream } = require(path.join(NM, 'ws'));
const mqtt = require(path.join(NM, 'mqtt'));
const N = +process.argv[2] || 2;
const PLANOS = [[10, 0], [3, 7], [9, 0], [5, 1], [2, 0], [6, 3], [8, 2], [4, 1], [7, 1], [3, 1]];      // [celulares, máquinas]
const SEM = process.argv[3] || '1';
const pasta = process.argv.includes('--dist') ? path.join(__dirname, '../dist/unico') : path.join(__dirname, 'saida/unico');
const F = +process.env.F || 5;                                                   // o relógio dos celulares anda 5 vezes mais depressa
const falhas = [];
const falha = m => { falhas.push(m); if (falhas.length < 25) console.log('FALHA', m); };
const conta = { partidas: 0, rodadas: 0, jogadas: 0, recargasConvidado: 0, recargasDono: 0, quedas: 0, assumiu: 0, voltou: 0, forjadas: 0, simultaneos: 0, duplos: 0, saidasDono: 0, recusadas: 0, mesas: '' };
const CONTROLES = '[data-a=numero],[data-a=escolher],[data-a=ok],[data-a=passar],[data-a=desistir],[data-a=julgar],[data-a=seguir],[data-a=sortear],#palpite,form.palpite';
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function espera(f, ms, msg) {
  ms *= Math.max(1, 5 / F);                                     // relógio mais lento, espera mais longa
  const fim = Date.now() + ms;
  while (Date.now() < fim) { try { if (f()) return true; } catch { /* ainda não */ } await dorme(15); }
  falha(msg);
  return false;
}

(async () => {
  const { Aedes } = await import(path.join(NM, 'aedes', require(path.join(NM, 'aedes', 'package.json')).main || 'aedes.js'));
  const broker = Aedes.createBroker ? await Aedes.createBroker() : new Aedes();
  const servidor = http.createServer();
  new WebSocketServer({ server: servidor }).on('connection', s => broker.handle(createWebSocketStream(s)));
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
  const URLB = `ws://127.0.0.1:${servidor.address().port}`;
  const t0 = Date.now();
  // o jsdom não tem Worker: só no teste, a biblioteca usa o relógio comum em vez do relógio dela em segundo plano
  const prepara = w => {
    w.PERFIL_SERVICOS = [URLB];
    let real;
    Object.defineProperty(w, 'mqtt', { configurable: true, set(v) { real = { ...v, connect: (u, o) => v.connect(u, { ...o, timerVariant: 'native' }) }; }, get: () => real });
  };
  const novo = (hash = '', mais = {}) => abre({ saida: 'unico', pasta, relogio: null, escala: F, url: 'https://jogo.teste/index.html' + (hash ? '#' + hash : ''), antes: prepara, ...mais });

  for (let g = 0; g < N; g++) {
    const rnd = M.sorteador('rede' + SEM + g);
    const [ng, nm] = PLANOS[(g + +SEM - 1) % PLANOS.length];
    const nomes = ['Ana', 'Beto', 'Caio', 'Dora', 'Édu', 'Flávia', 'Gil', 'Constantinopla', 'Hugo', 'Iara'].slice(0, ng);
    const c = [];
    /* ---------- sala ---------- */
    c[0] = await novo();
    await c[0].toca('[data-a=ir][data-x=rede]');
    await c[0].toca('[data-a=cria]');
    if (!/Escreva um nome/.test(c[0].texto())) falha('criou sala sem nome');
    c[0].escreve('#campo-nome', nomes[0]);
    await c[0].toca('[data-a=tam][data-x=curta]').catch(() => {});
    await c[0].toca('[data-a=cria]');
    const cod = c[0].sala().cod;
    if (!/^[A-HJ-NP-Z]{4}$/.test(cod)) falha('código ' + cod);
    await c[0].toca('[data-a=tam][data-x=curta]');
    if (c[0].sala().op.tamanho !== 'curta') falha('tamanho na sala');
    for (let i = 1; i < ng; i++) {
      c[i] = await novo(i % 2 ? cod : '');
      if (i % 2 === 0) await c[i].toca('[data-a=ir][data-x=rede]');
      if (i % 2 && c[i].um('#campo-cod').value !== cod) falha('o link não trouxe o código');
      if (i === 1) {                                           // código com I e O, nome repetido
        c[1].escreve('#campo-nome', 'ána'); c[1].escreve('#campo-cod', 'OIOI');
        await c[1].toca('[data-a=entra]');
        if (!/nunca tem as letras I e O/.test(c[1].texto())) falha('código com I e O: ' + c[1].texto().slice(0, 200));
        c[1].escreve('#campo-cod', cod.toLowerCase());
        await c[1].toca('[data-a=entra]');
        await espera(() => c[1].tela() === 'rede' && /Já tem alguém com o nome/.test(c[1].texto()), 4000, 'nome repetido foi aceito na sala');
        if (c[0].sala().gente.length !== 1) falha('nome repetido entrou na lista');
      }
      c[i].escreve('#campo-nome', nomes[i]);
      c[i].escreve('#campo-cod', cod);
      await c[i].toca('[data-a=entra]');
      await espera(() => c[0].sala().gente.length === i + 1, 5000, nomes[i] + ' não entrou na sala');
    }
    for (let k = 0; k < nm; k++) await c[0].toca('[data-a=sala-robo][data-x="1"]');
    if (!igual(c[0].sala().gente.map(x => x.nome), nomes) || c[0].sala().maquinas !== nm) falha('lista da sala ' + JSON.stringify(c[0].sala().gente));
    for (let i = 1; i < ng; i++) if (c[i].d.querySelector('[data-a=comeca-rede],[data-a=sala-robo]')) falha('convidado pode começar ou mexer na sala');
    if (ng + nm === 10) {                                       // sala cheia: a 11ª pessoa é recusada, e ninguém perde o lugar
      if (!/Na sala, 10 de 10/.test(c[0].texto())) falha('a sala não diz 10 de 10: ' + c[0].texto().slice(0, 200));
      if (!c[0].um('[data-a=sala-robo][data-x="1"]').disabled) falha('dá para pôr a 11ª máquina');
      const nona = await novo(cod);
      nona.escreve('#campo-nome', 'Nona');
      await nona.toca('[data-a=entra]');
      await espera(() => nona.tela() === 'rede' && /já está completa, com 10 participantes/.test(nona.texto()), 5000, 'a 11ª pessoa não foi recusada: ' + nona.texto().slice(0, 200));
      nona.fecha();
      if (!igual(c[0].sala().gente.map(x => x.nome), nomes)) falha('a recusa mexeu na lista');
      conta.recusadas++;
    }
    await c[0].toca('[data-a=comeca-rede]');
    const vivos = () => c.filter(p => p && !p.morto);
    const est = p => p.estado();
    const todos = (v, ms = 5000, msg = 'celulares diferentes') => espera(() => { const e = vivos().map(est); return e.every(x => x && x.v >= v) && e.every(x => igual(x, e[0])); }, ms, `${msg} (v${v}): ${vivos().map(p => est(p) && est(p).v)}`);
    await todos(1, 5000, 'a partida não chegou em todos');

    /* ---------- um impostor na mesma sala ---------- */
    const mau = mqtt.connect(URLB, { clientId: 'mau' + g + SEM });
    await new Promise(ok => mau.on('connect', ok));
    let nMau = Date.now() * 10;
    const forja = (peer, p, extra = {}) => { conta.forjadas++; mau.publish(`perfil-da-virada/v1/${cod}/${peer}`, typeof p === 'string' ? p : JSON.stringify({ n: ++nMau, p, ...extra })); };
    async function ataque() {
      const S = est(c[0]);
      const P = c[0].sala();
      const antes = JSON.stringify(S);
      const base = { v: S.v, g: P.g, n: (S.carta && [...Array(20)].findIndex((_, k) => !S.carta.abertas.includes(k + 1)) + 1) || 1, texto: 'forjado', certo: true, alvo: 0 };
      const vezDeFora = M.quemAge(S);
      for (const t of M.ACOES.concat('assumir', 'devolver')) {
        const peer = 'bad0' + Math.floor(rnd() * 1e12).toString(16).padStart(12, '0').slice(0, 12);
        forja(peer, { j: cod, id: 'eeeeeeeeeeee', nm: 'Mau', a: { t, ...base } });                                  // aparelho fora da mesa
        forja(peer, { j: cod, id: 'eeeeeeeeeeee', nm: 'Mau', a: { t, ...base, quem: S.vez } });                    // dizendo ser quem está na vez
        const alvo = P.assentos[vezDeFora[0]];
        if (alvo) forja(peer, { j: cod, id: alvo, nm: 'Mau', a: { t, ...base } });                                 // copiando o id de quem está na vez, que está presente
        forja(peer, null, { sai: 1 });
      }
      const falso = JSON.parse(JSON.stringify({ ...P, S: { ...S, pos: S.pos.map(() => 49), v: S.v + 50 } }));
      forja('bad1000000000001', { j: cod, id: P.h, nm: 'Ana', h: 1, P: falso });                                   // mesa falsa dizendo vir de quem criou a sala
      forja('bad1000000000002', { j: cod, id: 'dddddddddddd', nm: 'Ana', h: 1, P: { ...falso, h: 'dddddddddddd' } });
      forja('bad1000000000003', '{"n":'); forja('bad1000000000004', 'null'); forja('bad1000000000005', { j: cod, id: 5, a: [] });
      await dorme(90);
      // só vale se a máquina tiver jogado nesse meio-tempo: nada com texto forjado e nenhum peão na casa 49
      for (const p of vivos()) { const E = est(p); if (!E || (E.carta && E.carta.palpites.some(x => x.t === 'forjado')) || E.v > S.v + 20 || E.pos.every(x => x === 49)) falha('mensagem forjada passou em ' + S.fase); }
      if (S.eq[(vezDeFora[0])].tipo === 'gente' && JSON.stringify(est(c[0])) !== antes && !M.donosDeFicha(S).length) falha('mensagem forjada mudou a mesa em ' + S.fase + ': ' + JSON.stringify(est(c[0]).evento));
      for (const x of ['bad1000000000001', 'bad1000000000002', 'bad1000000000005']) forja(x, null, { sai: 1 });
    }

    /* ---------- a partida ---------- */
    let caido = -1;
    let voltaEm = 0;
    let passos = 0;
    let saiu = false;
    for (;;) {
      if (++passos > 2500) { falha('a partida em rede não acaba'); break; }
      const S = est(c[0]);
      if (!S || S.fase === 'fim') break;
      const onde = `rede ${g} passo ${passos} ${S.fase}`;
      // só quem pode agir tem controle na tela; os outros não têm nem escondido
      const agem = M.quemAge(S);
      for (let i = 0; i < ng; i++) {
        const p = c[i];
        if (!p || p.morto) continue;
        const E = est(p);
        if (E && E.v === S.v && p.tem('[data-a=ficha]') && !M.podePedir(S).includes(i)) falha(`${onde}: ${nomes[i]} tem o botão da ficha azul sem poder pedir em ${S.fase}`);
        if (E && E.v === S.v && !agem.includes(i) && p.d.querySelector(CONTROLES)) falha(`${onde}: ${nomes[i]} tem controle na vez de outro: ${p.d.querySelector(CONTROLES).outerHTML.slice(0, 90)}`);
        if (E && E.v === S.v && p.assento !== undefined && p.w.PERFIL.assento() !== i) falha(onde + ': assento trocado');
        if (p.erros.length) falha(`${onde}: erro em ${nomes[i]}: ${p.erros.splice(0).join(' | ').slice(0, 300)}`);
      }
      // coisas que acontecem numa sala de verdade
      const x = rnd();
      if (x < 0.02) await ataque();
      else if (x < 0.035 && caido < 0 && ng > 2) {             // um convidado some sem avisar (bateria, internet)
        caido = 1 + Math.floor(rnd() * (ng - 1));
        c[caido].memoria = { guardado: c[caido].guardado(), sessao: c[caido].sessao(), url: c[caido].w.location.href };
        c[caido].fecha(); c[caido].morto = true; conta.quedas++; voltaEm = passos + 25 + Math.floor(rnd() * 25);
      } else if (x < 0.05) {
        const i = 1 + Math.floor(rnd() * (ng - 1));
        if (i !== caido) {
          c[i] = await c[i].recarrega(); conta.recargasConvidado++;
          await espera(() => igual(est(c[i]), est(c[0])), 6000, `${onde}: ${nomes[i]} recarregou e não voltou igual`);
        }
      } else if (x < 0.06) {
        const antes = est(c[0]);
        c[0] = await c[0].recarrega(); conta.recargasDono++;
        await espera(() => est(c[0]) && est(c[0]).v >= antes.v && est(c[0]).semente === antes.semente, 4000, onde + ': quem criou a sala recarregou e a mesa mudou');
        await todos(antes.v, 9000, onde + ': depois da recarga de quem criou');
      } else if (x < 0.065 || (!saiu && passos > 60)) {        // quem criou a sala sai pelo menu e volta
        saiu = true;
        const antes = est(c[0]);
        // se a mesa mudou bem na hora do toque, a trava engole; a pessoa toca de novo
        const abreMenu = async () => { for (let k = 0; k < 4 && !c[0].tem('.folha [data-a=sair]'); k++) await c[0].toca('[data-a=menu]'); };
        await abreMenu();
        await c[0].toca('.folha [data-a=sair]');
        if (!/A partida continua sem você/.test(c[0].texto())) falha(onde + ': sair sendo quem criou não pediu confirmação');
        await c[0].toca('.folha [data-a=fecha]');
        if (c[0].tela() !== 'jogo') falha(onde + ': desistir de sair saiu');
        await abreMenu(); await c[0].toca('.folha [data-a=sair]'); await c[0].toca('.folha [data-a=confirma]');
        if (c[0].tela() !== 'inicio' || !c[0].tem('[data-a=volta-rede]')) falha(onde + ': sem Voltar para a partida');
        const outro = vivos()[1];
        if (outro) {                                           // a partida segue com outro celular, e ninguém fica sabendo que quem criou saiu
          await espera(() => vivos().slice(1).some(p => p.w.PERFIL.papel().guarda), 5000, onde + ': ninguém ficou com a mesa');
          for (const p of vivos().slice(1)) if (/saiu|do ar|\bfora\b|voltar/i.test(p.d.querySelector('#avisos').textContent) || p.d.querySelector('.fora,.sumiu')) falha(onde + ': convidado percebe que quem criou saiu');
        }
        await c[0].toca('[data-a=volta-rede]');
        await espera(() => est(c[0]) && est(c[0]).v >= antes.v, 4000, onde + ': a partida não voltou para quem criou');
        await todos(antes.v, 9000, onde + ': depois da volta de quem criou');
        conta.saidasDono++;
      }
      if (caido >= 0 && passos >= voltaEm) {                   // quem caiu abre de novo: recupera o lugar, mesmo que a máquina tenha assumido
        const m = c[caido].memoria;
        c[caido] = await novo('', m);
        const i = caido;
        caido = -1;
        await espera(() => est(c[i]) && igual(est(c[i]), est(c[0])) && est(c[i]).eq[i].tipo === 'gente', 8000, onde + ': quem caiu não recuperou o lugar');
        conta.voltou++;
        continue;
      }
      const A = est(c[0]);
      if (A.v !== S.v) continue;
      const quem = agem.filter(i => A.eq[i].tipo === 'gente' && i < ng);
      if (!quem.length || (A.fase === 'numero' && A.eq[A.vez].tipo === 'maquina')) {   // máquina: só esperar
        if (rnd() < 0.5 && c[0].tem('[data-a=ja]')) await c[0].toca('[data-a=ja]').catch(() => {});   // o botão some se a máquina jogou antes
        await espera(() => est(c[0]).v > S.v, 4000, onde + ': a máquina não jogou');
        await todos(S.v + 1, 5000, onde);
        continue;
      }
      let i = A.fase === 'numero' ? A.vez : quem[0];
      if (c[i].morto) {
        // esperando quem caiu: nada anda, até quem criou a sala passar o lugar para a máquina (só depois de 20 s)
        if (c[0].tem('[data-a=assume]') === false) {
          const de = Date.now();
          await espera(() => c[0].tem('[data-a=assume]'), 9000, onde + ': sem o botão de a máquina assumir');
          if (est(c[0]).v !== A.v && est(c[0]).eq[i].tipo === 'gente' && A.fase !== 'numero') falha(onde + ': a mesa andou sem quem estava na vez');
          void de;
        }
        for (const p of vivos().slice(1)) if (p.d.querySelector('[data-a=assume]')) falha(onde + ': convidado pode mandar a máquina assumir');
        await espera(() => !c[0].d.body.classList.contains('travado'), 3000, onde + ': a tela do dono não destravou');
        await c[0].toca('[data-a=assume]');
        await espera(() => est(c[0]).eq[i].tipo === 'maquina' && est(c[0]).eq[i].era === 'gente', 3000, onde + ': a máquina não assumiu');
        conta.assumiu++;
        continue;
      }
      const p = c[i];
      await espera(() => est(p) && est(p).v === A.v, 5000, onde + ': quem está na vez não recebeu a mesa');
      await p.anda(700);
      // um aviso que nasce ou some (quem criou piscou no ar) trava a tela por mais 600 ms: os botões ficam esmaecidos e a pessoa espera
      await espera(() => !p.d.body.classList.contains('travado'), 3000, onde + ': a tela de quem está na vez não destravou');
      const trav0 = p.d.body.classList.contains('travado');
      // ficha azul pedida no meio da jogada dos outros: entra assim que a mesa volta a um número, na mesma batida
      const pedem = A.fase === 'numero' ? [] : M.podePedir(A).filter(k => k < ng && k !== i && A.eq[k].tipo === 'gente' && c[k] && !c[k].morto && c[k].tem('#topo [data-a=ficha]'));
      if (pedem.length && rnd() < 0.5) { c[pedem[0]].dedo('#topo [data-a=ficha]'); conta.pedidos = (conta.pedidos || 0) + 1; await p.anda(rnd() < 0.5 ? 0 : 400); }
      if (est(c[0]).v !== A.v) continue;                       // a máquina usou a ficha azul antes
      const C = A.carta && p.w.CARTAS.find(k => k.id === A.carta.id);
      const u = A.carta ? A.carta.abertas.length : 0;
      let fez = true;
      // a mesma pessoa toca duas vezes seguidas: só pode valer uma
      const dedo = alvo => { p.dedo(alvo); if (rnd() < 0.3) { conta.duplos++; for (const b of p.acha(CONTROLES)) if (b.dataset.a) p.dedo(b); } };
      if (A.fase === 'sorteio') dedo('[data-a=sortear]');
      else if (A.fase === 'numero') {
        const donos = M.donosDeFicha(A).filter(k => k !== A.vez && k < ng && A.eq[k].tipo === 'gente' && c[k] && !c[k].morto);
        const fr = p.acha('.fruta[data-a=numero]');
        if (!fr.length) { falha(`${onde}: a vez é de ${nomes[i]} e não há laranja para colher: v${A.v}, no celular v${est(p).v} ${est(p).fase} vez ${est(p).vez}; ${p.texto().slice(-300)}`); break; }
        if (donos.length && rnd() < 0.5) {                     // ficha azul e número ao mesmo tempo, em dois celulares
          const q = c[donos[0]];
          if (q.tem('[data-a=ficha]')) { q.dedo('[data-a=ficha]'); if (rnd() < 0.5) dedo(fr[0]); conta.simultaneos++; } else dedo(fr[0]);
        } else dedo(fr[Math.floor(rnd() * fr.length)]);
      } else if (A.fase === 'escolha') dedo(p.acha('[data-a=escolher]')[0]);
      else if (A.fase === 'perdeu') dedo('[data-a=ok]');
      else if (A.fase === 'julga' || A.fase === 'bonusJulga') dedo('[data-a=julgar][data-x="0"]');
      else if (A.fase === 'fimRodada' || A.fase === 'fimBonus') {
        if (A.fase === 'fimRodada') conta.rodadas++;
        for (const q of vivos()) if (q.um('.revela h1').textContent !== (p.w.CARTAS.find(k => k.id === A.res.id) || {}).r) falha(onde + ': resposta diferente em outro celular');
        await p.toca('[data-a=ver-andar]'); await p.anda(700); dedo('[data-a=seguir]');
      } else if (A.fase === 'bonusNumero' && (u === 0 || (u < 5 && rnd() < 0.5))) dedo(p.acha('.fruta[data-a=numero]')[0]);
      else if (p.tem('#palpite')) {
        const sei = rnd() < 0.05 + u * 0.03;
        if (!sei && rnd() < 0.4) dedo(A.fase === 'bonusNumero' ? '[data-a=desistir]' : '[data-a=passar]');
        else { p.escreve('#palpite', sei ? C.r : 'nada a ver ' + passos); p.dedo('form.palpite button[type=submit]'); }
      } else { falha(onde + ': sem o que tocar: v' + A.v + ' agora v' + est(p).v + ' ' + est(p).fase + ' assento ' + i + ' vez ' + est(p).vez + ' pedem ' + pedem + ': ' + p.texto().slice(-400)); fez = false; }
      if (!fez) break;
      conta.jogadas++;
      if (!await espera(() => est(c[0]).v > A.v, 5000, `${onde}: a jogada de ${nomes[i]} não chegou (travado ${trav0}; avisos: ${p.d.querySelector('#avisos').textContent}; tela: ${p.texto().slice(-160)})`)) break;
      await todos(A.v + 1, 6000, onde + ': depois da jogada');
      const D = est(c[0]);
      if (D.v > A.v + 1 && !D.eq.some(e => e.tipo === 'maquina') && !(D.v === A.v + 2 && D.fase === 'palpiteFicha')) falha(`${onde}: uma jogada andou ${D.v - A.v} versões`);
    }
    mau.end(true);
    /* ---------- fim ---------- */

    if (caido >= 0) { const m = c[caido].memoria; c[caido] = await novo('', m); }
    await espera(() => c.every(p => est(p) && est(p).fase === 'fim' && igual(est(p), est(c[0]))), 9000, 'o fim não chegou igual em todos');
    const vence = est(c[0]).eq[est(c[0]).fim.quem].nome;
    for (let i = 0; i < ng; i++) {
      if (!c[i].texto().includes(vence)) falha(nomes[i] + ' não vê quem venceu');
      if (i && c[i].d.querySelector('[data-a=denovo]')) falha('convidado pode começar outra');
      if (c[i].erros.length) falha('erros em ' + nomes[i] + ': ' + c[i].erros.join(' | ').slice(0, 300));
    }
    const semente = est(c[0]).semente;
    await c[0].toca('[data-a=denovo]');
    await espera(() => c.every(p => est(p) && est(p).semente !== semente && est(p).fase === 'sorteio' && est(p).eq.every((e, i) => e.nome === est(c[0]).eq[i].nome)), 6000, 'jogar de novo não chegou em todos');
    conta.partidas++; conta.mesas += `${ng}+${nm} `;
    c.forEach(p => p.fecha());
    await dorme(50);
  }
  console.log(JSON.stringify(conta), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  console.log(falhas.length ? 'FALHAS ' + falhas.length : 'REDE OK');
  process.exit(falhas.length ? 1 : 0);
})().catch(e => { console.log('QUEBROU', e); process.exit(2); });
