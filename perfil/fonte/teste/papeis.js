// Quem guarda a mesa quando alguém sai: milhares de histórias sorteadas, sem tela, com o código puro de src/rede.js (Sala.passo,
// Sala.trabalha, Sala.publica). Cada aparelho sai (com ou sem aviso), congela, volta, e a rede atrasa, perde, repete e troca a ordem.
// O que se prova: (a) toda mesa adotada é a mais nova; acalmou, todos mostram a mesma e há um guardião só; (b) nenhuma jogada vale
// duas vezes nem por outro assento; (c) com alguém à vista a mesa não fica parada; (d) a mesa não volta para trás; (e) o piloto não pontua.
// CORTES=1 põe também quedas de internet com o jogo na tela (o aparelho continua à vista, mas mudo e surdo), que podem passar de 10 s.
// uso: node teste/papeis.js [historias] [semente]
const M = require('../src/motor.js');
const R = require('../src/robo.js');
const Sala = require('../src/rede.js');
const { carregaCartas } = require('./cartas.js');
const ctx = { cartas: Object.fromEntries(carregaCartas().map(c => [c.id, c])) };
const T = Sala.TEMPOS;
const N = +process.argv[2] || 600;
const SEM = process.argv[3] || '1';
const CORTES = process.env.CORTES === '1';
const falhas = [];
const conta = { historias: 0, saidas: 0, comAviso: 0, semAviso: 0, voltas: 0, trocas: 0, jogadas: 0, pilotos: 0, devolucoes: 0, partidas: 0, paradaMax: 0, recuos: 0, recuosCalmos: 0, disputas: 0, porTamanho: {} };
let detalhe = '';
const falha = m => { falhas.push(m); if (falhas.length < 15) console.log('FALHA', detalhe, m); };
const CALADA = 5500;
const PARADA = 60000 + T.EXPIRA + 60000;                       // o previsto: um minuto do piloto, a notícia que falta e a troca

