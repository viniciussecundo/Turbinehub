#!/bin/sh
# Turbine Hub - inicia o servidor neste computador (macOS / Linux)
cd "$(dirname "$0")"
[ -f config.sh ] && . ./config.sh
if [ ! -f pb_data/data.db ]; then
  echo "PRIMEIRA VEZ: crie o login do DONO do sistema (superusuário)."
  until printf "E-mail: " && read EMAIL && printf "Senha (mín. 10 caracteres): " && read SENHA && ./pocketbase superuser upsert "$EMAIL" "$SENHA"; do
    echo "Não deu certo. Use um e-mail válido e senha com 10+ caracteres."
  done
fi
echo "Turbine Hub em http://127.0.0.1:8090  |  painel admin: http://127.0.0.1:8090/_/"
./pocketbase serve --http=0.0.0.0:8090
