# Banco Imobiliário Claude: especificação
O nome do jogo mora só em `ferramentas/nome.txt` (rode `python3 ferramentas/gera_tema.py` e `python3 build.py` depois de trocar).

Jogo caseiro, não oficial, em português do Brasil, no estilo dos jogos de comprar, alugar e negociar. Para jogar em família (12 a 80 anos), quase sempre em iPhone.
O nome é só texto, com letra própria. Nada de logotipo, arte, peças, cartas, textos ou mascote do Banco Imobiliário ou do Monopoly, nem do logotipo do Claude. Marcas de empresas só como texto. A abertura avisa: jogo caseiro, sem fins comerciais, sem ligação com a Estrela nem com a Anthropic.

## 1. Tabuleiro
64 casas em volta, 16 por lado. Cantos: 0 Partida, 16 Pátio do Detran, 32 Feriado, 48 Blitz. A ordem está em `tabuleiro64` de casas.json e em VALORES.md.
- 36 propriedades de cidade (`t:'cidade'`), 12 grupos de 3, três cidades por lado, da mais barata à mais cara. `aluguel[0..5]` (0 = terreno, 1 a 4 casinhas, 5 hotel), `casa` = custo de cada obra.
- 8 lojas Fancar (`t:'loja'`, R$ 200), duas por lado. Aluguel pelo número de lojas da mesma pessoa: 50, 100, 150, 200, 260, 330, 410, 500. Loja hipotecada conta no número, mas ela mesma não cobra.
- 9 empresas (`t:'empresa'`, R$ 150). Aluguel: 20 vezes a soma dos dados (a última jogada, mesmo chegando por carta).
- 3 cartas "Sorte na estrada", Vaquinha 200, Restituição 100, IPVA 150, IPTU 200.
- **O tabuleiro de 60 casas** (15 por lado, cantos 0, 15, 30 e 45, sem Gramado e sem Outback) continua valendo para as partidas começadas até a versão 63, até elas acabarem. `CASAS`, `GRUPOS`, `LOJAS`, `TITULOS`, `TEMA.grupos`, `TEMA.patio` e o destino das cartas são os da partida em uso: `M.usa(S)` troca o conteúdo no lugar, e toda função pública que recebe a mesa chama `usa` antes. `M.valido(S)` confere com o tabuleiro da própria mesa e devolve o que estava em uso. A tela chama `M.veste(S)`, que diz se o 3D tem de ser refeito. Nunca guardar número de casa sem saber de que tabuleiro é: `id` é o número da casa em qualquer um (símbolo, cor da marca e foto são achados por ele), e `M.passa(lista, de, para)` converte. Conferir com `node teste/tabuleiros.js`.

