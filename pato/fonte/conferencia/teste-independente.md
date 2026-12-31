# QA independente — Nem a Pato 3 (30/12/2026)

Testado em `final/index.html` com Playwright/Chromium (360x640 e 390x780; toque duplo também em 375x667, 393x851, 412x915, 430x932), broker local. Nada foi editado em `src/` nem `final/`.

**Atenção:** `final/index.html` e `src/jogo.js` foram trocados por outra pessoa às 22:51:33, no meio dos testes (511392 → 511519 bytes). Os itens 1 a 4 foram reproduzidos de novo na versão das 22:51. Teclado, nomes/HTML e capturas de tela foram feitos só na versão anterior.

## GRAVE

1. **Toque duplo em "Nem a pato!" pula a revelação.**
   Passos (mesa, 6 jogadores, regras básicas, 360x640 até 430x932): escolher pergunta → palpite 1 → "Nem a pato!" → na confirmação, tocar 2 vezes no botão vermelho.
   Aconteceu: o 2º toque cai em "Próxima rodada", que surge no mesmo lugar. A mesa vai direto para a rodada seguinte; ninguém vê a resposta nem quem levou a carta; o menu não oferece "Desfazer". Na rede também (anfitrião e convidado, 0,35 s entre os toques): pula em todos os celulares. Em 360x640 depende do tamanho da pergunta (pulou em 1 de 2). De 390x780 para cima pulou em todas as tentativas.
   Esperado: 2º toque ignorado (ex.: "Próxima rodada" travado por ~1 s).

2. **Anfitrião: ≡ → "Sair da partida" destrói a partida de todos, sem confirmação.**
   Passos (rede, 7 celulares, meio da rodada): anfitrião toca ≡ e "Sair da partida".
   Aconteceu: ele vai ao início sem "Voltar para a partida" (`pato3-rede` apagado); os convidados ficam para sempre em "o anfitrião está fora do ar. O jogo volta quando Ana voltar".
   Esperado: pedir confirmação ou guardar a partida.

## MÉDIO

3. **3 toques em "Confirmar palpite"** (mesa, 360x640 e 390x780): confirma o palpite e ainda abre e confirma o "Nem a pato!" do jogador seguinte; a resposta aparece. "Desfazer" volta, mas todos já viram. Com 2 toques só abre a confirmação. Esperado: toques repetidos ignorados.

4. **Desempate invisível no fim.** Regras básicas, cartas finais [0,1,2,0,2,0]: a tela diz "O Pato da Mesa é Ana" e o outro jogador com 2 cartas aparece como vencedor. A tabela só tem "Cartas" e os patos nunca aparecem no jogo básico. A conta está certa (item 7); falta mostrar os Pontos de Pato ou "desempate por patos".

## LEVE

- Nomes iguais são aceitos (mesa e rede): placar e resultado não distinguem os dois "Ana".
- 3 toques num número de pergunta: os toques extras digitam no teclado (visor "66").
- Código com I ou O ("OIOI"): erro "O código tem 4 letras."
- Jogo já aberto + link `#CÓDIGO` na mesma aba: nada acontece até recarregar. Convidado que sai pelo menu não ganha "Voltar para a partida" (precisa do link ou código; volta no mesmo lugar).
- 360x640: nomes cortados nas fichas ("Maxi…"); "Próxima rodada" e "Voltar ao início" pedem rolagem; com os 4 módulos, "Voltar/Nem a pato!" ficam abaixo da dobra e nome de 12 "W" + selo Dobrei alarga a página (~385 px).
- 16 noves mostram "10.000.000.000.000.000" (bloqueado).
- Recarregar na tela final perde o resultado. "Na mosca!" errada: placar não soma a pilha.
- Botão voltar do navegador sai do jogo sem perguntar (mesa: "Continuar a partida" recupera igual). "Começar" com partida guardada apaga a antiga sem avisar.

## Passou

- Regras no motor: igual à resposta, passou, quem começa, fim, desempates, Pontos de Pato, Dobrei!, Quer apostar? (manter/recuar), Na mosca!; fora da vez, zero, palpite igual e decimal recusados.
- 300 perguntas: respostas inteiras ≥ 1. HTML e `<img onerror>` nos nomes não executam; emoji ok; 2 e 10 jogadores.
- Teclado: vírgula, mil…trilhão, apagar, zero, número enorme. Recarregar em cada fase + "Continuar": estado idêntico. "Desfazer" ok.
- Rede: código errado (aviso em 9 s), link, entrar atrasado (assiste; entra no "Jogar de novo"), recarga do convidado na vez e do anfitrião, convidado offline (anfitrião joga por ele; jogada presa descartada), "Próxima" simultâneo, fora da vez sem botões, "Voltar para a partida" do anfitrião.
- Console: zero erros.

**Não testado:** celulares reais/iOS, serviços públicos de MQTT, módulos avançados na rede, botão voltar na rede. Só olhei 5 das 54 capturas de tela (360x640); o resto foi medido por script.
