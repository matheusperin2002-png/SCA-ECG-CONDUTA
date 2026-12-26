// Liga os celulares pela internet, sem conta e sem servidor proprio.
// Cada um avisa o que tem num canal com o codigo da partida, por dois servicos publicos ao mesmo tempo:
// se um cair, o outro segura. Tem as mesmas funcoes da "sala" que o jogo ja usa.
(()=>{
const SERVICOS=window.TRUNFO_SERVICOS||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
const RAIZ='trunfo-dos-bruxos/v3/',eu=Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join('');
let meu={},canal='',n=0,ligado=false;const gente=new Map(),ouvePares=[],ouveRede=[],clientes=[];
const pares=()=>[{peer:eu,sameTab:true,isMe:true,presence:meu},...[...gente].map(([peer,g])=>({peer,sameTab:false,isMe:false,presence:g.p}))];
const avisa=()=>{const peers=pares();ouvePares.forEach(f=>f({peers}))};
function manda(extra){if(!canal)return;const t=JSON.stringify({n:++n,p:meu,...extra});clientes.forEach(c=>{if(c.connected)c.publish(RAIZ+canal+'/'+eu,t,{qos:0})})}
function chega(topico,dados){
  const [c,quem]=topico.slice(RAIZ.length).split('/');if(c!==canal||quem===eu||!/^[0-9a-f]{16}$/.test(quem)||dados.length>6000)return;
  let d;try{d=JSON.parse(dados.toString())}catch{return}
  if(!d||typeof d!=='object'||!Number.isInteger(d.n))return;
  const g=gente.get(quem);if(g&&d.n<=g.n)return;           // repetida ou atrasada
  if(d.sai){if(gente.delete(quem))avisa();return}
  if(!d.p||typeof d.p!=='object')return;
  if(!g&&gente.size>=20)return;
  const mudou=!g||JSON.stringify(g.p)!==JSON.stringify(d.p);gente.set(quem,{n:d.n,p:d.p,t:Date.now()});
  if(!g)setTimeout(manda,40+Math.random()*160);              // chegou alguem: conto para ele o que tenho
  if(mudou)avisa();
}
function confereRede(){const v=clientes.some(c=>c.connected);if(v!==ligado){ligado=v;ouveRede.forEach(f=>f(v))}}
function entra(c){if(c===canal)return;if(canal){manda({sai:1});clientes.forEach(x=>x.unsubscribe(RAIZ+canal+'/+'))}canal=c;gente.clear();if(c)clientes.forEach(x=>{if(x.connected)x.subscribe(RAIZ+c+'/+',{qos:0},()=>manda())})}
window.salaPublica=()=>{
  if(!window.mqtt)return null;
  for(const u of SERVICOS){
    const c=window.mqtt.connect(u,{clientId:'trunfo_'+eu+'_'+clientes.length,clean:true,keepalive:20,reconnectPeriod:1500,connectTimeout:8000,resubscribe:false});clientes.push(c);
    c.on('connect',()=>{confereRede();if(canal)c.subscribe(RAIZ+canal+'/+',{qos:0},()=>manda())});
    c.on('message',chega);c.on('close',confereRede);c.on('offline',confereRede);c.on('error',()=>{});
  }
  setInterval(()=>{
    manda();const lim=Date.now()-9000;let foi=false;for(const [k,g] of gente)if(g.t<lim){gente.delete(k);foi=true}if(foi)avisa();
  },2500);
  addEventListener('pagehide',()=>manda({sai:1}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){for(const g of gente.values())g.t=Date.now();clientes.forEach(c=>{if(!c.connected&&!c.reconnecting)c.reconnect()});manda()}});
  return{publica:true,connected:()=>ligado,onPeers(f){ouvePares.push(f);f({peers:pares()})},onConnection(f){ouveRede.push(f);setTimeout(()=>f(ligado))},
    presence(p){for(const k in p){if(p[k]===null)delete meu[k];else meu[k]=p[k]}meu={...meu};entra(typeof meu.j==='string'&&/^[A-Z]{6}$/.test(meu.j)?meu.j:'');manda();return Promise.resolve()}};
};
})();
