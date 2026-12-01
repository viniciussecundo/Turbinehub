#!/bin/sh
# Turbine Hub - inicia o servidor neste computador (macOS / Linux)
cd "$(dirname "$0")"
echo "Turbine Hub em http://127.0.0.1:8090  |  painel admin: http://127.0.0.1:8090/_/"
./pocketbase serve --http=0.0.0.0:8090
