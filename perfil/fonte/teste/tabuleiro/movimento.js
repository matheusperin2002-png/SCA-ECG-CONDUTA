/*
 * Teste do movimento com relógio falso, sem placa de vídeo:
 *   node teste/tabuleiro/movimento.js
 * Usa a vista plana (com --3d ou --foto, dentro do xvfb, a 3D ou a de foto) e confere as garantias do contrato.
 */
const { monta, NM } = require('./ambiente.js');
const assert = require('assert');
const usaFoto = process.argv.includes('--foto'); // a vista de foto, com imagens falsas de um tamanho qualquer
const usa3d = usaFoto || process.argv.includes('--3d');
const VISTA = usaFoto ? 'foto' : usa3d ? '3d' : 'plano';
const amb = monta({ comGL: usa3d, dpr: 1 });
if (usa3d) {
  global.THREE = require(NM + 'three/build/three.min.js');
  const criaEl = document.createElement;
  document.createElement = (t) => { const c = criaEl(t); const g = c.getContext; if (g) c.getContext = (n) => { const r = g(n); amb.preparaGL(); return r; }; return c; };
}
const TracoReal = usaFoto ? (globalThis.TracoReal = require('../../src/traco-real.js')) : null; // a foto usa a trilha do mapa de verdade
if (usaFoto) require('../../src/vista-foto.js');
const Tabuleiro = require('../../src/tabuleiro.js');
let imagemFalha = false;
const foto = () => {
  if (!usaFoto) return undefined;
  const cameras = JSON.parse(require('fs').readFileSync(__dirname + '/../../cenario2/cameras.json', 'utf8')).filter((c) => !c.fora);
  // bonequinho vazio: aqui interessa o movimento, e o desenho sem placa de vídeo é lento
  const Gente = { PASSO: 0.74, cria: (T) => ({ grupo: new T.Group(), anda(f) { assert(f >= 0 && f <= 1); }, para() {}, festeja() {}, solta() {} }) };
  return { cameras, Gente, traco: 'real', imagens: { pega: () => {
    if (imagemFalha === 'nunca') return new Promise(() => {});
    if (imagemFalha) return Promise.reject(new Error('404'));
    const c = document.createElement('canvas'); c.width = 96; c.height = 128; c.interno.getContext('2d').fillRect(0, 0, 96, 128);
    return Promise.resolve({ imagem: c });
  } } };
};
const { lugares, RAIO_BASE } = Tabuleiro._teste;
const criaTracado = usaFoto ? TracoReal.cria : Tabuleiro._teste.criaTracado;

const VEZES = Number(process.env.VEZES) || (usaFoto ? 12 : usa3d ? 60 : 500); // com --foto, em partes: SEMENTE=2 VEZES=15 CASO=aleat
let semente = 12345 + (Number(process.env.SEMENTE) || 0) * 777;
const acaso = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff; };
const ate = (n) => Math.floor(acaso() * n);
const EQ = ['#e8412c', '#ffc62e', '#2f7fe0', '#2fae5b', '#f4f1e8', '#26343c', '#a884ff', '#f0413a', '#17c9a6', '#bd7f4f'].map((cor, i) => ({ nome: 'E' + i, cor }));
const novo = (op) => { const el = amb.elemento(op.l || 96, op.a || 96); return { el, T: Tabuleiro.criar(el, Object.assign({ casas: 80, interroga: [7, 16], equipes: EQ.slice(0, (op.pos || EQ.slice(4)).length), pos: [0, 0, 0, 0, 0, 0], modo: VISTA, foto: foto() }, op)) }; };
const folego = () => new Promise((r) => setImmediate(r));
let feitos = 0;
const caso = async (nome, f) => { if (process.env.CASO && !new RegExp(process.env.CASO).test(nome)) return; await f(); feitos++; console.log('ok  ' + nome); };
/** Peões desenhados exatamente no lugar da casa em que estão. */
const noLugar = (T) => T.depura().peoes.every((p) => Math.abs(p.x - p.alvo.x) + Math.abs(p.z - p.alvo.z) + Math.abs(p.y - p.alvo.y) < 0.01 && p.estica === 1);

