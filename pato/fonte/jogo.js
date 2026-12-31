// Telas e ligacao entre celulares. As regras ficam em motor.js; as cartas, em CARTAS.
(()=>{
const M=window.Motor,$=s=>document.querySelector(s);
const esc=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const guarda={le(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},poe(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const LETRAS='ABCDEFGHJKLMNPQRSTUVWXYZ';           // sem I nem O, que confundem
const CODIGO=/^[A-HJ-NP-Z]{4}$/;
const resp=(c,q)=>CARTAS[c].p[q].r;
const fmt=(n,ano)=>ano?String(n):Number(n).toLocaleString('pt-BR');
function extenso(n){
  for(const [v,s,p] of [[1e12,'trilhão','trilhões'],[1e9,'bilhão','bilhões'],[1e6,'milhão','milhões']])if(n>=v){
    const x=n/v,a=Math.round(x*100)/100;
    return (a===x?'':'≈ ')+a.toLocaleString('pt-BR',{maximumFractionDigits:2})+' '+(a<2?s:p);
  }
  return '';
}
const PATO=`<svg viewBox="0 0 220 180" aria-hidden="true"><ellipse cx="104" cy="166" rx="74" ry="9" fill="rgba(0,0,0,.2)"/><path d="M30 96l-18-22 34 8z" fill="#f4b400"/><ellipse cx="96" cy="116" rx="68" ry="46" fill="#ffd23f"/><circle cx="146" cy="62" r="38" fill="#ffd23f"/><path d="M134 30c2-10 10-14 16-12-4 4-4 8-2 12z" fill="#ffd23f"/><path d="M176 56c18-4 32 0 38 8-8 10-24 14-40 10z" fill="#ff7a1a"/><path d="M177 67c14 2 25 0 35-4" stroke="#c9540a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="156" cy="50" r="7" fill="#12202a"/><circle cx="158.5" cy="47.5" r="2.4" fill="#fff"/><path d="M60 112c10-22 52-22 62 2-8 22-52 24-62-2z" fill="#f4b400"/></svg>`;

/* ---------- o que este aparelho guarda ---------- */
let tela='inicio',telaAnt='inicio',modo=null,S=null,ant=null;
const uiNovo=()=>({tec:false,conf:null,menu:false,txt:'',mult:1,v:0,erro:''});
let ui=uiNovo();
let cfg=Object.assign({n:6,nomes:[],rod:10,pontos:false,dobrei:false,apostar:false,mosca:false},guarda.le('pato3-cfg')||{});
cfg.n=Math.max(2,Math.min(10,cfg.n|0||6));if(![5,10,15,20].includes(cfg.rod))cfg.rod=10;if(!Array.isArray(cfg.nomes))cfg.nomes=[];
cfg.robos=Math.max(1,Math.min(5,cfg.robos|0||3));if(![0,1,2].includes(cfg.nivel))cfg.nivel=1;
let nome=String(guarda.le('pato3-nome')||'').slice(0,12);
let meuId=guarda.le('pato3-id');
if(!/^[0-9a-f]{12}$/.test(meuId||'')){meuId=[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(16).padStart(2,'0')).join('');guarda.poe('pato3-id',meuId)}
let mudo=guarda.le('pato3-mudo')===true;
// rede
let digitando=false,travaAte=0,revEm=0;
// toques de jogo: ficam travados por um instante quando a tela muda, para um toque duplo nao acertar o botao que acabou de aparecer
const TOQUES_DE_JOGO=new Set(['q','tec-abre','tec-ok','duvida','mosca','conf-sim','conf-nao','ac','ap','mt','rc','nx','k','kb','virg','mult','rap','comeca-rede','denovo','ja']);
let sala=null,pares=[],ligado=false,P=null,souHost=false,cod='',minhaAcao=null,entrouEm=0,codDigitado='',animou=0,trava=null,ac=null;

const salvaCfg=()=>guarda.poe('pato3-cfg',cfg);
const salvaMesa=()=>guarda.poe(modo==='solo'?'pato3-solo':'pato3-mesa',S?{S,ant}:null);
const salvaRede=()=>guarda.poe('pato3-rede',cod?{cod,host:souHost,P:souHost?P:null}:null);
const base=()=>location.href.split('#')[0];
const marca=c=>{try{history.replaceState(null,'',base()+(c?'#'+c:''))}catch{}};

/* ---------- som, vibracao, tela ligada ---------- */
function som(tipo){
  if(mudo)return;
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();
    const t=ac.currentTime,toca=(f1,f2,d,q,tp,g)=>{const o=ac.createOscillator(),gn=ac.createGain();o.type=tp||'sawtooth';o.frequency.setValueAtTime(f1,t+q);o.frequency.exponentialRampToValueAtTime(f2,t+q+d);gn.gain.setValueAtTime(g||.11,t+q);gn.gain.exponentialRampToValueAtTime(.001,t+q+d);o.connect(gn);gn.connect(ac.destination);o.start(t+q);o.stop(t+q+d+.03)};
    if(tipo==='pato'){toca(640,300,.15,0);toca(580,250,.2,.18)}
    else if(tipo==='vez')toca(660,990,.12,0,'triangle',.09);
    else if(tipo==='fim'){toca(523,784,.16,0,'triangle');toca(784,1046,.24,.16,'triangle')}
  }catch{}
}
const vibra=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch{}};
async function acorda(){try{if('wakeLock' in navigator&&!trava&&tela==='jogo'&&!document.hidden){trava=await navigator.wakeLock.request('screen');trava.addEventListener('release',()=>{trava=null})}}catch{}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)acorda()});

/* ---------- baralho ---------- */
function vistas(){const v=guarda.le('pato3-vistas');return Array.isArray(v)?v.filter(k=>typeof k==='string'):[]}
function marcaVista(c,q){
  let v=vistas();const k=c+':'+q;if(v.includes(k))return;v.push(k);
  if(v.filter(x=>x.startsWith(c+':')).length>=6)v=v.filter(x=>!x.startsWith(c+':'));   // a carta inteira ja saiu: comeca de novo
  guarda.poe('pato3-vistas',v.slice(-400));
}
const jaSaiu=(c,q)=>vistas().includes(c+':'+q);
function montaBaralho(rod){
  const cont=CARTAS.map(()=>0);for(const k of vistas()){const c=+k.split(':')[0];if(c>=0&&c<cont.length)cont[c]++}
  const ordem=M.embaralha([...CARTAS.keys()],Math.random).sort((a,b)=>cont[a]-cont[b]);   // as menos vistas primeiro
  return M.embaralha(ordem.slice(0,rod),Math.random).concat(ordem.slice(ordem.length-rod).reverse());
}
function novaPartida(nomes,op){
  const rod=Math.max(1,Math.min(op.rod,Math.floor(CARTAS.length/2))),bar=montaBaralho(rod);
  return M.nova({jog:nomes,op:{...op,rod},bar,pts:bar.map(c=>CARTAS[c].pt),ini:Math.floor(Math.random()*nomes.length)});
}

