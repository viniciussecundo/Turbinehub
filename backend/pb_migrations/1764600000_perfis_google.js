/// <reference path="../pb_data/types.d.ts" />
// Turbine Hub — acesso só pela conta Google da Turbine + perfis da equipe (estilo Netflix)
//
// - "users" passa a ser só a CONTA DA AGÊNCIA (login exclusivo com Google; sem senha;
//   ninguém se cadastra sozinho: só e-mails pré-cadastrados entram).
// - "perfis" são as pessoas da equipe, cada uma com um código interno (PIN).
// - Responsáveis, comentários e atividades passam a apontar para "perfis".

migrate(
  (app) => {
    const conta = "@request.auth.collectionName = 'users'"

    // 1) Conta da agência: só Google
    const users = app.findCollectionByNameOrId('users')
    unmarshal(
      {
        passwordAuth: { enabled: false }, // o Google é ligado ao configurar o client id (painel ou variáveis)
        listRule: 'id = @request.auth.id',
        viewRule: 'id = @request.auth.id',
        createRule: null, // impede que qualquer outro Google crie conta
        updateRule: null,
        deleteRule: null,
      },
      users,
    )
    users.fields.removeByName('papeis')
    app.save(users)

    // 2) Perfis da equipe
    const perfis = new Collection({
      type: 'base',
      name: 'perfis',
      listRule: conta,
      viewRule: conta,
      createRule: null, // criação/edição pelas rotas /api/turbine/perfis (validam o código)
      updateRule: null,
      deleteRule: null, // excluir: só pelo painel /_/
      fields: [
        { name: 'nome', type: 'text', required: true, max: 40 },
        { name: 'cor', type: 'text', max: 9 },
        { name: 'papeis', type: 'select', values: ['admin', 'financeiro', 'criacao', 'trafego'], maxSelect: 4 },
        { name: 'codigo', type: 'text', required: true, hidden: true, pattern: '^[0-9]{4,8}$' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(perfis)

    // 3) Regras: tudo exige a conta Google da agência (antes de trocar as relações,
    //    porque as regras antigas citam os campos "autor")
    for (const nome of ['clientes', 'conteudos', 'comentarios']) {
      const col = app.findCollectionByNameOrId(nome)
      col.listRule = conta
      col.viewRule = conta
      col.createRule = conta
      col.updateRule = conta
      col.deleteRule = conta
      app.save(col)
    }
    const atv = app.findCollectionByNameOrId('atividades')
    atv.listRule = conta
    atv.viewRule = conta
    atv.createRule = conta
    atv.updateRule = null
    atv.deleteRule = null
    app.save(atv)
    // 4) Relações passam de users -> perfis (projeto novo: valores antigos são descartados)
    const trocarRelacao = (colNome, campo, required) => {
      const col = app.findCollectionByNameOrId(colNome)
      col.fields.removeByName(campo)
      app.save(col)
      col.fields.add(new RelationField({ name: campo, required, collectionId: perfis.id, maxSelect: 1, cascadeDelete: false }))
      app.save(col)
    }
    trocarRelacao('conteudos', 'responsavel', false)
    trocarRelacao('comentarios', 'autor', false)
    trocarRelacao('atividades', 'autor', false)

  },
  (app) => {
    // volta parcial (desenvolvimento)
    try {
      app.delete(app.findCollectionByNameOrId('perfis'))
    } catch {}
    const users = app.findCollectionByNameOrId('users')
    unmarshal({ passwordAuth: { enabled: true } }, users)
    app.save(users)
  },
)
