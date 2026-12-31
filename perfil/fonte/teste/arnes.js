// Arnês: abre a página montada pelo build num navegador simulado (jsdom), com relógio próprio, e toca nos botões como uma pessoa.
// Não é um navegador de verdade: não calcula tamanho nem sobreposição. O que ele garante é a lógica da tela.
const fs = require('fs');
const path = require('path');
const NM = path.join(__dirname, '..', 'ferramentas', 'node_modules');
const { JSDOM, VirtualConsole, ResourceLoader } = require(path.join(NM, 'jsdom'));
let napi = null;
try { napi = require(path.join(NM, '@napi-rs/canvas')); } catch { /* sem canvas: o tabuleiro cai para o texto */ }

const TEMPO0 = Date.now();
const dorme = ms => new Promise(ok => setTimeout(ok, ms));

class Relogio {
  constructor(t0 = Date.UTC(2026, 11, 31, 22, 0, 0)) { this.t = t0; this.fila = []; this.id = 1; }
  poe(f, ms, cada) { const id = this.id++; this.fila.push({ id, f, quando: this.t + Math.max(0, +ms || 0), cada }); return id; }
  tira(id) { this.fila = this.fila.filter(x => x.id !== id); }
  async anda(ms) {
    const fim = this.t + ms;
    for (;;) {
      let p = null;
      for (const x of this.fila) if (x.quando <= fim && (!p || x.quando < p.quando || (x.quando === p.quando && x.id < p.id))) p = x;
      if (!p) break;
      this.t = Math.max(this.t, p.quando);
      if (p.cada) p.quando = this.t + Math.max(1, p.cada); else this.tira(p.id);
      p.f();
      await null; await null; await null;
    }
    this.t = fim;
    await null; await null;
  }
}