/* ---------- quem pode mexer neste aparelho ---------- */
const meuIdx=()=>modo==='rede'?(P&&P.ids?P.ids.indexOf(meuId):-1):modo==='solo'?0:(S?S.vez:-1);
const fora=i=>modo==='rede'&&!!P&&P.ids[i]!==meuId&&!pares.some(p=>p.id===P.ids[i]);
// o anfitriao so joga por alguem que sumiu ha alguns segundos (recarregar a pagina nao conta como queda)
const sumiu=new Map();
function anotaSumicos(){
  if(modo!=='rede'||!P){sumiu.clear();return}
  P.ids.forEach((id,i)=>{if(fora(i)){if(!sumiu.has(id)){sumiu.set(id,Date.now());setTimeout(()=>{if(tela==='jogo')desenha()},4200)}}else sumiu.delete(id)});
}
const caiu=i=>fora(i)&&sumiu.has(P.ids[i])&&Date.now()-sumiu.get(P.ids[i])>=4000;
function possoAgir(){
  if(!S||S.fase==='fim')return false;
  if(modo==='mesa')return true;
  if(modo==='solo')return S.fase==='rev'||S.vez===0;
  if(S.fase==='rev')return S.vez===meuIdx()||souHost;
  return S.vez===meuIdx()||(souHost&&caiu(S.vez));
}
// o que muda quando a mesa anda (vale para todos os aparelhos)
function notaMudanca(antes,agora){
  if(!agora)return;
  if(agora.q!=null&&(!antes||antes.q==null||antes.r!==agora.r))marcaVista(agora.bar[agora.r],agora.q);
  if(agora.fase==='rev'&&(!antes||antes.fase!=='rev')){som('pato');vibra([60,40,120])}
  else if(agora.fase==='fim'&&(!antes||antes.fase!=='fim'))som('fim');
  else if((modo==='rede'||modo==='solo')&&agora.vez===meuIdx()&&(!antes||antes.vez!==agora.vez)){som('vez');vibra(80)}
}
function ag(a){
  if(!S)return;
  if(modo==='solo'&&a.t!=='nx'&&S.vez!==0)return;
  if(modo==='mesa'||modo==='solo'){
    const N=M.aplica(S,S.vez,a,resp);if(N===S)return;
    ant=a.t==='nx'?null:S;const a0=S;S=N;notaMudanca(a0,S);salvaMesa();
  }else if(souHost){
    const quem=a.t==='nx'||S.vez===0||caiu(S.vez)?S.vez:0,N=M.aplica(S,quem,a,resp);if(N===S)return;
    const a0=S;P={...P,S:N};S=N;notaMudanca(a0,S);salvaRede();anuncia();
  }else{
    if(minhaAcao||!P)return;
    minhaAcao={g:P.g,v:S.v,t:a.t};if(a.x!==undefined)minhaAcao.x=a.x;anuncia();
  }
  desenha();
}

/* ---------- adversarios da maquina ---------- */
const NIVEIS=['Fácil','Médio','Difícil'];
let robo=null;                 // {v, jogada, fala, id}: a jogada que a maquina vai fazer nesta versao da mesa
function paraRobo(){if(robo){clearTimeout(robo.id);robo=null}}
function robos(){
  if(modo!=='solo'||tela!=='jogo'||!S||S.vez<=0||S.fase==='rev'||S.fase==='fim'){paraRobo();return}
  if(robo&&robo.S===S)return;
  paraRobo();
  const per=S.q!=null?CARTAS[S.bar[S.r]].p[S.q]:null,jogada=window.Robo.decide(S,per?per.r:0,!!(per&&per.a),Math.random);
  // pergunta recem-aberta: da tempo de ler antes do primeiro palpite
  const espera=S.fase==='pal'&&!S.pal.length?Math.min(7000,1500+per.q.length*38):1300+Math.random()*900;
  robo={S,jogada,fala:false,id:setTimeout(passoRobo,espera)};
}
function passoRobo(){
  if(!robo||robo.S!==S||modo!=='solo'||tela!=='jogo'){paraRobo();return}
  if(ui.menu){robo.id=setTimeout(passoRobo,700);return}         // menu aberto: a maquina espera
  clearTimeout(robo.id);
  if(!robo.fala&&['d','ap','mt'].includes(robo.jogada.t)){     // primeiro grita, depois a mesa anda
    robo.fala=true;robo.id=setTimeout(passoRobo,1500);vibra(60);desenha();return;
  }
  const a0=S,N=M.aplica(S,S.vez,robo.jogada,resp);robo=null;if(N===S)return;
  S=N;notaMudanca(a0,S);salvaMesa();desenha();
}
function esperaRobo(txt){
  if(robo&&robo.S===S&&robo.fala)return `<button class="espera grito" data-a="ja">${esc(S.jog[S.vez])}: “${{d:'Nem a pato!',ap:'Quer apostar?',mt:'Eu mantenho!'}[robo.jogada.t]}”</button>`;
  return `<button class="espera" data-a="ja">${txt}<small>toque para apressar</small></button>`;
}

