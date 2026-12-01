/// <reference path="../pb_data/types.d.ts" />
// Turbine Hub — módulo Conteúdos (PocketBase v0.23+)
// Cria: papéis nos usuários, clientes, conteudos, comentarios, atividades.

migrate(
  (app) => {
    const logado = "@request.auth.id != ''"

    // 1) Usuários: campo de papéis
    const users = app.findCollectionByNameOrId('users')
    users.fields.add(
      new SelectField({ name: 'papeis', values: ['admin', 'financeiro', 'criacao', 'trafego'], maxSelect: 4 }),
    )
    // toda a equipe pode ver os colegas (para listar responsáveis)
    users.listRule = logado
    users.viewRule = logado
    // ninguém se cadastra sozinho: só o superusuário cria contas da equipe
    users.createRule = null
    app.save(users)

    // 2) Clientes (versão simples; a ficha completa vem no módulo Clientes)
    const clientes = new Collection({
      type: 'base',
      name: 'clientes',
      listRule: logado,
      viewRule: logado,
      createRule: logado,
      updateRule: logado,
      deleteRule: "@request.auth.papeis ?= 'admin'",
      fields: [
        { name: 'empresa', type: 'text', required: true, max: 120 },
        { name: 'cor', type: 'text', max: 9 },
        { name: 'status', type: 'select', values: ['Ativo', 'Pausado', 'Cancelado'], maxSelect: 1 },
        { name: 'link_drive', type: 'url' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(clientes)

    // 3) Conteúdos
    const conteudos = new Collection({
      type: 'base',
      name: 'conteudos',
      listRule: logado,
      viewRule: logado,
      createRule: logado,
      updateRule: logado,
      deleteRule: logado,
      fields: [
        { name: 'titulo', type: 'text', required: true, max: 200 },
        { name: 'cliente', type: 'relation', required: true, collectionId: clientes.id, maxSelect: 1, cascadeDelete: false },
        { name: 'formato', type: 'select', values: ['Feed', 'Carrossel', 'Story', 'Reels', 'Encarte', 'Outro'], maxSelect: 1 },
        { name: 'status', type: 'select', required: true, values: ['ideia', 'criacao', 'revisao', 'agendado', 'postado'], maxSelect: 1 },
        { name: 'responsavel', type: 'relation', collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        { name: 'data_publicacao', type: 'date' },
        { name: 'legenda', type: 'text', max: 5000 },
        {
          name: 'arte',
          type: 'file',
          maxSelect: 1,
          maxSize: 15 * 1024 * 1024,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
          thumbs: ['600x0'],
        },
        { name: 'link_drive', type: 'url' },
        { name: 'link_canva', type: 'url' },
        { name: 'link_post', type: 'url' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_conteudos_data ON conteudos (data_publicacao)'],
    })
    app.save(conteudos)

    // 4) Comentários
    const comentarios = new Collection({
      type: 'base',
      name: 'comentarios',
      listRule: logado,
      viewRule: logado,
      createRule: `${logado} && @request.body.autor = @request.auth.id`,
      updateRule: 'autor = @request.auth.id',
      deleteRule: 'autor = @request.auth.id',
      fields: [
        { name: 'conteudo', type: 'relation', required: true, collectionId: conteudos.id, maxSelect: 1, cascadeDelete: true },
        { name: 'autor', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
        { name: 'texto', type: 'text', required: true, max: 2000 },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(comentarios)

    // 5) Atividades (feed "quem fez o quê")
    const atividades = new Collection({
      type: 'base',
      name: 'atividades',
      listRule: logado,
      viewRule: logado,
      createRule: `${logado} && @request.body.autor = @request.auth.id`,
      updateRule: null, // ninguém edita o histórico
      deleteRule: "@request.auth.papeis ?= 'admin'",
      fields: [
        { name: 'autor', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
        { name: 'acao', type: 'text', required: true, max: 80 },
        { name: 'descricao', type: 'text', max: 200 },
        { name: 'conteudo', type: 'relation', collectionId: conteudos.id, maxSelect: 1, cascadeDelete: false },
        { name: 'created', type: 'autodate', onCreate: true },
      ],
    })
    app.save(atividades)
  },
  (app) => {
    for (const nome of ['atividades', 'comentarios', 'conteudos', 'clientes']) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch {}
    }
    const users = app.findCollectionByNameOrId('users')
    users.fields.removeByName('papeis')
    app.save(users)
  },
)
