// Substituto simples do tabuleiro, só para testar enquanto o de verdade (src/tabuleiro.js) não existe. Segue o contrato da seção 7.
(function (raiz) {
'use strict';
raiz.Tabuleiro = {
  criar(el, o) {
    let pos = o.pos.slice();
    let morto = false;
    const desenha = () => { if (!morto) el.innerHTML = `<div class="tab-falso" style="height:100%;display:grid;place-items:center;text-align:center;padding:20px">Tabuleiro de teste<br>${pos.map((p, i) => 'peão ' + (i + 1) + ': ' + p).join('<br>')}</div>`; };
    desenha();
    const registro = raiz.__tab = raiz.__tab || [];
    registro.push(['criar', o.casas, o.equipes.length, o.modo]);
    return {
      modo: 'plano',
      posiciona(p) { pos = p.slice(); registro.push(['posiciona', p.slice()]); desenha(); },
      anda(passos) {
        registro.push(['anda', JSON.parse(JSON.stringify(passos))]);
        return new Promise(ok => setTimeout(() => { for (const p of passos) { if (pos[p.eq] !== p.de) registro.push(['erro', 'de diferente', pos.slice(), p]); pos[p.eq] = p.para; } desenha(); ok(); }, 900));
      },
      foca() {}, festa(eq) { registro.push(['festa', eq]); }, redimensiona() {}, pausa() {},
      destroi() { morto = true; el.replaceChildren(); registro.push(['destroi']); },
    };
  },
};
})(window);
