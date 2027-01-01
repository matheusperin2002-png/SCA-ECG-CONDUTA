# Perfil da Virada — especificação (leia inteira antes de escrever código)

Jogo caseiro, não oficial, em português do Brasil, de adivinhar por dicas, no estilo do Perfil 8 (Grow, 2026), para jogar hoje, 31/12/2026, em família (12 a 80 anos, cerca de 20 pessoas), quase sempre em iPhone. O dono do pedido repetiu: NÃO ERRE. Nada de arte, texto, logotipo ou embalagem da Grow.

## 1. Regras (fonte: vídeo oficial "PERFIL 8 - Como jogar?", canal da Grow, 6/3/2026; o que é decisão nossa está marcado [N])

- 2 a 10 participantes (dez peões). Cada participante é uma pessoa, uma equipe (um peão só) ou a máquina.
- Cada rodada tem um MEDIADOR. Ele sorteia a carta, anuncia a categoria e lê as dicas. Quem começa adivinhando é quem está à esquerda do mediador (assento seguinte), depois segue em ordem, pulando o mediador.
- A carta tem 20 números. Quem está na vez escolhe um número ainda não usado, ouve o que há nele e pode dar UM palpite. Pode também não palpitar (passar). Errar não tem penalidade. Depois a vez passa.
- [N] Em toda carta, 18 números são dicas e 2 são instruções. A ordem das dicas e a posição e o tipo das instruções são sorteadas a cada carta (com semente guardada no estado).
- Acertou: a rodada acaba. usadas = quantos números já foram escolhidos na rodada, contando instruções. O mediador avança `usadas` casas; quem acertou avança `20 - usadas`.
- Os 20 números foram abertos e ninguém acertou: o mediador avança 20, ninguém mais anda. (Se alguém acerta logo depois do 20º número: ganha 0, mediador ganha 20.)
- O mediador da rodada seguinte é o assento seguinte (à esquerda do atual).
- Instruções possíveis (2 por carta, tipos diferentes entre si):
  - `perca`  Perca a vez: não pode palpitar; a vez passa.
  - `avance` N (N de 1 a 5): o peão de quem está na vez avança N; continua com direito a palpite.
  - `volte` N (1 a 5): recua N (nunca abaixo da casa 0); continua com direito a palpite.
  - `ficha`  Palpite a qualquer hora: ganha uma ficha azul; continua com direito a palpite. Só existem 5 fichas azuis no total; se não houver ficha livre, a instrução não é sorteada. [N] Com 2 participantes ela também não é sorteada: só um palpita por rodada, e ele já palpita em toda vez.
  - `outroAvanca` N / `outroVolta` N (1 a 5): escolhe outro participante (não pode ser ele mesmo; pode ser o mediador) para avançar/voltar N; depois continua com direito a palpite.