## 2. Regras
- **Tabela de valores** (`tabelas` em tema.js): cada partida guarda a sua em `S.op.tab` e termina com ela. Sem `tab`, vale a 1, a das partidas começadas até a versão 55: cidades de casas.json, Fancar 25 a 400, empresas 9 vezes, 4 casas de carta. A 3 (versões 56 a 63) tem aluguel de casas.json vezes 1,25 (terreno e 1 casinha), 1,15 (2) e 1,1 (de 3 ao hotel), arredondado para inteiro até 20, de 5 em 5 até 100 e de 10 em 10 acima; e a casa 34, que era de carta, é a **Vaquinha da família**: quem para nela recebe R$ 200. A 4 é a de agora: os valores da 3 no tabuleiro de 64 casas, mais as três entradas de dinheiro abaixo. Lista inteira em VALORES.md.
- 2 a 10 participantes, pessoa ou máquina. Saldo inicial R$ 2.000 (era 1.500 até a versão 62; ele pediu 2.000 por causa dos aluguéis maiores). Quem começa é sorteado; a ordem é a dos lugares.
- **Vez:** joga dois dados, anda, resolve a casa. Dados iguais: joga de novo. Três iguais seguidas: vai para o Pátio sem andar. Resolvida a casa, a vez passa sozinha: não existe botão de encerrar, porque hipotecar, vender obra e negociar valem a qualquer hora. Construir é a exceção: só na parada (ver Obras).
- **Partida:** R$ 200 ao passar, e R$ 400 para quem para bem nela (o dobro do que o administrador puser, no modo criador). Ir até ela por carta é parar. Evento `salario`, com `em: 1` se parou.
- **Feriado:** o que é pago ao banco em IPVA, IPTU e cartas (`paga` e `obras`) junta em `S.pote`; quem para no Feriado leva tudo. Fiança, compra, obra e resgate não entram, nem a dívida de quem faliu. Pote vazio: nada acontece. O valor aparece numa plaquinha ao lado do canto e na ficha da casa.
- **Cidade completa:** quem junta as 3 propriedades de uma cidade recebe R$ 200 do banco, por compra, leilão, troca ou falência de outro, uma vez por cidade em toda a partida (`S.feitas`, uma marca por grupo). A que já larga completa não paga, e a falência que encerra a partida também não.
- **Propriedade sem dono:** comprar pelo preço ou mandar a leilão. Não comprar é sempre leilão.
- **A máquina recusa de verdade** (pedido dele, 01/01/2027): a chance de comprar sai da tabela `QUER` em robo.js, por nível e por laço (fecha o grupo, junta com as dela, barra o de outro, empresa parecida, ou não combina). Quanto mais difícil, mais ela junta imóvel parecido e menos gasta com o resto; cada máquina tem jeito e preferências próprios, tirados da semente. No leilão, o que não combina só interessa em 40% das vezes; com gente na disputa ela espera calada e disputa se a pessoa abrir. Medir com `node teste/compras.js` e `node teste/niveis.js`.
- **Leilão:** participa quem está no jogo com pelo menos R$ 10 livres, inclusive quem recusou. Lance mínimo R$ 10, e sobe de R$ 10 para cima. Cada lance diz o valor total. Quem sai não volta naquele leilão. Acaba quando só resta quem deu o maior lance, quando todos saem, ou no martelo. Ninguém deu lance: fica sem dono. Quem está na frente não pode gastar o dinheiro do lance em outra coisa.
- **Aluguel:** cobrado sozinho, sem ninguém precisar pedir, também de quem é dono e está no Pátio. Terreno sem obra com o grupo inteiro da mesma pessoa vale o dobro. Propriedade hipotecada não cobra.
- **Obras** (pedido dele, 01/01/2027, 18h11: "tem que ter todas as propriedades… depois você tem que parar ali"): só com o grupo inteiro, sem hipoteca em nenhuma das três, **e só quando a pessoa para, na vez dela, em qualquer uma das três**. Aí abre a fase `obras`: ela constrói quantas couberem no bolso, uma por toque, por igual (a obra nova vai sempre na que tem menos), e toca em Pronto (`seguir`) para a vez continuar. Com os três hotéis feitos, a fase se fecha sozinha. Parar por carta também vale. Vender obra vale a qualquer hora, sempre da que tem mais, e devolve metade do custo. Não há limite de peças no banco. A máquina e a sala seguem a mesma regra; o piloto de quem caiu não constrói.
- **Empresas e lojas Fancar valem sozinhas:** comprar, cobrar aluguel e hipotecar não dependem de ter as outras, e nelas não se constrói. O aluguel da Fancar sobe a cada loja da mesma pessoa; o das empresas é 20 vezes os dados.
- **Hipoteca:** metade do preço; só sem obra no grupo. Resgate: metade do preço mais 10%, arredondado para cima.
- **Negociação:** entre dois, com propriedades, dinheiro e cartas de liberação dos dois lados. Propriedade de grupo com obra não entra. Hipotecada passa hipotecada, sem custo extra. Uma proposta aberta por pessoa (a nova troca a antiga); não para o jogo; cai sozinha se deixar de ser possível ou depois de 3 voltas de mesa. Vale a qualquer hora.
- **Pátio do Detran:** chega por Blitz, carta ou três dados iguais. Para sair: pagar R$ 50 antes de jogar, usar a carta de liberação, ou tirar dados iguais (anda com eles e não joga de novo). Na terceira tentativa sem iguais, paga R$ 50 e anda. Preso recebe aluguel normalmente.
- **Dívida:** quem não tem saldo para pagar precisa vender obra, hipotecar ou negociar. Quando o saldo alcança, paga sozinho. Se várias pessoas devem ao mesmo tempo (carta que cobra de cada um), quem tem saldo paga na hora, sem esperar quem não tem. Pode declarar falência a qualquer momento da dívida.
- **Falência:** obras voltam ao banco por metade. Devendo a outra pessoa, ela fica com o dinheiro, as propriedades (hipotecadas seguem hipotecadas) e as cartas. Devendo ao banco, as propriedades ficam sem dono e sem hipoteca.
- **Desistir:** vale como falência com o banco (ou com o credor, se houver dívida em aberto com alguém).
- **Modo criador** (`op.criador = 2`): quem abre a partida ajusta, antes de começar, dinheiro, imóveis e sorte de cada pessoa, e dinheiro por volta, aluguel e ritmo da mesa. Só essa pessoa vê os ajustes, e depois de começar nada muda. Em todos os aparelhos aparece sempre que o modo está ligado: esse aviso não se esconde.
- **Sorte** (`op.sx`, em décimos, de 5 a 50; 10 é a normal; `op.alvo`, as casas marcadas de cada pessoa): em todo sorteio, o que é bom pesa o número, o que é ruim pesa 1 dividido por ele, e o resto pesa 1. Vale para onde os dados levam, dados iguais, números maiores (só desempata), cartas, quem começa e os imóveis da regra rápida. Na tabela 4, o Feriado com alguma coisa no pote e a Partida também são casas boas. Não vale para sair do Pátio. A conta está comentada em `motor.js`, e `teste/criador.js` confere cada peso.
- **Regra rápida** (`op.regra='rapida'`): cada um começa com 2 propriedades sorteadas, de graça. **Alta temporada:** da rodada 15 em diante os aluguéis são multiplicados por 1,5; rodada 20: 2; 25: 2,5; e assim por diante (arredonda para o inteiro mais próximo).
- **Fim** (`op.fim`): `'ultimo'`, acaba quando resta um; `'tempo'`, com `op.minutos` de jogo: quando o tempo acaba, a rodada em curso termina (todos com o mesmo número de vezes) e vence o maior patrimônio. Nos dois, se não sobra nenhuma pessoa (só máquinas), acaba na hora pelo patrimônio; se resta um, acaba.
- **Patrimônio:** saldo + preço das propriedades (metade, se hipotecada) + custo das obras.
- **Tempo de jogo:** soma dos intervalos entre jogadas, cada um limitado a 2 minutos. Assim a partida guardada não gasta tempo.

