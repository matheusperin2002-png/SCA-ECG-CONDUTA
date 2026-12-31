/*
 * Vista "foto" do tabuleiro: o cenário foi fotografado antes, no Blender, de câmeras fixas (cenario/cameras.json),
 * e aqui se desenha por cima, na MESMA câmera, só o que muda: marcas das casas, pessoinhas, brilho da água e fogos.
 *
 *   VistaFoto.cria(jogo, elemento, tela, { imagens, cameras, Gente, desenhaSimbolo, lugares, lugarDoMonumento, avisa, desiste })
 *
 * Cumpre a mesma interface das outras vistas de tabuleiro.js. Aproximar e arrastar é recortar a imagem
 * (camera.setViewOffset): a câmera nunca se mexe, e por isso tudo continua encaixado ao pixel.
 *   avisa()          pede um quadro novo (uma imagem chegou)
 *   desiste(motivo)  a imagem geral não veio: o condutor troca de vista
 */
(function (raiz) {
  'use strict';
  const VOLTA = Math.PI * 2;
  const limita = (v, a, b) => Math.max(a, Math.min(b, v));
  const mistura = (a, b, t) => a + (b - a) * t;
  const suave = (a, b, x) => { const t = limita((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const sorteador = (semente) => {
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const ESPERA_GERAL = 8000; // ms até desistir da imagem geral
  const CORTE = 250; // ms da passagem de uma câmera para a outra
  const MAX_FOTOS = 3; // imagens na placa de vídeo ao mesmo tempo
  const OCIOSO = 45000; // depois disso a água para, até alguém mexer

  /* ------------------------------------------------------------------ */
  /* 1. Imagens: baixadas uma vez, guardadas comprimidas                  */
  /* ------------------------------------------------------------------ */

  /** Pastas onde procurar as imagens, na ordem. A página pública passa pelo htmlpreview, que põe um <base>. */
  function pastas(extra) {
    const lista = [];
    const poe = (b) => { try { const u = new raiz.URL('cenario/', b).href; if (/^(https?|file|blob):/.test(u) && !lista.includes(u)) lista.push(u); } catch (e) { /* endereço sem pasta */ } };
    try { poe(raiz.document.baseURI); } catch (e) { /* sem página */ }
    try {
      const m = /github\.com\/([^/?#]+)\/([^/?#]+)\/blob\/([^?#]+\/)?[^/?#]*/.exec(decodeURIComponent(raiz.location.href));
      if (m) poe('https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + (m[3] || ''));
    } catch (e) { /* endereço comum */ }
    [].concat(extra || []).forEach((b) => { if (b) poe(b); });
    return lista;
  }

  function criaImagens(op) {
    const guardadas = new Map(); // arquivo -> promessa de {blob} ou {url}
    const prontas = new Set();
    const lista = () => pastas(op && op.alternativa);
    const abre = (url, cors) => new Promise((ok, nao) => {
      const im = new raiz.Image();
      if (cors) im.crossOrigin = 'anonymous';
      im.onload = () => { const d = im.decode ? im.decode().catch(() => {}) : null; if (d) d.then(() => ok(im)); else ok(im); };
      im.onerror = () => nao(new Error('imagem não abriu'));
      im.src = url;
    });
    /* rede: build.py tira este pedaço da página do claude.ai, que não pode usar fetch; lá as imagens abrem por <img> */
    const busca = async (url) => {
      const corta = raiz.AbortController ? new raiz.AbortController() : null;
      const relogio = corta ? raiz.setTimeout(() => corta.abort(), 25000) : 0;
      try {
        const r = await raiz.fetch(url, corta ? { signal: corta.signal } : {});
        if (!r.ok) throw new Error('resposta ' + r.status);
        const b = await r.blob();
        if (b.size < 200) throw new Error('imagem vazia');
        return { blob: b };
      } finally { raiz.clearTimeout(relogio); }
    };
    /* fim da rede */
    const baixa = (arquivo) => {
      if (guardadas.has(arquivo)) return guardadas.get(arquivo);
      const p = (async () => {
        let erro = new Error('sem endereço para ' + arquivo);
        for (const base of lista()) {
          const url = new raiz.URL(arquivo, base).href;
          if (raiz.fetch && typeof busca === 'function') { try { return await busca(url); } catch (e) { erro = e; } }
          try { await abre(url, true); return { url }; } catch (e) { erro = e; } // a página pode proibir fetch e aceitar <img>
        }
        throw erro;
      })();
      guardadas.set(arquivo, p);
      p.then(() => prontas.add(arquivo), () => {});
      p.catch(() => { if (guardadas.get(arquivo) === p) guardadas.delete(arquivo); }); // pode tentar de novo depois
      return p;
    };
    return {
      baixa,
      tem: (arquivo) => prontas.has(arquivo),
      /** Imagem pronta para a placa de vídeo. Quem pede chama `solta` depois de usar. */
      async pega(arquivo) {
        const g = await baixa(arquivo);
        if (g.url) return { imagem: await abre(g.url, true), solta() {} };
        const url = raiz.URL.createObjectURL(g.blob);
        try {
          const imagem = await abre(url, false);
          return { imagem, solta() { raiz.URL.revokeObjectURL(url); } };
        } catch (e) {
          raiz.URL.revokeObjectURL(url);
          throw e;
        }
      },
      /** Baixa tudo em segundo plano, uma de cada vez, para não disputar a rede com o jogo. */
      async aquece(arquivos) { for (const a of arquivos) { try { await baixa(a); } catch (e) { /* tenta de novo quando precisar */ } } },
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2. A vista                                                           */
  /* ------------------------------------------------------------------ */

  function cria(jogo, elemento, tela, op) {
    const THREE = raiz.THREE;
    if (!THREE) throw new Error('three.js não carregou');
    const { imagens, Gente, desenhaSimbolo, lugares } = op;
    const avisa = op.avisa || (() => {});
    const desiste = op.desiste || (() => {});
    const doc = tela.ownerDocument || raiz.document;
    const traco = jogo.traco;
    const nEq = jogo.equipes.length;
    const fim = traco.lista[traco.casas];

    const cams = {};
    (op.cameras || []).forEach((c) => { if (c && c.nome && c.arquivo && c.larg > 0 && c.alt > 0) cams[c.nome] = Object.assign({}, c); });
    if (!cams.geral) throw new Error('sem a câmera geral');

    const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: false, stencil: false, powerPreference: 'default' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setClearColor(0x06141c, 1);
    renderer.info.autoReset = true;
    const descartaveis = [];
    const guarda = (x) => { descartaveis.push(x); return x; };
    const cena = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 0.75, 0.4, 160);
    const v3 = new THREE.Vector3();
    const novaTela = (l, a) => { const c = doc.createElement('canvas'); c.width = l; c.height = a; return c; };
    const mips = renderer.capabilities.isWebGL2;

    /* ---------- câmeras: cada uma sabe projetar em pixels da imagem ---------- */
    Object.keys(cams).forEach((n) => {
      const c = cams[n];
      const k = new THREE.PerspectiveCamera(c.fov, c.larg / c.alt, 0.4, 160);
      k.position.set(c.pos[0], c.pos[1], c.pos[2]);
      k.lookAt(c.alvo[0], c.alvo[1], c.alvo[2]);
      k.updateMatrixWorld();
      k.updateProjectionMatrix();
      c.k = k;
      c.tg = Math.tan((c.fov * Math.PI) / 360);
      /** Ponto do mundo em pixels da imagem inteira, com a profundidade. */
      c.projeta = (x, y, z) => {
        v3.set(x, y, z).applyMatrix4(k.matrixWorldInverse);
        const d = -v3.z;
        const f = c.alt / 2 / c.tg / Math.max(0.05, d);
        return { x: c.larg / 2 + v3.x * f, y: c.alt / 2 - v3.y * f, d, f }; // f = pixels da imagem por metro ali
      };
    });
    const perto = Object.keys(cams).filter((n) => Number.isFinite(cams[n].s0) && Number.isFinite(cams[n].s1) && n !== 'geral');
    const mon = op.lugarDoMonumento ? op.lugarDoMonumento(traco) : { x: fim.x + 0.6, y: fim.topo + 2, z: fim.z - 6.1, topo: fim.topo + 8.4, raio: 2.9 };

    /** O que precisa caber na tela em cada câmera parada. */
    const caixaDe = (c) => {
      const pts = [];
      if (c.nome === 'chegada') {
        pts.push([fim.x - 1.8, fim.topo, fim.z + 1.9], [fim.x + 1.8, fim.topo, fim.z + 1.9], [mon.x - 1.9, mon.topo + 1.2, mon.z], [mon.x + 1.9, mon.topo + 1.2, mon.z], [mon.x, mon.topo + 4.2, mon.z]);
      } else {
        traco.lista.forEach((q) => [-1, 1].forEach((l) => pts.push([q.x + q.nx * q.larg * 0.55 * l, q.topo, q.z + q.nz * q.larg * 0.55 * l])));
        pts.push([mon.x, mon.topo + 0.9, mon.z]);
      }
      const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
      pts.forEach((p) => { const q = c.projeta(p[0], p[1], p[2]); b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.y0 = Math.min(b.y0, q.y); b.y1 = Math.max(b.y1, q.y); });
      return b;
    };
    cams.geral.caixa = caixaDe(cams.geral);
    if (cams.chegada) cams.chegada.caixa = caixaDe(cams.chegada);

    /* ---------- imagens na placa de vídeo ---------- */
    const branco = (function () {
      const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
      t.needsUpdate = true;
      return guarda(t);
    })();
    const fotos = new Map(); // nome -> {estado:'vindo'|'pronta'|'falhou', foto, agua, uso, quando}
    let destruida = false;
    let conta = 0;
    const fazTextura = (g) => {
      const im = g.imagem;
      const t = new THREE.Texture(im);
      t.flipY = false; // a primeira linha é o alto da imagem
      t.generateMipmaps = mips;
      t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      renderer.initTexture(t);
      t.image = { width: im.width, height: im.height }; // já está na placa: não segura a imagem aberta
      if (g.solta) g.solta();
      return t;
    };
    const soltaFoto = (n) => {
      const f = fotos.get(n);
      if (!f) return;
      if (f.foto) f.foto.dispose();
      if (f.agua) f.agua.dispose();
      fotos.delete(n);
    };
    let segura = []; // nomes que não podem sair da memória agora
    const enxuga = () => {
      const prontas = [...fotos.keys()].filter((n) => fotos.get(n).estado === 'pronta');
      let sobra = prontas.length - MAX_FOTOS;
      prontas.sort((a, b) => fotos.get(a).uso - fotos.get(b).uso).forEach((n) => {
        if (sobra > 0 && n !== 'geral' && n !== ativa && !segura.includes(n)) { soltaFoto(n); sobra--; }
      });
    };
    const agoraMs = () => (raiz.performance && raiz.performance.now ? raiz.performance.now() : Date.now());
    const prepara = (n) => {
      const c = cams[n];
      if (!c || destruida) return;
      const ja = fotos.get(n);
      if (ja && !(ja.estado === 'falhou' && agoraMs() - ja.quando > 4000)) return;
      const f = { estado: 'vindo', foto: null, agua: null, uso: ++conta, quando: agoraMs() };
      fotos.set(n, f);
      imagens.pega(c.arquivo).then((g) => {
        if (destruida || fotos.get(n) !== f) { if (g.solta) g.solta(); return null; }
        f.foto = fazTextura(g);
        f.estado = 'pronta';
        enxuga();
        sujo = true;
        avisa();
        if (!c.agua || jogo.quieto) return null;
        return imagens.pega(c.agua).then((m) => { // a máscara é enfeite: sem ela, a água fica parada
          if (destruida || fotos.get(n) !== f) { if (m.solta) m.solta(); return; }
          f.agua = fazTextura(m);
          sujo = true;
          avisa();
        }).catch(() => {});
      }).catch((e) => {
        if (destruida || fotos.get(n) !== f) return;
        f.estado = 'falhou';
        f.quando = agoraMs();
        if (n === 'geral') falhouGeral(e);
      });
    };
    const pronta = (n) => { const f = fotos.get(n); return !!f && f.estado === 'pronta'; };
    let desistiu = false;
    const abandona = (motivo) => { if (desistiu || destruida || pronta('geral')) return; desistiu = true; raiz.clearTimeout(relogioGeral); desiste(motivo); };
    const falhouGeral = (e) => abandona(new Error('a imagem do cenário não carregou: ' + ((e && e.message) || e)));
    const relogioGeral = raiz.setTimeout(() => abandona(new Error('a imagem do cenário demorou')), ESPERA_GERAL);

    /* ---------- o fundo ---------- */
    let ativa = 'geral';
    const uRec = { value: new THREE.Vector4(0, 0, 1, 1) };
    const uFoto = { value: branco };
    const uTem = { value: 0 };
    const uClarao = { value: new THREE.Color(0, 0, 0) };
    const uPxm = { value: 20 };
    const uFundo = { tFoto: uFoto, tAgua: { value: branco }, uRec, uT: { value: 0 }, uOnda: { value: 0 }, uTem, uClarao };
    const quadro2 = guarda(new THREE.BufferGeometry());
    quadro2.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quadro2.setIndex([0, 1, 2, 0, 2, 3]);
    const fundo = new THREE.Mesh(quadro2, guarda(new THREE.ShaderMaterial({
      uniforms: uFundo, depthTest: false, depthWrite: false,
      vertexShader: 'uniform vec4 uRec; varying vec2 vU; void main(){ vU = uRec.xy + vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5) * uRec.zw; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tFoto, tAgua; uniform float uT, uOnda, uTem; uniform vec3 uClarao; uniform vec4 uRec; varying vec2 vU;',
        'void main(){',
        '  vec3 noite = mix(vec3(0.03,0.07,0.15), vec3(0.05,0.17,0.21), smoothstep(0.0, 0.35, vU.y));',
        '  if (uTem < 0.001) { gl_FragColor = vec4(noite, 1.0); return; }',
        '  float fora = max(max(-vU.x, vU.x - 1.0), max(-vU.y, vU.y - 1.0));',
        '  bool sobra = uRec.x < -0.001 || uRec.y < -0.001; vec3 c, resto = vec3(0.0); float troca = sobra ? smoothstep(-0.055, -0.004, fora) : 0.0;',
        '  if (troca > 0.0) {', // tela de outra proporção: a cor da borda continua, cada vez mais desfocada e escura
        '    float r = 0.014 + clamp(fora, 0.0, 0.5) * 0.35; vec2 b = clamp(vU, 0.014, 0.986);',
        '    for (int i = 0; i < 12; i++) { float a = float(i) * 2.4; resto += texture2D(tFoto, clamp(b + vec2(cos(a), sin(a)) * r * sqrt((float(i) + 0.5) / 12.0), 0.002, 0.998)).rgb; }',
        '    resto *= mix(1.0, 0.14, smoothstep(0.0, 0.3, fora)) / 12.0; c = resto;',
        '  }',
        '  if (troca < 1.0) {',
        '    vec2 p = vU; float m = texture2D(tAgua, p).r * uOnda;',
        '    if (m > 0.02) {',
        '      float q = mix(0.4, 1.0, p.y);',
        '      vec2 d = vec2(sin(p.y * 520.0 / q + uT * 1.9 + 2.6 * sin(p.x * 27.0 + uT * 0.6)) * 0.0021, sin(p.y * 330.0 / q - uT * 1.4 + p.x * 38.0) * 0.0012) * m * q;',
        '      d *= step(0.4, texture2D(tAgua, p + d).r);',
        '      p += d;',
        '    }',
        '    c = texture2D(tFoto, p).rgb;',
        '    float g = sin(vU.y * 700.0 + uT * 2.1 + 5.0 * sin(vU.x * 41.0 - uT * 0.8)) * sin(vU.x * 260.0 + uT * 1.3 + 3.0 * sin(vU.y * 90.0));',
        '    c *= 1.0 + m * 0.13 * g;',
        '    c += uClarao * (m * (0.10 + 0.10 * max(0.0, g)));',
        '    c = mix(c, resto, troca);',
        '  }',
        '  c = c * (1.0 + 0.35 * uClarao) + uClarao * 0.012;',
        '  gl_FragColor = vec4(mix(noite, c, uTem), 1.0);',
        '}'].join('\n'),
    })));
    fundo.frustumCulled = false;
    fundo.renderOrder = -100;
    cena.add(fundo);

    /* ---------- chão invisível: esconde o que o morro taparia ---------- */
    (function () {
      const x0 = -13, z0 = -14, d = 0.42, nx = 63, nz = 64;
      const pos = [], idx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = x0 + i * d, z = z0 + j * d;
        pos.push(x, traco.altura(x, z) - 0.24, z);
        if (i < nx - 1 && j < nz - 1) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
      }
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, guarda(new THREE.MeshBasicMaterial({ colorWrite: false })));
      m.renderOrder = -50;
      m.frustumCulled = false;
      cena.add(m);
    })();

    /* ---------- marcas pintadas na pedra ---------- */
    const ruido = (function () {
      const s = sorteador(5);
      const n = 128, d = new Uint8Array(n * n * 4);
      const camada = (p) => { const g = []; for (let i = 0; i < p * p; i++) g.push(s()); return (x, y) => { const fx = (x / n) * p, fy = (y / n) * p; const a = Math.floor(fx), b = Math.floor(fy); const u = suave(0, 1, fx - a), v = suave(0, 1, fy - b); const e = (i, j) => g[((j % p) * p) + (i % p)]; return mistura(mistura(e(a, b), e(a + 1, b), u), mistura(e(a, b + 1), e(a + 1, b + 1), u), v); }; };
      const c1 = camada(8), c2 = camada(24), c3 = camada(64);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 255 * limita(c1(x, y) * 0.35 + c2(x, y) * 0.35 + c3(x, y) * 0.3, 0, 1); const k = (y * n + x) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; }
      const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return guarda(t);
    })();
    // a tinta recebe a luz que a foto tem naquele ponto: a pedra tem albedo perto de 0,3
    const LUZ = [
      'uniform sampler2D tFoto, tRuido; uniform vec4 uRec; uniform float uTem, uPxm; varying vec4 vClip; varying vec2 vM;',
      'vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }',
      'vec2 naFoto(){ return uRec.xy + (vClip.xy / vClip.w * vec2(0.5, -0.5) + 0.5) * uRec.zw; }',
      'vec3 foto(vec2 u){ return mix(vec3(0.13, 0.13, 0.14), lin(texture2D(tFoto, u).rgb), uTem); }',
      'vec3 luz(vec2 u, vec3 f){ vec3 b = f; float r = 0.006; b += foto(u + vec2(r, 0.0)) + foto(u - vec2(r, 0.0)) + foto(u + vec2(0.0, r)) + foto(u - vec2(0.0, r)); return clamp(mix(b / 5.0, f, 0.45) / 0.3, 0.05, 2.6); }',
      'float gasta(){ return texture2D(tRuido, vM * 0.31).r * 0.6 + texture2D(tRuido, vM * 1.13 + 0.37).r * 0.4; }',
      'vec4 sai(vec3 c, float a){ return vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), a); }',
    ].join('\n');
    const uTinta = { tFoto: uFoto, tRuido: { value: ruido }, uRec, uTem, uPxm };
    const TOM = { a: 0, b: 1, laranja: 2, saida: 3, chegada: 4 };
    const marcas = (function () {
      const pos = [], dado = [], idx = [];
      const inter = new Set(jogo.interroga);
      const fita = (sA, sB, larg, tom, n, sobe) => {
        const b = pos.length / 3;
        for (let i = 0; i <= n; i++) {
          const s = mistura(sA, sB, i / n);
          [-1, 1].forEach((l) => {
            const p = traco.naTrilha(s, (l * larg) / 2);
            pos.push(p.x, p.y + 0.2 + (sobe || 0.012), p.z);
            dado.push(s - sA, (l * larg) / 2, tom, sB - sA);
          });
          if (i < n) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
      };
      const L = traco.larg;
      for (let i = 0; i < traco.casas; i++) {
        const c = traco.lista[i];
        const tom = i === 0 ? TOM.saida : inter.has(i) ? TOM.laranja : i % 2 ? TOM.a : TOM.b;
        fita(c.s - c.compr / 2, c.s + c.compr / 2, L, tom, Math.max(3, Math.ceil(c.compr / 0.3)));
      }
      const u = traco.lista[traco.casas - 1];
      const sF = u.s + u.compr / 2;
      fita(sF, sF + 0.34, L, TOM.chegada, 3);
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('dado', new THREE.Float32BufferAttribute(dado, 4));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, guarda(new THREE.ShaderMaterial({
        uniforms: uTinta, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'attribute vec4 dado; varying vec4 vD, vClip; varying vec2 vM; void main(){ vD = dado; vM = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vClip = gl_Position; }',
        fragmentShader: LUZ + '\n' + [
          'varying vec4 vD;',
          'void main(){',
          '  vec2 u = naFoto(); vec3 f = foto(u); vec3 l = luz(u, f); float g = gasta();',
          '  float px = 1.0 / uPxm;', // um ponto da tela, em metros
          '  float w = max(0.045, 1.15 * px); float meia = 0.66;',
          '  float ponta = min(vD.x, vD.w - vD.x); float lado = meia - abs(vD.y);',
          '  float risco = 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.7 * px + 0.012, ponta);',
          '  float beira = 1.0 - smoothstep(w, w + 0.7 * px + 0.012, lado);',
          '  float traco = max(risco * 0.92, beira * 0.62);',
          '  float falha = smoothstep(0.24, 0.42, g);', // tinta gasta
          '  vec3 piso; float a;',
          '  if (vD.z > 3.5) {',
          '    float q = mod(floor(vD.x / 0.17) + floor((vD.y + meia) / 0.165), 2.0);',
          '    piso = mix(vec3(0.03), vec3(0.95), q) * (l + 0.10); a = 0.93; traco = 0.0;',
          '  } else if (vD.z > 2.5) { piso = vec3(0.10, 0.62, 0.52) * l + vec3(0.0, 0.035, 0.03); a = 0.5 * mix(0.7, 1.0, falha);',
          '  } else if (vD.z > 1.5) { piso = vec3(1.0, 0.30, 0.015) * (l * 1.1 + 0.10); a = 0.90 * mix(0.62, 1.0, falha);',
          '  } else if (vD.z > 0.5) { piso = f * 0.62; a = 0.85;',
          '  } else { piso = f * 1.22 + vec3(0.62) * l * 0.07; a = 0.85; }',
          '  vec3 risca = vec3(0.90, 0.88, 0.82) * l + 0.03;',
          '  float t = traco * mix(0.35, 1.0, falha);',
          '  gl_FragColor = sai(mix(piso, risca, t), max(a, t));',
          '}'].join('\n'),
      })));
      m.frustumCulled = false;
      m.renderOrder = 1;
      cena.add(m);
      return m;
    })();
    /** Pedra lisa, só enquanto a foto não chega. */
    const pedraLisa = (function () {
      const pos = [], idx = [];
      const N = 260;
      for (let i = 0; i <= N; i++) {
        const s = mistura(-traco.SAIDA - 0.1, traco.total, i / N);
        [-1, 1].forEach((l) => { const p = traco.naTrilha(s, l * (traco.larg / 2 + 0.06)); pos.push(p.x, p.y + 0.2, p.z); });
        if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const b = pos.length / 3;
      pos.push(fim.x, fim.topo - 0.01, fim.z);
      for (let i = 0; i <= 32; i++) { const a = (i / 32) * VOLTA; pos.push(fim.x + Math.cos(a) * traco.RAIO_MIRANTE, fim.topo - 0.01, fim.z + Math.sin(a) * traco.RAIO_MIRANTE); if (i < 32) idx.push(b, b + 1 + i, b + 2 + i); }
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, guarda(new THREE.MeshBasicMaterial({ color: 0x3a3c40, side: THREE.DoubleSide })));
      m.frustumCulled = false;
      m.renderOrder = -10;
      cena.add(m);
      return m;
    })();

    /* ---------- números, interrogações e palavras: de pé para quem olha ---------- */
    const FONTE = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
    const letreiros = [];
    (function () {
      const inter = new Set(jogo.interroga);
      for (let i = 1; i < traco.casas; i++) {
        const c = traco.lista[i];
        if (inter.has(i)) letreiros.push({ t: '?', x: c.x, y: c.topo, z: c.z, k: (i % 5 === 1 || i % 5 === 4) ? 0.95 : 1.1 });
        else if (i % 5 === 0) letreiros.push({ t: String(i), x: c.x, y: c.topo, z: c.z, k: inter.has(i - 1) || inter.has(i + 1) ? 0.84 : 1 });
      }
      const s = traco.lista[0];
      letreiros.push({ t: 'SAÍDA', x: s.x, y: s.topo, z: s.z, k: 0.85 });
      letreiros.push({ t: 'CHEGADA', x: fim.x, y: fim.topo, z: fim.z, k: 0.92, frente: 1.1 });
    })();
    const CEL = 128, COLS = 8;
    const unicos = [...new Set(letreiros.map((l) => l.t))];
    const curtos = unicos.filter((t) => t.length <= 3), longos = unicos.filter((t) => t.length > 3);
    const LIN = Math.ceil(curtos.length / COLS) + longos.length;
    const altAtlas = Math.pow(2, Math.ceil(Math.log2(Math.max(1, LIN) * CEL)));
    const atlasN = novaTela(CEL * COLS, altAtlas);
    const cel = {};
    (function () {
      const x = atlasN.getContext('2d');
      x.fillStyle = '#000';
      x.fillRect(0, 0, atlasN.width, atlasN.height);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineJoin = 'round';
      // vermelho = tinta clara; verde = contorno escuro
      const escreve = (t, cx, cy, corpo, largMax) => {
        x.font = '900 ' + corpo + 'px ' + FONTE;
        const w = x.measureText(t).width;
        const q = Math.min(1, largMax / w);
        x.save();
        x.translate(cx, cy + corpo * 0.04);
        x.scale(q, 1);
        x.globalCompositeOperation = 'lighter';
        x.strokeStyle = '#00ff00'; x.fillStyle = '#ff0000'; x.lineWidth = corpo * 0.2;
        x.strokeText(t, 0, 0);
        x.fillText(t, 0, 0);
        x.restore();
      };
      curtos.forEach((t, i) => {
        const c = i % COLS, l = Math.floor(i / COLS);
        escreve(t, c * CEL + CEL / 2, l * CEL + CEL / 2, t.length > 2 ? 74 : 92, CEL - 18);
        cel[t] = { u0: c / COLS, u1: (c + 1) / COLS, v0: (l * CEL) / altAtlas, v1: ((l + 1) * CEL) / altAtlas, asp: 1 };
      });
      const base = Math.ceil(curtos.length / COLS);
      longos.forEach((t, i) => {
        const l = base + i;
        escreve(t, CEL * 2.5, l * CEL + CEL / 2, 96, CEL * 5 - 24);
        cel[t] = { u0: 0, u1: 5 / COLS, v0: (l * CEL) / altAtlas, v1: ((l + 1) * CEL) / altAtlas, asp: 5 };
      });
    })();
    const texAtlas = (c) => {
      const t = guarda(new THREE.CanvasTexture(c));
      t.flipY = false;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
      return t;
    };
    const numeros = (function () {
      const n = letreiros.length;
      const g = guarda(new THREE.BufferGeometry());
      const p = new THREE.BufferAttribute(new Float32Array(n * 12), 3);
      p.setUsage(THREE.DynamicDrawUsage);
      const uv = [], idx = [];
      letreiros.forEach((l, i) => { const c = cel[l.t]; uv.push(c.u0, c.v1, c.u1, c.v1, c.u1, c.v0, c.u0, c.v0); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
      g.setAttribute('position', p);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, guarda(new THREE.ShaderMaterial({
        uniforms: Object.assign({ tLetra: { value: texAtlas(atlasN) } }, uTinta), transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec4 vClip; varying vec2 vM, vL; void main(){ vL = uv; vM = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vClip = gl_Position; }',
        fragmentShader: 'uniform sampler2D tLetra; varying vec2 vL;\n' + LUZ + '\n' + [
          'void main(){',
          '  vec4 t = texture2D(tLetra, vL); if (t.r + t.g < 0.02) discard;',
          '  vec2 u = naFoto(); vec3 f = foto(u); vec3 l = luz(u, f);',
          '  float falha = mix(0.72, 1.0, smoothstep(0.2, 0.42, gasta()));',
          '  vec3 claro = vec3(1.0, 0.97, 0.88) * (l * 0.95 + 0.20);',
          '  float a = max(t.r * falha, t.g * 0.78);',
          '  gl_FragColor = sai(mix(f * 0.12, claro, t.r * falha), a);',
          '}'].join('\n'),
      })));
      m.frustumCulled = false;
      m.renderOrder = 2;
      cena.add(m);
      return m;
    })();
    const deitaNumeros = (c, escTela) => {
      const P = numeros.geometry.attributes.position.array;
      const [cx, cy, cz] = c.pos;
      const R = new THREE.Vector3(1, 0, 0).applyQuaternion(c.k.quaternion);
      const F = new THREE.Vector3(0, 0, -1).applyQuaternion(c.k.quaternion);
      const cosP = Math.hypot(F.x, F.z) || 1;
      const Fh = { x: F.x / cosP, z: F.z / cosP };
      letreiros.forEach((l, i) => {
        const w = cel[l.t];
        let fx = l.x - cx, fz = l.z - cz;
        const h = Math.hypot(fx, fz) || 1;
        // direção no chão que aparece na vertical da tela naquele ponto: o número fica de pé mesmo longe do centro
        const q = (l.x - cx) * R.x + (l.y - cy) * R.y + (l.z - cz) * R.z, fundoP = (l.x - cx) * F.x + (l.y - cy) * F.y + (l.z - cz) * F.z;
        const incl = limita((q * cosP) / Math.max(0.5, fundoP), -0.9, 0.9);
        fx = Fh.x + R.x * incl; fz = Fh.z + R.z * incl;
        const el = Math.atan2(cy - l.y, h);
        const pxm = c.projeta(l.x, l.y, l.z).f * escTela; // pontos de tela por metro ali
        const longo = w.asp > 1;
        const largura = longo ? limita(54 / pxm, 2.2, 3.5) * l.k : limita(21 / pxm, 1.05, 1.5) * l.k;
        const altura = longo ? limita((largura / w.asp) / Math.max(0.35, Math.sin(el)), 0.45, 1.2) : limita(largura / Math.max(0.5, Math.sin(el)), 1.05, 1.9);
        const ox = l.x - fx * (l.frente || 0), oz = l.z - fz * (l.frente || 0);
        const y = l.y + 0.02;
        const rx = R.x, rz = R.z; // horizontal da tela
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => {
          P[i * 12 + j * 3] = ox + (rx * a * largura + fx * b * altura) / 2;
          P[i * 12 + j * 3 + 1] = y;
          P[i * 12 + j * 3 + 2] = oz + (rz * a * largura + fz * b * altura) / 2;
        });
      });
      numeros.geometry.attributes.position.needsUpdate = true;
    };

    /* ---------- luz das pessoinhas: luar frio da esquerda, poste quente da direita ---------- */
    const ceuLuz = new THREE.HemisphereLight(0x9db8ff, 0x7a5a3c, 0.85);
    const luar = new THREE.DirectionalLight(0xbcd2ff, 0.75);
    luar.position.set(-6, 7, 4);
    const poste = new THREE.DirectionalLight(0xffb868, 1.0);
    poste.position.set(5, 4, 5);
    cena.add(ceuLuz, luar, luar.target, poste, poste.target);

    /* ---------- pessoinhas ---------- */
    const claraDemais = (hex) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.62; };
    const texSombra = (function () {
      const c = novaTela(64, 64), x = c.getContext('2d');
      const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, 'rgba(2,6,10,0.85)'); g.addColorStop(0.45, 'rgba(2,6,10,0.5)'); g.addColorStop(1, 'rgba(2,6,10,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return texAtlas(c);
    })();
    const chapa = guarda(new THREE.PlaneGeometry(2, 2));
    chapa.rotateX(-Math.PI / 2);
    const matSombra = guarda(new THREE.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false }));
    const discoDe = (hex) => {
      const pos = [], cr = [], idx = [];
      const N = 36;
      const c = new THREE.Color(hex).convertSRGBToLinear().multiplyScalar(claraDemais(hex) ? 0.72 : 0.9);
      const borda = claraDemais(hex) ? new THREE.Color(0x0a1c24).convertSRGBToLinear() : new THREE.Color(1, 1, 1);
      const escuro = new THREE.Color(0x04090c).convertSRGBToLinear();
      const anel = (r0, r1, q) => { const b = pos.length / 3; for (let i = 0; i <= N; i++) { const a = (i / N) * VOLTA; [r0, r1].forEach((r) => { pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); cr.push(q.r, q.g, q.b); }); if (i < N) { const k = b + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } };
      anel(0, 0.8, c); anel(0.8, 0.92, borda); anel(0.92, 1, escuro);
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cr, 3));
      g.setIndex(idx);
      return g;
    };
    const matDisco = guarda(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const gente = jogo.equipes.map((e, i) => {
      const b = Gente.cria(THREE, i, e.cor);
      b.grupo.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
      const disco = new THREE.Mesh(discoDe(e.cor), matDisco);
      disco.renderOrder = 4;
      const sombra = new THREE.Mesh(chapa, matSombra);
      sombra.renderOrder = 3;
      [b.grupo, disco, sombra].forEach((m) => { m.frustumCulled = false; cena.add(m); });
      return { b, disco, sombra, ry: null, fase: 0, x: 0, y: 0, z: 0, esc: 1, alegre: -1, andando: false, topo: 1 };
    });
    // brilho no chão de quem é a vez
    const halo = new THREE.Mesh((function () {
      const pos = [], cr = [], idx = [], N = 40;
      [[1.05, 0], [1.22, 1], [1.36, 1], [2.0, 0]].forEach(([r, f]) => { for (let i = 0; i <= N; i++) { const a = (i / N) * VOLTA; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); cr.push(0.62 * f, 0.33 * f, 0.07 * f); } });
      for (let l = 0; l < 3; l++) for (let i = 0; i < N; i++) { const k = l * (N + 1) + i; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
      const g = guarda(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cr, 3));
      g.setIndex(idx);
      return g;
    })(), guarda(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
    halo.renderOrder = 3.5;
    halo.frustumCulled = false;
    halo.visible = false;
    cena.add(halo);

    /* ---------- plaquinhas com o símbolo, em pontos de tela, sem se cobrirem ---------- */
    const atlasP = novaTela(1024, 256);
    (function () {
      const x = atlasP.getContext('2d');
      jogo.equipes.slice(0, 8).forEach((e, i) => [0, 1].forEach((vez) => {
        const cx = i * 128 + 64, cy = vez * 128 + 64;
        const bola = (r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, VOLTA); x.fill(); };
        bola(61, 'rgba(3,10,14,0.92)');
        bola(56, vez ? '#ffb52e' : '#ffffff');
        bola(vez ? 46 : 49, claraDemais(e.cor) ? '#0a1c24' : '#ffffff');
        bola(45, e.cor);
        x.fillStyle = claraDemais(e.cor) ? '#0a1c24' : '#ffffff';
        desenhaSimbolo(x, e.simbolo, cx, cy, 29);
      }));
    })();
    const placas = (function () {
      const g = guarda(new THREE.BufferGeometry());
      const p = new THREE.BufferAttribute(new Float32Array(nEq * 24), 3), u = new THREE.BufferAttribute(new Float32Array(nEq * 16), 2);
      p.setUsage(THREE.DynamicDrawUsage); u.setUsage(THREE.DynamicDrawUsage);
      const idx = [];
      for (let i = 0; i < nEq * 2; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      g.setAttribute('position', p); g.setAttribute('uv', u); g.setIndex(idx);
      const m = new THREE.Mesh(g, guarda(new THREE.ShaderMaterial({
        uniforms: { t: { value: texAtlas(atlasP) } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        // uv negativa = haste que liga a plaquinha à cabeça
        fragmentShader: 'uniform sampler2D t; varying vec2 vU; void main(){ if (vU.x < 0.0) { gl_FragColor = vec4(1.0, 1.0, 1.0, 0.85); return; } gl_FragColor = texture2D(t, vU); }',
      })));
      m.frustumCulled = false;
      m.renderOrder = 20;
      cena.add(m);
      return m;
    })();

    /* ---------- fogos ---------- */
    const FOGOS = 4600;
    const LONGE = 46;
    const fogos = (function () {
      const g = guarda(new THREE.BufferGeometry());
      const at = (n) => { const a = new THREE.BufferAttribute(new Float32Array(FOGOS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
      const A = { position: at(3), vel: at(3), cor: at(3), tempo: at(4) };
      Object.keys(A).forEach((k) => g.setAttribute(k, A[k]));
      for (let i = 0; i < FOGOS; i++) A.tempo.array[i * 4] = -1e6;
      const u = { uT: { value: 0 }, uEsc: { value: 400 }, uDpr: { value: 1 } };
      const m = guarda(new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        vertexShader: [ // tempo = (nascimento, duração, tamanho, peso)
          'attribute vec3 vel, cor; attribute vec4 tempo; uniform float uT, uEsc, uDpr; varying vec3 vC;',
          'void main(){',
          '  float t = uT - tempo.x;',
          '  if (t < 0.0 || t > tempo.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec3(0.0); return; }',
          '  vec3 p = position + vel * (1.0 - exp(-1.9 * t)) / 1.9; p.y -= tempo.w * t * t * 0.5;',
          '  vec4 mv = viewMatrix * vec4(p, 1.0); float vida = t / tempo.y;',
          '  float apaga = pow(max(1.0 - vida, 0.0), 1.25);',
          '  float cintila = mix(1.0, 0.55 + 0.75 * sin(uT * 31.0 + vel.x * 57.0 + vel.y * 91.0), smoothstep(0.55, 0.9, vida));',
          '  vC = cor * apaga * max(cintila, 0.0) * (1.0 + 0.9 * exp(-t * 7.0));',
          '  gl_PointSize = clamp(tempo.z * uEsc / max(0.1, -mv.z) * (0.65 + 0.35 * apaga), 1.6 * uDpr, 80.0);',
          '  gl_Position = projectionMatrix * mv;',
          '}'].join('\n'),
        fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float f = max(0.0, 1.0 - d); gl_FragColor = vec4(vC * (f * f * 0.8 + 0.85 * (1.0 - smoothstep(0.0, 0.5, d))), 1.0); }',
      }));
      const malha = new THREE.Points(g, m);
      malha.frustumCulled = false;
      malha.renderOrder = 8;
      malha.visible = false;
      cena.add(malha);
      let livre = 0;
      let ultimoFim = -1;
      const vivos = [];
      const poe = (p, v, c, nasce, dura, tam, peso) => {
        const i = livre;
        livre = (livre + 1) % FOGOS;
        A.position.array.set(p, i * 3); A.vel.array.set(v, i * 3); A.cor.array.set(c, i * 3); A.tempo.array.set([nasce, dura, tam, peso], i * 4);
        ultimoFim = Math.max(ultimoFim, nasce + dura);
      };
      const cor3 = (h) => new THREE.Color(h);
      /** o = centro, R = raio final, base = de onde sobe o risco, t = hora do estouro. */
      const estoura = (o, R, base, t, tipo, cor, cor2, semente) => {
        const s = sorteador(semente);
        const c1 = cor3(cor), c2 = cor3(cor2), ouro = cor3('#ffc46a');
        const tam = R * 0.125;
        const sobe = 0.85, kv = 1.9 / (1 - Math.exp(-1.9 * sobe));
        for (let k = 0; k < 16; k++) { const q = 1 - k / 16; poe(base, [(o[0] - base[0]) * kv, (o[1] - base[1]) * kv, (o[2] - base[2]) * kv], [0.8 * q, 0.55 * q, 0.28 * q], t - sobe + k * 0.022, sobe, tam * (0.6 * q + 0.15), 0); }
        const n = tipo === 'aro' ? 46 : tipo === 'palmeira' ? 22 : tipo === 'salgueiro' ? 54 : 72;
        const rep = tipo === 'palmeira' ? 9 : tipo === 'salgueiro' ? 7 : 4;
        const dura = tipo === 'salgueiro' ? 2.9 : tipo === 'palmeira' ? 2.3 : 1.9;
        const V = R * 1.95;
        const peso = R * (tipo === 'salgueiro' ? 0.36 : tipo === 'palmeira' ? 0.33 : 0.22);
        const g1 = s() * 3, g2 = s() * 0.9 + 0.3;
        for (let i = 0; i < n; i++) {
          let x, y, z, vel = V * (0.9 + s() * 0.2);
          if (tipo === 'aro') { const a = (i / n) * VOLTA; x = Math.cos(a); y = Math.sin(a) * Math.sin(g2 + 0.5); z = Math.sin(a) * 0.4; } else {
            y = 1 - ((i + 0.5) / n) * 2;
            const r = Math.sqrt(1 - y * y), a = i * 2.39996 + g1;
            x = Math.cos(a) * r; z = Math.sin(a) * r;
            if (tipo === 'peonia' && i % 3 === 0) vel *= 0.55;
            if (tipo === 'palmeira') y = y * 0.6 + 0.35;
          }
          const c = tipo === 'peonia' && i % 3 === 0 ? c2 : tipo === 'salgueiro' ? ouro : c1;
          for (let k = 0; k < rep; k++) { const q = Math.pow(1 - k / rep, 1.4); poe(o, [x * vel, y * vel, z * vel], [c.r * q * 1.25, c.g * q * 1.25, c.b * q * 1.25], t + k * 0.045, dura - k * 0.04, tam * (0.55 + 0.45 * q), peso); }
        }
        poe(o, [0, 0, 0], [0.5 + c1.r * 0.5, 0.42 + c1.g * 0.5, 0.34 + c1.b * 0.5], t, 0.26, R * 0.75, 0);
        vivos.push({ t, c: tipo === 'salgueiro' ? ouro : c1 });
        if (vivos.length > 14) vivos.shift();
        Object.keys(A).forEach((k) => { A[k].needsUpdate = true; });
        malha.visible = true;
      };
      return {
        malha, u, estoura,
        acabou: (t) => t > ultimoFim,
        clarao(t, alvo) {
          alvo.setRGB(0, 0, 0);
          let tudo = 0;
          vivos.forEach((v) => { const d = t - v.t; if (d < 0 || d > 1.6) return; const q = Math.exp(-d * 3.4) * Math.min(1, d * 22); alvo.r += v.c.r * q; alvo.g += v.c.g * q; alvo.b += v.c.b * q; tudo += q; });
          const m = Math.max(1, alvo.r, alvo.g, alvo.b);
          alvo.multiplyScalar(1 / m);
          return Math.min(1.6, tudo);
        },
        limpa() { for (let i = 0; i < FOGOS; i++) A.tempo.array[i * 4] = -1e6; A.tempo.needsUpdate = true; vivos.length = 0; ultimoFim = -1; malha.visible = false; },
      };
    })();
    const CORES = ['#ffa726', '#ff5a13', '#22dcc0', '#ffd77a', '#ff2f2f', '#3fb4ff', '#ff4f7b', '#a4ee3c'];
    /** Um estouro no pedaço de céu que está na tela agora, sem passar na frente do Cristo. fx de -1 a 1, fy de 0 (morros) a 1 (alto). */
    const soltaNoCeu = (t, fx, fy, tam, tipo, i1, i2, semente) => {
      const c = cams[ativa];
      const r = recorte(c, atual);
      const x0 = Math.max(0, r.x), x1 = Math.min(c.larg, r.x + r.l), y0 = Math.max(0, r.y);
      const horiz = c.projeta(c.pos[0], c.pos[1] + 0.12 * 40, c.pos[2] - 40).y; // sete graus acima do horizonte: por cima dos morros
      const L = x1 - x0;
      let R = tam * L;
      const ceuAlt = horiz - y0;
      R = Math.min(R, Math.max(L * 0.07, ceuAlt * 0.42));
      let px = (x0 + x1) / 2 + (fx * (L - R)) / 2;
      const py = ceuAlt > R * 1.4 ? mistura(horiz - R * 0.8, y0 + R * 0.75, fy) : y0 + Math.max(0, ceuAlt) * 0.35;
      const m0 = c.projeta(mon.x, mon.topo, mon.z);
      const meiaLarg = 2.3 * m0.f;
      if (m0.d > 1 && py + R > m0.y && Math.abs(px - m0.x) < meiaLarg + R * 0.8) px = m0.x + (px < m0.x ? -1 : 1) * (meiaLarg + R * 0.8);
      const mundo = (x, y) => { v3.set((x - c.larg / 2) / (c.alt / 2) * c.tg * LONGE, (c.alt / 2 - y) / (c.alt / 2) * c.tg * LONGE, -LONGE).applyMatrix4(c.k.matrixWorld); return [v3.x, v3.y, v3.z]; };
      const pm = c.alt / 2 / c.tg / LONGE;
      fogos.estoura(mundo(px, py), R / pm, mundo(px + (px - (x0 + x1) / 2) * -0.15, Math.max(horiz, py + R)), t, tipo, CORES[i1 % 8], CORES[i2 % 8], semente);
    };

    /* ---------- passagem de uma câmera para a outra ---------- */
    const uCorte = { t: { value: null }, a: { value: 0 } };
    const pano = new THREE.Mesh(quadro2, guarda(new THREE.ShaderMaterial({
      uniforms: uCorte, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vU; void main(){ vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D t; uniform float a; varying vec2 vU; void main(){ gl_FragColor = vec4(texture2D(t, vU).rgb, a); }',
    })));
    pano.frustumCulled = false;
    pano.renderOrder = 100;
    pano.visible = false;
    cena.add(pano);
    let copiaTela = null;
    const origem = new THREE.Vector2(0, 0);

    /* ---------- enquadramento: qual pedaço da imagem aparece ---------- */
    let largTela = 390, altTela = 420, pontoPx = 1;
    let medida = false;
    let sujo = true;
    const atual = { x: 0, y: 0, esc: 1 }; // centro, em pixels da imagem, e pontos de tela por pixel da imagem
    const meta = { x: 0, y: 0, esc: 1 };
    let modoCam = 'geral'; // geral | peao | filme | festa
    let mao = false;
    let olhado = null; // quem a câmera de perto acompanha
    const cobre = (c) => Math.max(largTela / c.larg, altTela / c.alt);
    /** Escala em que a câmera parada mostra tudo o que importa. */
    const escalaBase = (c) => {
      const k = cobre(c);
      if (!c.caixa) return k;
      const b = c.caixa;
      const cabe = Math.min((largTela - 6) / (b.x1 - b.x0), (altTela - 12) / (b.y1 - b.y0));
      if (cabe < k && cabe > k * 0.975) return k; // falta pouco: melhor a foto cobrir a tela inteira
      return limita(cabe, Math.min(k, Math.min(largTela / c.larg, altTela / c.alt)), k * 1.5);
    };
    const recorte = (c, e) => { const l = largTela / e.esc, a = altTela / e.esc; return { x: e.x - l / 2, y: e.y - a / 2, l, a }; };
    const prende = (c, e) => {
      const k = escalaBase(c);
      e.esc = limita(e.esc, Math.min(k, cobre(c)), Math.max(k, cobre(c)) * 3.4);
      const l = largTela / e.esc / 2, a = altTela / e.esc / 2;
      // o que não cobre a tela fica centrado no que importa; o resto não passa da borda da foto
      e.x = l * 2 >= c.larg ? c.larg / 2 : limita(e.x, l, c.larg - l);
      e.y = a * 2 >= c.alt ? c.alt / 2 : limita(e.y, a, c.alt - a);
      return e;
    };
    const poeGeral = (c, e) => {
      const b = c.caixa || { x0: 0, x1: c.larg, y0: 0, y1: c.alt };
      e.esc = escalaBase(c);
      e.x = (b.x0 + b.x1) / 2;
      const sobra = altTela / e.esc - (b.y1 - b.y0);
      e.y = (b.y0 + b.y1) / 2 - Math.max(0, sobra) * 0.06; // a sobra vai um pouco mais para o céu
      return prende(c, e);
    };
    const poePerto = (c, g, e) => {
      const q = c.projeta(g.x, g.y + 0.5, g.z);
      const k = cobre(c);
      // a pessoa fica com uns 58 pontos de altura, dentro do que a imagem aguenta
      if (!mao) e.esc = limita(58 / (0.95 * g.esc * q.f), c.nome === 'geral' ? k * 1.9 : k, k * (c.nome === 'geral' ? 2.6 : 2));
      e.x = q.x;
      e.y = q.y - (altTela / e.esc) * 0.08;
      return prende(c, e);
    };
    const aplicaCam = () => {
      const c = cams[ativa];
      const r = recorte(c, atual);
      camera.position.copy(c.k.position);
      camera.quaternion.copy(c.k.quaternion);
      camera.fov = c.fov;
      camera.aspect = c.larg / c.alt;
      camera.setViewOffset(c.larg, c.alt, r.x, r.y, r.l, r.a);
      camera.updateMatrixWorld();
      uRec.value.set(r.x / c.larg, r.y / c.alt, r.l / c.larg, r.a / c.alt);
      const f = fotos.get(ativa);
      const tem = !!(f && f.foto);
      if (tem) f.uso = ++conta;
      uFoto.value = tem ? f.foto : branco;
      uFundo.tAgua.value = tem && f.agua ? f.agua : branco;
      uFundo.uOnda.value = tem && f.agua && !jogo.quieto ? 1 : 0;
      const alvo = c.projeta(...(ativa === 'geral' ? [0, 1, 0] : c.alvo));
      uPxm.value = Math.max(4, alvo.f * atual.esc);
    };
    let numerosDe = '';
    const ajeitaNumeros = () => {
      const c = cams[ativa];
      const e = modoCam === 'geral' || !mao ? atual.esc : atual.esc;
      const chave = ativa + Math.round(Math.log(e) * 12) + '/' + largTela;
      if (chave === numerosDe) return;
      numerosDe = chave;
      deitaNumeros(c, e);
    };
    /** Corta para outra câmera. A cena velha fica por cima, sumindo. */
    let corteEm = -1e9;
    const corta = (n, agora) => {
      if (n === ativa) return;
      if (!jogo.quieto && pronta(ativa) && medida && !destruida) {
        try {
          pano.visible = false;
          desenha();
          const l = tela.width, a = tela.height;
          if (!copiaTela || copiaTela.image.width !== l || copiaTela.image.height !== a) {
            if (copiaTela) copiaTela.dispose();
            copiaTela = new THREE.DataTexture(new Uint8Array(l * a * 3), l, a, THREE.RGBFormat);
            copiaTela.minFilter = copiaTela.magFilter = THREE.LinearFilter;
            copiaTela.needsUpdate = true;
            renderer.initTexture(copiaTela);
            copiaTela.image = { width: l, height: a };
          }
          renderer.copyFramebufferToTexture(origem, copiaTela);
          uCorte.t.value = copiaTela;
          corteEm = agora;
        } catch (e) { corteEm = -1e9; }
      }
      ativa = n;
      sujo = true;
    };

    /* ---------- o filme de quem anda ---------- */
    const JUNTA = 0.3; // sobra nas pontas do trecho de cada câmera
    const planoDe = (sA, sB, dura, noFim) => {
      const dir = sB >= sA ? 1 : -1;
      const nomes = perto.filter((n) => n !== 'chegada' && !(fotos.get(n) && fotos.get(n).estado === 'falhou'));
      const minS = Math.min(...nomes.map((n) => cams[n].s0)), maxS = Math.max(...nomes.map((n) => cams[n].s1));
      const faixa = (n) => { const c = cams[n]; return [c.s0 <= minS ? -99 : c.s0 + JUNTA, c.s1 >= maxS ? 999 : c.s1 - JUNTA]; };
      const segs = [];
      let s = sA;
      for (let volta = 0; volta < 20; volta++) {
        let melhor = null, ate = 0;
        nomes.forEach((n) => { const [a, b] = faixa(n); if (s >= a && s <= b) { const q = dir > 0 ? b : a; if (melhor === null || (q - ate) * dir > 0) { melhor = n; ate = q; } } });
        if (!melhor) return [{ cam: 'geral', a: sA, b: sB }];
        const f = (ate - sB) * dir >= 0 ? sB : ate;
        segs.push({ cam: melhor, a: s, b: f });
        if (f === sB) break;
        s = f + dir * 0.01;
      }
      const ms = (g) => (Math.abs(g.b - g.a) / Math.max(0.01, Math.abs(sB - sA))) * dura;
      // um resto curto no fim fica na câmera anterior
      if (segs.length > 1 && !noFim) { const u = segs[segs.length - 1]; if (ms(u) < 650 && Math.abs(u.b - u.a) < 1.6) { segs.pop(); segs[segs.length - 1].b = u.b; } }
      if (noFim && cams.chegada && dir > 0) {
        const c0 = Math.max(cams.chegada.s0 + JUNTA, sA);
        const antesDele = segs.filter((g) => g.a < c0 - 0.5);
        if (antesDele.length) antesDele[antesDele.length - 1].b = Math.min(antesDele[antesDele.length - 1].b, c0);
        segs.length = 0;
        segs.push(...antesDele, { cam: 'chegada', a: antesDele.length ? c0 : sA, b: sB });
      }
      if (segs.length > 1 && segs.some((g) => ms(g) < 600)) {
        // rápido demais para tantos cortes: junta em uma ou fica na geral, acompanhando
        const ult = segs[segs.length - 1];
        return noFim && ms(ult) > 450 ? [{ cam: 'geral', a: sA, b: ult.a }, ult] : [{ cam: 'geral', a: sA, b: sB }];
      }
      return segs;
    };
    let filme = null; // {v: viagem, trechos:[{eq, ini, fim, sA, sB, u..., segs}]}
    let voltaEm = 0; // hora de voltar à geral depois do filme
    const PASSO = (Gente.PASSO || 0.74);
    const preparaFilme = (v, agora) => {
      const casaDe = jogo.peoes.map((p) => p.casa);
      const primeiro = v.movimentos[0];
      if (primeiro) casaDe[primeiro.eq] = primeiro.de;
      const trechos = v.movimentos.map((m) => {
        const saltos = v.saltos.filter((s) => s.eq === m.eq && !s.usado);
        return { m, saltos };
      });
      // cada movimento fica com os próprios saltos, na ordem
      let k = 0;
      const lista = [];
      trechos.forEach(({ m }) => {
        const n = Math.abs(m.para - m.de);
        const meus = v.saltos.slice(k, k + n);
        k += n;
        if (!n) return;
        const A = traco.lista[m.de], B = traco.lista[m.para];
        casaDe[m.eq] = m.para;
        const juntos = casaDe.map((c, i) => (c === m.para ? i : -1)).filter((i) => i >= 0);
        const [u, w] = lugares(traco, m.para, juntos.length).v[juntos.indexOf(m.eq)];
        const ini = meus[0].ini, fimT = meus[n - 1].fim;
        const noFim = m.para === traco.casas;
        lista.push({
          eq: m.eq, ini, fim: fimT, sA: A.s, sB: B.s, uA: null, uB: noFim ? 0 : u, noFim,
          x: B.x + B.nx * u + B.tx * w, z: B.z + B.nz * u + B.tz * w, y: B.topo, vB: noFim ? 0 : w,
          de: m.de, para: m.para, segs: jogo.quieto ? [] : planoDe(A.s, B.s, fimT - ini, noFim), partiu: false,
        });
      });
      return { v, lista };
    };
    const ondeAnda = (tr, q) => {
      const s = mistura(tr.s0, tr.sB + tr.vB, q);
      const p = traco.naTrilha(s, mistura(tr.uA, tr.uB, suave(0, 1, q)));
      let y = p.y + 0.2;
      if (tr.noFim) y = mistura(y, tr.y, suave(traco.total - traco.RAIO_MIRANTE - 0.2, traco.total - traco.RAIO_MIRANTE + 0.3, s));
      const total = Math.abs(tr.sB + tr.vB - tr.s0);
      const ent = suave(0, Math.min(1, 0.7 / Math.max(0.1, total)), q), sai = suave(1 - Math.min(1, 1.3 / Math.max(0.1, total)), 1, q);
      const dir = tr.sB >= tr.sA ? 1 : -1;
      let x = mistura(tr.xA + (p.x - traco.naTrilha(tr.s0, tr.uA).x), p.x, ent), z = mistura(tr.zA + (p.z - traco.naTrilha(tr.s0, tr.uA).z), p.z, ent);
      x = mistura(x, tr.x, sai); z = mistura(z, tr.z, sai); y = mistura(y, tr.y, sai * sai);
      return { x, y, z, s, tx: p.tx * dir, tz: p.tz * dir, total };
    };
    const vira = (de, para, f) => { let d = (para - de) % VOLTA; if (d > Math.PI) d -= VOLTA; if (d < -Math.PI) d += VOLTA; return de + d * f; };

    let tAgua = 0;
    let ultimoQuadro = 0;
    let ultimaAtividade = -1e9;
    let festa = null; // {t0, roteiro, i}
    let relogioFogo = 0; // segundos, o relógio dos fogos
    let proximoFogo = 6;
    let sorteFogo = sorteador(2027);

    /** Põe cada pessoinha no lugar. Devolve true se alguém está andando ou festejando. */
    const poeGente = (agora, dt) => {
      const c = cams[ativa];
      const viagem = jogo.viagem || null;
      const d = viagem ? agora - viagem.inicio : 0;
      let vivo = false;
      let andante = null;
      jogo.peoes.forEach((p, i) => {
        const g = gente[i];
        g.andando = false;
        let x = p.x, y = p.chao, z = p.z, esc = p.esc;
        let dirX = 0, dirZ = 0;
        const tr = filme && filme.v === viagem && viagem ? filme.lista.find((q) => q.eq === i && d < q.fim && d >= q.ini) : null;
        if (tr) {
          if (!tr.partiu) {
            tr.partiu = true;
            const A = traco.lista[tr.de];
            tr.xA = g.x; tr.zA = g.z;
            if (Math.hypot(g.x - A.x, g.z - A.z) > 3) { tr.xA = A.x; tr.zA = A.z; }
            const ax = tr.xA - A.x, az = tr.zA - A.z;
            tr.uA = ax * A.nx + az * A.nz;
            tr.s0 = A.s + ax * A.tx + az * A.tz;
            tr.feito = 0;
          }
          const f = limita((d - tr.ini) / (tr.fim - tr.ini), 0, 1);
          const q = mistura(f, f * f * (3 - 2 * f), 0.35);
          const o = ondeAnda(tr, q);
          x = o.x; y = o.y; z = o.z; dirX = o.tx; dirZ = o.tz;
          tr.s = o.s;
          const andou = Math.abs(q * o.total - tr.feito);
          tr.feito = q * o.total;
          const passo = Math.max(PASSO * g.esc, (o.total / ((tr.fim - tr.ini) / 1000)) / 2.5); // no máximo 2,5 passadas por segundo
          g.fase = (g.fase + andou / passo) % 1;
          g.andando = true;
          andante = tr;
          vivo = true;
          if (f > 0.97 && tr.noFim) g.alegre = agora + 5000;
        }
        // de longe, a pessoa cresce para continuar visível; em casa cheia, menos
        const pm = c.projeta(x, y + 0.5, z).f * atual.esc;
        const cresce = limita(36 / (0.95 * Math.max(1, pm)), 1, 1.9);
        const quer = esc * mistura(Math.min(cresce, 1.32), cresce, suave(0.62, 0.95, esc));
        g.esc = g.esc === 1 && g.ry === null ? quer : mistura(g.esc, quer, 1 - Math.exp(-dt * 9));
        if (sujo && !vivo) g.esc = quer;
        const rumo = g.andando ? Math.atan2(dirX, dirZ) : Math.atan2(c.pos[0] - x, c.pos[2] - z) + (i % 2 ? 0.28 : -0.28);
        g.ry = g.ry === null || jogo.quieto ? rumo : vira(g.ry, rumo, 1 - Math.exp(-dt * (g.andando ? 14 : 6)));
        g.x = x; g.y = y; g.z = z;
        const b = g.b;
        b.grupo.position.set(x, y, z);
        b.grupo.rotation.y = g.ry;
        b.grupo.scale.setScalar(g.esc);
        const alegre = !g.andando && (agora < g.alegre || (festa && p.casa === traco.casas));
        if (g.andando) b.anda(g.fase);
        else if (alegre) { b.festeja(agora / 1000 + i * 0.4); vivo = vivo || agora < g.alegre; } else b.para(agora / 1000 + i * 1.7);
        // disco e sombra; vizinhos na mesma casa não se tocam
        let folga = 9;
        jogo.peoes.forEach((q, j) => { if (j !== i && q.casa === p.casa) folga = Math.min(folga, Math.hypot(q.alvo.x - p.alvo.x, q.alvo.z - p.alvo.z)); });
        const r = g.andando ? 0.32 * g.esc : Math.min(0.34 * g.esc, folga * 0.48);
        g.disco.position.set(x, y + 0.03, z);
        g.disco.scale.set(r, 1, r);
        g.sombra.position.set(x + 0.13 * g.esc, y + 0.025, z - 0.04);
        g.sombra.scale.set(r * 1.75, 1, r * 1.35);
        g.raio = r;
        g.topo = 0.95 * g.esc;
      });
      const vez = jogo.vez === null ? null : gente[jogo.vez];
      halo.visible = !!vez;
      if (vez) { const r = vez.raio * (1.0 + 0.05 * Math.sin(tAgua * 3.2)); halo.position.set(vez.x, vez.y + 0.028, vez.z); halo.scale.set(r, 1, r); }
      return { vivo, andante };
    };

    const poePlacas = () => {
      const P = placas.geometry.attributes.position.array, U = placas.geometry.attributes.uv.array;
      const L = largTela, A = altTela;
      const pts = gente.map((g, i) => {
        v3.set(g.x, g.y + g.topo, g.z).project(camera);
        const nx = v3.x, ny = v3.y, nz = v3.z; // `projeta` usa o mesmo vetor
        const vez = jogo.vez === i;
        const f = cams[ativa].projeta(g.x, g.y, g.z).f * atual.esc * g.topo; // altura da pessoa, em pontos
        const r = limita(f * 0.3, 11.5, 19) + (vez ? 2.5 : 0);
        const x = (nx * 0.5 + 0.5) * L, y = (0.5 - ny * 0.5) * A;
        return { i, r, vez, ax: x, ay: y, x: x + (i - (nEq - 1) / 2) * 0.01, y: y - r - 4, ox: x, oy: y - r - 4, fora: nz > 1 || x < -30 || x > L + 30 || y < -10 || y > A + 60 };
      });
      const dentro = pts.filter((p) => !p.fora);
      dentro.forEach((p) => {
        dentro.forEach((q) => { if (q !== p && jogo.peoes[q.i].casa === jogo.peoes[p.i].casa && Math.abs(q.ax - p.ax) < 70 && Math.abs(q.ay - p.ay) < 70) p.oy = Math.min(p.oy, q.ay - p.r - 4); });
        p.y = p.oy;
      });
      for (let k = 0; k < 40; k++) {
        for (let a = 0; a < dentro.length; a++) for (let b = a + 1; b < dentro.length; b++) {
          const p = dentro[a], q = dentro[b];
          let dx = q.x - p.x, dy = (q.y - p.y) || 0.01;
          const d = Math.hypot(dx, dy) || 0.01, falta = p.r + q.r + 1.5 - d;
          if (falta <= 0) continue;
          dx /= d; dy /= d;
          p.x -= dx * falta * 0.5; p.y -= dy * falta * 0.5; q.x += dx * falta * 0.5; q.y += dy * falta * 0.5;
        }
        dentro.forEach((p) => {
          if (k < 28) { p.x += (p.ox - p.x) * 0.06; p.y += (p.oy - p.y) * 0.06; }
          p.y = Math.min(p.y, p.ay - p.r * 0.9); // nunca em cima do próprio rosto
          p.x = limita(p.x, p.r + 1, L - p.r - 1); p.y = Math.max(p.y, p.r + 1);
        });
      }
      const X = (x) => (x / L) * 2 - 1, Y = (y) => 1 - (y / A) * 2;
      const poe = (n, qs, us) => qs.forEach(([x, y], j) => { P[n * 12 + j * 3] = X(x); P[n * 12 + j * 3 + 1] = Y(y); U[n * 8 + j * 2] = us[j][0]; U[n * 8 + j * 2 + 1] = us[j][1]; });
      const haste = [[-1, 0], [-1, 0], [-1, 0], [-1, 0]];
      pts.sort((a, b) => (a.vez - b.vez) || a.ay - b.ay).forEach((p, n) => {
        const longe = Math.hypot(p.x - p.ax, p.y - p.ay);
        const dx = (p.x - p.ax) / (longe || 1), dy = (p.y - p.ay) / (longe || 1);
        const h = p.fora || longe < p.r + 5 ? 0 : 0.8;
        // as hastes vêm primeiro na lista, por baixo de todas as plaquinhas
        poe(n, [[p.ax + dy * h, p.ay - dx * h], [p.ax - dy * h, p.ay + dx * h], [p.x - dy * h, p.y + dx * h], [p.x + dy * h, p.y - dx * h]], haste);
        const r = p.fora ? 0 : p.r;
        const u0 = (p.i % 8) / 8, v0 = p.vez ? 0.5 : 0;
        poe(nEq + n, [[p.x - r, p.y + r], [p.x + r, p.y + r], [p.x + r, p.y - r], [p.x - r, p.y - r]], [[u0, v0 + 0.5], [u0 + 0.125, v0 + 0.5], [u0 + 0.125, v0], [u0, v0]]);
      });
      placas.geometry.attributes.position.needsUpdate = placas.geometry.attributes.uv.needsUpdate = true;
      placas._pts = pts;
    };

    const desenha = () => {
      aplicaCam();
      ajeitaNumeros();
      poePlacas();
      uFundo.uT.value = tAgua;
      fogos.u.uT.value = relogioFogo;
      fogos.u.uEsc.value = altTela * pontoPx * 0.5 * camera.projectionMatrix.elements[5];
      fogos.u.uDpr.value = pontoPx;
      pedraLisa.visible = uTem.value < 0.999;
      renderer.render(cena, camera);
    };

    /* ---------- ritmo ---------- */
    let mediaQuadro = 16, quadrosMedidos = 0;
    const medeRitmo = (ms) => {
      if (ms <= 0 || ms > 120) return;
      mediaQuadro = mistura(mediaQuadro, ms, 0.06);
      quadrosMedidos++;
      if (quadrosMedidos > 45 && mediaQuadro > 38 && pontoPx > 1.25) { // 33 ms é o modo de economia do iPhone: não conta
        pontoPx = Math.max(1.25, pontoPx - 0.35);
        renderer.setPixelRatio(pontoPx);
        renderer.setSize(largTela, altTela, false);
        quadrosMedidos = 0;
        mediaQuadro = 16;
      }
    };
    /** Câmera de perto para quem está parado em `s`. */
    const camDe = (i) => {
      const p = jogo.peoes[i];
      if (p.casa === traco.casas && cams.chegada) return 'chegada';
      const s = traco.lista[p.casa].s;
      let melhor = 'geral', dist = 1e9;
      perto.forEach((n) => { if (n === 'chegada') return; const c = cams[n]; const m = Math.abs((c.s0 + c.s1) / 2 - s); if (s >= c.s0 && s <= c.s1 && m < dist) { dist = m; melhor = n; } });
      return melhor;
    };
    const paraGeral = () => { modoCam = 'geral'; mao = false; olhado = null; };
    prepara('geral');

    const ceuNormal = ceuLuz.intensity;
    const vista = {
      tipo: 'foto',
      info: () => ({ chamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures, nitidez: pontoPx, camera: ativa, fotos: [...fotos.keys()].filter(pronta) }),
      redimensiona(l, a, dpr) {
        largTela = l; altTela = a;
        pontoPx = limita(dpr || 1, 1, 2);
        renderer.setPixelRatio(pontoPx);
        renderer.setSize(l, a, false);
        numerosDe = '';
        pano.visible = false;
        corteEm = -1e9;
        const c = cams[ativa];
        if (!medida || modoCam === 'geral' || modoCam === 'festa') { poeGeral(c, meta); Object.assign(atual, meta); } else { prende(c, meta); prende(c, atual); }
        medida = true;
        sujo = true;
      },
      acorda(agora) { ultimaAtividade = agora; sujo = true; },
      foca(i, jaEstava, semFilme) {
        if (jogo.viagem && i !== null && !semFilme) return; // andando: quem manda é o filme
        if (i === null || semFilme || jogo.quieto) paraGeral();
        else { if (!jaEstava) mao = false; modoCam = 'peao'; olhado = i; prepara(camDe(i)); }
        voltaEm = 0;
        sujo = true;
      },
      festa(agora, roteiro) {
        modoCam = 'festa'; mao = false; voltaEm = 0;
        fogos.limpa();
        relogioFogo = 0;
        festa = { t0: agora, roteiro, i: 0 };
        if (cams.chegada) prepara('chegada');
        sujo = true;
      },
      acabaFesta() {
        festa = null;
        fogos.limpa();
        uClarao.value.setRGB(0, 0, 0);
        ceuLuz.intensity = ceuNormal;
        if (modoCam === 'festa') paraGeral();
        sujo = true;
      },
      gesto(tipo, a, b, comInclinacao) {
        if (jogo.viagem) return;
        if (modoCam === 'peao' || modoCam === 'filme') { modoCam = 'livre'; voltaEm = 0; }
        mao = true;
        const c = cams[ativa];
        if (tipo === 'arrasta') { meta.x -= a / meta.esc; if (comInclinacao || meta.esc > escalaBase(c) * 1.05) meta.y -= b / meta.esc; } else meta.esc *= a;
        prende(c, meta);
        if (tipo === 'arrasta' || jogo.quieto) { atual.x = meta.x; atual.y = meta.y; if (jogo.quieto) atual.esc = meta.esc; prende(c, atual); }
        sujo = true;
      },
      noGeral: () => modoCam === 'geral' && !mao,
      arrastaLivre: () => meta.esc > escalaBase(cams[ativa]) * 1.05,
      /** Desenha se preciso. Devolve 0 = quero outro quadro já; n = daqui a n ms; -1 = pode parar. */
      quadro(agora, mexendo) {
        const ms = agora - ultimoQuadro;
        const dt = limita(ms / 1000, 0, 0.1);
        ultimoQuadro = agora;

        /* filme de quem anda */
        const v = jogo.viagem || null;
        if (v && (!filme || filme.v !== v)) { filme = preparaFilme(v, agora); if (!jogo.quieto) { modoCam = 'filme'; mao = false; } }
        const { vivo, andante } = poeGente(agora, dt);
        let quer = 'geral';
        segura = [];
        if (modoCam === 'filme') {
          if (andante) {
            olhado = andante.eq;
            const s = limita(andante.s, Math.min(andante.sA, andante.sB), Math.max(andante.sA, andante.sB));
            const dir = andante.sB >= andante.sA ? 1 : -1;
            const k = Math.max(0, andante.segs.findIndex((g) => (g.b - s) * dir >= -0.001));
            quer = andante.segs[k] ? andante.segs[k].cam : 'geral';
            const depois = andante.segs[k + 1] || (filme.lista[filme.lista.indexOf(andante) + 1] || { segs: [] }).segs[0];
            segura = [quer].concat(depois ? [depois.cam] : []);
            segura.forEach(prepara);
            voltaEm = agora + (andante.noFim ? 2600 : 950);
          } else if (agora < voltaEm || v) quer = ativa;
          else paraGeral();
        } else if (modoCam === 'peao' && olhado !== null) { quer = camDe(olhado); prepara(quer); segura = [quer]; } else if (modoCam === 'festa') quer = cams.chegada ? 'chegada' : 'geral';
        else if (modoCam === 'livre') quer = ativa;
        if (quer !== ativa && !pronta(quer)) {
          // a imagem ainda não chegou: fica na que está, se ainda mostra a pessoa; senão, na geral
          prepara(quer);
          const c = cams[ativa], g = olhado === null ? null : gente[olhado];
          const q = g ? c.projeta(g.x, g.y, g.z) : null;
          const serve = q && q.x > 0 && q.x < c.larg && q.y > 0 && q.y < c.alt && ativa !== 'geral' && modoCam === 'filme';
          quer = serve ? ativa : 'geral';
        }
        const cortou = quer !== ativa;
        if (cortou) corta(quer, agora);

        /* enquadramento */
        const c = cams[ativa];
        const seguindo = olhado !== null && (modoCam === 'filme' || modoCam === 'peao') && !(modoCam === 'filme' && ativa === 'chegada');
        if (seguindo) poePerto(c, gente[olhado], meta);
        else if (!mao && modoCam !== 'livre') poeGeral(c, meta);
        let camAnda = false;
        if (cortou || jogo.quieto) Object.assign(atual, meta);
        else {
          const f = 1 - Math.exp(-dt * (seguindo ? 6.5 : 5));
          ['x', 'y', 'esc'].forEach((n) => {
            const d = meta[n] - atual[n];
            if (Math.abs(d) < (n === 'esc' ? meta.esc * 0.002 : 0.25 / meta.esc)) atual[n] = meta[n];
            else { atual[n] += d * f; camAnda = true; }
          });
          prende(c, atual);
        }

        /* a foto que chega entra devagar */
        const alvoTem = pronta(ativa) ? 1 : 0;
        let revela = false;
        if (uTem.value !== alvoTem) { uTem.value = alvoTem === 0 || jogo.quieto || cortou ? alvoTem : Math.min(1, uTem.value + dt * 4); revela = uTem.value !== alvoTem; sujo = true; }
        const passagem = limita((agora - corteEm) / CORTE, 0, 1);
        pano.visible = passagem < 1;
        uCorte.a.value = 1 - suave(0, 1, passagem);

        if (camAnda || mexendo || festa || vivo || pano.visible) ultimaAtividade = agora;
        const ocioso = agora - ultimaAtividade;
        const forca = jogo.quieto ? 0 : 1 - suave(OCIOSO - 3000, OCIOSO, ocioso);
        tAgua += dt * forca;

        /* fogos */
        let comFogo = false;
        if (festa) {
          const L = festa.roteiro.lista;
          if (jogo.quieto) {
            if (festa.i === 0) { // um quadro parado e bonito
              festa.i = 1;
              [[-0.75, 0.75, 0.2, 'peonia', 0.62], [0.72, 0.9, 0.22, 'salgueiro', 0.95], [-0.15, 1, 0.15, 'peonia', 0.5], [0.9, 0.4, 0.14, 'peonia', 0.45], [-0.95, 0.3, 0.15, 'palmeira', 0.8]].forEach((f, k) => soltaNoCeu(10 - f[4], f[0], f[1], f[2], f[3], [1, 3, 2, 5, 0][k], 3, 11 + k));
              relogioFogo = 10;
              sujo = true;
            }
          } else {
            relogioFogo = (agora - festa.t0) / 1000;
            const aqui = ativa === 'chegada' || !cams.chegada || relogioFogo > 1.2;
            while (festa.i < L.length && L[festa.i].t <= relogioFogo + 0.9) {
              const f = L[festa.i++];
              if (aqui || f.t > relogioFogo) soltaNoCeu(Math.max(f.t, relogioFogo + 0.1), limita(f.x / 8.5, -1, 1), limita((f.y - 8.2) / 4.4, 0, 1), 0.1 + f.raio * 0.04, f.tipo, festa.i * 3, festa.i * 5 + 2, f.semente);
            }
            comFogo = true;
            if (relogioFogo > festa.roteiro.fim) { festa = null; }
          }
        } else if (!jogo.quieto && forca > 0.5) {
          // de vez em quando, um estouro ao longe
          relogioFogo += dt;
          if (relogioFogo > proximoFogo) {
            proximoFogo = relogioFogo + 5 + sorteFogo() * 6;
            if ((ativa === 'geral' || ativa === 'chegada') && pronta(ativa)) for (let k = 0, n = 1 + (sorteFogo() > 0.55 ? 1 : 0); k < n; k++) soltaNoCeu(relogioFogo + 0.9 + k * 0.5, sorteFogo() * 2 - 1, sorteFogo(), 0.1 + sorteFogo() * 0.05, ['peonia', 'salgueiro', 'aro', 'palmeira'][Math.floor(sorteFogo() * 4)], Math.floor(sorteFogo() * 8), Math.floor(sorteFogo() * 8), 1 + Math.floor(sorteFogo() * 1e6));
          }
          comFogo = fogos.malha.visible && !fogos.acabou(relogioFogo);
        }
        if (fogos.malha.visible) {
          if (!jogo.quieto && fogos.acabou(relogioFogo) && !festa) { fogos.malha.visible = false; uClarao.value.setRGB(0, 0, 0); sujo = true; }
          else { const q = fogos.clarao(jogo.quieto ? 9.5 : relogioFogo, uClarao.value); uClarao.value.multiplyScalar(Math.min(1, q)); ceuLuz.intensity = ceuNormal * (1 + 0.3 * Math.min(1.2, q)); }
        }

        const animado = vivo || camAnda || mexendo || comFogo || pano.visible || revela;
        if (animado || sujo || forca > 0) { desenha(); sujo = false; }
        if (animado) { medeRitmo(ms); return 0; }
        if (voltaEm && modoCam === 'filme') return 60;
        return forca > 0 ? 50 : -1;
      },
      destroi() {
        destruida = true;
        raiz.clearTimeout(relogioGeral);
        gente.forEach((g) => { try { g.b.solta(); } catch (e) { /* já solta */ } });
        [...fotos.keys()].forEach(soltaFoto);
        if (copiaTela) copiaTela.dispose();
        descartaveis.forEach((d) => { try { d.dispose(); } catch (e) { /* já descartado */ } });
        cena.clear();
        renderer.dispose();
        if (renderer.forceContextLoss) { try { renderer.forceContextLoss(); } catch (e) { /* sem a extensão */ } }
      },
      _: { cena, camera, atual, meta, renderer, cams, fotos, gente, placas, planoDe, pronta, recorte: () => recorte(cams[ativa], atual), ativa: () => ativa, filme: () => filme, modo: () => modoCam, uTem },
    };
    return vista;
  }

  /* ------------------------------------------------------------------ */
  /* 3. O que a página usa                                                */
  /* ------------------------------------------------------------------ */

  let imagensDaPagina = null;
  /** Câmeras e pessoinhas embutidas por build.py. null = não há cenário fotografado. */
  function daPagina() {
    const c = raiz.PERFIL_CENARIO;
    const cfg = raiz.PERFIL_CONFIG || {};
    if (!c || cfg.foto === false || !Array.isArray(c.cameras) || !c.cameras.some((k) => k.nome === 'geral') || !raiz.Gente || !raiz.THREE) return null;
    if (!imagensDaPagina) imagensDaPagina = criaImagens({ alternativa: cfg.cenario });
    return { imagens: imagensDaPagina, cameras: c.cameras, Gente: raiz.Gente };
  }
  let aquecendo = false;
  /** Começa a baixar as imagens em segundo plano: a geral, a chegada, a máscara da água e depois as de perto. */
  function aquece() {
    const d = daPagina();
    if (!d || aquecendo) return;
    aquecendo = true;
    const ordem = d.cameras.slice().sort((a, b) => (b.nome === 'geral') - (a.nome === 'geral') || (b.nome === 'chegada') - (a.nome === 'chegada'));
    const lista = [];
    ordem.forEach((c) => { lista.push(c.arquivo); if (c.agua) lista.push(c.agua); });
    d.imagens.aquece(lista).then(() => { aquecendo = false; }, () => { aquecendo = false; });
  }

  /** A imagem geral já está guardada? Serve para voltar à foto depois de uma rede lenta. */
  const chegou = () => !!imagensDaPagina && !!raiz.PERFIL_CENARIO && imagensDaPagina.tem(raiz.PERFIL_CENARIO.cameras.find((c) => c.nome === 'geral').arquivo);
  const VistaFoto = { cria, criaImagens, pastas, daPagina, aquece, chegou };
  if (typeof module !== 'undefined' && module.exports) module.exports = VistaFoto;
  raiz.VistaFoto = VistaFoto;
})(typeof window !== 'undefined' && window ? window : globalThis);
