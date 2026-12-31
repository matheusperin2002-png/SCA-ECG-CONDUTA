// Regras do jogo, conforme o manual da Grok Games (regras basicas + 4 modulos avancados).
// Tudo aqui e puro: estado + acao -> estado novo. O mesmo arquivo roda no celular e nas simulacoes.
(function(raiz){
const MAXV=1e15;                 // maior palpite aceito

function sorteador(texto){
  let h=1779033703^texto.length;
  for(let i=0;i<texto.length;i++){h=Math.imul(h^texto.charCodeAt(i),3432918353);h=h<<13|h>>>19}
  h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);let a=(h^h>>>16)>>>0;
  return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
function embaralha(lista,rnd){
  const v=lista.slice();
  for(let i=v.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[v[i],v[j]]=[v[j],v[i]]}
  return v;
}

// op: {rod, pontos, dobrei, apostar, mosca}
// bar: cartas na ordem em que saem (rod da partida + rod de reserva para o "Quer apostar?")
// pts: pontos de pato de cada carta de bar, na mesma ordem
function nova({jog,op,bar,pts,ini}){
  const n=jog.length;
  if(n<2||n>10)throw new Error('jogadores');
  if(!(op.rod>=1)||bar.length<op.rod*2||pts.length!==bar.length)throw new Error('baralho');
  return {v:1,jog:jog.slice(),op:{rod:op.rod,pontos:!!op.pontos,dobrei:!!op.dobrei,apostar:!!op.apostar,mosca:!!op.mosca},
    bar:bar.slice(),pts:pts.slice(),r:0,fase:'esc',ini:ini||0,vez:ini||0,q:null,pal:[],duv:null,obr:false,res:null,extra:0,
    cartas:Array(n).fill(0),pp:Array(n).fill(0),dob:Array(n).fill(0),hist:[],mp:-1};
}
const prox=(S,i)=>(i+1)%S.jog.length;
const ultimo=S=>S.pal.length?S.pal[S.pal.length-1]:null;

// devolve '' se a acao vale, ou o motivo de nao valer
function pode(S,quem,a){
  if(!a||typeof a!=='object')return 'acao';
  if(S.fase==='fim')return 'acabou';
  if(a.t==='nx')return S.fase==='rev'?'':'fase';
  if(quem!==S.vez)return 'vez';
  switch(a.t){
    case 'e':return S.fase==='esc'&&Number.isInteger(a.x)&&a.x>=0&&a.x<6?'':'fase';
    case 'p':{
      if(S.fase!=='pal')return 'fase';
      if(!Number.isSafeInteger(a.x)||a.x<1||a.x>MAXV)return 'numero';
      const u=ultimo(S);return !u||a.x>u[1]?'':'baixo';
    }
    case 'd':return S.fase==='pal'&&S.pal.length>0&&!S.obr?'':'fase';
    case 'm':return S.op.mosca&&S.fase==='pal'&&S.pal.length>0&&!S.obr?'':'fase';
    case 'ac':case 'ap':return S.fase==='apo'?'':'fase';
    case 'mt':return S.fase==='apo2'?'':'fase';
    // so da para recuar se ainda existe numero maior para dizer
    case 'rc':return S.fase==='apo2'?(ultimo(S)[1]<MAXV?'':'teto'):'fase';
  }
  return 'acao';
}

// resp(carta,q) -> numero da resposta
function aplica(S,quem,a,resp){
  if(pode(S,quem,a))return S;
  const N={...S,v:S.v+1};
  switch(a.t){
    case 'e':N.q=a.x;N.fase='pal';N.vez=S.ini;break;
    case 'p':{
      // Dobrei!: palpite de pelo menos o dobro do anterior (o primeiro da rodada nao conta)
      const u=ultimo(S);let d=0;
      if(S.op.dobrei&&u&&a.x>=2*u[1]){d=1;N.dob=S.dob.slice();N.dob[quem]++}
      N.pal=S.pal.concat([[quem,a.x,d]]);N.obr=false;N.vez=prox(S,quem);break;
    }
    case 'd':{
      const u=ultimo(S);N.duv={de:quem,contra:u[0],n:1};
      if(S.op.apostar){N.fase='apo';N.vez=u[0]}else revela(N,resp);
      break;
    }
    case 'm':{
      // Na Mosca!: aposta que o palpite anterior e exatamente a resposta
      const u=ultimo(S),r=resp(S.bar[S.r],S.q),certo=u[1]===r;
      N.duv={de:quem,contra:u[0],n:0};
      N.res={g:u[1],r,passou:u[1]>r,perde:certo?-1:quem,de:quem,contra:u[0],n:0,p:0,ex:-1,mosca:true,certo,semDobrei:false};
      if(!certo)N.mp=quem;
      N.hist=S.hist.concat([{c:S.bar[S.r],q:S.q,g:u[1],r,perde:N.res.perde,de:quem,contra:u[0],n:0,p:0,np:S.pal.length,mosca:1}]);
      N.fase='rev';N.vez=quem;break;
    }
    case 'ac':revela(N,resp);break;
    case 'ap':N.fase='apo2';N.vez=S.duv.de;break;
    case 'mt':N.duv={...S.duv,n:2};revela(N,resp);break;
    case 'rc':N.fase='pal';N.vez=S.duv.de;N.obr=true;N.duv=null;break;
    case 'nx':{
      // errou o "Na Mosca!": leva a pilha toda e a partida acaba ali
      if(S.mp>=0||S.r+1>=S.op.rod){N.fase='fim';N.vez=-1;break}
      // a rodada seguinte comeca sempre com quem contestou
      N.r=S.r+1;N.fase='esc';N.ini=S.res.de;N.vez=N.ini;N.q=null;N.pal=[];N.duv=null;N.obr=false;N.res=null;break;
    }
  }
  return N;
}
function revela(N,resp){
  const u=N.pal[N.pal.length-1],g=u[1],r=resp(N.bar[N.r],N.q),passou=g>r;
  const perde=passou?N.duv.contra:N.duv.de,n=N.duv.n;
  let p=N.pts[N.r],ex=-1,semDobrei=false;
  if(n===2){ex=N.op.rod+N.extra;N.extra=N.extra+1;p+=N.pts[ex]}
  N.cartas=N.cartas.slice();N.cartas[perde]+=n;N.pp=N.pp.slice();N.pp[perde]+=p;
  // o Dobrei nao vale se o palpite que dobrou foi contestado e passou da resposta
  if(u[2]&&passou){N.dob=N.dob.slice();N.dob[u[0]]--;semDobrei=true}
  N.res={g,r,passou,perde,de:N.duv.de,contra:N.duv.contra,n,p,ex,mosca:false,certo:false,semDobrei};
  N.hist=N.hist.concat([{c:N.bar[N.r],q:N.q,g,r,perde,de:N.duv.de,contra:N.duv.contra,n,p,np:N.pal.length}]);
  N.fase='rev';N.vez=N.duv.de;
}

// Placar final.
// Basico: perde quem tem mais cartas; empate -> mais Pontos de Pato; empate de novo -> perdem todos os empatados.
// Modulo Pontos de Pato: perde quem soma mais pontos; empate -> mais cartas; depois todos os empatados.
// Cada Dobrei anula 1 Ponto de Pato na contagem (nunca fica negativo).
function placar(S){
  const n=S.jog.length,l=[];
  for(let i=0;i<n;i++)l.push({i,nome:S.jog[i],cartas:S.cartas[i],pp:S.pp[i],dob:S.dob[i],liq:Math.max(0,S.pp[i]-S.dob[i])});
  const k1=S.op.pontos?'liq':'cartas',k2=S.op.pontos?'cartas':'liq';
  let perdedores;
  if(S.mp>=0)perdedores=[S.mp];
  else{
    const m1=Math.max(...l.map(x=>x[k1]));let pior=l.filter(x=>x[k1]===m1);
    if(pior.length>1){const m2=Math.max(...pior.map(x=>x[k2]));pior=pior.filter(x=>x[k2]===m2)}
    perdedores=S.cartas.every(c=>c===0)?[]:pior.map(x=>x.i);
  }
  const ordem=l.slice().sort((a,b)=>(a.i===S.mp)-(b.i===S.mp)||a[k1]-b[k1]||a[k2]-b[k2]||a.i-b.i);
  return {linhas:l,ordem,perdedores,chave:k1};
}

const api={MAXV,sorteador,embaralha,nova,pode,aplica,placar,prox,ultimo};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else raiz.Motor=api;
})(typeof window!=='undefined'?window:globalThis);
