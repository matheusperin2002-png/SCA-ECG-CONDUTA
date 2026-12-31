// Servico de mensagens local, so para os testes (no lugar dos servicos publicos da internet).
import http from 'http';
import {WebSocketServer,createWebSocketStream} from 'ws';
import * as A from 'aedes';
const cria=A.Aedes&&A.Aedes.createBroker?()=>A.Aedes.createBroker():A.createBroker?()=>A.createBroker():()=>new (A.default||A.Aedes)();
const aedes=await cria();
const server=http.createServer(),wss=new WebSocketServer({server});
wss.on('connection',s=>aedes.handle(createWebSocketStream(s)));
server.listen(+process.argv[2]||18830,'127.0.0.1',()=>console.log('broker ok'));
