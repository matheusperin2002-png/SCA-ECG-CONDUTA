# Decisões do construtor do jogo

O que a ESPEC deixava em aberto, e como ficou.

## Regras
- **Fichas azuis e a 20ª abertura.** Depois do 20º número, palpite errado ou passe fecha a rodada na hora, sem oferecer ficha.
- **Acerto valendo 0.** Quem acerta com os 20 números abertos não anda, então não "parou" numa casa com "?": não ganha bônus, mesmo que já estivesse numa delas.
- **Chegada por pontos.** Os dois peões andam (quem acertou primeiro) e a tela mostra a resposta; o fim vem no toque seguinte. Chegada por instrução encerra a partida na hora, e a tela de fim conta em qual carta foi.
- **Bônus.** Usa uma carta nova do mesmo baralho, com quem já estava na mediação. A instrução "Avance" anda e conta como número aberto; "Perca a vez" fecha o bônus. O bônus não soma rodada.
- **Quem começa na mediação** é sorteado pela semente.
- **Casas com "?"**: uma em cada bloco de 9, em posição sorteada pela semente (5, 8 e 13 casas nos três tamanhos). Nunca na largada nem na chegada.
- **"Cartas da virada" desligada** tira essas cartas do baralho (quem desliga não quer réveillon fora de época). Ligada, saem 1 a cada 4 enquanto houver.
- **Empate no placar final**: mesma posição para quem parou na mesma casa; quem venceu vem sempre em primeiro.
- **Ficha azul com 2 participantes** não é sorteada: só um palpita por rodada, e ele já palpita em toda vez.
- **Ficha azul a qualquer hora (01/01, depois da primeira partida de verdade).** Antes, o botão só existia na vez de outra pessoa escolher o número, e sumia assim que ela escolhia: 1 a 3 segundos, com 0,6 s de trava de toque no começo. Quem tocava no meio de um palpite não achava botão nenhum, e quem tocava junto com o outro perdia o toque sem aviso. Agora o botão fica parado debaixo do placar a rodada inteira, e o toque vira um pedido que espera a hora (teste/ficha.js). Com 3 participantes, a vez seguinte ao palpite do outro já é a do dono da ficha; por isso ela vale também antes do próprio número.
- **O pedido da ficha não sobe a versão da mesa.** Se subisse, o palpite que outra pessoa estivesse mandando naquele instante seria recusado como velho.
- **Desfazer depois de abrir a carta bônus** (num celular só) devolve a mesma carta ao baralho, e ela pode sair como carta normal na rodada seguinte, com outra pessoa na mediação. Fica assim: para trocar a carta seria preciso guardar no estado que ela já foi vista e refazer o baralho de todos os estados da pilha de desfazer, e trocar sempre deixaria sortear outra carta bônus só tocando em Desfazer. Só acontece se o "Acertou" foi engano e ninguém notou na tela de pontos; nesse caso, basta a mesa pular a carta.
- **Contra a máquina, com a pessoa na mediação**, o palpite errado da máquina passa pela fase `julga`, como manda a tabela da ESPEC.

## Trava de vez
- `assumir` e `devolver` são ações do motor, mas só valem com `ctx.ausentes` / `ctx.presentes`, preenchidos a partir da rede pelo aparelho que está com a mesa. A porta das mensagens (`Sala.recebe`) nem conhece essas duas ações.
- "Toque aqui para apressar" só existe contra a máquina ou para quem criou a sala, e só quando ninguém de carne e osso está decidindo. Um convidado que está com a mesa não ganha esse botão.
- Quem chegou depois ganha lugar com `Sala.daLugar`, só com o toque de quem criou a sala: o da primeira máquina, ou, sem máquina, o de quem está fora há mais de 20 s.
- Toda jogada de gente sai por `joga()`, que põe o assento deste aparelho; toda jogada de máquina sai por `rodaMaquina()`. Nenhuma das duas recebe assento de fora.
- Desfazer continua subindo a versão: um toque antigo não volta a valer.
- Um id de aparelho pertence ao primeiro que o usou enquanto ele estiver vivo; outro com o mesmo id é ignorado.
- Se a pessoa volta por outro aparelho com o mesmo nome (o link abriu em outro navegador, por exemplo), quem criou a sala vê "É a mesma pessoa?" e devolve o lugar com um toque. Só vale com o aparelho antigo fora.