- Ficha azul: dá direito a UM palpite imediatamente antes de qualquer número, o de outra pessoa ou o do próprio dono, ou seja, na fase `numero`. O mediador da rodada não pode usar. Cada um no seu celular ou contra a máquina, o dono PEDE a ficha em qualquer fase da carta (`podePedir`): o pedido não muda a mesa, fica de pé no aparelho dele e vira palpite assim que a fase volta a ser `numero`, antes que alguém escolha (`Sala.chama`, no aparelho que está com a mesa). De vários pedidos, entra primeiro o mais antigo; empatou, o de quem joga antes. O pedido morre com a rodada, e a ficha fica com o dono. [N] Só depois de haver ao menos 1 número aberto na rodada. Certo ou errado, a ficha volta para o estoque. Se acertar, pontua como acerto normal (20 - usadas) e o mediador ganha `usadas`. Se errar, a vez continua de quem estava. O dono pode ter mais de uma ficha.
- Casas com "?" [N: cerca de 1 a cada 9]. Quem ACERTOU a carta e, pela pontuação, parou exatamente em uma casa "?" ganha direito a uma CARTA BÔNUS. O mediador nunca ganha bônus por parar em "?". Parar em "?" por instrução ou pelo próprio bônus não dá bônus.
- Carta bônus: nova carta. Quem tem o bônus abre até 5 números (um de cada vez) e pode dar UM único palpite, depois de qualquer número aberto (pelo menos 1). Certo: avança 10/8/6/4/2 casas se abriu 1/2/3/4/5 números. Errado ou desistência: nada. O mediador não ganha nada. Fichas azuis não valem no bônus. Na carta bônus as 2 instruções são uma `perca` (perde o bônus na hora) e uma `avance` N (anda e segue; conta como número aberto).
- Vence quem chegar PRIMEIRO à última casa; não precisa de número exato (a posição trava na última). [N] Na pontuação da rodada, quem acertou anda antes do mediador; se os dois chegariam, vence quem acertou. Chegar por instrução também vale: a partida acaba na hora.
- [N] Tamanhos de tabuleiro: `curta` 50, `normal` 80, `longa` 120 casas (última casa = chegada). Padrão: normal. (O construtor deve simular e pôr na tela quantas rodadas costuma durar cada uma.)
- [N] Baralho: embaralhado com semente, sem repetir carta na partida; se acabar, reembaralha as já usadas menos a atual. Cartas já vistas em partidas anteriores neste aparelho vão para o fim do baralho. Opção "Cartas da virada" (ligada por padrão): intercala as cartas com `v:1` para sair cerca de 1 a cada 4 cartas, enquanto houver.
- Categorias (são dados, não código fixo): pessoa, lugar, coisa, ano, digital. O jogador pode desligar categorias (mínimo 1 e mínimo de 15 cartas no total).

## 2. Modos

1. **Num celular só** (`oral: true`): 2 a 10 equipes de gente. O aparelho fica com o mediador da rodada, que passa adiante a cada rodada. Palpites são falados; o mediador toca "Acertou" ou "Errou / passou". Só o mediador vê a resposta: ela fica coberta e aparece enquanto ele segura o botão ("Segure para ver a resposta"), com alternativa acessível de tocar para mostrar/esconder. Tem "Desfazer" (pilha de estados, ao menos 30).
2. **Contra a máquina** (`oral: false`): 1 pessoa contra 1 a 9 adversários da máquina, em 3 dificuldades. A pessoa digita o palpite.
3. **Cada um no seu celular** (`oral: false`): 2 a 10 assentos, cada um uma pessoa/equipe em um aparelho, e o anfitrião pode completar com máquinas. Quem está na vez digita o palpite no próprio aparelho.

Confirmação de palpite digitado: compara sem acento, caixa, pontuação e artigos com a resposta e as alternativas aceitas, tolerando erro pequeno de digitação e o que se costuma dizer em volta ("acho que é", "em 1994", "né", "cantora Simone") (sem deixar passar a resposta de outra carta; anos e números têm de ser exatos). Bateu: certo. Não bateu e o mediador é gente: fase `julga`, em que o mediador vê palpite e resposta e decide "Aceitar" ou "Está errado". Não bateu e o mediador é máquina: errado.

## 3. Trava de vez (o erro mais grave do jogo de ontem)

