// Consertos da rede, com o armazenamento dividido entre as abas do mesmo aparelho, como no celular de verdade.
// uso: node teste/abas.js [quais]
const L = require('./bancada.js'); const { M, F, est, dorme, espera } = L;
let ruins = 0; const ok = (v, m) => { console.log((v ? 'passou  ' : 'FALHOU  ') + m); if (!v) ruins++; return v; };
// armazenamento de um aparelho: as abas leem e gravam no mesmo lugar, e a gravação avisa as outras (acordadas) com o evento storage
function aparelho(inicio = {}) {
  const mapa = new Map(Object.entries(inicio)); const janelas = new Set();
  const antes2 = w => {
    janelas.add(w);
    const avisa = (key, newValue) => { for (const o of janelas) if (o !== w && !o.__gelo) setTimeout(() => { try { o.dispatchEvent(new o.StorageEvent('storage', { key, newValue })); } catch { /* fechou */ } }, 5); };
    const s = { getItem: k => mapa.has(k) ? mapa.get(k) : null, setItem(k, v) { mapa.set(k, String(v)); avisa(k, String(v)); }, removeItem(k) { mapa.delete(k); avisa(k, null); }, key: i => [...mapa.keys()][i], get length() { return mapa.size; } };
    Object.defineProperty(w, 'localStorage', { configurable: true, value: s });
  };
  return { mapa, antes2 };
}
const semGuardado = m => { const g = {}; return g; };
async function mesa(S, ng, nm) {                               // como mesaEm, mas com armazenamento dividido
  const original = L.celular; void original; void semGuardado;
  const m = await L.mesaEm(S, ng, nm, null); return m;
}
const avis = p => (p.d.querySelector('#avisos').textContent + ' ' + (p.d.querySelector('#palco-avisos') || { textContent: '' }).textContent).replace(/\s+/g, ' ').trim();
const nome = (p, x) => p.escreve('#campo-nome', x);
async function cria(chave, nm, o) { const p = await L.celular(chave, o); await p.toca('[data-a=ir][data-x=rede]'); nome(p, nm); await p.toca('[data-a=cria]'); await p.toca('[data-a=tam][data-x=curta]'); return p; }
async function entra(chave, nm, cod, o = {}) { const p = await L.celular(chave, o); if (!p.tem('#campo-cod')) await p.toca('[data-a=ir][data-x=rede]'); nome(p, nm); p.escreve('#campo-cod', cod); await p.toca('[data-a=entra]'); return p; }
const casos = {
  async abasDono() {                                           // a dona tem duas abas: a velha dorme, a nova joga, ela volta para a velha
    const ap = aparelho(); const a1 = await cria('d1', 'Ana', { antes2: ap.antes2 }); const cod = a1.sala().cod;
    const b = await entra('d2', 'Beto', cod); const c = await entra('d3', 'Caio', cod); await espera(() => a1.sala().gente.length === 3, 5000);
    await a1.toca('[data-a=comeca-rede]'); await espera(() => est(b) && est(c), 5000); const m = { c: [a1, b, c] };
    await L.joga(m, 4, 'antes da 2ª aba'); a1.congela(); const vA = est(a1).v;
    const a2 = await L.celular('d1x', { hash: cod, antes2: ap.antes2 }); m.c[0] = a2;
    ok(await espera(() => est(a2) && a2.w.PERFIL.pares() === 2 && L.iguais(m), 9000), 'a 2ª aba da dona assumiu a mesa');
    await L.joga(m, 6, 'na 2ª aba'); await L.sincro(m, 5000, 'd'); const vN = est(a2).v;
    a2.congela(); a1.acorda(); await dorme(12000 / F);
    ok(vN > vA && est(b).v >= vN && est(c).v >= vN, `convidados não voltam para trás (aba velha v${vA}, nova v${vN}, convidados v${est(b).v} e v${est(c).v})`);
    ok(JSON.parse(ap.mapa.get('perfil-virada/rede')).P.S.v >= vN, 'o guardado não voltou para trás: v' + JSON.parse(ap.mapa.get('perfil-virada/rede')).P.S.v);
    if (ok(/aberto em outra aba/.test(a1.texto()) && a1.tem('[data-a=usa-aqui]'), 'a aba velha parou e explica: ' + a1.texto().slice(0, 90))) {
      await a1.toca('[data-a=usa-aqui]'); m.c[0] = a1;
      ok(await espera(() => est(a1) && est(a1).v >= vN && a1.w.PERFIL.pares() === 2 && L.iguais(m), 14000), 'Usar nesta aba retoma a mesa mais nova');
      ok(await L.joga(m, 5, 'de volta à 1ª') , 'a partida segue na 1ª aba');
      a2.acorda(); await dorme(3000 / F); ok(/aberto em outra aba/.test(a2.texto()), 'agora é a 2ª que para'); ok(await L.joga(m, 3, 'com a 2ª parada'), 'e a partida segue');
    }
    L.fechaTudo(m); L.fechaTudo({ c: [a1, a2] });
  },
  async abasVivas() {                                          // duas abas acordadas ao mesmo tempo, da dona e de um convidado
    const ap = aparelho(); const a1 = await cria('v1', 'Ana', { antes2: ap.antes2 }); const cod = a1.sala().cod; const ab = aparelho();
    const b1 = await entra('v2', 'Beto', cod, { antes2: ab.antes2 }); await espera(() => a1.sala().gente.length === 2, 5000);
    await a1.toca('[data-a=comeca-rede]'); await espera(() => est(b1), 5000);
    const a2 = await L.celular('v1x', { hash: cod, antes2: ap.antes2 }); await dorme(3000 / F);
    ok(/aberto em outra aba/.test(a1.texto()) && !a1.d.querySelector(L.CONTROLES), 'dona com duas abas vivas: a velha para na hora');
    const m = { c: [a2, b1] }; ok(await espera(() => L.iguais(m) && a2.w.PERFIL.pares() === 1, 8000) && await L.joga(m, 5, 'aba nova da dona'), 'a família segue a aba nova');
    const b2 = await L.celular('v2x', { hash: cod, antes2: ab.antes2 }); await dorme(3000 / F); m.c[1] = b2;
    ok(/aberto em outra aba/.test(b1.texto()), 'convidado com duas abas: a velha para'); ok(await espera(() => est(b2) && L.iguais(m), 8000) && await L.joga(m, 6, 'aba nova do convidado'), 'as jogadas da aba nova do convidado valem');
    L.fechaTudo(m); L.fechaTudo({ c: [a1, b1] });
  },
  async perdeuGravacao() {                                     // o celular da dona apagou antes de gravar as últimas jogadas: a mesa volta de quem a tem
    const S = L.estadoNa('numero', 'dono', 3, 0, 'pg'); const m = await L.mesaEm(S, 3, 0); await L.sincro(m, 5000, 'pg'); const g0 = m.c[0].guardado();
    await L.joga(m, 4, 'pg'); await L.sincro(m, 4000, 'pg2'); const v = est(m.c[1]).v; L.fechaTudo({ c: [m.c[0]] });
    m.c[0] = await L.celular(m.cod + '0', { hash: m.cod, guardado: g0 });
    const baixo = []; const t = setInterval(() => m.c.slice(1).forEach(p => baixo.push(est(p) && est(p).v)), 20);
    ok(await espera(() => L.iguais(m) && est(m.c[0]).v >= v, 16000 / 2), `ela recebe de volta a mesa mais nova: era v${v}, ficou v${est(m.c[0]).v}`); ok(await L.joga(m, 5, 'pg3'), 'e a partida segue'); clearInterval(t);
    ok(baixo.every(x => x >= v), 'nenhum convidado viu versão menor'); L.fechaTudo(m);
  },
  async atrasado() {                                           // some antes do começo, guarda o lugar
    const h = await cria('ah', 'Ana'); const cod = h.sala().cod; const g = await entra('ag', 'Beto', cod); const x = await entra('ax', 'Caio', cod); await espera(() => h.sala().gente.length === 3, 4000);
    x.congela(); await dorme(16000 / F); ok(h.sala().gente.length === 3 && /Caio fora/.test(h.texto()) && !/fora/.test(g.texto()), 'quem sumiu continua na lista, marcado só para a dona');
    await h.toca('[data-a=comeca-rede]'); await dorme(1000 / F); x.acorda(); ok(await espera(() => est(x) && x.w.PERFIL.assento() === 2, 8000), 'Caio volta e tem o lugar dele');
    // volta para a sala de espera no meio da partida
    const m = { c: [h, g, x] }; await L.sincro(m, 4000, 'atr'); await L.joga(m, 3, 'atr'); await h.toca('[data-a=menu]'); ok(h.tem('.folha [data-a=volta-sala]'), 'menu da dona tem Voltar para a sala de espera'); ok(!g.d.querySelector('[data-a=volta-sala]'), 'convidado não tem');
    if (h.tem('.folha [data-a=volta-sala]')) {
      await g.toca('[data-a=menu]'); await h.toca('.folha [data-a=volta-sala]'); ok(/Acabar e voltar/.test(h.texto()) && est(h), 'pede confirmação'); await h.toca('.folha [data-a=confirma]');
      ok(await espera(() => [h, g, x].every(p => p.tela() === 'sala' && !est(p)), 5000), 'todos voltam para a sala'); ok(!g.d.querySelector('.veu'), 'menu aberto do convidado fechou'); const d = await entra('ad', 'Dora', cod); ok(await espera(() => h.sala().gente.length === 4, 5000), 'quem ficou de fora entra');
      d.congela(); await dorme(82000 / F); ok(h.sala().gente.length === 4 && [g, x].every(p => p.sala().gente.length === 4 && !/fora/.test(p.texto())), 'fora por mais de um minuto continua na lista, e os outros não notam'); await h.toca([...h.d.querySelectorAll('[data-a=tira]')].pop()); await dorme(700); if (h.tem('.folha [data-a=confirma]')) await h.toca('.folha [data-a=confirma]'); ok(await espera(() => h.sala().gente.length === 3, 4000), 'a dona tira quem não volta'); await h.toca('[data-a=comeca-rede]'); ok(await espera(() => [h, g, x].every(p => est(p) && est(p).fase === 'sorteio'), 5000), 'nova partida começa em todos'); ok(await L.joga(m, 4, 'atr2'), 'e anda'); L.fechaTudo({ c: [d] });
    }
    L.fechaTudo(m);
  },
  async lugar() {                                              // chegou depois do começo: a dona dá o lugar da máquina, com um toque
    const h = await cria('lh', 'Ana'); const cod = h.sala().cod; const g = await entra('lg', 'Beto', cod); await espera(() => h.sala().gente.length === 2, 4000); await h.toca('[data-a=sala-robo][data-x="1"]'); await h.toca('[data-a=comeca-rede]'); await espera(() => est(g), 4000);
    const d = await entra('ld', 'Dora', cod); await espera(() => est(d) && h.tem('[data-a=da-lugar]'), 6000); ok(d.w.PERFIL.assento() < 0 && !d.d.querySelector(L.CONTROLES), 'quem chegou depois só assiste até a dona autorizar'); ok(!g.d.querySelector('[data-a=da-lugar]'), 'convidado não pode dar lugar');
    if (ok(h.tem('[data-a=da-lugar]'), 'a dona vê: ' + avis(h))) {
      await h.toca('[data-a=da-lugar]'); const m = { c: [h, g, d] }; ok(await espera(() => est(d) && d.w.PERFIL.assento() === 2 && est(d).eq[2].tipo === 'gente' && est(d).eq[2].nome === 'Dora' && L.iguais(m), 5000), 'Dora tem o lugar 3, e ele agora é de gente'); ok(h.sala().maquinas === 0 && h.sala().gente.length === 3, 'a sala conta 3 pessoas e nenhuma máquina');
      let rob = 0; for (let k = 0; k < 14; k++) { await L.lance(m, 'lugar'); L.olhos(m, 'lugar'); rob += h.tem('[data-a=ja]') ? 1 : 0; } ok(!rob, 'nenhuma jogada de máquina depois'); await L.sincro(m, 4000, 'lugar fim'); L.fechaTudo(m);
    } else L.fechaTudo({ c: [h, g, d] });
  },
  async tirar() {
    const h = await cria('th', 'Ana'); const cod = h.sala().cod; const g = await entra('tg', 'Estranho', cod); await espera(() => h.sala().gente.length === 2, 4000); ok(!g.d.querySelector('[data-a=tira]'), 'convidado não pode tirar ninguém');
    if (ok(h.tem('[data-a=tira]'), 'a dona tem Tirar')) { await h.toca('[data-a=tira]'); ok(h.sala().gente.length === 2 && /Tirar Estranho da sala/.test(h.texto()), 'pede confirmação'); await h.toca('.folha [data-a=confirma]'); ok(await espera(() => h.sala().gente.length === 1 && g.tela() === 'rede' && /tirou este celular/.test(g.texto()), 5000), 'saiu da lista e o celular dele explica'); await dorme(6000 / F); ok(h.sala().gente.length === 1, 'não volta sozinho'); await g.toca('[data-a=entra]'); ok(await espera(() => h.sala().gente.length === 2 && g.tela() === 'sala', 5000), 'se foi engano, entra de novo com o código'); }
    L.fechaTudo({ c: [h, g] });
  },
  async outroNavegador() {                                     // saiu e entrou por outro navegador, com o mesmo nome: não fica preso
    const h = await cria('oh', 'Ana'); const cod = h.sala().cod; const g = await entra('og', 'Beto', cod); await espera(() => h.sala().gente.length === 2, 4000); L.fechaTudo({ c: [g] }); await dorme(12000 / F); const g2 = await entra('og2', 'beto', cod); ok(await espera(() => h.sala().gente.length === 2 && !h.sala().gente[1].fora && g2.tela() === 'sala', 5000), 'Beto voltou por outro navegador e ficou no mesmo lugar'); L.fechaTudo({ c: [h, g2] });
  },
  async avisos() {                                             // dona some na sala de espera; quem cai com o tabuleiro aberto
    const h = await cria('eh', 'Ana'); const cod = h.sala().cod; const g = await entra('eg', 'Beto', cod); await espera(() => h.sala().gente.length === 2 && g.sala(), 4000); h.congela(); await dorme(14000 / F); ok(!avis(g) && !/fora|saiu/.test(g.texto()), 'na sala de espera, o convidado não fica sabendo que a dona saiu'); h.acorda(); ok(await espera(() => h.w.PERFIL.papel().guarda, 6000) && !avis(g), 'nem que ela voltou'); L.fechaTudo({ c: [h, g] });
    const S = L.estadoNa('fimRodada', 'convidado', 3, 0, 'pf'); const m = await L.mesaEm(S, 3, 0); await L.sincro(m, 4000, 'pf'); const i = M.quemSegue(S); await m.c[0].toca('[data-a=ver-andar]'); await dorme(1000 / F); L.fechaTudo({ c: [m.c[i]] }); m.c[i].morto = true;
    ok(await espera(() => m.c[0].tem('[data-a=assume]'), 45000 / F), 'com o tabuleiro aberto, a dona vê o botão de a máquina assumir'); if (m.c[0].tem('[data-a=assume]')) { const v = est(m.c[0]).v; ok(m.c[0].w.document.body.classList.contains('travado'), 'e ele nasce travado'); m.c[0].dedo('[data-a=assume]'); ok(est(m.c[0]).v === v, 'toque no mesmo instante não vale'); await m.c[0].toca('[data-a=assume]'); ok(est(m.c[0]).eq[i].tipo === 'maquina', 'depois vale'); } L.fechaTudo(m);
  },
  async naoChegou() {                                          // a jogada não chega em 12 s: quando a ligação volta, o texto está no campo
    const S = L.estadoNa('palpite', 'convidado', 3, 0, 'nc'); const m = await L.mesaEm(S, 3, 0); await L.sincro(m, 4000, 'nc'); const p = m.c[S.vez]; await dorme(700 / F); p.escreve('#palpite', 'meu palpite'); L.buraco(p.chave); p.dedo('form.palpite button[type=submit]'); await dorme(13500 / F); ok(!p.d.querySelector(L.CONTROLES) && /Voltando para a partida/.test(p.texto()), 'sem ligação, nenhum botão que vá falhar'); L.comNet(p.chave); await espera(() => p.tem('#palpite'), 6000);
    ok(p.tem('#palpite') && p.um('#palpite').value === 'meu palpite', 'o texto voltou ao campo'); await p.toca('[data-a=menu]').catch(() => {}); L.comNet(p.chave); L.fechaTudo(m);
  },
};
(async () => {
  await L.liga(); const so = process.argv[2] ? process.argv[2].split(',') : Object.keys(casos);
  for (const k of so) { console.log('- ' + k); try { await casos[k](); } catch (e) { ok(false, k + ' quebrou: ' + String(e.message).slice(0, 200)); } }
  console.log(ruins || L.falhas.length ? `FALHAS ${ruins} e ${L.falhas.length} da bancada` : 'NOVOS OK'); process.exit(ruins || L.falhas.length ? 1 : 0);
})();
