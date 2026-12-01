# Colocar o Turbine Hub no ar — Cloudflare (grátis)

Tudo pelo navegador, sem terminal. Leva uns 30 minutos.
Os nomes dos botões podem mudar um pouco: se não achar, mande um print.

**Ao final você terá:** o Hub em `https://turbinehub.SUA-CONTA.workers.dev`, com login pela conta Google da agência.

---

## Parte 1 — Banco de dados e arquivos (Cloudflare)

Entre em **dash.cloudflare.com**.

### 1.1 Banco de dados (D1)
1. Menu da esquerda: **Storage & Databases → D1**.
2. **Create database** → nome: `turbinehub` → **Create**.

### 1.2 Arquivos — artes e comprovantes (R2)
1. Menu da esquerda: **R2 Object Storage**.
2. Na primeira vez ele pede para ativar o R2 e pode pedir um cartão. **Não cobra nada** até 10 GB (vocês vão usar bem menos).
3. **Create bucket** → nome: `turbinehub` → **Create**.

---

## Parte 2 — Publicar o site (Cloudflare Workers)

1. Menu da esquerda: **Workers & Pages → Create**.
2. **Import a repository** (Importar um repositório / "Import an existing Git repository").
3. Conecte o **GitHub** e escolha o repositório **Turbinehub**.
4. Configuração:
   - **Project name:** `turbinehub` (tem que ser exatamente esse)
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
5. **Deploy**. Espere uns 2–3 minutos.
6. Anote o endereço que aparecer, ex.: `https://turbinehub.SUA-CONTA.workers.dev`.

O banco (`turbinehub`) e os arquivos (`turbinehub`) da Parte 1 são ligados **sozinhos pelo nome** (arquivo `wrangler.jsonc`). Não precisa configurar nada.

---

## Parte 3 — Login com Google (Google Cloud)

Entre em **console.cloud.google.com** com a conta Google da agência.

1. No topo, **Selecionar projeto → Novo projeto** → nome `Turbine Hub` → **Criar**.
2. Menu: **APIs e serviços → Tela de permissão OAuth** (ou "Google Auth Platform").
   - Tipo de usuário: **Externo**.
   - Nome do app: `Turbine Hub`; e-mails de suporte: o da agência.
   - Em **Usuários de teste**, adicione o e-mail Google da agência.
3. Menu: **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**.
   - Tipo: **Aplicativo da Web**.
   - **URIs de redirecionamento autorizados** → adicionar:
     `https://SEU-ENDERECO.workers.dev/api/auth/callback`
     (troque pelo endereço da Parte 2, passo 6)
   - **Criar**. Vai aparecer o **ID do cliente** e a **Chave secreta**. Deixe essa janela aberta.

> Nunca mande a chave secreta no chat, WhatsApp ou e-mail. Ela vai só no Cloudflare.

---

## Parte 4 — Variáveis do site (Cloudflare)

Volte ao projeto no Cloudflare: **Workers & Pages → turbinehub → Settings → Variables and Secrets → Add**.
Adicione as 4 abaixo (escolha o tipo **Secret** nas que estão marcadas):

| Nome | Valor | Tipo |
|---|---|---|
| `TURBINE_EMAILS` | o e-mail Google da agência (se for mais de um, separe por vírgula) | Text |
| `GOOGLE_CLIENT_ID` | o ID do cliente (Parte 3) | Text |
| `GOOGLE_CLIENT_SECRET` | a chave secreta (Parte 3) | **Secret** |
| `SESSION_SECRET` | uma senha longa inventada na hora, **40+ letras e números** (não precisa decorar) | **Secret** |

Ao salvar cada uma, o Cloudflare já publica de novo sozinho (se perguntar, confirme **Deploy**).

---

## Parte 5 — Primeiro acesso
1. Abra `https://SEU-ENDERECO.workers.dev`.
2. **Entrar com a conta Google da Turbine**.
3. Crie o primeiro perfil: ele vira **👑 CEO** automaticamente.
4. Crie os perfis dos outros sócios (com o seu código de CEO) e marque **CEO** neles em **Equipe**.
5. Crie o perfil da designer e dê a tag **Design**.

O banco se cria sozinho no primeiro acesso.

---

## Atualizações
Tudo que entra na branch `main` do GitHub vai para o ar sozinho em ~2 minutos.

## Backup (grátis)
- **Automático:** o D1 guarda sozinho o histórico dos últimos dias (*Time Travel*). Se algo for apagado sem querer, me chame: a volta para um momento anterior é feita com um comando, e eu guio.
- **Mensal (1 minuto):** no Hub, um CEO abre **Equipe → ⬇ Baixar backup dos dados** e salva o arquivo numa pasta "Backups Turbine Hub" no Google Drive.
- As artes e comprovantes ficam no R2 e não entram nesse arquivo; as artes finais já ficam no Drive de vocês.

## Limites do plano grátis (sobra muito para 4–10 pessoas)
- 100 mil acessos ao Worker por dia (o app usa algumas centenas por pessoa por dia).
- Banco: 5 GB. Arquivos: 10 GB.

## Deu erro?
| Mensagem | O que fazer |
|---|---|
| "O login com Google ainda não foi configurado" | Falta `GOOGLE_CLIENT_ID` (Parte 4) |
| "Este e-mail não tem acesso" | O e-mail não está em `TURBINE_EMAILS`, ou não é usuário de teste no Google (Parte 3) |
| Página do Google com `redirect_uri_mismatch` | O endereço da Parte 3 não é exatamente `https://…workers.dev/api/auth/callback` |
| "Banco D1 não está ligado" | O banco não se chama exatamente `turbinehub` (Parte 1) |
| "SESSION_SECRET não configurado" | Falta a variável `SESSION_SECRET` (mínimo 16 caracteres) |
| "Armazenamento de arquivos não está ligado" | O bucket R2 não se chama exatamente `turbinehub` (Parte 1) |
| A publicação falhou no Cloudflare | Mande um print do log da aba **Deployments / Builds** |
