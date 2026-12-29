// Turbine Hub — estrutura do banco (Cloudflare D1 / SQLite)
// As migrações rodam sozinhas no primeiro acesso de cada versão (ver db.js).
// REGRA: nunca edite uma migração que já rodou; crie uma nova no fim da lista.

export const MIGRACOES = [
  {
    id: '0001_inicial',
    sql: [
      `CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor INTEGER NOT NULL DEFAULT 0)`,
      `INSERT OR IGNORE INTO meta (chave, valor) VALUES ('versao', 1)`,

      // Perfis da equipe (estilo Netflix). codigo_hash = HMAC do código (nunca sai do servidor)
      `CREATE TABLE IF NOT EXISTS perfis (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        cor TEXT NOT NULL DEFAULT '#ff6b1a',
        codigo_hash TEXT NOT NULL,
        ceo INTEGER NOT NULL DEFAULT 0,
        tags TEXT NOT NULL DEFAULT '[]',
        falhas INTEGER NOT NULL DEFAULT 0,
        bloqueado_ate TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,

      // Tags (estilo Discord). base = @todos
      `CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        cor TEXT NOT NULL DEFAULT '#64748b',
        permissoes TEXT NOT NULL DEFAULT '[]',
        base INTEGER NOT NULL DEFAULT 0,
        ordem INTEGER NOT NULL DEFAULT 0,
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      `INSERT OR IGNORE INTO tags (id, nome, cor, permissoes, base, ordem, created, updated) VALUES
        ('todos', 'todos', '#64748b', '["conteudos"]', 1, 0, datetime('now'), datetime('now')),
        ('design', 'Design', '#a855f7', '["conteudos","clientes"]', 0, 1, datetime('now'), datetime('now')),
        ('social', 'Social media', '#0ea5e9', '["conteudos","clientes"]', 0, 2, datetime('now'), datetime('now')),
        ('trafego', 'Tráfego pago', '#22c55e', '["conteudos","clientes"]', 0, 3, datetime('now'), datetime('now')),
        ('atendimento', 'Atendimento', '#eab308', '["conteudos","clientes"]', 0, 4, datetime('now'), datetime('now'))`,

      `CREATE TABLE IF NOT EXISTS clientes (
        id TEXT PRIMARY KEY,
        empresa TEXT NOT NULL,
        cor TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Ativo',
        responsavel TEXT NOT NULL DEFAULT '',
        segmento TEXT NOT NULL DEFAULT '',
        cidade TEXT NOT NULL DEFAULT '',
        contato_nome TEXT NOT NULL DEFAULT '',
        whatsapp TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        instagram TEXT NOT NULL DEFAULT '',
        servicos TEXT NOT NULL DEFAULT '',
        inicio TEXT NOT NULL DEFAULT '',
        link_drive TEXT NOT NULL DEFAULT '',
        observacoes TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,

      `CREATE TABLE IF NOT EXISTS conteudos (
        id TEXT PRIMARY KEY,
        titulo TEXT NOT NULL,
        cliente TEXT NOT NULL,
        formato TEXT NOT NULL DEFAULT 'Feed',
        status TEXT NOT NULL DEFAULT 'ideia',
        responsavel TEXT NOT NULL DEFAULT '',
        data_publicacao TEXT NOT NULL DEFAULT '',
        legenda TEXT NOT NULL DEFAULT '',
        arte TEXT NOT NULL DEFAULT '',
        link_drive TEXT NOT NULL DEFAULT '',
        link_canva TEXT NOT NULL DEFAULT '',
        link_post TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_conteudos_data ON conteudos (data_publicacao)`,

      `CREATE TABLE IF NOT EXISTS comentarios (
        id TEXT PRIMARY KEY,
        conteudo TEXT NOT NULL,
        autor TEXT NOT NULL DEFAULT '',
        texto TEXT NOT NULL,
        created TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_comentarios_conteudo ON comentarios (conteudo)`,

      `CREATE TABLE IF NOT EXISTS atividades (
        id TEXT PRIMARY KEY,
        autor TEXT NOT NULL DEFAULT '',
        acao TEXT NOT NULL,
        descricao TEXT NOT NULL DEFAULT '',
        conteudo TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_atividades_created ON atividades (created)`,

      // Financeiro (só quem tem tag que libera "financeiro")
      `CREATE TABLE IF NOT EXISTS cobrancas (
        id TEXT PRIMARY KEY,
        cliente TEXT NOT NULL,
        descricao TEXT NOT NULL DEFAULT '',
        valor REAL NOT NULL DEFAULT 0,
        vencimento TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'aberto',
        pago_em TEXT NOT NULL DEFAULT '',
        forma TEXT NOT NULL DEFAULT '',
        comprovante TEXT NOT NULL DEFAULT '',
        obs TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_cobrancas_venc ON cobrancas (vencimento)`,

      `CREATE TABLE IF NOT EXISTS recibos (
        id TEXT PRIMARY KEY,
        descricao TEXT NOT NULL,
        categoria TEXT NOT NULL DEFAULT '',
        valor REAL NOT NULL DEFAULT 0,
        data TEXT NOT NULL,
        arquivo TEXT NOT NULL DEFAULT '',
        obs TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_recibos_data ON recibos (data)`,
    ],
  },
  {
    id: '0002_agenda',
    sql: [
      // Compromissos da equipe (as datas do varejo são calculadas no app, não ficam no banco)
      `CREATE TABLE IF NOT EXISTS eventos (
        id TEXT PRIMARY KEY,
        titulo TEXT NOT NULL,
        tipo TEXT NOT NULL DEFAULT 'reuniao',
        data TEXT NOT NULL,
        hora TEXT NOT NULL DEFAULT '',
        cliente TEXT NOT NULL DEFAULT '',
        responsavel TEXT NOT NULL DEFAULT '',
        descricao TEXT NOT NULL DEFAULT '',
        link TEXT NOT NULL DEFAULT '',
        autor TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_eventos_data ON eventos (data)`,
      // A @todos passa a liberar a Agenda (os CEOs podem tirar depois em Equipe)
      `UPDATE tags SET permissoes = json_insert(permissoes, '$[#]', 'agenda') WHERE id = 'todos' AND permissoes NOT LIKE '%"agenda"%'`,
    ],
  },
  {
    id: '0003_foto_perfil',
    sql: [
      // Foto do perfil (chave do arquivo no R2; vazio = mostra as iniciais)
      `ALTER TABLE perfis ADD COLUMN foto TEXT NOT NULL DEFAULT ''`,
    ],
  },
  {
    id: '0004_demandas',
    sql: [
      // Pessoas envolvidas na demanda, cada uma com a sua tarefa: [{ perfil, tarefa, feito }]
      `ALTER TABLE conteudos ADD COLUMN envolvidos TEXT NOT NULL DEFAULT '[]'`,
      // Material bruto para trabalhar e o resultado (editado), como arquivo e/ou link
      `ALTER TABLE conteudos ADD COLUMN bruto TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE conteudos ADD COLUMN link_bruto TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE conteudos ADD COLUMN resultado TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE conteudos ADD COLUMN link_resultado TEXT NOT NULL DEFAULT ''`,
    ],
  },
  {
    id: '0005_atividade_para',
    sql: [
      // Para quem a atividade é (quem foi marcado/mencionado ou participa da demanda)
      `ALTER TABLE atividades ADD COLUMN para TEXT NOT NULL DEFAULT '[]'`,
    ],
  },
  {
    id: '0006_agenda_pessoal',
    sql: [
      // equipe = todos veem | pessoal = só o dono (e quem enviou a tarefa)
      `ALTER TABLE eventos ADD COLUMN escopo TEXT NOT NULL DEFAULT 'equipe'`,
      `ALTER TABLE eventos ADD COLUMN dono TEXT NOT NULL DEFAULT ''`,
      // conteúdo vinculado (opcional) e tarefa concluída
      `ALTER TABLE eventos ADD COLUMN conteudo TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE eventos ADD COLUMN feito INTEGER NOT NULL DEFAULT 0`,
      `CREATE INDEX IF NOT EXISTS idx_eventos_dono ON eventos (dono)`,
    ],
  },
  {
    id: '0007_contratos_fixas',
    sql: [
      // Contratos de cada cliente: valor mensal, dia do pagamento, datas de início e renovação
      `CREATE TABLE IF NOT EXISTS contratos (
        id TEXT PRIMARY KEY,
        cliente TEXT NOT NULL,
        servico TEXT NOT NULL DEFAULT '',
        valor REAL NOT NULL DEFAULT 0,
        dia INTEGER NOT NULL DEFAULT 10,
        inicio TEXT NOT NULL DEFAULT '',
        renovacao TEXT NOT NULL DEFAULT '',
        reajuste TEXT NOT NULL DEFAULT '',
        situacao TEXT NOT NULL DEFAULT 'ativo',
        forma TEXT NOT NULL DEFAULT '',
        arquivo TEXT NOT NULL DEFAULT '',
        obs TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_contratos_cliente ON contratos (cliente)`,
      // Despesas que se repetem todo mês (ferramentas, funcionária, DAS…)
      `CREATE TABLE IF NOT EXISTS fixas (
        id TEXT PRIMARY KEY,
        descricao TEXT NOT NULL,
        categoria TEXT NOT NULL DEFAULT '',
        valor REAL NOT NULL DEFAULT 0,
        dia INTEGER NOT NULL DEFAULT 10,
        situacao TEXT NOT NULL DEFAULT 'ativo',
        arquivo TEXT NOT NULL DEFAULT '',
        obs TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      // de qual contrato / despesa fixa veio o lançamento do mês (vazio = lançado à mão)
      `ALTER TABLE cobrancas ADD COLUMN contrato TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE recibos ADD COLUMN fixa TEXT NOT NULL DEFAULT ''`,
      // Metas e caixa (chave → valor)
      `CREATE TABLE IF NOT EXISTS fin_config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')`,
    ],
  },
  {
    id: '0008_servicos',
    sql: [
      // Tabela de preços: planos e serviços avulsos (encarte etc.) — editável pelo app
      `CREATE TABLE IF NOT EXISTS servicos (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        tipo TEXT NOT NULL DEFAULT 'plano',
        valor REAL NOT NULL DEFAULT 0,
        descricao TEXT NOT NULL DEFAULT '',
        situacao TEXT NOT NULL DEFAULT 'ativo',
        arquivo TEXT NOT NULL DEFAULT '',
        obs TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL,
        updated TEXT NOT NULL
      )`,
      // Itens do contrato: [{ servico, nome, descricao, qtd, valor }] — o valor do contrato é a soma
      `ALTER TABLE contratos ADD COLUMN itens TEXT NOT NULL DEFAULT '[]'`,
      `INSERT OR IGNORE INTO servicos (id, nome, tipo, valor, descricao, created, updated) VALUES
        ('plano-essencial', 'Plano Essencial', 'plano', 897, 'Planejamento mensal\n5 conteúdos FEED/mês (ofertas + comunicação básica)\nDirecionamento estratégico básico\nAnálise simples de engajamento\nTráfego pago (Meta)', datetime('now'), datetime('now')),
        ('plano-crescimento', 'Plano Crescimento', 'plano', 1497, 'Gestão do Google Meu Negócio\n1 visita mensal para captação de mídias\nPlanejamento mensal\n12 conteúdos FEED/mês\n3 vídeos com direito a edição/mês\nTráfego pago (Meta)\nMonitoramento e otimização de conteúdo para as redes e tráfego\nAnálise de métricas (CTR, custo, alcance)\nAjuste de estratégias baseado em performance', datetime('now'), datetime('now')),
        ('plano-turbo', 'Plano Turbo', 'plano', 1997, 'Gestão do Google Meu Negócio\n2 visitas mensais para captação de mídias\nPlanejamento mensal\n16 conteúdos FEED/mês\n6 vídeos/mês\nDireito a 3 pedidos de artes por semana\nTráfego avançado (Meta)\nMonitoramento e otimização de conteúdo para as redes e tráfego\nAnálise de métricas (CTR, custo, alcance)\nAjuste de estratégias baseado em performance', datetime('now'), datetime('now')),
        ('marca', 'Formulação de marca', 'avulso', 5000, 'Logo principal\nVariações da logo\nSímbolo/submarca\nPaleta de cores\nTipografia\nMockups\nAplicações em redes sociais/papelaria\nDireção visual', datetime('now'), datetime('now')),
        ('encarte', 'Pacote de encartes varejo (por cliente)', 'avulso', 400, 'Pacote de encartes de ofertas para o varejo', datetime('now'), datetime('now')),
        ('encarte-personalizado', 'Encarte formulado personalizado', 'avulso', 70, 'A partir de R$ 70,00 por encarte\n1 encarte (ex.: Segunda do Frango) com variação de 3 quantidades de itens (ex.: 8/16/20) = R$ 70,00', datetime('now'), datetime('now')),
        ('campanha', 'Gestão de campanha única', 'avulso', 0, 'Valor a combinar', datetime('now'), datetime('now')),
        ('arte-extra', 'Arte extra (feed/story)', 'avulso', 60, 'Formulação de 1 arte extra para feed ou story', datetime('now'), datetime('now')),
        ('video-extra', 'Edição de vídeo extra (até 1 min)', 'avulso', 100, 'Edição de 1 vídeo de até 1 minuto', datetime('now'), datetime('now')),
        ('consultoria', 'Consultoria + análise de perfil (1h)', 'avulso', 150, '1 hora de consultoria com análise do perfil', datetime('now'), datetime('now')),
        ('gmn', 'Google Meu Negócio', 'avulso', 200, 'Gestão do Google Meu Negócio', datetime('now'), datetime('now')),
        ('visita', 'Visita para captação de mídias (3h)', 'avulso', 280, 'Visita de até 3 horas para captação de fotos e vídeos', datetime('now'), datetime('now')),
        ('trafego', 'Tráfego pago (básico)', 'avulso', 500, 'Gestão de tráfego pago básico (Meta)', datetime('now'), datetime('now'))`,
    ],
  },
  {
    id: '0009_sequencia_login',
    sql: [
      // Sequência de dias entrando no Hub (o "dia" vira às 6h de Brasília)
      `ALTER TABLE perfis ADD COLUMN login_dia TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE perfis ADD COLUMN login_seq INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE perfis ADD COLUMN login_recorde INTEGER NOT NULL DEFAULT 0`,
    ],
  },
  {
    id: '0010_potes_objetivos',
    sql: [
      // Potes da estratégia (Reserva, Reinvestimento, Impostos): cada entrada/saída é um movimento.
      // mes = mês guardado pelo botão "Guardar nos potes" (evita guardar duas vezes o mesmo mês).
      `CREATE TABLE IF NOT EXISTS movimentos_pote (
        id TEXT PRIMARY KEY,
        pote TEXT NOT NULL,
        sentido TEXT NOT NULL DEFAULT 'entrada',
        valor REAL NOT NULL DEFAULT 0,
        descricao TEXT NOT NULL DEFAULT '',
        data TEXT NOT NULL DEFAULT '',
        mes TEXT NOT NULL DEFAULT '',
        autor TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL DEFAULT ''
      )`,
      `CREATE INDEX IF NOT EXISTS idx_mov_pote ON movimentos_pote (pote, data)`,
      // Objetivos do reinvestimento (o saldo do pote enche os objetivos na ordem)
      `CREATE TABLE IF NOT EXISTS objetivos (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL DEFAULT '',
        valor REAL NOT NULL DEFAULT 0,
        prazo TEXT NOT NULL DEFAULT '',
        ordem INTEGER NOT NULL DEFAULT 0,
        feito_em TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL DEFAULT '',
        updated TEXT NOT NULL DEFAULT ''
      )`,
    ],
  },
  {
    id: '0011_anexos',
    sql: [
      // Arquivos extras de cada caixa da demanda (bruto, resultado, arte): várias mídias por caixa.
      // O arquivo principal continua em conteudos.bruto/resultado/arte (a arte principal aparece no card).
      `CREATE TABLE IF NOT EXISTS anexos (
        id TEXT PRIMARY KEY,
        conteudo TEXT NOT NULL,
        campo TEXT NOT NULL,
        chave TEXT NOT NULL,
        nome TEXT NOT NULL DEFAULT '',
        tipo TEXT NOT NULL DEFAULT '',
        tamanho INTEGER NOT NULL DEFAULT 0,
        autor TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL DEFAULT ''
      )`,
      `CREATE INDEX IF NOT EXISTS idx_anexos_conteudo ON anexos (conteudo, created)`,
    ],
  },
  {
    id: '0012_trafego',
    sql: [
      // Ramal de tráfego (opcional, por post): JSON com status (aguardando/ajuste/aprovado/no_ar/encerrado),
      // quem cuida (perfil), canais, verba, recado, ajuste, link e datas da campanha. '' = não vai para tráfego.
      `ALTER TABLE conteudos ADD COLUMN trafego TEXT NOT NULL DEFAULT ''`,
      // Os papéis são as tags "Social media" (id social) e "Tráfego pago" (id trafego): volta com elas se alguém apagou
      `INSERT OR IGNORE INTO tags (id, nome, cor, permissoes, base, ordem, created, updated) VALUES
        ('social', 'Social media', '#0ea5e9', '["conteudos","clientes"]', 0, 2, datetime('now'), datetime('now')),
        ('trafego', 'Tráfego pago', '#22c55e', '["conteudos","clientes"]', 0, 3, datetime('now'), datetime('now'))`,
    ],
  },
  {
    id: '0013_campanhas',
    sql: [
      // 🎯 Campanhas do tráfego: juntam as peças (posts mandados para tráfego e peças pedidas pelo tráfego).
      // O vínculo fica no JSON conteudos.trafego (campo "campanha").
      `CREATE TABLE IF NOT EXISTS campanhas (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        cliente TEXT NOT NULL DEFAULT '',
        objetivo TEXT NOT NULL DEFAULT '',
        canais TEXT NOT NULL DEFAULT '[]',
        verba REAL,
        inicio TEXT NOT NULL DEFAULT '',
        fim TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'planejando',
        notas TEXT NOT NULL DEFAULT '',
        autor TEXT NOT NULL DEFAULT '',
        created TEXT NOT NULL DEFAULT '',
        updated TEXT NOT NULL DEFAULT ''
      )`,
    ],
  },
  {
    id: '0014_campanha_verba_dia',
    sql: [
      // 🎯 Campanha: verba por dia (além da verba total); a situação ganhou "pausada" (só texto, sem mudança de coluna)
      `ALTER TABLE campanhas ADD COLUMN verba_dia REAL`,
    ],
  },
  {
    id: '0015_competencia_privada',
    sql: [
      // Mês a que a mensalidade/despesa fixa se refere (AAAA-MM): mudar o vencimento não muda o mês de referência
      `ALTER TABLE cobrancas ADD COLUMN competencia TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE recibos ADD COLUMN competencia TEXT NOT NULL DEFAULT ''`,
      `UPDATE cobrancas SET competencia = substr(vencimento, 1, 7) WHERE contrato != ''`,
      `UPDATE recibos SET competencia = substr(data, 1, 7) WHERE fixa != ''`,
      // Atividade privada (tarefa particular enviada): só quem enviou e quem recebeu veem. Vale também para as antigas
      `ALTER TABLE atividades ADD COLUMN privada INTEGER NOT NULL DEFAULT 0`,
      `UPDATE atividades SET privada = 1 WHERE acao LIKE 'enviou uma tarefa para %'`,
    ],
  },
  {
    id: '0016_vinculos_e_tags',
    sql: [
      // Compromissos ligados a um post que já foi excluído não salvavam mais: solta o vínculo
      `UPDATE eventos SET conteudo = '' WHERE conteudo != '' AND conteudo NOT IN (SELECT id FROM conteudos)`,
      // As tags que são papéis do fluxo agora não podem ser excluídas; volta com elas se alguém já tinha apagado
      `INSERT OR IGNORE INTO tags (id, nome, cor, permissoes, base, ordem, created, updated) VALUES
        ('social', 'Social media', '#0ea5e9', '["conteudos","clientes"]', 0, 2, datetime('now'), datetime('now')),
        ('trafego', 'Tráfego pago', '#22c55e', '["conteudos","clientes"]', 0, 3, datetime('now'), datetime('now'))`,
    ],
  },
  {
    id: '0017_capas',
    sql: [
      // Capa = miniatura JPEG leve de cada arquivo (feita no aparelho de quem envia); é o que o quadro mostra
      `ALTER TABLE conteudos ADD COLUMN capa_arte TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE conteudos ADD COLUMN capa_resultado TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE conteudos ADD COLUMN capa_bruto TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE anexos ADD COLUMN capa TEXT NOT NULL DEFAULT ''`,
    ],
  },
  {
    id: '0018_limpeza',
    sql: [
      // 🗑️ Limpeza automática: guardar = 📌 para sempre; limpar_desde = de quando conta o prazo;
      // removidos = o que já saiu de cada caixa, em JSON {campo: {nome, tamanho, em}}
      `ALTER TABLE conteudos ADD COLUMN guardar INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE conteudos ADD COLUMN limpar_desde TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE conteudos ADD COLUMN removidos TEXT NOT NULL DEFAULT ''`,
      // extra que já saiu: a linha fica (nome, tamanho, capa) com a chave vazia
      `ALTER TABLE anexos ADD COLUMN removido_em TEXT NOT NULL DEFAULT ''`,
    ],
  },
]