class Mundo {
  constructor(sem) { this.rnd = M.sorteador(sem); this.t = 1e6; this.fila = []; this.k = 0; this.ap = []; this.uid = 0; this.donoDaJogada = new Map(); this.perde = 0; this.atraso = 200; this.dup = 0; }
  poe(ms, f) { const e = { q: this.t + ms, k: this.k++, f }; let i = this.fila.length; while (i && (this.fila[i - 1].q > e.q)) i--; this.fila.splice(i, 0, e); }
  ate(t) { while (this.fila.length && this.fila[0].q <= t) { const e = this.fila.shift(); this.t = Math.max(this.t, e.q); e.f(); } this.t = t; }
  manda(de, msg) {                                             // chega a todos, ao próprio também (é a prova da ligação)
    if (de.semNet) return;
    for (const a of this.ap) for (let c = 0; c < (this.rnd() < this.dup ? 2 : 1); c++) if (this.rnd() >= this.perde) this.poe(20 + this.rnd() * this.atraso, () => { if (!a.semNet) a.chega(de.id, msg); });
  }
}
class Aparelho {
  constructor(w, id, nome, assento) { Object.assign(this, { w, id, nome, assento, P: null, papel: { sinc: 0, semEm: 0, guardaEm: 0, passei: 0, atrasEm: 0 }, gente: new Map(), n: 0, aVista: true, congelado: false, escondidoEm: 0, tiqueEm: w.t, prova: 0, ouviu: w.t, desdeN: 0, acordouEm: 0, sumiu: new Map(), minha: null, minhaEm: 0, dito: '', robo: null, vistoEm: w.t, pensa: 0, tent: 1 }); const f = w.rnd() * 300; w.poe(f, () => this.bate()); w.poe(w.rnd() * 2500, () => this.pulso()); }
  get ali() { return this.aVista && !this.semNet; }              // com o jogo na tela e com internet
  // cai a internet, com a página na tela: às vezes o aparelho percebe na hora, às vezes só quando o silêncio passa do limite
  cai(percebe) { if (process.env.VE) console.log((this.w.t / 1000).toFixed(2), this.nome, 'SEM INTERNET'); conta.cortes = (conta.cortes || 0) + 1; this.semNet = true; if (percebe) { this.prova = 0; this.desdeN = this.n; if (!this.congelado) this.processa(); } }
  liga() { if (process.env.VE) console.log((this.w.t / 1000).toFixed(2), this.nome, 'COM INTERNET'); this.semNet = false; this.vistoEm = this.w.t; this.prova = 0; this.desdeN = this.n; if (!this.congelado && !this.parou()) this.anuncia(); }
  get E() { return { id: this.id, cod: 'ABCD', dono: this.w.dono, P: this.P, ...this.papel }; }
  get R() { return { agora: this.w.t, visivel: this.aVista, escondidoEm: this.escondidoEm, prova: this.w.t - this.ouviu > CALADA ? 0 : this.prova, ouviu: this.ouviu, pares: this.pares }; }
  get pares() { return Sala.ouvidos(this.P, this.crus); }
  get crus() { return [...this.gente].filter(([, g]) => !g.velho).map(([, g]) => Sala.desembrulha(g.p)); }
  guardo() { return !!this.P && Sala.guarda(this.E, this.R); }
  presenca() { const E = this.E, r = this.R; return { id: this.id, nm: this.nome, t: this.tent, x: this.P ? Sala.chave(this.P) : null, o: Sala.ouve(E, r), s: this.papel.sinc ? 1 : null, fora: this.aVista ? null : 1, a: this.minha, f: Sala.contaSumidos(this.sumiu, this.w.t), mx: Sala.MAX, ...(Sala.publica(E, r) ? Sala.embrulha(this.P, this.crus) : { P: null, G: null }) }; }
  anuncia() { const p = this.presenca(); this.dito = this.resumo(p); this.n = Math.max(this.n + 1, this.w.t); this.p = p; this.w.manda(this, { n: this.n, p }); }
  resumo(p) { return JSON.stringify([p.x, p.o, p.s, p.fora, p.a, p.f, !!p.P, !!p.G, !!p.T]); }
  parou() { if (this.w.t - this.tiqueEm < (this.aVista ? 3000 : 1500)) return false; this.acordou(); return true; }
  acordou() { const t = this.w.t; this.tiqueEm = t; this.papel = { sinc: this.P ? t : 0, semEm: 0, guardaEm: 0, passei: 0, atrasEm: 0 }; this.robo = null; this.sumiu.clear(); this.prova = 0; this.desdeN = this.n; this.ouviu = t; this.acordouEm = t; for (const g of this.gente.values()) { g.velho = true; g.t = t; } if (this.minha) this.minhaEm = t; this.anuncia(); }
  chega(de, msg) {
    if (this.congelado) { if (this.w.rnd() < 0.5) this.espera.push([de, msg]); return; }
    const t = this.w.t; if (de === this.id) { if (msg.n > this.desdeN) { if (!this.prova || t - this.ouviu > CALADA) this.prova = t; this.ouviu = t; } return; }
    const g = this.gente.get(de); if (g && msg.n <= g.n) return;
    if (t - this.acordouEm >= 1500) { if (!this.prova || t - this.ouviu > CALADA) this.prova = t; this.ouviu = t; }
    this.gente.set(de, { n: msg.n, p: msg.p, t });
    if (!g || g.velho || (msg.p.s && !g.p.s)) this.w.poe(40 + this.w.rnd() * 160, () => { if (!this.congelado && !this.parou()) this.anuncia(); });
    if (!this.parou()) this.processa();
  }
  pulso() { this.w.poe(2500, () => this.pulso()); if (this.congelado) return; if (!this.parou()) this.anuncia(); const lim = this.w.t - T.EXPIRA; let foi = false; for (const [k, g] of this.gente) if (g.t < lim) { this.gente.delete(k); foi = true; } if (foi) this.processa(); }
  bate() { this.w.poe(300, () => this.bate()); if (this.congelado || this.parou()) return; this.tiqueEm = this.w.t; if (this.minha && this.w.t - this.minhaEm >= 12000) this.minha = null; this.processa(); this.joga(); }
  poeMesa(X, como) {
    const antes = this.P; this.P = X;
    if (process.env.SO && process.env.VE) if (this.w.t / 1000 > +process.env.VE) console.log((this.w.t / 1000).toFixed(2), this.nome, como, X.m + X.gu[0] + ' v' + (X.S ? X.S.v : '-'), this.w.ap.map(a => a.nome + (a.aVista ? '' : a.congelado ? '*' : '~') + (a.papel.sinc ? 's' : '')).join(' '));
    if (antes && Sala.compara(Sala.chave(X), Sala.chave(antes)) <= 0) falha(`(a) ${this.nome} ficou com mesa que não é mais nova (${como}): ${JSON.stringify([Sala.chave(antes), Sala.chave(X)])}`);
    if (antes && antes.S && X.S && antes.S.semente === X.S.semente && X.S.v < antes.S.v) { conta.recuos++; if (!this.w.agitado) conta.recuosCalmos++; conta.recuoMax = Math.max(conta.recuoMax || 0, antes.S.v - X.S.v); }
    // quem assume nunca parte de mesa mais velha que a de alguém que está ali, acordado e ligado (só se perde o que ninguém à vista viu)
    if (antes && X.gu === this.id && X.m > antes.m && X.S && como === 'passo') for (const b of this.w.ap) if (b !== this && b.P && b.P.S && b.ali && !b.papel.sinc && b.R.prova && this.w.t - b.vistoEm > 8000 && b.P.g === X.g && b.P.S.v > X.S.v + 1 && b.P.m < X.m) falha(`(d) ${this.nome} assumiu com v${X.S.v} e ${b.nome}, à vista, já tinha v${b.P.S.v}`);
    if (this.minha && X.S) { const igual = antes && antes.S && JSON.stringify(antes.S) === JSON.stringify(X.S); if (igual) this.minha = { ...this.minha, m: X.m }; else if (this.minha.g !== X.g || this.minha.v !== X.S.v || this.minha.m !== X.m) this.minha = null; }
    if (new Set(X.log).size !== X.log.length) falha('(b) a mesma jogada valeu duas vezes: ' + X.log.slice(-6));
  }
  troca(X, como) { if (X === this.P || !this.guardo()) return; this.confere(this.P, X); this.poeMesa(Sala.sobe(this.P, X), como); this.anuncia(); }
  confere(A, B) {                                              // (e) quem está no piloto só anda por instrução aberta ou por ter mediado
    if (!A.S || !B.S || A.S.semente !== B.S.semente || A.S.v === B.S.v) return;
    A.S.eq.forEach((e, i) => { if (!e.piloto || B.S.pos[i] <= A.S.pos[i]) return; const inst = B.S.evento && B.S.evento.t === 'instrucao'; const med = B.S.res && B.S.res.tipo === 'rodada' && i === B.S.res.med; if (!inst && !med) falha('(e) o piloto pontuou: ' + JSON.stringify(B.S.evento)); });
    const pa = A.S.carta ? A.S.carta.palpites.length : 0; const pb = B.S.carta && A.S.carta && B.S.carta.id === A.S.carta.id ? B.S.carta.palpites : []; for (const p of pb.slice(pa)) if (A.S.eq[p.q].piloto) falha('(e) o piloto deu palpite');
  }
  processa() {
    if (this.parou()) return;
    if (this.P && this.P.gente.length > 1 && !this.papel.sinc && !this.R.prova) this.papel = { sinc: this.w.t, semEm: 0, guardaEm: 0, passei: 0, atrasEm: 0 };
    const E = Sala.passo(this.E, this.R); if (this.papel.sinc && !E.sinc) { conta.voltou = (conta.voltou || 0) + 1; conta.demora = (conta.demora || 0) + this.w.t - Math.max(this.papel.sinc, this.prova); } this.papel = { sinc: E.sinc, semEm: E.semEm, guardaEm: E.guardaEm, passei: E.passei, atrasEm: E.atrasEm };
    if (E.P !== this.P) { if (this.P && E.P.m !== this.P.m && E.P.gu === this.id) conta.trocas++; this.poeMesa(E.P, 'passo'); }
    const prova = this.R.prova; if (!this.P || !prova) this.sumiu.clear(); else if (!this.papel.sinc && this.w.t - prova >= 3000) this.sumiu = Sala.sumidos(this.sumiu, this.P, this.id, this.pares, this.w.t);
    if (this.guardo()) {
      const antes = this.P; const X = Sala.trabalha(this.P, { id: this.id, nome: this.nome, t: this.tent, minha: this.minha, pares: this.P.S ? this.pares : this.crus, sumidos: (this.P.assentos || []).map(id => this.sumiu.get(id) || 0), agora: this.w.t, ligado: !!prova }, ctx);
      if (X !== antes) { if (X.S && antes.S) X.S.eq.forEach((e, i) => { if (e.piloto && !antes.S.eq[i].piloto) conta.pilotos++; if (!e.piloto && antes.S.eq[i].piloto) conta.devolucoes++; }); this.troca(X, 'trabalho'); }
      if (this.P.S) { const j = R.pensa(this.P.S, ctx); if (!j) this.robo = null; else if (!this.robo || this.robo.S !== this.P.S) this.robo = { S: this.P.S, em: this.w.t + R.espera(this.P.S, ctx) }; else if (this.w.t >= this.robo.em) { this.robo = null; this.troca(Sala.maquina(this.P, j, ctx), 'maquina'); } }
      if (this.id === this.w.dono && this.P.S && this.P.S.fase === 'fim') { conta.partidas++; this.troca(Sala.deNovo(this.P, 's' + this.w.uid + '|' + this.w.t, [], ctx), 'denovo'); }
    } else this.robo = null;
    if (this.resumo(this.presenca()) !== this.dito) this.anuncia();
  }
  joga() {                                                     // uma pessoa com o jogo na tela joga na vez dela
    const S = this.P && this.P.S; if (!S || !this.aVista || this.papel.sinc || this.minha) return;
    const eu = this.P.assentos.indexOf(this.id); const pode = M.ACOES.filter(t => M.donos(S, t).includes(eu)); const r = this.w.rnd;
    if (!pode.length || S.eq[eu].tipo !== 'gente') { this.pensa = 0; return; }
    if (this.pensa !== S.v) { this.pensa = S.v; this.pensaEm = this.w.t + 300 + r() * 3000; return; } if (this.w.t < this.pensaEm) return;
    const t = pode[Math.floor(r() * pode.length)]; if (t === 'desistir' && r() < 0.7) return; if (t === 'ficha' && r() < 0.5) return;
    const livre = S.carta ? Array.from({ length: 20 }, (_, i) => i + 1).filter(x => !S.carta.abertas.includes(x)) : []; const uid = 'j' + ++this.w.uid; this.w.donoDaJogada.set(uid, this.id);
    const a = { t, v: S.v, g: this.P.g, m: this.P.m, n: livre[Math.floor(r() * livre.length)], alvo: (S.vez + 1) % S.eq.length, certo: r() < 0.1, texto: r() < 0.12 && S.carta ? ctx.cartas[S.carta.id].r : uid, uid };
    if (this.guardo()) this.troca(Sala.recebe(this.P, this.id, a, ctx), 'minha'); else { this.minha = a; this.minhaEm = this.w.t; this.anuncia(); }
  }
  some(aviso, congelaEm) { if (!this.aVista) return; if (process.env.VE) console.log((this.w.t / 1000).toFixed(2), this.nome, 'SAI', aviso); conta.saidas++; conta[aviso ? 'comAviso' : 'semAviso']++; this.espera = []; if (!aviso) { this.congelado = true; this.aVista = false; this.escondidoEm = this.w.t; return; } this.aVista = false; this.escondidoEm = this.w.t; this.anuncia(); this.processa(); const v = this.vez = (this.vez || 0) + 1; if (congelaEm < 1e9) this.w.poe(congelaEm, () => { if (!this.aVista && this.vez === v) this.congelado = true; }); }
  volta() { if (this.aVista) return; if (process.env.VE) console.log((this.w.t / 1000).toFixed(2), this.nome, 'VOLTA'); conta.voltas++; this.vez = (this.vez || 0) + 1; this.vistoEm = this.w.t; const era = this.congelado; this.congelado = false; const relogiosAntes = era && this.w.rnd() < 0.5;
    if (relogiosAntes) { if (!this.parou()) this.processa(); }    // o iPhone solta os relógios antes de avisar que a página voltou
    const e = this.espera || []; this.espera = []; if (this.w.rnd() < 0.5) for (const [de, m] of e) this.chega(de, m);      // e às vezes entrega o que ficou na fila
    this.aVista = true; this.acordou(); }
}
// quem jogou o quê: toda jogada aceita entra num diário dentro da própria mesa
const recebe = Sala.recebe;
Sala.recebe = (P, id, a, c) => { const X = recebe(P, id, a, c); if (X === P || !a.uid) return X; conta.jogadas++; if (mundo.donoDaJogada.get(a.uid) !== id) falha('(b) jogada de um aparelho valeu por outro'); const q = P.assentos.indexOf(id); if (X.S.carta && P.S.carta && X.S.carta.palpites.length > P.S.carta.palpites.length && X.S.carta.id === P.S.carta.id && X.S.carta.palpites.at(-1).q !== q) falha('(b) palpite no assento errado'); return { ...X, log: P.log.concat(a.uid).slice(-400) }; };
let mundo;
function historia(k) {
  detalhe = `historia ${SEM}/${k}`; const w = mundo = new Mundo('papeis' + SEM + '|' + k); const r = w.rnd;
  const ng = 2 + Math.floor(r() * 9); const nm = Math.min(Sala.MAX - ng, Math.floor(r() * 4)); conta.porTamanho[ng + nm] = (conta.porTamanho[ng + nm] || 0) + 1; const ids = Array.from({ length: ng }, (_, i) => (i + 1).toString(16).repeat(12));
  w.dono = ids[0]; w.perde = [0, 0, 0.05, 0.15][Math.floor(r() * 4)]; w.dup = r() < 0.5 ? 0.3 : 0; w.atraso = [80, 250, 900][Math.floor(r() * 3)];
  ids.forEach((id, i) => w.ap.push(new Aparelho(w, id, 'ABCDEFGHIJ'[i], i)));
  const naEspera = r() < 0.25;                                 // parte das histórias começa na sala de espera
  let P = { ...Sala.nova('ABCD', ids[0], 'A', { tamanho: 'curta', nivel: 1, cats: M.CATEGORIAS, virada: true }), log: [] };
  if (naEspera) w.ap[0].P = P; else { P = Sala.atualiza(P, ids.slice(1).map((id, i) => ({ id, nm: 'BCDEFGHIJ'[i], t: 1, mx: Sala.MAX }))); P = Sala.comMaquinas(P, nm); P = Sala.comeca(P, ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8', '#9', '#10'], 's' + k, [], ctx); w.ap.forEach(a => { a.P = P; }); }
  w.agitado = true; w.ate(w.t + 6000);
  const fim = w.t + 60000 + r() * 200000; let maxV = -1, andouEm = w.t; const longo = r() < 0.4;
  const agenda = a => w.poe(500 + r() * (longo ? 60000 : 15000), () => { if (w.t > fim) return; if (a.aVista) a.some(r() < 0.7, r() < 0.8 ? r() * 4000 : 1e10); else a.volta(); if (r() < 0.12) { const b = w.ap[Math.floor(r() * ng)]; if (b !== a) { if (b.aVista) b.some(r() < 0.7, r() * 3000); else b.volta(); } } agenda(a); });
  w.ap.forEach((a, i) => { if (i < 1 || r() < 0.6) agenda(a); });
  if (CORTES) {                                                // sorteio à parte: sem CORTES as histórias são as mesmas de sempre
    const q = M.sorteador('cortes' + SEM + '|' + k); const por = 4000 + q() * 30000;
    const corta = a => w.poe(1000 + q() * por, () => { if (w.t > fim) return; if (a.semNet) a.liga(); else { a.cai(q() < 0.6); if (q() < 0.35) { const b = w.ap[Math.floor(q() * ng)]; if (b !== a && b.semNet) b.liga(); } } corta(a); });
    w.ap.forEach(a => { if (q() < 0.7) corta(a); });
  }
  const olha = () => {
    let topo = null; const aqui = w.ap.some(a => a.ali && a.P) ? w.ap.filter(a => a.ali) : w.ap;      // anda ou não anda aos olhos de quem está ali
    for (const a of aqui) if (a.P && (!topo || Sala.maisVelha(topo, a.P))) topo = a.P;
    const v = topo.S ? topo.g * 1e6 + topo.S.v : 0; if (v !== maxV) { maxV = v; andouEm = w.t; }
    const guardam = w.ap.filter(a => !a.congelado && a.ali && a.guardo()); if (guardam.length > 1) conta.disputas++;
    const e = topo.S ? Sala.esperado(topo.S) : -1; const quem = e >= 0 && w.ap.find(a => a.id === topo.assentos[e]);      // quem a mesa espera: o minuto conta de quando essa pessoa saiu ou voltou
    const daMesa = topo.S ? w.ap.filter(a => a.ali && Sala.pos(topo, a.id) < 99) : [];      // quem só assiste não segura a mesa
    if (topo.S) { const desde = Math.max(andouEm, !quem ? 0 : quem.semNet ? w.t : quem.aVista ? quem.vistoEm : quem.escondidoEm, Math.min(...daMesa.map(a => a.vistoEm))); const parada = daMesa.length ? w.t - desde : 0; conta.paradaMax = Math.max(conta.paradaMax, parada); if (parada > PARADA) { falha(`(c) mesa parada há ${Math.round(parada / 1000)} s em ${topo.S.fase} com ${w.ap.filter(a => a.aVista).map(a => a.nome)} à vista`); andouEm = w.t; } }
  };
  while (w.t < fim) { w.ate(w.t + 1000); olha(); if (naEspera && w.ap[0].guardo() && !w.ap[0].P.S && w.ap[0].P.gente.length > 1 && r() < 0.05) w.ap[0].troca(Sala.comeca(Sala.comMaquinas(w.ap[0].P, nm), ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8', '#9', '#10'], 's' + k, [], ctx), 'comeca'); }
  // acalma: em metade das histórias todos voltam; na outra, quem está fora fica fora
  for (const a of w.ap) if (a.semNet) a.liga();
  const todos = r() < 0.5; if (todos) for (const a of w.ap) { if (!a.aVista) a.volta(); if (r() < 0.5) w.ate(w.t + r() * 3000); }
  if (!w.ap.some(a => a.aVista)) w.ap[Math.floor(r() * ng)].volta(); if (!w.ap.some(a => a.aVista && a.P && Sala.pos(a.P, a.id) < 99)) w.ap[0].volta();
  w.fila.forEach(e => { e.velha = 1; }); w.perde = Math.min(w.perde, 0.05); const calmo = w.t; w.agitado = true; w.ate(w.t + 22000); w.agitado = false; w.ate(w.t + 3000);
  // a calma: junta os que estão à vista; um instante sem jogada em trânsito tem de aparecer logo
  let ok = false, porque = '';
  for (let i = 0; i < 400 && !ok; i++) {
    const v = w.ap.filter(a => a.aVista && a.P && Sala.pos(a.P, a.id) < 99); const g = v.filter(a => a.guardo());
    const x = v.map(a => JSON.stringify([Sala.chave(a.P), a.P.S])); ok = v.length > 0 && g.length === 1 && x.every(y => y === x[0]) && (!v.some(a => a.id === w.dono) || g[0].id === w.dono);
    porque = `guardam ${g.map(a => a.nome)}; à vista ${v.map(a => a.nome + JSON.stringify(a.papel) + JSON.stringify(Sala.chave(a.P)))}`; if (!ok) w.ate(w.t + 50); else olha();
  }
  if (!ok) falha('(a) a rede acalmou e as mesas não se juntaram: ' + porque); void calmo;
  // mais um minuto e meio de calma: nada volta para trás e a mesa anda
  for (let i = 0; i < 40; i++) { w.ate(w.t + 1000); olha(); }
  conta.historias++;
}
const t0 = Date.now();
if (process.env.SO) historia(+process.env.SO); else for (let k = 0; k < N; k++) historia(k);
console.log(JSON.stringify(conta), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
if (conta.recuosCalmos) falha('(d) a mesa voltou para trás com a rede calma: ' + conta.recuosCalmos);
console.log(falhas.length ? 'FALHAS ' + falhas.length : 'PAPÉIS OK');
process.exit(falhas.length ? 1 : 0);
