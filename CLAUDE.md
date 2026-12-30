# Turbine Hub — regras do projeto (leia antes de qualquer tarefa)

Este arquivo é a "memória" do projeto. Ele é carregado automaticamente pelo Claude Code em toda sessão.
**Mantenha-o atualizado**: ao terminar uma entrega que muda arquitetura, regras, telas ou o jeito de publicar,
atualize as seções correspondentes (principalmente **2. O que é**, **5. Migrações**, **10. Histórico** e **11. Pendentes**) no mesmo PR.

---

## 1. Quem é o cliente e como falar com ele

- **Turbine Tech**: agência de marketing digital (redes sociais, conteúdo, tráfego pago Google/Meta) para o **varejo**
  (supermercados, atacarejos, farmácias). Clientes reais citados: Mercado Padrão (Largo do Aarão), Super Pac, Farma Pac.
- **Equipe**: 3 sócios (fazem de tudo) + 1 designer digital (artes e identidade visual). Pode crescer.
- O usuário (Vinícius, sócio) **não é programador**. Usa muito o **celular**, manda **prints**.
- **SEMPRE responder em português do Brasil** — inclusive mensagens curtas de andamento e respostas a avisos
  automáticos (CI, notificações). Ele já pediu isso 2× ("SEMPRE EM PORTUGUÊS").
- Tom: objetivo, profissional e acessível; respostas práticas e prontas para uso.
- Quando ele precisar mexer em painel (Cloudflare, Google, GitHub): **uma tela de cada vez**, com o nome exato dos
  botões, pedindo print do resultado. Nada de "siga o guia" genérico.
- **Nunca** peça para ele colar senhas/chaves no chat. Segredos vão direto no painel do Cloudflare.
- Ele não gostou de avatares gerados em pixel art (descartados). Fotos de perfil: ele mesmo envia e sobe pelo app.
- **"Não mexa ainda" = só análise.** Quando ele pede para analisar/ter uma ideia, responder com proposta + perguntas e **não
  tocar no código** (nem commit) até ele dizer "pode fazer"/"faça". Ele já reclamou ("Não mexa em código ainda").
- **Basear as ideias em apps que já existem** (pedido dele): antes de propor uma tela, citar referências do mercado e dizer
  de qual app veio cada ideia (ex.: finanças → Mobills, Organizze, YNAB, Profit First, Conta Azul; tarefas → Notion, Trello).
- **Layout simples e fácil de interpretar** — nada que exija análise complexa. Frases prontas ("cada sócio tira R$ X"),
  barras de progresso, cores com papel fixo; números complicados ficam escondidos ou explicados em uma linha.
- Ele às vezes manda **arquivos** (ex.: `.md` com política financeira, conversas do ChatGPT) como base de ideias: ler tudo,
  usar os números dele nos exemplos e apontar riscos (ex.: MEI não permite sócios → contador).
- Para mostrar uma ideia antes de programar, dá para publicar uma **página/simulador avulso** (Artifact), fora do app.

## 2. O que é o Turbine Hub

App interno da agência (tipo Notion "com a cara deles"). **No ar em**
`https://turbinehub.agencia-turbinetech.workers.dev` (plano grátis do Cloudflare).

Áreas (módulos) — cada uma pode ser liberada por **tag**:

