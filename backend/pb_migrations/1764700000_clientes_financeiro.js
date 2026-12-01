/// <reference path="../pb_data/types.d.ts" />
// Turbine Hub — papéis da equipe, ficha completa de Clientes e Financeiro (só sócios)
//
// - Papéis: socio, design, social, trafego, atendimento ("admin"/"financeiro" viram "socio").
// - Clientes: contato, redes, responsável, pasta do Google Drive, observações.
// - Financeiro: "cobrancas" (o que os clientes pagam) e "recibos" (despesas/recibos da agência).
//   As duas coleções NÃO têm regras de acesso (só o servidor lê). O acesso é feito pelas rotas
//   /api/turbine/fin/* que conferem se o perfil que está usando é sócio (ver pb_hooks).
// - "segredos": guarda a chave que assina a sessão de cada perfil (ninguém lê pela API).

const PAPEIS = ['socio', 'design', 'social', 'trafego', 'atendimento']

migrate(
  (app) => {
    // 1) Papéis dos perfis (aceita os antigos só durante a conversão)
    const perfis = app.findCollectionByNameOrId('perfis')
    const campoPapeis = perfis.fields.getByName('papeis')
    campoPapeis.values = [...PAPEIS, 'admin', 'financeiro', 'criacao']
    campoPapeis.maxSelect = PAPEIS.length + 3
    app.save(perfis)

    for (const p of app.findAllRecords('perfis')) {
      const antigos = p.get('papeis') || []
      const novos = new Set()
      for (const x of antigos) {
        if (x === 'admin' || x === 'financeiro') novos.add('socio')
        else if (x === 'criacao') novos.add('design')
        else novos.add(x)
      }
      p.set('papeis', [...novos])
      app.saveNoValidate(p)
    }
    campoPapeis.values = PAPEIS
    campoPapeis.maxSelect = PAPEIS.length
    app.save(perfis)

    // 2) Ficha do cliente
    const clientes = app.findCollectionByNameOrId('clientes')
    for (const f of [
      new RelationField({ name: 'responsavel', collectionId: perfis.id, maxSelect: 1, cascadeDelete: false }),
      new TextField({ name: 'segmento', max: 60 }),
      new TextField({ name: 'cidade', max: 80 }),
      new TextField({ name: 'contato_nome', max: 80 }),
      new TextField({ name: 'whatsapp', max: 30 }),
      new EmailField({ name: 'email' }),
      new TextField({ name: 'instagram', max: 60 }),
      new TextField({ name: 'servicos', max: 200 }),
      new DateField({ name: 'inicio' }),
      new TextField({ name: 'observacoes', max: 5000 }),
    ]) {
      clientes.fields.add(f)
    }
    app.save(clientes)

    // 3) Segredos (somente servidor)
    const segredos = new Collection({
      type: 'base',
      name: 'segredos',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'chave', type: 'text', required: true, max: 60 },
        { name: 'valor', type: 'text', required: true, hidden: true, max: 200 },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_segredos_chave ON segredos (chave)'],
    })
    app.save(segredos)

    const ARQUIVOS = [
      'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf',
    ]

    // 4) Cobranças (recebimentos dos clientes)
    const cobrancas = new Collection({
      type: 'base',
      name: 'cobrancas',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'cliente', type: 'relation', required: true, collectionId: clientes.id, maxSelect: 1, cascadeDelete: false },
        { name: 'descricao', type: 'text', max: 200 },
        { name: 'valor', type: 'number', required: true, min: 0 },
        { name: 'vencimento', type: 'date', required: true },
        { name: 'status', type: 'select', required: true, values: ['aberto', 'pago', 'cancelado'], maxSelect: 1 },
        { name: 'pago_em', type: 'date' },
        { name: 'forma', type: 'select', values: ['Pix', 'Boleto', 'Transferência', 'Cartão', 'Dinheiro'], maxSelect: 1 },
        { name: 'comprovante', type: 'file', maxSelect: 1, maxSize: 10 * 1024 * 1024, mimeTypes: ARQUIVOS, protected: true },
        { name: 'obs', type: 'text', max: 1000 },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_cobrancas_venc ON cobrancas (vencimento)'],
    })
    app.save(cobrancas)

    // 5) Recibos e despesas da agência
    const recibos = new Collection({
      type: 'base',
      name: 'recibos',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'descricao', type: 'text', required: true, max: 200 },
        {
          name: 'categoria',
          type: 'select',
          values: ['Ferramentas e assinaturas', 'Impostos', 'Pró-labore', 'Equipe / freelas', 'Equipamentos', 'Anúncios (verba própria)', 'Outros'],
          maxSelect: 1,
        },
        { name: 'valor', type: 'number', required: true, min: 0 },
        { name: 'data', type: 'date', required: true },
        { name: 'arquivo', type: 'file', maxSelect: 1, maxSize: 10 * 1024 * 1024, mimeTypes: ARQUIVOS, protected: true },
        { name: 'obs', type: 'text', max: 1000 },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_recibos_data ON recibos (data)'],
    })
    app.save(recibos)
  },
  (app) => {
    for (const nome of ['recibos', 'cobrancas', 'segredos']) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch {}
    }
    const clientes = app.findCollectionByNameOrId('clientes')
    for (const n of ['responsavel', 'segmento', 'cidade', 'contato_nome', 'whatsapp', 'email', 'instagram', 'servicos', 'inicio', 'observacoes']) {
      clientes.fields.removeByName(n)
    }
    app.save(clientes)
  },
)
