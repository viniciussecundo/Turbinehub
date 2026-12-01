/// <reference path="../pb_data/types.d.ts" />
// Turbine Hub — sistema de tags (estilo Discord)
//
// - CEO: marcação fixa no perfil (máx. 3). CEO vê tudo e é quem gerencia tags e equipe.
// - tags: criadas pelos CEOs; cada tag libera áreas do app ("permissoes").
// - A tag "base" (@todos) vale para todo mundo, mesmo sem tag nenhuma.
// - Substitui o antigo campo "papeis": socio -> CEO (até 3); demais funções -> tags.

const AREAS = ['conteudos', 'clientes', 'financeiro']

migrate(
  (app) => {
    const conta = "@request.auth.collectionName = 'users'"

    // 1) Coleção de tags (todos veem; só as rotas do servidor alteram)
    const tags = new Collection({
      type: 'base',
      name: 'tags',
      listRule: conta,
      viewRule: conta,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'nome', type: 'text', required: true, max: 32 },
        { name: 'cor', type: 'text', max: 9 },
        { name: 'permissoes', type: 'select', values: AREAS, maxSelect: AREAS.length },
        { name: 'base', type: 'bool' },
        { name: 'ordem', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(tags)

    const nova = (nome, cor, permissoes, ordem, base = false) => {
      const r = new Record(tags)
      r.set('nome', nome)
      r.set('cor', cor)
      r.set('permissoes', permissoes)
      r.set('ordem', ordem)
      r.set('base', base)
      app.save(r)
      return r.id
    }
    nova('todos', '#64748b', ['conteudos'], 0, true)
    const porPapel = {
      design: nova('Design', '#a855f7', ['conteudos', 'clientes'], 1),
      social: nova('Social media', '#0ea5e9', ['conteudos', 'clientes'], 2),
      trafego: nova('Tráfego pago', '#22c55e', ['conteudos', 'clientes'], 3),
      atendimento: nova('Atendimento', '#eab308', ['conteudos', 'clientes'], 4),
    }

    // 2) Perfis: CEO + tags
    const perfis = app.findCollectionByNameOrId('perfis')
    perfis.fields.add(new BoolField({ name: 'ceo' }))
    perfis.fields.add(new RelationField({ name: 'tags', collectionId: tags.id, maxSelect: 50, cascadeDelete: false }))
    app.save(perfis)

    // 3) Converte papéis antigos
    let ceos = 0
    for (const p of app.findRecordsByFilter('perfis', '', 'created', 0, 0)) {
      const papeis = p.getStringSlice('papeis') || []
      if (papeis.indexOf('socio') >= 0 && ceos < 3) {
        p.set('ceo', true)
        ceos++
      }
      p.set('tags', papeis.map((x) => porPapel[x]).filter(Boolean))
      app.saveNoValidate(p)
    }

    perfis.fields.removeByName('papeis')
    app.save(perfis)
  },
  (app) => {
    const perfis = app.findCollectionByNameOrId('perfis')
    perfis.fields.removeByName('ceo')
    perfis.fields.removeByName('tags')
    perfis.fields.add(new SelectField({ name: 'papeis', values: ['socio', 'design', 'social', 'trafego', 'atendimento'], maxSelect: 5 }))
    app.save(perfis)
    try {
      app.delete(app.findCollectionByNameOrId('tags'))
    } catch {}
  },
)