| Área | id | O que tem |
|---|---|---|
| Conteúdos | `conteudos` | Kanban (Ideia → Criação → Revisão interna → Agendado → Postado; **só "Quem posta" (social media) arrasta** o card, usa "Mover para" no celular ou muda a etapa pela ficha — servidor recusa os outros; sem "Quem posta" qualquer um move), **Calendário** (etiqueta na **cor da pessoa que faz** — `quemFaz()`: a 1ª etapa é de quem distribui, ex. Maria "comunicar", e a cor é de quem ela escolheu em seguida (1ª pessoa diferente dela); só uma pessoa → ela; sem etapas → Quem posta; faixa à esquerda = cor do cliente). **A cor da pessoa vale no projeto todo**: filete à esquerda do card do Kanban, da linha da Lista e dos itens de conteúdo da Agenda (posts e aprovação = `quemFaz()`/Quem posta; etapas = a pessoa da etapa), sempre com uma **bolinha na cor do cliente** ao lado do nome do estabelecimento, Lista (coluna "Com quem"); **🔁 Fluxo de produção**: etapas **em ordem**, cada uma com pessoa + tarefa + **data de entrega** (a mesma pessoa pode ter várias etapas; **"Ao mesmo tempo que a anterior"** faz etapas correrem juntas — o bastão só segue quando todas terminam; modelos por formato, ex. Reels: Roteiro → Captação → Edição → Legenda; "📅 Distribuir prazos" = última etapa 2 dias úteis antes da publicação, cada anterior 1 dia útil antes). Quem termina clica **📤 Entregar e passar para…** (recado opcional) e o bastão vai para a próxima; **↩️ Pedir ajuste** devolve a etapa com o motivo. Depois da última etapa, **Quem posta analisa e clica ✅ Aprovar e agendar** (pode ajustar a data de publicação) ou pede ajuste na etapa; depois posta. Resumo do fluxo pedido pelo usuário: social media planeja e dita prazos/sobe o bruto → cai para 1 ou mais pessoas → cada uma **aceita**, faz e sobe o editado → volta para a social media **aprovar** → agenda/posta. O fluxo muda o quadro sozinho (1ª entrega → Criação; tudo entregue → Revisão interna; ajuste → volta para Criação). Card mostra **▶ Nome(s) · entregues/total** (na vez) ou **🔍 Aprovar**. A **data da frente do card** é o prazo que importa agora (`prazoDaVez()` em `lib/fluxo.js`): 📦 entrega da etapa na vez → 🔍 data para aprovar (1 dia útil antes) → 📅 publicação (sem fluxo, ou já agendado/postado); o selo de urgência do card segue essa data. **Qualquer pessoa pode começar**: quem cria um post sem etapas e escolhe outra pessoa em "Quem posta" entra sozinha como etapa "Criação" (com a opção "✅ Já terminei — mandar direto para X aprovar"). **📥 Requisições para você** no topo (uma linha com "Ver"; aberta, permite aceitar a demanda; mostra "▶ Já é a sua vez" ou "⏳ Na fila"), arquivos **bruto / resultado / arte final** com prévia — **várias mídias por caixa** (escolher vários de uma vez; o 1º vira o principal, os outros são extras com miniatura e ×; sobem **um por vez**, até 95 MB cada, com "Enviando 2 de 5…" no botão Salvar; **ZIP e RAR nas três caixas**), **capa em todo card** (miniatura da 1ª mídia que dá para ver: Arte final → Resultado → Bruto; selos "🎬 Vídeo", de qual caixa veio e "+N"; arquivo que não abre vira um quadro com ícone e nome), **prévia em tela cheia** ao tocar no arquivo, também antes de salvar (desliza para o lado, baixa, e no ZIP lista o que tem dentro), **Duplicar** (no rodapé da ficha: mesma demanda para um ou mais clientes; a cópia começa em Ideia, etapas por fazer, datas passadas em branco, sem link do post nem tráfego; arquivos vão junto se marcado, copiados de verdade no R2), **🗑️ limpeza automática** (Bruto, Resultado e Arte final saem 60 dias depois da publicação; ficam a capa, o selo "Só a capa" e "foi removido em DD/MM"; aviso de 7 dias com baixar; **📌 Guardar para sempre** para qualquer pessoa; nunca sai de post não publicado nem com anúncio em andamento), **📄 PDF para o cliente** (botão no topo de Conteúdos e no card do cliente: 📅 Planejamento ou ✅ O que foi publicado; período, escolher posts, artes, legendas e recado; calendário do mês + post a post; no celular "Enviar para o cliente" abre o compartilhar → WhatsApp), links Drive/Canva/post, comentários com **@nome**, filtro de **período**, modo **compacto**, selos de **urgência**, **📅 Na agenda** (compromissos vinculados + "Marcar na agenda") |
| ↳ 🚀 Tráfego | (dentro de Conteúdos) | **Papéis por tag**: só quem tem a tag **Social media** (`social`) ou é CEO pode ser "Quem posta" e mover para **Agendado/Postado** (hoje a Maria). Do **Agendado** em diante, a social media (ou CEO) decide se o post vai para tráfego: **🚀 Mandar para tráfego** (para quem tem a tag **Tráfego pago** (`trafego`), hoje o Yury; canais Meta Ads / Google Ads / Impulsionar; verba e recado opcionais). Quem cuida do tráfego (ou CEO): **✅ Aprovar para tráfego** → **🟢 Anúncio no ar** (link, começa, termina) → **⏹ Encerrar**; **↩️ Pedir ajuste** volta para a social media, que clica **🚀 Ajustei: reenviar**. Nem todo post vai para tráfego (opcional). Visão **🚀 Tráfego** em Conteúdos, com duas abas: **Quadro** (colunas Peças em produção · Para aprovar · Ajuste · Aprovado · No ar · Encerrado) e **🎯 Campanhas** (nome, cliente, objetivo, canais, verba total, início/fim com barra de prazo, situação Planejando/No ar/Encerrada, anotações e a lista de **peças** com a etapa de cada uma; "+ Juntar post do tráfego"; a ficha do post tem o seletor 🎯 Campanha para quem é do tráfego — ideia do Gerenciador de Anúncios da Meta, Campanha → Anúncios). **🎨 Pedir peça** (só tag Tráfego pago/CEO — pedido de criativo do Monday/Asana): cliente, quem faz, tipo (Arte/Vídeo/Carrossel/Story/Copy), formato, objetivo, prazo, canais, campanha, briefing e link; vira uma demanda normal (requisição → aceitar → entregar) com o tráfego como "Quem posta"; no fim **o tráfego aprova a peça** ("✅ Aprovar peça" no fluxo; ajuste = "↩️ Pedir ajuste" na etapa) e ela vai direto para **Aprovado** no tráfego, sem Agendado/Postado. Peça de anúncio: selo 🎨 no card, **some do Kanban depois de aprovada**, **não entra no Calendário** nem na meta da semana (`ehAnuncio()`/`anuncioForaDoKanban()`). Selo no card, pedido aparece em **📥 Requisições** de quem cuida do tráfego e na Agenda ("Aprovar para tráfego", "Ajuste do tráfego", "Anúncio termina"). Regras em `lib/trafego.js` |
| Clientes | `clientes` | Ficha (contato, WhatsApp, Instagram, serviços, responsável, pasta do Drive, observações); quem também tem `financeiro` vê os **contratos** do cliente na ficha e o selo de renovação no card |
| Financeiro | `financeiro` | Abas **Visão geral** (recebimentos do mês por dia/empresa, resultado do mês, caixa e reserva, faturamento recorrente × meta, sobra prevista ÷ sócios, peso de cada cliente, renovações em 60 dias, últimos 6 meses), **Recebimentos** (cobranças aberto/pago/atrasado, comprovante), **Despesas** (recibos; categoria "Pró-labore" = retirada dos sócios) e **Contratos** (contrato de cada cliente: serviço, valor, dia do pagamento, início, **renovação**, reajuste, situação, PDF, detalhes + **despesas fixas** + **tabela de preços** com planos e avulsos). **📥 Importar** (planilha CSV de outro app, ex. relatório do Mobills — ideia do "importar extrato" do Mobills/Organizze/Conta Azul): lê `tipo;data;descricao;valor;categoria;cliente` (data DD/MM/AAAA ou AAAA-MM-DD, vírgula decimal, valor negativo = despesa), mostra tudo para revisar, liga cada recebimento a um cliente (cria os que faltam), desmarca o que "parece já lançado" e o servidor não duplica (`POST /api/fin-importar`; a coluna `cliente` manda sobre a descrição, e duas linhas iguais na planilha são dois lançamentos — campo `vez`; regras em `lib/importar.js`). Categorias de despesa: as do `CATEGORIAS` em `server/app.js` **têm que bater** com `CATEGORIAS_DESPESA` do front (só acrescentar no fim). **⚡ Gerar mês** lança as cobranças dos contratos ativos e as despesas fixas (sem duplicar; contrato que começa depois do dia do pagamento só cobra no mês seguinte, e a tela avisa). **📸 Quadro** = faturamento por dia para print. **⚙ Metas**: caixa inicial, meses de reserva, meta mensal, nº de sócios. Nenhum valor vem pré-cadastrado (os dados mudam; a equipe lança pelo app). **🎯 Estratégia — só CEOs** (o servidor recusa os outros, mesmo com a tag do Financeiro), baseada na política de distribuição do usuário e em apps do mercado: **Para onde vai o dinheiro do mês** (Planejado = contratos − despesas fixas; Realizado = recebido − despesas lançadas, retiradas × combinado e botão **📥 Guardar nos potes**), divisão em % (padrão **40% sócios / 30% reserva / 30% reinvestimento / 0% impostos**, precisa somar 100%; com a reserva cheia a parte dela vai para o destino escolhido), **Potes da empresa** (Reserva com meta = meses de despesas, Reinvestimento, Impostos; saldo = saldo inicial + entradas − saídas, botões − Tirar / + Pôr, lista de movimentos — ideia do YNAB/Profit First), **Limite de gastos** por categoria no mês (barra verde → âmbar em 80% → vermelha ao estourar, aviso no topo, sugestão pela média de 3 meses — Mobills/Organizze), **Objetivos do reinvestimento** (o saldo do pote enche os objetivos na ordem, "faltam N meses", prazo, ↑ prioridade, **✅ Comprei** tira do pote — Objetivos do Mobills/Nubank), avisos (dia da retirada, revisão das % a cada 3 meses, teto do MEI R$ 6.750/mês), **E se…?** (faturamento, gasto novo e % mudam na hora; só as % são salvas) e **Próximos 12 meses** (ritmo de clientes novos × valor médio; acima do teto do MEI usa ~6% de imposto no lugar do DAS — estimativa, confirmar com o contador) |
| Agenda | `agenda` | **📅 Minha agenda** (particular: **minhas etapas do fluxo** — ▶ "Sua vez" com botão 📤 para entregar direto, ⏳ "Na fila · depois de Fulano"; 🔍 "Aprovar e agendar" para quem posta; tarefas próprias/recebidas, eventos da equipe; bloco **⚠️ Atrasados** no topo) e **👥 Agenda da equipe** (etapas de todo mundo com avatar, reuniões, eventos, capturas de mídia); filtro "Produção (entregas)"; datas do varejo com "💡 Planejar"; vínculo opcional com conteúdo |
| Equipe | (sempre visível) | Tags estilo Discord, membros, CEO (3 vagas), foto do perfil, botão de backup (CEO), **Espaço dos arquivos** (CEO: medidor de 10 GB, "Conferir e ligar" a limpeza, pausar). **O selo 👑 CEO só aparece para quem é CEO** (pedido do usuário: visual igualitário); na tela "Quem está usando?" ninguém tem selo de CEO. As permissões continuam iguais por trás |

