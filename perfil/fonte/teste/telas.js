// Joga partidas inteiras pela tela, tocando nos botões como uma pessoa, nos modos "Num celular só" e "Contra a máquina".
// A cada passo confere a tela contra o estado, tenta tocar o que não devia, repete toques e recarrega a página.
// uso: node teste/telas.js [partidas] [semente] [--dist]      --dist usa dist/ (cartas de verdade)
const path = require('path');
const { abre } = require('./arnes.js');
const M = require('../src/motor.js');
const N = +process.argv[2] || 10;
const SEM = process.argv[3] || '1';
const DIST = process.argv.includes('--dist');
const pasta = s => path.join(__dirname, DIST ? '../dist' : 'saida', s);
const falhas = [];
const falha = m => { falhas.push(m); if (falhas.length < 25) console.log('FALHA', m); };
const conta = { partidas: 0, rodadas: 0, toques: 0, repetidos: 0, recargas: 0, desfazer: 0, digitados: 0, aceitosComErro: 0, bonus: 0, fichas: 0, proibidos: 0 };
const fasesVistas = {};
const fasesRecarregadas = {};
const CONTROLES = '[data-a=numero],[data-a=escolher],[data-a=ok],[data-a=passar],[data-a=desistir],[data-a=julgar],[data-a=seguir],[data-a=sortear],#palpite,form.palpite';

const limpo = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function confereTela(p, modo, onde) {
  const S = p.estado();
  const t = p.texto();
  const tudo = p.d.querySelector('#app').textContent + p.d.querySelector('#camada').textContent + p.d.querySelector('#palco').textContent;
  if (/undefined|NaN|\[object|Infinity|\bnull\b/.test(tudo)) falha(`${onde}: texto quebrado: ${tudo.match(/.{0,40}(undefined|NaN|\[object|Infinity|null).{0,30}/)[0]}`);
  if (/[—–]/.test(tudo.replace(/Dica.*$/, '')) && !DIST) falha(`${onde}: travessão na tela`);
  if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(tudo)) falha(`${onde}: emoji na tela`);
  const ids = [...p.d.querySelectorAll('[id]')].map(e => e.id);
  if (new Set(ids).size !== ids.length) falha(`${onde}: id repetido ${ids.filter((x, i) => ids.indexOf(x) !== i)}`);
  for (const b of p.acha('button')) if (!(b.textContent.trim() || b.getAttribute('aria-label'))) falha(`${onde}: botão sem nome ${b.outerHTML.slice(0, 80)}`);
  if (p.erros.length) falha(`${onde}: erro na página: ${p.erros.splice(0).join(' | ').slice(0, 400)}`);
  if (!S || p.tela() !== 'jogo' || p.camada().id !== 'app') return;
  fasesVistas[modo + ' ' + S.fase] = (fasesVistas[modo + ' ' + S.fase] || 0) + 1;
  const eu = modo === 'mesa' ? S.med : 0;
  // quem não pode agir não tem controle nenhum na página, nem escondido
  if (p.tem('#topo [data-a=ficha]') && !M.podePedir(S).includes(eu)) falha(`${onde}: ${S.fase}: botão da ficha azul em quem não pode pedir`);
  if (!M.quemAge(S).includes(eu) && p.d.querySelector(CONTROLES)) falha(`${onde}: ${S.fase}: há controle de jogada na vez de outro: ${p.d.querySelector(CONTROLES).outerHTML.slice(0, 120)}`);
  if (S.fase === 'fim') return;
  const placar = p.acha('.placar b').map(e => +e.textContent.replace(/\D/g, ''));
  if (JSON.stringify(placar) !== JSON.stringify(S.pos)) falha(`${onde}: placar ${placar} x ${S.pos}`);
  if (!t.includes('Lê as dicas: ' + S.eq[S.med].nome)) falha(`${onde}: ${S.fase} sem dizer quem está na mediação`);
  const u = S.carta ? S.carta.abertas.length : 0;
  if (['numero', 'palpite', 'palpiteFicha', 'perdeu', 'julga'].includes(S.fase)) {
    const falta = ['numero', 'perdeu'].includes(S.fase) && u < 20, k = falta ? u + 1 : u, vale = `vale ${20 - k} ${20 - k === 1 ? 'casa' : 'casas'}`;
    if (!t.includes(falta ? `Acertar com ${k} ${k === 1 ? 'número' : 'números'} ${vale}` : `Acertar agora ${vale}`)) falha(`${onde}: ${S.fase} sem o valor certo (${20 - k})`);
    if (!t.includes(`${u} de 20`)) falha(`${onde}: ${S.fase} sem a quantidade de números abertos`);
    const da = S.fase === 'palpiteFicha' ? S.fichaDe : S.vez;
    if (!t.includes(S.eq[da].nome) && da !== eu) falha(`${onde}: ${S.fase} não diz de quem é a vez`);
  }
  const frutas = p.d.querySelectorAll('.fruta[data-a=numero]').length;
  if (frutas && frutas !== 20 - u) falha(`${onde}: ${frutas} laranjas no pé com ${u} colhidas`);
  if (frutas && p.d.querySelectorAll('.fruta.esp').length !== S.carta.abertas.filter(n => S.carta.ordem[n - 1].i).length) falha(`${onde}: laranja especial aparece errado`);
  // a resposta não pode estar escrita na página enquanto a rodada corre, a não ser para quem conduz e pediu para ver
  if (S.carta && !['fimRodada', 'fimBonus'].includes(S.fase)) {
    const c = p.w.CARTAS.find(x => x.id === S.carta.id);
    const pag = limpo([...p.d.querySelectorAll('#tela, #camada, #topo, #avisos')].map(e => e.textContent).join(' '));
    const vaza = new RegExp('(^|[^a-z0-9])' + limpo(c.r).replace(/[^a-z0-9]+/g, '[^a-z0-9]+') + '($|[^a-z0-9])').test(pag);
    const podeVer = modo === 'solo' && S.med === 0;
    if (vaza && !podeVer) falha(`${onde}: ${S.fase}: a resposta "${c.r}" está escrita na página`);
    if (podeVer && !pag.includes(limpo(c.r))) falha(`${onde}: ${S.fase}: quem conduz não vê a resposta`);
    if (modo === 'solo' && !podeVer && (S.fase === 'julga')) falha('julga sem gente na mediação');
  }
}

