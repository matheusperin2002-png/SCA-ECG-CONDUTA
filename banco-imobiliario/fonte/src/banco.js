// O banco do jogo na tela: o saldo que conta número a número, o aviso de Pix, a hora de tocar em Pagar e as saídas de quem está sem dinheiro.
// Não decide regra e não guarda nada: recebe de jogo.js o que precisa (J) e devolve HTML. As jogadas continuam saindo só por joga(), em jogo.js.
(function () {
'use strict';
const Cartao = window.Cartao;

/* ---------- o saldo que conta ---------- */

// O HTML da tela leva o saldo certo da mesa que se vê. Em todo elemento com data-saldo (data-curto: sem o R$), isto escreve por cima o número do momento. Um pagamento que chega no meio continua do número que está na tela. Parou, ou a tela apagou: fica o certo.
const Conta = (() => {
  const UM_A_UM = 100;                                           // até aqui, passa por todos os números, um por quadro
  const CADA = 15, MENOR = 650, MAIOR = 1500;                    // em ms: o tempo de cada número, e o menor e o maior tempo de uma contagem
  let c = [], quadro = 0;                                        // c[i] = { na: o que está na tela, de, ate: o certo, ini, ms, n: passos dados }
  const hora = () => performance.now();
  const rs = v => window.Motor.rs(v);
  const anda = x => x.na !== x.ate, sobe = x => anda(x) && x.ate > x.de, desce = x => anda(x) && x.ate < x.de;
  function passo(x, t) {
    const d = x.ate - x.de, m = Math.abs(d), foi = t - x.ini;
    if (m > UM_A_UM) { const p = Math.min(1, Math.max(0, foi / x.ms)); x.na = p >= 1 ? x.ate : x.de + Math.round(d * (1 - (1 - p) * (1 - p))); return; }
    x.n = foi > x.ms * 2.4 ? m : Math.min(m, x.n + 1, Math.max(x.n, Math.floor(foi / CADA)));      // celular lento não pula número; lento demais, chega de uma vez
    x.na = x.de + Math.sign(d) * x.n;
  }
  function escreve(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    for (const el of raiz.querySelectorAll('[data-saldo]')) {
      const x = c[+el.dataset.saldo];
      if (!x) continue;
      const t = el.dataset.curto ? rs(x.na).slice(3) : rs(x.na);
      if (el.textContent !== t) el.textContent = t;
      el.classList.toggle('subindo', sobe(x)); el.classList.toggle('descendo', desce(x));
    }
    for (const el of raiz.querySelectorAll('[data-conta]')) {      // o cartão de quem recebe brilha enquanto o dinheiro entra, e diz quanto
      const x = c[+el.dataset.conta];
      if (!x) continue;
      el.classList.toggle('recebe', sobe(x)); el.classList.toggle('envia', desce(x));
      const q = anda(x) && el.querySelector('.cart-mais');
      if (q) q.textContent = `${sobe(x) ? '+' : '−'} ${rs(Math.abs(x.ate - x.de))}`;
    }
  }
  function roda() {
    quadro = 0;
    const t = hora();
    for (const x of c) if (anda(x)) passo(x, t);
    escreve(document);
    if (c.some(anda) && !quadro) quadro = requestAnimationFrame(roda);
  }
  return {
    // v = o saldo certo de cada um. anima: conta até lá; senão, só termina a contagem que já ia para esse número. vezes: 0,5 conta em metade do tempo.
    poe(v, anima, vezes = 1) {
      if (c.length !== v.length) c = v.map(x => ({ na: x, ate: x, de: x, ini: 0, ms: 0, n: 0 }));
      v.forEach((ate, i) => {
        const x = c[i];
        if (x.ate === ate) return;
        x.ate = ate; x.de = x.na; x.n = 0; x.ini = hora();
        x.ms = Math.max(MENOR, Math.min(MAIOR, Math.abs(ate - x.na) * CADA)) * Math.max(.3, vezes);
        if (!anima || document.hidden) x.na = ate;
      });
      if (document.hidden) c.forEach(x => { x.na = x.ate; });
      escreve(document);
      if (c.some(anda) && !quadro) quadro = requestAnimationFrame(roda);
    },
    para() { c.forEach(x => { x.na = x.ate; }); escreve(document); },
    escreve, na: i => c[i] ? c[i].na : undefined, anda: () => c.some(anda),
  };
})();
document.addEventListener('visibilitychange', () => Conta.para());   // voltou de tela apagada: o saldo já está certo, sem contagem atrasada

/* ---------- o que aparece ---------- */

const SETA = {                                                   // o sinal do aviso é do jogo: a marca do Pix não entra
  entra: 'M12 5v12M6.500 11.500 12 17l5.500-5.500', sai: 'M12 19V7M6.500 12.500 12 7l5.500 5.500', cadeado: 'M6.500 11h11v8.500h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
};
const desenho = (k, tam) => `<svg class="traco" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SETA[k]}"/></svg>`;

window.Banco = J => {
  const { M, Arte, esc, rs, b, nm, nm0, junta, motivo, maiuscula } = J;
  const ficha = (i, tam) => Arte.ficha(J.S.eq[i].peca, tam);
  const saldo = (i, curto) => { const v = (J.vis || J.S).saldo[i]; return `<b data-saldo="${i}"${curto ? ' data-curto="1"' : ''}>${curto ? rs(v).slice(3) : rs(v)}</b>`; };
  const mini = (i, k) => `<i class="cart-mini">${Cartao.mini(J.S.eq[i].peca, k)}</i>`;
  let avisos = 0;
  const motivoDa = d => motivo({ ...d, t: 'paga' }) + (d.por === 'aluguel' ? J.comObra(d.c) : '');

  /* O aviso de cada pagamento. Verde: entrou para quem está com o celular. Vermelho: saiu. Branco: entre os outros. Amarelo: não entrou, e por quê.
     Devolve { classe, html, meu } ou null. */
  function aviso(e) {
    const S = J.S, juntos = J.modo === 'juntos', eu = juntos ? -1 : J.eu, quem = i => i === eu ? 'você' : nm0(i), Quem = i => maiuscula(quem(i));
    let pag = -1, rec = -1, v = e.v, por = '', proprio = false;
    switch (e.t) {
      case 'paga': pag = e.q; rec = e.para; por = motivoDa(e) + (J.noPote(e) ? ', vai para o pote do Feriado' : ''); break;
      case 'salario': case 'ganha': rec = e.q; por = motivo(e); break;
      case 'troca': if (e.da.r === e.quer.r) return null; [pag, rec] = e.da.r > e.quer.r ? [e.de, e.para] : [e.para, e.de]; v = Math.abs(e.da.r - e.quer.r); por = motivo(e); break;
      case 'faliu': if (!(e.para >= 0 && e.v)) return null; pag = e.q; rec = e.para; por = motivo(e); break;
      case 'compra': case 'arremata': case 'constroi': case 'resgata': pag = e.q; por = motivo(e); proprio = true; break;
      case 'hipoteca': case 'desfaz': rec = e.q; por = motivo(e); proprio = true; break;
      case 'divida': return falta([e.q, e.para], `${Quem(e.q)} ainda não pagou ${e.para >= 0 ? `a ${quem(e.para)}` : 'ao banco'}`, rs(e.v), e.q === eu ? 'Falta dinheiro: venda, hipoteque ou negocie' : `Falta dinheiro: entra quando ${nm0(e.q)} vender, hipotecar ou negociar`, e.para === eu);
      case 'semAluguel': return falta([e.q], `${Quem(e.q)} não paga aluguel${e.para >= 0 ? ` a ${quem(e.para)}` : ''}`, '', `${maiuscula(J.com('', e.c).trim())} está com hipoteca${e.para === eu ? ': resgate para voltar a receber' : ''}`, e.para === eu);
      default: return null;
    }
    const meu = juntos ? (rec >= 0 ? 1 : -1) : eu >= 0 && rec === eu ? 1 : eu >= 0 && pag === eu ? -1 : 0;
    if (!meu) return proprio ? null : { classe: 'pago', meu: 0, html: `<div class="pago-quem">${[pag, rec].filter(i => i >= 0).map(i => ficha(i, 30)).join('')}<span>${esc(pag < 0 ? `${Quem(rec)} recebeu do banco` : `${Quem(pag)} pagou ${rec >= 0 ? `a ${quem(rec)}` : 'ao banco'}`)}</span></div><div class="pago-rs"><b>${rs(v)}</b><span>${esc(por)}</span></div>` };
    const entra = meu > 0, outro = entra ? pag : rec;
    const titulo = juntos ? (rec >= 0 ? `Pix para ${nm0(rec)}` : 'Pix para o banco') : entra ? 'Pix recebido' : 'Pix enviado';
    const deQuem = juntos ? (pag >= 0 ? `De ${nm0(pag)}` : 'Do banco') : entra ? (outro >= 0 ? `De ${nm0(outro)}` : 'Do banco') : outro >= 0 ? `Para ${nm0(outro)}` : 'Para o banco';
    const contam = (juntos ? [rec, pag] : [eu]).filter(i => i >= 0 && S.vivo[i]);
    return { classe: `pago pix ${entra ? 'entra' : 'sai'}${proprio ? ' curto' : ''}`, meu, html:
      `<span class="pix-ic">${desenho(entra ? 'entra' : 'sai', 30)}</span><div class="pix-v"><span>${esc(titulo)}</span><b>${rs(v)}</b></div>` +
      `<p class="pix-de">${(juntos ? pag : outro) >= 0 ? ficha(juntos ? pag : outro, 26) : ''}<span><b>${esc(deQuem)}</b>${esc(por)}</span></p>` +
      `<p class="pix-saldo">${contam.map(i => `<span data-conta="${i}">${mini(i, 'x' + ++avisos)}<span>${juntos ? `Saldo de ${nm(i)}` : 'Seu saldo'} ${saldo(i)}</span></span>`).join('')}</p>` };
  }
  const falta = (fs, titulo, v, por, meu) => ({ classe: 'pago falta', meu: meu ? 1 : 0, html: `<div class="pago-quem">${fs.filter(i => i >= 0).map(i => ficha(i, 30)).join('')}<span>${esc(titulo)}</span></div><div class="pago-rs">${v ? `<b>${v}</b>` : ''}<span>${esc(por)}</span></div>` });

  /* ---------- o cartão de cada pessoa (o desenho e o 3D estão em cartao.js) ---------- */

  // A faixa do painel: o cartão pequeno, o nome, a situação e o saldo. Um toque abre o cartão em 3D.
  const faixa = (i, situacao) => `<button type="button" class="cartao" data-a="cartao" data-x="${i}" data-dono="${i}" data-conta="${i}" aria-label="${nm(i)}, ${situacao ? situacao + ', ' : ''}saldo ${rs((J.vis || J.S).saldo[i])}. Ver o cartão">${mini(i, 'p' + i)}<span class="cart-quem"><span${J.S.eq[i].nome.length > 10 ? ' class="fino"' : ''}>${nm(i)}</span><em>${situacao || 'Ver o cartão'}</em></span>${saldo(i)}</button>`;
  // O cartão pequeno que abre o grande, na gaveta das cartinhas.
  const abreCartao = i => `<button type="button" class="cart-abre" data-a="cartao" data-x="${i}" aria-label="Ver o cartão de ${nm(i)}">${mini(i, 't' + i)}</button>`;
  // O cartão grande, por cima de tudo. O saldo fica vazio aqui e quem escreve é a Conta: assim um pagamento que chega não refaz o cartão debaixo do dedo.
  const cartao = i => `<div class="veu cart-veu" data-a="fecha-fora"><div class="caixa cart-caixa" role="dialog" aria-modal="true" aria-labelledby="caixa-t" tabindex="-1" data-conta="${i}"><h2 id="caixa-t">Cartão de ${nm(i)}</h2>${Cartao.html(J.S.eq[i].peca, J.S.eq[i].nome, i)}<p class="cart-dica">Arraste para girar</p><p class="cart-saldo"><span>Saldo</span><b data-saldo="${i}"></b><em class="cart-mais"></em></p><div class="duas">${b('claro', 'vira-cartao', 'Virar')}${b('claro', 'fecha', 'Fechar')}</div></div></div>`;

  /* ---------- a hora de pagar ---------- */

  // De quem, neste aparelho, é a conta que espera: num aparelho só, de quem a mesa espera; no celular de cada um, a da própria pessoa.
  const daqui = () => { const q = J.modo === 'juntos' ? M.esperado(J.S) : J.eu; return q >= 0 && J.possoJogar(q) ? q : -1; };
  const contasDaqui = () => { const q = J.S.fase === 'cobranca' ? daqui() : -1; return q < 0 ? [] : M.aPagar(J.S, q); };
  // A conta que a pessoa daqui ainda não tem como pagar, ou null.
  const semSaldo = () => { const S = J.S, q = ['divida', 'cobranca'].includes(S.fase) ? daqui() : -1; return q < 0 || contasDaqui().length ? null : S.dividas.find(d => d.de === q) || null; };
  const aQuem = d => d.para >= 0 ? `a ${nm(d.para)}` : 'ao banco';
  const total = v => v.reduce((t, d) => t + d.valor, 0);
  const textoPagar = v => v.length === 1 ? `Pagar ${rs(v[0].valor)} ${aQuem(v[0])}` : `Pagar ${rs(total(v))} a ${v.length} participantes`;
  const botaoPagar = v => `<button type="button" class="b pagar" data-a="quitar" data-x="${v[0].id}"${J.pedido ? ' disabled' : ''}>${textoPagar(v)}</button>`;

  function painelPagar(v) {
    const d = v[0], q = d.de;
    return `<div class="cobra"><span>${esc(v.length === 1 ? motivoDa(d) : `${motivoDa(d)}: ${rs(d.valor)} para cada um`)}</span><b>${rs(total(v))}</b><em>${v.length === 1 ? `${ficha(d.para, 26)}Para ${nm(d.para)}` : `Para ${junta(v.map(x => nm(x.para)))}`}</em></div>${botaoPagar(v)}<p class="tranca-txt">${desenho('cadeado', 18)}${J.modo === 'juntos' ? `${nm(q)}, a` : 'A'} partida segue depois do pagamento.</p>`;
  }
  function esperando() {
    const S = J.S, devem = S.eq.map((_, i) => i).filter(i => S.vivo[i] && M.aPagar(S, i).length), d = M.aPagar(S, devem[0])[0];
    const sub = devem.length > 1 ? 'Cada um paga no próprio celular.' : `${rs(total(M.aPagar(S, devem[0])))} ${M.aPagar(S, devem[0]).length > 1 ? 'no total' : d.para === J.eu && J.modo !== 'juntos' ? 'para você' : `para ${nm(d.para)}`}. ${esc(motivoDa(d))}.`;
    const fora = devem.filter(i => J.fora(i));
    return J.dito2(`Esperando ${junta(devem.map(nm))} pagar`, sub + (fora.length ? ` ${junta(fora.map(nm))} ${fora.length > 1 ? 'estão' : 'está'} com o jogo fechado ou a tela apagada.` : ''));
  }
  // Quanto dá para juntar: com as obras, e com as hipotecas depois delas.
  function daParaJuntar(i) {
    const S = J.S, obras = M.TITULOS.reduce((t, c) => t + (S.dono[c] === i && S.obra[c] ? S.obra[c] * M.valorVenda(c) : 0), 0);
    return { obras, hipotecas: M.alcance(S, i) - M.livre(S, i) - obras };
  }
  const barra = d => { const tem = Math.min(d.valor, J.S.saldo[d.de]); return `<span class="junta" role="img" aria-label="Tem ${rs(tem)} de ${rs(d.valor)}"><i style="width:${Math.round(100 * tem / d.valor)}%"></i></span>`; };
  function painelSemSaldo(d) {
    const S = J.S, q = d.de, juntos = J.modo === 'juntos', falta = d.valor - S.saldo[q], r = daParaJuntar(q), da = M.alcance(S, q) >= d.valor;
    const saida = (x, icone, t, sub, off) => `<button type="button" class="saida" data-a="${x === 'negociar' ? 'abre' : 'juntar'}" data-x="${x}"${off ? ' disabled' : ''}>${icone}<b>${t}</b><span>${sub}</span></button>`;
    return `<div class="cobra sem"><span>${esc(motivoDa(d))}, ${rs(d.valor)} ${aQuem(d)}</span><b>${falta === 1 ? 'Falta' : 'Faltam'} ${rs(falta)}</b>${barra(d)}</div>` +
      `<div class="saidas">${saida('vender', Arte.casinha(3, 15), 'Vender construção', r.obras ? `Até ${rs(r.obras)}` : 'Nenhuma', !r.obras)}${saida('hipotecar', Arte.traco('titulos', 24), 'Hipotecar', r.hipotecas ? `Até ${rs(r.hipotecas)}` : 'Nada livre', !r.hipotecas)}${saida('negociar', Arte.traco('troca', 24), 'Negociar', 'Com os outros')}</div>` +
      (da ? '' : `<p class="nota centro">Vendendo e hipotecando tudo, ainda falta. Só uma negociação resolve${juntos ? '' : ' a sua conta'}.</p>`) +
      (S.fase === 'divida' && S.dividas[0].de === q ? b('liso perigo', 'falir', 'Declarar falência', S.tk) : '');
  }
  // O painel das duas fases de conta. Devolve '' se a mesa está em outra coisa.
  function painel() {
    const S = J.S;
    if (S.fase !== 'cobranca' && S.fase !== 'divida') return '';
    const v = contasDaqui(), d = v.length ? null : semSaldo();
    if (v.length) return painelPagar(v);
    if (d) return painelSemSaldo(d);
    if (J.modo !== 'juntos' && !J.possoJogar(J.eu) && S.dividas.some(x => x.de === J.eu)) return J.dito2('Falta o seu pagamento', 'Esperando a ligação com a mesa.');
    if (S.fase === 'cobranca') return esperando() + J.esperaMaquina();
    const x = S.dividas[0];
    return J.dito2(`${nm(x.de)} precisa juntar ${rs(x.valor)}`, `Para pagar ${x.para >= 0 ? nm(x.para) : 'o banco'}.${J.fora(x.de) ? ` ${nm(x.de)} está com o jogo fechado ou a tela apagada.` : ''}`) + J.esperaMaquina();
  }

  // A gaveta de juntar dinheiro: o que dá para vender e hipotecar, com quanto entra em cada toque, e o botão Pagar assim que der.
  const juntarVale = () => !!semSaldo() || contasDaqui().length > 0;
  function gJuntar(parte) {
    const S = J.S, v = contasDaqui(), d = v[0] || semSaldo(), q = d.de, falta = Math.max(0, d.valor - S.saldo[q]), espera = J.pedido && J.pedido.casa !== undefined;
    const comObra = M.GRUPOS.map((g, k) => ({ g, k })).filter(({ g }) => S.dono[g[0]] === q && g.some(c => S.obra[c]));
    const vender = comObra.length ? `<section class="grupo" style="--c:var(--tinta);--t:#fff"><h3>Vender construção<span>Volta metade</span></h3>${comObra.map(({ g, k }) => `<div class="vende"><b>${esc(J.grupo(k))}</b>${J.tresObras(k)}<button type="button" class="mini" data-a="desce" data-x="${k}">Vender uma obra +${rs(M.valorVenda(g[0]))}</button></div>`).join('')}</section>` : '';
    const livres = M.TITULOS.filter(c => S.dono[c] === q && !S.hip[c] && !M.grupoComObra(S, c)), presas = M.TITULOS.some(c => S.dono[c] === q && M.grupoComObra(S, c));
    const hipotecar = livres.length ? `<section class="grupo" style="--c:var(--tinta);--t:#fff"><h3>Hipotecar<span>Para de cobrar aluguel</span></h3><div class="tits">${livres.map(c => `<div class="vaga-t">${J.cartinha(c)}${J.botaoHipoteca(c, q)}</div>`).join('')}</div>${presas ? '<p class="nota">Cidade com construção só entra aqui depois de vender as obras dela.</p>' : ''}</section>` : '';
    return { titulo: v.length ? 'Já dá para pagar' : 'Juntar dinheiro',
      corpo: `<div class="cobra sem"><span>${esc(motivoDa(d))}, ${rs(d.valor)} ${aQuem(d)}</span><b>${v.length ? `Saldo ${rs(S.saldo[q])}` : `${falta === 1 ? 'Falta' : 'Faltam'} ${rs(falta)}`}</b>${barra(d)}</div>${espera ? '<p class="nota centro" role="status">Mandando a jogada.</p>' : ''}${parte === 'vender' ? vender + hipotecar : hipotecar + vender}${vender || hipotecar ? '' : '<p class="vazio">Não há o que vender nem hipotecar.</p>'}`,
      pe: v.length ? botaoPagar(v) : b('claro', 'abre', 'Negociar com os outros', 'negociar') };
  }

  return { Conta, aviso, saldo, faixa, abreCartao, cartao, painel, contasDaqui, semSaldo, textoPagar, gJuntar, juntarVale, total };
};
window.Banco.Conta = Conta;
})();
