/*
 * O filme da caminhada e as defesas da vista de foto, com relógio falso (dentro do xvfb):
 *   xvfb-run -a -s "-ac -screen 0 1600x1024x24" node teste/tabuleiro/filme.js
 * No máximo 3 cortes, a câmera termina em quem acertou, ninguém encolhe nem se cobre na geral, ida e volta ao
 * navegador, 20 aberturas, e a busca das imagens com casas que falham, demoram ou proíbem fetch.
 */
const { monta, NM } = require('./ambiente.js');
const assert = require('assert');
const fs = require('fs');
const relogioDeVerdade = setTimeout;
const amb = monta({ comGL: true, dpr: 1 });
global.THREE = require(NM + 'three/build/three.min.js');
const criaEl = document.createElement;
let telas = 0;
document.createElement = (t) => { const c = criaEl(t); const g = c.getContext; if (g) c.getContext = (n) => { const r = g(n); if (r && n === 'webgl' && !c.contada) { c.contada = true; telas++; } amb.preparaGL(); return r; }; return c; };
globalThis.TracoReal = require('../../src/traco-real.js');
const V = require('../../src/vista-foto.js');
const Tabuleiro = require('../../src/tabuleiro.js');
const PASTA = process.env.CENARIO || __dirname + '/../../cenario2';
const cameras = JSON.parse(fs.readFileSync(PASTA + '/cameras.json', 'utf8')).filter((c) => !c.fora);
const vazias = (T) => ({ grupo: new T.Group(), anda(f) { assert(f >= 0 && f <= 1); }, para() {}, festeja() {}, solta() {} });
let demora = 0;
const imagens = { pega: () => { const c = document.createElement('canvas'); c.width = 96; c.height = 128; c.interno.getContext('2d').fillRect(0, 0, 96, 128); return demora ? new Promise((r) => setTimeout(() => r({ imagem: c }), demora)) : Promise.resolve({ imagem: c }); } };
const EQ = ['#ffffff', '#ff8a1f', '#ffdd3c', '#ff6fae', '#7cc8ff', '#b9e62a', '#a884ff', '#f0413a'].map((cor, i) => ({ nome: 'E' + i, cor }));
const novo = (casas, pos, op) => { const el = amb.elemento(390, 640); return { el, T: Tabuleiro.criar(el, Object.assign({ casas, interroga: [7, 16], equipes: EQ.slice(0, pos.length), pos, modo: 'foto', foto: { cameras, traco: 'real', Gente: { PASSO: 0.62, cria: vazias }, imagens } }, op)) }; };
const folego = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
const passa = async (ms, q) => { for (let i = 0; i < ms; i += q || 33) { amb.passa(q || 33, q || 33); await folego(); } };
let semente = 99;
const acaso = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff; };
const ate = (n) => Math.floor(acaso() * n);
let feitos = 0;
const caso = async (nome, f) => { if (process.env.CASO && !new RegExp(process.env.CASO).test(nome)) return; await f(); feitos++; console.log('ok  ' + nome); };