## A mesa segue quando alguém sai (pedido do dono do jogo)
- **Quem guarda a mesa** passa sozinho para o próximo da lista que estiver com o jogo na tela, e volta para quem criou a sala quando ele volta. Ninguém vê isso acontecer. As contas são de `Sala.passo`, `Sala.guarda`, `Sala.publica` e `Sala.trabalha`, puras, em `src/rede.js`.
- **Quarto critério da ordem das mesas, `r`.** A especificação ordena por mandato, guardião, partida e jogada. Faltava um número para o que muda sem jogada (alguém entra na sala de espera, muda o tamanho do tabuleiro): é o `r`.
- **Ligação provada.** Um iPhone que acorda pode achar que está ligado com a ligação morta, e continuaria a partida sozinho. Por isso a ligação só vale quando volta uma mensagem dele mesmo. Sem prova por 5,5 s, o aparelho também para e escuta: a mesa pode ter seguido sem ele.
- **O minuto do piloto não recomeça a cada troca.** Cada um conta aos outros quem dá por fora e há quanto tempo; quem acaba de voltar aproveita essa conta, mas só para quem ele também não ouve.
- **Piloto no bônus desiste** na hora. Abrir números sem poder palpitar não serviria, e o "Avance" da carta daria casas a quem não está.
- **O piloto ainda pode andar** por "Avance" num número que ele abriu, e na mediação recebe as casas de quem lê as dicas, como qualquer mediador. São as regras da carta, não um palpite.
- **O botão da máquina** também vale para quem já está no piloto: aí a máquina passa a jogar de verdade no lugar.
- **Quem está voltando** lê "Voltando para a partida." no lugar da linha de espera, sem empurrar a tela.
- **Quem criou a sala, enquanto não retoma**, não vê os botões de dono (leva de 1 a 3 s).

### Limites conhecidos
- Só com o dono e máquinas, ninguém segura a mesa: ela espera por ele.
- Se quem estava com a mesa some sem aviso logo depois de uma jogada que ninguém recebeu, essa jogada se perde e a pessoa joga de novo.
- Se todos saem, o primeiro que volta segue da mesa mais nova que ele e quem estiver ali tiverem. Jogadas feitas enquanto ele estava fora, e que só um celular ainda ausente viu, se perdem.
- Quem está ligado só a um dos dois serviços, e o guardião só ao outro, vê a mesa (alguém repete), mas a jogada dele não chega.
- Se quem criou a sala não volta mais, a partida vai até o fim, mas só ele pode começar outra.

- **Mesa velha não derruba a nova.** Se um aparelho volta com mandato maior e menos jogo (pegou a mesa e saiu sem ninguém saber), quem está guardando sobe o mandato acima dele e a partida segue de onde está.
- **O piloto não muda de mão o que era da pessoa.** "Próxima rodada" continua sendo dela (o piloto espera 12 s e segue), a tela de conferir palpite continua aparecendo, e entrar ou sair do piloto não pisca a tela de ninguém.
- **Tela acesa** desde a sala de espera, pedida de novo a cada toque, porque o iPhone só aceita o pedido logo depois de um toque.
- **Três serviços públicos** ao mesmo tempo; o terceiro usa a porta 443, para o Wi-Fi que fecha as outras. Basta um funcionar.
- **O link** termina em `?v=1` para o caso de um aplicativo grudar algo no endereço.

## Uma aba por aparelho
- A última aba que abriu a sala manda (marca `perfil-virada/dona` no armazenamento). A outra para, não publica mais nada e mostra "O jogo está aberto em outra aba", com "Usar nesta aba", que pega a mesa guardada, a mais nova.
- O guardado nunca é trocado por uma mesa mais velha. Se o celular apagar sem gravar as últimas jogadas, ele recebe a mesa de volta de quem a tem.

