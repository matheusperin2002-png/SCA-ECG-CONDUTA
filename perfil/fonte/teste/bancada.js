// Bancada: corretores locais, celulares em jsdom, congelamento de tela (iPhone em 2º plano), cortes e buracos de rede, atraso/duplicata/ordem trocada.
const path = require('path'), http = require('http');
const { abre, dorme, NM } = require('./arnes.js');
const M = require('../src/motor.js'), R = require('../src/robo.js'), Sala = require('../src/rede.js');
const { WebSocketServer } = require(path.join(NM, 'ws'));
const { Duplex } = require('stream'); const mp = require(path.join(NM, 'mqtt-packet'));
const cartas = require('../cartas/todas.json');
const ctx = { cartas: Object.fromEntries((Array.isArray(cartas) ? cartas : cartas.cartas).map(c => [c.id, c])) };
const F = +process.env.F || 8;
// dist/unico com o tabuleiro falso e sem three.js, para abrir muitos celulares simulados
const leve = (fonte, nome) => {
  const fs = require('fs'); const dir = path.join(__dirname, 'saida', nome + process.pid); fs.mkdirSync(dir, { recursive: true });
  const falso = fs.readFileSync(path.join(__dirname, 'tabuleiro-falso.js'), 'utf8');
  const partes = fs.readFileSync(fonte, 'utf8').split(/(?=<script>)/).map(p => {
    const resto = p.slice(p.indexOf('</script>') + 9);
    if (p.includes('//# sourceURL=three.min.js')) return resto;
    return p.includes('//# sourceURL=tabuleiro.js') ? `<script>\n${falso}\n//# sourceURL=tabuleiro.js\n</script>${resto}` : p;
  });
  fs.writeFileSync(path.join(dir, 'index.html'), partes.join('')); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const LEVE = leve(process.env.PAGINA || path.join(__dirname, '..', 'dist', 'unico', 'index.html'), 'leve');
const CONTROLES = '[data-a=numero],[data-a=escolher],[data-a=ok],[data-a=passar],[data-a=desistir],[data-a=julgar],[data-a=seguir],[data-a=sortear],#palpite,form.palpite';
const falhas = []; const conta = {};
const mais = (k, n = 1) => { conta[k] = (conta[k] || 0) + n; };
const falha = m => { falhas.push(m); if (falhas.length < 40) console.log('FALHA', m); };
async function espera(f, ms, msg) { const fim = Date.now() + ms; while (Date.now() < fim) { try { if (f()) return true; } catch { /**/ } await dorme(12); } if (msg) falha(typeof msg === 'function' ? msg() : msg); return false; }

const rede = {};                                               // politica por aparelho: rede['ana'] = {A:'ok'|'fora'|'buraco', B:...}
const pol = (quem, s) => (rede[quem] && rede[quem][s]) || 'ok';
const soquetes = new Set();
const caos = { liga: false, atraso: 0, dup: 0, perde: 0 };
async function servico(nome) {
  const { Aedes } = await import(path.join(NM, 'aedes', require(path.join(NM, 'aedes', 'package.json')).main || 'aedes.js'));
  const b = Aedes.createBroker ? await Aedes.createBroker() : new Aedes();
  b.authorizeForward = (c, p) => {                             // perde, duplica e atrasa (fora de ordem) na entrega
    if (!caos.liga || p.__x) return p;
    const manda = ms => setTimeout(() => { if (!c.closed && c.conn && c.conn.writable) c.conn.write(mp.generate({ cmd: 'publish', topic: p.topic, payload: p.payload, qos: 0, retain: false, dup: false })); }, ms);
    if (Math.random() < caos.perde) return null;
    manda(Math.random() * caos.atraso);
    if (Math.random() < caos.dup) manda(Math.random() * caos.atraso * 2);
    return null;
  };
  const srv = http.createServer(); const st = { nome, b, vivo: true, ligacoes: 0 };
  new WebSocketServer({ server: srv }).on('connection', (s, req) => {
    const quem = decodeURIComponent(req.url.slice(1)); st.ligacoes++; mais('ligacoes');
    if (!st.vivo || pol(quem, nome) === 'fora') { s.terminate(); return; }
    const d = new Duplex({ read() {}, write(x, e, ok) { if (pol(quem, nome) === 'ok' && s.readyState === 1) s.send(x, () => ok()); else ok(); }, final(ok) { s.close(); ok(); } });
    s.on('message', x => { if (pol(quem, nome) === 'ok') d.push(x); });
    s.on('close', () => { soquetes.delete(o); d.push(null); d.destroy(); }); s.on('error', () => {}); d.on('error', () => {});
    const o = { quem, nome, s }; soquetes.add(o); b.handle(d);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  st.url = `ws://127.0.0.1:${srv.address().port}`;
  st.derruba = () => { st.vivo = false; for (const o of soquetes) if (o.nome === nome) o.s.terminate(); };
  st.volta = () => { st.vivo = true; };
  return st;
}
const corta = (quem, s) => { for (const o of soquetes) if (o.quem === quem && (!s || o.nome === s)) o.s.terminate(); };
const semNet = quem => { rede[quem] = { A: 'fora', B: 'fora' }; corta(quem); };
const comNet = quem => { delete rede[quem]; };
const buraco = quem => { rede[quem] = { A: 'buraco', B: 'buraco' }; };

let A, B;
async function liga() { A = await servico('A'); B = await servico('B'); return { A, B }; }
async function celular(chave, o = {}) {
  const pg = await abre({
    saida: 'unico', pasta: LEVE, relogio: null, escala: F, url: 'https://jogo.teste/index.html' + (o.hash ? '#' + o.hash : ''), ...o,
    antes(w) {
      w.PERFIL_SERVICOS = [`${A.url}/${encodeURIComponent(chave)}`, `${B.url}/${encodeURIComponent(chave)}`];
      let real; Object.defineProperty(w, 'mqtt', { configurable: true, set(v) { real = { ...v, connect: (u, x) => { const c = v.connect(u, { ...x, timerVariant: 'native' }); (w.__cl = w.__cl || []).push(c); return c; } }; }, get: () => real });
      const st = w.setTimeout, si = w.setInterval; w.__gelo = false; w.__fila = [];
      const g = f => () => { if (w.__gelo) { if (!w.__fila.includes(f)) w.__fila.push(f); } else f(); };
      w.setTimeout = (f, ms, ...a) => st(g(() => f(...a)), ms); w.setInterval = (f, ms, ...a) => si(g(() => f(...a)), ms);
      let oculto = false; Object.defineProperty(w.document, 'hidden', { configurable: true, get: () => oculto }); w.__oculto = v => { oculto = v; };
      if (o.antes2) o.antes2(w);
    },
  });
  pg.chave = chave;
  // iPhone em 2º plano: some da tela, relógios param e a rede fica muda; na volta os soquetes estão mortos (ou zumbis)
  pg.congela = () => { pg.w.__oculto(true); pg.w.document.dispatchEvent(new pg.w.Event('visibilitychange')); pg.w.__gelo = true; buraco(chave); };
  pg.acorda = (zumbi = false, timersAntes = false) => {
    const solta = () => { pg.w.__gelo = false; const q = pg.w.__fila; pg.w.__fila = []; for (const f of q) f(); };
    if (zumbi) { const m = new Set([...soquetes].filter(o => o.quem === chave)); delete rede[chave]; for (const o of m) { const s = o.s; s.removeAllListeners('message'); s.send = (x, cb) => cb && cb(); } } else { comNet(chave); corta(chave); }
    pg.w.__oculto(false);
    if (timersAntes) solta();
    pg.w.document.dispatchEvent(new pg.w.Event('visibilitychange'));
    if (!timersAntes) solta();
  };
  return pg;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hexid = i => (i + 1).toString(16).padStart(2, '0').repeat(6);
const NOMES = ['Ana', 'Beto', 'Caio', 'Dora', 'Édu', 'Flávia', 'Gil', 'Hugo'];
let nSala = 0;
const novoCod = () => { let n = nSala++, s = ''; for (let i = 0; i < 4; i++) { s = Sala.LETRAS[n % 24] + s; n = n / 24 | 0; } return s; };

// Acha um estado real (jogando no motor) na fase pedida, com a vez de quem se quer. papel: 'dono' (assento 0) ou 'convidado'
function estadoNa(fase, papel, ng, nm, semente, extra) {
  for (let t = 0; t < 400; t++) {
    const rnd = M.sorteador([semente, fase, papel, t].join('|'));
    const eq = [...NOMES.slice(0, ng).map(nome => ({ nome, tipo: 'gente', cor: '#fff' })), ...R.NOMES.slice(0, nm).map(nome => ({ nome, tipo: 'maquina', cor: '#fff' }))];
    let S = M.nova({ eq, oral: false, tamanho: 'curta', nivel: 1, semente: semente + t, anf: 0 }, ctx);
    for (let k = 0; k < 250 && S.fase !== 'fim'; k++) {
      if (k > 3 && S.fase === fase) {
        const q = fase === 'numero' && extra === 'ficha' ? M.donosDeFicha(S).filter(i => S.eq[i].tipo === 'gente') : [M.quemAge(S).includes(S.vez) ? S.vez : M.quemAge(S)[0]];
        if (q.some(i => S.eq[i].tipo === 'gente' && (papel === 'dono') === (i === 0))) return S;
      }
      const j = R.pensa(S, ctx); let a, q, o;
      if (j) { a = j.acao; q = j.quem; o = 'maquina'; } else {
        o = 'gente'; const ag = M.quemAge(S).filter(i => S.eq[i].tipo === 'gente'); q = ag.includes(S.vez) ? S.vez : ag[0];
        const livre = S.carta ? [...Array(20)].map((_, i) => i + 1).filter(n => !S.carta.abertas.includes(n)) : [];
        const dono = M.donosDeFicha(S).find(i => S.eq[i].tipo === 'gente');
        a = { sorteio: { t: 'sortear' }, numero: { t: 'numero', n: livre[Math.floor(rnd() * livre.length)] }, escolha: { t: 'escolher', alvo: (S.vez + 1) % S.eq.length }, perdeu: { t: 'ok' }, julga: { t: 'julgar', certo: false }, bonusJulga: { t: 'julgar', certo: false }, fimRodada: { t: 'seguir' }, fimBonus: { t: 'seguir' } }[S.fase];
        if (S.fase === 'numero' && dono !== undefined && rnd() < 0.5) { a = { t: 'ficha' }; q = dono; }
        if (S.fase === 'palpite' || S.fase === 'palpiteFicha') a = rnd() < 0.2 ? { t: 'palpite', texto: ctx.cartas[S.carta.id].r } : rnd() < 0.5 ? { t: 'palpite', texto: 'xyz qwe' } : { t: 'passar' };
        if (S.fase === 'bonusNumero') a = M.usadas(S) < 1 ? { t: 'numero', n: livre[0] } : { t: 'palpite', texto: 'xyz qwe' };
        a = { ...a, v: S.v };
      }
      const N = M.aplica(S, q, a, o, ctx); if (N === S) throw new Error('estadoNa ' + S.fase + JSON.stringify(a)); S = N;
    }
    if (fase === 'fim' && S.fase === 'fim') return S;
  }
  return null;
}
// Abre a sala inteira já nesta fase, como se todos tivessem recarregado.
async function mesaEm(S, ng, nm, quais) {
  const cod = novoCod();
  const base = nSala * 10;
  const ids = NOMES.slice(0, ng).map((_, i) => hexid((base + i) % 250));
  const P = { cod, h: ids[0], g: 1, gente: ids.map((id, i) => ({ id, nome: NOMES[i] })), maquinas: nm, op: { tamanho: 'curta', nivel: 1, cats: M.CATEGORIAS.slice(), virada: true }, recusas: {}, assentos: ids.concat(Array(nm).fill(null)), S };
  const guarda = (i) => ({ 'perfil-virada/id': JSON.stringify(ids[i]), 'perfil-virada/nome': JSON.stringify(NOMES[i]), 'perfil-virada/rede': JSON.stringify({ cod, anfitriao: i === 0, idAnfitriao: ids[0], P: i === 0 ? P : null, quando: 1 }) });
  const c = [];
  for (let i = 0; i < ng; i++) c.push(await celular(cod + i, { hash: cod, guardado: guarda(i) }));
  return { c, cod, ids, P, ng, nm, guarda };
}
const est = p => p.estado();
const vivos = m => m.c.filter(p => p && !p.morto && !p.dorme);
const iguais = m => { const e = vivos(m).map(est); return e.every(x => x && igual(x, e[0])); };
const sincro = (m, ms, msg) => espera(() => iguais(m), ms, msg && (() => `${msg}: celulares diferentes ${vivos(m).map(p => { const s = est(p); return s && s.v + s.fase; })}`));
const textoTudo = p => ['#topo', '#avisos', '#tela', '#camada', '#palco'].map(s => p.d.querySelector(s).innerHTML).join('\n');
const FECHADA = ['numero', 'escolha', 'perdeu', 'palpite', 'palpiteFicha', 'julga', 'bonusNumero', 'bonusJulga'];
function olhos(m, onde) {                                      // resposta e controles só com quem é de direito
  for (const p of vivos(m)) {
    const S = est(p); if (!S) continue; const eu = p.w.PERFIL.assento(); mais('olhadas');
    if (S.carta && FECHADA.includes(S.fase) && eu !== S.med) {
      const c = ctx.cartas[S.carta.id], h = textoTudo(p);
      const jaFoi = S.carta.abertas.some(n => { const it = S.carta.ordem[n - 1]; return it.d !== undefined && c.d[it.d][0].includes(c.r); }) || S.carta.palpites.some(x => x.t.includes(c.r));
      const eAnt = S.ant && ctx.cartas[S.ant.id].r === c.r;
      if (!jaFoi && !eAnt && new RegExp('[>"]' + c.r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[<"]').test(h)) falha(`${onde}: resposta ${c.r} no aparelho do assento ${eu} (${S.fase})`);
      if (h.includes(c.id)) falha(`${onde}: id da carta no HTML do assento ${eu}`);
    }
    if (!M.quemAge(S).includes(eu) && p.d.querySelector(CONTROLES)) falha(`${onde}: controle no aparelho do assento ${eu} em ${S.fase}`);
    if (p.tem('[data-a=ficha]') && !M.podePedir(S).includes(eu)) falha(`${onde}: botão da ficha azul no aparelho do assento ${eu} em ${S.fase}`);
    if (p.erros.length) falha(`${onde}: erro de script ${p.erros.splice(0).join('|').slice(0, 300)}`);
  }
}
// Uma jogada de verdade, tocada na tela de quem tem de agir. Devolve false se travou.
async function lance(m, onde, op = {}) {
  const h = m.c[0]; const S = est(h);
  if (S.fase === 'fim') return false;
  const ag = M.quemAge(S).filter(i => S.eq[i].tipo === 'gente');
  const andou = () => est(h).v > S.v;
  if (!ag.length || (S.fase === 'numero' && S.eq[S.vez].tipo === 'maquina')) { const ok = await espera(andou, 14000 / F * 2.5, onde + ': a máquina não jogou em ' + S.fase); mais('jogadasMaquina'); return ok; }
  const i = S.fase === 'numero' ? S.vez : ag[0]; const p = m.c[i];
  if (!p || p.morto || p.dorme) {
    if (!await espera(() => h.tem('[data-a=assume]') || andou(), 40000 / F * 1.5, `${onde}: ${NOMES[i]} fora do ar em ${S.fase} e nenhum botão para a máquina assumir; palco=${!h.d.querySelector('#palco').hidden}`)) return false;
    if (h.tem('[data-a=assume]')) { await h.toca('[data-a=assume]'); mais('assumiu'); if (op.aoAssumir) await op.aoAssumir(i); }
    return espera(andou, 4000, onde + ': assumir não andou');
  }
  if (!await espera(() => est(p) && est(p).v === S.v || andou(), 4000, () => `${onde}: ${NOMES[i]} não recebeu v${S.v} ${S.fase}, tem ${est(p) && est(p).v}`)) return false;
  await dorme(700 / F);
  for (let k = 0; k < 6 && !andou(); k++) {
    const x = Math.random();
    try {
      if (!p.d.querySelector('#palco').hidden && !p.tem('[data-a=seguir]')) p.dedo('[data-a=fecha-palco]');
      else if (S.fase === 'sorteio') p.dedo('[data-a=sortear]');
      else if (S.fase === 'numero') { const f = p.acha('.fruta[data-a=numero]'); p.dedo(f[Math.floor(x * f.length)]); }
      else if (S.fase === 'escolha') p.dedo('[data-a=escolher]');
      else if (S.fase === 'perdeu') p.dedo('[data-a=ok]');
      else if (S.fase === 'julga' || S.fase === 'bonusJulga') p.dedo('[data-a=julgar][data-x="0"]');
      else if (S.fase === 'fimRodada' || S.fase === 'fimBonus') { if (p.tem('[data-a=ver-andar]')) { p.dedo('[data-a=ver-andar]'); await dorme(800 / F); } p.dedo('[data-a=seguir]'); }
      else if (S.fase === 'bonusNumero' && (!S.carta.abertas.length || (S.carta.abertas.length < 5 && x < 0.4))) p.dedo('.fruta[data-a=numero]');
      else if (p.tem('#palpite')) { const u = S.carta.abertas.length; if (x < 0.06 + u * 0.03) { p.escreve('#palpite', ctx.cartas[S.carta.id].r); p.dedo('form.palpite button[type=submit]'); } else if (x < 0.7) { p.escreve('#palpite', 'nada disso'); p.dedo('form.palpite button[type=submit]'); } else p.dedo(S.fase === 'bonusNumero' ? '[data-a=desistir]' : '[data-a=passar]'); }
    } catch { /* tela no meio de uma troca: tenta de novo */ }
    if (await espera(andou, 9500 / F, null)) { mais('jogadas'); return true; }
    mais('jogadasRepetidas');
  }
  falha(`${onde}: ${NOMES[i]} não consegue jogar em ${S.fase} v${S.v}: ${p.texto().slice(0, 160)}`);
  return false;
}
async function joga(m, n, onde) { for (let k = 0; k < n; k++) { if (est(m.c[0]).fase === 'fim') return true; if (!await lance(m, onde)) return false; olhos(m, onde); } return true; }
const fechaTudo = m => m.c.forEach(p => { try { p.w.__cl && p.w.__cl.forEach(c => c.end(true)); } catch { /**/ } try { p.fecha(); } catch { /**/ } });
module.exports = { leve, liga, celular, mesaEm, estadoNa, espera, sincro, iguais, olhos, lance, joga, falha, falhas, conta, mais, dorme, F, M, R, Sala, ctx, est, vivos, semNet, comNet, buraco, corta, rede, caos, soquetes, NOMES, fechaTudo, textoTudo, igual, hexid, CONTROLES, get A() { return A; }, get B() { return B; } };
