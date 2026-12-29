#!/bin/sh
# Roda TODOS os testes: integração da API + navegador (Playwright).
# Uso: sh tests/rodar-tudo.sh      (na raiz do projeto)
# Precisa: Node 22+, npm install feito, e Playwright/Chromium disponível (require('playwright')).
cd "$(dirname "$0")/.." || exit 1
pkill -f "wrangler dev" 2>/dev/null; pkill -f workerd 2>/dev/null; sleep 1

subir() {
  pkill -f "wrangler dev" 2>/dev/null; pkill -f workerd 2>/dev/null; sleep 1
  rm -rf .wrangler/state
  nohup npm run dev > /tmp/turbinehub-wrangler.log 2>&1 &
  for i in $(seq 1 60); do curl -sf http://127.0.0.1:8788/api/saude >/dev/null && return 0; sleep 1; done
  echo "wrangler não subiu (veja /tmp/turbinehub-wrangler.log)"; exit 1
}

npm run build > /dev/null || exit 1

echo "== Integração da API (banco zerado)"
subir; npm test 2>&1 | tail -2

echo "== Navegador: fluxo completo (cria a Bia CEO, Lara, cliente, post, financeiro, tags)"
subir; node tests/e2e/fluxo-completo.cjs 2>&1 | tail -3
# os próximos usam os dados criados pelo fluxo completo
for t in agenda-pessoal avisos-ao-vivo celular marcacoes-e-prazos entregas-por-pessoa ficha-aberta revisao-geral topo-conteudos previa duplicar limpeza pdf-cliente; do
  echo "== Navegador: $t"
  subir; node tests/e2e/fluxo-completo.cjs > /dev/null 2>&1; node tests/e2e/$t.cjs 2>&1 | tail -4
done
pkill -f "wrangler dev"; pkill -f workerd