(async () => {
  await caso('no máximo 3 cortes, tomadas que dão para ver, fim em quem acertou, dentro do tempo', async () => {
    let maisCortes = 0, maisLonga = 0; const jeitos = {};
    for (let r = 0; r < Number(process.env.VEZES || 45); r++) {
      const casas = [80, 50, 120][r % 3];
      demora = r % 5 === 4 ? 500 : 0; // de vez em quando a imagem chega no meio da caminhada
      const a = ate(casas - 21), n = 1 + ate(20), b = ate(casas - 21);
      const pos = [a, b, ate(casas), ate(casas)];
      const para = r % 9 === 8 ? casas : a + n;
      if (r % 9 === 8) pos[0] = casas - n;
      const { T } = novo(casas, pos);
      await passa(400);
      let ok = false;
      const t0 = amb.agora();
      T.anda([{ eq: 0, de: pos[0], para }].concat(n < 20 ? [{ eq: 1, de: b, para: b + 20 - n }] : []), { destaque: 0 }).then(() => { ok = true; });
      const tomadas = [[T.depura().vista.info().camera, amb.agora()]];
      while (!ok) {
        await passa(33);
        const c = T.depura().vista.info().camera;
        if (c !== tomadas[tomadas.length - 1][0]) tomadas.push([c, amb.agora()]);
        assert(amb.agora() - t0 < 7400, 'passou do limite da página');
      }
      const cortes = tomadas.length - 1, nomes = tomadas.map((t) => t[0]).join(' > ');
      jeitos[nomes.replace(/perto-\d+/g, 'perto')] = (jeitos[nomes.replace(/perto-\d+/g, 'perto')] || 0) + 1;
      maisCortes = Math.max(maisCortes, cortes); maisLonga = Math.max(maisLonga, amb.agora() - t0);
      assert(cortes <= 3, `${casas}: ${pos[0]} a ${para}: ${nomes}`);
      for (let i = 1; i < tomadas.length - 1; i++) assert(tomadas[i + 1][1] - tomadas[i][1] >= 480, `tomada curta demais: ${nomes} ${tomadas.map((t) => Math.round(t[1] - t0))}`);
      await passa(700);
      const d = T.depura(), v = d.vista;
      assert.strictEqual(d.jogo.vez, 0, 'a vez não ficou com quem acertou');
      const p = v._.placas._pts.find((q) => q.i === 0);
      assert(p.ax > 10 && p.ax < 380 && p.ay > 10 && p.ay < 630, `quem acertou fora da tela no fim: ${nomes} ${p.ax} ${p.ay}`);
      if (!demora) assert.notStrictEqual(v.info().camera, 'geral', 'não terminou de perto: ' + nomes);
      T.destroi();
    }
    demora = 0;
    console.log('    mais cortes ' + maisCortes + ', caminhada mais longa ' + Math.round(maisLonga) + ' ms, ' + JSON.stringify(jeitos));
  });

  await caso('na geral as pessoas crescem sem se cobrir; de perto voltam ao tamanho natural', async () => {
    for (const casas of [50, 80, 120]) for (const pos of [[12, 27, 33, 41], [12, 13, 14, 40], [20, 20, 45, 46]]) {
      const { T } = novo(casas, pos);
      await passa(500);
      const v = T.depura().vista, G = v._.gente;
      const alto = G.map((g) => 0.95 * g.esc * g.pm);
      assert(Math.min(...alto) >= 28 && Math.max(...alto) <= 60, casas + ' ' + pos + ': ' + alto.map(Math.round));
      if (pos[1] === 27) assert(alto.every((h) => h >= 34) && Math.max(...alto) > 48, 'sozinha na casa, a pessoa fica grande: ' + alto.map(Math.round));
      G.forEach((g) => assert(g.raio <= T.depura().jogo.traco.larg * 0.45, 'o anel saiu da casa'));
      T.foca(0);
      await passa(1500);
      assert(/perto/.test(v.info().camera));
      assert(G[0].esc <= 1.001 && G[0].esc > 0.6);
      T.destroi();
    }
  });

  await caso('com 7 e 8: quem anda aparece no fim, ninguém sai da trilha, as plaquinhas não se cobrem', async () => {
    for (const casas of [50, 80, 120]) for (const n of [7, 8]) {
      const conferePlacas = (T, onde) => {
        const v = T.depura().vista, P = v._.placas._pts.filter((p) => !p.fora);
        let pior = 0;
        P.forEach((a, i) => P.forEach((b, j) => { if (j < i) pior = Math.max(pior, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y)); }));
        assert(pior < 4, `${casas} casas, ${n} pessoas, ${onde}: plaquinhas cobertas em ${pior.toFixed(1)} pontos`);
        return P.length;
      };
      for (const casa of [0, Math.round(casas * 0.3), Math.round(casas * 0.45), Math.round(casas * 0.7), casas]) {
        const { T } = novo(casas, Array(n).fill(casa));
        await passa(600);
        assert.strictEqual(conferePlacas(T, 'geral, casa ' + casa), n, 'faltou plaquinha na geral');
        T.foca(n - 1);
        await passa(2500);
        assert(T.depura().vista.info().camera !== 'geral');
        assert.strictEqual(conferePlacas(T, 'perto, casa ' + casa), n, 'faltou plaquinha de perto na casa ' + casa);
        const G = T.depura().vista._.gente, lug = () => G.map((g) => g.lugarP).join(), era = lug();
        for (let i = 0; i < 12; i++) { await passa(33); assert.strictEqual(lug(), era, `plaquinha pulando com todo mundo parado: ${casas} casas, casa ${casa}`); }
        T.destroi();
      }
      const pos = Array(n).fill(casas - 6);
      const { T } = novo(casas, pos);
      await passa(400);
      for (let eq = 0; eq < n; eq++) { let ok = false; T.anda([{ eq, de: casas - 6, para: casas }], { destaque: eq }).then(() => { ok = true; }); for (let i = 0; i < 300 && !ok; i++) await passa(33); assert(ok); }
      await passa(900);
      assert.strictEqual(T.depura().vista.info().camera, 'chegada');
      conferePlacas(T, 'na chegada, depois de andar');
      const f = T.depura().jogo.traco.lista[casas];
      T.depura().vista._.gente.forEach((g) => assert(Math.hypot(g.x - f.x, g.z - f.z) < 1.25, 'fora da praça'));
      T.destroi();
    }
  });

  await caso('sai para o WhatsApp e volta, muitas vezes: a foto renasce sempre; perda repetida em segundos cai para o 3D', async () => {
    const { el, T } = novo(80, [3, 9, 20, 41]);
    await passa(300);
    const esconde = (sim) => { document.visibilityState = sim ? 'hidden' : 'visible'; document.dispara('visibilitychange'); };
    for (let k = 0; k < 6; k++) {
      let ok = false;
      T.anda([{ eq: 0, de: T.depura().casas[0], para: T.depura().casas[0] + 5 }], { destaque: 0 }).then(() => { ok = true; });
      await passa(500);
      esconde(true);
      await folego();
      assert(ok, 'a caminhada ficou presa ao sair');
      const antes = el.filhos[0];
      if (k % 2) antes.dispara('webglcontextlost'); // o aviso vem com a página escondida
      else T.depura().vista._.renderer.getContext().isContextLost = () => true; // não vem aviso nenhum
      assert.strictEqual(el.filhos[0], antes, 'não refaz nada escondido');
      amb.passa(40000, 1000, false);
      esconde(false);
      assert.strictEqual(T.modo, 'foto', T.motivo);
      assert.notStrictEqual(el.filhos[0], antes);
      assert.strictEqual(el.filhos.length, 1);
      await passa(400);
      assert(T.depura().vista._.pronta('geral'));
      assert.strictEqual(T.depura().casas[0], 3 + 5 * (k + 1));
    }
    await passa(21000, 300);
    for (let k = 0; k < 3; k++) { el.filhos[0].dispara('webglcontextlost'); await passa(60); }
    assert.strictEqual(T.modo, '3d');
    T.destroi();
  });

  await caso('tabuleiro fechado: nenhum quadro, só a imagem geral na placa; reabre e anda', async () => {
    const { T } = novo(80, [3, 9, 20, 41]);
    await passa(300);
    T.foca(2); await passa(600);
    assert(T.depura().vista.info().fotos.length > 1);
    T.pausa(true);
    assert.deepStrictEqual(T.depura().vista.info().fotos, ['geral']);
    assert.strictEqual(amb.passa(5000, 16), 0);
    T.pausa(false); T.redimensiona(); T.posiciona([3, 9, 20, 41]);
    let ok = false;
    T.anda([{ eq: 1, de: 9, para: 14 }], { destaque: 1 }).then(() => { ok = true; });
    await passa(2500);
    assert(ok);
    T.destroi();
  });

  await caso('20 aberturas seguidas: tudo devolvido, nada pendente', async () => {
    const antes = document.ouvintes();
    const vivas = [];
    for (let k = 0; k < 20; k++) {
      const { el, T } = novo(80, [3, 9, 20, 41]);
      await passa(130);
      const r = T.depura().vista._.renderer; vivas.push(r);
      T.destroi();
      assert.strictEqual(el.filhos.length, 0);
      assert.deepStrictEqual(amb.pendentes(), { quadros: 0, relogios: 0 });
      assert.strictEqual(r.info.memory.textures, 0, 'textura esquecida: ' + r.info.memory.textures);
      assert.strictEqual(r.info.memory.geometries, 0, 'geometria esquecida: ' + r.info.memory.geometries);
    }
    assert.strictEqual(document.ouvintes(), antes);
  });

  await caso('busca das imagens: casa que trava, 404, página de erro, fetch proibido, tudo fora', async () => {
    document.baseURI = 'https://raw.exemplo/pasta/';
    global.location = { href: 'https://htmlpreview.exemplo/?https://github.com/a/b/blob/main/index.html' };
    global.URL.createObjectURL = () => 'blob:x'; global.URL.revokeObjectURL = () => {};
    const pedidos = [];
    let imgAbre = () => true;
    global.Image = function () { const im = this; im.width = im.height = 8; Object.defineProperty(im, 'src', { set(u) { pedidos.push(['img', u, im.crossOrigin]); const r = imgAbre(u); if (r === null) return; relogioDeVerdade(() => (r ? im.onload() : im.onerror()), 0); } }); im.decode = () => new Promise(() => {}); };
    const foto = { ok: true, blob: async () => ({ size: 9000, type: 'image/jpeg' }) };
    const B = V.criaImagens({ alternativa: 'https://segunda.exemplo/' });
    const corre = async (p, ms) => { let r; p.then((v) => { r = { v }; }, (e) => { r = { e }; }); for (let i = 0; i < ms && !r; i += 100) { amb.passa(100, 100); await folego(); await new Promise((q) => relogioDeVerdade(q, 0)); } return r; };
    assert.deepStrictEqual(V.pastas('https://segunda.exemplo/'), ['https://raw.exemplo/pasta/cenario/', 'https://raw.githubusercontent.com/a/b/main/cenario/', 'https://segunda.exemplo/cenario/']);
    global.fetch = (u) => { pedidos.push(['fetch', u]); return u.includes('raw.exemplo') ? new Promise(() => {}) : Promise.resolve(foto); };
    let r = await corre(B.pega('img/a.jpg'), 7000);
    assert(r && r.v, 'a primeira casa travou e a segunda não foi usada a tempo'); // 3,5 s + decode que nunca responde (1,5 s) < 8 s
    global.fetch = (u) => Promise.resolve(u.includes('githubusercontent') ? { ok: true, blob: async () => ({ size: 900, type: 'text/html' }) } : u.includes('segunda') ? foto : { ok: false, status: 404 });
    imgAbre = (u) => u.startsWith('blob:');
    r = await corre(B.pega('img/b.jpg'), 3000); assert(r && r.v);
    global.fetch = () => Promise.reject(new Error('proibido')); imgAbre = () => true; pedidos.length = 0;
    r = await corre(B.pega('img/c.jpg'), 4000); assert(r && r.v);
    assert(pedidos.filter((p) => p[0] === 'img').every((p) => p[2] === 'anonymous'), 'imagem de outra casa sem crossOrigin suja o desenho');
    imgAbre = () => false;
    r = await corre(B.pega('img/d.jpg'), 4000); assert(r && r.e);
    imgAbre = () => true; r = await corre(B.pega('img/d.jpg'), 4000); assert(r && r.v, 'depois da falha tem de poder tentar de novo');
  });

  console.log('\n' + feitos + ' casos, todos certos (' + telas + ' telas de WebGL abertas)');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
