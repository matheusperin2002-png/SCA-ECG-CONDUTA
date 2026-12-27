(()=>{
// o endereco que liga os celulares sem conta; a pagina do claude.ai manda para la quem vai jogar com amigos
const FORA='https://htmlpreview.github.io/?https://github.com/matheusperin2002-png/SCA-ECG-CONDUTA/blob/trunfo/animais/index.html';
const LINK=window.salaPublica?location.href.split('#')[0]:FORA;
// o endereco acompanha a partida aberta: recarregar volta para ela, e nao para uma antiga
const marca=cod=>{if(window.salaPublica)try{history.replaceState(null,'',location.href.split('#')[0]+(cod?'#'+cod:''))}catch{}};
const $=i=>document.getElementById(i);
const esc=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const CORES=['#a94a0b,#743005','#75471f,#4c2c10','#a5231c,#7c1512','#1d7a4c,#0f5232','#7b2f96,#4e1b61','#a3205f,#6f113f','#1b5fa8,#0f3f77','#0e6d78,#074a52','#5a5f66,#393d43','#666514,#434209','#4a3fa3,#2f2772','#2b6186,#173f5c'].map(x=>x.split(','));
const virgula=x=>x.toFixed(1).replace('.',',');
const cartas=n=>n===1?'1 carta':n+' cartas';
const guarda={le(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},poe(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{}}};

let J=null;                           // partida aberta: {modo,cod,n,eu,mov,ep,visto,nivel}
let nome=String(guarda.le('animais-nome')||'').slice(0,14);
let sala=null,salaPronta=false,semRede=false,quedaT=0,tocaDepoisDe=0,entrouEm=0,pares=[],relogio=0,liberado=false,telaAtual='inicio';

/* ---------- cartas ---------- */
const cor=c=>c===TRUNFO?['#191417','#000']:CORES[Math.floor(c/7)];
const estilo=c=>`--a:${cor(c)[0]};--b:${cor(c)[1]}`;
const num=(c,a)=>{const[v,u]=valor(c,a);return v+(u?` <i>${u}</i>`:'')};
// numero grande demais para a carta pequena: diminui a letra ate caber
const cabe=()=>document.querySelectorAll('.mini .v b').forEach(b=>{b.style.fontSize='';let s=parseFloat(getComputedStyle(b).fontSize);while(b.scrollWidth>b.clientWidth+1&&s>12){s-=1;b.style.fontSize=s+'px'}});
addEventListener('resize',cabe);if(document.fonts)document.fonts.ready.then(cabe);
const foto=(c,preg)=>`<div class="foto"><img src="fotos/${CARTAS[c][2]}.jpg" alt="${esc(CARTAS[c][0])}" width="680" height="538"${preg?' loading="lazy"':''}><span class="canto">${codigoCarta(c)}</span>${c===TRUNFO?'<span class="selo">TRUNFO</span>':''}</div>`;
function carta(c,{toca=false,preg=false,classe=''}={}){
  const linha=(n,a)=>toca?`<button class="at" data-a="${a}"><span>${n}</span><b>${num(c,a)}</b></button>`:`<div class="at"><span>${n}</span><b>${num(c,a)}</b></div>`;
  return `<article class="carta${c===TRUNFO?' t':''} ${classe}" style="${estilo(c)}">${foto(c,preg)}<div class="painel"><h3>${esc(CARTAS[c][0])}</h3>${ATRIBUTOS.map(linha).join('')}<div class="nf"><span>Nota geral</span><b>${virgula(notaFinal(c))}</b></div></div></article>`;
}

/* ---------- telas ---------- */
const MESA=['sala','jogo','conserta'];
function ir(t){
  telaAtual=t;clearTimeout(relogio);document.body.dataset.t=t;
  for(const x of ['inicio','solo','amigos','sala','jogo','conserta','cartas','regras','creditos'])$(x).hidden=x!==t;
  if(t==='inicio'){marca('');const s=guarda.le('animais-partida');$('continuar').hidden=!valida(s)}
  if(t==='cartas')listaCartas();
  if(t==='solo')velha('s-velha');
  if(t==='creditos'&&!$('lista-cred').childElementCount)$('lista-cred').innerHTML=CREDITOS.map((x,i)=>`<li><b>${esc(CARTAS[i]?.[0]||'Fundo')}</b>: ${x[0]?`<a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(x[0])}" target="_blank" rel="noopener">${esc(x[1])}</a>, ${esc(x[2])}`:esc(x[1])}</li>`).join('');
  if(!MESA.includes(t))anuncia();
  scrollTo(0,0);
}
function seg(id,itens,escolhido,muda){
  $(id).innerHTML=itens.map((x,i)=>`<label><input type="radio" name="${id}" value="${i}"${i===escolhido?' checked':''}><span>${x}</span></label>`).join('');
  $(id).onchange=e=>muda(+e.target.value);muda(escolhido,true);
}
const op={sn:0,sniv:1,slim:20,an:0,alim:20};
// quantas rodadas a pessoa quiser, de 1 a 80, ou ate o fim (0)
function rodadas(id,muda){
  const c=$(id),n=c.querySelector('input[type=number]'),f=c.querySelector('input[type=checkbox]'),d=$(id+'-dica');let v=20;
  const poe=(x,escreve=true)=>{v=Math.max(1,Math.min(MAXIMO,x|0||1));if(escreve)n.value=v;c.classList.toggle('livre',f.checked);n.disabled=f.checked;muda(f.checked?0:v);
    const m=Math.max(1,Math.round(v*.3));d.textContent=f.checked?'Vai até alguém ficar com todas as cartas. Pode passar de 400 rodadas.':`${m===1?'Cerca de 1 minuto':`Uns ${m} minutos`}. Vence quem tiver mais cartas.`};
  c.onclick=e=>{const b=e.target.closest('[data-d]');if(b&&!f.checked)poe(v+ +b.dataset.d)};
  n.oninput=()=>{if(n.value!=='')poe(+n.value,false)};n.onblur=()=>poe(v);n.onfocus=()=>n.select();f.onchange=()=>poe(v);poe(20);
}
seg('s-n',['1','2','3','4','5','6','7'],0,v=>op.sn=v);
seg('s-niv',['Fácil','Médio','Difícil'],1,v=>op.sniv=v);
rodadas('s-lim',v=>op.slim=v);
seg('a-n',['2','3','4','5','6','7','8'],0,v=>op.an=v);
rodadas('a-lim',v=>op.alim=v);
const sorte=()=>{const v=new Uint32Array(3);crypto.getRandomValues(v);return[...v]};

function valida(s){
  if(!s||typeof s!=='object')return null;const c=leCodigo(s.cod);
  if(!c||!/^[0-6]{0,2000}$/.test(s.mov)||!(s.eu>=0&&s.eu<c.n)||!['solo','amigos'].includes(s.modo))return null;
  const e=partida(c.codigo,s.mov),visto=Math.min(s.visto|0,e.rodadas.length);
  if(e.fim&&visto>=e.rodadas.length)return null;
  return{modo:s.modo,cod:c.codigo,n:c.n,eu:s.eu|0,mov:s.mov.slice(0,e.rodadas.length),ep:s.ep|0,visto,nivel:s.nivel|0,entrou:s.entrou===true};
}
// avisa que comecar outra apaga a que ficou no meio
function velha(id,menos){const s=valida(guarda.le('animais-partida')),v=!!s&&s.mov!==''&&s.cod!==menos;$(id).hidden=!v;if(v)$(id).textContent=`Você tem uma partida parada na rodada ${s.visto+1}. Começar outra apaga essa.`}
const salva=()=>guarda.poe('animais-partida',J);

/* ---------- ligacao entre os celulares ---------- */
// Cada um anuncia a lista de escolhas que tem. A regra de quem vale e a mesma para todos:
// 1) quem desfez por ultimo; 2) a lista mais longa, para quem volta de uma queda nao apagar rodada de ninguem;
// 3) do mesmo tamanho, o jogador de numero menor.
function anuncia(){
  if(!sala)return;
  const dentro=J&&J.modo==='amigos'&&MESA.includes(telaAtual);
  sala.presence(dentro?{j:J.cod,s:J.eu,m:J.mov,e:J.ep,nm:nome,t:!!J.tocou,p:J.visto,g:telaAtual!=='sala'}:{j:null,s:null,m:null,e:null,nm:null,t:null,p:null,g:null}).catch(()=>{});
}
function colegas(){
  if(!J||J.modo!=='amigos')return[];
  return pares.map(p=>({...p.presence,id:String(p.peer)})).filter(q=>q.j===J.cod&&Number.isInteger(q.s)&&q.s>=0&&q.s<J.n&&Number.isInteger(q.e)&&q.e>=0&&q.e<1e6&&typeof q.m==='string'&&/^[0-6]{0,2000}$/.test(q.m));
}
function sincroniza(){
  const foto=()=>J.mov+'/'+J.ep+'/'+J.visto,antes=J&&foto();if(!J||J.modo!=='amigos')return false;
  const aqui=telaAtual==='jogo',tinha=J.mov.length;
  for(const q of colegas()){
    const dif=q.m.length-J.mov.length;
    if(!(q.e>J.ep||(q.e===J.ep&&q.m!==J.mov&&(dif>0||(dif===0&&(q.s<J.eu||(q.s===J.eu&&q.m<J.mov)))))))continue;
    let igual=0;while(igual<q.m.length&&q.m[igual]===J.mov[igual])igual++;
    J.mov=q.m.slice(0,partida(J.cod,q.m).rodadas.length);J.ep=q.e;J.visto=Math.min(J.visto,igual,J.mov.length);
    // a escolha de quem esta na vez leva todos direto para o resultado dela
    if(aqui&&J.mov.length>tinha&&igual===tinha){J.visto=J.mov.length-1;escolhendo=J.cod+'/'+J.ep+'/'+J.visto}
  }
  // e quando quem escolheu passa adiante, todos passam juntos
  const jogadas=partida(J.cod,J.mov).rodadas;
  if(aqui)for(const q of colegas())if(q.e===J.ep&&q.m===J.mov&&Number.isInteger(q.p)&&q.p>J.visto&&q.p<=J.mov.length&&jogadas[q.p-1].quem===q.s)J.visto=q.p;
  if(antes===foto())return false;
  salva();anuncia();return true;
}
const ligado=()=>{try{return!!sala&&sala.connected()}catch{return false}};
const presente=j=>j===J.eu||(!semRede&&colegas().some(q=>q.s===j));
const nomes=(n=>n&&typeof n==='object'&&!Array.isArray(n)?n:{})(guarda.le('animais-nomes')); // para quem recarregar nao perder os nomes
function chamado(j){
  if(j===J.eu)return'Você';
  if(J.modo==='solo')return J.n===2?'Computador':'Computador '+j;
  const q=colegas().find(q=>q.s===j&&typeof q.nm==='string');
  const k=J.cod+j,v=q&&q.nm.trim().slice(0,14);          // guarda o nome de quem cair
  if(q&&nomes[k]!==v){delete nomes[k];nomes[k]=v;Object.keys(nomes).slice(0,-24).forEach(x=>delete nomes[x]);guarda.poe('animais-nomes',nomes)}
  return String(nomes[k]||'').slice(0,14)||'Jogador '+(j+1);
}
let vezVista='',nomesVistos='',escolhendo='',pausa={};
// com amigos e todos ligados: a escolha fica uns segundos na carta de cada um antes de abrir a comparacao
const ESPERA=Number.isFinite(window.TRUNFO_ESPERA)?window.TRUNFO_ESPERA:5000;
function espera(){
  if(J.modo!=='amigos'||J.visto!==J.mov.length-1)return false;
  const ch=J.cod+'/'+J.ep+'/'+J.visto;
  if(escolhendo===ch){escolhendo='';pausa=ESPERA>0&&!falado()?{ch,ate:Date.now()+ESPERA}:{}}
  const falta=pausa.ch===ch?pausa.ate-Date.now():0;
  if(falta<=0)return false;
  const e=antesDe(J.visto),a=+J.mov[J.visto],at=ATRIBUTOS[a],c=e.maos[J.eu][0];placar(e);
  avisa(e.vez===J.eu?`Você escolheu ${at}`:`${chamado(e.vez)} escolheu ${at}`,'A comparação já vai abrir.');
  $('mesa').className='anuncio';$('mesa').dataset.quem='';delete $('mesa').dataset.so;
  $('mesa').innerHTML=c===undefined?'<div class="caixa"><p>Suas cartas acabaram. Você acompanha a partida daqui.</p></div>':carta(c);
  $('mesa').querySelectorAll('.at')[a]?.classList.add('marcado');
  $('pe').innerHTML=`<div class="conta"><i style="animation-duration:${Math.round(falta)}ms"></i></div>`;
  relogio=setTimeout(desenha,falta+30);return true;
}
const nomesAgora=()=>J.modo==='amigos'?[...Array(J.n).keys()].map(chamado).join('|'):'';
function retratoDaVez(){
  if(J.modo!=='amigos'||J.visto<J.mov.length)return'';
  const v=antesDe(J.visto).vez;return v===J.eu?'':v+'/'+presente(v)+'/'+chamado(v);
}
function mudouSala(){
  const novo=sincroniza();
  if(telaAtual==='sala'){
    desenhaSala();
    // alguem comecou e todos ja estao na sala, cada um com seu numero: comeca para todos
    const l=colegas().map(q=>q.s).concat(J.eu);if(ligado()&&colegas().some(q=>q.g===true)&&new Set(l).size===J.n&&l.length===J.n)$('r-vai').onclick();
  }
  if(telaAtual!=='jogo')return;
  // quem esta na vez entrou, caiu ou mudou de nome: a mesa muda; o resto so mexe no placar
  if(novo||(vezVista&&vezVista!==retratoDaVez())||nomesVistos!==nomesAgora())desenha();else if(!$('b-denovo'))placar();
}
(async()=>{
  try{sala=window.salaPublica?window.salaPublica():await window.claude?.use?.('room')??null}catch{sala=null}
  salaPronta=true;
  if(sala){
    const caiu=()=>{sala=null;pares=[];mudouSala()};
    sala.onPeers(({peers})=>{pares=peers.filter(p=>!p.sameTab);pares.meu=peers.find(p=>p.sameTab)?.peer;mudouSala()},caiu);
    // a ligacao pisca de vez em quando; so conta como queda depois de 3 segundos
    sala.onConnection(on=>{clearTimeout(quedaT);if(on){semRede=false;mudouSala()}else quedaT=setTimeout(()=>{semRede=true;mudouSala()},3000)});anuncia();
  }
  mudouSala();
})();
setTimeout(()=>{salaPronta=true;mudouSala()},8000);

/* ---------- entrar e criar ---------- */
function abreSala(cod){
  const c=leCodigo(cod),s=valida(guarda.le('animais-partida'));
  J=s&&s.modo==='amigos'&&s.cod===c.codigo?s:{modo:'amigos',cod:c.codigo,n:c.n,eu:0,mov:'',ep:0,visto:0,nivel:0};
  J.tocou=!!s&&s.cod===c.codigo;telaAtual='sala';marca(J.cod);ir('sala');anuncia();sincroniza();desenhaSala();
}
function desenhaSala(){
  const c=leCodigo(J.cod),outros=colegas(),cheios=new Set(outros.map(q=>q.s));
  // dois no mesmo numero: quem escolheu na mao fica; sem escolha, so um dos dois sai, para nao ficarem trocando
  const eu=String(pares.meu||''),sai=outros.some(q=>q.s===J.eu&&(q.t===true||q.id<eu));
  if(!J.tocou&&sai){const l=[...Array(J.n).keys()].find(i=>!cheios.has(i));if(l!==undefined){J.eu=l;anuncia()}}
  const rep=cheios.has(J.eu),lotada=rep&&!J.tocou&&cheios.size===J.n;
  $('r-cod').textContent=J.cod;
  $('r-conf').textContent=`${J.n} jogadores, ${c.limite?(c.limite===1?'1 rodada':c.limite+' rodadas'):'até alguém ficar com todas'}`;
  if($('r-eu').childElementCount!==J.n||$('r-eu').dataset.c!==J.cod){
    $('r-eu').dataset.c=J.cod;
    $('r-eu').innerHTML=[...Array(J.n).keys()].map(i=>`<label><input type="radio" name="r-eu" value="${i}"><span>${i+1}</span></label>`).join('');
  }
  [...$('r-eu').children].forEach((l,i)=>{l.firstChild.checked=i===J.eu;l.classList.toggle('ocup',cheios.has(i)&&i!==J.eu)});
  $('r-dup').hidden=!rep;
  $('r-dup').textContent=lotada?`Esta partida já tem os ${J.n} jogadores. Peça para criarem outra, com mais gente.`:`Outra pessoa também está com o número ${J.eu+1}. Um dos dois precisa trocar.`;
  const on=ligado();if(sala?.publica&&navigator.share&&$('r-copia').textContent==='Copiar convite')$('r-copia').textContent='Mandar convite';$('r-lig').classList.toggle('on',on);
  $('r-lig').textContent=on?(outros.length?`Na sala com você: ${[...cheios].filter(i=>i!==J.eu).sort().map(chamado).join(', ')||'alguém com o seu número'}`:'Ligado. Esperando os outros entrarem.'):salaPronta?'Sem ligação entre os celulares':'Procurando ligação com os outros celulares…';
  $('r-exp').textContent=on?'Quem entrar aparece aqui. Quando todos estiverem, um toca em Começar e o jogo abre para todo mundo.':'Joguem falando: quem está na vez diz o atributo em voz alta, e cada um toca nele e confirma. Depois confiram a palavra que aparece: tem que ser igual em todos.';
  $('r-vai').textContent=J.entrou?'Voltar para a partida':J.mov?'Entrar na partida':rep&&!lotada?'Começar mesmo assim':'Começar';$('r-vai').disabled=lotada;
  velha('r-velha',J.cod);
}
$('r-eu').onchange=e=>{J.eu=+e.target.value;J.tocou=true;anuncia();desenhaSala()};
$('nome').value=nome;
$('nome').oninput=e=>{nome=e.target.value.slice(0,14);guarda.poe('animais-nome',nome);anuncia()};
$('r-vai').onclick=()=>{J.tocou=true;if(!J.entrou)J.visto=J.mov.length;J.entrou=true;entrouEm=Date.now();salva();ir('jogo');anuncia();desenha()};
$('r-copia').onclick=async()=>{
  if(sala?.publica&&navigator.share){try{await navigator.share({text:`Vem jogar Trunfo Animal! Código da partida: ${J.cod}`,url:`${LINK}#${J.cod}`});return}catch(e){if(e.name==='AbortError')return}}
  const t=`Vem jogar Trunfo Animal! Código da partida: ${J.cod}`+(LINK?`\n${LINK}#${J.cod}`:'');
  try{await navigator.clipboard.writeText(t);$('r-copia').textContent='Convite copiado'}catch{$('r-link').hidden=false;$('r-link').textContent=t;$('r-copia').textContent='Copie o texto abaixo'}
  setTimeout(()=>$('r-copia').textContent=sala?.publica&&navigator.share?'Mandar convite':'Copiar convite',2500);
};
$('a-cria').onclick=()=>{abreSala(criaCodigo(op.an+2,op.alim,sorte()));J.tocou=true;anuncia()};
// aceita o codigo com espacos ou o convite inteiro colado
const achaCodigo=t=>leCodigo(t)||(t.match(/\b[a-z]{6}\b/gi)||[]).reverse().map(leCodigo).find(Boolean)||null;
const entra=()=>{const c=achaCodigo($('cod').value);$('cod-erro').hidden=!!c;if(c)abreSala(c.codigo);else $('cod').focus()};
$('a-entra').onclick=entra;$('cod').onkeydown=e=>{if(e.key==='Enter')entra()};$('cod').oninput=()=>$('cod-erro').hidden=true;
function comecaSolo(n,lim,nivel){J={modo:'solo',cod:criaCodigo(n,lim,sorte()),n,eu:0,mov:'',ep:0,visto:0,nivel};salva();ir('jogo');desenha()}
$('s-vai').onclick=()=>comecaSolo(op.sn+2,op.slim,op.sniv);
$('continuar').onclick=()=>{J=valida(guarda.le('animais-partida'));if(!J)return ir('inicio');if(J.modo==='amigos')return abreSala(J.cod);ir('jogo');desenha()};
$('j-sai').onclick=()=>{ir('inicio')};

/* ---------- partida ---------- */
const antesDe=k=>partida(J.cod,J.mov.slice(0,k));
const curto=j=>{const t=chamado(j);return J.n<3?t:t.replace('Computador','PC').replace(/^Jogador (\d)$/,'Jog. $1')};
function placar(e=antesDe(J.visto)){
  const vendo=J.visto<J.mov.length;
  $('j-placar').innerHTML=e.maos.map((m,j)=>`<li class="${!vendo&&!e.fim&&e.vez===j?'vez':''}${m.length?'':' fora'}${J.modo==='amigos'&&j!==J.eu&&presente(j)?' on':''}"><span title="${esc(chamado(j))}">${esc(curto(j))}</span><b>${m.length}</b></li>`).join('');
  const q=Math.min(J.visto+1,e.limite||1e9);
  $('j-rod').textContent=(e.limite?`Rodada ${q} de ${e.limite}`:`Rodada ${q}`)+(e.monte.length?` · ${e.monte.length} na mesa`:'')+(J.modo==='amigos'?` · ${J.cod}`:'');
}
function avisa(a,b=''){$('j-aviso').innerHTML=esc(a)+(b?`<small>${esc(b)}</small>`:'')}
const DESFAZ=['b-desfaz','Desfazer a última escolha','txt'],CONSERTA=['b-cons','O placar está diferente','txt'];
function desfaz(){if(!J.mov)return;J.mov=J.mov.slice(0,-1);J.ep++;J.visto=Math.min(J.visto,J.mov.length);salva();anuncia();desenha()}
function pe(...b){$('pe').innerHTML=b.map(([id,t,c])=>`<button class="bt ${c||''}" id="${id}">${esc(t)}</button>`).join('');if($('b-desfaz'))$('b-desfaz').onclick=desfaz;if($('b-cons'))$('b-cons').onclick=abreConserto}

function desenha(){
  clearTimeout(relogio);liberado=false;vezVista=retratoDaVez();nomesVistos=nomesAgora();
  if(J.visto<J.mov.length)return espera()||revela();
  const e=antesDe(J.visto);placar(e);
  if(e.fim||(J.modo==='solo'&&!e.maos[J.eu].length))return fim(e);
  escolhe(e);
}
function escolhe(e){
  const minha=e.vez===J.eu,c=e.maos[J.eu][0],k=J.mov.length;
  const outro=!minha&&J.modo==='amigos',auto=outro&&presente(e.vez);
  const pode=minha||(outro&&(!auto||liberado)),quem=chamado(e.vez);
  const resto=e.monte.length?`Quem ganhar leva mais ${cartas(e.monte.length)} da mesa.`:'';
  if(minha)avisa('Sua vez: escolha um atributo',c===TRUNFO?'Você está com o trunfo. '+resto:resto);
  else if(J.modo==='solo')avisa(`${quem} está escolhendo…`,resto);
  else if(auto&&!liberado)avisa(`Vez de ${quem}`,'A escolha aparece aqui sozinha.');
  else avisa(`Vez de ${quem}`,sala&&semRede?`Seu celular ficou sem internet. Toque no atributo que ${quem} falar.`:sala?.publica?`${quem} está fora do ar. Esperem voltar, ou toque no atributo que ${quem} falar.`:`Toque no atributo que ${quem} falar.`);
  tocaDepoisDe=performance.now()+600;                  // toque duplo, ou a tela que avancou sozinha, nao escolhe nada
  const palpite=auto&&!liberado;
  $('mesa').className=pode?'pode':palpite?'palpite':'';$('mesa').dataset.quem=minha?'':quem;delete $('mesa').dataset.so;
  if(c===undefined)$('mesa').innerHTML=`<div class="caixa"><p>Suas cartas acabaram. Você acompanha a partida daqui.</p>${pode?ATRIBUTOS.map((n,a)=>`<button class="at" data-a="${a}"><span>${n}</span></button>`).join(''):''}</div>`;
  else $('mesa').innerHTML=carta(c,{toca:pode||palpite||(J.modo==='solo'&&!minha),classe:'chega'});
  if(outro&&Date.now()-entrouEm>8000&&!semRede&&colegas().some(q=>q.s===J.eu))avisa('Número repetido','Outro celular está com o mesmo número que você. Um dos dois precisa sair e trocar.');
  pe(...(J.modo==='amigos'&&k?[DESFAZ,...(falado()?[CONSERTA]:[])]:[]));
  // contra o computador: ele escolhe (sempre igual para a mesma rodada), mas a comparacao so abre quando a pessoa toca no atributo
  if(J.modo==='solo'&&!minha){const a=escolhaDoComputador(e.maos[e.vez][0],J.nivel,sorteador('pc'+J.cod+':'+k+':'+J.nivel));relogio=setTimeout(()=>{
    if(!J||telaAtual!=='jogo'||J.modo!=='solo'||J.mov.length!==k||J.visto!==k)return;
    const b=$('mesa').querySelector(`button[data-a="${a}"]`);if(!b)return joga(a,k);
    $('mesa').className='pc';$('mesa').dataset.so=a;b.classList.add('marcado');tocaDepoisDe=performance.now()+350;
    $('mesa').querySelectorAll('button.at').forEach(x=>{if(x!==b){x.tabIndex=-1;x.setAttribute('aria-disabled','true')}});
    avisa(`${quem} escolheu ${ATRIBUTOS[a]}`,`Toque em ${ATRIBUTOS[a]} para comparar.`+(resto?' '+resto:''));
    b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'});
  },1100)}
  // quem esta ligado mas sumiu nao trava a mesa
  if(auto&&!liberado)relogio=setTimeout(()=>{liberado=true;escolhe(e);avisa(`${quem} está demorando`,`Se ${quem} falou a escolha, toque nela aqui.`)},45000);
}
$('mesa').onclick=ev=>{
  const b=ev.target.closest('button[data-a]');if(!b||performance.now()<tocaDepoisDe)return;
  const a=+b.dataset.a,at=ATRIBUTOS[a],quem=$('mesa').dataset.quem,palpite=$('mesa').className==='palpite';
  if(J.modo==='solo'&&quem){if($('mesa').dataset.so===String(a))joga(a,J.mov.length);return}
  if(!palpite&&!falado()&&!quem)return joga(a,J.mov.length);
  $('mesa').querySelectorAll('.at').forEach(x=>x.classList.toggle('marcado',x===b));
  if(palpite)return avisa(`Vez de ${quem}`,`Você marcou ${at}. Quem decide é ${quem}.`);
  avisa(quem?`${quem} falou ${at}?`:`Você escolhe ${at}?`,quem?'Confirme só se foi isso mesmo.':'Fale em voz alta e confirme.');
  pe(['b-conf',`Confirmar ${at}`]);$('b-conf').onclick=()=>joga(a,J.mov.length);
};
// sem ligacao com todos: cada celular conta sozinho, entao pede confirmacao e mostra a palavra de conferir
const falado=()=>J.modo==='amigos'&&(sala?.publica?semRede:[...Array(J.n).keys()].some(j=>!presente(j)));
function joga(a,k){
  if(!J||telaAtual!=='jogo'||J.mov.length!==k||J.visto!==k||!(a>=0&&a<ATRIBUTOS.length)||antesDe(k).fim)return;
  escolhendo=J.cod+'/'+J.ep+'/'+k;J.mov+=a;salva();anuncia();desenha();
}
function revela(){
  const e=antesDe(J.visto),dep=partida(J.cod,J.mov.slice(0,J.visto+1)),r=dep.rodadas[J.visto];placar(e);
  const at=ATRIBUTOS[r.a],ganhou=r.leva===J.eu,quem=r.leva===null?'':chamado(r.leva),tot=r.mesa.length+r.naMesa;
  const vs=r.mesa.map(m=>m.c).sort((x,y)=>CARTAS[y][1][r.a]-CARTAS[x][1][r.a]).map(c=>escrito(c,r.a));
  const porque={trunfo:'O trunfo ganha de todas as cartas da mesa.',nota:`Deu empate em ${vs[0]}, e a nota geral decidiu.`,maior:`${vs[0]} contra ${vs[1]}.`,empate:!dep.fim?'As cartas ficam na mesa para a próxima rodada.':dep.monte.length?'Era a última rodada, então elas não ficam com ninguém.':'Só um jogador ainda tem cartas, e fica com as da mesa.'}[r.como];
  avisa(r.leva===null?'Empate total!':ganhou?`Você levou ${cartas(tot)}!`:`${quem} levou ${cartas(tot)}`,`${chamado(r.quem)} escolheu ${at}. ${porque}`);
  // com muita gente, do maior para o menor: quem levou aparece sempre primeiro
  const nm=r.mesa.length,col=nm===2?2:nm===4?2:3,ordem=nm<4?r.mesa:r.mesa.slice().sort((x,y)=>(y.j===r.leva)-(x.j===r.leva)||CARTAS[y.c][1][r.a]-CARTAS[x.c][1][r.a]||x.j-y.j);
  $('mesa').className='';
  $('mesa').innerHTML=`<div class="revela c${col}${nm>3?' muitos':''}${nm>6?' cheia':''}${r.leva===null?'':' tem'}" style="--c:${col};--w:${nm===2?460:nm===4?420:620}px">`+ordem.map(m=>`<article class="mini${m.j===r.leva?' leva':''}" style="${estilo(m.c)}"><div class="dono">${esc(chamado(m.j))}</div>${foto(m.c)}<h3>${esc(CARTAS[m.c][0])}</h3><div class="v" style="--l:${Math.max(3,valor(m.c,r.a)[0].length)}"><span>${at}</span><b>${valor(m.c,r.a)[0]}${valor(m.c,r.a)[1]?`<i>${valor(m.c,r.a)[1]}</i>`:at===ATRIBUTOS[4]?"<i class=dv>de uma vez</i>":(at===ATRIBUTOS[5]||at===ATRIBUTOS[6])?"<i class=dv>de 100</i>":""}</b></div><div class="u">Nota geral ${virgula(notaFinal(m.c))}</div></article>`).join('')+'</div>';
  cabe();
  const falta=J.mov.length-J.visto-1;tocaDepoisDe=performance.now()+300;
  pe(['b-segue','Continuar'],...(falta>1?[['b-pula',`Pular ${falta} rodadas e ir para agora`,'txt']]:J.modo==='amigos'&&!falta?[DESFAZ,...(falado()?[CONSERTA]:[])]:[]));
  if(falado())$('pe').insertAdjacentHTML('afterbegin',`<p class="senha">Todos têm que estar vendo: <b>${senhaDaMesa(J.cod,J.mov.slice(0,J.visto+1))}</b></p>`);
  $('b-segue').onclick=()=>{if(performance.now()<tocaDepoisDe)return;J.visto++;salva();anuncia();desenha();if($('jogo').getBoundingClientRect().top<0)scrollTo(0,0)};if($('b-pula'))$('b-pula').onclick=()=>{J.visto=J.mov.length;salva();anuncia();desenha()};$('b-segue').focus({preventScroll:true});
  adianta();
}
function adianta(){const e=partida(J.cod,J.mov);e.maos.forEach(m=>{if(m.length)new Image().src=`fotos/${CARTAS[m[0]][2]}.jpg`})}
function fim(e){
  const t=e.maos.map((m,j)=>({j,n:m.length})).sort((a,b)=>b.n-a.n),g=t.filter(x=>x.n===t[0].n),eu=g.some(x=>x.j===J.eu);
  $('j-rod').textContent='Fim da partida';
  if(!e.fim)avisa('Suas cartas acabaram',`${chamado(g[0].j)} venceu${J.n>2?`: estava na frente, com ${cartas(g[0].n)}`:''}.`);
  else avisa(g.length>1?(eu?'Empate no primeiro lugar!':'Empate entre os primeiros'):eu?'Você venceu!':`${chamado(g[0].j)} venceu`,(e.rodadas.length===1?'Foi 1 rodada.':`Foram ${e.rodadas.length} rodadas.`)+(e.monte.length?` ${cartas(e.monte.length)} ${e.monte.length===1?'ficou':'ficaram'} na mesa.`:''));
  $('mesa').className='';
  $('mesa').innerHTML=`<ol class="fimlista">${t.map(x=>`<li class="${x.n===t[0].n?'g':''}"><i style="width:${Math.round(x.n/CARTAS.length*100)}%"></i><span>${esc(chamado(x.j))}</span><span>${cartas(x.n)}</span></li>`).join('')}</ol>`;
  if(J.modo==='solo')guarda.poe('animais-partida',null);
  pe(['b-denovo','Jogar de novo'],...(J.modo==='amigos'?[['b-outra','Mudar a partida','txt'],DESFAZ,...(falado()?[CONSERTA]:[])]:[]),['b-ini','Voltar ao início','txt']);
  $('b-denovo').onclick=()=>J.modo==='solo'?comecaSolo(J.n,leCodigo(J.cod).limite,J.nivel):revanche();
  if($('b-outra'))$('b-outra').onclick=()=>ir('amigos');
  $('b-ini').onclick=()=>ir('inicio');
}

// o codigo da proxima sai do codigo desta: quem tocar em jogar de novo cai na mesma sala, com o mesmo numero
function revanche(){
  const r=sorteador('outra'+J.cod),eu=J.eu;abreSala(criaCodigo(J.n,leCodigo(J.cod).limite,[0,0,0].map(()=>Math.floor(r()*1e6))));
  J.eu=eu;J.tocou=true;anuncia();desenhaSala();
}

/* ---------- acertar os placares ---------- */
function abreConserto(){
  const t=mesaEmLetras(J.cod,J.mov),l=partida(J.cod,J.mov).rodadas;
  $('c-letras').textContent=t.length>60?'A partida está longa. Use o botão de copiar o link.':t.replace(/(.{4})(?=.)/g,'$1 ');$('c-letras').classList.toggle('longa',t.length>60);
  $('c-pal').textContent=senhaDaMesa(J.cod,J.mov);$('c-erro').hidden=true;$('c-cod').value='';$('c-link').hidden=true;
  $('c-lista').innerHTML=l.map(r=>`<li><span>${esc(chamado(r.quem))}</span><b>${ATRIBUTOS[r.a]}</b></li>`).reverse().join('');$('c-lista').reversed=true;
  ir('conserta');
}
function copiaMesa(letras){
  const m=letrasEmMesa(J.cod,letras);if(m===null)return false;
  J.mov=m.slice(0,partida(J.cod,m).rodadas.length);J.ep++;J.visto=J.mov.length;J.entrou=true;salva();ir('jogo');anuncia();desenha();return true;
}
$('c-vai').onclick=()=>{const t=$('c-cod').value,p=t.match(/-([a-z]{3,})\s*$/i);if(!copiaMesa(p?p[1]:t))$('c-erro').hidden=false};
$('c-volta').onclick=()=>{ir('jogo');desenha()};
$('c-copia').onclick=async()=>{const t=`${LINK}#${J.cod}-${mesaEmLetras(J.cod,J.mov)}`;try{await navigator.clipboard.writeText(t);$('c-copia').textContent='Link copiado'}catch{$('c-link').hidden=false;$('c-link').textContent=t}setTimeout(()=>$('c-copia').textContent='Copiar link desta partida',2500)};

/* ---------- todas as cartas ---------- */
const liso=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function listaCartas(){
  if(!$('grade').childElementCount)$('grade').innerHTML=CARTAS.map((_,i)=>carta(i,{preg:true})).join('');
  filtra();
}
function filtra(){const q=liso($('busca').value.trim());let n=0;[...$('grade').children].forEach((el,i)=>{const ok=liso(CARTAS[i][0]).includes(q);el.hidden=!ok;n+=ok});$('nada').hidden=n>0}
$('busca').oninput=filtra;

$('heroi').innerHTML=carta(TRUNFO);
if(!window.salaPublica){$('a-fora').hidden=false;$('a-aqui').hidden=true;$('a-abre').href=FORA}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ir]');if(b)ir(b.dataset.ir)});
function peloEndereco(){
  const p=location.hash.slice(1).split('-'),c=p[0].length===6?leCodigo(p[0]):null;if(!c)return false;
  if(!window.salaPublica&&valida(guarda.le('animais-partida'))?.cod!==c.codigo){$('a-abre').href=FORA+location.hash;$('a-abre').textContent='Entrar na partida '+c.codigo;ir('amigos');return true}
  abreSala(c.codigo);
  if(p[1]){const m=letrasEmMesa(c.codigo,p[1]);if(m!==null){J.mov=m;J.ep++;J.visto=m.length;if(J.entrou)salva();desenhaSala()}}
  return true;
}
addEventListener('hashchange',peloEndereco);
if(!peloEndereco())ir('inicio');
})();