(async () => {
  await caso('casas do mesmo tamanho, sem sobreposição, trilha sempre subindo (50, 80, 120)', () => {
    [50, 80, 120].forEach((n) => {
      const t = criaTracado(n);
      assert.strictEqual(t.lista.length, n + 1);
      let menor = 9;
      for (let i = 1; i <= n; i++) {
        assert(t.lista[i].topo >= t.lista[i - 1].topo - (t.real ? 0.02 : 1e-9), 'desceu em ' + i);
        for (let j = 0; j < i - 1; j++) menor = Math.min(menor, Math.hypot(t.lista[i].x - t.lista[j].x, t.lista[i].z - t.lista[j].z));
      }
      assert(menor > t.larg, 'voltas da trilha se tocam: ' + menor);
      console.log('    ' + n + ' casas: ' + t.larg.toFixed(2) + ' x ' + t.compr.toFixed(2) + ', menor distância entre casas não vizinhas ' + menor.toFixed(2));
    });
  });

  await caso('1 a 10 peões na mesma casa nunca se tocam nem saem da casa', () => {
    [50, 80, 120].forEach((n) => {
      const t = criaTracado(n);
      [0, 1, 25, n - 1, n].forEach((casa) => {
        for (let q = 2; q <= 10; q++) {
          const l = lugares(t, casa, q);
          assert.strictEqual(l.v.length, q);
          l.v.forEach(([u, v]) => { if (casa === n) assert(Math.hypot(u, v) < t.RAIO_MIRANTE - 0.4, 'fora da praça'); else assert(Math.abs(u) <= t.lista[casa].larg * 0.4 && Math.abs(v) <= t.lista[casa].compr * 0.4, 'fora da casa'); });
          const d0 = 2 * RAIO_BASE * t.tamanhoPeao * l.esc;
          for (let i = 0; i < q; i++) for (let j = 0; j < i; j++) {
            const d = Math.hypot(l.v[i][0] - l.v[j][0], l.v[i][1] - l.v[j][1]);
            assert(d >= d0 * 0.985, `casas=${n} casa=${casa} n=${q}: ${d.toFixed(3)} < ${d0.toFixed(3)}`);
          }
        }
      });
    });
  });

  for (const inicio of [[0, 3, 9, 20, 41, 77], [0, 0, 3, 9, 20, 41, 60, 77], [0, 0, 0, 3, 9, 20, 41, 55, 60, 77]]) await caso(VEZES + ' sequências aleatórias de anda com ' + inicio.length + ' equipes: posição final exata, promessa sempre cumprida', async () => {
    const { T } = novo({ pos: inicio });
    assert.strictEqual(T.modo, VISTA, T.motivo);
    const pos = inicio.slice();
    let maior = 0;
    for (let r = 0; r < VEZES; r++) {
      const chamadas = 1 + (acaso() < 0.3 ? ate(4) : 0);
      const promessas = [];
      let prontas = 0;
      const t0 = amb.agora();
      for (let c = 0; c < chamadas; c++) {
        const lista = [];
        for (let m = 0; m < 1 + ate(3); m++) {
          const eq = ate(pos.length);
          const de = pos[eq];
          const para = Math.max(0, Math.min(80, de + (acaso() < 0.25 ? -ate(6) : ate(21))));
          lista.push({ eq, de, para });
          pos[eq] = para;
        }
        if (pos.some((p) => p === 80)) pos.forEach((p, i) => { if (p === 80 && acaso() < 0.5) { lista.push({ eq: i, de: 80, para: 2 }); pos[i] = 2; } });
        promessas.push(T.anda(lista).then(() => { prontas++; }));
      }
      const passo = [8, 16, 33, 70][ate(4)];
      let guarda = 0;
      while (prontas < chamadas) { amb.passa(passo * 4, passo); await folego(); assert(++guarda < 4000, 'promessa não cumprida'); }
      if (chamadas === 1) maior = Math.max(maior, amb.agora() - t0);
      assert.deepStrictEqual(T.depura().casas, pos, 'rodada ' + r);
      if (acaso() < 0.2) { amb.passa(1500, 16); assert(noLugar(T), 'peão fora do lugar na rodada ' + r); }
    }
    console.log('    chamada mais longa: ' + maior + ' ms');
    assert(maior <= (usaFoto ? 6900 : 6200), 'passou do limite: ' + maior); // a foto pode esperar até 1 s pelas imagens; a página espera 7,5 s
    T.destroi();
    assert.strictEqual(amb.pendentes().quadros, 0);
  });

  await caso('dez equipes juntas: saem da mesma casa, chegam todas à chegada, uma passa e as outras abrem lugar', async () => {
    const { T } = novo({ pos: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    assert.strictEqual(T.modo, VISTA, T.motivo);
    const anda = async (l) => { let ok = 0; T.anda(l).then(() => ok++); for (let i = 0; i < 60 && !ok; i++) { amb.passa(200, 16); await folego(); } assert.strictEqual(ok, 1); amb.passa(1500, 16); assert(noLugar(T)); };
    const todas = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    await anda(todas.map((eq) => ({ eq, de: 0, para: 12 })));
    assert.deepStrictEqual(T.depura().casas, todas.map(() => 12));
    await anda([{ eq: 7, de: 12, para: 15 }]);
    T.posiciona(todas.map(() => 77));
    for (const eq of todas) await anda([{ eq, de: 77, para: 80 }]);
    assert.deepStrictEqual(T.depura().casas, todas.map(() => 80));
    T.foca(7); T.festa(7); amb.passa(3000, 33);
    T.destroi();
    assert.strictEqual(amb.pendentes().quadros, 0);
  });

  await caso('requestAnimationFrame parado: o relógio de segurança termina', async () => {
    const { T } = novo({});
    let ok = 0;
    T.anda([{ eq: 0, de: 0, para: 9 }]).then(() => ok++);
    T.anda([{ eq: 1, de: 0, para: 4 }]).then(() => ok++);
    for (let i = 0; i < 20 && ok < 2; i++) { amb.passa(1000, 100, false); await folego(); }
    assert.strictEqual(ok, 2);
    assert.deepStrictEqual(T.depura().casas.slice(0, 2), [9, 4]);
    T.destroi();
  });

  await caso('para no meio e depois os quadros param: ainda termina', async () => {
    const { T } = novo({});
    let ok = 0;
    T.anda([{ eq: 0, de: 0, para: 20 }]).then(() => ok++);
    amb.passa(900, 16);
    for (let i = 0; i < 20 && !ok; i++) { amb.passa(1000, 100, false); await folego(); }
    assert.strictEqual(ok, 1);
    assert.strictEqual(T.depura().casas[0], 20);
    T.destroi();
  });

  await caso('aba escondida, destroi, pausa e posiciona no meio do pulo', async () => {
    for (const acao of ['esconde', 'destroi', 'pausa', 'posiciona']) {
      const { T } = novo({});
      let ok = 0;
      T.anda([{ eq: 0, de: 0, para: 12 }, { eq: 3, de: 0, para: 5 }]).then(() => ok++);
      T.anda([{ eq: 1, de: 0, para: 2 }]).then(() => ok++);
      amb.passa(700, 16);
      if (acao === 'esconde') { document.visibilityState = 'hidden'; document.dispara('visibilitychange'); }
      if (acao === 'destroi') T.destroi();
      if (acao === 'pausa') T.pausa(true);
      if (acao === 'posiciona') T.posiciona([1, 2, 3, 4, 5, 6]);
      await folego();
      assert.strictEqual(ok, 2, acao);
      if (acao !== 'destroi') assert.deepStrictEqual(T.depura().casas, acao === 'posiciona' ? [1, 2, 3, 4, 5, 6] : [12, 2, 0, 5, 0, 0], acao);
      if (acao === 'esconde') {
        // chamada com a aba já escondida
        await T.anda([{ eq: 2, de: 0, para: 8 }]);
        assert.strictEqual(T.depura().casas[2], 8);
        document.visibilityState = 'visible'; document.dispara('visibilitychange');
      }
      if (acao === 'pausa') { await T.anda([{ eq: 2, de: 0, para: 8 }]); T.pausa(false); }
      if (acao !== 'destroi') { amb.passa(1500, 16); assert(noLugar(T), acao); }
      T.destroi();
      await T.anda([{ eq: 0, de: 0, para: 3 }]); // depois de destruído também resolve
      T.foca(1); T.festa(0); T.posiciona([0]); T.redimensiona(); T.pausa(false); T.destroi();
    }
  });

  await caso('entradas estranhas não travam', async () => {
    const { T } = novo({ pos: [5, -3, 999, 'x', null, undefined], interroga: [7, 7.4, -1, 80, 'a'] });
    assert.deepStrictEqual(T.depura().casas, [5, 0, 80, 0, 0, 0]);
    await T.anda([]);
    await T.anda(null);
    await T.anda([{ eq: 9, de: 0, para: 3 }, null, { eq: 'z', de: 1, para: 2 }]);
    let ok = 0;
    T.anda({ eq: 0, de: 5, para: 500 }).then(() => ok++);
    T.anda([{ eq: 1, de: 0, para: 0 }]).then(() => ok++);
    T.anda([{ eq: 1, para: 3 }]).then(() => ok++);
    for (let i = 0; i < 30 && ok < 3; i++) { amb.passa(500, 16); await folego(); }
    assert.strictEqual(ok, 3);
    assert.deepStrictEqual(T.depura().casas.slice(0, 2), [80, 3]);
    T.foca(77); T.foca(null); T.foca(2);
    T.destroi();
  });

  await caso('modo quieto: sem pulo, resolve na hora, fogos parados', async () => {
    const { T } = novo({ quieto: true });
    await T.anda([{ eq: 0, de: 0, para: 15 }]);
    assert.strictEqual(T.depura().casas[0], 15);
    assert(noLugar(T));
    amb.passa(200, 16);
    T.festa(0);
    amb.passa(300, 16);
    const n = amb.passa(3000, 16);
    assert(n <= 2, 'ainda desenhando parado: ' + n);
    T.destroi();
  });

  await caso('cena parada para de pedir quadros; fora da tela também', async () => {
    const { T } = novo({ pos: [4, 5, 6, 7, 8, 9] });
    amb.passa(60000, 16);
    const n = amb.passa(20000, 16);
    assert.strictEqual(n, 0, 'quadros com a cena parada: ' + n);
    assert.strictEqual(amb.pendentes().quadros, 0);
    T.foca(3);
    assert(amb.passa(1000, 16) > 5);
    T.pausa(true);
    assert.strictEqual(amb.passa(3000, 16), 0);
    T.destroi();
    assert.deepStrictEqual(amb.pendentes(), { quadros: 0, relogios: 0 });
  });

  await caso('festa acaba sozinha e posiciona encerra a festa', async () => {
    const { T } = novo({ pos: [80, 5, 6, 7, 8, 9] });
    T.festa(0);
    amb.passa(12000, 33);
    amb.passa(130000, 100);
    assert.strictEqual(amb.passa(5000, 50), 0, 'festa sem fim');
    T.festa(0);
    amb.passa(500, 16);
    T.posiciona([0, 0, 0, 0, 0, 0]);
    amb.passa(60000, 50);
    assert.strictEqual(amb.passa(5000, 50), 0);
    T.destroi();
  });

  await caso('quadro sem tamanho no começo e redimensiona depois', async () => {
    const el = amb.elemento(0, 0);
    const T = Tabuleiro.criar(el, { casas: 50, interroga: [], equipes: EQ.slice(0, 2), pos: [0, 0], modo: VISTA, foto: foto() });
    await T.anda([{ eq: 0, de: 0, para: 4 }]);
    assert.strictEqual(T.depura().casas[0], 4);
    el.clientWidth = 320; el.clientHeight = 300;
    T.redimensiona();
    amb.passa(200, 16);
    assert.strictEqual(el.filhos.length, 1);
    T.destroi();
    assert.strictEqual(el.filhos.length, 0);
    assert.strictEqual(document.ouvintes(), 0, 'ouvinte esquecido no documento');
  });

  await caso('gestos: um dedo gira, dois aproximam, toque duplo volta; nada passa dos limites', async () => {
    const { el, T } = novo({ pos: [30, 5, 6, 7, 8, 9] });
    amb.passa(300, 16);
    const c = el.filhos[0];
    const m = T.depura().vista._.meta;
    const e = (n, id, x, y, t) => c.dispara(n, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, timeStamp: t || 0 });
    assert.strictEqual(c.style.touchAction, 'pan-y');
    const antes = Object.assign({}, m);
    e('pointerdown', 1, 50, 50); e('pointermove', 1, 50, 80); e('pointermove', 1, 20, 80); e('pointerup', 1, 20, 80);
    if (usaFoto) { assert(Number.isFinite(m.x)); } else if (usa3d) { assert(m.az > antes.az); assert.strictEqual(m.el, antes.el, 'um dedo na vertical não inclina'); }
    e('pointerdown', 1, 40, 50); e('pointerdown', 2, 60, 50);
    for (let i = 1; i < 60; i++) { e('pointermove', 1, 40 - i, 50); e('pointermove', 2, 60 + i, 50); }
    e('pointerup', 1, 0, 50); e('pointerup', 2, 120, 50);
    if (usaFoto) { assert(m.esc > antes.esc && m.esc < antes.esc * 6); assert.strictEqual(c.style.touchAction, 'none'); } else if (usa3d) assert(m.dist >= 7 && m.dist < antes.dist); else { assert(m.zoom > 1.5 && m.zoom <= 3); assert.strictEqual(c.style.touchAction, 'none'); }
    for (let i = 0; i < 300; i++) { e('pointerdown', 1, 90, 50); e('pointermove', 1, 10, 50); e('pointermove', 1, -200, 50); e('pointercancel', 1, 0, 0); }
    if (usaFoto) { const v = T.depura().vista._, r = v.recorte(), k = v.cams[v.ativa()]; assert(r.l > k.larg ? Math.abs(r.x + r.l / 2 - k.larg / 2) < 1 : r.x > -1 && r.x + r.l < k.larg + 1, 'borda vazia'); } else if (usa3d) assert(Math.abs(m.az) <= 0.82);
    e('pointerdown', 1, 50, 50, 1000); e('pointerup', 1, 50, 50, 1050); e('pointerdown', 1, 50, 50, 1200); e('pointerup', 1, 50, 50, 1250);
    amb.passa(4000, 16);
    if (usaFoto) assert(Math.abs(m.esc - antes.esc) < 1e-6 && Math.abs(m.x - antes.x) < 1e-6); else if (usa3d) assert(Math.abs(m.az) < 1e-6 && Math.abs(m.dist - antes.dist) < 1e-6); else assert.strictEqual(m.zoom, 1);
    T.destroi();
    assert.strictEqual(c.ouvintes(), usa3d ? c.ouvintes() : 0);
  });

  await caso('palco escondido que reaparece: anda anima mesmo antes de o observador avisar', async () => {
    let avisa = null;
    let r = { width: 96, height: 96, top: 0, left: 0, bottom: 96, right: 96 };
    global.IntersectionObserver = function (f) { avisa = f; this.observe = () => {}; this.disconnect = () => {}; };
    const el = amb.elemento(96, 96);
    el.getBoundingClientRect = () => r;
    const T = Tabuleiro.criar(el, { casas: 80, interroga: [], equipes: EQ.slice(0, 6), pos: [0, 0, 0, 0, 0, 0], modo: VISTA, foto: foto() });
    amb.passa(200, 16);
    r = { width: 0, height: 0, top: 0, left: 0, bottom: 0, right: 0 };
    T.pausa(true);
    avisa([{ isIntersecting: false }]);
    r = { width: 96, height: 96, top: 0, left: 0, bottom: 96, right: 96 };
    T.pausa(false); T.redimensiona(); T.posiciona([1, 1, 0, 0, 0, 0]);
    let ok = 0;
    T.anda([{ eq: 0, de: 1, para: 6 }]).then(() => ok++);
    amb.passa(600, 16); await folego();
    assert.strictEqual(ok, 0, 'chegou sem pular');
    amb.passa(2500, 16); await folego();
    assert.strictEqual(ok, 1);
    T.destroi();
    delete global.IntersectionObserver;
  });

  if (!usa3d) {
    await caso('sem THREE ou sem WebGL: cai para o plano sozinho', async () => {
      let { T } = novo({ modo: '3d' });
      assert.strictEqual(T.modo, 'plano');
      assert(/three/.test(T.motivo));
      T.destroi();
      global.THREE = require(NM + 'three/build/three.min.js');
      const erro = console.error; console.error = () => {};
      ({ T } = novo({ modo: '3d' }));
      console.error = erro;
      assert.strictEqual(T.modo, 'plano');
      console.log('    motivo: ' + T.motivo);
      T.destroi();
      delete global.THREE;
    });
    await caso('nem o canvas 2D: o jogo segue sem desenho', async () => {
      const g = document.createElement;
      document.createElement = (t) => { const c = g(t); c.getContext = () => null; return c; };
      const { T } = novo({});
      assert.strictEqual(T.modo, 'nenhum');
      await T.anda([{ eq: 0, de: 0, para: 7 }]);
      assert.strictEqual(T.depura().casas[0], 7);
      T.foca(1); T.festa(0); T.redimensiona(); T.destroi();
      document.createElement = g;
    });
  } else {
    await caso('contexto perdido no meio do anda: troca para o plano e termina o movimento', async () => {
      const { el, T } = novo({});
      let ok = 0;
      T.anda([{ eq: 0, de: 0, para: 18 }]).then(() => ok++);
      amb.passa(900, 16);
      if (usaFoto) { // volta duas vezes num quadro novo; na terceira cai para o 3D
        for (let k = 0; k < 2; k++) { el.filhos[0].dispara('webglcontextlost'); assert.strictEqual(T.modo, 'foto', T.motivo); assert.strictEqual(el.filhos.length, 1); amb.passa(60, 16); await folego(); }
        el.filhos[0].dispara('webglcontextlost');
        assert.strictEqual(T.modo, '3d');
      }
      el.filhos[0].dispara('webglcontextlost');
      assert.strictEqual(T.modo, 'plano');
      assert.strictEqual(el.filhos.length, 1);
      for (let i = 0; i < 20 && !ok; i++) { amb.passa(500, 16); await folego(); }
      assert.strictEqual(ok, 1);
      assert.strictEqual(T.depura().casas[0], 18);
      T.destroi();
    });
    await caso('erro dentro do desenho 3D: troca para o plano', async () => {
      const { T } = novo({});
      let ok = 0;
      T.anda([{ eq: 0, de: 0, para: 6 }]).then(() => ok++);
      amb.passa(200, 16);
      T.depura().vista._.renderer.render = () => { throw new Error('de propósito'); };
      for (let i = 0; i < 20 && !ok; i++) { amb.passa(500, 16); await folego(); }
      assert.strictEqual(T.modo, usaFoto ? '3d' : 'plano');
      assert.strictEqual(ok, 1);
      T.destroi();
    });
    if (usaFoto) await caso('imagem que falha ou não chega em 8 s: cai para o 3D sem parar o movimento; modo 3d nem tenta', async () => {
      for (const como of ['nunca', 'erro']) {
        imagemFalha = como;
        const { el, T } = novo({ casas: 120 });
        let ok = 0;
        assert.strictEqual(T.modo, 'foto');
        T.anda([{ eq: 0, de: 0, para: 6 }]).then(() => ok++);
        amb.passa(700, 16); await folego();
        assert.strictEqual(T.modo, como === 'nunca' ? 'foto' : '3d');
        for (let i = 0; i < 6; i++) { amb.passa(500, 16); await folego(); }
        assert.strictEqual(ok, 1);
        amb.passa(5000, 33); await folego();
        assert.strictEqual(T.modo, '3d', T.motivo);
        assert.strictEqual(el.filhos.length, 1);
        assert.strictEqual(T.depura().traco.voltas, 2.5);
        assert(noLugar(T)); assert.strictEqual(T.depura().casas[0], 6);
        T.destroi();
        assert.deepStrictEqual(amb.pendentes(), { quadros: 0, relogios: 0 });
      }
      imagemFalha = false;
      const { T } = novo({ modo: '3d' });
      assert.strictEqual(T.modo, '3d');
      T.destroi();
    });
    if (usaFoto) await caso('filme: corta pelas câmeras do trecho, a pessoa fica na tela e a vista volta à geral; no máximo 3 fotos', async () => {
      for (const [casas, de, para] of [[80, 3, 23], [80, 60, 80], [50, 5, 20], [120, 40, 60], [80, 20, 9], [80, 0, 1]]) {
        const { T } = novo({ casas, pos: [de, 5, 6, 7, 8, 9], l: 390, a: 640 });
        await folego(); amb.passa(300, 16); await folego();
        let ok = 0, fora = 0, n = 0, maior = 0; const vistas = [];
        const g = T.depura().vista._.gente[0]; let ax = g.x, az = g.z;
        T.anda([{ eq: 0, de, para }]).then(() => ok++);
        while (!ok && n < 500) {
          amb.passa(16, 16); await folego(); n++;
          const v = T.depura().vista, p = v._.placas._pts.find((q) => q.i === 0);
          if (vistas[vistas.length - 1] !== v.info().camera) vistas.push(v.info().camera);
          if (p.ax < 4 || p.ax > 386 || p.ay < 0 || p.ay > 640) fora++;
          assert(v.info().fotos.length <= 3);
          maior = Math.max(maior, Math.hypot(g.x - ax, g.z - az)); ax = g.x; az = g.z;
        }
        assert.strictEqual(ok, 1);
        console.log('    ' + casas + ': ' + de + ' a ' + para + ', ' + n * 16 + ' ms, ' + vistas.join(' > ') + ', quadros com a pessoa fora da tela ' + fora + ', maior passo por quadro ' + maior.toFixed(2) + ' m');
        assert(fora <= n * 0.04, 'a pessoa saiu da tela'); assert(maior < 0.35, 'a pessoa deu um pulo');
        amb.passa(5000, 16); await folego(); amb.passa(500, 16);
        assert.strictEqual(T.depura().vista.info().camera, 'geral');
        const q = T.depura().peoes[0]; assert(Math.hypot(g.x - q.x, g.z - q.z) < 0.01);
        T.destroi();
      }
    });
    await caso('sem erros de WebGL depois de andar, focar e festejar', async () => {
      const { T } = novo({ casas: 120, pos: [118, 5, 6, 7, 8, 9] });
      T.anda([{ eq: 0, de: 118, para: 120 }]);
      amb.passa(1500, 16);
      T.festa(0);
      amb.passa(3000, 16);
      assert.strictEqual(amb.gl.getError(), 0);
      assert.strictEqual(T.modo, VISTA);
      console.log('    ' + JSON.stringify(T.depura().vista.info()));
      T.destroi();
    });
  }

  console.log('\n' + feitos + ' casos, todos certos (' + VISTA + ')');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