// Depois de um toque, a pessoa batuca em tudo que apareceu, por até 0,5 s: nada pode mudar.
async function batuca(p, rnd, onde) {
  const v = JSON.stringify(p.estado());
  const tela = p.tela();
  for (let k = 0; k < 3; k++) {
    await p.anda(40 + Math.floor(rnd() * 130));
    if (p.camada().querySelector('.veu')) break;
    for (const b of p.acha('[data-a],button[type=submit]')) { p.dedo(b); conta.repetidos++; }
  }
  await p.anda(10);
  if (JSON.stringify(p.estado()) !== v || p.tela() !== tela) falha(`${onde}: toque repetido mudou a mesa`);
}

async function recarregaEVolta(p, modo, onde) {
  const antes = JSON.stringify(p.estado());
  const fase = p.estado().fase;
  const texto = p.texto();
  p = await p.recarrega();
  if (p.tela() !== 'inicio') falha(`${onde}: recarregar não abriu o início`);
  if (!p.tem(`[data-a=continua][data-x=${modo}]`)) { falha(`${onde}: sem Continuar a partida depois de recarregar em ${fase}`); return p; }
  if (fase !== 'fim' && !p.um('.capa-acoes .b').matches('.prim[data-a=continua]')) falha(`${onde}: Continuar a partida não está em destaque`);
  await p.toca(`[data-a=continua][data-x=${modo}]`);
  if (JSON.stringify(p.estado()) !== antes) falha(`${onde}: recarregar em ${fase} mudou a mesa`);
  if (p.camada().id === 'app' && p.texto() !== texto) falha(`${onde}: a tela de ${fase} voltou diferente:\n   ${texto.slice(0, 200)}\n   ${p.texto().slice(0, 200)}`);
  fasesRecarregadas[modo + ' ' + fase] = (fasesRecarregadas[modo + ' ' + fase] || 0) + 1;
  conta.recargas++;
  return p;
}

