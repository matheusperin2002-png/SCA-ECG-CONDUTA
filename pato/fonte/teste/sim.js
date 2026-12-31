// Simula partidas inteiras com jogadas ao acaso e confere tudo com um juiz escrito a parte.
const M=require('../src/motor.js');
const N=+process.argv[2]||20000,SEM=process.argv[3]||'a';
const rnd=M.sorteador('sim'+SEM);const ri=n=>Math.floor(rnd()*n);
let falhas=0,rodadas=0,acoes=0,invalidas=0;const cont={};
const falha=(m,S)=>{falhas++;if(falhas<6)console.log('FALHA',m,JSON.stringify(S).slice(0,600))};
const NC=50,RESP=[];for(let c=0;c<NC;c++){RESP.push([]);for(let q=0;q<6;q++)RESP[c].push([7,12,60,206,1889,5570,43000,1e6,8.2e9,3e13][ri(10)]+ri(5))}
const resp=(c,q)=>RESP[c][q];

for(let g=0;g<N;g++){
  const n=g%9+2,rod=[1,3,5,10,15,20][ri(6)];
  const op={rod,pontos:ri(2)===1,dobrei:ri(2)===1,apostar:ri(2)===1,mosca:ri(3)===0};
  const bar=M.embaralha([...Array(NC).keys()],rnd).slice(0,rod*2),pts=bar.map(()=>1+ri(3));
  let S=M.nova({jog:[...Array(n).keys()].map(i=>'J'+i),op,bar,pts,ini:ri(n)});
  // juiz independente
  const J={cartas:Array(n).fill(0),pp:Array(n).fill(0),dob:Array(n).fill(0),extra:0,mosca:-1,rod:0};
  let passos=0,ant=null,chain=[],iniEsperado=S.ini;
  while(S.fase!=='fim'){
    if(++passos>5000){falha('travou',S);break}
    if(S.v!==passos)falha('versao',S);
    // tenta acoes invalidas: nada pode mudar
    if(ri(4)===0){
      const outro=(S.vez+1+ri(n-1))%n,ruins=[{t:'p',x:0},{t:'p',x:1.5},{t:'p',x:2e15},{t:'e',x:6},{t:'zz'},null,{t:'p',x:(M.ultimo(S)||[0,5])[1]}];
      const a=ruins[ri(ruins.length)];
      if(M.aplica(S,S.vez,a,resp)!==S&&!(a&&a.t==='p'&&S.fase==='pal'&&!M.pode(S,S.vez,a)))falha('aceitou invalida '+JSON.stringify(a),S);
      for(const t of ['e','p','d','m','ac','ap','mt','rc'])if(S.fase!=='fim'&&n>1&&outro!==S.vez&&M.aplica(S,outro,{t,x:t==='e'?0:1e14},resp)!==S)falha('fora da vez '+t,S);
      invalidas++;
    }
    let a;
    if(S.fase==='esc'){if(S.vez!==S.ini||S.ini!==iniEsperado)falha('quem comeca',S);a={t:'e',x:ri(6)};chain=[]}
    else if(S.fase==='pal'){
      const u=M.ultimo(S),r=resp(S.bar[S.r],S.q);
      const x=u?u[1]+1+(ri(3)===0?u[1]+ri(3)*u[1]:ri(1+Math.ceil(r/8))):1+ri(Math.ceil(r/2));
      const k=ri(100);
      if(u&&!S.obr&&k<28)a={t:'d'};
      else if(u&&!S.obr&&S.op.mosca&&k<34)a={t:'m'};
      else if(u&&!S.obr&&S.op.mosca&&u[1]===r&&k<70)a={t:'m'};
      else if(u&&ri(6)===0&&u[1]<r)a={t:'p',x:r};         // crava a resposta
      else a={t:'p',x:Math.min(x,M.MAXV)};
      if(a.t==='p'){if(a.x>M.MAXV||(u&&a.x<=u[1])){a={t:'d'};if(S.obr||!u){falha('sem saida',S);break}}}
      if(a.t==='p'){if(S.obr&&false)0;const d=op.dobrei&&u&&a.x>=2*u[1]?1:0;if(d)J.dob[S.vez]++;chain.push([S.vez,a.x,d])}
    }
    else if(S.fase==='apo'){if(S.vez!==S.duv.contra)falha('apo vez',S);a={t:ri(2)?'ac':'ap'}}
    else if(S.fase==='apo2'){if(S.vez!==S.duv.de)falha('apo2 vez',S);a={t:ri(2)||M.ultimo(S)[1]>=M.MAXV?'mt':'rc'};if(M.ultimo(S)[1]>=M.MAXV&&!M.pode(S,S.vez,{t:'rc'}))falha('recuo no teto',S)}
    else if(S.fase==='rev'){a={t:'nx'}}
    const quem=a.t==='nx'?ri(n):S.vez,antes=S;
    if(M.pode(S,quem,a)){falha('valida recusada '+JSON.stringify(a)+' '+M.pode(S,quem,a),S);break}
    S=M.aplica(S,quem,a,resp);acoes++;cont[a.t]=(cont[a.t]||0)+1;
    if(S===antes){falha('nao andou',S);break}
    if(antes.fase==='pal'&&a.t==='p'&&S.vez!==(quem+1)%n)falha('ordem',S);
    if(JSON.stringify(S.pal)!==JSON.stringify(chain)&&S.fase!=='esc'&&S.fase!=='fim')falha('lista de palpites',S);
    // chegou na revelacao: o juiz decide sozinho
    if(S.fase==='rev'&&antes.fase!=='rev'){
      rodadas++;J.rod++;
      const u=chain[chain.length-1],r=resp(antes.bar[antes.r],antes.q);
      if(a.t==='m'){
        if(u[1]!==r){J.mosca=quem}
        if(S.res.certo!==(u[1]===r)||!S.res.mosca)falha('mosca',S);
        iniEsperado=quem;
      }else{
        const de=antes.fase==='pal'?quem:antes.duv.de,contra=u[0],dobro=a.t==='mt';
        if(contra!==(de-1+n)%n&&!antes.obr&&false)0;
        const perde=u[1]>r?contra:de;
        J.cartas[perde]+=dobro?2:1;J.pp[perde]+=antes.pts[antes.r]+(dobro?antes.pts[op.rod+J.extra]:0);if(dobro)J.extra++;
        if(u[2]&&u[1]>r)J.dob[u[0]]--;
        if(S.res.perde!==perde||S.res.de!==de||S.res.contra!==contra||S.res.r!==r||S.res.g!==u[1])falha('revelacao',S);
        iniEsperado=de;
      }
      if(String(S.cartas)!==String(J.cartas)||String(S.pp)!==String(J.pp)||String(S.dob)!==String(J.dob))falha('contagem '+J.cartas+'|'+J.pp+'|'+J.dob,S);
      if(S.dob.some(x=>x<0))falha('dobrei negativo',S);
    }
    // quem contestou precisa ser o jogador logo depois de quem palpitou
    if(S.duv&&S.fase!=='pal'&&S.duv.de!==(S.duv.contra+1)%n)falha('contestou fora de ordem',S);
  }
  if(S.fase!=='fim')continue;
  // fim: numero de rodadas e placar
  if(J.mosca<0&&J.rod!==rod)falha('rodadas '+J.rod+'/'+rod,S);
  if(J.mosca>=0&&J.rod>rod)falha('rodadas mosca',S);
  const P=M.placar(S);let esp;
  if(J.mosca>=0)esp=[J.mosca];
  else{
    const liq=J.pp.map((p,i)=>Math.max(0,p-J.dob[i])),a=op.pontos?liq:J.cartas,b=op.pontos?J.cartas:liq;
    const m=Math.max(...a);let c=[...a.keys()].filter(i=>a[i]===m);const m2=Math.max(...c.map(i=>b[i]));c=c.filter(i=>b[i]===m2);
    esp=J.cartas.every(x=>x===0)?[]:c;
  }
  if(String(P.perdedores)!==String(esp))falha('perdedor '+P.perdedores+' x '+esp,S);
  if(P.ordem.length!==n||new Set(P.ordem.map(x=>x.i)).size!==n)falha('ordem final',S);
  if(J.mosca<0&&P.perdedores.length&&P.ordem[n-1][P.chave]!==Math.max(...P.linhas.map(x=>x[P.chave])))falha('ultimo da lista',S);
  const tot=J.cartas.reduce((x,y)=>x+y,0);if(tot!==S.hist.reduce((x,h)=>x+h.n,0))falha('total de cartas',S);
  if(JSON.stringify(S).length>9000)falha('estado grande '+JSON.stringify(S).length,S);
}
console.log(`RESULTADO partidas ${N} rodadas ${rodadas} acoes ${acoes} invalidas testadas ${invalidas} falhas ${falhas}`,JSON.stringify(cont));
process.exit(falhas?1:0);
