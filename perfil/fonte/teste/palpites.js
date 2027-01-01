// Confere a comparação do palpite digitado com as cartas: o que tem de valer, o que não pode valer.
const M = require('../src/motor.js');
const { carregaCartas } = require('./cartas.js');
const cartas = carregaCartas();
const ctx = { cartas: Object.fromEntries(cartas.map(c => [c.id, c])) };
const DOIS_DONOS = [['dg-18', 'cv-23'], ['pm-36', 'b1-di-06'], ['cm-17', 'b1-cd-05'], ['cm-12', 'b2-m3-07'], ['cv-09', 'b2-m1-03']];                       // o mesmo par aceito em build.py: "dinossauro" cabe nas duas, e a categoria separa
const falhas = [];
const falha = m => { falhas.push(m); if (falhas.length < 40) console.log('FALHA', m); };
const vale = (t, c) => M.confere(t, c, ctx);
let n = 0;
const sem = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const rnd = M.sorteador('palpites');
let tropecos = 0, aceitos = 0;
const recusados = [];
for (const c of cartas) {
  for (const f of [c.r, ...c.ac]) {
    for (const t of [f, f.toUpperCase(), sem(f), f.toLowerCase() + ' ', '  ' + f + '!', 'o ' + f, 'É ' + f, 'acho que é ' + f, f.replace(/-/g, ' ')]) { n++; if (!vale(t, c)) falha(`não vale "${t}" para ${c.r}`); }
    // tropeço numa palavra comprida: letra trocada de lugar, letra a mais, letra a menos
    const p = f.split(' ').sort((a, b) => b.length - a.length)[0];
    if (c.cat !== 'ano' && p.length >= 8 && !/\d/.test(f)) for (let k = 0; k < 3; k++) {
      const i = 2 + Math.floor(rnd() * (p.length - 4));
      const q = [p.slice(0, i) + p[i + 1] + p[i] + p.slice(i + 2), p.slice(0, i) + p[i] + p.slice(i), p.slice(0, i) + p.slice(i + 1)][k];
      tropecos++;
      if (vale(f.replace(p, q), c)) aceitos++; else recusados.push(`${f.replace(p, q)} (${c.r})`);
    }
  }
  // resposta de outra carta nunca vale nesta, a não ser que as duas aceitem o mesmo texto
  for (const o of cartas) if (o.id !== c.id) for (const f of [o.r, ...o.ac]) {
    n++;
    // duas cartas podem aceitar a mesma palavra de propósito ("branco"); isso é das cartas, não da comparação
    const nu = t => M.normaliza(t).split(' ').filter(x => !['o', 'a', 'um', 'uma', 'de', 'da', 'do'].includes(x)).join('');
    if (vale(f, c) && !DOIS_DONOS.some(d => d.includes(c.id) && d.includes(o.id)) && ![c.r, ...c.ac].some(x => nu(x) === nu(f))) falha(`"${f}", de ${o.r}, vale para ${c.r}`);
  }
  if (c.cat === 'ano') for (const d of [-1, 1, 10, 100]) { n++; if (vale(String(+c.r + d), c)) falha(`ano ${+c.r + d} vale para ${c.r}`); }
  if (c.cat === 'ano') for (const t of [`${c.r} ou ${+c.r + 1}`, c.r + '0', c.r.slice(2), 'ano']) { if (c.ac.includes(t)) continue; n++; if (vale(t, c)) falha(`"${t}" vale para ${c.r}`); }
  for (const t of ['', ' ', '!!!', 'não sei', 'o', 'a coisa', 'de']) { n++; if (vale(t, c)) falha(`"${t}" vale para ${c.r}`); }
}
// palavras de verdade parecidas com a resposta (as das dicas de todas as cartas) não podem passar por erro de digitação
const palavras = new Set();
for (const c of cartas) for (const [t] of c.d) for (const p of t.toLowerCase().split(/[^a-zà-úç]+/)) if (p.length > 3) palavras.add(p);
const enganos = [];
for (const c of cartas) for (const p of palavras) { n++; if (vale(p, c) && ![c.r, ...c.ac].some(f => M.normaliza(f).replace(/ /g, '').replace(/s$/, '') === M.normaliza(p).replace(/s$/, ''))) enganos.push(`${p} > ${c.r}`); }
if (enganos.length) console.log('palavras comuns aceitas por parecerem com a resposta:', enganos.join('; '));
// palpites escritos à mão para cada carta (id|valem|não valem), só com as cartas de verdade
const deVerdade = cartas.some(c => c.id === 'pm-26');
if (deVerdade) {
  const linhas = require('fs').readFileSync(require('path').join(__dirname, 'palpites-casos.txt'), 'utf8').trim().split('\n');
  for (const l of linhas) {
    const [id, sim, nao] = l.split('|');
    const c = ctx.cartas[id];
    if (!c) { falha('teste/palpites-casos.txt cita a carta ' + id + ', que não existe'); continue; }
    for (const t of sim.split(';')) { n++; if (!vale(t, c)) falha(`devia valer: "${t}" para ${c.r}`); }
    for (const t of nao.split(';')) { n++; if (vale(t, c)) falha(`não devia valer: "${t}" para ${c.r}`); }
  }
  { const tem = new Set(linhas.map(l => l.split('|')[0])), sem = cartas.filter(c => !tem.has(c.id)), velhas = sem.filter(c => !/^b\d-/.test(c.id)); if (velhas.length) falha('sem palpites escritos à mão: ' + velhas.map(c => c.id)); if (sem.length) console.log('AVISO sem palpites escritos à mão:', sem.length, 'cartas das levas'); }
  // o que era recusado ou aceito por engano antes do conserto de 31/12
  for (const [t, id, certo] of [
    ['@', 'dg-25', 1], ['é o @', 'dg-25', 1], ['A.B.B.A.', 'pm-19', 1], ['vaga lune', 'cv-07', 1], ['agua viba', 'cv-09', 1], ['doze ivas', 'cm-03', 1], ['os 3 reis', 'pm-22', 1],
    ['jogador ney', 'pb-26', 1], ['ilhas maurício', 'pb-13', 0], ['cristiane', 'pm-26', 0], ['cantor ronaldo', 'pm-26', 0], ['impressao digitais', 'cv-05', 1], ['michel de nostradamus', 'pm-16', 1],
    ['escorregador', 'cc-19', 0], ['brocha', 'cc-18', 0], ['bucha', 'cc-18', 0], ['vietnã', 'lm-09', 0], ['coqueiro', 'lb-15', 0], ['binóculo', 'cc-06', 0], ['tronco', 'cv-16', 0], ['pular corda', 'cm-20', 0],
    ['retrospectiva 2026', 'an-01', 0], ['antes de 1808', 'an-03', 0], ['não é 1808', 'an-03', 0], ['1808 ou 1822', 'an-03', 0], ['mais ou menos 1808', 'an-03', 1], ['anos 1991', 'an-10', 0], ['em mil oitossentos e oito', 'an-03', 1],
    ['ilha das cabras', 'lb-13', 0], ['ilha das cobrs', 'lb-13', 1], ['acho que é são joaquim', 'lb-09', 1],
  ]) { n++; if (vale(t, ctx.cartas[id]) !== !!certo) falha(`"${t}" para ${ctx.cartas[id].r} devia ${certo ? 'valer' : 'ser recusado'}`); }
}
// jeitos de dizer em volta da resposta: valem em toda carta
const voltas = [t => 'acho q é ' + t, t => 'acho que é ' + t, t => 'eu acho que é o ' + t, t => 'tem que ser ' + t, t => 'a resposta é ' + t, t => 'só pode ser ' + t, t => 'deve ser a ' + t, t => 'são ' + t, t => 'você é ' + t, t => 'já sei, é ' + t,
  t => t + ' eu acho', t => t + ' né', t => t + '???', t => 'será que é ' + t + '?', t => t + ' com certeza', t => t.replace(/[\s-]+/g, '')];
