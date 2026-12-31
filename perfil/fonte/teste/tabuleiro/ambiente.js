/*
 * Ambiente mínimo de navegador para renderizar o tabuleiro no Node:
 * headless-gl (WebGL1) para o 3D, @napi-rs/canvas para texturas, vista plana e PNG.
 * O relógio é falso: quem chama decide a hora e quantos quadros passam.
 */
const path = require('path');
const fs = require('fs');
const NM = path.join(__dirname, '../../ferramentas/node_modules/');
const { createCanvas } = require(NM + '@napi-rs/canvas');

function monta({ comGL = true, dpr = 1 } = {}) {
  const criaGL = comGL ? require(NM + 'gl') : null;
  let agora = 1000;
  let quadros = [];
  let relogios = [];
  let id = 1;
  const amb = { gls: [] };

  global.window = undefined;
  global.devicePixelRatio = dpr;
  global.performance = { now: () => agora };
  global.requestAnimationFrame = (f) => { quadros.push({ id, f }); return id++; };
  global.cancelAnimationFrame = (i) => { quadros = quadros.filter((q) => q.id !== i); };
  const st = (f, ms) => { relogios.push({ id, f, t: agora + (ms || 0) }); return id++; };
  const ct = (i) => { relogios = relogios.filter((q) => q.id !== i); };
  global.setTimeout = st;
  global.clearTimeout = ct;

  const ouvinte = () => {
    const m = {};
    return {
      addEventListener(n, f) { (m[n] = m[n] || []).push(f); },
      removeEventListener(n, f) { m[n] = (m[n] || []).filter((x) => x !== f); },
      dispara(n, e) { (m[n] || []).slice().forEach((f) => f(Object.assign({ type: n, preventDefault() {} }, e))); },
      ouvintes: () => Object.values(m).reduce((s, l) => s + l.length, 0),
    };
  };

  const doc = Object.assign(ouvinte(), {
    visibilityState: 'visible',
    createElementNS: (ns, t) => doc.createElement(t),
    createElement(tipo) {
      if (tipo !== 'canvas') return Object.assign(ouvinte(), { style: {} });
      let largura = 300, altura = 150, plano = null, gl = null;
      const c = Object.assign(ouvinte(), {
        style: {}, attrs: {}, parentNode: null, ownerDocument: doc,
        setAttribute(k, v) { c.attrs[k] = v; },
        getContext(nome) {
          if (nome === '2d') {
            if (!plano) plano = createCanvas(largura, altura);
            return plano.getContext('2d');
          }
          if (nome !== 'webgl' || !criaGL || amb.semGL) return null;
          if (!gl) {
            gl = criaGL(largura, altura, { preserveDrawingBuffer: true, antialias: true });
            if (!gl) return null;
            gl.canvas = c;
            amb.gls.push(gl);
            amb.gl = gl;
          }
          return gl;
        },
        // o three e o drawImage precisam do canvas de verdade
        get interno() { return plano || (plano = createCanvas(largura, altura)); },
      });
      Object.defineProperty(c, 'width', { get: () => largura, set(v) { largura = v; if (plano) plano.width = v; if (gl) gl.getExtension('STACKGL_resize_drawingbuffer').resize(largura, altura); } });
      Object.defineProperty(c, 'height', { get: () => altura, set(v) { altura = v; if (plano) plano.height = v; if (gl) gl.getExtension('STACKGL_resize_drawingbuffer').resize(largura, altura); } });
      return c;
    },
  });
  global.document = doc;

  amb.elemento = (l, a) => {
    const e = Object.assign(ouvinte(), {
      clientWidth: l, clientHeight: a, filhos: [], style: {},
      appendChild(c) { e.filhos.push(c); c.parentNode = e; },
      removeChild(c) { e.filhos = e.filhos.filter((x) => x !== c); c.parentNode = null; },
    });
    return e;
  };
  /** Passa o tempo: relógios vencidos primeiro, depois um quadro, a cada `passo` ms. */
  amb.passa = (ms, passo = 16, comQuadros = true) => {
    const ate = agora + ms;
    let n = 0;
    while (agora < ate) {
      agora = Math.min(ate, agora + passo);
      const v = relogios.filter((r) => r.t <= agora).sort((a, b) => a.t - b.t);
      relogios = relogios.filter((r) => r.t > agora);
      v.forEach((r) => r.f());
      if (comQuadros) { const q = quadros; quadros = []; q.forEach((x) => x.f(agora)); n += q.length; }
    }
    return n;
  };
  amb.pendentes = () => ({ quadros: quadros.length, relogios: relogios.length });
  amb.agora = () => agora;
  amb.doc = doc;

  // no Node, CanvasTexture recebe o nosso canvas falso: headless-gl quer {data,width,height}
  amb.preparaGL = () => {
    const gl = amb.gl;
    if (!gl || gl._preparado) return;
    gl._preparado = true;
    const orig = gl.texImage2D.bind(gl);
    let vira = false;
    const px = gl.pixelStorei.bind(gl);
    gl.pixelStorei = (p, v) => { if (p === 0x9240) { vira = !!v; return undefined; } return px(p, v); };
    gl.texImage2D = (...a) => {
      if (a.length === 6 && a[5] && a[5].interno) {
        const c = a[5].interno;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const w = c.width * 4;
        const s = new Uint8Array(d.length);
        for (let y = 0; y < c.height; y++) s.set(d.subarray(y * w, y * w + w), (vira ? c.height - 1 - y : y) * w);
        return orig(a[0], a[1], a[2], c.width, c.height, 0, a[3], a[4], s);
      }
      return orig(...a);
    };
  };
  amb.foto = (elemento, arquivo) => {
    const c = elemento.filhos[0];
    let sai;
    if (amb.gl && c.getContext('webgl')) {
      const w = c.width, h = c.height, b = new Uint8Array(w * h * 4);
      amb.gl.bindFramebuffer(amb.gl.FRAMEBUFFER, null);
      amb.gl.readPixels(0, 0, w, h, amb.gl.RGBA, amb.gl.UNSIGNED_BYTE, b);
      sai = createCanvas(w, h);
      const x = sai.getContext('2d'), im = x.createImageData(w, h);
      for (let y = 0; y < h; y++) im.data.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
      x.putImageData(im, 0, 0);
    } else sai = c.interno;
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(arquivo, sai.toBuffer('image/png'));
  };
  return amb;
}

/** Faz o drawImage aceitar o canvas falso (a vista plana usa uma tela de fundo). */
(function () {
  const p = Object.getPrototypeOf(createCanvas(2, 2).getContext('2d'));
  const d = p.drawImage;
  p.drawImage = function (im, ...r) { return d.call(this, im && im.interno ? im.interno : im, ...r); };
})();

module.exports = { monta, NM };
