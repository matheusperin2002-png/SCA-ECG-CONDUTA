# Perfil do Lago

Jogo de adivinhar por dicas para jogar em família, no celular. São 202 cartas em cinco categorias (Pessoa, Lugar, Coisa, Ano e Digital), com 18 dicas e 2 números especiais cada uma, e um tabuleiro em volta do Lago Municipal de Laranjeiras do Sul (PR), nas medidas do mapa, com o Cristo no fim da trilha.

Abrir: https://htmlpreview.github.io/?https://github.com/matheusperin2002-png/SCA-ECG-CONDUTA/blob/trunfo/perfil/index.html?v=1

O `index.html` é um arquivo só, com tudo dentro. Com vários celulares, eles se ligam por serviços públicos de mensagens: use só o primeiro nome.

## Três jeitos de jogar
- **Num celular só:** o aparelho passa de mão em mão.
- **Contra a máquina:** uma pessoa e até cinco máquinas, em três dificuldades.
- **Cada um no seu celular:** quem cria a sala passa o código de 4 letras. A partida segue mesmo se alguém sair da tela, inclusive quem criou.

## O que tem aqui
- `fonte/src/`: o jogo. `motor.js` são as regras e a trava de vez, `rede.js` a sala, `robo.js` a máquina, `tabuleiro.js` o tabuleiro 3D, `jogo.js` as telas.
- `fonte/cartas/`: as cartas, em lotes, e `valida.py`, que confere o formato delas.
- `fonte/teste/`: os testes.
- `fonte/ESPEC.md`, `fonte/DECISOES.md` e `fonte/CARTAS.md`: como o jogo funciona, o que foi decidido e como escrever carta nova.

## Montar e testar
Precisa de Python 3 e Node 22.
```
cd fonte/ferramentas && npm ci && cd ..
python3 build.py       # confere as cartas e monta em fonte/dist/
bash teste/tudo.sh     # todos os testes (alguns minutos)
```
Depois de montar, copie `fonte/dist/unico/index.html` para `index.html`, nesta pasta.

O desenho do lago, das ruas e dos prédios segue o mapa do OpenStreetMap: © colaboradores do OpenStreetMap, licença ODbL (https://www.openstreetmap.org/copyright). O Cristo, o pórtico e a trilha de pedra foram postos ali para o jogo.

Foto da capa: Lago Municipal de Laranjeiras do Sul, por SamirNosteb, 28/01/2012, CC BY-SA 3.0 (https://commons.wikimedia.org/wiki/File:LagoLarajeirasDoSulPR.jpg e https://creativecommons.org/licenses/by-sa/3.0/). `fonte/capa/lago.jpg` é um recorte dela, com menos granulado no céu, na mesma licença.

Para trocar o nome do jogo, mude a linha `const NOME` em `fonte/src/jogo.js` e monte de novo.

Jogo caseiro, sem ligação com a Grow nem com o jogo de tabuleiro Perfil. As dicas e os desenhos são próprios.