## Sala de espera
- Quem some guarda o lugar por 10 minutos, para os outros não notarem a saída. Se a partida começar nesse tempo, o lugar é dele quando voltar. Só quem criou a sala vê a marca.
- O mesmo nome por outro aparelho, com o antigo fora, fica no mesmo lugar.
- "Tirar" pede confirmação e vale para aquela entrada: se foi engano, a pessoa digita o código de novo.
- A recusa (nome repetido, sala cheia, tirado) diz a qual entrada responde; uma recusa atrasada não derruba quem já trocou o nome.
- "Voltar para a sala de espera" está no menu de quem criou, com confirmação, em qualquer fase.

## Palpite digitado
- Aceita sem acento, sem artigo, singular ou plural, "acho que é...", grafia de ouvido (chicara, suíssa) e um tropeço de digitação (dois em palavra de 8 letras ou mais).
- O que vem em volta não atrapalha: "acho q é", "tem que ser", "a resposta é", "você é", "são", "né", "eu acho", "com certeza". Palavra que só diz que tipo de coisa é também não ("cantora Simone", "cidade de Bonito", "jogo de bocha"), mas só na categoria dela: "ilhas Maurício" não vale por Mauricio de Sousa.
- Ano: "em 1808", "o ano de 1808", "1808 né" e por extenso valem; "não é 1808", "antes de 1808" e "1808 ou 1822" não. "@" vale por arroba, "3 reis" por "três reis".
- Tropeço em palavra curta ("vaga lune", "agua viba") vale quando a resposta toda tem 7 letras ou mais e a letra é vizinha no teclado, sobrou ou faltou.
- Não aceita: número ou algarismo romano diferente, ano que não seja exato, palavra que exista de verdade nas dicas ou nas respostas do jogo (batata não vale por barata) ou na lista `OUTRAS_PALAVRAS` do motor (escorregador, brocha, cristiane), nem texto igual ou mais parecido com a resposta de outra carta.
- Um texto só vale em duas cartas num caso: "branco" (e "de branco", "dá branco") em Roupa branca e em Dar branco, porque cabe mesmo nas duas.
- `teste/palpites-casos.txt` guarda cerca de 4.800 palpites escritos à mão, de todas as cartas, com o que vale e o que não vale. Carta nova precisa de uma linha lá.
- `build.py` para se um nome sugerido de equipe ou de máquina valer como resposta, ou se a resposta de uma carta valer em outra.

## Máquina
- Não repete palpite já dito com outras palavras ("Medina" e "Gabriel Medina") e não chuta resposta de carta que já saiu na partida. Se não sobra nenhuma, passa.
- Difícil: base 7, variação 14, branco 0,2. Por simulação, quem joga na média ganha de 38% a 58% das partidas, conforme o número de máquinas.

## Tela
- Tela nova trava os botões por 600 ms (ficam esmaecidos); batucar estica a trava até 1,5 s. Se foi outra pessoa ou a máquina que mexeu na mesa, só Menu e Tabuleiro respondem logo, porque nunca mudam de lugar.
- Barra de cima: "Lê as dicas: Fulano". "Mediação" continua nas regras e nas frases, e a tela de quem espera o sorteio explica.
- A tela compacta vale para aparelhos de até 880 px de altura (do SE ao 16 Pro), sem depender das barras do Safari.
- Segurar a resposta: ela sobe num balão acima do dedo, e vale mesmo na tela recém-aberta.
- O texto do palpite volta ao campo se a tela for refeita ou a jogada não chegar, enquanto for a mesma vez.
- Todo aviso que nasce ou some trava os botões por 600 ms, na tela e no tabuleiro.
- As frases evitam verbo com o nome ("Acerto de Primos", "Vitória de Bia"), porque o nome pode ser de pessoa ou de equipe, no singular ou no plural.
- Os símbolos dos peões seguem `Tabuleiro.SIMBOLOS`, para a tela e o tabuleiro mostrarem o mesmo.
- `src/arte.js` é um arquivo a mais: todos os desenhos em SVG, separados das telas.
- Duração mostrada em cada tamanho: faixa em que caem 70% das partidas entre máquinas médias (`teste/ajuste.js`).