Ontem o anfitrião conseguia escrever o palpite no lugar da máquina, na vez dela. Aqui isso tem de ser impossível NA REGRA, não só na tela:
- Toda ação passa por `pode(S, quem, acao, origem)`; `quem` = assento de quem age; `origem` = 'gente' ou 'maquina'. Devolve '' se vale ou o motivo.
- `pode` recusa se `quem` não é o assento autorizado na fase E se `origem` não bate com o tipo do assento (`S.eq[quem].tipo`).
- Na tela, toda ação de toque sai com o assento DESTE aparelho e origem 'gente'. As jogadas da máquina só saem do módulo do robô, com origem 'maquina'. Não pode existir caminho de tela que mande ação com outro assento.
- Em rede, o aparelho que está com a mesa (o guardião, seção 8) recebe a ação com o id do aparelho, converte em assento pela tabela da sala e valida; a ação dele próprio passa pelo mesmo caminho. Uma mensagem que diga ser de outro assento é recusada. Estar com a mesa não dá botão, aviso nem poder a ninguém.
- Quando não é a sua vez, o campo de palpite e os números não existem na tela (nem desabilitados com foco), e o que estava digitado some.
- Ação leva `v` (versão do estado que a pessoa viu); se `a.v !== S.v`, é recusada ('velha'). Isso mata toque duplo e corrida. Em rede leva também `g` (partida) e `m` (mandato do guardião), e os dois têm de bater.
- Quem saiu: depois de 20 s fora, quem criou a sala pode tocar "A máquina assume o lugar de X" (ação `assumir`, só dele, só com ausência confirmada pela rede). O assento vira 'maquina' com `era:'gente'`. Quando a pessoa volta, recupera o assento (`devolver`) entre uma ação e outra.
- Piloto: se a mesa está parada só por causa de alguém fora há 60 s, o guardião põe esse assento no piloto (`assumir` com `mudo: true`; no estado, `piloto: 1`). A máquina no piloto só faz a mesa andar: abre número, passa, segue, sorteia, escolhe alvo, diz que o palpite que não bateu está errado e desiste do bônus. Nunca dá palpite nem usa ficha. Vale para qualquer assento de gente, inclusive o de quem criou a sala.

## 4. Motor (`src/motor.js`): puro, sem DOM, roda no Node e no navegador (`Motor` global / module.exports)

Estado S serializável em JSON. Campos mínimos:
```
{v, oral, casas, interroga:[...], semente, nivel,
 eq:[{nome, cor, tipo:'gente'|'maquina', era?}], pos:[...], fichas:[...],
 monte:[ids], mi, usadasMonte, rod, med, vez, fase,
 carta:{id, bonus:bool, ordem:[20 itens: {d:indiceDaDica} ou {i:'perca'|...,n}], abertas:[numeros na ordem]},
 evento, palpite, res, bonus, fim, hist:[]}
```
Origem `'mesa'` (nem gente nem máquina): só para `assumir` com `mudo: true` e `devolver`, com `quem = -1` (não tem assento) e a ausência ou a volta confirmada em `ctx.ausentes` / `ctx.presentes`. Só `Sala.mesa` a usa, e só quem está com a mesa a chama. Qualquer outra ação com essa origem é recusada, e nenhum toque de tela nem mensagem da rede chega nela.
`cartas` (dados) entra como parâmetro `ctx={cartas:{id:carta}}`; o estado guarda só ids.

Fases e quem pode agir (oral = o mediador faz tudo, porque o aparelho está com ele):
| fase | ação | quem (oral:false) | quem (oral:true) |
|---|---|---|---|
| `sorteio` | `{t:'sortear'}` | mediador | mediador |
| `numero` | `{t:'numero',n}` | vez | mediador |
| `numero` | `{t:'ficha'}` abre `palpiteFicha` | dono de ficha que não seja o mediador | mediador, com `de` = dono |
| `palpiteFicha` | `{t:'palpite',texto}` / `{t:'passar'}` (gasta a ficha) ; oral: `{t:'julgar',certo}` | dono da ficha | mediador |
| `escolha` | `{t:'escolher',alvo}` | vez | mediador |
| `perdeu` | `{t:'ok'}` | vez | mediador |
| `palpite` | `{t:'palpite',texto}` / `{t:'passar'}` ; oral: `{t:'julgar',certo}` | vez | mediador |
| `julga` | `{t:'julgar',certo}` | mediador (gente) | — |
| `fimRodada`, `fimBonus` | `{t:'seguir'}` | quemSegue(S) | mediador |
| `bonusNumero` | `{t:'numero',n}`, `{t:'palpite',texto}`, `{t:'desistir'}` ; oral: + `{t:'julgar',certo}` | dono do bônus | mediador |
| `bonusJulga` | `{t:'julgar',certo}` | mediador (gente) | — |
| `fim` | nada | — | — |
`quemSegue(S)`: o próximo mediador, se for gente; senão o mediador atual, se for gente; senão o primeiro assento de gente. Assim nunca trava e nunca são dois.
Só existe `palpite` com texto não vazio (até 60 caracteres). Na 20ª abertura, depois do palpite errado ou passe, a rodada acaba (sem oferecer ficha).
API: `nova(opcoes, ctx)`, `pode`, `aplica(S,quem,acao,origem,ctx)` (devolve o MESMO S se não pode), `quemAge(S)` (lista de assentos que podem agir), `quemSegue`, `placar(S)`, `confere(texto, carta, ctx)`, `sorteador(semente)`. O sorteio usa só a semente do estado (mesma entrada, mesma saída).
`res` da rodada traz tudo que a tela precisa para mostrar a pontuação e animar: quem acertou, por ficha?, usadas, ganho de cada um, posição de/para de cada um, id da carta.

