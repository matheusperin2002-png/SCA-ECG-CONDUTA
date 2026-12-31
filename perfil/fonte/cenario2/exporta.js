// traço da trilha para o Blender: cenario2/traco.json. Uso: node cenario2/exporta.js
const fs=require('fs'),path=require('path');const T=require('../src/traco-real.js').cria(80);const r=v=>+v.toFixed(3);
const linha=[];for(let s=-T.SAIDA;s<=T.total+0.6;s+=0.1){const p=T.naTrilha(s,0);linha.push([s,p.x,p.y,p.z,p.tx,p.tz].map(r));}
const f=T.lista[80];fs.writeFileSync(path.join(__dirname,'traco.json'),JSON.stringify({E:T.metros,larg:T.larg,total:r(T.total),saida:T.SAIDA,raioMirante:T.RAIO_MIRANTE,linha,chegada:{x:r(f.x),y:r(f.y),z:r(f.z),topo:r(f.topo)},monumento:T.monumento}));
console.log('total',r(T.total),'casa de',T.compr.toFixed(2),'fim',r(f.x),r(f.z),r(f.topo),T.monumento);