## 3. Quem pode o quê (o erro mais grave dos jogos anteriores)
- Toda jogada passa por `Motor.tenta(S, quem, acao, origem, ctx)` e volta `{S, erro}`. Recusou: o MESMO S e um motivo em português. `origem`: 'gente', 'maquina' ou 'mesa'.
- `quem` tem de ser o lugar certo, e `origem` tem de bater com o tipo do lugar. Ninguém joga pela máquina, nem quem criou a sala.
- **Jogadas da vez** (`rolar`, `pagar`, `passe`, `comprar`, `leiloar`, `ok`, `construir`, `seguir`, `falir`) levam `tk`, a ficha da decisão que a pessoa viu. `S.tk` muda a cada decisão nova. Ficha velha é recusada. Mata toque duplo.
- **Jogadas de qualquer hora** (`vender`, `hipotecar`, `resgatar`, `lance`, `sair`, `propor`, `aceitar`, `recusar`, `retirar`, `desistir`) NÃO dependem da vez, da fase nem de `tk`. Cada uma leva o que a pessoa viu: o nível da obra (`de`), o número do leilão e o valor, o número da proposta. O erro do jogo anterior foi uma jogada fora da vez que só existia por 1 segundo: aqui elas estão sempre na tela e sempre valem.
- Jogada recusada sempre aparece para quem jogou, com o motivo. Nunca some calada (menos a repetida do toque duplo).

## 4. Estado S (JSON puro)
`{f, v, semente, rnd, op, eq:[{nome,cor,peca,tipo,era?,piloto?}], saldo, pos, preso, passes, vivo, saiu, dono[64], obra[64], hip[64], monte, mi, ini, rod, tn, vez, rep, duplas, tk, fase, dados, soma, carta, dividas, cont, leilao, nl, prop, np, ev, evn, jogado, ag, ultima, fim, est, pote, feitas}`
Nas partidas das tabelas 1 e 3, as listas de casas têm 60, e não existem `pote` nem `feitas`.
Fases: `rolar`, `comprar`, `leilao`, `carta`, `obras`, `divida`, `fim`.
`ev`: últimos acontecimentos numerados, para a tela animar e para o histórico.