function comErro(texto, rnd) {                                 // tropeço de digitação de verdade: troca duas letras vizinhas no meio
  const p = texto.split(' ').sort((a, b) => b.length - a.length)[0];
  if (p.length < 7 || /\d/.test(texto)) return texto.toUpperCase();
  const i = 2 + Math.floor(rnd() * (p.length - 4));
  return p[i] === p[i + 1] ? texto : texto.replace(p, p.slice(0, i) + p[i + 1] + p[i] + p.slice(i + 2));
}

async function tocaSeguir(p, modo, onde, rnd) {
  const S = p.estado();
  const r = S.res;
  const t = p.texto();
  const c = p.w.CARTAS.find(x => x.id === r.id);
  if (!p.um('.revela h1').textContent.includes(c.r)) falha(`${onde}: fim de rodada sem a resposta`);
  if (r.quem >= 0 && !t.includes(S.eq[r.quem].nome)) falha(`${onde}: fim de rodada sem quem acertou`);
  for (const m of r.mov) if (!p.acha('.conta li').some(l => l.textContent.includes(S.eq[m.eq].nome) && l.textContent.includes('+' + r.ganho[m.eq]) && l.textContent.includes(`da casa ${m.de} para a ${m.para}`))) falha(`${onde}: conta dos pontos errada`);
  if (r.tipo === 'rodada') conta.rodadas++; else conta.bonus++;
  if (rnd() < 0.15) {                                          // ler a carta inteira
    await p.toca('.pe [data-a=dicas]');
    if (p.acha('.abertas li').length !== 20) falha(`${onde}: carta inteira com ${p.acha('.abertas li').length} linhas`);
    for (const [d] of c.d) if (!p.texto().includes(d.replace(/\s+/g, ' ').trim())) { falha(`${onde}: faltou dica na carta inteira: ${d}`); break; }
    await p.toca('.folha [data-a=fecha]');
  }
  await p.toca('[data-a=ver-andar]'); conta.toques++;
  if (rnd() < 0.3) await batuca(p, rnd, onde + ' (tabuleiro)');
  if (p.d.querySelector('#palco').hidden) falha(`${onde}: tabuleiro não abriu`);
  await p.anda(rnd() < 0.5 ? 200 : 8000);                      // às vezes a pessoa não espera os peões chegarem
  for (let i = 0; i < S.eq.length; i++) if (!p.texto().includes(S.eq[i].nome)) falha(`${onde}: tabuleiro sem ${S.eq[i].nome} em texto`);
  await p.toca('#palco [data-a=seguir]'); conta.toques++;
  if (p.estado().v === S.v) falha(`${onde}: "${p.texto().slice(-60)}" não andou`);
  if (!p.d.querySelector('#palco').hidden) falha(`${onde}: tabuleiro ficou aberto na rodada nova`);
}