for (const c of cartas) for (const f of voltas) { n++; if (!vale(f(c.r), c)) falha(`não vale "${f(c.r)}" para ${c.r}`); }
for (const c of cartas) { n++; if (vale('não é ' + c.r, c)) falha(`vale "não é ${c.r}"`); }
// ano: todo jeito comum de escrever o certo vale, e nenhum outro ano de 1700 a 2099 passa, nem em número nem por extenso
const UNI = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const doisFim = r => r < 20 ? UNI[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UNI[r % 10] : '');
const extenso = a => [Math.floor(a / 100) === 20 ? 'dois mil' : 'mil ' + { 17: 'setecentos', 18: 'oitocentos', 19: 'novecentos' }[Math.floor(a / 100)], a % 100 ? doisFim(a % 100) : ''].filter(Boolean).join(' e ');
const temExtenso = c => c.ac.some(t => /\bmil\b/.test(t));    // as cartas falsas não trazem o ano por extenso; as de verdade têm de trazer
for (const c of cartas) if (deVerdade && c.cat === 'ano' && !temExtenso(c)) falha(`${c.id} não traz o ano por extenso`);
for (const c of cartas) if (c.cat === 'ano') for (let a = 1700; a < 2100; a++) for (const t of [String(a), 'em ' + a, 'foi em ' + a, 'o ano de ' + a, 'no ano de ' + a, a + ' né', 'acho que em ' + a, a + ' acho', extenso(a), 'em ' + extenso(a), extenso(a).replace(' e ', ' ')]) {
  if (String(a) === c.r && !/\d/.test(t) && !temExtenso(c)) continue;
  n++; if (vale(t, c) !== (String(a) === c.r)) falha(`"${t}" ${String(a) === c.r ? 'não vale' : 'vale'} para ${c.r}`);
}
// pares escritos à mão, com cartas inventadas
const inv = (r, cat = 'coisa', ac = []) => ({ id: 'x-' + r, cat, r, ac, d: [], dif: 1, v: 0 });
const base = [inv('Barata'), inv('Montanha', 'lugar'), inv('Dom Pedro II', 'pessoa'), inv('Suíça', 'lugar'), inv('Suécia', 'lugar'), inv('Áustria', 'lugar'), inv('Xícara'), inv('Homem-Aranha', 'pessoa'), inv('Apollo 11'), inv('1994', 'ano', ['mil novecentos e noventa e quatro']), inv('Os Simpsons', 'pessoa'), inv('Pão de queijo'), inv('Janela'), inv('Guarda-chuva'), inv('Beyoncé', 'pessoa'), inv('Gelo'), inv('Cabo de guerra'), inv('Bola de neve'), inv('Rio Grande do Sul', 'lugar')];
const c2 = { cartas: Object.fromEntries(base.map(c => [c.id, c])) };
const de = r => base.find(c => c.r === r);
for (const [t, r, certo] of [
  ['montanah', 'Montanha', 1], ['montana', 'Montanha', 1], ['dom pedro i', 'Dom Pedro II', 0], ['dom pedro iii', 'Dom Pedro II', 0], ['pedro ii', 'Dom Pedro II', 0], ['don pedro II', 'Dom Pedro II', 1],
  ['suica', 'Suíça', 1], ['suíssa', 'Suíça', 1], ['suecia', 'Suíça', 0], ['australia', 'Áustria', 0], ['chicara', 'Xícara', 1], ['xicra', 'Xícara', 1], ['homemaranha', 'Homem-Aranha', 1], ['o homem aranha', 'Homem-Aranha', 1],
  ['apollo 12', 'Apollo 11', 0], ['apolo 11', 'Apollo 11', 1], ['apollo', 'Apollo 11', 0], ['1.994', '1994', 1], ['foi em 1994', '1994', 1], ['ano de 1994', '1994', 1], ['94', '1994', 0], ['1949', '1994', 0], ['Mil Novecentos e Noventa e Quatro', '1994', 1],
  ['simpsons', 'Os Simpsons', 1], ['os simpson', 'Os Simpsons', 1], ['paes de queijo', 'Pão de queijo', 0], ['pao de quejo', 'Pão de queijo', 1], ['panela', 'Janela', 0], ['canela', 'Janela', 0], ['guarda chuvas', 'Guarda-chuva', 1], ['guarda-roupa', 'Guarda-chuva', 0],
  ['beyonce', 'Beyoncé', 1], ['beionce', 'Beyoncé', 1], ['belo', 'Gelo', 0], ['gela', 'Gelo', 0], ['batata', 'Gelo', 0], ['cab-ode-guerra', 'Cabo de guerra', 1], ['cabodeguera', 'Cabo de guerra', 1], ['rio grande do norte', 'Rio Grande do Sul', 0], ['mato grosso do sul', 'Rio Grande do Sul', 0], ['bola de nev', 'Bola de neve', 1],
]) { n++; if (M.confere(t, de(r), c2) !== !!certo) falha(`"${t}" para ${r} devia ${certo ? 'valer' : 'ser recusado'}`); }
console.log(`${cartas.length} cartas, ${n} comparações; tropeços de digitação aceitos ${aceitos} de ${tropecos}`);
if (recusados.length) console.log('tropeços recusados (exemplos):', recusados.slice(0, 12).join('; '));
console.log(falhas.length ? 'FALHAS ' + falhas.length : 'PALPITES OK');
process.exit(falhas.length ? 1 : 0);