/* ---------- ligacao entre os celulares ---------- */
// O aparelho de quem criou a partida guarda a mesa e a anuncia inteira. Os outros so anunciam a jogada que querem fazer,
// marcada com o numero da versao da mesa: o anfitriao aplica se ainda valer e anuncia a mesa nova.
function ligaSala(){
  if(sala||!window.salaPublica)return;
  sala=window.salaPublica();if(!sala)return;
  sala.onPeers(({peers})=>{const m=new Map();for(const p of peers){const q=p.presence;if(!p.isMe&&q&&cod&&q.j===cod&&typeof q.id==='string'&&q.id!==meuId)m.set(q.id,q)}pares=[...m.values()];processa()});
  sala.onConnection(v=>{ligado=v;if(tela==='sala'||tela==='jogo')desenha()});
}
function anuncia(){
  if(!sala)return;
  if(!cod){sala.presence({j:null,id:null,nm:null,h:null,P:null,a:null});return}
  sala.presence(souHost?{j:cod,id:meuId,nm:nome,h:1,P,a:null}:{j:cod,id:meuId,nm:nome,h:null,P:null,a:minhaAcao});
}
const nomeOk=n=>typeof n==='string'&&n.trim().length>0;
function aceita(i,a){
  if(!a||a.g!==P.g||a.v!==P.S.v||typeof a.t!=='string')return false;
  if(a.t==='nx')return P.S.fase==='rev'&&i===P.S.vez;
  return !M.pode(P.S,i,{t:a.t,x:a.x});
}
function processa(){
  if(!cod||modo!=='rede')return;
  anotaSumicos();
  if(souHost){
    let mudou=false;const a0=P.S;
    if(!P.S){
      // sala de espera: entra quem esta presente, na ordem em que chegou
      const vivos=new Map(pares.filter(p=>!p.h&&nomeOk(p.nm)).map(p=>[p.id,p.nm.trim().slice(0,12)]));
      const ids=[meuId],nomes=[nome];
      for(let i=1;i<P.ids.length;i++)if(vivos.has(P.ids[i])){ids.push(P.ids[i]);nomes.push(vivos.get(P.ids[i]))}
      for(const [id,nm] of vivos)if(!ids.includes(id)&&ids.length<10){ids.push(id);nomes.push(nm)}
      const nn=semRepetir(nomes);
      if(JSON.stringify([ids,nn])!==JSON.stringify([P.ids,P.nomes])){P={...P,ids,nomes:nn};mudou=true}
    }else for(let k=0;k<40;k++){
      const p=pares.find(p=>P.ids.includes(p.id)&&aceita(P.ids.indexOf(p.id),p.a));if(!p)break;
      P={...P,S:M.aplica(P.S,P.ids.indexOf(p.id),{t:p.a.t,x:p.a.x},resp)};mudou=true;
    }
    S=P.S;
    if(mudou){notaMudanca(a0,S);salvaRede();anuncia()}
    desenha();
  }else{
    const h=pares.find(p=>p.h===1&&p.P&&typeof p.P==='object'&&p.P.cod===cod&&p.P.h===p.id&&Array.isArray(p.P.ids));
    if(h&&JSON.stringify(h.P)!==JSON.stringify(P)){
      const a0=S;P=h.P;S=P.S||null;
      if(minhaAcao&&(!S||minhaAcao.g!==P.g||minhaAcao.v!==S.v)){minhaAcao=null;anuncia()}
      tela=S?'jogo':'sala';notaMudanca(a0,S);
    }
    if(tela==='sala'||tela==='jogo')desenha();
  }
}
function sairDaRede(apaga){cod='';P=null;S=null;souHost=false;minhaAcao=null;pares=[];anuncia();if(apaga)guarda.poe('pato3-rede',null);marca('')}

/* ---------- telas ---------- */
let ultimaCena='';
function desenha(){
  robos();
  const cena=tela+'|'+(S?S.v+'.'+S.r:'');document.body.dataset.anima=cena===ultimaCena?'':'1';ultimaCena=cena;
  if(S&&ui.v!==S.v){
    ui=uiNovo();ui.v=S.v;travaAte=Date.now()+450;
    if(S.fase==='rev'){revEm=Date.now();setTimeout(()=>{if(tela==='jogo')desenha()},1550)}
  }
  document.body.dataset.t=tela;digitando=false;
  $('#app').innerHTML=({inicio:tInicio,mesa:tMesa,solo:tSolo,rede:tRede,sala:tSala,jogo:tJogo,regras:tRegras})[tela]();
  document.body.dataset.tec=digitando?'1':'';
  if(tela==='jogo'){acorda();conta()}
  if(digitando){const b=$('[data-a=tec-ok]');if(b&&b.getBoundingClientRect().bottom>innerHeight)scrollTo(0,document.documentElement.scrollHeight)}
}
const topo=(titulo,volta,extra='')=>`<header class="topo">${volta?`<button class="ic" data-a="${volta}" aria-label="Voltar">‹</button>`:''}<b>${titulo}</b>${extra}</header>`;
function tInicio(){
  const m=guarda.le('pato3-mesa'),r=guarda.le('pato3-rede'),so=guarda.le('pato3-solo');
  const temSolo=so&&so.S&&so.S.fase!=='fim'&&Array.isArray(so.S.jog);
  const temMesa=m&&m.S&&m.S.fase!=='fim'&&Array.isArray(m.S.jog);
  return `<section class="capa">${PATO}<h1>Nem a Pato <span>3</span></h1><p class="sub">Chute um número. Só não passe da resposta.</p>
  <div class="pilha">
  <button class="b prim" data-a="ir-mesa">Jogar num celular só</button>
  <button class="b" data-a="ir-rede">Cada um no seu celular</button>
  <button class="b" data-a="ir-solo">Contra a máquina</button>
  ${temMesa?`<button class="b" data-a="continuar">Continuar a partida (rodada ${m.S.r+1} de ${m.S.op.rod})</button>`:''}
  ${temSolo?`<button class="b" data-a="continuar-solo">Continuar contra a máquina (rodada ${so.S.r+1} de ${so.S.op.rod})</button>`:''}
  ${r&&CODIGO.test(r.cod||'')&&nome.trim()?`<button class="b" data-a="volta-rede">Voltar para a partida ${esc(r.cod)}</button>`:''}
  <button class="b liso" data-a="ir-regras">Como se joga</button></div>
  <p class="rodape">Edição caseira, não oficial · ${CARTAS.length} cartas e ${CARTAS.length*6} perguntas novas, conferidas em dezembro de 2026</p></section>`;
}
function opcoes(){
  const mod=(k,t,d)=>`<button class="mod" data-a="mod" data-x="${k}" aria-pressed="${!!cfg[k]}"><span class="cx">${cfg[k]?'✓':''}</span><span><b>${t}</b><span>${d}</span></span></button>`;
  return `<div class="bloco"><h2>Rodadas</h2><div class="seg">${[5,10,15,20].map(r=>`<button data-a="rod" data-x="${r}" aria-pressed="${cfg.rod===r}">${r}</button>`).join('')}</div><p class="dica">A regra oficial são 10 rodadas, uns 20 minutos.</p></div>
  <div class="bloco"><h2>Regras avançadas (opcionais)</h2>
  ${mod('pontos','Pontos de Pato','Perde quem somar mais patos das cartas, e não quem tiver mais cartas.')}
  ${mod('dobrei','Dobrei!','Palpite de pelo menos o dobro do anterior ganha um Dobrei, que anula 1 ponto de pato.')}
  ${mod('apostar','Quer apostar?','Quem foi contestado pode desafiar de volta: quem errar leva 2 cartas.')}
  ${mod('mosca','Na mosca!','Aposte que o palpite anterior é a resposta exata. Errou, perde a partida.')}</div>`;
}
function tMesa(){
  let campos='';for(let i=0;i<cfg.n;i++)campos+=`<input class="campo" data-i="n${i}" maxlength="12" placeholder="Jogador ${i+1}" value="${esc(cfg.nomes[i]||'')}" autocomplete="off" enterkeyhint="next" aria-label="Nome do jogador ${i+1}">`;
  return topo('Um celular só','ir-inicio')+`<div class="bloco"><h2>Quem joga</h2>
  <div class="passo"><button data-a="menos" aria-label="Menos um jogador"${cfg.n<=2?' disabled':''}>−</button><b>${cfg.n} jogadores</b><button data-a="mais" aria-label="Mais um jogador"${cfg.n>=10?' disabled':''}>+</button></div>
  <div class="nomes">${campos}</div><p class="dica">Escrevam os nomes na ordem em que estão sentados. A vez roda nessa ordem.</p></div>
  ${opcoes()}<button class="b prim" data-a="comeca-mesa">Começar</button>`;
}
function tSolo(){
  return topo('Contra a máquina','ir-inicio')+`<div class="bloco"><h2>Seu nome</h2><input class="campo" data-i="nome" maxlength="12" placeholder="Você" value="${esc(nome)}" autocomplete="off" aria-label="Seu nome"></div>
  <div class="bloco"><h2>Quantos adversários</h2><div class="seg">${[1,2,3,4,5].map(n=>`<button data-a="robos" data-x="${n}" aria-pressed="${cfg.robos===n}">${n}</button>`).join('')}</div><p class="dica">${esc(window.Robo.NOMES.slice(0,cfg.robos).join(', '))}</p></div>
  <div class="bloco"><h2>Dificuldade</h2><div class="seg">${NIVEIS.map((n,i)=>`<button data-a="nivel" data-x="${i}" aria-pressed="${cfg.nivel===i}">${n}</button>`).join('')}</div><p class="dica">${['Eles erram feio com frequência.','Eles têm uma boa noção dos números.','Eles chutam perto da resposta.'][cfg.nivel]} A máquina não joga sabendo a resposta: ela também chuta.</p></div>
  ${opcoes()}${cfg.mosca?'<p class="dica" style="margin:0 0 12px">O “Na mosca!” fica só para você: a máquina não usa.</p>':''}<button class="b prim" data-a="comeca-solo">Começar</button>`;
}
function novoSolo(eu,nr,nivel,op){return{...novaPartida(semRepetir([eu,...window.Robo.NOMES.slice(0,nr)]),op),nivel}}
function tRede(){
  return topo('Cada um no seu celular','ir-inicio')+`${ui.erro?`<div class="aviso">${esc(ui.erro)}</div>`:''}
  <div class="bloco"><h2>Seu nome</h2><input class="campo" data-i="nome" maxlength="12" placeholder="Só o primeiro nome" value="${esc(nome)}" autocomplete="off" aria-label="Seu nome"></div>
  <div class="bloco"><h2>Entrar numa partida</h2><div class="pilha"><input class="campo cod" data-i="cod" maxlength="4" placeholder="CÓDIGO" value="${esc(codDigitado)}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Código da partida"><button class="b prim" data-a="entra">Entrar</button></div></div>
  <div class="bloco"><h2>Ou criar uma partida</h2><p class="dica" style="margin:0 0 10px">Quem cria é o anfitrião: o celular dele precisa ficar com o jogo aberto até o fim.</p><button class="b" data-a="cria">Criar partida</button></div>${opcoes()}`;
}
const semRede=()=>modo==='rede'&&!ligado&&Date.now()-entrouEm>5000?`<div class="aviso">Sem ligação com a internet. Tentando de novo…</div>`:'';
function tSala(){
  const link=base()+'#'+cod;
  if(!P){
    const demora=Date.now()-entrouEm>9000;
    return topo('Partida '+esc(cod),'sair')+semRede()+`<div class="bloco"><h2>${demora?'Não achei essa partida':'Procurando a partida…'}</h2><p class="dica">${demora?'Confira o código com quem criou. O celular do anfitrião precisa estar com o jogo aberto.':'Só um instante.'}</p></div>`;
  }
  const eu=P.ids.indexOf(meuId),op=P.op,mods=[op.pontos&&'Pontos de Pato',op.dobrei&&'Dobrei!',op.apostar&&'Quer apostar?',op.mosca&&'Na mosca!'].filter(Boolean);
  return topo('Sala de espera','sair')+semRede()+`<div class="codigo" aria-label="Código da partida">${esc(cod)}</div>
  <div class="pilha" style="margin-bottom:12px"><button class="b pq" data-a="convida">Mandar o convite</button></div>
  <div class="bloco"><h2>Na sala (${P.ids.length})</h2><ul class="lista">${P.nomes.map((n,i)=>`<li><span>${esc(n)}</span><small>${i===0?'anfitrião':''}${i===eu?(i===0?' · você':'você'):''}</small></li>`).join('')}</ul>
  <p class="dica">${op.rod} rodadas${mods.length?' · '+mods.join(', '):' · regras básicas'}. A vez roda na ordem da lista.</p></div>
  ${souHost?`<button class="b prim" data-a="comeca-rede"${P.ids.length<2?' disabled':''}>${P.ids.length<2?'Esperando mais gente…':`Começar com ${P.ids.length} jogadores`}</button><p class="dica" style="text-align:center">Os outros abrem o convite, ou entram com o código ${esc(cod)}.</p>`
    :(eu<0?`<div class="espera">Entrando na sala…</div>`:`<div class="espera">Esperando ${esc(P.nomes[0])} começar</div>`)}`;
}