async function mesa(g, rnd) {
  const nj = 2 + g % 9;
  const nomes = ['Ana <b>1</b>', "D'Ávila & Cia", 'Caio', 'Dora "X"', 'Édu', 'Fafá', 'Constantinopla', 'Tia Terezinha', 'Os Cunhados', 'Maximiliano JR'].slice(0, nj);
  let p = await abre({ pasta: pasta('artefato'), larg: g % 2 ? 360 : 390, alt: g % 2 ? 640 : 844 });
  await p.toca('[data-a=ir][data-x=mesa]');
  while (+p.um('.passo b').textContent.split(' ')[0] < nj) await p.toca('[data-a=mais]', 50);
  while (+p.um('.passo b').textContent.split(' ')[0] > nj) await p.toca('[data-a=menos]', 50);
  // nomes iguais são recusados, sem ligar para acento nem maiúscula
  p.escreve('#campo-n0', 'Zé'); p.escreve('#campo-n1', ' zé ');
  await p.toca('[data-a=comeca-mesa]');
  if (p.tela() !== 'mesa' || !/Dois participantes com o nome/.test(p.texto())) falha('mesa: nomes iguais aceitos');
  nomes.forEach((n, i) => p.escreve(`#campo-n${i}`, n));
  const tam = ['curta', 'curta', 'normal', 'curta', 'longa'][g % 5];
  await p.toca(`[data-a=tam][data-x=${tam}]`, 50);
  await p.toca('[data-a=comeca-mesa]');
  let S = p.estado();
  if (!S || JSON.stringify(S.eq.map(e => e.nome)) !== JSON.stringify(nomes)) { falha('mesa: nomes ' + JSON.stringify(S && S.eq)); return; }
  const jafez = new Set();
  for (let passo = 0; passo < 3000; passo++) {
    S = p.estado();
    const onde = `mesa ${g} passo ${passo}`;
    confereTela(p, 'mesa', onde);
    if (!jafez.has(S.fase) || rnd() < 0.02) { jafez.add(S.fase); p = await recarregaEVolta(p, 'mesa', onde); }
    if (S.fase === 'fim') break;
    const v = S.v;
    const u = S.carta ? S.carta.abertas.length : 0;
    const c = S.carta && p.w.CARTAS.find(x => x.id === S.carta.id);
    if (S.fase === 'sorteio') {
      if (!p.texto().includes('Passe o celular para ' + S.eq[S.med].nome)) falha(onde + ': não manda passar o celular');
      await p.toca('[data-a=sortear]');
    } else if (S.fase === 'numero' || (S.fase === 'bonusNumero' && (u === 0 || (u < 5 && rnd() < 0.7)))) {
      // a resposta coberta: segurar mostra, soltar cobre
      if (rnd() < 0.1) {
        await p.anda(700);
        const b = p.um('[data-segura]');
        b.dispatchEvent(new p.w.MouseEvent('pointerdown', { bubbles: true }));
        if (!b.textContent.includes(c.r)) falha(onde + ': segurar não mostrou a resposta');
        b.dispatchEvent(new p.w.MouseEvent('pointerup', { bubbles: true }));
        if (b.textContent.includes(c.r)) falha(onde + ': soltar não cobriu a resposta');
        await p.toca('[data-a=olho]');
        if (!p.um('[data-segura]').textContent.includes(c.r)) falha(onde + ': Mostrar não mostrou');
        await p.toca('[data-a=olho]');
        if (p.um('[data-segura]').textContent.includes(c.r)) falha(onde + ': Esconder não cobriu');
      }
      const fichas = p.acha('[data-a=ficha]');
      if (fichas.length !== (S.fase === 'numero' ? M.donosDeFicha(S).length : 0)) falha(onde + ': botões da ficha azul');
      if (fichas.length && rnd() < 0.5) { await p.toca(fichas[0]); conta.fichas++; } else {
        const fr = p.acha('.fruta[data-a=numero]');
        const alvo = fr[Math.floor(rnd() * fr.length)];
        await p.toca(alvo);
        const D = p.estado();
        if (D.carta && D.carta.id === S.carta.id && D.carta.abertas[D.carta.abertas.length - 1] !== +alvo.dataset.x) falha(onde + ': abriu outro número');
        const ab = D.carta && D.fase !== 'fimBonus' && D.fase !== 'fim' ? D.carta.ordem[+alvo.dataset.x - 1] : null;
        if (ab && ab.d !== undefined && !p.texto().includes(c.d[ab.d][0].replace(/\s+/g, ' ').trim())) falha(onde + ': a dica aberta não está na tela: ' + c.d[ab.d][0]);
      }
    } else if (S.fase === 'escolha') {
      const l = p.acha('[data-a=escolher]');
      if (l.length !== S.eq.length - 1 || l.some(b => +b.dataset.x === S.vez)) falha(onde + ': lista de quem escolher');
      await p.toca(l[Math.floor(rnd() * l.length)]);
    } else if (S.fase === 'perdeu') await p.toca('[data-a=ok]');
    else if (S.fase === 'fimRodada' || S.fase === 'fimBonus') await tocaSeguir(p, 'mesa', onde, rnd);
    else if (S.fase === 'bonusNumero' && rnd() < 0.0) await p.toca('[data-a=desistir]');
    else await p.toca(`[data-a=julgar][data-x="${rnd() < 0.02 + u * 0.018 ? 1 : 0}"]`);
    conta.toques++;
    const D = p.estado();
    if (D.v !== v + 1) falha(`${onde}: um toque em ${S.fase} levou a versão de ${v} para ${D.v}`);
    if (rnd() < 0.12) await batuca(p, rnd, onde + ' ' + S.fase + ' > ' + D.fase);
    if (rnd() < 0.05 && D.fase !== 'fim') {                    // desfazer volta exatamente ao que era
      const b = p.acha('.pe [data-a=desfaz]')[0];
      if (b) {
        await p.toca(b);
        const { v: v1, ...a } = p.estado();
        const { v: v0, ...z } = S;
        if (JSON.stringify(a) !== JSON.stringify(z)) falha(`${onde}: desfazer ${S.fase} não voltou igual`);
        if (v1 <= D.v) falha(onde + ': desfazer repetiu a versão');
        conta.desfazer++;
      }
    }
  }
  await fimEDeNovo(p, 'mesa', nomes, rnd);
}

