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
    const ESPERA_CASA = (op && op.esperaCasa) || 3500; // ms sem resposta até tentar também a casa seguinte
    const ESPERA_FIM = 25000;
    const lista = () => pastas(op && op.alternativa);
    const comPrazo = (p, ms, erro) => new Promise((ok, nao) => {
      const r = raiz.setTimeout(() => (erro ? nao(new Error(erro)) : ok()), ms);
      p.then((v) => { raiz.clearTimeout(r); ok(v); }, (e) => { raiz.clearTimeout(r); nao(e); });
    });
    const abre = (url, cors) => comPrazo(new Promise((ok, nao) => {
      const im = new raiz.Image();
      if (cors) im.crossOrigin = 'anonymous';
      im.onload = () => { // decode() às vezes nunca responde numa aba escondida do Safari: a imagem vale assim mesmo
        const d = im.decode ? comPrazo(im.decode().catch(() => {}), 1500) : null;
        if (d) d.then(() => ok(im)); else ok(im);
      };
      im.onerror = () => nao(new Error('imagem não abriu'));
      im.src = url;
    }), ESPERA_FIM, 'imagem demorou');
    /* rede: build.py tira este pedaço da página do claude.ai, que não pode usar fetch; lá as imagens abrem por <img> */
    const busca = async (url) => {
      const corta = raiz.AbortController ? new raiz.AbortController() : null;
      const relogio = corta ? raiz.setTimeout(() => corta.abort(), ESPERA_FIM) : 0;
      try {
        const r = await raiz.fetch(url, corta ? { signal: corta.signal } : {});
        if (!r.ok) throw new Error('resposta ' + r.status);
        const b = await r.blob();
        if (b.size < 200 || /^text\//.test(b.type || '')) throw new Error('não veio uma imagem');
        return { blob: b };
      } finally { raiz.clearTimeout(relogio); }
    };
    /* fim da rede */
    const deUma = async (url) => {
      if (raiz.fetch && typeof busca === 'function') { try { return await busca(url); } catch (e) { /* a página pode proibir fetch e aceitar <img> */ } }
      await abre(url, true);
      return { url };
    };
    /** Tenta as casas em ordem; a seguinte entra quando a anterior falha ou passa do prazo. Vale a primeira que responder. */
    const corrida = (arquivo) => new Promise((ok, nao) => {
      const casas = lista().map((b) => new raiz.URL(arquivo, b).href);
      let i = 0, abertas = 0, acabou = false, relogio = 0, erro = new Error('sem endereço para ' + arquivo);
      const proxima = () => {
        raiz.clearTimeout(relogio);
        if (acabou) return;
        if (i >= casas.length) { if (!abertas) { acabou = true; nao(erro); } return; }
        const url = casas[i++];
        abertas++;
        if (i < casas.length) relogio = raiz.setTimeout(proxima, ESPERA_CASA);
        deUma(url).then((g) => { abertas--; if (!acabou) { acabou = true; raiz.clearTimeout(relogio); ok(g); } }, (e) => { abertas--; erro = e; proxima(); });
      };
      proxima();
    });
    const baixa = (arquivo) => {
      if (guardadas.has(arquivo)) return guardadas.get(arquivo);
      const p = corrida(arquivo);
      guardadas.set(arquivo, p);
      p.then(() => prontas.add(arquivo), () => { if (guardadas.get(arquivo) === p) guardadas.delete(arquivo); }); // pode tentar de novo depois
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
    const FORA = traco.real ? 1.05 : 0.55; // folga dos lados da trilha, para ninguém ficar colado na beira da tela
    const caixaDe = (c) => {
      const pts = [];
      if (c.nome === 'chegada') {
        pts.push([fim.x - 1.8, fim.topo, fim.z + 1.9], [fim.x + 1.8, fim.topo, fim.z + 1.9], [mon.x - 1.9, mon.topo + 1.2, mon.z], [mon.x + 1.9, mon.topo + 1.2, mon.z], [mon.x, mon.topo + 4.2, mon.z]);
      } else {
        traco.lista.forEach((q) => [-1, 1].forEach((l) => pts.push([q.x + q.nx * q.larg * FORA * l, q.topo, q.z + q.nz * q.larg * FORA * l])));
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
    const fotos = new Map(); // nome -> {estado:'vindo'|'pronta'|'falhou', foto, agua, mini, borrao, uso, quando}
    let destruida = false;
    let conta = 0;
    const LADO_MAX = Math.min(4096, renderer.capabilities.maxTextureSize || 4096);
    const reduz = (im, l, a) => {
      const c = novaTela(Math.max(1, Math.round(l)), Math.max(1, Math.round(a)));
      const x = c.getContext('2d');
      if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high';
      x.drawImage(im, 0, 0, c.width, c.height);
      return c;
    };
    const medeImagem = (im) => [im.naturalWidth || im.width, im.naturalHeight || im.height];
    const fazTextura = (im, lado) => {
      const [l, a] = medeImagem(im);
      if (!(l > 0 && a > 0)) throw new Error('imagem sem tamanho');
      const q = Math.min(1, Math.min(lado, LADO_MAX) / Math.max(l, a));
      const t = new THREE.Texture(q < 1 ? reduz(im, l * q, a * q) : im);
      t.flipY = false; // a primeira linha é o alto da imagem
      t.generateMipmaps = mips; // sem WebGL2, imagem que não é potência de 2 fica sem mipmap
      t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      renderer.initTexture(t);
      t.image = { width: l, height: a }; // já está na placa: não segura a imagem aberta
      return t;
    };
    /** Uma cópia pequena: serve de borrão para as sobras da tela e diz quanta luz cai em cada ponto da cena. */
    const fazMini = (im, f) => {
      try {
        const [l, a] = medeImagem(im);
        const meio = reduz(im, 256, (256 * a) / l);
        const c = reduz(meio, 64, (64 * a) / l);
        f.mini = { l: c.width, a: c.height, d: c.getContext('2d').getImageData(0, 0, c.width, c.height).data };
        f.borrao = fazTextura(reduz(reduz(c, 14, (14 * a) / l), 56, (56 * a) / l), 256);
        let s = 0;
        for (let i = 0; i < f.mini.d.length; i += 4) s += f.mini.d[i] + f.mini.d[i + 1] + f.mini.d[i + 2];
        f.mini.media = s / f.mini.d.length / 0.75;
      } catch (e) { f.mini = null; } // sem leitura de pixels a cena fica com a luz padrão
    };
    const soltaFoto = (n) => {
      const f = fotos.get(n);
      if (!f) return;
      ['foto', 'agua', 'borrao'].forEach((k) => { if (f[k]) f[k].dispose(); });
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
        try {
          if (destruida || fotos.get(n) !== f) return null;
          f.foto = fazTextura(g.imagem, 4096);
          fazMini(g.imagem, f);
        } finally { if (g.solta) g.solta(); }
        f.estado = 'pronta';
        enxuga();
        sujo = true;
        avisa();
        if (!c.agua || jogo.quieto) return null;
        return imagens.pega(c.agua).then((m) => { // a máscara é enfeite: sem ela, a água fica parada
          try { if (!destruida && fotos.get(n) === f) f.agua = fazTextura(m.imagem, 1024); } finally { if (m.solta) m.solta(); }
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
    let relogioGeral = 0;
    const contaGeral = () => { relogioGeral = raiz.setTimeout(() => { if (doc.visibilityState === 'hidden') contaGeral(); else abandona(new Error('a imagem do cenário demorou')); }, ESPERA_GERAL); };
    contaGeral(); // com a página escondida o prazo recomeça

    /* ---------- o fundo ---------- */
    let ativa = 'geral';
    const uRec = { value: new THREE.Vector4(0, 0, 1, 1) };
    const uFoto = { value: branco };
    const uTem = { value: 0 };
    const uClarao = { value: new THREE.Color(0, 0, 0) };
    const uPxm = { value: 20 };
    const uFundo = {
      tFoto: uFoto, tAgua: { value: branco }, tBorrao: { value: branco }, uRec, uT: { value: 0 }, uOnda: { value: 0 }, uTem, uClarao,
      uRef: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 1, 0, 0)) }, uRefCor: { value: [0, 1, 2].map(() => new THREE.Vector3()) },
    };
    const quadro2 = guarda(new THREE.BufferGeometry());
    quadro2.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quadro2.setIndex([0, 1, 2, 0, 2, 3]);
    const fundo = new THREE.Mesh(quadro2, guarda(new THREE.ShaderMaterial({
      uniforms: uFundo, depthTest: false, depthWrite: false,
      vertexShader: 'uniform vec4 uRec; varying vec2 vU; void main(){ vU = uRec.xy + vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5) * uRec.zw; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tFoto, tAgua, tBorrao; uniform float uT, uOnda, uTem; uniform vec3 uClarao, uRefCor[3]; uniform vec4 uRec, uRef[3]; varying vec2 vU;',
        'vec3 borrao(vec2 u){ vec2 d = vec2(0.035, 0.022); return 0.25 * (texture2D(tBorrao, u + d).rgb + texture2D(tBorrao, u - d).rgb + texture2D(tBorrao, u + vec2(d.x, -d.y)).rgb + texture2D(tBorrao, u + vec2(-d.x, d.y)).rgb); }',
        'void main(){',
        '  vec3 noite = mix(vec3(0.03,0.07,0.15), vec3(0.05,0.17,0.21), smoothstep(0.0, 0.35, vU.y));',
        '  if (uTem < 0.001) { gl_FragColor = vec4(noite, 1.0); return; }',
        '  vec2 passa = max(max(-vU, vU - 1.0), 0.0); vec2 perto = max(-vU, vU - 1.0);',
        '  bvec2 sobra = bvec2(uRec.x < -0.001, uRec.y < -0.001);', // só derrete a borda no lado em que a foto não cobre a tela
        '  float troca = max(sobra.x ? smoothstep(-0.075, 0.0, perto.x) : 0.0, sobra.y ? smoothstep(-0.045, 0.0, perto.y) : 0.0);',
        '  vec3 c = vec3(0.0), resto = vec3(0.0);',
        '  if (troca > 0.0) {', // a sobra é o reflexo da própria foto, muito desfocado e escurecendo: sem riscos esticados
        '    vec2 e = clamp(1.0 - abs(1.0 - abs(vU)), 0.03, 0.97);',
        '    resto = borrao(e) * mix(1.0, 0.36, smoothstep(0.0, 0.22, passa.x)) * mix(1.0, 0.55, smoothstep(0.0, 0.16, passa.y)); c = resto;',
        '  }',
        '  if (troca < 1.0) {',
        '    vec2 p = vU; float m = texture2D(tAgua, p).r * uOnda;',
        '    if (m > 0.02) {',
        '      float q = mix(0.4, 1.0, p.y);',
        '      vec2 d = vec2(sin(p.y * 520.0 / q + uT * 1.9 + 2.6 * sin(p.x * 27.0 + uT * 0.6)) * 0.0021, sin(p.y * 330.0 / q - uT * 1.4 + p.x * 38.0) * 0.0012) * m * q;',
        '      d *= smoothstep(0.8, 0.97, m) * smoothstep(0.8, 0.97, texture2D(tAgua, p + d).r) * smoothstep(0.8, 0.97, texture2D(tAgua, p + d * 2.0).r);', // só água pura treme: o contorno dos cisnes e das lâmpadas fica parado
        '      p += d;',
        '    }',
        '    c = texture2D(tFoto, p, -0.7).rgb;', // puxa para o mipmap mais nítido
        '    if (m > 0.02) {',
        '      float g = 0.6 * sin(vU.y * 610.0 + uT * 2.1 + 4.0 * sin(vU.x * 31.0 - uT * 0.8) + 2.2 * sin(vU.x * 83.0 + vU.y * 61.0)) + 0.4 * sin(vU.y * 370.0 - uT * 1.3 + 5.0 * sin(vU.x * 19.0 + vU.y * 23.0 + uT * 0.5));',
        '      float onda = 0.5 * sin(vU.y * 760.0 - uT * 2.4 + 3.4 * sin(vU.x * 47.0 + uT * 0.9) + 2.4 * sin(vU.x * 131.0 + vU.y * 173.0)) + 0.28 * sin(vU.x * 150.0 + vU.y * 310.0 + uT * 1.7 + 2.0 * sin(vU.y * 57.0)) + 0.3 * sin(vU.x * 63.0 - vU.y * 97.0 + 3.0 * sin(vU.y * 211.0 + uT * 0.7));',
        '      c *= 1.0 + m * g * mix(0.035, 0.17, smoothstep(0.08, 0.5, c.r));', // o brilho dança nos reflexos; na água escura, quase nada (senão aparece uma trama)
        '      vec3 r = uClarao * 0.05;',
        '      for (int i = 0; i < 3; i++) {', // cada estouro deixa uma coluna de luz tremida no lago
        '        float dx = (vU.x + onda * 0.012 - uRef[i].x) / uRef[i].y;',
        '        r += uRefCor[i] * (uRef[i].z * exp(-dx * dx) * (0.22 + 0.78 * smoothstep(-0.1, 0.9, onda)));',
        '      }',
        '      c += r * m;',
        '    }',
        '    c = mix(c, resto, troca);',
        '  }',
        '  c = c * (1.0 + 0.32 * uClarao) + uClarao * 0.010;',
        '  gl_FragColor = vec4(mix(noite, c, uTem), 1.0);',
        '}'].join('\n'),
    })));
    fundo.frustumCulled = false;
    fundo.renderOrder = -100;
    cena.add(fundo);

    /* ---------- chão invisível: esconde o que o morro taparia ---------- */
    (function () {
      const x0 = traco.real ? -18 : -13, z0 = traco.real ? -25 : -14, d = traco.real ? 0.5 : 0.42, nx = traco.real ? 73 : 63, nz = traco.real ? 104 : 64;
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
      // o desenho da pedra naquele ponto: rejunte escuro, face clara
      'vec3 pedra(vec3 f, vec3 l){ return clamp(f / max(l * 0.3, 0.012), 0.35, 1.7); }',
      'float face(vec3 p){ return smoothstep(0.50, 0.92, dot(p, vec3(0.33))); }',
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
          '  float w = max(0.045, 1.15 * px); float meia = ' + (traco.larg / 2).toFixed(4) + ';',
          '  float ponta = min(vD.x, vD.w - vD.x); float lado = meia - abs(vD.y);',
          '  float risco = 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.7 * px + 0.012, ponta);',
          '  float beira = 1.0 - smoothstep(w, w + 0.7 * px + 0.012, lado);',
          '  float traco = max(risco * 0.92, beira * 0.62);',
          '  float falha = smoothstep(0.24, 0.42, g);', // tinta gasta
          '  vec3 pd = pedra(f, l); float fc = face(pd);',
          '  vec3 piso; float a;',
          '  if (vD.z > 3.5) {',
          '    float q = mod(floor(vD.x / 0.17) + floor((vD.y + meia) / 0.165), 2.0);',
          '    piso = mix(vec3(0.03), vec3(0.88, 0.86, 0.80), q) * (l + 0.06) * mix(vec3(1.0), pd, 0.6); a = 0.88 * mix(0.75, 1.0, fc); traco = 0.0;',
          '  } else if (vD.z > 2.5) { piso = vec3(0.10, 0.56, 0.47) * l * pd + vec3(0.0, 0.02, 0.018); a = 0.52 * mix(0.6, 1.0, falha) * mix(0.55, 1.0, fc);',
          '  } else if (vD.z > 1.5) { piso = vec3(1.0, 0.27, 0.02) * (l * 1.05 + 0.10) * mix(vec3(1.0), pd, 0.75); a = 0.84 * mix(0.66, 1.0, falha) * mix(0.62, 1.0, fc);',
          '  } else if (vD.z > 0.5) { piso = f * 0.70; a = 0.85;',
          '  } else { piso = f * 1.14 + vec3(0.62) * l * 0.04; a = 0.85; }',
          '  vec3 risca = vec3(0.86, 0.83, 0.75) * (l + 0.03) * mix(vec3(1.0), pd, 0.55);',
          '  float t = traco * mix(0.30, 0.92, falha) * mix(0.45, 1.0, fc);',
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
    const FONTE = '"Avenir Next", "Arial Black", "Helvetica Neue", Arial, sans-serif';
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
      // vermelho = tinta clara; verde = escuro em volta
      const escreve = (t, cx, cy, corpo, largMax) => {
        x.font = '900 ' + corpo + 'px ' + FONTE;
        const w = x.measureText(t).width;
        const q = Math.min(1, largMax / w);
        x.save();
        x.translate(cx, cy + corpo * 0.04);
        x.scale(q, 1);
        x.globalCompositeOperation = 'lighter';
        x.fillStyle = '#ff0000';
        for (let k = 1; k <= 12; k++) { x.strokeStyle = 'rgba(0,255,0,0.085)'; x.lineWidth = corpo * 0.36 * (k / 12); x.strokeText(t, 0, 0); } // escuro que se perde na pedra, sem contorno duro
        x.fillText(t, 0, 0);
        x.restore();
      };
      curtos.forEach((t, i) => {
        const c = i % COLS, l = Math.floor(i / COLS);
        escreve(t, c * CEL + CEL / 2, l * CEL + CEL / 2, t.length > 2 ? 70 : 90, CEL - 32);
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
          '  float falha = mix(0.70, 1.0, smoothstep(0.2, 0.42, gasta())); vec3 pd = pedra(f, l);',
          '  vec3 claro = vec3(1.0, 0.95, 0.84) * (l * 0.92 + 0.20) * mix(vec3(1.0), pd, 0.55);',
          '  float tinta = t.r * falha * mix(0.72, 1.0, face(pd)); float sombra = t.g * 0.72;',
          '  gl_FragColor = sai(mix(f * 0.22, claro, tinta / max(0.001, max(tinta, sombra * (1.0 - tinta)))), max(tinta, sombra));',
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
      const teto = traco.compr < 0.9 ? traco.compr * 1.4 : 9; // casas curtas: o número não invade a casa vizinha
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
        const largura = longo ? limita(54 / pxm, 2.2, 3.5) * l.k : Math.min(limita(24 / pxm, 1.15, 1.6) * l.k, teto);
        const altura = longo ? limita((largura / w.asp) / Math.max(0.35, Math.sin(el)), 0.45, 1.2) : Math.min(limita(largura / Math.max(0.5, Math.sin(el)), 1.05, 1.9), teto * 1.12);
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

    /* ---------- luz das pessoinhas: a da foto naquele ponto, com o poste mais próximo de lado ---------- */
    const ceuLuz = new THREE.HemisphereLight(0x8fa6dc, 0x6b4a2c, 0.62);
    const luar = new THREE.DirectionalLight(0xaec6ff, 0.3);
    luar.position.set(-6, 7, 4);
    const poste = new THREE.DirectionalLight(0xffb566, 1.15);
    poste.position.set(5, 4, 5);
    cena.add(ceuLuz, luar, luar.target, poste, poste.target);
    const postes = (op.postes || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    const ALTO_POSTE = 2.2;
    const posteDe = (x, z) => { let m = null, d = 1e9; postes.forEach((p) => { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; m = p; } }); return m ? { x: m.x, z: m.z, d } : { x: x + 2.5, z: z + 1.5, d: 2.9 }; };
    /** Luz que a foto tem no chão em volta do ponto: {forca perto de 1, cor}. */
    const luzNaFoto = (x, y, z, alvo) => {
      const f = fotos.get(ativa), m = f && f.mini;
      if (!m) { alvo.setRGB(0.82, 0.76, 0.68); return; }
      const c = cams[ativa], q = c.projeta(x, y, z);
      const cx = Math.round((q.x / c.larg) * m.l), cy = Math.round((q.y / c.alt) * m.a);
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = limita(cx + i, 0, m.l - 1), v = limita(cy + j, 0, m.a - 1), k = (v * m.l + u) * 4; r += m.d[k]; g += m.d[k + 1]; b += m.d[k + 2]; n += 255; }
      r /= n; g /= n; b /= n;
      const lum = r * 0.3 + g * 0.59 + b * 0.11;
      const forca = limita(0.42 + lum * 0.95, 0.5, 0.98); // no escuro a pessoa escurece, sem sumir
      const q2 = 0.45 / Math.max(0.06, lum);
      alvo.setRGB(forca * mistura(1.05, limita(r * q2 + 0.55, 0.7, 1.25), 0.5), forca * mistura(0.96, limita(g * q2 + 0.55, 0.7, 1.2), 0.5), forca * mistura(0.84, limita(b * q2 + 0.5, 0.6, 1.1), 0.5));
    };
    const graoNaPessoa = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb *= 0.95 + 0.10 * fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);');
    };

    /* ---------- pessoinhas ---------- */
    const claraDemais = (hex) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.6; };
    const chapa = guarda(new THREE.PlaneGeometry(2, 2));
    chapa.rotateX(-Math.PI / 2);
    // no chão, numa chapa só: a sombra de contato, o anel de luz na cor do jogador e, para quem é a vez, uma onda que se abre
    const matAnel = (hex) => {
      const c = new THREE.Color(hex);
      return guarda(new THREE.ShaderMaterial({
        uniforms: { uCor: { value: new THREE.Vector3(c.r, c.g, c.b) }, uVez: { value: 0 }, uFase: { value: 0 }, uFio: { value: 0.05 } }, transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [ // vP: 1 = o anel; a chapa vai até 2
          'uniform vec3 uCor; uniform float uVez, uFase, uFio; varying vec2 vP;',
          'void main(){',
          '  float d = length(vP); if (d > 2.0) discard;',
          '  float fio = 1.0 - smoothstep(uFio * 0.55, uFio * 1.35, abs(d - 1.0));',
          '  float brilho = exp(-abs(d - 1.0) * 6.5) * (0.42 + 0.45 * uVez) + (d < 1.0 ? 0.07 : 0.0);',
          '  float r = 1.0 + 0.85 * uFase; float onda = uVez * (1.0 - uFase) * (1.0 - uFase) * exp(-abs(d - r) * 11.0) * smoothstep(0.0, 0.12, uFase) * 0.95;',
          '  float escuro = 0.80 * exp(-d * d * 5.5) + 0.26 * exp(-abs(d - 1.0) * 5.0);',
          '  vec3 luz = mix(uCor, vec3(1.0), 0.16 * fio);',
          '  float aLuz = clamp(max(fio * 0.86, max(brilho, onda)), 0.0, 1.0);',
          '  float a = aLuz + (1.0 - aLuz) * escuro; a *= 1.0 - smoothstep(1.7, 2.0, d);',
          '  gl_FragColor = vec4(luz * aLuz / max(0.001, aLuz + (1.0 - aLuz) * escuro), a);',
          '}'].join('\n'),
      }));
    };
    // sombra comprida: nasce nos pés e se desfaz para longe do poste
    const matSombra = () => guarda(new THREE.ShaderMaterial({
      uniforms: { uForca: { value: 0.5 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = vec2(position.x, position.z * 0.5 + 0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uForca; varying vec2 vP; void main(){ float k = vP.y; float l = mix(0.46, 0.95, k); float x = abs(vP.x) / l; float a = (1.0 - smoothstep(mix(0.45, 0.0, k), 1.0, x)) * smoothstep(0.0, 0.05, k) * (1.0 - k) * (1.0 - 0.25 * k); gl_FragColor = vec4(0.012, 0.016, 0.03, a * uForca); }',
    }));
    const gente = jogo.equipes.map((e, i) => {
      const b = Gente.cria(THREE, i, e.cor);
      b.grupo.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
      if (b.material) b.material.onBeforeCompile = graoNaPessoa;
      const disco = new THREE.Mesh(chapa, matAnel(e.cor));
      disco.renderOrder = 4;
      const sombra = new THREE.Mesh(chapa, matSombra());
      sombra.renderOrder = 3;
      [b.grupo, disco, sombra].forEach((m) => { m.frustumCulled = false; cena.add(m); });
      return { b, disco, sombra, ry: null, fase: 0, x: 0, y: 0, z: 0, esc: 1, raio: 0.3, alegre: -1, andando: false, topo: 1, luz: new THREE.Color(0.8, 0.75, 0.68) };
    });

    /* ---------- plaquinhas com o símbolo, em pontos de tela, sem se cobrirem ---------- */
    const atlasP = novaTela(2048, 256);
    (function () {
      const x = atlasP.getContext('2d');
      jogo.equipes.slice(0, 16).forEach((e, i) => [0, 1].forEach((vez) => {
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

    /* ---------- fogos: cada estrela é um risco fino que cai e se apaga, com a ponta branca ---------- */
    const FOGOS = 1500;
    const LONGE = 46;
    const fogos = (function () {
      const N = 9; // pedaços do risco
      const g = guarda(new THREE.InstancedBufferGeometry());
      const pos = [], idx = [];
      for (let i = 0; i <= N; i++) { pos.push(i / N, -1, 0, i / N, 1, 0); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(FOGOS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
      const A = { orig: at(3), vel: at(3), cor: at(3), tempo: at(4), jeito: at(4) };
      Object.keys(A).forEach((k) => g.setAttribute(k, A[k]));
      for (let i = 0; i < FOGOS; i++) A.tempo.array[i * 4] = -1e6;
      g.instanceCount = 0;
      const u = { uT: { value: 0 }, uTela: { value: new THREE.Vector2(390, 640) }, uDpr: { value: 1 }, uHoriz: { value: -2 } };
      const m = guarda(new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        // tempo = (nascimento, duração, grossura em pontos ou raio em metros, rastro em segundos); jeito = (arrasto, peso, tipo, sorteio)
        // tipo: 0 estrela, 1 estrela que cintila, 2 clarão redondo
        vertexShader: [
          'attribute vec3 orig, vel, cor; attribute vec4 tempo, jeito; uniform float uT, uDpr, uHoriz; uniform vec2 uTela;',
          'varying vec4 vC; varying vec3 vP;', // vC = cor e tipo; vP = (posição no risco, lado, brancura da ponta)
          'vec3 onde(float t){ float a = jeito.x; float e = (1.0 - exp(-a * t)) / a; return orig + vel * e - vec3(0.0, jeito.y * (t - e) / a, 0.0); }',
          'void main(){',
          '  float t = uT - tempo.x; vC = vec4(0.0); vP = vec3(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);',
          '  if (t <= 0.0 || t >= tempo.y) return;',
          '  float vida = t / tempo.y; mat4 pv = projectionMatrix * viewMatrix;',
          '  if (jeito.z > 1.5) {',
          '    vec4 c = pv * vec4(orig, 1.0); float r = tempo.z * (0.55 + 0.45 * (1.0 - exp(-t * 9.0)));',
          '    vP = vec3(position.x * 2.0 - 1.0, position.y, 0.0); vC = vec4(cor * pow(1.0 - vida, 2.2), 2.0);',
          '    c.xy += vP.xy * r * vec2(projectionMatrix[0][0], projectionMatrix[1][1]); gl_Position = c; return;',
          '  }',
          '  float k = position.x; float antes = max(0.0, t - tempo.w * min(1.0, t * 2.2 + 0.12));',
          '  float tk = mix(t, antes, k);',
          '  vec4 p = pv * vec4(onde(tk), 1.0), q = pv * vec4(onde(tk + 0.03), 1.0);',
          '  vec2 dir = (q.xy / q.w - p.xy / p.w) * uTela; float cp = length(dir); dir = cp > 0.0001 ? dir / cp : vec2(0.0, 1.0);',
          '  float larg = tempo.z * 1.18 * uDpr * mix(1.0, 0.45, k) * (0.75 + 0.45 * exp(-t * 3.0));',
          '  vec2 sai = vec2(-dir.y, dir.x) * position.y * larg + dir * (k < 0.001 ? larg * 0.9 : 0.0);',
          '  gl_Position = p; gl_Position.xy += sai / uTela * 2.0 * p.w;',
          '  float apaga = pow(1.0 - vida, 0.85) * smoothstep(0.0, 0.03, t);',
          '  float treme = jeito.z > 0.5 ? 0.62 + 0.55 * sin(uT * 37.0 + jeito.w * 60.0 + k * 21.0) * sin(uT * 23.0 + jeito.w * 91.0 - k * 34.0) : mix(1.0, 0.65 + 0.6 * sin(uT * 33.0 + jeito.w * 70.0), smoothstep(0.62, 0.95, vida));',
          '  float ceu = uHoriz < -1.5 ? 1.0 : smoothstep(uHoriz - 0.05, uHoriz + 0.12, p.y / p.w);', // some por trás das árvores
          '  vC = vec4(mix(cor, cor * vec3(1.0, 0.62, 0.36), k * smoothstep(0.2, 0.9, vida)) * apaga * max(treme, 0.05) * ceu, 0.0);',
          '  vP = vec3(k, position.y, (0.22 + 0.78 * exp(-t * 2.8)) * apaga * ceu);',
          '}'].join('\n'),
        fragmentShader: [
          'varying vec4 vC; varying vec3 vP;',
          'void main(){',
          '  if (vC.a > 1.0) { float d = dot(vP.xy, vP.xy); gl_FragColor = vec4(vC.rgb * max(0.0, exp(-d * 4.2) - 0.015), 1.0); return; }',
          '  float s = vP.y * vP.y, r = 1.0 - vP.x; float corpo = r * sqrt(r);',
          '  gl_FragColor = vec4(vC.rgb * corpo * exp(-s * 2.4) * (1.0 - s) * 1.75 + vec3(1.0, 0.95, 0.86) * vP.z * corpo * corpo * r * exp(-s * 7.0), 1.0);',
          '}'].join('\n'),
      }));
      const malha = new THREE.Mesh(g, m);
      malha.frustumCulled = false;
      malha.renderOrder = 8;
      malha.visible = false;
      cena.add(malha);
      let livre = 0;
      let ultimoFim = -1;
      const vivos = [];
      const poe = (o, v, c, nasce, dura, grossura, rastro, arrasto, peso, tipo, sorte) => {
        const i = livre;
        livre = (livre + 1) % FOGOS;
        A.orig.array.set(o, i * 3); A.vel.array.set(v, i * 3); A.cor.array.set(c, i * 3);
        A.tempo.array.set([nasce, dura, grossura, rastro], i * 4); A.jeito.array.set([arrasto, peso, tipo, sorte], i * 4);
        g.instanceCount = Math.max(g.instanceCount, i + 1);
        ultimoFim = Math.max(ultimoFim, nasce + dura);
      };
      const cor3 = (h) => new THREE.Color(h);
      const TIPOS = { // estrelas, duração, rastro (s), arrasto, peso (em raios), grossura (pontos), cintila
        peonia: [84, 1.9, 0.34, 2.5, 0.62, 1.25, 0], crisantemo: [96, 2.3, 0.62, 2.2, 0.62, 1.15, 0], salgueiro: [66, 3.3, 1.15, 1.75, 0.66, 1.05, 1],
        palmeira: [20, 2.5, 0.85, 2.0, 0.85, 1.9, 1], aro: [54, 1.9, 0.5, 2.4, 0.5, 1.05, 0],
      };
      /** o = centro, R = raio final, base = de onde sobe o risco, t = hora do estouro, lugar = {x, r} na foto, para o reflexo. */
      const estoura = (o, R, base, t, tipo, cor, cor2, semente, lugar) => {
        const s = sorteador(semente);
        const c1 = cor3(cor), c2 = cor3(cor2), ouro = cor3('#ffbe5c');
        const [n, dura, rastro, arrasto, peso, grosso, cint] = TIPOS[tipo] || TIPOS.peonia;
        const fino = limita(R / 6, 0.7, 1.25);
        const sobe = 0.85, kv = 1.9 / (1 - Math.exp(-1.9 * sobe));
        poe(base, [(o[0] - base[0]) * kv, (o[1] - base[1]) * kv, (o[2] - base[2]) * kv], [0.75, 0.5, 0.26], t - sobe, sobe + 0.02, 1.1 * fino, 0.34, 1.9, 0, 1, s());
        const V = R * arrasto * 0.98;
        const giro = s() * 6, tomba = s() * 0.9 + 0.35, tomba2 = s() * 3;
        for (let i = 0; i < n; i++) {
          let x, y, z, vel = V * (0.86 + s() * 0.2);
          if (tipo === 'aro') { const a = (i / n) * VOLTA, X = Math.cos(a), Y = Math.sin(a) * Math.sin(tomba); x = X * Math.cos(tomba2) - Y * Math.sin(tomba2); y = X * Math.sin(tomba2) + Y * Math.cos(tomba2); z = Math.sin(a) * 0.4; vel = V * (0.95 + s() * 0.04); } else {
            y = 1 - ((i + 0.5) / n) * 2 + (s() - 0.5) * 0.07;
            const r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + giro + (s() - 0.5) * 0.16;
            x = Math.cos(a) * r; z = Math.sin(a) * r;
            if (tipo === 'peonia' && i % 4 === 0) vel *= 0.5;
            if (tipo === 'palmeira') y = y * 0.55 + 0.4;
          }
          const c = tipo === 'peonia' && i % 4 === 0 ? c2 : tipo === 'salgueiro' ? ouro : c1;
          const q = 0.72 + s() * 0.4;
          poe(o, [x * vel, y * vel, z * vel], [c.r * q, c.g * q, c.b * q], t, dura * (0.78 + s() * 0.3), grosso * fino * (0.7 + s() * 0.6), rastro * (0.8 + s() * 0.4), arrasto, R * peso, cint, s());
        }
        if (tipo === 'aro') for (let i = 0; i < 18; i++) { const a = s() * VOLTA, y = s() * 2 - 1, r = Math.sqrt(1 - y * y) * V * 0.4; poe(o, [Math.cos(a) * r, y * V * 0.4, Math.sin(a) * r], [c2.r, c2.g, c2.b], t, 1.3 * (0.8 + s() * 0.3), fino, 0.2, arrasto, R * peso, 1, s()); }
        if (tipo === 'crisantemo' || tipo === 'peonia') for (let i = 0; i < 22; i++) { // faíscas que estalam no fim
          const a = s() * VOLTA, y = s() * 2 - 1, r = Math.sqrt(1 - y * y) * R * (0.55 + s() * 0.4);
          poe([o[0] + Math.cos(a) * r, o[1] + y * R * 0.7 - R * 0.18, o[2]], [0, -0.01, 0], [1, 0.9, 0.7], t + 1.05 + s() * 0.65, 0.10 + s() * 0.14, 1.0 * fino, 0.01, 1.5, R * 0.2, 0, s());
        }
        const claro = [0.55 + c1.r * 0.45, 0.48 + c1.g * 0.45, 0.42 + c1.b * 0.45];
        poe(o, [0, 0, 0], claro, t, 0.42, R * 0.62, 0, 1, 0, 2, 0); // o estouro
        poe(o, [0, 0, 0], [c1.r * 0.26 + 0.03, c1.g * 0.26 + 0.03, c1.b * 0.26 + 0.03], t, 1.7, R * 1.7, 0, 1, 0, 2, 0); // a fumaça acesa em volta
        vivos.push({ t, c: tipo === 'salgueiro' ? ouro : c1, x: lugar ? lugar.x : 0.5, r: lugar ? lugar.r : 0.1 });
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
          const luz = [];
          vivos.forEach((v) => {
            const d = t - v.t;
            if (d < 0 || d > 2.4) return;
            const q = Math.exp(-d * 3.0) * Math.min(1, d * 22);
            alvo.r += v.c.r * q; alvo.g += v.c.g * q; alvo.b += v.c.b * q; tudo += q;
            luz.push([Math.min(1, d * 14) * Math.exp(-d * 1.3) * (1 - suave(1.9, 2.4, d)), v]);
          });
          luz.sort((a, b) => b[0] - a[0]);
          for (let i = 0; i < 3; i++) { const l = luz[i]; uFundo.uRef.value[i].set(l ? l[1].x : 0, l ? l[1].r : 1, l ? l[0] * 0.8 : 0, 0); if (l) uFundo.uRefCor.value[i].set(l[1].c.r, l[1].c.g, l[1].c.b); }
          const m = Math.max(1, alvo.r, alvo.g, alvo.b);
          alvo.multiplyScalar(1 / m);
          return Math.min(1.6, tudo);
        },
        limpa() { for (let i = 0; i < FOGOS; i++) A.tempo.array[i * 4] = -1e6; A.tempo.needsUpdate = true; vivos.length = 0; livre = 0; g.instanceCount = 0; ultimoFim = -1; malha.visible = false; uFundo.uRef.value.forEach((r) => { r.z = 0; }); },
      };
    })();
    const CORES = ['#ffa726', '#ff5a13', '#22dcc0', '#ffd77a', '#ff2f2f', '#3fb4ff', '#ff4f7b', '#a4ee3c'];
    /** Onde o céu começa na foto: sete graus acima do horizonte, por cima dos morros; com pouco céu, logo acima dele. */
    const morros = (c) => { if (c.ceu > 0) return c.alt * c.ceu; const acima = (g) => c.projeta(c.pos[0], c.pos[1] + g * 40, c.pos[2] - 40).y; const y = acima(0.12); return y > c.alt * 0.12 ? y : acima(0.02); };
    /** Um estouro no pedaço de céu que está na tela agora, sem passar na frente do Cristo. fx de -1 a 1, fy de 0 (morros) a 1 (alto). */
    const soltaNoCeu = (t, fx, fy, tam, tipo, i1, i2, semente) => {
      const c = cams[ativa];
      const r = recorte(c, atual);
      const x0 = Math.max(0, r.x), x1 = Math.min(c.larg, r.x + r.l), y0 = Math.max(0, r.y);
      const horiz = morros(c);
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
      fogos.estoura(mundo(px, py), R / pm, mundo(px + (px - (x0 + x1) / 2) * -0.15, Math.max(horiz, py + R)), t, tipo, CORES[i1 % 8], CORES[i2 % 8], semente, { x: mistura(0.46, px / c.larg, 0.62), r: limita(R / c.larg, 0.07, 0.2) });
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
      if (cabe < k && cabe > k * 0.95) return k; // falta só a folga da beirada: melhor a foto cobrir a tela inteira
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
      if (!mao) e.esc = limita(64 / (0.95 * g.esc * q.f), c.nome === 'geral' ? k * 1.9 : k, k * (c.nome === 'geral' ? 2.6 : 2));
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
      uFundo.tBorrao.value = tem && f.borrao ? f.borrao : branco;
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
      crava = true;
      sujo = true;
    };

    /* ---------- o filme de quem anda ---------- */
    const JUNTA = 0.3; // sobra nas pontas do trecho de cada câmera
    const TOMADA = 850; // ms: nenhuma tomada dura menos do que isso no meio da caminhada
    /**
     * As tomadas de uma caminhada, no máximo três: uma câmera só, se ela vê tudo; senão começa de perto,
     * passa pela vista geral e termina de perto na chegada. Trecho rápido demais perde o começo de perto.
     */
    const planoDe = (sA, sB, dura, noFim) => {
      const dir = sB >= sA ? 1 : -1;
      const d = Math.max(0.01, Math.abs(sB - sA));
      const naPraca = noFim && dir > 0 && cams.chegada && !(fotos.get('chegada') && fotos.get('chegada').estado === 'falhou');
      const nomes = perto.filter((n) => n !== 'chegada' && !(fotos.get(n) && fotos.get(n).estado === 'falhou'));
      const tudo = [{ cam: 'geral', a: sA, b: sB }];
      if (!nomes.length && !naPraca) return tudo;
      // só a câmera do começo (ou do fim) da trilha vale para antes (ou depois) do trecho dela; se faltar foto, a geral cobre o buraco
      const de = (n) => (cams[n].s0 <= -traco.SAIDA + 0.5 ? -99 : cams[n].s0 + JUNTA), ate = (n) => (cams[n].s1 >= traco.total - 1 ? 999 : cams[n].s1 - JUNTA);
      const ve = (n, s) => s >= de(n) && s <= ate(n);
      /** Quão bem a câmera mostra quem está em s: grande e longe das beiradas da foto. */
      const mostra = (n, s) => {
        const p = traco.naTrilha(s, 0), c = cams[n], q = c.projeta(p.x, p.y + 0.7, p.z);
        return q.d < 0.5 ? 0 : Math.sqrt(q.f / c.alt) * limita(Math.min(q.x, c.larg - q.x) / c.larg / 0.2, 0.01, 1) * limita(Math.min(q.y, c.alt - q.y) / c.alt / 0.16, 0.01, 1);
      };
      const anda = (s) => (s - sA) * dir; // metros andados até s
      const pior = (lista, nota) => lista.reduce((m, n) => (m === null || nota(n) > nota(m) ? n : m), null);
      if (!naPraca) { const uma = pior(nomes.filter((n) => ve(n, sA) && ve(n, sB)), (n) => Math.min(mostra(n, sA), mostra(n, sB) * 0.8)); if (uma) return [{ cam: uma, a: sA, b: sB }]; }
      const entrada = (n) => anda(dir > 0 ? de(n) : ate(n)), saida = (n) => anda(dir > 0 ? ate(n) : de(n));
      const ult = naPraca ? 'chegada' : pior(nomes.filter((n) => ve(n, sB)), (n) => mostra(n, sB));
      const pri = pior(nomes.filter((n) => ve(n, sA)), (n) => Math.min(saida(n), d * 0.4) + mostra(n, sA));
      if (!ult && !pri) return tudo;
      const min = (TOMADA / Math.max(1, dura)) * d; // metros que cabem numa tomada curta
      const ponto = (m) => sA + dir * m;
      const monta = (partes) => { let a = sA; return partes.filter((p) => p[1] > 0).map(([cam, m], i, l) => { const b = i === l.length - 1 ? sB : ponto(m); const g = { cam, a, b }; a = b; return g; }); };
      const entra = ult ? limita(naPraca ? anda(cams.chegada.s0 + JUNTA) : entrada(ult), 0, d * 0.98) : d;
      const sai = pri ? Math.min(d, saida(pri)) : 0;
      if (!ult) return sai > min && d - sai > min * 0.6 ? monta([[pri, sai], ['geral', d]]) : tudo;
      if (entra <= 0.01) return [{ cam: ult, a: sA, b: sB }];
      if (sai >= entra) { // a primeira entrega direto para a última
        const m = limita(d * 0.5, entra, sai);
        if (m >= min * 0.8) return monta([[pri, m], [ult, d]]);
      }
      const fimEm = Math.max(entra, d - Math.max(d * 0.4, min));
      let comeco = pri ? Math.min(sai, Math.max(d * 0.34, min), fimEm - min) : 0;
      if (comeco < min * 0.8) comeco = 0;
      return monta([[pri, comeco], ['geral', fimEm], [ult, d]]);
    };
    let filme = null; // {v: viagem, lista:[{eq, ini, fim, sA, sB, u..., segs}], astro: quem o filme acompanha, cams: câmeras de perto do filme}
    let voltaEm = 0; // hora de voltar à geral depois do filme
    const PASSO = (Gente.PASSO || 0.74);
    const preparaFilme = (v) => {
      const casaDe = jogo.peoes.map((p) => p.casa);
      const primeiro = v.movimentos[0];
      if (primeiro) casaDe[primeiro.eq] = primeiro.de;
      // cada movimento fica com os próprios saltos, na ordem
      let k = 0;
      const lista = [];
      v.movimentos.forEach((m) => {
        const n = Math.abs(m.para - m.de);
        const meus = v.saltos.slice(k, k + n);
        k += n;
        if (!n) return;
        const A = traco.lista[m.de], B = traco.lista[m.para];
        casaDe[m.eq] = m.para;
        const juntos = casaDe.map((c, i) => (c === m.para ? i : -1)).filter((i) => i >= 0);
        const [u, w] = lugares(traco, m.para, juntos.length).v[juntos.indexOf(m.eq)];
        const noFim = m.para === traco.casas;
        lista.push({
          eq: m.eq, ini: meus[0].ini, fim: meus[n - 1].fim, sA: A.s, sB: B.s, uA: null, uB: noFim ? 0 : u, noFim,
          x: B.x + B.nx * u + B.tx * w, z: B.z + B.nz * u + B.tz * w, y: B.topo, vB: noFim ? 0 : w,
          de: m.de, para: m.para, segs: [], partiu: false,
        });
      });
      // o filme é de uma pessoa só: quem acertou ou, sem essa informação, quem anda por último. Os outros andam na vista geral
      let astro = -1;
      lista.forEach((t, i) => { if (t.eq === v.destaque) astro = i; });
      if (astro < 0) astro = lista.length - 1;
      lista.forEach((t, i) => { if (!jogo.quieto && i <= astro) t.segs = i < astro ? [{ cam: 'geral', a: t.sA, b: t.sB }] : planoDe(t.sA, t.sB, t.fim - t.ini, t.noFim); });
      const a = lista[astro];
      return { v, lista, astro: a ? a.eq : null, cams: a ? [...new Set(a.segs.map((g) => g.cam))].filter((n) => n !== 'geral') : [] };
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

    /** Altura de cada um: natural de perto; na vista geral, bem maior, até onde não cobre quem está ao lado. */
    const NA_GERAL = 50; // pontos
    const medidas = () => {
      const c = cams[ativa], longe = ativa === 'geral';
      const pes = gente.map((g) => c.projeta(g.x, g.y, g.z));
      gente.forEach((g, i) => {
        const p = jogo.peoes[i];
        let folga = 9, vizinhos = 1; // vizinhos na mesma casa não se tocam
        jogo.peoes.forEach((q, j) => { if (j !== i && q.casa === p.casa) { vizinhos++; folga = Math.min(folga, Math.hypot(q.alvo.x - p.alvo.x, q.alvo.z - p.alvo.z)); } });
        const natural = Math.min(p.casa === traco.casas && ativa === 'chegada' ? (vizinhos > 3 ? 1.22 : 1.5) : 1, g.andando ? 1.5 : folga / 0.45); // na praça cabe gente maior
        g.folga = g.andando ? 9 : folga;
        const pm = pes[i].f * atual.esc; // pontos por metro ali
        g.pm = pm;
        if (!longe) { g.quer = natural; return; }
        let h = Math.max(NA_GERAL, natural * 0.95 * pm);
        if (!g.andando) pes.forEach((q, j) => { if (j !== i && !gente[j].andando) h = Math.min(h, Math.max(Math.abs(q.x - pes[i].x) / 0.40, Math.abs(q.y - pes[i].y) / 0.60) * atual.esc); });
        h = Math.max(h, vizinhos > 8 ? 21 : vizinhos > 6 ? 23 : vizinhos > 4 ? 25 : vizinhos > 1 ? 30 : 34); // mais do que isso ninguém encolhe
        g.quer = limita(h / (0.95 * pm), Math.min(natural, 1), traco.real ? 3.8 : 2.7);
      });
    };
    const corLuz = new THREE.Color();
    /** Põe cada pessoinha no lugar. Devolve quem está andando, se houver, e se alguém se mexe. */
    const poeGente = (agora, dt, deUmaVez) => {
      const viagem = jogo.viagem || null;
      const d = viagem ? agora - viagem.inicio : 0;
      let vivo = false;
      let andante = null;
      jogo.peoes.forEach((p, i) => {
        const g = gente[i];
        g.andando = false;
        g.dirX = g.dirZ = 0;
        let x = p.x, y = p.chao, z = p.z;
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
          x = o.x; y = o.y; z = o.z; g.dirX = o.tx; g.dirZ = o.tz;
          tr.s = o.s;
          const andou = Math.abs(q * o.total - tr.feito);
          tr.feito = q * o.total;
          const passo = Math.max(PASSO * g.esc, (o.total / ((tr.fim - tr.ini) / 1000)) / 2.5); // no máximo 2,5 passadas por segundo
          g.fase = (g.fase + andou / passo) % 1;
          g.andando = true;
          andante = tr;
          vivo = true;
          if (f > 0.97 && filme.astro === i) g.alegre = agora + (tr.noFim ? 5000 : 2200); // quem acertou comemora
        }
        g.x = x; g.y = y; g.z = z;
      });
      medidas();
      const c = cams[ativa];
      const firme = deUmaVez || crava || jogo.quieto || (sujo && !vivo);
      jogo.peoes.forEach((p, i) => {
        const g = gente[i];
        const { x, y, z } = g;
        g.esc = firme || g.ry === null ? g.quer : mistura(g.esc, g.quer, 1 - Math.exp(-dt * 6));
        const rumo = g.andando ? Math.atan2(g.dirX, g.dirZ) : Math.atan2(c.pos[0] - x, c.pos[2] - z) + (i % 2 ? 0.28 : -0.28);
        g.ry = g.ry === null || jogo.quieto || (deUmaVez && !g.andando) ? rumo : vira(g.ry, rumo, 1 - Math.exp(-dt * (g.andando ? 14 : 6)));
        const b = g.b;
        b.grupo.position.set(x, y, z);
        b.grupo.rotation.y = g.ry;
        b.grupo.scale.setScalar(g.esc);
        const alegre = !g.andando && (agora < g.alegre || (festa && p.casa === traco.casas));
        if (g.andando) b.anda(g.fase);
        else if (alegre) { b.festeja(agora / 1000 + i * 0.4); vivo = vivo || agora < g.alegre; } else b.para(agora / 1000 + i * 1.7);
        luzNaFoto(x, y, z, corLuz);
        if (firme) g.luz.copy(corLuz); else g.luz.lerp(corLuz, 1 - Math.exp(-dt * 5));
        if (b.material) b.material.color.copy(g.luz);
        /* no chão: anel, sombra de contato e a sombra comprida, para o lado oposto ao do poste */
        const vez = jogo.vez === i;
        const r = Math.min(0.31 * g.esc, traco.compr * 0.5, traco.larg * 0.41, g.folga * 0.5) * (vez && !jogo.quieto ? 1.03 + 0.05 * Math.sin(tAgua * 4.2) : 1);
        g.disco.position.set(x, y + 0.03, z);
        g.disco.scale.set(r * 2, 1, r * 2);
        const uA = g.disco.material.uniforms;
        uA.uFio.value = limita(1.15 / Math.max(1, r * g.pm), 0.055, 0.19);
        uA.uVez.value = vez ? 1 : 0;
        if (vez) uA.uFio.value *= 1.5;
        uA.uFase.value = jogo.quieto ? 0.4 : (tAgua * 0.62) % 1;
        const pl = posteDe(x, z), h = 0.95 * g.esc;
        const comp = limita((Math.min(h, 1.5) * pl.d) / (ALTO_POSTE - Math.min(h, 1.5) * 0.75), 0.75 * h, 1.4 * h);
        const sx = ((x - pl.x) / (pl.d || 1)) * comp, sz = ((z - pl.z) / (pl.d || 1)) * comp;
        if (firme || !g.sombraV) g.sombraV = [sx, sz]; else { const q = 1 - Math.exp(-dt * 7); g.sombraV[0] += (sx - g.sombraV[0]) * q; g.sombraV[1] += (sz - g.sombraV[1]) * q; }
        const [vx, vz] = g.sombraV, cv = Math.max(0.05, Math.hypot(vx, vz));
        g.sombra.position.set(x + vx / 2, y + 0.025, z + vz / 2);
        g.sombra.rotation.y = Math.atan2(vx, vz);
        g.sombra.scale.set(0.34 * g.esc, 1, cv / 2);
        g.sombra.material.uniforms.uForca.value = 0.9 * limita(1.25 - pl.d / 7, 0.5, 1);
        g.raio = r;
        g.topo = (b.alto || 0.95) * g.esc; // a plaquinha do menino fica mais baixa
      });
      const foco = gente[olhado !== null && ativa !== 'geral' ? olhado : jogo.vez !== null ? jogo.vez : 0] || gente[0];
      const pf = posteDe(foco.x, foco.z);
      poste.position.set(((pf.x - foco.x) / (pf.d || 1)) * 5, 4.2, ((pf.z - foco.z) / (pf.d || 1)) * 5 + 1.5);
      return { vivo, andante };
    };

    /**
     * Cada plaquinha experimenta lugares em volta da cabeça e fica com o mais barato: longe das outras plaquinhas,
     * das pessoas e dos números. O lugar de antes tem desconto, para ela não ficar pulando.
     */
    const LUGARES_P = [];
    [0, 7, 15, 24, 34, 46].forEach((d) => [0, 18, -18, 36, -36, 54, -54, 74, -74].forEach((g) => { if (d || !g) LUGARES_P.push([Math.sin((g * Math.PI) / 180), -Math.cos((g * Math.PI) / 180), d]); }));
    LUGARES_P.push([1, -0.1, 3], [-1, -0.1, 3], [1, -0.1, 14], [-1, -0.1, 14]);
    const POUCOS_P = LUGARES_P.length; // com 7 ou 8 na tela valem também os de mais longe
    [60, 78].forEach((d) => [0, 18, -18, 36, -36, 54, -54, 74, -74].forEach((g) => LUGARES_P.push([Math.sin((g * Math.PI) / 180), -Math.cos((g * Math.PI) / 180), d])));
    const cobreRet = (x, y, r, q) => Math.max(0, Math.min(x + r, q.x1) - Math.max(x - r, q.x0)) * Math.max(0, Math.min(y + r, q.y1) - Math.max(y - r, q.y0));
    const lado = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const cruza = (ax, ay, bx, by, cx, cy, dx, dy) => lado(ax, ay, bx, by, cx, cy) * lado(ax, ay, bx, by, dx, dy) < 0 && lado(cx, cy, dx, dy, ax, ay) * lado(cx, cy, dx, dy, bx, by) < 0;
    let crava = true; // sem deslizar neste quadro (a câmera acabou de cortar)
    const poePlacas = () => {
      const P = placas.geometry.attributes.position.array, U = placas.geometry.attributes.uv.array;
      const L = largTela, A = altTela, c = cams[ativa];
      const naTela = (x, y, z) => { v3.set(x, y, z).project(camera); return { x: (v3.x * 0.5 + 0.5) * L, y: (0.5 - v3.y * 0.5) * A, z: v3.z }; };
      const pts = gente.map((g, i) => {
        const q = naTela(g.x, g.y + g.topo, g.z), pe = naTela(g.x, g.y, g.z);
        const vez = jogo.vez === i;
        const f = Math.max(4, pe.y - q.y); // altura da pessoa, em pontos
        const r = limita(f * 0.27, 11, ativa === 'geral' ? 12.5 : 17) + (vez ? 3 : 0);
        return { i, r, vez, ax: q.x, ay: q.y, x: q.x, y: q.y - r - 4, corpo: { x0: q.x - f * 0.17, x1: q.x + f * 0.17, y0: q.y, y1: pe.y }, cara: { x0: q.x - f * 0.12, x1: q.x + f * 0.12, y0: q.y - 1, y1: q.y + f * 0.22 }, fora: q.z > 1 || q.x < -30 || q.x > L + 30 || q.y < -10 || q.y > A + 60 };
      });
      const dentro = pts.filter((p) => !p.fora);
      const nums = [];
      letreiros.forEach((l) => {
        const q = naTela(l.x, l.y, l.z);
        if (q.z > 1 || q.x < -30 || q.x > L + 30 || q.y < -30 || q.y > A + 30) return;
        const m = c.projeta(l.x, l.y, l.z).f * atual.esc * 0.5;
        nums.push({ x0: q.x - m, x1: q.x + m, y0: q.y - m * 0.6, y1: q.y + m * 0.6 });
      });
      const postas = [];
      const muitos = dentro.length > 6, quantos = muitos ? LUGARES_P.length : POUCOS_P;
      const onde = (p, k) => { const [dx, dy, d] = LUGARES_P[k]; return [limita(p.ax + dx * (p.r + 4 + d), p.r + 1, L - p.r - 1), Math.max(p.r + 1, p.ay + dy * (p.r + 4 + d))]; };
      const escolhe = (p, outras) => {
        const antes = gente[p.i].lugarP, area = 4 * p.r * p.r;
        let melhor = 0, menor = 1e9;
        for (let k = 0; k < quantos; k++) {
          const [x, y] = onde(p, k);
          let custo = LUGARES_P[k][2] * 0.35 + Math.abs(LUGARES_P[k][0]) * 2 - (antes === k ? 6 : 0);
          for (const q of outras) if (cruza(p.ax, p.ay, x, y, q.ax, q.ay, q.x, q.y)) custo += 45; // hastes que se cruzam confundem de quem é cada uma
          for (const q of outras) { const falta = p.r + q.r + 1.5 - Math.hypot(q.x - x, q.y - y); if (falta > 0) custo += 60 + falta * 12; }
          for (const q of dentro) { if (q !== p) custo += (cobreRet(x, y, p.r, q.corpo) / area) * 80 + (cobreRet(x, y, p.r, q.cara) / area) * 260; else custo += (cobreRet(x, y, p.r * 0.9, p.cara) / area) * 200; }
          for (const q of nums) custo += (cobreRet(x, y, p.r, q) / area) * 26;
          if (custo < menor) { menor = custo; melhor = k; }
        }
        const [x, y] = onde(p, melhor);
        return { k: melhor, x, y, r: p.r, ax: p.ax, ay: p.ay };
      };
      const ordem = dentro.slice().sort((a, b) => (b.vez - a.vez) || a.ay - b.ay);
      ordem.forEach((p) => { postas.push(escolhe(p, postas)); });
      if (muitos) for (let v = 0; v < 2; v++) ordem.forEach((p, n) => { postas[n] = escolhe(p, postas.filter((q, m) => m !== n)); }); // com muita gente, quem escolheu primeiro escolhe de novo
      ordem.forEach((p, n) => {
        const g = gente[p.i];
        g.lugarP = postas[n].k;
        const ox = postas[n].x - p.ax, oy = postas[n].y - p.ay; // desliza até o lugar escolhido
        if (crava || jogo.quieto || !g.desvio) g.desvio = [ox, oy];
        else { g.desvio[0] += (ox - g.desvio[0]) * 0.2; g.desvio[1] += (oy - g.desvio[1]) * 0.2; }
        p.x = p.ax + g.desvio[0]; p.y = p.ay + g.desvio[1];
      });
      pts.forEach((p) => { if (p.fora) gente[p.i].desvio = null; });
      crava = false;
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
        const u0 = (p.i % 16) / 16, v0 = p.vez ? 0.5 : 0;
        poe(nEq + n, [[p.x - r, p.y + r], [p.x + r, p.y + r], [p.x + r, p.y - r], [p.x - r, p.y - r]], [[u0, v0 + 0.5], [u0 + 1 / 16, v0 + 0.5], [u0 + 1 / 16, v0], [u0, v0]]);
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
      fogos.u.uTela.value.set(largTela * pontoPx, altTela * pontoPx);
      { const r = recorte(cams[ativa], atual); fogos.u.uHoriz.value = 1 - ((morros(cams[ativa]) - r.y) / r.a) * 2; }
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
    let esperadas = ['geral'];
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
      /** Alguém vai andar: já pede as imagens do filme. */
      antecipa(movs, destaque) {
        const m = movs.find((q) => q.eq === destaque) || movs[movs.length - 1];
        if (!m || jogo.quieto || m.de === m.para) { esperadas = ['geral']; return; }
        const n = Math.abs(m.para - m.de);
        const segs = planoDe(traco.lista[m.de].s, traco.lista[m.para].s, Math.min(5000, n * 300), m.para === traco.casas);
        esperadas = ['geral'].concat(segs.length ? [segs[0].cam] : []);
        segura = segs.map((g) => g.cam);
        segura.forEach(prepara);
      },
      /** As imagens do começo do filme já estão na placa (ou não virão)? */
      pronto: () => esperadas.every((n) => { const f = fotos.get(n); return !!f && f.estado !== 'vindo'; }),
      /** O tabuleiro fechou: devolve a memória das câmeras de perto. */
      dorme() {
        if (modoCam !== 'festa') { paraGeral(); ativa = 'geral'; }
        filme = null; voltaEm = 0; segura = []; crava = true; pano.visible = false; corteEm = -1e9;
        [...fotos.keys()].forEach((n) => { if (n !== 'geral' && n !== ativa) soltaFoto(n); });
        if (copiaTela) { copiaTela.dispose(); copiaTela = null; }
        numerosDe = '';
        if (medida) { poeGeral(cams[ativa], meta); Object.assign(atual, meta); }
        sujo = true;
      },
      perdido: () => { try { return renderer.getContext().isContextLost(); } catch (e) { return true; } },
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
        if (v && (!filme || filme.v !== v)) { filme = preparaFilme(v); if (!jogo.quieto) { modoCam = 'filme'; mao = false; } }
        const { vivo, andante } = poeGente(agora, dt, false);
        let quer = 'geral';
        segura = [];
        if (modoCam === 'filme') {
          if (andante) {
            const doAstro = andante.eq === filme.astro;
            olhado = filme.astro;
            if (andante.segs.length) {
              const s = limita(andante.s, Math.min(andante.sA, andante.sB), Math.max(andante.sA, andante.sB));
              const dir = andante.sB >= andante.sA ? 1 : -1;
              const k = Math.max(0, andante.segs.findIndex((g) => (g.b - s) * dir >= -0.001));
              quer = andante.segs[k].cam;
            } else quer = doAstro ? 'geral' : ativa; // quem anda depois do astro não puxa a câmera
            segura = filme.cams.concat(quer === 'geral' ? [] : [quer]);
            segura.forEach(prepara);
            voltaEm = agora + (andante.noFim ? 3200 : 2400); // fica com quem acertou
          } else if (agora < voltaEm || v) { quer = ativa; if (filme) segura = filme.cams; }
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
        if (cortou) { corta(quer, agora); poeGente(agora, 0, true); }

        /* enquadramento */
        const c = cams[ativa];
        // no filme, a geral aparece inteira; só acompanha de perto nela quando não há nenhuma câmera de perto
        const seguindo = olhado !== null && (modoCam === 'peao' || (modoCam === 'filme' && ativa !== 'chegada' && (ativa !== 'geral' || (!!filme && !filme.cams.length))));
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
            const espera = cams.chegada && ativa !== 'chegada' && !(fotos.get('chegada') && fotos.get('chegada').estado === 'falhou') && agora - festa.t0 < 4000;
            if (festa.i === 0 && !espera) { // um quadro parado e bonito, já na câmera da chegada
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
              if (aqui || f.t > relogioFogo) soltaNoCeu(Math.max(f.t, relogioFogo + 0.1), limita(f.x / 8.5, -1, 1), limita((f.y - 8.2) / 4.4, 0, 1), (0.1 + f.raio * 0.04) * (0.72 + ((festa.i * 7) % 5) * 0.14), f.tipo === 'peonia' && festa.i % 3 === 0 ? 'crisantemo' : f.tipo, festa.i * 3, festa.i * 5 + 2, f.semente);
            }
            comFogo = true;
            if (relogioFogo > festa.roteiro.fim) { festa = null; }
          }
        } else if (!jogo.quieto && forca > 0.5) {
          // de vez em quando, um estouro ao longe
          relogioFogo += dt;
          if (relogioFogo > proximoFogo) {
            proximoFogo = relogioFogo + 5 + sorteFogo() * 6;
            if ((ativa === 'geral' || ativa === 'chegada') && pronta(ativa)) for (let k = 0, n = 1 + (sorteFogo() > 0.55 ? 1 : 0); k < n; k++) soltaNoCeu(relogioFogo + 0.9 + k * 0.5, sorteFogo() * 2 - 1, sorteFogo(), 0.1 + sorteFogo() * 0.05, ['peonia', 'crisantemo', 'salgueiro', 'aro', 'palmeira'][Math.floor(sorteFogo() * 5)], Math.floor(sorteFogo() * 8), Math.floor(sorteFogo() * 8), 1 + Math.floor(sorteFogo() * 1e6));
          }
          comFogo = fogos.malha.visible && !fogos.acabou(relogioFogo);
        }
        if (fogos.malha.visible) {
          if (!jogo.quieto && fogos.acabou(relogioFogo) && !festa) { fogos.malha.visible = false; uClarao.value.setRGB(0, 0, 0); sujo = true; }
          else { const q = fogos.clarao(relogioFogo, uClarao.value); uClarao.value.multiplyScalar(Math.min(1, q)); ceuLuz.intensity = ceuNormal * (1 + 0.3 * Math.min(1.2, q)); }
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
      _: { cena, camera, atual, meta, renderer, cams, fotos, gente, placas, planoDe, pronta, recorte: () => recorte(cams[ativa], atual), ativa: () => ativa, filme: () => filme, fogos, soltaNoCeu, relogio: () => relogioFogo, modo: () => modoCam, uTem },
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
    return { imagens: imagensDaPagina, cameras: c.cameras, traco: c.traco, Gente: raiz.Gente };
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
