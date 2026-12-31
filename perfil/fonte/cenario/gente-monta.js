const fs=require('fs'),z=require('zlib'),p=__dirname+'/';
let d=[],tot=0;
for(let i=0;i<6;i++){ if(!fs.existsSync(p+`gente-malha-${i}.bin`)){d.push(d[1]||d[0]||'null');continue;}
 const c=JSON.parse(fs.readFileSync(p+`gente-malha-${i}.json`)),b=fs.readFileSync(p+`gente-malha-${i}.bin`),q=z.deflateRawSync(b,{level:9,memLevel:9}).toString('base64');
 tot+=c.nf; d.push(`{nv:${c.nv},nf:${c.nf},ombro:${JSON.stringify(c.ombro)},alt:${c.alt.toFixed(3)},z:'${q}'}`); console.log(i,c.nf,'tri',c.nv,'vert',(q.length/1024).toFixed(0)+' KB');}
const s=fs.readFileSync(p+'gente-base.js','utf8').replace('/*DADOS*/',()=>'\n'+d.join(',\n')+'\n');
const alvo=process.argv[2]||p+'gente.js'; fs.writeFileSync(alvo+'.tmp',s); fs.renameSync(alvo+'.tmp',alvo); console.log('total',tot,'tri',(s.length/1024).toFixed(0)+' KB',alvo);
