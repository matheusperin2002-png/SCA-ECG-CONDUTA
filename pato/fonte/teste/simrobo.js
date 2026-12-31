// Partidas so de robos com as 300 perguntas reais: jogadas validas, partida sempre acaba, e nivel melhor perde menos.
const M=require('../src/motor.js'),R=require('../src/robo.js'),C=require('../cartas/todas.json');
const N=+process.argv[2]||4000,rnd=M.sorteador('r'+(process.argv[3]||1));let falhas=0,rod=0,pal=0,maxp=0,passou=0;
const resp=(c,q)=>C[c].p[q].r;
function joga(niveis,op){
  const bar=M.embaralha([...C.keys()],rnd).slice(0,op.rod*2);
  let S=M.nova({jog:niveis.map((_,i)=>'R'+i),op,bar,pts:bar.map(c=>C[c].pt),ini:Math.floor(rnd()*niveis.length)}),k=0;
  while(S.fase!=='fim'){
    if(++k>6000){falhas++;console.log('FALHA nao acaba');break}
    if(S.fase==='rev'){rod++;pal+=S.pal.length;maxp=Math.max(maxp,S.pal.length);if(S.res.passou)passou++;S=M.aplica(S,S.vez,{t:'nx'},resp);continue}
    S.nivel=niveis[S.vez];const p=S.q!=null?C[S.bar[S.r]].p[S.q]:null,a=R.decide(S,p?p.r:0,p?!!p.a:false,rnd),m=M.pode(S,S.vez,a);
    if(m){falhas++;console.log('FALHA jogada invalida',m,JSON.stringify(a),S.fase);break}
    S=M.aplica(S,S.vez,a,resp);
  }
  return S;
}
const levou=[0,0,0];
for(let g=0;g<N;g++){const S=joga([0,1,2,0,1,2],{rod:10,pontos:g%2,dobrei:g%3===0,apostar:g%4===0});S.cartas.forEach((c,i)=>levou[i%3]+=c)}
const t=levou.reduce((a,b)=>a+b);console.log('cartas levadas facil/medio/dificil:',levou.map(x=>(100*x/t).toFixed(1)+'%').join(' '),'| palpites por rodada',(pal/rod).toFixed(1),'maximo',maxp,'| passou',(100*passou/rod).toFixed(0)+'%');
for(const nv of [0,1,2]){pal=rod=maxp=passou=0;for(let g=0;g<N/2;g++)joga(Array(2+g%5).fill(nv),{rod:10,dobrei:g%2,apostar:g%3===0});console.log('nivel',nv,'palpites por rodada',(pal/rod).toFixed(1),'maximo',maxp,'passou',(100*passou/rod).toFixed(0)+'%')}
console.log('RESULTADO robos falhas',falhas);process.exit(falhas?1:0);
