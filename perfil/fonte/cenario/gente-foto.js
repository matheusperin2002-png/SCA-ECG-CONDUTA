// xvfb-run -a -s "-ac -screen 0 1280x1024x24" node gente-foto.js saida.png modo [pessoas] [arquivo gente]
const path=require('path'),{monta,NM}=require('../teste/tabuleiro/ambiente.js');
const [,,saida,modo,quem='01234567',arq='./gente.js']=process.argv;
const amb=monta({dpr:1}); global.THREE=require(NM+'three/build/three.min.js'); const T=THREE;
const G=require(path.resolve(__dirname,arq));
const COR=['#ffffff','#ff8a1f','#ffdd3c','#ff6fae','#7cc8ff','#b9e62a','#a884ff','#f0413a'];
const COR2=['#d8453e','#ff8a1f','#ffdd3c','#ff6fae','#7cc8ff','#b9e62a','#a884ff','#f0413a'];
const Q=quem.split('').map(Number);
let tiles=[],W=1200,ga=0; // {i,f(p),yaw,pitch,w,h,alt}
const t=(i,f,yaw,pitch,w,h,vis=1.12,foco=.5)=>tiles.push({i,f,yaw,pitch,w,h,vis,foco});
const vistas=[[0,.08],[90,.08],[180,.08],[25,.785]];
if(modo==='corpo') Q.forEach(i=>[[0,.05],[38,.12],[90,.05],[180,.1],[-30,.785]].forEach(v=>t(i,p=>p.para(0),v[0],v[1],240,480)));
if(modo==='rosto') Q.forEach(i=>[[0,.0],[40,.05],[90,.0],[180,.1]].forEach(v=>t(i,p=>p.para(0),v[0],v[1],300,300,.26,.88)));
if(modo==='passo') Q.forEach(i=>[0,.125,.25,.375,.5,.625,.75,.875].forEach(k=>t(i,p=>p.anda(k),90,.05,150,300)));
if(modo==='passo3') Q.forEach(i=>[0,.125,.25,.375,.5,.625].forEach(k=>t(i,p=>p.anda(k),35,.25,200,340)));
if(modo==='festa') Q.forEach(i=>[.0,.12,.3,.45,.6,.75].forEach((k,n)=>t(i,p=>p.festeja(k),n<3?0:n<5?35:180,.12,200,360,1.5,.62)));
if(modo==='folha'){
  Q.forEach((i,li)=>{const Y=li*220;let X=0;const u=(f,yaw,pi,w,vis,fo)=>{t(i,f,yaw,pi,w,220,vis,fo);Object.assign(tiles[tiles.length-1],{x:X,y:Y});X+=w;};
    [[0,.1],[90,.1],[180,.1],[30,.785]].forEach(v=>u(p=>p.para(0),v[0],v[1],100));
    [0,.25,.5,.75].forEach(k=>u(p=>p.anda(k),60,.15,100)); [.05,.45].forEach(k=>u(p=>p.festeja(k),20,.15,110,1.4,.6));
    for(let n=0;n<9;n++){const m=n/3|0;t(i,p=>m===0?p.para(0):m===1?p.anda(.1+n*.3):p.festeja(n*.3),[0,90,180][n%3],.6,60,73.33,73.33/45,.6);Object.assign(tiles[tiles.length-1],{x:1020+(n%3)*60,y:Y+m*73.33});} });
  tiles.push({todos:1,x:0,y:Q.length*220,w:1200,h:300,yaw:0,pitch:.22,vis:1.5,foco:.52},{todos:1,x:0,y:Q.length*220+300,w:1200,h:110,yaw:0,pitch:.7,vis:110/45,foco:.5});
}
let x=0,y=0,lin=0,H=0; tiles.forEach(a=>{ if(a.x!==undefined){H=Math.max(H,a.y+a.h);return;} if(x+a.w>W+.5){x=0;y+=lin;lin=0;} a.x=x;a.y=y;x+=a.w;lin=Math.max(lin,a.h);H=Math.max(H,y+lin); }); H=Math.ceil(H);
const AA=2;
const cv=document.createElement('canvas'); cv.width=W*AA; cv.height=H*AA; const gl=cv.getContext('webgl'); amb.preparaGL();
const r=new T.WebGLRenderer({canvas:cv,context:gl,antialias:true}); r.setSize(W*AA,H*AA,false); r.outputEncoding=T.sRGBEncoding; r.setScissorTest(true);
r.shadowMap.enabled=true; r.shadowMap.type=T.PCFSoftShadowMap;
const c=new T.Scene(); c.background=new T.Color(modo==='folha'?0x141d28:0x26313c).convertSRGBToLinear();
c.add(new T.HemisphereLight(0x9fbcd6,0x3a3228,.62)); const s=new T.DirectionalLight(0xffe2bd,1.05); s.position.set(1.6,3.2,2.2); s.castShadow=true; s.shadow.mapSize.set(1024,1024); const k=s.shadow.camera;k.left=k.bottom=-1.2;k.right=k.top=1.2;k.near=.5;k.far=8;s.shadow.normalBias=.01; c.add(s);
const s2=new T.DirectionalLight(0x8fb6e8,.35); s2.position.set(-2,1.5,-2); c.add(s2);
const ch=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshStandardMaterial({color:new T.Color(0x6d675e).convertSRGBToLinear(),roughness:1})); ch.rotation.x=-Math.PI/2; ch.receiveShadow=true; c.add(ch);
const P={}; const ini=process.hrtime.bigint(); Q.forEach(i=>P[i]=G.cria(T,i,(process.env.JOGO?COR:COR2)[i])); console.log('cria',Number(process.hrtime.bigint()-ini)/1e6,'ms',Q.map(i=>P[i].triangulos).join(' '));
const luz=c.children.filter(o=>o.isLight),I0=luz.map(o=>o.intensity);
for(const a of tiles){ const p=P[a.i||0]; luz.forEach((o,n)=>o.intensity=I0[n]*(a.todos?[.55,.75,.9][n]:1));
 if(a.todos) Q.forEach((i,n)=>{const g=P[i];c.add(g.grupo);g.grupo.position.set((n-(Q.length-1)/2)*(Q.length>6?.68:.78),0,0);g.grupo.rotation.y=.5-1/(Q.length-1)*n;n===1||n===4||n===7?g.festeja(.42+n*.1):n%2?g.para(n):g.anda(.12+n*.2);}); else {c.add(p.grupo);p.grupo.position.set(0,0,0);p.grupo.rotation.y=0;a.f(p);} const cam=new T.PerspectiveCamera(14,a.w/a.h,.1,50),A=.95*a.vis/2/Math.tan(7*Math.PI/180),ya=a.yaw*Math.PI/180,q=Math.min(1,1);
  cam.position.set(Math.sin(ya)*Math.cos(a.pitch)*A,.95*a.foco+Math.sin(a.pitch)*A,Math.cos(ya)*Math.cos(a.pitch)*A); cam.lookAt(0,.95*a.foco,0);
  const X=a.x*AA,Y=(H-a.y-a.h)*AA; r.setViewport(X,Y,a.w*AA,a.h*AA); r.setScissor(X,Y,a.w*AA,a.h*AA); r.render(c,cam); Q.forEach(i=>c.remove(P[i].grupo)); }
const cc=require(NM+'@napi-rs/canvas').createCanvas(W,H),b=new Uint8Array(W*H*AA*AA*4); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.readPixels(0,0,W*AA,H*AA,gl.RGBA,gl.UNSIGNED_BYTE,b);
const g2=cc.getContext('2d'),im=g2.createImageData(W,H); for(let j=0;j<H;j++)for(let i=0;i<W;i++){ for(let n=0;n<3;n++){let q=0;for(let u=0;u<AA;u++)for(let v=0;v<AA;v++)q+=b[(((H*AA-1-j*AA-u)*W*AA)+i*AA+v)*4+n];im.data[(j*W+i)*4+n]=q/AA/AA;} im.data[(j*W+i)*4+3]=255;}
g2.putImageData(im,0,0); require('fs').writeFileSync(saida,cc.toBuffer('image/png')); console.log(W,H);