**Gamificação leve** (`lib/gamificacao.js` + `components/Gamificacao.jsx`, tudo calculado do que já existe): **☀️ dias seguidos no Hub**
(chip na barra do topo; tocar abre o **ranking que todos veem**; 1ª entrada do dia → confete + aviso verde "Bom dia!"; o **dia vira
às 6h de Brasília**; com 7+ dias o ☀️ vira 🔥; o servidor grava em `POST /api/presenca`), **🎯 meta da semana** (20 posts publicados
de segunda a domingo, barrinha no topo de Conteúdos, confete 1× por semana ao bater — `META_SEMANAL`) e **🔥 entregas seguidas no
prazo** (pessoal, selo na Minha agenda; etapa atrasada zera; aviso a cada nova entrega no prazo e confete a cada 5). Avisos de
comemoração usam `tipo: 'conquista'` em `Alertas.jsx` (verde, somem em 6 s). Confete respeita "reduzir movimento".

Recursos transversais: feed "Atividade da equipe" agrupado por pessoa/dia (sem flood; no computador dá para **minimizar**
numa barrinha lateral, lembrado no navegador; abaixo de 1600 px **começa minimizado** para as 5 etapas do Kanban caberem), **pop-ups ao vivo** (checagem a cada 10 s; tocar no aviso abre o feed e
**destaca a atividade**; tocar numa atividade **não abre** o post, só faz o card **brilhar** no quadro, e a pessoa abre se quiser) com destaque laranja **"📣 Para você"** para quem foi marcado/mencionado/envolvido,
"(N)" no título da aba, lembrete diário de entregas, **modo noturno**, layout mobile com barra inferior + botão "+".

## 3. Acesso e permissões (regra de negócio)

1. **Conta Google da agência** (cookie `th_conta`): só e-mails da variável `TURBINE_EMAILS` entram.
2. **Perfil + código** estilo Netflix (cookie `th_perfil`). Código guardado com HMAC (`codigo_hash`);
   5 erros seguidos bloqueiam o perfil por 5 min **em qualquer rota** — sempre conferir código com `conferirCodigo()`
   (`server/app.js`), nunca com `confereCodigo()` direto. A sessão leva a "versão" do código (o sal): **trocar o código tira
   os outros aparelhos** daquele perfil.
3. **Tags** (estilo Discord): cada tag libera áreas. Permissões da pessoa = tag base **@todos** + tags dela.
   - **CEO**: máximo **3 vagas**, vê tudo, cria/edita tags, dá/tira tags, autoriza novos perfis, redefine código,
     baixa backup. O **primeiro perfil criado vira CEO**. Nunca pode ficar sem CEO.
   - @todos começa liberando `conteudos` e `agenda`.
4. **Tudo é checado no servidor** (`exigir(c, area)` em `server/app.js`). O front só esconde; a segurança é a API.
5. Agenda particular: evento `escopo='pessoal'` só sai do servidor para o **dono** e para **quem enviou** (`autor`).
   Para os outros retorna 404 (ler/editar/excluir). A atividade "enviou uma tarefa para…" é gravada com `privada = 1`: o título só
   aparece no feed de quem enviou e de quem recebeu (nem CEO vê).
6. Arquivos (artes, brutos, comprovantes, fotos) só abrem com sessão válida e área liberada.
7. Financeiro: valores (contratos, cobranças, despesas) só com a tag `financeiro`. A **🎯 Estratégia** (porcentagens, potes,
   limites, objetivos) exige `financeiro` **e** ser CEO (`exigirEstrategia()`); o `GET /fin-config` não devolve essas chaves.
8. **Papéis do fluxo** (`temTag()` em `server/app.js`, CEO conta como todos): Agendado/Postado e "Quem posta" exigem a tag
   `social`; mandar para tráfego = social media que é Quem posta (ou qualquer uma se não houver) ou CEO; aprovar/no ar/encerrar/pedir
   ajuste = a pessoa escolhida no pedido (tag `trafego`) ou CEO. Pedir peça, criar/editar/excluir campanha e ligar post à campanha = tag `trafego` ou CEO. CEO também move o card e aprova o fluxo.
   As tags `social` e `trafego` são papéis: **não podem ser excluídas** (dá para mudar nome/cor).
   **Excluir perfil** só sem trabalho em aberto (etapa por entregar ou tráfego não encerrado); etapas já entregues por quem saiu ficam no histórico.
9. Limpeza automática: ver o espaço, ligar, confirmar e pausar = só CEO; 📌 guardar = qualquer pessoa com `conteudos`. Começa **desligada**: nada sai até um CEO conferir a lista.
10. Backup (`GET /api/backup`) e gestão de tags/equipe: só CEO (`exigirCEO()`).

## 4. Arquitetura

- **Cloudflare Worker** único (`wrangler.jsonc`, nome `turbinehub`): serve o site (static assets de `frontend/dist`)
  e a API em `/api/*` (`run_worker_first`).
- **API**: Hono em `server/app.js` (rotas), `server/lib.js` (sessão, HMAC, validação `limpar()`, R2, Range),
  `server/migracoes.js` (banco), `server/limpeza.js` (limpeza automática), `server/worker.js` (entrada + **Cron Trigger** diário às 3h17 de Brasília, `triggers` no `wrangler.jsonc`).
- **Banco**: Cloudflare **D1** (SQLite), binding `DB`, banco `turbinehub`.
- **Arquivos**: Cloudflare **R2**, binding `ARQUIVOS`, bucket `turbinehub`. Limite **95 MB por envio**
  (o Worker aceita até 100 MB). Vídeos maiores → link do Drive. Servimos com **Range** (o iPhone exige para tocar vídeo).
  - **Envio de arquivo dos Conteúdos vai puro** (o corpo do envio é o arquivo, sem formulário): `POST /conteudos/:id/arquivo/:campo?nome=` (principal)
    e `POST /conteudos/:id/anexos?campo=&nome=` (extra), direto para o R2 com `receberArquivo()`. Formulário (`parseBody`) carrega tudo na
    memória do Worker (128 MB) — só para arquivos pequenos (foto 3 MB, comprovante 10 MB). O front salva o post primeiro e sobe um arquivo por vez.
- Bindings são ligados **pelo nome** no `wrangler.jsonc` (sem IDs).
- **Front-end**: React 19 + Vite + Tailwind 4 em `frontend/`. Sem roteador: `App.jsx` controla a área ativa.
  - `lib/api.js` escolhe o "motor": `cfStore.js` (API real, padrão) ou `demoStore.js` (dados no navegador;
    `VITE_DEMO=1` ou `build:demo`). **Os dois têm a mesma interface** — ao criar função nova no cfStore, crie no demoStore.
  - Atualização "ao vivo": `GET /api/versao` a cada 10 s (só com a aba visível); se mudou, recarrega `GET /api/tudo`.
    Toda escrita no servidor chama `bumpVersao(db)`. Só o `carregarTudo()` marca a versão como vista (se a carga falhar, tenta de novo em 10 s).
- **Variáveis/segredos** (painel Cloudflare → Workers & Pages → turbinehub → Settings → Variables and Secrets):
  `SESSION_SECRET` (secret, 40+ caracteres; trocar desloga todos), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (secret),
  `TURBINE_EMAILS`. **Nunca** configurar `DEV_LOGIN` em produção. `keep_vars: true` preserva as do painel no deploy.
- **Rotas da API** (todas em `server/app.js`, prefixo `/api`): `auth/*` (Google, `auth/dev` só local), `perfis/*` (entrar,
  criar, código, foto, CEO), `tags`, `tudo` (carga inicial) e `versao` (ao vivo), `clientes`, `conteudos` (+ `aceitar`,
  `entregar`, `devolver`, **`duplicar`** (POST `{cliente, arquivos}`, um cliente por pedido; peça de anúncio só tag `trafego`/CEO), **`trafego`** (POST pedir · DELETE tirar · POST `trafego/:acao` aprovar/ajuste/no_ar/encerrar/campanha), **`anuncios`** (POST: tráfego pede peça), **`campanhas`** (POST/PATCH/DELETE; excluir solta as peças), comentários, arquivos, **`guardar`** (POST `{guardar}`), **`anexos`** = arquivos extras de cada caixa), `eventos` (agenda), `atividades`, `presenca` (sequência de dias),
  `fin/:col` (cobrancas, recibos, contratos, fixas, servicos) + `fin-gerar` + **`fin-importar`** + `fin-config`, **`estrategia`**,
  **`potes/movimentos`**, **`potes/guardar-mes`**, **`objetivos`** (+ `/:id/concluir`), **`limpeza`** (GET espaço + lista; POST `{ligar, ids}` até 15 por vez), `conta` (conta Google logada), `backup`, `saude`.
