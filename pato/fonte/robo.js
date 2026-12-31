// Adversarios da maquina. Nenhum deles joga sabendo a resposta: cada um recebe um "chute mental" borrado em torno dela
// (mais borrado no facil, menos no dificil), sorteado uma vez por pergunta, e decide so com esse chute e os palpites da mesa.
(function(raiz){
const M=typeof module!=='undefined'&&module.exports?require('./motor.js'):raiz.Motor;
const NIVEL=[{s:1.25,ano:90,erro:.16},{s:.7,ano:40,erro:.07},{s:.36,ano:16,erro:.02}];
const normal=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
const phi=z=>1/(1+Math.exp(-1.702*z));               // chance acumulada (aproximada)
// o que o robo i acha da pergunta aberta; igual se a pagina for recarregada
function palpiteMental(S,i,r,ano){
  const N=NIVEL[S.nivel]||NIVEL[1],rnd=M.sorteador('robo'+S.bar.join('.')+'|'+S.r+'|'+S.q+'|'+i),z=Math.max(-2.2,Math.min(2.2,normal(rnd)));
  return ano?{ano,m:Math.min(2026,r+z*N.ano),s:N.ano}:{ano,m:Math.log(r)+z*N.s,s:N.s};
}
const acumulada=(C,g)=>phi(((C.ano?g:Math.log(g))-C.m)/C.s);   // chance de g ter passado, na cabeca do robo
function redondo(x){                                   // gente fala numero redondo
  if(x<20)return Math.round(x);
  const p=Math.pow(10,Math.floor(Math.log10(x))-1);return Math.round(x/p)*p;
}
const acima=g=>{if(g<20)return g+1;const p=Math.pow(10,Math.floor(Math.log10(g))-1);return(Math.floor(g/p+1e-9)+1)*p};   // proximo numero redondo
// devolve a jogada do robo que esta na vez. rnd: sorteio do momento
function decide(S,r,ano,rnd){
  const N=NIVEL[S.nivel]||NIVEL[1],i=S.vez;
  if(S.fase==='esc')return{t:'e',x:Math.floor(rnd()*6)};
  const C=palpiteMental(S,i,r,ano),u=M.ultimo(S),g=u?u[1]:0,p=u?acumulada(C,g):0;
  if(S.fase==='apo')return{t:p<.3?'ap':'ac'};
  if(S.fase==='apo2')return{t:p>.5||g>=M.MAXV?'mt':'rc'};
  if(u&&!S.obr){
    if(g>=M.MAXV)return{t:'d'};
    const corte=.6+(rnd()-.5)*.16;
    if(rnd()<N.erro?rnd()<.5:p>corte)return{t:'d'};
  }
  let x;
  if(C.ano){
    x=u?g+1+Math.floor(rnd()*Math.max(1,Math.min(40,(C.m-g)*.5))):Math.round((C.m-C.s*(.8+rnd()*1.4))/10)*10;
  }else{
    const alvo=C.m-C.s*(.35+rnd()*.5);                // ate onde ele sobe com calma
    if(!u)x=redondo(Math.exp(C.m-C.s*(.9+rnd()*1.3)));
    else{
      const lg=Math.log(g);
      x=lg<alvo?redondo(Math.exp(lg+(alvo-lg)*(.15+rnd()*.5))):redondo(g*(1.03+rnd()*.12));
      if(S.op.dobrei&&2*g>x&&2*g<=M.MAXV&&acumulada(C,2*g)<.4)x=2*g;
    }
  }
  return{t:'p',x:Math.min(M.MAXV,u&&x<=g?Math.max(g+1,C.ano?g+1:acima(g)):Math.max(1,Math.round(x)||1))};
}
const api={decide,palpiteMental,acumulada,NOMES:['Marreco','Ganso','Cisne','Pinguim','Coruja']};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else raiz.Robo=api;
})(typeof window!=='undefined'?window:globalThis);
