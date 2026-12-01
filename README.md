# Turbine Hub

App interno de organização da Turbine Tech. Back-end em [PocketBase](https://pocketbase.io) (open source, MIT) e front-end próprio em React + Tailwind.

**Acesso:** só a conta Google da agência entra. Depois, cada pessoa escolhe seu perfil (estilo Netflix) e digita o código interno. Configuração: [docs/LOGIN-GOOGLE.md](docs/LOGIN-GOOGLE.md).

**Módulo pronto:** Conteúdos — Kanban (Ideia → Criação → Revisão interna → Agendado → Postado), Calendário, Lista, comentários da equipe e feed "quem fez o quê".
**Próximos:** Clientes, Contratos (assinatura e renovação), Financeiro e recibos, Agenda, Arquivos.

---

## Jeito 1 — Testar já com a equipe (sem programar)

1. Vá em **Actions → "Pacote pronto para rodar" → Run workflow**.
2. Ao terminar, abra **Releases** e baixe `turbine-hub-windows_amd64.zip` (ou o do seu sistema).
3. Extraia, crie o `config.bat` (chaves do Google) e dê dois cliques em `iniciar.bat`. O resto está no `LEIA-ME.txt` do pacote.

O login Google funciona em `http://localhost:8090` (no próprio PC). Para a equipe acessar de outros computadores, use o Jeito 2.

## Jeito 2 — Servidor (para a equipe usar de qualquer lugar)

Em uma VPS com Docker (ou Coolify, apontando para este repositório):

```bash
git clone https://github.com/viniciussecundo/turbinehub.git
cd turbinehub
export PB_ADMIN_EMAIL=voce@turbine.tech PB_ADMIN_PASSWORD='uma-senha-forte'
export GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com GOOGLE_CLIENT_SECRET=xxx
export TURBINE_EMAILS=agencia.turbinetech@gmail.com
docker compose up -d --build
```

- O app abre em `http://IP-DA-VPS:8090` e o painel admin em `/_/`.
- O banco e os arquivos ficam em `./pb_data`. Faça backup diário dessa pasta.
- Com domínio + HTTPS, o Coolify (ou um Caddy/Nginx na frente) faz o proxy para a porta 8090.
- No Google Cloud, adicione `https://SEU-DOMINIO/api/oauth2-redirect` como URI de redirecionamento.

## Jeito 3 — Desenvolvimento (para mexer no código)

Requer Node.js 20+ e o PocketBase ([download](https://pocketbase.io/docs/), v0.40.x) dentro de `backend/`.

```bash
# terminal 1 — back-end
cd backend
./pocketbase serve            # aplica pb_migrations/ e carrega pb_hooks/ sozinho

# terminal 2 — front-end
cd frontend
npm install
cp .env.example .env          # VITE_PB_URL=http://127.0.0.1:8090
npm run dev                   # http://localhost:5173
```

Sem o `.env`, o front-end roda em **modo demo**, com dados de exemplo salvos só no navegador.

### Acesso e equipe
- **users** = conta(s) Google da agência. Ninguém se cadastra sozinho: só entram os e-mails de `TURBINE_EMAILS` (ou cadastrados no painel `/_/`).
- **perfis** = pessoas da equipe, criadas na tela "Quem está usando?" → *Adicionar perfil*. O código nunca sai do servidor (rotas em `backend/pb_hooks/turbine.pb.js`).
- Excluir perfil: painel `/_/` → coleção **perfis**.

---

## Estrutura

```
backend/pb_migrations/   estrutura do banco (coleções, campos, permissões)
backend/pb_hooks/        regras do servidor (perfis/código, config do Google)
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