## Tabuleiro fotografado
- **O que é.** O cenário (lago, Cristo, trilha de pedra, cidade à noite) foi fotografado antes, no Blender, de 12 câmeras paradas: `geral`, `perto-1` a `perto-10` e `chegada`. Por cima, na mesma câmera, `src/vista-foto.js` desenha ao vivo só o que muda: marcas das casas, pessoinhas, brilho da água e fogos. Aproximar e arrastar é recortar a imagem; a câmera nunca se mexe.
- **Uma curva só** para 50, 80 e 120 casas: a foto tem a pedra lisa e o jogo pinta as divisões. Por isso `cenario/cameras.json` e a imagem andam juntos: mudou a câmera, a imagem tem de ser refeita (o build avisa).
- **Refazer as imagens:** `cd cenario && mkdir -p /tmp/desenho && nice -n 5 bash desenha-tudo.sh | tee /tmp/desenho/log` (termina com `acabou`; uns 80 s por câmera). Só refaz a que falta ou é mais velha que `cena.py`; para refazer uma, apague o `.jpg` dela. Uma só: `/home/user/bl/bin/python cena.py perto-4 13 1 img/perto-4.jpg`. Depois, `python3 build.py`, que copia as imagens para `cenario/` ao lado da página.
- **Publicar** é a página e a pasta `cenario/` juntas. Se as imagens não abrirem ao lado da página, o jogo procura na pasta crua do GitHub ou em `ENDERECO_CENARIO`.
- **Desligar:** `SEM_FOTO=1 python3 build.py`. A página sai igual, sem usar foto nenhuma, no tabuleiro 3D de antes.
- **O que cai para o quê:** foto → 3D → plano → só o texto. Sem a imagem geral em 8 s, ou se ela falhar, vale o 3D; quando ela chega, a foto volta na próxima vez que o tabuleiro abrir. Sem uma câmera de perto, a caminhada segue na geral. Sem a máscara da água, a água fica parada. Se o iPhone derrubar o desenho, a foto renasce; na terceira vez em 20 s, vale o 3D. No menu, "Trocar para plano" vai direto ao plano e não baixa imagem.
- **Download:** ao abrir o jogo, só a página. As imagens descem uma por vez, a geral primeiro, 1,2 s depois de a partida começar.
- **Água:** só treme onde a máscara é água pura (os cisnes e as lâmpadas ficam parados), e o brilho dança nos reflexos, quase nada na água escura, senão aparece uma trama.
- **Conferir com os olhos:** `xvfb-run -a -s "-ac -screen 0 1600x1024x24" node teste/tabuleiro/foto.js geral80 cam1 chega6` (as cenas `cam1` a `cam10` põem gente andando em cada câmera; `cam1x50` e `cam1x120`, nos outros tamanhos). As fotos saem em `teste/tabuleiro/img-foto/`.

## Rodar
```
python3 build.py            # cartas de verdade -> dist/unico e dist/artefato
python3 build.py --teste    # cartas falsas -> teste/saida
bash teste/tudo.sh          # todos os testes, nas duas montagens
```
- `teste/papeis.js`: milhares de histórias sorteadas de gente saindo, congelando e voltando, só com o código puro. `SO=numero VE=1 node teste/papeis.js 1 semente` mostra uma história passo a passo.
- `teste/troca.js`: as mesmas saídas com telas, corretores locais e página congelada (`teste/bancada.js`). `node teste/troca.js lista` mostra os casos; `fases 0 4` roda um quarto das saídas por fase.
- `teste/abas.js`: abas, sala de espera, lugar para quem chega depois, avisos.
- `RAIZ_TESTE=pasta node teste/ontem.js --dist` roda os casos contra outra montagem.
- Os testes de tela e rede esperam a tela destravar antes do toque: um aviso que nasce ou some trava os botões por 600 ms.
Para mostrar o link da versão da internet na página do claude.ai: `ENDERECO_PUBLICO=https://... python3 build.py` (ou escreva o endereço em `endereco.txt`).