function placarHTML(){
  return `<div class="placar${S.op.pontos||S.op.dobrei?' larga':''}">${S.jog.map((nm,i)=>`<div class="chip${i===S.vez&&S.fase!=='fim'?' vez':''}${fora(i)?' fora':''}"><span>${esc(nm)}</span><b title="cartas">${S.cartas[i]}</b>${S.op.pontos||S.op.dobrei?`<i>${S.op.pontos?S.pp[i]+'🦆':''}${S.op.dobrei&&S.dob[i]?' · Dobrei '+S.dob[i]:''}</i>`:''}</div>`).join('')}</div>`;
}
function valorTec(){if(ui.txt==='')return 0;return Math.round(parseFloat(ui.txt.replace(',','.'))*ui.mult)}
function tecladoHTML(per,u,fecha){
  const v=valorTec(),min=u?u[1]:0,ok=v>=1&&v<=M.MAXV&&v>min,vazio=ui.txt==='';
  let msg=esc(per.u),erro=false;
  if(!vazio&&v>M.MAXV){msg='Número grande demais';erro=true}
  else if(!vazio&&!ok){msg=u?`Precisa ser maior que ${fmt(min,per.a)}`:'Precisa ser pelo menos 1';erro=true}
  else if(!vazio&&v>=1e6)msg=extenso(v)+' · '+esc(per.u);
  const dob=!vazio&&ok&&S.op.dobrei&&u&&v>=2*u[1];
  const k=x=>`<button data-a="k" data-x="${x}">${x}</button>`;
  return `<div class="visor"><b class="${vazio?'vazio':''}">${vazio?(u?'mais que '+fmt(min,per.a):'seu palpite'):fmt(v,per.a)}</b><small class="${erro?'erro':''}">${msg}${dob?' · vale um Dobrei!':''}</small></div>
  ${per.a?'':`<div class="rap">${[['mil',1e3],['milhão',1e6],['bilhão',1e9],['trilhão',1e12]].map(([n,m])=>`<button data-a="mult" data-x="${m}" aria-pressed="${ui.mult===m}">${n}</button>`).join('')}</div>`}
  ${u?`<div class="rap"><button data-a="rap" data-x="1">+1</button>${per.a?'<button data-a="rap" data-x="10a">+10</button>':`<button data-a="rap" data-x="2"${u[1]*2>M.MAXV?' disabled':''}>dobro</button><button data-a="rap" data-x="10"${u[1]*10>M.MAXV?' disabled':''}>×10</button>`}</div>`:''}
  <div class="tec">${[1,2,3,4,5,6,7,8,9].map(k).join('')}<button data-a="virg"${ui.mult===1||ui.txt.includes(',')?' disabled':''} aria-label="vírgula">,</button>${k(0)}<button data-a="kb" aria-label="Apagar">⌫</button></div>
  <div class="${fecha?'dupla':'pilha'}">${fecha?`<button class="b pq" data-a="tec-fecha">Voltar</button>`:''}<button class="b prim pq" data-a="tec-ok"${ok?'':' disabled'}>Confirmar palpite</button></div>`;
}
function escadaHTML(per){
  const n=S.pal.length;if(!n)return '';
  const ver=S.pal.slice(-4);
  return `<ol class="escada" aria-label="Palpites">${n>4?`<li class="mais">+ ${n-4} ${n-4===1?'palpite':'palpites'} antes</li>`:''}${ver.map((p,i)=>`<li class="${i===ver.length-1?'ult':''}"><span>${esc(S.jog[p[0]])}${p[2]?'<em>Dobrei!</em>':''}</span><b>${fmt(p[1],per.a)}${i===ver.length-1&&p[1]>=1e6?`<span class="ext">${extenso(p[1])}</span>`:''}</b></li>`).join('')}</ol>`;
}
function tJogo(){
  if(!S)return topo('Nem a Pato 3','sair')+`<div class="espera">Carregando a partida…</div>`;
  const nm=i=>esc(S.jog[i]),mesa=modo==='mesa',eu=meuIdx(),posso=possoAgir();
  const hostFora=modo==='rede'&&!souHost&&!pares.some(p=>p.h===1);
  const por=modo==='rede'&&souHost&&S.vez>0&&caiu(S.vez)&&S.fase!=='rev'?`<div class="aviso">${nm(S.vez)} está fora do ar. Você, que é o anfitrião, pode jogar por ${nm(S.vez)}.</div>`:'';
  let h=topo(S.fase==='fim'?'Fim de jogo':`Rodada ${S.r+1} de ${S.op.rod}`,'',`<small>${mesa?'':esc(cod)}</small><button class="ic" data-a="menu" aria-label="Menu">≡</button>`)
    +semRede()+(hostFora?`<div class="aviso">${esc(P.nomes[0])}, o anfitrião, está fora do ar. O jogo volta quando ${esc(P.nomes[0])} voltar.</div>`:'')
    +(modo==='rede'&&eu<0?`<div class="aviso">Esta partida começou sem você: dá para assistir. Na próxima você entra.</div>`:'')+por;
  if(S.fase==='fim')return h+fimHTML()+folha();
  h+=placarHTML();
  const c=CARTAS[S.bar[S.r]],per=S.q!=null?c.p[S.q]:null,u=M.ultimo(S),enviando=!!minhaAcao;
  const selo=`<div class="selo"><span>${c.e} ${esc(c.t)}${per?' · pergunta '+(S.q+1):''}</span>${S.op.pontos?`<span>vale ${c.pt} 🦆</span>`:''}</div>`;
  if(S.fase==='esc'){
    h+=`<div class="carta tema"><div class="selo"><span>Carta de tema</span>${S.op.pontos?`<span>vale ${c.pt} 🦆</span>`:''}</div><div class="emoji">${c.e}</div><h2>${esc(c.t)}</h2>
    <p>${posso?`${mesa?nm(S.vez)+', escolha':'Escolha'} um número de 1 a 6${modo==='solo'?'':' e leia a pergunta em voz alta'}`:`${nm(S.vez)} está escolhendo a pergunta…`}</p>
    <div class="seis${posso?'':' so'}">${[0,1,2,3,4,5].map(q=>`<button data-a="q" data-x="${q}" class="${jaSaiu(S.bar[S.r],q)?'ja':''}"${posso&&!enviando?'':' disabled'}>${q+1}</button>`).join('')}</div></div>`;
    return h+(modo==='solo'&&!posso?`<div class="acoes">${esperaRobo(nm(S.vez)+' está escolhendo…')}</div>`:'')+folha();
  }
  if(S.fase==='rev')return h+revHTML(c,per,selo,posso)+folha();
  h+=`<div class="carta perg">${selo}<h2>${esc(per.q)}</h2><p class="uni">${per.a?'A resposta é um <b>ano</b>':`Resposta em: <b>${esc(per.u)}</b>`}</p></div>`+escadaHTML(per);
  let a='';
  if(modo==='solo'&&!posso)a=esperaRobo(S.fase==='pal'&&!u?`${nm(S.vez)} dá o primeiro palpite…`:nm(S.vez)+' está pensando…');
  else if(enviando)a=`<div class="espera">Enviando sua jogada…</div>`;
  else if(S.fase==='pal'){
    if(!posso)a=`<div class="espera">Vez de ${nm(S.vez)}${u?`: mais que ${fmt(u[1],per.a)} ou “Nem a pato!”`:', que dá o primeiro palpite'}</div>`;
    else if(ui.conf){
      const m=ui.conf==='m';
      a=`<p class="fala">${m?`Apostar que ${fmt(u[1],per.a)} é a resposta exata?`:`Duvidar do palpite de ${nm(u[0])}?`}<small>${m?'Se não for, você perde a partida na hora.':`${fmt(u[1],per.a)} ${esc(per.u)}. Se não passou da resposta, a carta é ${mesa?'de '+nm(S.vez):'sua'}.`}</small></p>
      <div class="dupla"><button class="b" data-a="conf-nao">Voltar</button><button class="b ${m?'verde':'pato'}" data-a="conf-sim">${m?'Na mosca!':'Nem a pato!'}</button></div>`;
    }else if(!u||S.obr||ui.tec){
      digitando=true;
      a=`<p class="fala">${!u?`${mesa?nm(S.vez)+' dá':'Você dá'} o primeiro palpite`:S.obr?`${mesa?nm(S.vez)+' recuou e precisa':'Você recuou e precisa'} dizer um número maior`:`Palpite de ${mesa?nm(S.vez):'você'}`}<small>${!u?'Um número que você acha que não passa da resposta.':''}</small></p>`+tecladoHTML(per,u,!!u&&!S.obr);
    }else{
      a=`<p class="fala">Vez de ${mesa?nm(S.vez):'você'}<small>Diga um número maior que ${fmt(u[1],per.a)} ou duvide de ${nm(u[0])}.</small></p>
      <button class="b prim" data-a="tec-abre"${u[1]>=M.MAXV?' disabled':''}>Dar um palpite maior</button>
      <button class="b pato" data-a="duvida">Nem a pato!</button>
      ${S.op.mosca?`<button class="b verde pq" data-a="mosca">Na mosca! (é exatamente isso)</button>`:''}`;
    }
  }else if(S.fase==='apo'){
    a=posso?`<p class="fala">${nm(S.duv.de)} duvidou ${mesa?'do palpite de '+nm(S.vez):'do seu palpite'}<small>${fmt(u[1],per.a)} ${esc(per.u)}. Aceita ver a resposta ou desafia de volta?</small></p>
      <div class="dupla"><button class="b" data-a="ac">Ver a resposta</button><button class="b pato" data-a="ap">Quer apostar?</button></div>`
      :`<div class="espera">${nm(S.duv.de)} disse “Nem a pato!”. ${nm(S.vez)} decide se quer apostar…</div>`;
  }else if(S.fase==='apo2'){
    const teto=u[1]>=M.MAXV;
    a=posso?`<p class="fala">${nm(S.duv.contra)} quer apostar!<small>${mesa?nm(S.vez)+': mantendo':'Mantendo'}, quem errar leva 2 cartas. Recuando, ${mesa?'precisa':'você precisa'} dizer um número maior que ${fmt(u[1],per.a)}.</small></p>
      <div class="dupla"><button class="b" data-a="rc"${teto?' disabled':''}>Recuar</button><button class="b pato" data-a="mt">Manter</button></div>`
      :`<div class="espera">${nm(S.duv.contra)} quer apostar! ${nm(S.vez)} decide se mantém…</div>`;
  }
  return h+`<div class="acoes">${a}</div>`+folha();
}
function fonteHTML(per){
  const m=String(per.f||'').match(/^(.*?)\s*(https?:\/\/[^\s;,)]+)/);
  const nomeF=esc(m?(m[1]||m[2].replace(/^https?:\/\/(www\.)?/,'').split('/')[0]):per.f||'');
  return `<p class="fonte">Fonte: ${m?`<a href="${esc(m[2])}" target="_blank" rel="noopener noreferrer">${nomeF}</a>`:nomeF}${per.d&&per.d!=='fixo'?' · dado de '+esc(per.d):''}</p>`;
}
function revHTML(c,per,selo,posso){
  const r=S.res,nm=i=>esc(S.jog[i]),ultimaRod=S.mp>=0||S.r+1>=S.op.rod;
  const quantas=r.n===2?'2 cartas':'a carta',pts=S.op.pontos?` (${r.p} 🦆)`:'';
  let v;
  if(r.mosca)v=r.certo?`<div class="veredito ok">Na mosca!<small>${nm(r.de)} acertou em cheio: ninguém leva a carta.</small></div>`
    :`<div class="veredito">Errou a mosca!<small>${nm(r.de)} leva a pilha inteira e vira o Pato da Mesa.</small></div>`;
  else if(r.passou)v=`<div class="veredito">Passou!<small>${nm(r.de)} duvidou certo. ${nm(r.contra)} fica com ${quantas}${pts}.${r.semDobrei?' E o Dobrei desse palpite não vale.':''}</small></div>`;
  else v=`<div class="veredito ok">${r.g===r.r?'Cravou a resposta!':'Não passou!'}<small>${nm(r.de)} duvidou à toa e fica com ${quantas}${pts}.</small></div>`;
  return `<div class="carta rev">${selo}<p style="font-weight:800;margin-bottom:8px;text-align:left">${esc(per.q)}</p>
  <div class="linha"><span>Palpite de ${nm(r.contra)}</span><b>${fmt(r.g,per.a)}</b></div>
  <div class="resp"><small>Resposta</small><b id="conta" data-v="${r.r}" data-ano="${per.a?1:''}">${fmt(r.r,per.a)}</b><span>${r.r>=1e6?extenso(r.r)+' · ':''}${esc(per.u)}</span></div>
  ${v}<p class="nota">${esc(per.n)}</p>${fonteHTML(per)}</div>
  <div class="acoes">${minhaAcao?`<div class="espera">Enviando…</div>`:posso?`<button class="b prim" data-a="nx"${Date.now()-revEm<1500?' disabled':''}>${ultimaRod?'Ver o resultado':`Próxima rodada · começa ${nm(r.de)}`}</button>`:`<div class="espera">${nm(S.vez)} toca para continuar…</div>`}</div>`;
}
function fimHTML(){
  const R=M.placar(S),pd=R.perdedores,nomes=pd.map(i=>esc(S.jog[i]));
  const titulo=pd.length===0?'Ninguém levou carta!':pd.length===1?nomes[0]:nomes.slice(0,-1).join(', ')+' e '+nomes[nomes.length-1];
  const topo1=Math.max(...R.linhas.map(x=>x[R.chave])),empate=S.mp<0&&pd.length>0&&R.linhas.filter(x=>x[R.chave]===topo1).length>1;
  const col=S.op.pontos||S.op.dobrei||empate;
  return `<div class="carta fim">${PATO}<p class="quem">${pd.length===0?'Todo mundo venceu':pd.length===1?'O Pato da Mesa é':'Empate: os Patos da Mesa são'}</p><h2>${titulo}</h2>
  ${S.mp>=0?'<p class="nota">Errou o “Na mosca!” e levou a pilha inteira.</p>':pd.length?'<p class="nota">Todos os outros venceram.</p>':''}
  ${empate?`<p class="fonte">${S.op.pontos?'Empate em patos: perde quem tem mais cartas.':'Empate em cartas: perde quem tem mais pontos de pato nas cartas que levou.'}${pd.length>1?' Continuou empatado, então perdem juntos.':''}</p>`:''}
  <table class="tab"><tr><th>Jogador</th><th>Cartas</th>${col?'<th>Patos</th>':''}${S.op.dobrei?'<th>Dobrei</th>':''}</tr>
  ${R.ordem.map(x=>`<tr class="${pd.includes(x.i)?'p':''}"><td>${esc(x.nome)}</td><td>${x.cartas}</td>${col?`<td>${x.liq}</td>`:''}${S.op.dobrei?`<td>${x.dob}</td>`:''}</tr>`).join('')}</table></div>
  <div class="acoes">${modo!=='rede'||souHost?`<button class="b prim" data-a="denovo">Jogar de novo</button>`:`<div class="espera">Esperando ${esc(P.nomes[0])} começar outra partida</div>`}<button class="b" data-a="sair">Voltar ao início</button></div>`;
}
function folha(){
  if(!ui.menu)return '';
  return `<div class="veu" data-a="fecha"><div class="folha" role="dialog" aria-label="Menu"><h3>Menu</h3>
  ${modo==='mesa'&&ant&&S.fase!=='fim'?`<button class="b pq" data-a="desfaz">Desfazer a última jogada</button>`:''}
  <button class="b pq" data-a="ir-regras">Como se joga</button>
  <button class="b pq" data-a="mudo">${mudo?'Ligar o som':'Desligar o som'}</button>
  <button class="b pq" data-a="sair">${modo!=='rede'||!souHost?'Voltar ao início (a partida fica guardada)':'Voltar ao início (os outros esperam você voltar)'}</button>
  <button class="b liso" data-a="fecha">Fechar</button></div></div>`;
}
function tRegras(){
  return topo('Como se joga','volta')+`<div class="regras">
  <h2>O básico</h2><ol>
  <li>Sai uma carta de tema. Quem começa escolhe um número de 1 a 6 e lê a pergunta em voz alta. A resposta é sempre um número.</li>
  <li>Quem leu dá o primeiro palpite: um número que ele acha que <b>não passa</b> da resposta.</li>
  <li>Na ordem da mesa, cada um diz um número <b>maior</b> que o anterior, ou duvida gritando <b>“Nem a pato!”</b>. Não dá para passar a vez, e só se duvida do jogador logo antes.</li>
  <li>Duvidou? Vê-se a resposta. Se o palpite <b>passou</b>, a carta fica com quem palpitou. Se foi <b>menor ou igual</b>, fica com quem duvidou.</li>
  <li>Quem duvidou começa a rodada seguinte.</li>
  <li>Depois de 10 rodadas, quem tiver <b>mais cartas</b> é o Pato da Mesa. Todos os outros vencem. No empate, perde quem tiver mais pontos de pato nas cartas; se continuar empatado, perdem os dois.</li></ol>
  <h2>Regras avançadas</h2><ul>
  <li><b>Pontos de Pato:</b> cada carta vale de 1 a 3 patos. Perde quem somar mais patos; no empate, quem tiver mais cartas.</li>
  <li><b>Dobrei!:</b> quem diz pelo menos o dobro do palpite anterior ganha um Dobrei, que anula 1 ponto de pato na contagem. Não vale se esse palpite for contestado e tiver passado.</li>
  <li><b>Quer apostar?:</b> quem foi contestado pode desafiar de volta. Quem duvidou recua (e diz um número maior) ou mantém; mantendo, quem errar leva a carta e mais uma da pilha.</li>
  <li><b>Na mosca!:</b> em vez de palpitar ou duvidar, aposte que o palpite anterior é a resposta exata. Acertou, ninguém leva carta. Errou, você leva a pilha toda e perde a partida.</li></ul>
  <h2>Dicas de mesa</h2><ul>
  <li>Num celular só: o aparelho fica com quem está na vez, ou uma pessoa digita os palpites que a mesa fala.</li>
  <li>Contra a máquina: você joga na sua vez e os adversários jogam sozinhos. Toque no aviso deles para apressar.</li>
  <li>Números grandes: digite 8,2 e toque em “bilhão”.</li>
  <li>Errou ao digitar? No menu tem “Desfazer a última jogada”.</li></ul>
  <p class="peq">Edição caseira e não oficial, feita para jogar em família, sem fins comerciais. O Nem a Pato! é um jogo de Rodrigo Rego, publicado no Brasil pela Grok Games; as regras seguem o manual deles. As ${CARTAS.length*6} perguntas daqui são novas, com fonte, conferidas em dezembro de 2026.</p></div>`;
}
// a resposta sobe contando, uma vez por revelacao
function conta(){
  const e=$('#conta');if(!e||!S||animou===S.v*1000+S.r)return;animou=S.v*1000+S.r;
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const v=+e.dataset.v,ano=!!e.dataset.ano,t0=performance.now(),dur=900;
  const passo=t=>{const k=Math.min(1,(t-t0)/dur),x=1-Math.pow(1-k,3);if(!e.isConnected)return;e.textContent=fmt(k>=1?v:Math.round(v*x),ano);if(k<1)requestAnimationFrame(passo)};
  requestAnimationFrame(passo);
}