async function fimEDeNovo(p, modo, nomes, rnd) {
  const S = p.estado();
  if (S.fase !== 'fim') { falha(`${modo}: a partida não chegou ao fim (${S.fase}, rodada ${S.rod})`); p.fecha(); return; }
  if (!p.um('.final h1').textContent.includes(S.eq[S.fim.quem].nome)) falha(modo + ': fim sem o nome de quem venceu');
  if (p.acha('.classifica li').length !== S.eq.length || !p.acha('.classifica li')[0].textContent.includes(S.eq[S.fim.quem].nome)) falha(modo + ': classificação');
  await p.toca('.final ~ .acoes [data-a=palco]'); await p.anda(1500); await p.toca('[data-a=fecha-palco]');
  if (rnd() < 0.5) {
    await p.toca('[data-a=denovo]');
    const D = p.estado();
    if (D.fase !== 'sorteio' || D.rod !== 1 || JSON.stringify(D.eq.map(e => e.nome)) !== JSON.stringify(nomes) || D.casas !== S.casas || D.semente === S.semente) falha(modo + ': jogar de novo');
    confereTela(p, modo, modo + ' de novo');
  } else {
    await p.toca('[data-a=fecha-partida]');
    if (p.tela() !== 'inicio') falha(modo + ': voltar ao início');
    if (!p.tem(`[data-a=continua][data-x=${modo}]`) || !/Ver o resultado/.test(p.texto())) falha(modo + ': o resultado sumiu do início');
  }
  if (p.erros.length) falha(modo + ': erros no fim: ' + p.erros.join(' | ').slice(0, 400));
  conta.partidas++;
  p.fecha();
}

