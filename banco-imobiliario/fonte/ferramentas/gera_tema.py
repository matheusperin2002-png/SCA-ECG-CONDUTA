# Gera src/tema.js (dados do tabuleiro e das cartas). Rode de novo se casas.json ou as cartas abaixo mudarem.
import json
D=json.load(open('casas.json',encoding='utf8'))
NOME=open('ferramentas/nome.txt',encoding='utf8').read().strip()  # o nome do jogo mora só aqui
CARTAS=[
 ['g1','ganha',50,'Sobrou troco da vaquinha do churrasco, e ficou com você.'],
 ['g2','ganha',80,'Sua barraca de pinhão foi a mais procurada da festa.'],
 ['g3','ganha',150,'Você acertou o placar no bolão dos amigos.'],
 ['g4','ganha',200,'A casa do lago foi alugada no feriadão inteiro.'],
 ['g5','ganha',50,'Devolveram um pedágio que cobraram a mais.'],
 ['g6','ganha',100,'A safra foi boa, e o vizinho acertou o que devia.'],
 ['g7','ganha',100,'Sua equipe levou a gincana da cidade.'],
 ['g8','ganha',50,'O número da sua rifa saiu.'],
 ['g9','ganha',120,'O carro usado valeu mais do que você esperava.'],
 ['g10','ganha',100,'Maior peixe do campeonato de pesca no lago: o seu.'],
 ['c1','cada',20,'Você cuidou da churrasqueira, e a turma racha a conta.'],
 ['c2','paraCada',20,'Você perdeu a aposta do jogo de domingo.'],
 ['p1','paga',50,'Pneu furado no meio da serra.'],
 ['p2','paga',100,'Estacionou em cima da calçada, e a multa chegou.'],
 ['p3','paga',30,'Errou a saída e passou no pedágio duas vezes.'],
 ['p4','paga',40,'Esqueceu o protetor solar e foi parar na farmácia.'],
 ['p5','paga',80,'A conta do rodízio sobrou para você.'],
 ['p6','paga',150,'Seu celular caiu no lago.'],
 ['p7','paga',100,'Revisão do carro antes de pegar a estrada.'],
 ['p8','paga',100,'Casamento na família: caprichou no presente.'],
 ['o1','obras',[30,100],'O temporal levou as telhas das suas obras.'],
 ['o2','obras',[20,80],'Pintura nova em tudo, antes do verão.'],
 ['v1','vai',0,'Pé na estrada, de volta ao começo.'],
 ['v2','vai',56,'Feriadão na praia.'],
 ['v3','vai',44,'Passeio em família, com capa de chuva.'],
 ['v4','vai',13,'Fim de semana no lago.'],
 ['v5','vai',49,'Dia de jogo no estádio.'],
 ['v6','vai',23,'Acabou o café. Hora de fazer as compras do mês.'],
 ['v7','proxima','loja','Deu vontade de trocar de carro.'],
 ['v8','volta',4,'Você esqueceu a carteira em casa.'],
 ['d1','patio',0,'Farol queimado bem na hora da fiscalização.'],
 ['d2','patio',0,'O documento do carro venceu ontem.'],
 ['l1','passe',0,'Você conhece um bom despachante.'],
 ['l2','passe',0,'O guincho errou de carro e pediu desculpas.'],
]
ids=[c[0] for c in CARTAS]; assert len(set(ids))==len(ids)
for c in CARTAS:
    if c[1]=='vai': assert 0<=c[2]<60
casas=[]
for c in D['casas']:
    x={k:v for k,v in c.items() if k not in('n','cor','hex') and v is not None}
    casas.append(x)
out="""// Dados do jogo: nome, tabuleiro, cartas e peças. Gerado por ferramentas/gera_tema.py a partir de casas.json. Não editar à mão.
(function (raiz) {
'use strict';
const TEMA = {
  nome: '@@NOME@@',
  saldo: 1500, salario: 200, fianca: 50, minimoLeilao: 10, passoLeilao: 10,
  aluguelLojas: [25, 50, 80, 120, 170, 230, 300, 400], vezesEmpresa: 9,
  patio: 15, blitz: 45, altaDe: 15, altaCada: 5,
  grupos: %s,
  casas: [
%s
  ],
  // [id, tipo, valor, texto]
  cartas: [
%s
  ],
};
if (typeof module !== 'undefined' && module.exports) module.exports = TEMA; else raiz.TEMA = TEMA;
})(typeof window !== 'undefined' ? window : globalThis);
"""%(json.dumps(D['cidades'],ensure_ascii=False),',\n'.join('    '+json.dumps(c,ensure_ascii=False) for c in casas),',\n'.join('    '+json.dumps(c,ensure_ascii=False) for c in CARTAS))
out=out.replace('@@NOME@@',NOME.replace("'","\\'"))
open('src/tema.js','w',encoding='utf8').write(out)
print(len(casas),len(CARTAS))