/* ---------- toques ---------- */
function ir(t){if(t==='regras')telaAnt=tela;tela=t;ui.menu=false;ui.erro='';desenha();scrollTo(0,0)}
// dois nomes iguais na mesa: o segundo ganha um numero
function semRepetir(v){const r=[];for(const n of v){let x=n,k=2;while(r.includes(x))x=n.slice(0,10)+' '+k++;r.push(x)}return r}
function nomesDaMesa(){const v=[];for(let i=0;i<cfg.n;i++){const n=String(cfg.nomes[i]||'').trim().slice(0,12);v.push(n||'Jogador '+(i+1))}return semRepetir(v)}
const opDaCfg=()=>({rod:cfg.rod,pontos:cfg.pontos,dobrei:cfg.dobrei,apostar:cfg.apostar,mosca:cfg.mosca});
function entraNaRede(c,host){
  modo='rede';cod=c;souHost=host;minhaAcao=null;pares=[];S=null;entrouEm=Date.now();
  if(host)P={cod,h:meuId,g:0,ids:[meuId],nomes:[nome],op:opDaCfg(),S:null};else P=null;
  ligaSala();salvaRede();marca(cod);anuncia();tela='sala';desenha();
  setTimeout(()=>{if(tela==='sala'||tela==='jogo')desenha()},5200);setTimeout(()=>{if(tela==='sala'&&!P)desenha()},9200);
}
function voltaParaRede(r){
  modo='rede';cod=r.cod;souHost=r.host===true&&!!r.P&&r.P.h===meuId;minhaAcao=null;pares=[];entrouEm=Date.now();
  P=souHost?r.P:null;S=P?P.S:null;ligaSala();marca(cod);anuncia();tela=S?'jogo':'sala';desenha();
  setTimeout(()=>{if(tela==='sala'||tela==='jogo')desenha()},5200);setTimeout(()=>{if(tela==='sala'&&!P)desenha()},9200);
}
document.addEventListener('click',e=>{
  if(!mudo&&!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch{}}
  const b=e.target.closest('[data-a]');if(!b||b.disabled)return;
  const a=b.dataset.a,x=b.dataset.x,u=S?M.ultimo(S):null;
  if(TOQUES_DE_JOGO.has(a)&&Date.now()<travaAte)return;
  if(a==='nx'&&Date.now()-revEm<1500)return;
  switch(a){
    case 'ir-inicio':ir('inicio');break;
    case 'ir-mesa':ir('mesa');break;
    case 'ir-rede':ir('rede');break;
    case 'ir-solo':ir('solo');break;
    case 'robos':cfg.robos=+x;salvaCfg();desenha();break;
    case 'nivel':cfg.nivel=+x;salvaCfg();desenha();break;
    case 'comeca-solo':modo='solo';S=novoSolo(nome.trim().slice(0,12)||'Você',cfg.robos,cfg.nivel,opDaCfg());ant=null;ui=uiNovo();salvaMesa();ir('jogo');break;
    case 'continuar-solo':{const m=guarda.le('pato3-solo');if(m&&m.S){modo='solo';S=m.S;ant=null;ui=uiNovo();ir('jogo')}break}
    case 'ja':if(modo==='solo')passoRobo();break;
    case 'ir-regras':ir('regras');break;
    case 'volta':ir(telaAnt==='regras'?'inicio':telaAnt);break;
    case 'menos':cfg.n=Math.max(2,cfg.n-1);salvaCfg();desenha();break;
    case 'mais':cfg.n=Math.min(10,cfg.n+1);salvaCfg();desenha();break;
    case 'rod':cfg.rod=+x;salvaCfg();desenha();break;
    case 'mod':cfg[x]=!cfg[x];salvaCfg();desenha();break;
    case 'comeca-mesa':modo='mesa';S=novaPartida(nomesDaMesa(),opDaCfg());ant=null;ui=uiNovo();salvaMesa();ir('jogo');break;
    case 'continuar':{const m=guarda.le('pato3-mesa');if(m&&m.S){modo='mesa';S=m.S;ant=m.ant||null;ui=uiNovo();ir('jogo')}break}
    case 'volta-rede':{const r=guarda.le('pato3-rede');if(r&&CODIGO.test(r.cod||''))voltaParaRede(r);break}
    case 'cria':case 'entra':{
      nome=nome.trim().slice(0,12);
      if(!nome){ui.erro='Escreva seu nome primeiro.';desenha();scrollTo(0,0);break}
      if(!window.salaPublica||!window.mqtt){ui.erro='Este endereço não deixa ligar os celulares. Abra o jogo pelo link do convite.';desenha();scrollTo(0,0);break}
      if(a==='cria'){const s=crypto.getRandomValues(new Uint8Array(4));entraNaRede([...s].map(v=>LETRAS[v%24]).join(''),true)}
      else{const c=codDigitado.toUpperCase().replace(/[^A-Z]/g,'');if(!CODIGO.test(c)){ui.erro=/[IO]/.test(c)?'Confira o código: ele nunca tem as letras I e O.':'O código tem 4 letras.';desenha();scrollTo(0,0);break}entraNaRede(c,false)}
      break;
    }
    case 'convida':{
      const link=base()+'#'+cod,texto=`Vem jogar Nem a Pato 3! Código ${cod}`;
      if(navigator.share)navigator.share({title:'Nem a Pato 3',text:texto,url:link}).catch(()=>{});
      else if(navigator.clipboard)navigator.clipboard.writeText(texto+' '+link).then(()=>{b.textContent='Convite copiado'}).catch(()=>{});
      break;
    }
    case 'comeca-rede':if(souHost&&P&&!P.S&&P.ids.length>=2){P={...P,g:P.g+1,S:novaPartida(P.nomes,P.op)};S=P.S;ui=uiNovo();notaMudanca(null,S);salvaRede();anuncia();ir('jogo')}break;
    case 'q':ag({t:'e',x:+x});break;
    case 'tec-abre':ui.tec=true;ui.txt='';ui.mult=1;travaAte=Date.now()+300;desenha();break;
    case 'tec-fecha':ui.tec=false;ui.txt='';ui.mult=1;desenha();break;
    case 'k':{if(ui.txt.replace(',','').length>=15||(ui.txt.includes(',')&&ui.txt.split(',')[1].length>=3))break;ui.txt=ui.txt==='0'?x:ui.txt+x;desenha();break}
    case 'kb':ui.txt=ui.txt.slice(0,-1);desenha();break;
    case 'virg':if(ui.mult>1&&!ui.txt.includes(',')){ui.txt=(ui.txt===''?'0':ui.txt)+',';desenha()}break;
    case 'mult':{const m=+x;ui.mult=ui.mult===m?1:m;if(ui.mult===1)ui.txt=ui.txt.split(',')[0];desenha();break}
    case 'rap':if(u){const v=x==='1'?u[1]+1:x==='10a'?u[1]+10:u[1]*(+x);if(v<=M.MAXV){ui.txt=String(v);ui.mult=1;desenha()}}break;
    case 'tec-ok':{const v=valorTec();if(v>=1&&v<=M.MAXV&&(!u||v>u[1]))ag({t:'p',x:v});break}
    case 'duvida':ui.conf='d';travaAte=Date.now()+350;desenha();break;
    case 'mosca':ui.conf='m';travaAte=Date.now()+350;desenha();break;
    case 'conf-nao':ui.conf=null;desenha();break;
    case 'conf-sim':ag({t:ui.conf==='m'?'m':'d'});break;
    case 'ac':case 'ap':case 'mt':case 'rc':ag({t:a});break;
    case 'nx':ag({t:'nx'});scrollTo(0,0);break;
    case 'menu':ui.menu=true;desenha();break;
    case 'fecha':if(e.target===b||b.tagName==='BUTTON'){ui.menu=false;desenha()}break;
    case 'mudo':mudo=!mudo;guarda.poe('pato3-mudo',mudo);desenha();break;
    case 'desfaz':if(modo==='mesa'&&ant){S=ant;ant=null;ui=uiNovo();salvaMesa();desenha()}break;
    case 'denovo':
      if(modo==='mesa'){S=novaPartida(S.jog,S.op);ant=null;ui=uiNovo();salvaMesa();ir('jogo')}
      else if(modo==='solo'){S=novoSolo(S.jog[0],S.jog.length-1,S.nivel,S.op);ant=null;ui=uiNovo();salvaMesa();ir('jogo')}
      else if(souHost){P={...P,S:null};S=null;salvaRede();anuncia();ir('sala');processa()}
      break;
    case 'sair':
      if(modo==='rede')sairDaRede(!S||S.fase==='fim');else if(S&&S.fase==='fim'){S=null;ant=null;salvaMesa()}
      modo=null;S=null;ant=null;ir('inicio');break;
  }
});
document.addEventListener('input',e=>{
  const i=e.target.dataset&&e.target.dataset.i;if(!i)return;
  if(i==='nome'){nome=e.target.value.slice(0,12);guarda.poe('pato3-nome',nome)}
  else if(i==='cod'){codDigitado=e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);if(e.target.value!==codDigitado)e.target.value=codDigitado}
  else if(i[0]==='n'){cfg.nomes[+i.slice(1)]=e.target.value.slice(0,12);salvaCfg()}
});

/* ---------- abrir ---------- */
(function abre(){
  const h=decodeURIComponent(location.hash.slice(1)).toUpperCase(),r=guarda.le('pato3-rede');
  if(CODIGO.test(h)){
    if(r&&r.cod===h&&nome.trim()){voltaParaRede(r);return}
    codDigitado=h;tela='rede';
  }
  desenha();
})();
// link de convite aberto com o jogo ja aberto na mesma aba
addEventListener('hashchange',()=>{const h=decodeURIComponent(location.hash.slice(1)).toUpperCase();if(CODIGO.test(h)&&(tela==='inicio'||tela==='rede')&&h!==cod){codDigitado=h;ir('rede')}});
window.PATO={estado:()=>S,sala:()=>P,pares:()=>pares};
})();
