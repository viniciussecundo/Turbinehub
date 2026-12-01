#!/bin/sh
set -e
FLAGS="--dir=/pb/pb_data --migrationsDir=/pb/pb_migrations"
# Cria/atualiza o superusuário (dono do painel /_/) a partir das variáveis de ambiente
if [ -n "$PB_ADMIN_EMAIL" ] && [ -n "$PB_ADMIN_PASSWORD" ]; then
  /pb/pocketbase superuser upsert "$PB_ADMIN_EMAIL" "$PB_ADMIN_PASSWORD" $FLAGS || echo "Aviso: não foi possível criar o superusuário agora."
fi
exec /pb/pocketbase serve --http=0.0.0.0:8090 $FLAGS --hooksDir=/pb/pb_hooks --publicDir=/pb/pb_public
