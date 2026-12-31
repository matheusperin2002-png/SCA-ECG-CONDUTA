// confere: o pé de apoio patina? a sola entra no chão? altura? tempos?
global.document={createElementNS:()=>({})};const T=require('../ferramentas/node_modules/three/build/three.min.js');const G=require(process.argv[2]||'./gente.js');
for(let i=0;i<8;i++){const p=G.cria(T,i,'#ff0000'),g=new T.Group();g.add(p.grupo);const m=p.malha,at=m.geometry.attributes,a=at.position,wi=at.skinWeight,si=at.skinIndex,v=new T.Vector3(),q=new T.Vector3(),M=new T.Matrix4();
 const pos=k=>{q.set(0,0,0);for(let j=0;j<4;j++){const w=wi.array[k*4+j]/255;if(!w)continue;const b=si.array[k*4+j];M.multiplyMatrices(m.skeleton.bones[b].matrixWorld,m.skeleton.boneInverses[b]);v.fromBufferAttribute(a,k).applyMatrix4(M);q.addScaledVector(v,w);}return q.clone();};
 p.para(0);g.updateMatrixWorld(true);let alto=-9,baixo=9;for(let k=0;k<a.count;k++){const y=pos(k).y;alto=Math.max(alto,y);baixo=Math.min(baixo,y);}
 // sola do pé esquerdo: pontos com osso 6 e y baixo
 const S=[];for(let k=0;k<a.count;k++)if(si.array[k*4]===6&&a.getY(k)<.012)S.push(k);
 let pior=0,fundo=9,ant=null,sobe=0,L=0;const N=80;for(let n=0;n<=N;n++){const f=n/N;p.grupo.position.z=G.PASSO*f;p.anda(f%1);g.updateMatrixWorld(true);const P=S.map(pos);const mn=Math.min(...P.map(u=>u.y));fundo=Math.min(fundo,mn);if(f<.6){L=Math.max(L,mn);} 
  if(ant&&f<.58){let c=0;P.forEach((u,j)=>{if(u.y<P[c].y)c=j;});const d=Math.hypot(P[c].x-ant[c].x,P[c].z-ant[c].z);pior=Math.max(pior,d);sobe+=d;}ant=P;}
 console.log(i,p.nome,'altura',alto.toFixed(3),'sola parada',baixo.toFixed(4),'| apoio: escorrega no total',sobe.toFixed(4),'pior quadro',pior.toFixed(4),'(anda',(G.PASSO/N).toFixed(4)+')','fundo',fundo.toFixed(4),'flutua',L.toFixed(4));p.solta();}
