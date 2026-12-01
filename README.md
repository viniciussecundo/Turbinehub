# Turbine Hub

App interno de organização da Turbine Tech. Back-end em [PocketBase](https://pocketbase.io) (open source, MIT) e front-end próprio em React + Tailwind.

**Módulo pronto:** Conteúdos — Kanban (Ideia → Criação → Revisão interna → Agendado → Postado), Calendário, Lista, comentários da equipe e feed "quem fez o quê".
**Próximos:** Clientes, Contratos (assinatura e renovação), Financeiro e recibos, Agenda, Arquivos.

---

## Jeito 1 — Testar já com a equipe (sem programar)

1. Vá em **Actions → "Pacote pronto para rodar" → Run workflow**.
2. Ao terminar, abra **Releases** e baixe `turbine-hub-windows_amd64.zip` (ou o do seu sistema).
3. Extraia e dê dois cliques em `iniciar.bat`. O resto está no `LEIA-ME.txt` do pacote.

Os colegas na mesma rede acessam por `http://IP-DO-SEU-PC:8090`. Para acesso de fora, use o Jeito 2.

## Jeito 2 — Servidor (para a equipe usar de qualquer lugar)

Em uma VPS com Docker (ou Coolify, apontando para este repositório):

```bash
git clone https://github.com/viniciussecundo/turbinehub.git
cd turbinehub
PB_ADMIN_EMAIL=voce@turbine.tech PB_ADMIN_PASSWORD='uma-senha-forte' docker compose up -d --build
```

- O app abre em `http://IP-DA-VPS:8090` e o painel admin em `/_/`.
- O banco e os arquivos ficam em `./pb_data`. Faça backup diário dessa pasta.
- Com domínio + HTTPS, o Coolify (ou um Caddy/Nginx na frente) faz o proxy para a porta 8090.

## Jeito 3 — Desenvolvimento (para mexer no código)

Requer Node.js 20+ e o PocketBase ([download](https://pocketbase.io/docs/), v0.40.x) dentro de `backend/`.

```bash
# terminal 1 — back-end
cd backend
./pocketbase serve            # aplica as migrações de pb_migrations/ sozinho

# terminal 2 — front-end
cd frontend
npm install
cp .env.example .env          # VITE_PB_URL=http://127.0.0.1:8090
npm run dev                   # http://localhost:5173
```

Sem o `.env`, o front-end roda em **modo demo**, com dados de exemplo salvos só no navegador.

### Cadastrar a equipe
No painel `/_/` → coleção **users** → *New record*: `name`, `email`, `password` e `papeis` (`admin`, `financeiro`, `criacao`, `trafego`). Ninguém consegue se cadastrar sozinho.

---

## Estrutura

```
backend/pb_migrations/   estrutura do banco (coleções, campos, permissões)
frontend/src/            app React
  App.jsx                layout + tela de Conteúdos
  components/            Kanban, Calendário, Lista, Modal, Login, Atividade
  lib/                   api (PocketBase ou demo), constantes (etapas, formatos)
frontend/tests/          teste de integração (roda no GitHub Actions)
Dockerfile               imagem única: PocketBase servindo o app
.github/workflows/       CI (build + teste com PocketBase real) e pacotes prontos
```

## Personalizar

- **Cores da marca:** `frontend/src/index.css` (bloco `@theme`).
- **Etapas e formatos:** `frontend/src/lib/constants.js`. Se mudar as etapas, crie também uma nova migração ajustando os `values` do campo `status`.
- **Mudanças no banco:** nunca edite uma migração que já rodou. Crie um arquivo novo em `backend/pb_migrations/` (ex.: `1765000000_contratos.js`).

## Fluxo de trabalho em equipe

1. Cada pessoa cria uma branch (`git checkout -b contratos`).
2. Abre um Pull Request. O CI builda o app e testa contra um PocketBase real.
3. CI verde → merge na `main` → o Coolify faz o deploy sozinho (se configurado).