async function solo(g, rnd) {
  const nr = 1 + g % 9;
  let p = await abre({ pasta: pasta('artefato'), larg: g % 2 ? 390 : 360, alt: g % 2 ? 844 : 640 });
  await p.toca('[data-a=ir][data-x=solo]');
  const nome = g % 3 ? 'Rafael' : 'garca';                    // um nome igual ao de uma máquina: ela troca de nome
  p.escreve('#campo-nome', nome);
  await p.toca(`[data-a=robos][data-x="${nr}"]`);
  await p.toca(`[data-a=nivel][data-x="${g % 3}"]`, 50);
  await p.toca('[data-a=tam][data-x=curta]', 50);
  await p.toca('[data-a=comeca-solo]');
  let S = p.estado();
  const nomes = S.eq.map(e => e.nome);
  if (S.eq.length !== nr + 1 || S.eq[0].nome !== nome || S.eq[0].tipo !== 'gente' || S.eq.slice(1).some(e => e.tipo !== 'maquina')) falha('solo: assentos ' + JSON.stringify(S.eq));
  if (new Set(nomes.map(limpo)).size !== nomes.length) falha('solo: nome repetido com a máquina ' + nomes);
  const jafez = new Set();
  for (let passo = 0; passo < 4000; passo++) {
    S = p.estado();
    const onde = `solo ${g} passo ${passo}`;
    confereTela(p, 'solo', onde);
    const minha = M.quemAge(S).includes(0) && !(S.fase === 'numero' && S.vez !== 0 && rnd() < 0.5);
    const chave = S.fase + minha;
    if (!jafez.has(chave) || rnd() < 0.015) { jafez.add(chave); p = await recarregaEVolta(p, 'solo', onde); S = p.estado(); }
    if (S.fase === 'fim') break;
    const v = S.v;
    const c = S.carta && p.w.CARTAS.find(x => x.id === S.carta.id);
    const u = S.carta ? S.carta.abertas.length : 0;
    if (!minha) {
      // vez da máquina: nada na tela permite jogar por ela
      if (p.d.querySelector('input')) falha(onde + ': há campo de texto na vez da máquina');
      for (const b of [...p.d.querySelectorAll('#tela button')]) if (b.dataset.a !== 'ja' && !['olho', 'dicas'].includes(b.dataset.a) && !(b.dataset.a === 'ficha' && M.donosDeFicha(S).includes(0))) falha(`${onde}: botão ${b.dataset.a} na vez da máquina`);
      conta.proibidos++;
      let pediu = false;                                       // a ficha azul na vez da máquina, em qualquer fase
      if (p.tem('#topo [data-a=ficha]') && rnd() < 0.3) { await p.toca('#topo [data-a=ficha]'); conta.fichas++; pediu = true; if (p.estado().v !== v) { if (S.fase !== 'numero' || p.estado().fase !== 'palpiteFicha') falha(`${onde}: pedir a ficha em ${S.fase} mexeu na mesa`); continue; } if (!p.tem('.ficha-azul.pedida')) falha(onde + ': o pedido da ficha não aparece'); }
      if (rnd() < 0.4) { await p.toca('[data-a=ja]'); if (rnd() < 0.3) await batuca(p, rnd, onde + ' apressar'); } else {
        const t0 = p.rel.t;
        while (p.estado().v === v && p.rel.t - t0 < 12000) await p.anda(100);
        const levou = p.rel.t - t0;
        if (S.evento && S.evento.t === 'dica' && levou < Math.max(2500, c.d[S.evento.d][0].length * 55) - 750) falha(`${onde}: a máquina não deu tempo de ler (${levou} ms)`);
        if (S.fase === 'numero' && M.donosDeFicha(S).includes(0) && p.estado().carta && p.estado().fase !== 'palpiteFicha' && levou < 5000) falha(`${onde}: a máquina não deu tempo de usar a ficha azul (${levou} ms)`);
        if (S.evento && S.evento.t === 'errou' && levou < 1000) falha(`${onde}: o palpite da máquina sumiu depressa (${levou} ms)`);
      }
      if (p.estado().v !== v + 1 && !(pediu && p.estado().v === v + 2 && p.estado().fase === 'palpiteFicha')) falha(`${onde}: a máquina não jogou em ${S.fase} (v ${v} > ${p.estado().v})`);
      conta.toques++;
      continue;
    }
    switch (S.fase) {
      case 'sorteio': await p.toca('[data-a=sortear]'); break;
      case 'numero':
        if (S.vez !== 0) { await p.toca('[data-a=ficha]'); conta.fichas++; break; }
        { const fr = p.acha('.fruta[data-a=numero]'); await p.toca(fr[Math.floor(rnd() * fr.length)]); }
        break;
      case 'escolha': await p.toca(p.acha('[data-a=escolher]')[0]); break;
      case 'perdeu': await p.toca('[data-a=ok]'); break;
      case 'julga': case 'bonusJulga': {
        if (!p.texto().includes(c.r) || !p.texto().includes(S.palpite.texto)) falha(onde + ': julgar sem ver palpite e resposta');
        await p.toca('[data-a=julgar][data-x="0"]'); break;
      }
      case 'bonusNumero': case 'palpite': case 'palpiteFicha': {
        const bonus = S.fase === 'bonusNumero';
        if (bonus && (u === 0 || (u < 5 && rnd() < 0.5))) { const fr = p.acha('.fruta[data-a=numero]'); await p.toca(fr[Math.floor(rnd() * fr.length)]); break; }
        const k = rnd();
        if (k < 0.25) { await p.toca(bonus ? '[data-a=desistir]' : '[data-a=passar]'); break; }
        if (k < 0.32) {                                        // vazio não vale e não anda
          p.escreve('#palpite', '   '); await p.toca('form.palpite button[type=submit]');
          if (p.estado().v !== v) falha(onde + ': palpite vazio valeu');
          if (!/Escreva o palpite/.test(p.texto())) falha(onde + ': palpite vazio sem aviso');
          await p.toca(bonus ? '[data-a=desistir]' : '[data-a=passar]'); break;
        }
        const sei = rnd() < 0.05 + u * 0.03;
        const texto = sei ? (rnd() < 0.4 ? comErro(c.r, rnd) : rnd() < 0.5 && c.ac.length ? c.ac[Math.floor(rnd() * c.ac.length)] : c.r.toLowerCase()) : ['zzz qualquer', '<img src=x onerror=1>', 'não sei', '1234567'][Math.floor(rnd() * 4)];
        p.escreve('#palpite', texto);
        const ouvidos = p.estado().v;
        await p.toca('form.palpite button[type=submit]');
        const D = p.estado();
        conta.digitados++;
        if (D.v !== ouvidos + 1) { falha(`${onde}: enviar "${texto}" levou v de ${ouvidos} para ${D.v}`); break; }
        const acertou = D.fase === (bonus ? 'fimBonus' : 'fimRodada') && D.res.quem === 0 && (!bonus || D.res.certo);
        if (sei && !acertou) falha(`${onde}: "${texto}" não valeu para "${c.r}"`);
        if (sei && texto !== c.r) conta.aceitosComErro++;
        if (!sei && acertou) falha(`${onde}: "${texto}" valeu para "${c.r}"`);
        if (p.d.querySelector('#palpite') && p.d.querySelector('#palpite').value) falha(onde + ': o texto digitado continuou na tela');
        break;
      }
      case 'fimRodada': case 'fimBonus': await tocaSeguir(p, 'solo', onde, rnd); break;
    }
    conta.toques++;
    const D = p.estado();
    if (D.v === v) falha(`${onde}: o toque em ${S.fase} não fez nada`);
    if (rnd() < 0.12 && D.v === v + 1) await batuca(p, rnd, onde + ' ' + S.fase + ' > ' + D.fase);
  }
  await fimEDeNovo(p, 'solo', nomes, rnd);
}

(async () => {
  const t0 = Date.now();
  for (let g = 0; g < N; g++) {
    const rnd = M.sorteador('telas' + SEM + g);
    try { await (g % 2 ? solo : mesa)(Math.floor(g / 2) + (+SEM || 0), rnd); } catch (e) { falha(`partida ${g} (${g % 2 ? 'solo' : 'mesa'}): ${e.stack.slice(0, 500)}`); }
  }
  console.log(JSON.stringify(conta), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  console.log('fases na tela:', Object.entries(fasesVistas).sort().map(([k, v]) => `${k} ${v}`).join(', '));
  console.log('recarregou e voltou igual em:', Object.entries(fasesRecarregadas).sort().map(([k, v]) => `${k} ${v}`).join(', '));
  console.log(falhas.length ? 'FALHAS ' + falhas.length : 'TELAS OK');
  process.exit(falhas.length ? 1 : 0);
})();
