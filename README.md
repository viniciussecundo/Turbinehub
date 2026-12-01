# Turbine Hub

App interno de organização da Turbine Tech. Back-end em [PocketBase](https://pocketbase.io) (open source, MIT) e front-end próprio em React + Tailwind.

**Acesso:** só a conta Google da agência entra. Depois, cada pessoa escolhe seu perfil (estilo Netflix) e digita o código interno. Configuração: [docs/LOGIN-GOOGLE.md](docs/LOGIN-GOOGLE.md).

**Módulos prontos**
- **Conteúdos** — Kanban (Ideia → Criação → Revisão interna → Agendado → Postado), Calendário, Lista, comentários da equipe e feed "quem fez o quê".
- **Clientes** — ficha completa (contato, WhatsApp, Instagram, serviços, responsável, observações) e atalho para a **pasta de mídias no Google Drive** de cada cliente.
- **Equipe e tags (estilo Discord)** — CEOs criam tags (nome, cor e quais áreas do app liberam) e distribuem para a equipe. O acesso de cada pessoa é a soma das tags dela + a tag base **@todos**. Muda na hora, sem precisar sair do perfil.
- **Financeiro** — recebimentos por cliente (em aberto / pago / atrasado), comprovantes, "repetir mês anterior" para mensalidades, e arquivo de recibos e despesas da agência. Resumo do mês: previsto, recebido, a receber, atrasado, despesas e saldo.

**Próximos:** Agenda (datas do varejo, renovações, reuniões), Contratos, painel "o que é meu hoje".

**CEO e tags:** a tag 👑 **CEO** tem **3 vagas**, vê tudo e é a única que cria tags, dá/tira tags e autoriza novos perfis. O primeiro perfil criado vira CEO. Áreas que uma tag pode liberar hoje: Conteúdos, Clientes e Financeiro (novos módulos entram nessa lista). Tags que já vêm criadas: Design, Social media, Tráfego pago e Atendimento (Conteúdos + Clientes); a @todos começa liberando só Conteúdos. A área **Equipe** é visível para todos (quem é quem), mas só CEOs editam.

**Vídeos e mídias pesadas** ficam no Google Drive da agência; o Hub guarda o link da pasta de cada cliente (e de cada conteúdo). Comprovantes e recibos (PDF/imagem até 10 MB) ficam no próprio Hub, protegidos.

---

## Jeito 1 — Testar já com a equipe (sem programar)

1. Vá em **Actions → "Pacote pronto para rodar" → Run workflow**.
2. Ao terminar, abra **Releases** e baixe `turbine-hub-windows_amd64.zip` (ou o do seu sistema).
3. Extraia, crie o `config.bat` (chaves do Google) e dê dois cliques em `iniciar.bat`. O resto está no `LEIA-ME.txt` do pacote.

O login Google funciona em `http://localhost:8090` (no próprio PC). Para a equipe acessar de outros computadores, use o Jeito 2.

## Jeito 2 — Servidor (para a equipe usar de qualquer lugar)

Passo a passo para quem nunca contratou uma VPS: [docs/VPS.md](docs/VPS.md).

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
- Ao entrar no perfil, o servidor devolve uma sessão assinada (header `X-Perfil`). As coleções `cobrancas` e `recibos` não têm regra de acesso e só saem pelas rotas `/api/turbine/fin/*`, que conferem se as tags do perfil liberam "financeiro". Tags só mudam pelas rotas `/api/turbine/tags*` (exigem CEO).
- **Limite atual:** o bloqueio por tag vale no servidor para o **Financeiro** e para a gestão de tags/perfis. Conteúdos e Clientes são escondidos na tela, mas quem tem a conta Google da agência ainda consegue lê-los pela API. Se precisarem desse isolamento também, o próximo passo é login individual por pessoa.
- Excluir perfil: *Gerenciar perfis* → perfil → *Excluir este perfil* (com o código de um CEO).

---

## Estrutura

```
backend/pb_migrations/   estrutura do banco (coleções, campos, permissões)
backend/pb_hooks/        regras do servidor (perfis/código, sessão, financeiro, config do Google)
frontend/src/            app React
  App.jsx                layout + tela de Conteúdos
  components/            Kanban, Calendário, Lista, Clientes, Financeiro, Equipe, Perfis, Login, Atividade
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
