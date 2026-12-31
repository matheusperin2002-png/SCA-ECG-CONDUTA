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
passo python3 teste/mutantes.py
passo node teste/ontem.js --dist
passo node teste/telas.js 20 7 --dist
passo node teste/telas.js 10 1
passo node teste/rede.js 6 1 --dist
passo node teste/papeis.js 1500 1
passo node teste/troca.js convite,cadeia,instante,isolado,ruim,maquinas,piloto,poderes,dono
passo node teste/troca.js fases 0 1
passo node teste/abas.js
echo; echo "TUDO OK"
