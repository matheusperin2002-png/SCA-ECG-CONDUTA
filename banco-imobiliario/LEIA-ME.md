# Banco Imobiliário Claude

Jogo de comprar, alugar e negociar para jogar em família, no celular. São 60 casas: cidades do Paraná e da estrada, praias, lugares, lojas, empresas e usinas, com tabuleiro em 3D que gira, inclina e chega perto de qualquer casa. De 2 a 10 participantes, pessoas ou máquinas.

Abrir: https://htmlpreview.github.io/?https://github.com/matheusperin2002-png/SCA-ECG-CONDUTA/blob/trunfo/banco-imobiliario/index.html

O `index.html` é um arquivo só, com tudo dentro. Com vários celulares, eles se ligam por serviços públicos de mensagens: use só o primeiro nome e mande o código só para quem vai jogar.

## Três jeitos de jogar
- **Cada um no seu celular:** quem cria a sala manda o convite ou passa o código de 4 letras. A partida segue mesmo se alguém sair da tela, inclusive quem criou.
- **Todos num aparelho só:** o aparelho fica na mesa ou passa de mão em mão.
- **Contra a máquina:** uma pessoa e até nove máquinas, em três dificuldades.

## Duas regras, dois finais
- **Clássica** ou **rápida** (cada um começa com 2 propriedades, e o aluguel sobe a partir da 15ª rodada).
- Até sobrar um, ou com tempo marcado, e vence quem tiver o maior patrimônio.

Lance, obra, hipoteca e proposta valem a qualquer hora, dentro ou fora da vez.

## O que tem aqui
- `fonte/src/`: o jogo. `motor.js` são as regras e a trava de vez, `rede.js` a sala, `robo.js` a máquina, `mesa.js` o tabuleiro, `arte.js` os desenhos, `jogo.js` as telas e `tema.js` as casas e as cartas.
- `fonte/casas.json`: as 60 casas, com preços e aluguéis.
- `fonte/ESPEC.md`: como o jogo funciona, regra por regra.

## Montar
Precisa de Python 3 e Node 22.
```
cd fonte && npm install
python3 ferramentas/gera_tema.py   # só se casas.json, as cartas ou o nome mudarem
python3 build.py                   # monta em fonte/dist/
```
Depois de montar, copie `fonte/dist/unico/index.html` para `index.html`, nesta pasta.

Bibliotecas: three.js e MQTT.js (licença MIT). Letra: Overpass (SIL Open Font License 1.1).

Jogo caseiro, sem fins comerciais, sem ligação com a Estrela nem com a Anthropic. Nomes de empresas e lugares aparecem só como texto. Os desenhos e as cartas são próprios.