## Tabuleiro na área real do lago
- O cenário agora é o Lago Municipal de Laranjeiras do Sul (Parque Alcindo Natel de Camargo) nas medidas do mapa: água, ilhota, avenidas, ruas, quadras e 222 prédios. 1 unidade do jogo = 5 metros.
- Fontes: mapa do OpenStreetMap (© colaboradores do OpenStreetMap, ODbL), satélite e fotos públicas só como referência. As fotos não estão no repositório, nem os dados do mapa; por isso `cenario2/cena.py` não roda só com o que está aqui.
- Fiel às fotos: hotel, coberturas solares, letreiro, quiosque com deque, ilhota com poste e chafariz. Aproximado: casas, árvores, carros, postes e alturas (prédios 30% mais altos, para não sumirem ao lado das pessoinhas).
- Do jogo, não da cidade: a trilha de pedra (segue a pista de caminhada de verdade, mais larga), o pórtico 2027 e o Cristo, que na cidade fica a uns 900 metros dali.
- A trilha do mapa está em `src/traco-real.js` (gerado por `cenario2/traco.py`). O tabuleiro 3D de reserva continua com a trilha antiga. `CENARIO=1 python3 build.py` volta ao cenário anterior.

## Depois da virada: Perfil do Lago (31/12, 19h35)
- O nome passou de Perfil da Virada para Perfil do Lago. Ele mora numa linha só, `const NOME` em `src/jogo.js`. As chaves guardadas no aparelho (`perfil-virada/`) e o canal da rede (`perfil-da-virada/v1/`) ficam com o nome antigo de propósito: trocar perderia as partidas e as salas abertas.
- Capa: foto do Lago Municipal, de SamirNosteb (Wikimedia Commons, CC BY-SA 3.0), dentro da própria página. O crédito curto fica na foto e o completo em "Como jogar".
- Cartas de Ano-Novo (as 28 com `v`): entram sozinhas de 20 de dezembro a 6 de janeiro. No resto do ano só se alguém ligar a chave.
- O pórtico da chegada diz LAGO, no lugar de 2027 (`PLACA`, em `cenario/obras.py`).
- Limite de 8 participantes (era 6), em `Motor.MAX_PARTICIPANTES`. A página nova manda `mx` na sala; a antiga não. Com página antiga na lista, a sala para em 6 e quem criou lê quem precisa recarregar; em sala com mais de 6, a antiga não entra e mostra o aviso de recarregar (`teste/antiga.js`).
- No tabuleiro, 7 e 8 têm arrumação própria em `lugares()`; o ângulo das filas da chegada (-1,25 na foto e -0,48 no 3D) depende da câmera `chegada`: se ela mudar, reveja.
- Limite de 10 participantes (era 8), no mesmo lugar. São três páginas já no ar: a de 6 (não manda `mx`), a de 8 (`mx: 8`) e a de 10. Com página antiga na lista, a sala para no que ela entende; numa sala maior, a mesa vai no campo `T` e a página de 8 recebe o aviso em `G`. Provas: `teste/antiga.js` com cada uma das duas páginas antigas.
- Os dois peões novos (ampulheta verde-água e raio marrom) usam o corpo de duas pessoinhas que já existiam, com outra pele, outro cabelo e outra roupa: a página não cresceu.
- Dicas de tragédia trocadas em 1963 (Kennedy em Berlim) e 2001 (O Senhor dos Anéis).
- Palpite a qualquer hora (ficha azul), 1º de janeiro: o botão fica embaixo do placar a rodada inteira, e o toque vira um pedido que espera a hora certa. Prova: `teste/ficha.js`.
- Quem volta de um tempo sem internet, 1º de janeiro: o prazo de 10 s para desistir de esperar a mesa nova contava desde a queda, e quem ficava fora mais que isso podia impor a mesa velha e desfazer jogadas. Agora conta de quando a ligação volta, e só com a página à vista. Ligação que pisca não vale como ligação (`firme`, em `Sala.passo`: o tempo entre a primeira e a última prova). O décimo participante passou a contar como os outros na troca de quem está com a mesa. Provas: `teste/semrede.js`, `CORTES=1 node teste/papeis.js` e `node teste/troca.js semrede`.