## 5. Máquina (`src/robo.js`)
Não joga sabendo a resposta. Cada dica tem força 1 (vaga), 2 (média) ou 3 (quase entrega). O robô soma um "conhecimento" pelas dicas já abertas; cada robô tem, por carta, um limiar sorteado pela semente (nível fácil/médio/difícil + variação). Só quando o conhecimento passa do limiar ele acerta; antes disso ele passa ou chuta errado com algo plausível da mesma categoria (nome de outra carta, que ainda não foi dito na rodada, nem com outras palavras, e que não saiu na partida). A decisão é igual se a página recarregar. Ajuste por simulação para que, com 4 máquinas médias, a rodada termine em média entre 7 e 11 números abertos, e o nível difícil seja vencível.
Ritmo na tela: a dica aberta pela máquina fica tempo de leitura (mínimo 2,5 s, cerca de 55 ms por letra) antes do palpite dela; o palpite fica 1,8 s. Há como apressar tocando no aviso, sem que o mesmo toque atinja o próximo botão.

## 6. Cartas (`cartas/todas.json`)
`{"id":"pes-01","cat":"pessoa","r":"Resposta","ac":["alternativa aceita"],"d":[["texto da dica",força 1-3], ... 18],"tema":"...","v":0|1,"dif":1-3}`
As cartas chegam prontas por outra equipe. Até lá use `cartas/exemplo.json` (faça 10 cartas falsas de teste, que NÃO vão para o jogo).

## 7. Tabuleiro (`src/tabuleiro.js`): módulo separado, feito por outro agente
```
const T = Tabuleiro.criar(elemento, {casas, interroga:[...], equipes:[{nome,cor}], pos:[...], modo:'3d'|'plano', quieto:bool});
T.posiciona(pos)                          // sem animação
T.anda([{eq,de,para}, ...]) -> Promise    // um depois do outro, casa por casa; nunca passa de ~6 s; resolve sempre, mesmo se algo falhar
T.foca(eq)                                // câmera acompanha o peão
T.festa(eq) ; T.redimensiona() ; T.pausa(bool) ; T.destroi() ; T.modo
```
Se o 3D falhar (sem WebGL, contexto perdido, erro), cai sozinho para o plano. O jogo nunca depende do tabuleiro para seguir: a tela tem os números de posição em texto.

## 8. Rede (`src/rede.js`)
MQTT por WebSocket em dois serviços públicos, presença por aparelho, canal `perfil-da-virada/v1/`. Recarregar qualquer aparelho recupera tudo. Nome repetido na sala é recusado. Código de 4 letras sem I e O.

**A mesa não para quando alguém sai, nem quando sai quem criou a sala.** Três papéis:
- **Dono** (`P.h`): quem criou a sala. Nunca muda. Só ele vê quem está fora e só ele tem os botões de dono (máquina assume, dar lugar, tirar, começar, jogar de novo, voltar para a sala), e eles só funcionam enquanto a mesa está com ele.
- **Guardião** (`P.gu`): o aparelho que está com a mesa agora. Recebe pedidos, valida com `pode`, aplica, roda as máquinas e publica `P` inteira. Começa sendo o dono.
- **Mandato** (`P.m`): sobe 1 a cada troca de guardião.

