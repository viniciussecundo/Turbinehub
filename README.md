# Turbine Hub

App interno de organização da Turbine Tech. Roda **100% grátis no Cloudflare**: um único **Worker** serve o site (static assets) e a API (Hono), com banco no **D1** e arquivos no **R2**. Front-end próprio em React + Tailwind.

**Colocar no ar:** [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md), um passo a passo só pelo navegador.

**Regras do projeto, arquitetura, convenções, testes e histórico de decisões:** [CLAUDE.md](CLAUDE.md) — leia antes de mexer.

## Módulos
- **Conteúdos**: Kanban (Ideia → Criação → Revisão interna → Agendado → Postado), Calendário, Lista, artes, comentários e o feed "quem fez o quê".
- **Clientes**: ficha completa (contato, WhatsApp, Instagram, serviços, responsável, observações) e atalho para a **pasta de mídias no Google Drive** de cada cliente.
- **Financeiro**: recebimentos por cliente (em aberto, pago, atrasado) com comprovante, "repetir mês anterior" para mensalidades, recibos e despesas da agência, e o resumo do mês.
- **Agenda**: compromissos da equipe (reunião, entrega, gravação, prazo) + **datas do varejo** calculadas por ano (Carnaval, Páscoa, Mães, Pais, Black Friday, Natal…) com aviso de **quando começar a planejar** + posts agendados e vencimentos (para quem tem acesso). Visões "Próximos" e "Mês".
- **Equipe e tags (estilo Discord)**: CEOs criam tags (nome, cor e áreas liberadas) e distribuem para a equipe.

**Próximos:** Contratos.

## Acesso
1. **Conta Google da agência**: só os e-mails de `TURBINE_EMAILS` entram.
2. **Perfil + código** (estilo Netflix): cada pessoa tem o seu.
3. **Tags**: a 👑 **CEO** tem **3 vagas**, vê tudo e é a única que cria e distribui tags e autoriza novos perfis. O primeiro perfil criado vira CEO. Cada pessoa vê o que a tag base **@todos** libera, mais o que as tags dela liberam.

**Tudo é conferido no servidor:**
- Quem não tem a tag de uma área não recebe os dados dela pela API (Conteúdos, Clientes, Financeiro e Agenda).
- Artes e comprovantes só abrem com a sessão certa.
- Os códigos dos perfis são guardados com hash (HMAC), e 5 códigos errados bloqueiam o perfil por 5 minutos.
- As sessões ficam em cookies `httpOnly` assinados.

**Vídeos e mídias pesadas** ficam no Google Drive da agência; o Hub guarda o link das pastas.

## Desenvolvimento

Requer Node.js 22+.

```bash
npm install                 # raiz: API (hono) + wrangler
npm run build               # monta o site em frontend/dist
npm run dev                 # site + API em http://127.0.0.1:8788 (D1/R2 simulados em .wrangler/)
npm run deploy              # publica (o Cloudflare já faz isso sozinho a cada push na main)
npm test                    # teste de integração (rode com o banco vazio: apague .wrangler/state antes)
sh tests/rodar-tudo.sh      # TUDO: integração + testes de navegador (Playwright), com banco zerado a cada etapa
```

- Para mexer nas telas com recarregamento automático, deixe `npm run dev` rodando e, em outro terminal, rode `cd frontend && npm run dev`. O Vite (porta 5173) manda `/api` para o wrangler.
- No `npm run dev`, o login Google é trocado por um login de teste: `POST /api/auth/dev` com `DEV_LOGIN=1`. **Nunca** configure `DEV_LOGIN` no Cloudflare.
- Para ver só as telas com dados de exemplo, sem servidor: `cd frontend && VITE_DEMO=1 npm run dev`. Código de todos os perfis: `1234`.

## Estrutura
```
wrangler.jsonc              configuração do Worker (site, /api/*, ligações D1 e R2 pelo nome)
server/worker.js            entrada do Worker
server/app.js               rotas da API (login, perfis, tags, conteúdos, clientes, financeiro, backup)
server/lib.js               sessões, hash de códigos, validação, arquivos no R2
server/migracoes.js         estrutura do banco D1 (roda sozinha no primeiro acesso)
frontend/src/               app React (components/, lib/cfStore.js = cliente da API, lib/demoStore.js = modo demo)
tests/integracao.mjs        teste de integração (roda no GitHub Actions)
tests/e2e/                  testes de navegador (Playwright) — fluxo completo, agenda, avisos, celular, marcações
docs/CLOUDFLARE.md          como publicar
```

## Personalizar
- **Cores da marca:** `frontend/src/index.css` (bloco `@theme`).
- **Etapas e formatos dos conteúdos:** `frontend/src/lib/constants.js` e `SPEC_CONTEUDO` em `server/app.js`.
- **Mudanças no banco:** nunca edite uma migração que já rodou. Adicione uma nova no fim da lista em `server/migracoes.js`.
- **Nova área liberável por tag:** inclua o nome em `AREAS` (`server/lib.js` e `frontend/src/lib/constants.js`).

## Fluxo de trabalho
1. Crie uma branch e abra um Pull Request. O CI builda o site e testa a API num Cloudflare local.
2. CI verde → merge na `main` → o Cloudflare (Workers Builds) publica sozinho.
