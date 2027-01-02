// A ligação entre os celulares dentro de uma página do claude.ai, onde a internet comum é bloqueada. Só entra no artefato (build.py); o link público segue no mqtt.
// Faz de conta que é um cliente mqtt, com o pouco que rede.js usa: assim a mesa, o guardião e a volta de quem apagou a tela são os mesmos nos dois links.
// A conversa vai pela PRESENÇA da página (claude.use('room')): é a única coisa que um convidado de fora, no nível de leitor, pode mandar. Tópico de evento
// e gravação no banco são só de quem edita. Cada um escreve o próprio recado e a plataforma entrega aos outros, também a quem chega depois.
// O recado tem de caber em 4 KB: ele vai apertado, e em partes se ainda não couber.
// O banco da página (claude.use('db')) guarda a última mesa, gravada só por quem pode. Serve a quem volta e não acha ninguém; sem ele, tudo segue.
(function (raiz) {
'use strict';

/* ---------- apertar o recado ---------- */

// Prevê cada bit pelo que veio antes (de 0 a 6 letras) e grava só a surpresa. Tudo em número inteiro, para dar igual em todo celular.
const Aperto = (() => {
  const ORDENS = 6, TAM = 1 << 16, LIMITE = 250;
  const DEGRAU = [1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4024, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094];
  const amassa = d => { if (d > 2047) return 4095; if (d < -2047) return 0; const w = d & 127, i = (d >> 7) + 16; return (DEGRAU[i] * (128 - w) + DEGRAU[i + 1] * w + 64) >> 7; };
  const estica = new Int16Array(4096); { let p = 0; for (let x = -2047; x <= 2047; x++) { const v = amassa(x); for (let i = p; i <= v; i++) estica[i] = x; p = Math.max(p, v + 1); } }
  const REC = Int32Array.from({ length: 1024 }, (_, i) => Math.floor(16384 / (i + i + 3)));
  const t = Array.from({ length: ORDENS }, () => new Uint32Array(TAM)), h = new Uint32Array(ORDENS), st = new Int32Array(ORDENS + 1), w = new Float64Array(ORDENS + 1), onde = new Int32Array(ORDENS);
  let c0 = 1, hist = [];
  function zera() { for (const x of t) x.fill(0x80000000); w.fill(20000); w[ORDENS] = 0; st[ORDENS] = 256; c0 = 1; hist = [0, 0, 0, 0, 0, 0]; contexto(); }
  function contexto() { let x = 0x2f0b4c47; for (let i = 0; i < ORDENS; i++) { h[i] = x; x = Math.imul(x ^ (hist[i] + 1) * 0x9e3779b1, 0x2545f491) ^ (x >>> 15); } }
  function preve() {
    let soma = 0;
    for (let i = 0; i < ORDENS; i++) { onde[i] = ((Math.imul(h[i] + c0 * 0x3d4d51cb, 0x9e3779b1) >>> 0) >>> 16); st[i] = estica[t[i][onde[i]] >>> 20]; soma += st[i] * w[i]; }
    soma += st[ORDENS] * w[ORDENS];
    return Math.max(1, Math.min(4094, amassa(Math.floor(soma / 65536))));
  }
  function aprende(y, p) {
    const erro = ((y << 12) - p) * 10;
    for (let i = 0; i <= ORDENS; i++) w[i] += Math.floor((st[i] * erro + 0x8000) / 65536);
    for (let i = 0; i < ORDENS; i++) { const T = t[i], k = onde[i], v = T[k], n = v & 1023; T[k] = (v + (n < LIMITE ? 1 : 0) + ((((y << 22) - (v >>> 10)) >> 3) * REC[n] & 0xfffffc00)) >>> 0; }
    c0 = c0 * 2 + y;
    if (c0 > 255) { hist.unshift(c0 & 255); hist.pop(); c0 = 1; contexto(); }
  }
  const meio = (a, b, p) => { const d = b - a; return a + Math.floor(d / 4096) * p + Math.floor((d % 4096) * p / 4096); };
  function aperta(dados) {
    zera();
    const sai = [dados.length & 255, dados.length >> 8 & 255, dados.length >> 16 & 255]; let a = 0, b = 0xffffffff;
    for (const x of dados) for (let k = 7; k >= 0; k--) {
      const y = x >> k & 1, p = preve(), m = meio(a, b, p);
      if (y) b = m; else a = m + 1;
      aprende(y, p);
      while (((a ^ b) & 0xff000000) === 0) { sai.push(b >>> 24); a = a << 8 >>> 0; b = (b << 8 | 255) >>> 0; }
    }
    sai.push(a >>> 24, a >>> 16 & 255, a >>> 8 & 255, a & 255);
    return Uint8Array.from(sai);
  }
  function abre(v, maximo) {
    const n = v[0] | v[1] << 8 | v[2] << 16;
    if (!(n <= maximo)) return null;
    zera();
    const sai = new Uint8Array(n); let a = 0, b = 0xffffffff, x = 0, i = 3;
    for (; i < 7; i++) x = (x << 8 | (v[i] || 0)) >>> 0;
    for (let k = 0; k < n * 8; k++) {
      const p = preve(), m = meio(a, b, p), y = x <= m ? 1 : 0;
      if (y) b = m; else a = m + 1;
      sai[k >> 3] = sai[k >> 3] << 1 | y;
      aprende(y, p);
      while (((a ^ b) & 0xff000000) === 0) { a = a << 8 >>> 0; b = (b << 8 | 255) >>> 0; x = (x << 8 | (v[i++] || 0)) >>> 0; }
    }
    return sai;
  }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VALE = Object.fromEntries([...B64].map((c, i) => [c, i]));
  const LER = new TextDecoder(), ESCREVER = new TextEncoder(), MAIOR = 90000;
  return {
    texto(t) { const v = aperta(ESCREVER.encode(t)); let s = ''; for (let i = 0; i < v.length; i += 3) { const x = v[i] << 16 | (v[i + 1] || 0) << 8 | (v[i + 2] || 0); s += B64[x >> 18] + B64[x >> 12 & 63] + (i + 1 < v.length ? B64[x >> 6 & 63] : '') + (i + 2 < v.length ? B64[x & 63] : ''); } return s; },
    abre(s) {                                                  // null se não for um recado nosso
      if (typeof s !== 'string' || s.length < 10 || s.length % 4 === 1 || /[^A-Za-z0-9_-]/.test(s)) return null;
      const v = new Uint8Array(Math.floor(s.length * 3 / 4)); let k = 0;
      for (let i = 0; i < s.length; i += 4) { const x = VALE[s[i]] << 18 | VALE[s[i + 1]] << 12 | (VALE[s[i + 2]] || 0) << 6 | (VALE[s[i + 3]] || 0); if (k < v.length) v[k++] = x >> 16 & 255; if (k < v.length) v[k++] = x >> 8 & 255; if (k < v.length) v[k++] = x & 255; }
      const d = abre(v, MAIOR);
      return d && LER.decode(d);
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = { Aperto }; return; }

/* ---------- a ligação ---------- */

const PARTE = 3700;                                            // letras por parte: a presença inteira tem de ficar abaixo de 4 KB
const PASSO = 90;                                              // entre uma parte e outra, para nenhuma ser trocada pela seguinte antes de sair
const RODADAS = 3;                                             // recado em partes é repetido: uma que se perca vem na volta seguinte
const PISCOU = 2500;                                           // quem some da sala por menos que isto só trocou de ligação
const SEM_LIGACAO = 2000;                                      // a plataforma renova a ligação de vez em quando: só conta como queda o que passa disto
const ABA = /^[0-9a-f]{16}$/, CANAL = /^[A-Z]{4}$/, MAX_PARTES = 12, UM_DIA = 864e5;

let estado = 'fora';                                           // fora: esta página não tem sala; procura; tem; negada: este convite não entra
let sala = null, banco = null, cliente = null, avisar = () => {};
function muda(e) { if (estado !== e && estado !== 'negada') { estado = e; avisar(e); } }
// Erro que vale para sempre nesta página: o acesso não foi dado, ou foi tirado.
const acabou = e => { if (cliente) cliente.cai(); if (e && ['not_granted', 'revoked', 'not_permitted'].includes(e.code)) muda('negada'); else muda('fora'); };

function criaCliente() {
  const ouve = {}, emite = (t, ...a) => { for (const f of ouve[t] || []) f(...a); };
  let raizT = '', canal = '', eu = '';
  let espera = null, indo = null, relogio = 0;                 // o recado que está saindo e o mais novo que espera a vez
  let ultimo = 0, eco = 0, vendo = false;                      // número do último recado meu, e do último que voltou provado
  const pares = new Map();                                     // página aberta -> { e, n, partes, feito, ouviu, some }

  /* mandar */
  const grava = m => { const r = sala.presence({ m }); if (r && r.catch) r.catch(e => { if (e && ['not_granted', 'revoked', 'capability_disabled', 'capability_removed'].includes(e.code)) acabou(e); }); };
  // Vai junto o número do último recado que ouvi de cada um: é assim que o outro sabe que a ligação dele funciona nos dois sentidos.
  const ouvidos = () => [...pares.values()].filter(p => p.e && p.feito && Date.now() - p.ouviu < 9000).map(p => p.e.slice(0, 8) + p.feito.toString(36)).join(',');
  function bombeia() {
    relogio = 0;
    if (indo && indo.k >= indo.partes.length * (indo.partes.length > 1 ? RODADAS : 1)) indo = null;
    if (espera && (!indo || indo.k >= indo.partes.length)) {   // a mesa nova só entra depois de a anterior sair inteira uma vez
      const t = Aperto.texto(espera.texto + '\n' + ouvidos());
      indo = { c: espera.c, e: espera.e, n: espera.n, partes: t.match(new RegExp(`.{1,${PARTE}}`, 'g')), k: 0 };
      espera = null;
    }
    if (!indo) return;
    const k = indo.partes.length, i = indo.k++ % k;
    grava({ c: indo.c, e: indo.e, n: indo.n, i, k, d: indo.partes[i] });
    relogio = setTimeout(bombeia, PASSO);
  }
  function publish(topico, texto) {
    const m = /^(.*\/)([A-Z]{4})\/([0-9a-f]{16})$/.exec(topico), n = /^\{"n":(\d+)/.exec(texto);
    if (!m || !n || !c.connected) return;
    [, raizT, , eu] = m; ultimo = +n[1];
    espera = { c: m[2], e: eu, n: ultimo, texto };
    if (!relogio) bombeia();
    if (m[2] === canal) { minha(texto); provaSozinho(); }
  }

  /* ouvir */
  const diz = (e, texto) => { if (canal) emite('message', raizT + canal + '/' + e, texto); };
  const volta = n => { if (n > eco && n <= ultimo) { eco = n; diz(eu, `{"n":${n}}`); } };
  function trata(p) {
    if (!p || p.sameTab || !canal) return;
    const m = p.presence && p.presence.m, x = pares.get(p.peer);
    if (x && x.some) { clearTimeout(x.some); x.some = 0; }
    if (m === undefined) { if (x) x.some = setTimeout(() => saiu(p.peer), PISCOU); return; }      // voltou à sala e ainda não contou nada
    if (!m || typeof m !== 'object' || m.c !== canal) { if (x) saiu(p.peer); return; }
    if (!ABA.test(m.e) || !Number.isSafeInteger(m.n) || m.n < 1 || !Number.isInteger(m.k) || m.k < 1 || m.k > MAX_PARTES || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.k || typeof m.d !== 'string' || m.d.length > 4096) return;
    const g = x && x.e === m.e ? x : { e: m.e, n: 0, partes: [], feito: 0, ouviu: 0, some: 0 };
    pares.set(p.peer, g);
    if (m.n <= g.feito || m.n < g.n) return;
    if (m.n > g.n || g.partes.length !== m.k) { g.n = m.n; g.partes = Array(m.k).fill(null); }
    g.partes[m.i] = m.d;
    if (g.partes.includes(null)) return;
    const t = Aperto.abre(g.partes.join('')), corte = t ? t.lastIndexOf('\n') : -1;
    g.feito = m.n; g.partes = []; g.ouviu = Date.now();
    if (corte < 0) return;
    diz(m.e, t.slice(0, corte));
    if (podeGravar && minhaMesa) guardaNoBanco(t.slice(0, corte), m.e);
    const meu = t.slice(corte + 1).split(',').find(y => y.slice(0, 8) === eu.slice(0, 8));
    if (meu && eu) volta(parseInt(meu.slice(8), 36) || 0);
  }
  function saiu(peer) {
    const x = pares.get(peer);
    if (!x) return;
    clearTimeout(x.some); pares.delete(peer);
    if (x.feito && ![...pares.values()].some(y => y.e === x.e)) diz(x.e, `{"n":${x.feito + 1},"sai":1}`);      // a mesma pessoa pode ter recarregado a página: aí não saiu
  }
  const olha = () => { for (const p of sala.peers()) trata(p); };

  // Sozinho na sala não há quem devolva o recado. A prova de que há internet vem do banco, se ele existir; senão, da palavra da plataforma.
  let perguntando = 0, calado = 0;
  function provaSozinho() {
    if ([...pares.values()].some(p => Date.now() - p.ouviu < 5000)) return;
    const n = ultimo;
    if (!banco) { setTimeout(() => { if (c.connected) volta(n); }); return; }
    if (Date.now() - perguntando < 6000) return;
    perguntando = Date.now();
    const sim = () => { perguntando = 0; calado = 0; if (c.connected && canal) volta(n); }, nao = () => { if (++calado > 3) sim(); else perguntando = 0; };      // banco fora do ar não prende a sala
    banco.doc('salas/' + canal).get().then(r => { if (r.metadata && r.metadata.fromCache) nao(); else sim(); }, e => { if (e && ['unavailable', 'revoked', 'not_granted'].includes(e.code)) nao(); else sim(); });
  }

  /* o banco: a última mesa */
  // Quem manda a mesa pode ser um convidado, que não grava: então quem pode grava a mais nova que passar por aqui, a sua ou a que ouviu.
  let podeGravar = true, gravando = false, gravada = null, aGravar = null, pausa = 0, para = null, copia = null, limpou = false, minhaMesa = '', meuX = null;
  const recado = texto => { try { return JSON.parse(texto); } catch { return null; } };
  function minha(texto) {
    const { p } = recado(texto) || {};
    meuX = p && p.x || null;
    minhaMesa = p && p.x ? p.h ? p.id : p.P ? p.P.h : minhaMesa || '?' : '';
    if (copia) mostraCopia();
    guardaNoBanco(texto, eu);
  }
  function guardaNoBanco(texto, e) {
    if (!banco || !podeGravar || !texto.includes('"P":{')) return;
    const { n, p } = recado(texto) || {}, mais = raiz.Sala;
    if (!p || !p.P || !p.P.S || typeof p.P.h !== 'string' || !mais.chaveCerta(p.x) || (minhaMesa !== '?' && minhaMesa !== p.P.h) || (gravada && mais.compara(p.x, gravada) <= 0)) return;
    gravada = p.x; aGravar = { doc: 'salas/' + canal, corpo: { n, e, h: p.P.h, x: p.x, d: () => Aperto.texto(JSON.stringify({ n, db: 1, p: { ...p, a: null, s: null, fora: 1 } })) } };
    escreve();
  }
  function escreve() {
    if (gravando || !aGravar || Date.now() < pausa) return;
    const g = aGravar; aGravar = null; gravando = true;
    const fim = espere => { gravando = false; pausa = Date.now() + espere; setTimeout(escreve, espere); };
    banco.doc(g.doc).set({ ...g.corpo, d: g.corpo.d() }).then(() => { limpa(); fim(3000); }, e => {
      if (e && ['unavailable', 'resource_exhausted', 'quota_exceeded'].includes(e.code)) { aGravar = aGravar || g; fim(30000); } else { podeGravar = false; gravando = false; }      // convidado lê e não grava: normal
    });
  }
  function limpa() {                                            // sala de dias atrás não fica guardada
    if (limpou) return; limpou = true;
    banco.collection('salas').where('n', '<', Date.now() - 3 * UM_DIA).limit(20).get().then(r => r.docs.forEach(d => banco.doc('salas/' + d.id).delete().catch(() => {})), () => {});
  }
  function escutaBanco() {
    if (para) { para(); para = null; } copia = null;
    if (!banco || !canal) return;
    const deste = canal;
    para = banco.doc('salas/' + canal).onSnapshot(r => { const d = r.exists && r.data(); if (d && canal === deste && d.e !== eu) { copia = d; mostraCopia(); } }, () => {});
  }
  // Só serve a que for mais nova que a minha, e só para quem já é desta partida: código digitado agora não pode cair na mesa guardada de uma partida velha com as mesmas letras.
  function mostraCopia() {
    const d = copia;
    if (!d || !minhaMesa) return;
    copia = null;
    if (!raiz.Sala.chaveCerta(d.x) || raiz.Sala.compara(d.x, meuX) <= 0 || !Number.isSafeInteger(d.n) || Date.now() - d.n > UM_DIA || !ABA.test(d.e) || (minhaMesa !== '?' && d.h !== minhaMesa)) return;
    const t = Aperto.abre(d.d);
    if (t) diz(d.e, t);
  }

  const c = {
    connected: false, reconnecting: false, stream: null,
    on(t, f) { (ouve[t] = ouve[t] || []).push(f); return c; },
    publish,
    subscribe(topico, _, feito) {
      const m = /^(.*\/)([A-Z]{4})\/\+$/.exec(topico);
      if (m) { [, raizT, canal] = m; for (const p of pares.values()) clearTimeout(p.some); pares.clear(); eco = ultimo; gravada = null; minhaMesa = ''; escutaBanco(); setTimeout(olha); }
      if (feito) setTimeout(feito);
    },
    unsubscribe() {
      canal = ''; for (const p of pares.values()) clearTimeout(p.some); pares.clear(); if (para) { para(); para = null; } copia = null;
      // o "saí" que acabou de ser mandado sai primeiro; depois a presença fica vazia
      setTimeout(() => { if (!canal && !espera) grava(null); }, PASSO * 2);
    },
    cai() { if (!c.connected) return; c.connected = false; emite('close'); },
  };
  let queda = 0;
  sala.onConnection(v => {
    clearTimeout(queda);
    if (v) { vendo = true; if (!c.connected) { c.connected = true; emite('connect'); } } else if (vendo) queda = setTimeout(c.cai, SEM_LIGACAO);
  }, acabou);
  sala.onPeers(x => { for (const p of x.joined) trata(p); for (const p of x.updated) trata(p); for (const p of x.left) { const g = pares.get(p.peer); if (g && !g.some) g.some = setTimeout(() => saiu(p.peer), PISCOU); } }, () => {});
  setInterval(() => { if (canal && c.connected) olha(); }, 1000);      // um aviso que se perdeu não deixa recado sem ler
  return c;
}

raiz.SalaClaude = {
  Aperto,
  estado: () => estado,
  // Pergunta à página se ela tem sala. aoMudar(estado) é chamado a cada mudança.
  procura(aoMudar, vezes = 20) {
    avisar = aoMudar || avisar;
    if (sala) return;
    if (!raiz.claude || typeof raiz.claude.use !== 'function') { if (vezes) setTimeout(() => raiz.SalaClaude.procura(null, vezes - 1), 500); return; }      // a página pode ganhar a ponte um pouco depois de abrir
    muda('procura');
    try {
      Promise.resolve(raiz.claude.use('db')).then(d => { banco = d || null; }, () => {});
      Promise.resolve(raiz.claude.use('room')).then(r => { if (!r) { muda('fora'); return; } sala = r; r.onConnection(() => {}, acabou); muda('tem'); }, () => muda('fora'));
    } catch { muda('fora'); }
  },
  cliente: () => cliente || (sala && estado === 'tem' ? cliente = criaCliente() : null),
};
})(typeof window !== 'undefined' ? window : globalThis);