Ordem das mesas (`Sala.compara`): `m`; no empate, o guardião que vem antes em `P.gente`; depois `g` (partida), `S.v` (jogada) e `r` (qualquer outra mudança, como alguém entrando na espera). Todo aparelho, o guardião também, fica com a mais nova que ouvir. Quem deixa de ser `P.gu` para na hora.

Presença de cada aparelho: `x` = chave da mesa mais nova que já viu; `o` = guardião que ouve à vista; `fora` = saiu da tela; `s` = está voltando; `a` = jogada que quer fazer; `f` = quem ele dá por fora, e há quanto tempo; `P` = a mesa inteira, só de quem deve mandá-la.

Troca (`Sala.passo`, pura; tempos em `Sala.TEMPOS`):
1. Ao esconder a página, o aparelho avisa na hora (`fora`), com a última mesa junto se for o guardião, que para de aplicar por 3 s. Se ninguém pegar e a página seguir viva, ele continua.
2. Assume o primeiro de `P.gente` que está à vista, 0,3 s por pessoa na frente dele. Sem aviso, só depois de 7,5 s sem notícia. Só assume quem tem a ligação provada há 4 s, não está voltando e não vê ninguém dizendo que ainda ouve o guardião. Depois de assumir, escuta 0,8 s antes de mexer.
3. Quem volta (página à vista, `pageshow`, recarga, relógio parado por mais de 3 s, ou 5,5 s sem prova da ligação) primeiro escuta: não aplica, não roda máquina, não manda a mesa, não mostra botão de jogada. Sai disso ao ouvir o guardião, ou depois de 3 s de ligação provada sem ninguém mostrar mesa mais nova. Se alguém diz que viu mesa mais nova e ela não chega, só desiste com 10 s de ligação de volta e a página à vista.
4. O dono retoma: quando está à vista e com a mesma mesa, o guardião publica `m+1` com `gu` = dono, e repete até ouvi-lo.
5. Quem vê alguém com mesa mais velha e sem guardião à vista repete a mesa que tem. Todo aparelho guarda a última `P`, também no armazenamento.
6. Jogada em trânsito: se só mudou o guardião (mesmo `S`), ela segue valendo com o `m` novo. Se a mesa mudou, é largada, e o texto do palpite fica no campo enquanto for a mesma vez. "A jogada não chegou" só depois de 12 s.

A ligação só conta como provada quando volta uma mensagem do próprio aparelho, ou chega uma nova de outro. Serviço que não devolve nada por 8 s é desligado e religado.

O que cada um vê: o dono vê, no placar e na sala, quem está fora (apagado, com "fora"), e depois de 20 s o botão da máquina. Os outros não veem nada sobre ausência de ninguém, em tela nenhuma.

Duas saídas de build, da mesma fonte:
- `dist/unico/index.html`: um arquivo só, com tudo dentro (inclusive bibliotecas), modo em rede ligado. Só será publicado se o dono autorizar.
- `dist/artefato/`: `index.html` + arquivos .js/.css ao lado, para a página privada no claude.ai, que BLOQUEIA conexões com outros sites. Nela o botão "Cada um no seu celular" leva a uma tela curta que diz que esse modo precisa da versão publicada na internet e, se houver `ENDERECO_PUBLICO` no build, oferece o link (`<a href target=_blank rel=noopener>`).

## 9. Persistência
Tudo em localStorage com try/catch e bom funcionamento sem ele. Chaves `perfil-virada/*`. Salva a cada ação. Recarregar volta exatamente à mesma fase, com "Continuar a partida". Começar uma nova com outra guardada pede confirmação dentro da página (nada de alert/confirm/prompt). Também registre `window.claude?.hot?.snapshot(()=>estado)` e recupere em `window.claude?.hot?.ready`.