## 5. Modos
1. **Num aparelho só:** 2 a 10 pessoas, e máquinas completando. O aparelho passa de mão. Tem Desfazer.
2. **Contra a máquina:** 1 pessoa e 1 a 9 máquinas.
3. **Cada um no seu celular:** sala com código de 4 letras, 2 a 10 lugares, máquinas completando. A mesa não para quando alguém sai, nem quando sai quem criou a sala.
Em todos: regra clássica ou rápida, e até sobrar um ou com tempo.

## 6. Sala entre celulares
- Base: a do Perfil do Lago (dono, guardião, mandato, `Sala.passo`), sem a parte de páginas antigas.
- **Ligação firme:** para assumir a mesa (4 s) ou voltar a mandar (3 s) conta só o tempo em que a ligação deu prova; cada silêncio vale no máximo 2 s. Página escondida nunca desiste de esperar a mesa nova. Testar com `node teste/mundo/pisca.js`.
- **Pedido com número:** cada aparelho anuncia um pedido por vez, `a = {n, g, t, ...}`, com `n` sempre maior. O guardião processa cada `n` uma vez só e anota em `P.feito[id] = {n, e}` (`e` = motivo da recusa, ou ''). O aparelho repete o pedido até ver a resposta. Pedido feito sobrevive à troca de guardião, porque `feito` anda junto com a mesa.
- **Raiz da sala:** `donos-da-rua/v2/`. Mudou a regra, mudou a raiz: uma página velha aberta num celular não entra na mesma sala que a nova.
- **Martelo:** só quem está com a mesa bate, 15 s depois do último lance (25 s sem lance nenhum).
- **Quem caiu:** depois de 60 s parado só por causa dele, a máquina joga no lugar (piloto), sem negociar nem construir. Voltou, o lugar é dele.

## 7. Tela
**Ritmo** (pedido dele, 18h09 a 18h13: dar tempo de ler): cada acontecimento tem um tempo de leitura (`RITMO` e `leitura` em jogo.js); a máquina espera a cena acabar antes de jogar. Medir com `node teste/ritmo.js`. A duração mostrada na abertura sai da tabela `DURA`.
**Cartinhas:** cada propriedade é uma cartinha com a cor, o aluguel de agora e a obra (`cartinha`, `leque`, `gTitulos`); tocar abre a carta inteira (`gCasa`), com a tabela de aluguel, o que falta para construir e os botões de construir, vender, hipotecar e resgatar.
**Negociar:** três passos (com quem, o que você recebe, o que você entrega), com o que falta para você em destaque e o resumo do que muda (`gNegociar`, `gMonta`, `efeitoDaTroca`).
**Lojas Fancar:** logo da Fancar na cor dela e, embaixo, o nome da montadora numa faixa na cor da marca (`MARCA` em arte.js), com a letra do jogo. Nunca a logo da montadora. Entre a faixa e a cidade, a foto de uma loja da marca com o letreiro aparecendo, de licença livre (`src/fotos.js`, feito por `ferramentas/fotos.py`), com crédito na cartinha e em Como jogar. Foto só de carro ele recusou; emblema sozinho não entra.
Tabuleiro limpo, colorido, letra legível, sem cenário, em 3D: tem espessura, sombra, placa e monte de cartas em relevo, peças, casinhas e hotéis. Perto da peça da vez durante a jogada. **Ver o tabuleiro** abre a tela cheia: inteiro, girar e inclinar arrastando, tocar numa casa para chegar perto e de novo para a ficha, dois dedos para aproximar, girar e levar, e os mesmos comandos em botões. Nada da partida tira a pessoa da vista que ela escolheu (na tela normal, a mesa espera 9 s). A conta da vista (`criaVista` em mesa.js) é uma só para o 3D e para o plano. Dinheiro em cartão, com notinhas voando no aluguel. Sem WebGL, cai para o plano sozinho. Toda informação do tabuleiro existe também em texto.
