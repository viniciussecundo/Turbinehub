# Colocar o Turbine Hub no ar (VPS)

Uma VPS é um computador alugado na internet, ligado 24h. O ChatGPT (ou o Claude) não cria a VPS. Vocês contratam o servidor e depois a IA guia cada comando. Custo típico: **R$ 25 a R$ 60/mês**.

## 1. Contratar
Qualquer uma serve. Sugestões com data center no Brasil ou boa latência:
- **Hostinger VPS (KVM 1 ou 2)** — tem o modelo pronto **"Coolify"** na instalação, o caminho mais fácil.
- Contabo, Hetzner, Magalu Cloud, DigitalOcean.

Configuração mínima: 1 vCPU, 2 GB de RAM, 40 GB de disco, **Ubuntu 24.04**. Os vídeos ficam no Google Drive, então o disco da VPS não precisa ser grande.

## 2. Caminho fácil: Coolify (painel visual, sem terminal no dia a dia)
1. Na Hostinger, escolha o sistema **"Ubuntu 24.04 com Coolify"**. Em outra empresa, acesse por SSH e rode o instalador do site oficial `coolify.io`.
2. Abra `http://IP-DA-VPS:8000` e crie o login do Coolify.
3. **+ New Resource → Public/Private Repository (GitHub)** → este repositório, branch `main`. Tipo de build: **Dockerfile**.
4. Em **Environment Variables**, adicione:
   - `PB_ADMIN_EMAIL` e `PB_ADMIN_PASSWORD` (dono do painel `/_/`)
   - `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (veja [LOGIN-GOOGLE.md](LOGIN-GOOGLE.md))
   - `TURBINE_EMAILS` = e-mail Google da agência
5. Em **Storages**, crie um volume persistente para `/pb/pb_data` (banco + comprovantes). **Sem isso, os dados somem a cada deploy.**
6. Em **Domains**, coloque o domínio (ex.: `hub.suaagencia.com.br`). O Coolify gera o HTTPS sozinho. No seu provedor de domínio, crie um registro **A** apontando para o IP da VPS.
7. Deploy. Ative **"Auto deploy"** para atualizar sempre que algo entrar na `main`.
8. No Google Cloud, adicione `https://hub.suaagencia.com.br/api/oauth2-redirect` como URI de redirecionamento.

## 3. Backup (obrigatório)
No painel `/_/` → **Settings → Backups**: ative o backup automático diário. Em **Settings → Files storage**, um S3 externo (Backblaze B2, Cloudflare R2) guarda as cópias fora da VPS por centavos.

## 4. Primeiro acesso
1. Entre com a conta Google da agência.
2. Crie o primeiro perfil: ele vira 👑 CEO automaticamente (são 3 vagas de CEO).
3. Os outros perfis são criados com a autorização (código) de um CEO, que depois dá as tags na área Equipe.

## Pedindo ajuda à IA
Cole este arquivo na conversa e diga em qual passo travou, com a mensagem de erro. Nunca cole senhas, chaves do Google ou o `GOOGLE_CLIENT_SECRET` no chat.
