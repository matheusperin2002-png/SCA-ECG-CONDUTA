// Regras do trunfo. A partida inteira sai do codigo e da lista de escolhas:
// com os mesmos dois, todo celular chega na mesma mesa, sem servidor.
const ATRIBUTOS=['Duelo','Magia bruta','Domínio','Resistência','Estratégia'];
const PESOS=[30,25,20,15,10];
const MAXIMO=99;                       // rodadas que cabem no codigo; 0 = ate alguem ficar com todas
const TETO=2000;                      // trava de seguranca da partida sem limite
const LETRAS='ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I nem O, que confundem

// nota final com uma casa, igual ao que aparece na carta
const notaFinal=c=>Math.round(CARTAS[c][1].reduce((s,v,i)=>s+v*PESOS[i],0)/10)/10;
const grupo=c=>'ABCDEFGHIJK'[Math.floor(c/6)];
const codigoCarta=c=>(c%6+1)+grupo(c);
const TRUNFO=CARTAS.findIndex(c=>c[0]==='Harry Potter');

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

// Codigo: 3 letras de sorte + 2 com jogadores e numero de rodadas + 1 que confere a digitacao
const confere=p=>LETRAS[(23*p[0]+p[1]+23*p[2]+p[3]+23*p[4])%24];
function criaCodigo(n,rodadas,sorte){
  const p=sorte.slice(0,3).map(x=>x%24),c=(n-2)*(MAXIMO+1)+rodadas;p.push(Math.floor(c/24),c%24);
  return p.map(i=>LETRAS[i]).join('')+confere(p);
}
function leCodigo(texto){
  const t=String(texto||'').toUpperCase().replace(/[^A-Z]/g,'');
  if(t.length!==6)return null;
  const p=[...t].map(l=>LETRAS.indexOf(l)),c=p[3]*24+p[4];
  if(p.includes(-1)||c>=5*(MAXIMO+1)||confere(p)!==t[5])return null;
  return{codigo:t,n:2+Math.floor(c/(MAXIMO+1)),limite:c%(MAXIMO+1)};
}

// A partida inteira em letras, para um celular copiar do outro: as escolhas na base 5 + 2 letras de conferencia
const soma=t=>Math.floor(sorteador(t)()*576);
function mesaEmLetras(codigo,jogadas){
  let v=1n;for(const c of jogadas)v=v*5n+BigInt(c);
  let t='';while(v>0n){t=LETRAS[Number(v%24n)]+t;v/=24n}
  const s=soma(codigo+jogadas);return t+LETRAS[Math.floor(s/24)]+LETRAS[s%24];
}
function letrasEmMesa(codigo,texto){
  const t=String(texto||'').toUpperCase().replace(/[^A-Z]/g,'');if(t.length<3||t.length>1100||/[IO]/.test(t))return null;
  let v=0n;for(const l of t.slice(0,-2))v=v*24n+BigInt(LETRAS.indexOf(l));
  let j='';while(v>1n){j=String(v%5n)+j;v/=5n}
  return v===1n&&mesaEmLetras(codigo,j)===t?j:null;
}
// palavra que todos os celulares mostram igual quando estao na mesma partida
const PALAVRAS='coruja,sapo,dragão,varinha,caldeirão,vassoura,castelo,chapéu,capa,poção,fênix,unicórnio,gigante,duende,floresta,lago,torre,chave,espelho,relógio,lanterna,vela,pena,livro,mapa,coroa,espada,escudo,taça,anel,medalha,sino,lobo,gato,rato,cobra,leão,águia,texugo,cervo,cavalo,aranha,morcego,corvo,lontra,cisne,lebre,raposa,lua,estrela,trovão,chuva,neve,fogo,pedra,ouro,prata,ferro,vento,nuvem,ponte,trem,barco,farol'.split(',');
const senhaDaMesa=(codigo,jogadas)=>PALAVRAS[Math.floor(sorteador('s'+codigo+jogadas)()*PALAVRAS.length)];

// Quem leva a mesa. mesa=[{j,c}], a=indice do atributo
function julga(mesa,a){
  const harry=mesa.find(m=>m.c===TRUNFO);
  if(harry)return{leva:harry.j,como:'trunfo'};      // o trunfo ganha sempre
  const topo=(l,f)=>{const m=Math.max(...l.map(f));return l.filter(x=>f(x)===m)};
  let g=topo(mesa,m=>CARTAS[m.c][1][a]);
  if(g.length===1)return{leva:g[0].j,como:'maior'};
  g=topo(g,m=>notaFinal(m.c));
  return g.length===1?{leva:g[0].j,como:'nota'}:{leva:null,como:'empate'};
}

function partida(codigo,jogadas){
  const{n,limite}=leCodigo(codigo),rnd=sorteador(codigo);
  const baralho=embaralha(CARTAS.map((_,i)=>i),rnd),k=Math.floor(CARTAS.length/n);
  const maos=Array.from({length:n},(_,i)=>baralho.slice(i*k,i*k+k));
  const e={n,limite,maos,fora:baralho.slice(n*k),monte:[],vez:Math.floor(rnd()*n),rodadas:[],fim:false};
  for(const ch of jogadas){
    if(e.fim)break;
    const a=+ch,mesa=[];
    maos.forEach((m,j)=>{if(m.length)mesa.push({j,c:m.shift()})});
    const r=julga(mesa,a),q=e.rodadas.length+1;
    e.rodadas.push({quem:e.vez,a,mesa,naMesa:e.monte.length,...r});
    const cartas=mesa.map(m=>m.c).concat(e.monte);
    if(r.leva===null)e.monte=cartas;
    else{maos[r.leva].push(...embaralha(cartas,sorteador(codigo+q)));e.monte=[];e.vez=r.leva}
    const vivos=maos.map((m,j)=>m.length?j:-1).filter(j=>j>=0);
    if(vivos.length===1&&e.monte.length){maos[vivos[0]].push(...e.monte);e.monte=[]}
    if(vivos.length<2||q===(limite||TETO))e.fim=true;
    else while(!maos[e.vez].length)e.vez=(e.vez+1)%n;
  }
  return e;
}

// Computador: olha so a propria carta e quantas do baralho ela venceria em cada atributo
function chances(c){return ATRIBUTOS.map((_,a)=>CARTAS.filter((x,i)=>i!==c&&x[1][a]<CARTAS[c][1][a]).length)}
function escolhaDoComputador(c,nivel,rnd=Math.random){
  const p=chances(c),ordem=[0,1,2,3,4].sort((x,y)=>p[y]-p[x]);
  if(nivel===2||(nivel===1&&rnd()<.65))return ordem[0];
  return nivel===1?ordem[Math.floor(rnd()*3)]:Math.floor(rnd()*5);
}
if(typeof module!=='undefined')module.exports={CARTAS,ATRIBUTOS,MAXIMO,LETRAS,TRUNFO,TETO,notaFinal,grupo,codigoCarta,criaCodigo,leCodigo,julga,partida,escolhaDoComputador,chances,mesaEmLetras,letrasEmMesa,senhaDaMesa};
