# Turbine Hub — imagem única: PocketBase (API + banco) servindo o front-end
# Build:  docker build -t turbine-hub .
# Rodar:  docker compose up -d   (veja docker-compose.yml)

# 1) Front-end
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# "/" = o app fala com o PocketBase no mesmo endereço em que foi aberto
ENV VITE_PB_URL=/
RUN npm run build

# 2) PocketBase
FROM alpine:3.20
ARG PB_VERSION=0.40.6
ARG TARGETARCH
RUN apk add --no-cache ca-certificates unzip wget \
 && ARCH="${TARGETARCH:-amd64}" \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${ARCH}.zip" -O /tmp/pb.zip \
 && unzip -q /tmp/pb.zip pocketbase -d /pb \
 && rm /tmp/pb.zip
COPY backend/pb_migrations /pb/pb_migrations
COPY backend/pb_hooks /pb/pb_hooks
COPY --from=web /web/dist /pb/pb_public
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
VOLUME /pb/pb_data
EXPOSE 8090
ENTRYPOINT ["/entrypoint.sh"]
