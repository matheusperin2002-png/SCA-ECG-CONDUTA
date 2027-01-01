#!/bin/bash
# Monta as duas saídas e roda todos os testes. Para no primeiro que falhar.
set -e
cd "$(dirname "$0")/.."
passo() { echo; echo "== $*"; "$@"; }
passo python3 build.py
passo python3 build.py --teste
passo node teste/palpites.js
passo node teste/longe.js
passo node teste/sim.js 2400
passo env CARTAS_FALSAS=1 node teste/sim.js 600
passo node teste/burla.js
passo env F=3 node teste/ficha.js                             # o palpite a qualquer hora
passo python3 teste/mutantes.py
passo node teste/ontem.js --dist
passo node teste/telas.js 20 7 --dist
passo node teste/telas.js 10 1
passo env F=3 node teste/rede.js 6 1 --dist
passo node teste/papeis.js 1500 1
passo env CORTES=1 node teste/papeis.js 1500 1              # o mesmo, com quedas de internet
passo node teste/semrede.js                                  # quem volta sem internet não desfaz jogada
passo env F=3 node teste/troca.js convite,cadeia,instante,isolado,semrede,ruim,maquinas,piloto,poderes,dono
passo env F=3 node teste/troca.js fases 0 1
passo node teste/abas.js
passo node teste/antiga.js                                   # sala entre a página de 6 e a de 8 (pula se /tmp/antes-8 não existir)
passo node teste/baralho.js                                  # partida e sala entre a página de 202 e a de 350 cartas (pula se /tmp/antes-350 não existir)
echo; echo "TUDO OK"