- Login Google: redirect URI `https://turbinehub.agencia-turbinetech.workers.dev/api/auth/callback`
  (Google Cloud → Clientes OAuth; app em modo teste com o e-mail da agência como usuário de teste).

### Mapa de arquivos do front

| Arquivo | Papel |
|---|---|
| `App.jsx` | Login → seleção de perfil → Hub; topo, navegação (`MODULOS`, `setModulo()`), filtros de Conteúdos, feed, alertas, modais; `trocarLocal()`/`emSegundoPlano()` (resposta na hora), `EsqueletoTela` |
| `components/Login.jsx` | Tela de entrar com a conta Google da agência |
| `components/Clientes.jsx` | Cards e ficha do cliente (contatos, atalhos WhatsApp/Instagram/Drive; contratos para quem tem Financeiro) |
| `components/Shell.jsx` | `useCelular()`, `BarraInferior`, `Fab` (botão "+"), `ICONES` (SVG) |
| `components/ui.jsx` | `Modal` (`cheia`: tela inteira no celular; abre/fecha animado e fecha arrastando no celular), `Esqueleto`, `animarEntrada(el, lado)`, `FundoParallax`, `Avatar` (tamanhos `xs`/`sm`/`md`), `PilhaAvatares` (fotos empilhadas de quem está envolvido, com "+N" — usada no Card, Agenda, Lista e Calendário), `Modal`, `Campo`, `inputCls`, `TagChip`, `clicavel()` (acessível por teclado), `ProtegeErro` (erro numa janela mostra aviso + Fechar em vez de tela preta) |
| `components/ConteudoModal.jsx` + `ArquivoBox.jsx` | Ficha da demanda (pessoas/tarefas, 3 caixas de arquivo com prévia e **vários arquivos por caixa**: principal + extras) |
| `components/Kanban.jsx`, `Card.jsx`, `Calendario.jsx`, `Lista.jsx` | Visões de Conteúdos (no celular o Kanban mostra uma etapa por vez) |
| `components/Agenda.jsx` | Minha agenda / Agenda da equipe, modal de evento/tarefa |
| `components/Atividade.jsx`, `Alertas.jsx` | Feed agrupado e pop-ups |
| `components/DuplicarModal.jsx` | Janela "Duplicar para outro cliente" (marca clientes ativos e copia um por vez) |
| `lib/limpeza.js` + `components/Limpeza.jsx` | Regra dos 60 dias (`dataLimpeza()`, `dataAutomatica()`; **o servidor usa o mesmo arquivo**), aviso de 7 dias, 📌 na ficha e Espaço dos arquivos (CEO) |
| `lib/pdfCliente.js` + `components/PdfCliente.jsx` | PDF para o cliente, feito no aparelho com **jsPDF** (só baixa quando gera). **Nunca incluir** equipe, prazos internos, comentários, verba, peça de anúncio nem material bruto. A fonte do PDF não tem emoji: `criarTexto()` desenha cada um como imagem; medir texto sempre com `T.medir()` |
| `components/Requisicoes.jsx` | Painel "📥 Requisições para você" (aceitar demanda) no topo de Conteúdos |
| `components/Equipe.jsx`, `Perfis.jsx` | Tags/membros/CEO/foto/**cor da pessoa** (CEO escolhe em Equipe → nome → "Cor da pessoa"; paleta `CORES_PESSOA` em `constants.js`, texto legível por `corTexto()`); tela "Quem está usando?" |
| `lib/trafego.js` + `components/TrafegoBloco.jsx` + `TrafegoQuadro.jsx` | Regras/etapas do tráfego (`trafegoDe()` defensivo, `concluido()`/`encerrado()` = trabalho terminado, contando peça de anúncio aprovada: use em vez de comparar `status` na mão, `ehSocial()`, `ehTrafego()`), bloco 🚀 Tráfego da ficha e a visão 🚀 Tráfego |
| `components/FluxoEtapas.jsx` | Bloco "🔁 Fluxo de produção" da ficha (etapas, entregar, pedir ajuste, distribuir prazos) |
| `lib/fluxo.js` | `grupos()`/`indicesNaVez()`/`estadoFluxo()` (quem está na vez), `quemFaz()` (cor do Calendário), `MODELOS_FLUXO`, `distribuirPrazos()`, `precisaRevisar()`, `prazoRevisao()`, `prazoDaVez()`/`urgenciaDaVez()`/`nivelPrazo()` (prazo que importa agora: card, Lista, contador do topo e filtro usam o **mesmo**) — **fonte única** do fluxo |
| `lib/prazo.js` | `participantes()`, `ehMinha()`, `aguardandoMeuAceite()`, `haQuanto()`, `dataHora()`, `urgencia()` (da publicação), `urgenciaData()`, `urgenciaPara(c, eu)` (usa a **minha data de entrega** se houver), `minhaEntrega()`, `diasUteisAntes()` (pula sábado/domingo), `fimDeSemana()` — **fonte única** dessas regras |
| `lib/periodo.js` | Filtro de período |
| `lib/importar.js` | Regras do 📥 Importar: `clienteDaLinha()`, `repetidas()`, `numerarIguais()` |
| `lib/gamificacao.js` + `components/Gamificacao.jsx` | `diaHub()`, `seqLogin()`, `rankingLogin()`, `sequenciaEntregas()`, `progressoSemana()`, `META_SEMANAL`, `confete()`; `SequenciaLogin` (chip + ranking), `MetaSemana`, `SeloEntregas` |
| `lib/financas.js` | `calcular()` (todos os números do Financeiro), `renovacao()` (selo de renovação), `dataNoMes()`; estratégia: `dividir()`, `projetar()`, `saldos()` (potes), `encherObjetivos()`, `gastosPorCategoria()` (limites), `mediaCategoria()`, `POTES`, `TETO_MEI`, `ALIQUOTA_SIMPLES` — **fonte única** das contas |
| `components/FinEstrategia.jsx` | Aba 🎯 Estratégia (só CEOs): blocos Para onde vai · Potes · Limite de gastos · Objetivos · E se…? · 12 meses e os modais (Regras, Tirar/Pôr, Limites, Objetivo, Comprei). Recebe `acao(fn, msg)` do `Financeiro.jsx` (chama a API, recarrega a estratégia e avisa) |
| `components/FinImportar.jsx` | Janela 📥 Importar do Financeiro (lê o CSV, revisa, cria clientes, importa) |
| `components/Financeiro.jsx` + `FinVisao.jsx` | Abas do Financeiro, formulários (cobrança, despesa, contrato, fixa, metas); Visão geral e Quadro para print |
| `lib/varejo.js` | Datas do varejo (Páscoa/Carnaval/Mães/Pais/Black Friday calculadas) |
| `lib/arquivos.js` | Tipo/nome/ícone/tamanho de arquivo, `MAX_MB`, `ACEITA` (igual nas três caixas; o servidor confere com `MIME_CAIXA` e `tipoReal()`) |
| `lib/midias.js` | `midiasDoPost(c)` (todos os arquivos do post, com url e capa) e `capaDoPost(c)` (o que o card mostra) — **fonte única** |
| `lib/capa.js` | `gerarCapa()` (JPEG de até 640 px feito no navegador; `null` se não souber abrir; pula começo preto do vídeo) e `completarCapas()` (posts antigos ganham capa quando alguém abre a ficha) |
| `lib/zip.js` | `listarZip()`: lê só o índice do ZIP (fim do arquivo, por Range) |
| `components/Visor.jsx` | `Miniatura` (capa → arquivo → quadro com o nome; usar sempre que mostrar um arquivo) e `Visor` (tela cheia) |
| `lib/tema.js` | Modo noturno (`useTema`) |
| `lib/gestos.js` | `useVoltar(aberto, fechar)` (o "voltar" do celular fecha a janela — o `Modal` já usa; painéis próprios devem chamar) e `usePuxarAtualizar()` (puxar a lista para baixo recarrega, no celular) |

## 5. Banco de dados — migrações

Em `server/migracoes.js`, aplicadas **sozinhas** no primeiro acesso (tabela `_migracoes`).
**NUNCA edite uma migração que já rodou** — crie uma nova no fim da lista (`0007_...`).
`ALTER TABLE ... ADD COLUMN` não é idempotente: só use em migração nova.

| Migração | O que fez |
|---|---|
| `0001_inicial` | meta(versao), perfis, tags (+5 padrão), clientes, conteudos, comentarios, atividades, cobrancas, recibos |
| `0002_agenda` | tabela eventos; @todos ganha `agenda` |
| `0003_foto_perfil` | perfis.foto |
| `0004_demandas` | conteudos.envolvidos — hoje são as **etapas do fluxo, em ordem**: `[{id,perfil,tarefa,feito,entrega,aceito,entregue,nota,ajuste,paralelo}]` (campos novos entraram no JSON, sem migração; etapas antigas sem `id` ganham um ao salvar). Só o servidor grava `aceito` (`POST /api/conteudos/:id/aceitar`, aceita todas as etapas da pessoa), `entregue`/`nota` (`POST /api/conteudos/:id/entregar {etapa, nota}` — a própria pessoa, quem posta ou CEO; responde `proximos` e `aguardando`) e `ajuste` (`POST /api/conteudos/:id/devolver {etapa, motivo}`). `responsavel` = **Quem posta**. bruto, link_bruto, resultado, link_resultado |
| `0005_atividade_para` | atividades.para (ids de quem a atividade "é para") |
| `0006_agenda_pessoal` | eventos.escopo (`equipe`/`pessoal`), dono, conteudo, feito |
| `0007_contratos_fixas` | tabelas contratos, fixas, fin_config (chave/valor); cobrancas.contrato e recibos.fixa (de onde veio o lançamento gerado) |
| `0008_servicos` | tabela servicos (tabela de preços: planos e avulsos) e contratos.itens |
| `0009_sequencia_login` | perfis.login_dia (dia do Hub, vira às 6h), login_seq, login_recorde — sequência de dias entrando no Hub |
| `0010_potes_objetivos` | tabelas **movimentos_pote** (pote `reserva`/`reinvest`/`impostos`, sentido `entrada`/`saida`, valor, descrição, data, `mes` = guardado pelo "📥 Guardar nos potes", autor) e **objetivos** (nome, valor, prazo, ordem, `feito_em`) |
| `0011_anexos` | tabela **anexos** (conteudo, campo `bruto`/`resultado`/`arte`, chave no R2, nome, tipo, tamanho, autor): arquivos extras de cada caixa. O arquivo principal continua em `conteudos.bruto/resultado/arte`. `GET /api/tudo` devolve `anexos` em cada conteúdo (sem a chave do R2); excluir a demanda apaga os extras |
| `0012_trafego` | conteudos.**trafego** (JSON `{status: aguardando/ajuste/aprovado/no_ar/encerrado, perfil, canais, verba, recado, pedido_por, pedido_em, ajuste, aprovado_em, no_ar_em, encerrado_em, link, inicio, fim}` ou `''` = não vai para tráfego); recria as tags `social` e `trafego` se tiverem sido apagadas. Peça pedida pelo tráfego: `anuncio: true`, `status: 'producao'` até o tráfego aprovar; `objetivo`; `campanha` (id) |
| `0013_campanhas` | tabela **campanhas** (nome, cliente, objetivo, canais JSON, verba, inicio, fim, status `planejando`/`no_ar`/`encerrada`, notas, autor). O vínculo da peça fica em `conteudos.trafego.campanha`. `GET /api/tudo` devolve `campanhas` |
| `0014_campanha_verba_dia` | campanhas.**verba_dia** (verba por dia, opcional, além da verba total). A situação da campanha ganhou **`pausada`** (⏸; só lista de opções em `SPEC_CAMPANHA` e `STATUS_CAMPANHA`, sem coluna nova) |
| `0015_competencia_privada` | cobrancas.**competencia** e recibos.**competencia** (`AAAA-MM`: mês a que a mensalidade/despesa fixa se refere; o ⚡ Gerar mês confere por ela, não pelo vencimento) e atividades.**privada** |
| `0016_vinculos_e_tags` | solta compromissos ligados a posts já excluídos (excluir um post agora limpa `eventos.conteudo`) e recria as tags `social`/`trafego` se faltarem |
| `0017_capas` | conteudos.**capa_arte / capa_resultado / capa_bruto** e anexos.**capa** (chave no R2, pasta `capas/`): miniatura de cada arquivo. Trocar/remover o arquivo limpa a capa. Rotas: `POST/GET /conteudos/:id/capa/:campo` (`?de=` = arquivo que estava na tela, senão 409) e `/conteudos/:id/anexos/:aid/capa` |
| `0018_limpeza` | conteudos.**guardar** (📌), **limpar_desde** (dia em que virou Postado ou recebeu o último arquivo; o prazo conta da data mais nova entre ele, a publicação e o fim do anúncio), **removidos** (JSON `{campo: {nome, tamanho, em}}`) e anexos.**removido_em** (extra que saiu: a linha fica com `chave` vazia). Limpeza ligada = `meta.limpeza_desde` (AAAAMMDD, 0 = desligada) |

Chaves da tabela `fin_config` (chave/valor): Metas = `caixa_inicial`, `caixa_desde`, `meses_reserva`, `meta_mensal`, `socios`;
Estratégia (só CEO) = `pct_socios`, `pct_reserva`, `pct_reinvest`, `pct_impostos`, `dia_retirada`, `reserva_guardada` (saldo
inicial da reserva), `apos_meta`, `revisado_em`, `limites` (JSON `{categoria: valor}`). Chave nova não precisa de migração.

⚠️ **Dados antigos dentro do JSON** (ex.: etapas sem `id`, sem `tarefa`) existem em produção: o front nunca pode supor que um campo novo existe. Já derrubou a tela ("tela preta" ao abrir card antigo, dez/2026). Teste abrindo registros no formato antigo.

Ao criar migração: testar o **upgrade de um banco antigo** (ver seção 7) além do banco zerado.

## 6. Convenções de código

- Textos da interface **em português**, linguagem simples. Código e comentários também em português.
- **Dinheiro**: todo texto de valor passa por `lerDinheiro()` (`frontend/src/lib/dinheiro.js`, usado pelo site **e** pelo servidor):
  `1.500` = mil e quinhentos, `34.90` = `34,90`. Nunca usar `Number(x.replace(...))`.
- **Ficha do post** (`ConteudoModal`): o salvar manda **só os campos que a pessoa mudou** (`base.current`); `feito`/`entregue`/`nota`
  das etapas só mudam por `/entregar` e `/devolver` (o servidor ignora o que vier no PATCH).
- **Pedir ajuste**: `podePedirAjuste()` existe no front (`lib/fluxo.js`) e no servidor — manter iguais. Depois de agendado, só Quem posta/CEO;
  peça de anúncio aprovada volta para `producao`.
- Validação de entrada sempre no servidor via `limpar(SPEC, body)`; listas de opções (status, formatos, tipos) duplicadas
  no front devem bater com o `SPEC_*` do servidor.
- Nova área liberável por tag: incluir em `AREAS` de `server/lib.js` **e** de `frontend/src/lib/constants.js`,
  e em `MODULOS` (`App.jsx`).
- **Nada pode alargar a página no celular**: um texto `whitespace-nowrap` largo demais deixou a tela de Conteúdos com 426 px num iPhone de 390 px
  e tudo "escorregava" para o lado (dez/2026). Use `flex-wrap`/`min-w-0`; o `index.css` tem `overflow-x: clip` como rede de segurança.
  Teste: `document.documentElement.scrollWidth === innerWidth` no iPhone 13.
- A área aberta fica no endereço (`#conteudos`, `#agenda`…) e no histórico: use sempre `setModulo()` do `App.jsx`.
- **Rolagem no celular** (30/12/2026): no celular e em tela baixa (iPhone deitado) **a área inteira rola junto**, cabeçalho incluído.
  Toda área nova usa `.pagina` na raiz e `.pagina-lista` na parte que rola no computador (regra no `index.css`). Nunca deixar bloco
  alto preso acima da lista (o Financeiro tinha 112 px de rolagem num iPhone). Grades sempre com `grid-cols-1` de base, senão um
  nome comprido alarga a tela por dentro. Conferir também 320 px, 844×390 (deitado) e 768 px (iPad em pé).
- **Toque (Fase 4)**: no celular todo botão/campo tem no mínimo 44 px (regra global no `index.css`, só em telas de toque).
  Exceções: `alvo-livre` (itens miúdos de grade, ex. chips do mês na Agenda) e `alvo-texto` (botão-texto no meio da frase: ganha
  área de toque invisível sem mudar o desenho, ex. × da etiqueta, "ajustar"). Texto nunca abaixo de 12 px (`text-xs`).
  Ações importantes vibram de leve no Android com `vibrar('leve'|'medio'|'firme')` (iPhone ignora).
- `autoFocus` só com `focoAuto` (de `ui.jsx`): no celular o teclado subindo sozinho cobre metade da tela.
- Mobile primeiro: testar em 390 px (iPhone). Ação principal da tela = `<Fab>` no celular (e botão normal no desktop).
  Campos com 16 px no celular (evita zoom do iPhone). Respeitar `env(safe-area-inset-*)`.
- Acessibilidade: botões com `aria-label` quando só têm ícone; elementos clicáveis que não são `<button>` usam
  `clicavel()` (use `{ semPapel: true }` se tiverem botões/links dentro — nada de botão dentro de botão);
  `aria-pressed` em alternadores; foco visível já é global.
- **Tailwind 4 não põe cursor de mãozinha em botões** — já resolvido globalmente em `index.css`; não remover.
- **Modo noturno**: implementado em `index.css` trocando as variáveis da escala `slate` e `.bg-white` quando
  `<html class="escuro">`. Ao usar uma cor clara nova de destaque (ex.: `bg-xxx-50`, `text-xxx-700`), adicione a versão
  escura no bloco "Modo noturno" do `index.css`. Áreas que já são escuras por design levam a classe `tema-fixo`
  (topo, login, perfis, abas da Agenda). Sempre conferir prints em claro **e** escuro.
- Cores da marca: `turbo-*` (laranja) e `ink-*` (azul-marinho) no `@theme` de `index.css`. Só existem os tons definidos
  ali (50, 100, 400, 500, 600, 700) — usar outro tom não gera cor.
- **Kit de cores (cada cor tem UM papel — não misturar)**: laranja `turbo` = marca + ação principal (botões "Novo",
  "Salvar": sempre `bg-turbo-600 hover:bg-turbo-700` — o `turbo-500` com texto branco reprova no contraste, é só logo/enfeite);
  azul-marinho `ink-900` = seleção/filtro ativo; azul `sky-700` = links e informação (e gráficos `sky-500`);
  **índigo** = "📣 Para você", requisições, destaque no feed; verde `emerald-700` = ok/pago; **âmbar** = atenção
  (entrega hoje/amanhã, ⏳ aguardando aceite); vermelho = atrasado/erro. Laranja **não** é cor de alerta.
- **Fontes** (instaladas pelo npm, sem depender do Google): `Inter Variable` no texto e números; `Plus Jakarta Sans`
  nos títulos (`h1/h2/h3` ou `.font-display`). Valores em R$ usam Inter (`tabular-nums`).
- **Contraste**: os cinzas `slate-400/500` foram escurecidos no `@theme` para passar 4,5:1 (WCAG AA). Áreas de fundo
  escuro (`tema-fixo`) recebem cinzas claros automaticamente. Ao mexer em cor, rodar o axe (ver seção 7).
- **Movimento** (bloco "Movimento" no `index.css`): curvas `--mola`/`--suave`; animações de entrada usam `backwards` (não `both`) para
  não travar `transform` depois (o `:active` e o arrastar do Kanban dependem disso); o fundo da janela anima só a cor (animar a
  opacidade do fundo deixava a janela transparente); `.scroll-x`/`.scroll-fina` ficam com rolagem imediata (o Kanban rola sozinho
  ao arrastar). Testes que medem contraste com o axe precisam esperar a cascata terminar (~1,5 s), senão acusam falso erro.
- **Pop-ups** (`Alertas.jsx`, posição na classe `.pilha-avisos` do `index.css`): ficam **embaixo** (no celular, ao lado do "+") para não tapar
  abas e "+ Novo"; com uma janela aberta sobem, para não tapar o "Salvar". O `<Fab>` mostra só o "+" (o rótulo é o `aria-label`). pausam com o mouse/foco em cima, botão ✕ de 40 px no celular, "Toque" no celular e
  "Clique" no computador; fundo sólido no escuro (classe `aviso-solido`). Animações respeitam "reduzir movimento".
- Datas: sempre `AAAA-MM-DD` (sem fuso). Use `hojeISO()`.
- Não commitar fotos de pessoas nem segredos.

## 7. Testes (rodar antes de todo PR)

Tudo roda localmente com o Cloudflare simulado (`wrangler dev`, D1/R2 em `.wrangler/state`):

```bash
npm install            # raiz
npm run build          # gera frontend/dist (obrigatório antes do wrangler)
sh tests/rodar-tudo.sh # integração (100+ verificações) + testes de navegador (Playwright)
```

- `tests/integracao.mjs` precisa de **banco zerado** (`rm -rf .wrangler/state`) e usa `POST /api/auth/dev`.
  Ao criar funcionalidade de servidor, **acrescente verificações** aqui (inclusive as de permissão/privacidade).
- `tests/e2e/*.cjs` (Playwright, 13 roteiros; arquivos de exemplo em `tests/e2e/arquivos/`): `fluxo-completo.cjs` cria os dados (Bia CEO código 987654, Lara 2468,
  "Mercado Teste", "Encarte da semana"); os demais dependem dele. Screenshots vão para `$SAIDA` (ou pasta temporária).
  Os roteiros abrem o navegador com `reducedMotion: 'reduce'` (sem animação: clicar no meio de uma janela abrindo deixava o teste
  instável). ⚠️ O `rodar-tudo.sh` não para quando o `fluxo-completo` falha nas rodadas silenciosas: se vários roteiros falharem em
  "esperando o botão Lara", o culpado é o fluxo completo. Dicas que já custaram tempo: use `{ exact: true }` em nomes de botão ("Equipe" × "Toda a equipe"); vários
  `input[type=file]` no formulário de conteúdo (use `.nth(2)` para a arte final); "Salvar" pode existir em mais de um lugar.
- Limpeza automática: os testes "viajam no tempo" com `?hoje=AAAA-MM-DD` (só com `DEV_LOGIN`) e chamando `/cdn-cgi/handler/scheduled?time=` (rotina da madrugada).
- O CI do GitHub (`.github/workflows/ci.yml`) roda build + integração em todo PR.
- Mudança visual: tirar print no desktop (1280–1440 px) e no iPhone 13, em claro e escuro, e **olhar** antes de entregar.
- Acessibilidade: rodar o **axe-core** (`npm i axe-core` numa pasta temporária, injetar `axe.min.js` na página com o
  Playwright e `axe.run(document, { runOnly: ['wcag2a','wcag2aa'] })`) em todas as áreas, claro e escuro — meta: zero violações.
- Migração nova — simular o upgrade do banco de produção: `git worktree add <pasta>/main origin/main`, subir a versão antiga com
  `npx wrangler dev --port 8790 --persist-to <pasta>/estado` (acessar `/api/saude` para migrar), parar, subir a versão nova com o
  mesmo `--persist-to` e conferir com `npx wrangler d1 execute turbinehub --local --persist-to <pasta>/estado --command "SELECT id FROM _migracoes"`.
  (A pasta antiga precisa de `node_modules` — um link para o da raiz serve — e de um `frontend/dist`.)
- Print de tela inteira: as áreas rolam dentro de um contêiner (`overflow-y-auto`), então o `fullPage` do Playwright corta.
  Antes do print, troque `overflow-y` desses contêineres para `visible` e a altura para `auto` via `page.evaluate`.
- O servidor local do `rodar-tudo.sh` roda na porta **8788** (`npm run dev`).

## 8. Como publicar (fluxo de trabalho)

1. Trabalhar na branch indicada pela sessão (já foram `claude/quirky-einstein-m650rl` e `claude/trusting-hopper-ijnqks`),
   sempre a partir da `main` atualizada (`git fetch origin main && git merge --ff-only origin/main`). Depois que o PR da
   branch é mergeado, a mesma branch recomeça da `main` nova e um **PR novo** é aberto.
2. Commit em português, detalhado; abrir PR para `main` com resumo + testes feitos.
3. **Quem faz o merge é o usuário** (o Claude não tem permissão de merge). Se o PR anterior ainda não foi mergeado,
   os commits novos entram nele — atualize título/descrição do PR aberto em vez de tentar abrir outro.
4. O **Cloudflare Workers Builds** publica sozinho a cada push na `main` (build `npm run build`, deploy
   `npx wrangler deploy`).
   - ⚠️ Em **Settings → Builds → Production**, o **"Disable builds" precisa ficar DESLIGADO** (cinza). Ele chegou a ficar
     ligado e nenhum merge publicava — o paliativo era "Retry build".
   - O check "Workers Builds" que falha em PRs é a **prévia** (preview build), não bloqueia nada.
   - ⚠️ **"Retry build" numa linha antiga republica a versão ANTIGA por cima da nova** (aconteceu em 04/12/2026: o retry do
     PR #21 tirou do ar a gamificação do PR #22). Se precisar republicar, use a linha do commit mais recente da `main` — ou
     simplesmente faça o merge de um PR novo, que publica a `main` inteira.
     Aconteceu de novo em 04/12/2026 (retry na linha do PR #25 depois do merge do PR #26): resolvido com um PR pequeno.
     Na lista de builds, a linha certa é a **mais de cima**, com o título do **último PR mergeado**.
5. Conferir se entrou no ar: baixar o JS do site e procurar um texto novo, por exemplo
   `curl -s https://turbinehub.agencia-turbinetech.workers.dev/ | grep -o 'assets/index-[^"]*\.js'` e dar `grep` no arquivo.
6. O banco de produção migra sozinho no primeiro acesso após o deploy.

## 9. Backup

- Automático: D1 Time Travel (últimos dias; restauração por comando `wrangler d1 time-travel`).
- Manual: CEO → Equipe → "⬇ Baixar backup dos dados" (JSON com todas as tabelas, **inclusive agendas particulares**).
  Recomendado 1×/mês no Drive da agência. Arquivos do R2 não entram no JSON.

## 10. Histórico de decisões (resumo)

- Começou em **PocketBase** (VPS). O usuário não quis pagar VPS → reescrito para **Cloudflare (grátis)**: primeiro Pages
  Functions, depois **Worker** (o painel do Cloudflare passou a criar Workers ao importar do Git).
- Token de API do Cloudflare via formulário seguro falhou 3× ("formato inválido") → tudo foi configurado pelo painel, passo a passo.
- "Sócios" virou o sistema de **tags + CEO (3 vagas)** a pedido do usuário (estilo Discord).
- Pedidos já atendidos, em ordem: clientes, financeiro, tags, agenda, repaginada mobile, foto no perfil, demandas com várias
  pessoas e arquivos, feed sem flood, pop-ups ao vivo, Kanban que não espreme cards + compacto, destaque "Para você",
  urgência de prazo, agenda particular × equipe, vincular só a posts não publicados, filtro de período, revisão geral +
  modo noturno, **data de entrega por pessoa** (pedido da designer: entregar ≥ 2 dias úteis antes da publicação e nunca
  em fim de semana — a data de publicação continua separada), **Financeiro completo** (ideia vinda de um chat do ChatGPT:
  quadro de faturamento por dia, despesas fixas, sobra ÷ sócios, reserva de 3 meses, metas; contratos com data de renovação
  ficam no Financeiro e aparecem na ficha do cliente — decisão: valores só para quem tem a tag do Financeiro), tabela de preços (planos + avulsos), **🎯 Estratégia de distribuição** (a partir do arquivo de política financeira do usuário: % sócios/reserva/reinvestimento, simulador e projeção de 12 meses; só CEOs; dez/2026), pop-up leva à atividade + feed minimizável, **só o responsável arrasta o card** e tocar na atividade só faz o card **brilhar**, **aceitar requisição** (a demanda chega como pedido; a pessoa aceita e quem pediu vê quando ela aceitou — serve para saber se viu), **fluxo de produção com passagem de bastão** (pedido: "eu produzo e entrego para outra pessoa continuar"; "Responsável" virou **Quem posta (social media)** porque quem cria não é necessariamente quem posta — só ele mexe nas etapas do quadro; Agenda passou a mostrar as etapas de cada um, "Sua vez/Na fila", aprovação final e atrasados; etapas em paralelo; "✅ Aprovar e agendar"), **cor da pessoa** em todo o projeto (filete na cor de quem faz; bolinha na cor do cliente), **análise de UI/UX do celular + Fase 1** (largura, voltar, puxar para atualizar), **Fase 2** (topo que some, filtros em folha, ficha com abas, Lista em cartões, Calendário com bolinhas), **Fase 4** (44 px, 12 px, vibração), **Fase 3 + animações** (pedido: "animações fluidas, smooth scroll, janela abrindo de maneira suave, parallax": resposta na hora, esqueleto, deslizar etapas, avisos discretos), **revisão visual geral** (kit de cores por papel, menos laranja, contraste WCAG AA em todas as telas, fontes Inter + Plus Jakarta Sans, pop-ups mais legíveis, KPIs do Financeiro em grade no celular, Agenda alinhada).
- PRs recentes: #22 gamificação · #24 fotos empilhadas · #25/#26 cor da pessoa · #28 Fase 1 · #29 Fase 2 · #30 Fase 3 +
  animações · #31 Fase 4 · #32 🎯 Estratégia (divisão da sobra, E se…?, 12 meses) · #33 potes, limites por categoria,
  objetivos do reinvestimento e pote de impostos (ideias de Mobills/Organizze/YNAB/Profit First, a pedido do usuário:
  "você tem que se basear em apps que já existem") · #34 📥 Importar planilha no Financeiro (o usuário mandou o relatório do
  Mobills de 01/04 a 08/12/2026; o acesso direto ao banco de produção pela API do Cloudflare falha — "Invalid format for
  Authorization header" — então os dados entram pelo app, com um CSV gerado do PDF) + **várias mídias por caixa** nas entregas
  (pedido: "estamos com problema para subir mais mídias": antes era 1 arquivo por caixa e todos juntos ≤ 95 MB) · #35 **papéis + 🚀 Tráfego** (pedido: "a Maria é a única que posta e agenda… o tráfego está meio perdido no fluxo"; decisões dele: CEO também pode, tráfego a partir do Agendado, canais como opções, ajuste volta para a Maria) · #36 **🎨 Pedir peça + 🎯 Campanhas** do tráfego (pedido: "o Yury conseguir requisitar artes ou conteúdos para tráfego e organizar a campanha"; decisões: o pedido vai direto para quem ele escolhe, a peça só de anúncio fica no Kanban com selo e fora do Calendário/meta, campanha só organiza — resultados (gasto, cliques) ficam para depois).
- **Revisão geral do código** (21/12/2026, pedido "code review de todo o projeto"): 20 problemas achados; os 8 urgentes foram corrigidos num
  PR (bloqueio de código em todas as rotas, sessão cai ao trocar o código, título de tarefa particular escondido, ficha antiga não apaga
  entrega, quem pode pedir ajuste, cobrança em dobro, mês de referência, leitura de valores). Os outros 12 foram corrigidos no PR seguinte (contrato no meio do mês, importação, potes, excluir perfil/tags de papel,
  peça aprovada "atrasada", vídeo grande, agenda reabrindo, cadastro que se apagava, compromisso de post excluído, atualização perdida).
- **Análise de design de Conteúdos** (22/12/2026, com a skill Impeccable; nota 25/40) e 5 correções: contador do topo igual ao prazo do card
  (dizia "0 atrasados" com etapa atrasada) e clicável, pop-ups embaixo, requisições numa linha, celular abre na etapa mais urgente
  (selo vermelho "! N" nas etapas com atraso), 5 etapas cabendo no notebook.
- **Prévia, ZIP e limpeza** (24/12/2026; pedido: "algumas aparecem outras não", subir zipados e não sobrecarregar o Cloudflare). 1ª entrega = capas,
  prévia em tela cheia e ZIP/RAR. 2ª entrega = **limpeza automática** (29/12/2026): 60 dias, 📌, aviso de 7 dias, 1ª limpeza só com CEO conferindo. O plano grátis do D1 aceita 50 consultas por execução, por isso 15 posts por vez.
- **Duplicar demanda** (29/12/2026; pedido: "duplicar post só mudando o cliente"; ideia do Trello/Notion).
- **PDF para o cliente** (29/12/2026; pedido: "compartilhar o relatório em PDF… passar o planejamento mais facilmente"; ideias de mLabs/Etus e do compartilhar do celular). Sem métricas do Instagram (alcance, curtidas): exigiria integração com a Meta ou digitar à mão.
- **Varredura de telas** (30/12/2026; pedido: "problemas ao scrollar no iPhone"): área inteira rolando no celular, topo de Conteúdos
  sem piscar/aparecer apagado, menu do topo sem encavalar no iPad, Lista em cartões abaixo de 1024 px.
- Financeiro × estratégia (dez/2026): o usuário mandou a política da agência (faturamento R$ 4.200, despesas R$ 810:
  funcionária 500, ChatGPT 100, Claude Code 120, DAS 90; sobra ÷ 13,33% por sócio, 30% reserva, 30% reinvestimento; pagar
  despesas antes, manter reserva, dia fixo de retirada, revisar % a cada 3 meses). Decisões dele: base = previsto para
  planejar e realizado para acompanhar; simulador **e** estratégia salva; **só CEOs** veem.

## 11. Ideias pendentes / próximos passos possíveis

- **Plano de UI/UX do celular** (análise completa de 05/12/2026, relatório em https://claude.ai/artifact/JSeVeUuYYTkaZaky3yaGHj):
  - Fase 1 ✅ feita: largura travada, "+" sem cobrir a barra, voltar fecha janelas, puxar para atualizar, espaço no fim das listas, teclado sem abrir sozinho.
  - Fase 2 ✅ feita: topo de Conteúdos some ao rolar (`aoRolar` no `App.jsx`); filtros numa folha que sobe de baixo (`controlesFiltro`,
    os mesmos do computador); ficha do post em tela cheia (`Modal cheia`) com abas Resumo · Fluxo · Arquivos · Conversa e barra
    Salvar presa embaixo (no computador continua tudo numa página só); Lista em cartões; Calendário com bolinhas + lista do dia.
  - Fase 3 ✅ feita (+ animações pedidas pelo usuário): ações respondem na hora (`trocarLocal()` + `emSegundoPlano()` no `App.jsx`:
    a tela muda primeiro, o registro no feed e o `carregar()` vão depois); esqueleto na 1ª carga (`EsqueletoTela`); deslizar o dedo
    troca de etapa no Kanban do celular; avisos: no celular um por vez, arrastar para o lado fecha, lembrete vermelho só com atraso
    (senão âmbar, `nivel: 'atencao'`). Animações: janela com mola (folha sobe de baixo no celular; **arrastar o topo para baixo fecha**),
    troca de área/visão desliza, abas da ficha deslizam do lado certo, listas entram em cascata (`.item-entrar` com `--i`),
    topo de Conteúdos recolhe com parallax, fundo com parallax no login/perfis (`FundoParallax`), toque "afunda" botões/cards.
  - Fase 4 ✅ feita: alvos de toque com 44 px (regra global `@media (pointer: coarse)` no `index.css`; auditoria no iPhone: 0 botões
    pequenos em todas as áreas), textos com no mínimo 12 px (só as iniciais do avatar e o 👑 ficaram menores), vibração leve no
    Android (`vibrar()` em `lib/gestos.js`: trocar etapa, arrastar card, mover, aceitar, entregar, aprovar, fechar arrastando,
    puxar para atualizar, conquista). O plano do celular está completo.

- **Financeiro — ideias de apps ainda não feitas**: radar de assinaturas (custo por ano de cada ferramenta e aviso de aumento —
  Rocket Money/Copilot); gráfico "Para onde foi o dinheiro" por categoria (pizza do Organizze); aviso de limite estourado
  também na hora de lançar a despesa e em pop-up; retirada por sócio (hoje é uma despesa "Pró-labore" com o nome na descrição);
  aviso de renovação de contrato na Agenda/pop-up. Lembrar o usuário: **MEI não permite sócios** e o teto é R$ 81 mil/ano
  (conversar com o contador antes de formalizar retiradas e antes de passar do teto).
- **Tráfego — próximos passos possíveis**: lançar resultados da campanha à mão (gasto, mensagens, cliques, custo por resultado — relatório do Gerenciador da Meta); aviso quando a campanha passa do fim sem ser encerrada.
- **PDF do cliente — próximos passos possíveis**: link para o cliente aprovar ou pedir ajuste; resultados do mês (alcance, seguidores) digitados à mão; logo do cliente na capa.
- **Conteúdos — sobras da análise de design**: prazo repetido até 3× no card; busca sem resultado deveria dizer "Nada encontrado · Limpar busca";
  "Desfazer" ao mover card; Lista começar pelos pendentes; lembrar a última visão (Kanban/Calendário/Lista).
- Fotos reais da equipe no perfil (o usuário vai enviar; ele mesmo sobe pelo app em Equipe → seu nome → Escolher foto).
- Domínio próprio (hoje é `*.workers.dev`).
