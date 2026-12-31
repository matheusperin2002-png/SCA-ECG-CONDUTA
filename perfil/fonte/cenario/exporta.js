// Exporta traco.json a partir das contas do jogo (_geo.js). Uso: node cenario/exporta.js
const fs=require('fs'),path=require('path');const G=require('./_geo.js');
const T=G.criaTracado(80);const r3=v=>+v.toFixed(3);
const linha=[];for(let s=-T.SAIDA;s<=T.total+0.6;s+=0.1){const p=T.naTrilha(s,0);linha.push([r3(s),r3(p.x),r3(p.y),r3(p.z),r3(p.tx),r3(p.tz)]);}
const x0=-30,x1=30,z0=-46,z1=26,d=0.2;const nx=Math.round((x1-x0)/d)+1,nz=Math.round((z1-z0)/d)+1;const h=[];
for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)h.push(r3(T.altura(x0+i*d,z0+j*d)));
const beira=[];for(let k=0;k<720;k++){const a=k/720*Math.PI*2;beira.push(r3(T.beira(a)));}
const fim=T.lista[80];const postes=G.lugaresDosPostes(T);const mon=G.lugarDoMonumento(T);
fs.writeFileSync(path.join(__dirname,'traco.json'),JSON.stringify({larg:T.larg,vao:T.vao,total:r3(T.total),saida:T.SAIDA,raioMirante:T.RAIO_MIRANTE,
 formatoLinha:['s','x','y','z','tx','tz'],linha,terreno:{x0,z0,d,nx,nz,h},beira,
 chegada:{x:r3(fim.x),y:r3(fim.y),z:r3(fim.z),topo:r3(fim.topo),tx:r3(fim.tx),tz:r3(fim.tz)},monumento:mon,
 postes:postes.map(p=>({x:r3(p.x),y:r3(p.y),z:r3(p.z),ry:r3(p.ry)})),flores:G.lugaresDasFlores(T,postes).map(f=>[r3(f.x),r3(f.y),r3(f.z),f.flor])}));
console.log({total:T.total,larg:T.larg,fim:[fim.x,fim.y,fim.z,fim.topo],mon,np:postes.length,raioX:T.raioX,raioZ:T.raioZ,passo:T.passo});
let mnx=9,mxx=-9,mnz=9,mxz=-9;for(const p of linha){mnx=Math.min(mnx,p[1]);mxx=Math.max(mxx,p[1]);mnz=Math.min(mnz,p[3]);mxz=Math.max(mxz,p[3]);}console.log(mnx,mxx,mnz,mxz);
for(let s=0;s<T.total;s+=5){const p=T.naTrilha(s,0);console.log(s,p.x.toFixed(1),p.y.toFixed(2),p.z.toFixed(1));}