// opcoes: {saida:'artefato'|'unico', guardado:{chave:valor}, sessao:{}, url, relogio (Relogio ou null = tempo real), larg, alt, antes(window), semTabuleiro}
async function abre(opcoes = {}) {
  const o = { saida: 'artefato', larg: 390, alt: 844, url: 'https://jogo.teste/index.html', ...opcoes };
  const raiz = o.pasta || path.join(__dirname, 'saida', o.saida);
  const erros = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented: (navigation|HTMLCanvasElement|Window's scrollTo)/.test(e.message) && !/Could not load link|Could not parse CSS/.test(e.message)) erros.push('jsdom: ' + (e.detail && e.detail.stack || e.stack || e.message)); });
  vc.on('error', (...a) => /THREE.WebGLRenderer: Error creating WebGL context/.test(String(a[0])) ? 0 : erros.push('console.error: ' + a.map(x => x && x.stack || String(x)).join(' ')));
  vc.on('warn', (...a) => { const t = a.join(' '); if (!/THREE|WebGL/.test(t)) erros.push('console.warn: ' + t); });
  // os arquivos ao lado entram inline, na mesma ordem, para a página rodar sem servidor
  let html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  if (o.saida === 'artefato') html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>${fs.readFileSync(path.join(raiz, f), 'utf8').replace(/<\/script/gi, '<\\/script')}\n//# sourceURL=${f}\n</script>`);
  html = html.replace(/<link rel="(stylesheet|preconnect)"[^>]*>/g, '');
  const rel = o.relogio === undefined ? new Relogio() : o.relogio;
  const dom = new JSDOM(html, {
    url: o.url, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      Object.defineProperty(w, 'innerWidth', { value: o.larg, configurable: true });
      Object.defineProperty(w, 'innerHeight', { value: o.alt, configurable: true });
      w.scrollTo = () => {};
      w.matchMedia = q => ({ matches: /reduce/.test(q) && !!o.quieto, media: q, addEventListener() {}, removeEventListener() {} });
      if (napi) {                                              // canvas 2D de verdade por trás do elemento do jsdom
        const deVerdade = e => e.__n || (e.__n = napi.createCanvas(300, 150));
        for (const k of ['width', 'height']) Object.defineProperty(w.HTMLCanvasElement.prototype, k, { configurable: true, get() { return deVerdade(this)[k]; }, set(v) { deVerdade(this)[k] = Math.max(1, Math.floor(v) || 1); } });
        w.HTMLCanvasElement.prototype.getContext = function (tipo) {
          if (tipo !== '2d') return null;
          if (!this.__c) {
            const c = this.__c = deVerdade(this).getContext('2d');
            const desenha = c.drawImage.bind(c);
            c.drawImage = (img, ...r) => desenha(img && img.__n ? img.__n : img, ...r);
            const padrao = c.createPattern.bind(c);
            c.createPattern = (img, r) => padrao(img && img.__n ? img.__n : img, r);
          }
          return this.__c;
        };
      } else w.HTMLCanvasElement.prototype.getContext = () => null;
      // o tabuleiro mede o elemento: dá um tamanho de mentira só para ele
      for (const [k, v] of [['clientWidth', o.larg], ['clientHeight', Math.round(o.alt * 0.55)]]) Object.defineProperty(w.HTMLElement.prototype, k, { configurable: true, get() { return this.closest && this.closest('#tabuleiro') ? v : 0; } });
      if (!w.crypto || !w.crypto.getRandomValues) Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto });
      if (rel) {
        w.Date.now = () => rel.t;
        w.performance.now = () => rel.t - 1e12;
        w.setTimeout = (f, ms, ...a) => rel.poe(typeof f === 'function' ? () => f.apply(w, a) : () => {}, ms);
        w.setInterval = (f, ms, ...a) => rel.poe(() => f.apply(w, a), ms, ms);
        w.clearTimeout = w.clearInterval = id => rel.tira(id);
        w.requestAnimationFrame = f => rel.poe(() => f(rel.t - 1e12), 33);
        w.cancelAnimationFrame = id => rel.tira(id);
      }
      if (!rel && o.escala) {                                  // tempo real acelerado, igual em todos os aparelhos do teste
        const F = o.escala;
        const st = w.setTimeout.bind(w), si = w.setInterval.bind(w), t0 = Date.now();
        w.Date.now = () => Math.floor(t0 + (Date.now() - t0) * F + (t0 - TEMPO0) * (F - 1));
        w.performance.now = () => (Date.now() - t0) * F;
        w.setTimeout = (f, ms, ...a) => st(f, (+ms || 0) / F, ...a);
        w.setInterval = (f, ms, ...a) => si(f, (+ms || 0) / F, ...a);
      }
      for (const [k, v] of Object.entries(o.guardado || {})) w.localStorage.setItem(k, v);
      for (const [k, v] of Object.entries(o.sessao || {})) w.sessionStorage.setItem(k, v);
      if (o.antes) o.antes(w);
    },
  });
  const w = dom.window;
  const d = w.document;
  const pg = {
    dom, w, d, rel, erros, opcoes: o,
    async anda(ms) { if (rel) await rel.anda(ms); else await dorme(ms / (o.escala || 1)); },
    estado: () => w.PERFIL && w.PERFIL.estado(),
    sala: () => w.PERFIL.sala(),
    tela: () => w.PERFIL.tela(),
    // o que uma pessoa enxerga e alcança: o que estiver por cima esconde o resto
    camada() {
      if (!d.querySelector('#pane').hidden) return d.querySelector('#pane');
      if (d.querySelector('#camada .veu')) return d.querySelector('#camada');
      if (!d.querySelector('#palco').hidden) return d.querySelector('#palco');
      return d.querySelector('#app');
    },
    acha(sel) { return [...pg.camada().querySelectorAll(sel)].filter(e => !e.closest('[hidden]')); },
    um(sel) { const l = pg.acha(sel); if (!l.length) throw new Error(`não achei ${sel} na tela ${pg.tela()} fase ${pg.estado() && pg.estado().fase}: ${pg.texto().slice(0, 200)}`); return l[0]; },
    tem: sel => pg.acha(sel).length > 0,
    texto() { const c = pg.camada().cloneNode(true); c.querySelectorAll('[hidden],svg,script,style').forEach(e => e.remove()); c.querySelectorAll('p,h1,h2,li,button,span,b,small,div,label,legend').forEach(e => e.append(' ')); return c.textContent.replace(/\s+/g, ' ').trim(); },
    // toque de verdade: pointerdown, pointerup e click, só no que está visível e ligado
    dedo(alvo) {
      const e = typeof alvo === 'string' ? pg.um(alvo) : alvo;
      if (!e.isConnected) return false;
      const ev = (t, C = w.MouseEvent, x = {}) => e.dispatchEvent(new C(t, { bubbles: true, cancelable: true, detail: 1, ...x }));
      ev('pointerdown'); ev('pointerup');
      if (e.disabled) return false;
      if (e.type === 'submit' && e.form) { ev('click'); return true; }
      ev('click');
      return true;
    },
    // toque com a pausa normal de uma pessoa antes (a tela nova trava por 600 ms)
    async toca(alvo, pausa = 700) { await pg.anda(pausa); const r = pg.dedo(alvo); await pg.anda(20); return r; },
    escreve(sel, texto) { const e = pg.um(sel); e.focus(); e.value = texto; e.dispatchEvent(new w.Event('input', { bubbles: true })); },
    guardado() { const g = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); g[k] = w.localStorage.getItem(k); } return g; },
    sessao() { const g = {}; for (let i = 0; i < w.sessionStorage.length; i++) { const k = w.sessionStorage.key(i); g[k] = w.sessionStorage.getItem(k); } return g; },
    // recarrega: página nova com o que ficou guardado no aparelho
    async recarrega(mais = {}) {
      const guardado = pg.guardado();
      const sessao = pg.sessao();
      const url = w.location.href;
      try { w.dispatchEvent(new w.Event('pagehide')); } catch { /* */ }
      if (!rel) await dorme(30);
      pg.fecha();
      const n = await abre({ ...o, url, guardado, sessao, relogio: rel ? new Relogio(rel.t + 500) : null, ...mais });
      n.erros.unshift(...erros);
      return n;
    },
    fecha() { if (rel) rel.fila = []; w.close(); },
  };
  await pg.anda(50);
  return pg;
}

/* ---------- foto aproximada (WeasyPrint) ---------- */
// Grava o HTML da tela como está, com o CSS do jogo, para teste/foto.py desenhar. É aproximação: WeasyPrint não é navegador.
function fotografa(pg, nome, pasta) {
  fs.mkdirSync(pasta, { recursive: true });
  const c = pg.d.documentElement.cloneNode(true);
  c.querySelectorAll('script,style,link,meta[name="claude:search"]').forEach(e => e.remove());
  c.querySelectorAll('[hidden]').forEach(e => e.remove());
  c.querySelector('body').classList.remove('travado');
  pg.d.querySelectorAll('input').forEach((e, i) => { const n = c.querySelectorAll('input')[i]; if (n) n.setAttribute('value', e.value || e.placeholder); });
  fs.writeFileSync(path.join(pasta, nome + '.html'), '<!DOCTYPE html>\n' + c.outerHTML);
}

module.exports = { abre, Relogio, dorme, fotografa, NM };
