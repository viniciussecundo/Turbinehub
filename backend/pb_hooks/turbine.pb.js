/// <reference path="../pb_data/types.d.ts" />
// Turbine Hub — regras do servidor
// Obs.: no PocketBase cada handler roda isolado; por isso as validações ficam dentro de cada um.

// ---------------------------------------------------------------------------
// Configuração por variáveis de ambiente (Docker, Coolify ou config.bat)
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET  -> liga o login com Google
//   TURBINE_EMAILS                           -> e-mails Google autorizados (separados por vírgula)
// ---------------------------------------------------------------------------
onBootstrap((e) => {
  e.next() // espera o app (banco) ficar pronto

  const users = e.app.findCollectionByNameOrId('users')
  const id = $os.getenv('GOOGLE_CLIENT_ID')
  const secret = $os.getenv('GOOGLE_CLIENT_SECRET')
  if (id && secret) {
    unmarshal({ oauth2: { enabled: true, providers: [{ name: 'google', clientId: id, clientSecret: secret }] } }, users)
    e.app.save(users)
    console.log('[turbine] login com Google configurado')
  }

  const emails = ($os.getenv('TURBINE_EMAILS') || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes('@'))
  for (const email of emails) {
    try {
      e.app.findAuthRecordByEmail('users', email)
    } catch {
      const r = new Record(users)
      r.setEmail(email)
      r.setVerified(true)
      r.setPassword($security.randomString(40))
      r.set('name', 'Turbine Tech')
      e.app.save(r)
      console.log('[turbine] conta autorizada: ' + email)
    }
  }
})

// ---------------------------------------------------------------------------
// Perfis (estilo Netflix) — o código nunca sai do servidor
//   - Ao entrar, o perfil recebe uma "sessão" assinada (token), enviada no header X-Perfil.
//   - CEO (máx. 3) gerencia equipe e tags. Depois do primeiro CEO, criar/excluir perfis
//     exige autorização de um CEO (sessão ou código).
// ---------------------------------------------------------------------------

// Entrar num perfil: confere o código e devolve a sessão
routerAdd(
  'POST',
  '/api/turbine/perfis/entrar',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const body = e.requestInfo().body || {}
    let perfil
    try {
      perfil = e.app.findRecordById('perfis', String(body.perfil || ''))
    } catch {
      throw new NotFoundError('Perfil não encontrado.')
    }
    if (perfil.getString('codigo') !== String(body.codigo || '')) {
      throw new BadRequestError('Código incorreto.')
    }
    return e.json(200, u.exportar(e.app, perfil, true))
  },
  $apis.requireAuth('users'),
)

// Perfil da sessão atual (com as áreas liberadas pelas tags)
routerAdd(
  'GET',
  '/api/turbine/perfis/eu',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const p = u.exigirSessao(e)
    return e.json(200, u.exportar(e.app, p, false))
  },
  $apis.requireAuth('users'),
)

// Criar perfil
routerAdd(
  'POST',
  '/api/turbine/perfis',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const body = e.requestInfo().body || {}
    const nome = String(body.nome || '').trim()
    const codigo = String(body.codigo || '')
    if (!nome) throw new BadRequestError('Informe o nome do perfil.')
    if (!/^[0-9]{4,8}$/.test(codigo)) throw new BadRequestError('O código deve ter de 4 a 8 números.')

    const primeiro = u.totalCEOs(e.app) === 0
    if (!primeiro && !u.ceoAutorizou(e, body)) {
      throw new ForbiddenError('Para criar um perfil, um CEO precisa autorizar com o código dele.')
    }

    const r = new Record(e.app.findCollectionByNameOrId('perfis'))
    r.set('nome', nome)
    r.set('cor', String(body.cor || '#ff6b1a'))
    r.set('codigo', codigo)
    r.set('tags', u.tagsValidas(e.app, body.tags))
    // o primeiro perfil é sempre CEO; depois, CEO só se pedido e houver vaga
    if (primeiro) r.set('ceo', true)
    else if (body.ceo) u.definirCEO(e.app, r, true)
    e.app.save(r)
    return e.json(200, u.exportar(e.app, r, false))
  },
  $apis.requireAuth('users'),
)

// Editar perfil
//   - a própria pessoa (com o código atual): nome, cor, código
//   - um CEO: também tags, CEO e redefinir código esquecido (sem o código atual)
routerAdd(
  'PATCH',
  '/api/turbine/perfis/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const body = e.requestInfo().body || {}
    let r
    try {
      r = e.app.findRecordById('perfis', e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Perfil não encontrado.')
    }
    const donoOk = r.getString('codigo') === String(body.codigo_atual || '')
    const ceo = u.ceoAutorizou(e, body) || (donoOk && u.ehCEO(r) ? r : null)
    if (!donoOk && !ceo) throw new BadRequestError('Código atual incorreto.')

    if (body.nome !== undefined) {
      const nome = String(body.nome).trim()
      if (!nome) throw new BadRequestError('Informe o nome do perfil.')
      r.set('nome', nome)
    }
    if (body.cor !== undefined) r.set('cor', String(body.cor))
    if (Array.isArray(body.tags)) {
      const novas = u.tagsValidas(e.app, body.tags)
      const antes = r.getStringSlice('tags') || []
      const mudou = novas.length !== antes.length || novas.some((t) => antes.indexOf(t) < 0)
      if (mudou) {
        if (!ceo) throw new ForbiddenError('Só um CEO pode dar ou tirar tags.')
        r.set('tags', novas)
      }
    }
    if (body.ceo !== undefined && Boolean(body.ceo) !== u.ehCEO(r)) {
      if (!ceo) throw new ForbiddenError('Só um CEO pode dar ou tirar a tag de CEO.')
      u.definirCEO(e.app, r, Boolean(body.ceo))
    }
    if (body.codigo_novo) {
      const novo = String(body.codigo_novo)
      if (!/^[0-9]{4,8}$/.test(novo)) throw new BadRequestError('O código deve ter de 4 a 8 números.')
      r.set('codigo', novo)
    }
    e.app.save(r)
    return e.json(200, u.exportar(e.app, r, false))
  },
  $apis.requireAuth('users'),
)

// Excluir perfil — só com autorização de um CEO
routerAdd(
  'DELETE',
  '/api/turbine/perfis/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const body = e.requestInfo().body || {}
    if (!u.ceoAutorizou(e, body)) throw new ForbiddenError('Só um CEO pode excluir perfis.')
    let r
    try {
      r = e.app.findRecordById('perfis', e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Perfil não encontrado.')
    }
    if (u.ehCEO(r) && u.totalCEOs(e.app) <= 1) throw new BadRequestError('Precisa existir pelo menos um CEO.')
    e.app.delete(r)
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)

// ---------------------------------------------------------------------------
// Tags (estilo Discord) — só CEOs criam, editam e excluem
// ---------------------------------------------------------------------------
routerAdd(
  'POST',
  '/api/turbine/tags',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirCEO(e)
    const body = e.requestInfo().body || {}
    const nome = String(body.nome || '').trim().replace(/^@/, '')
    if (!nome) throw new BadRequestError('Dê um nome para a tag.')
    if (nome.toLowerCase() === 'ceo' || nome.toLowerCase() === 'todos') throw new BadRequestError('Esse nome é reservado.')
    const r = new Record(e.app.findCollectionByNameOrId('tags'))
    r.set('nome', nome)
    r.set('cor', String(body.cor || '#64748b'))
    r.set('permissoes', (Array.isArray(body.permissoes) ? body.permissoes : []).filter((p) => u.AREAS.indexOf(p) >= 0))
    r.set('ordem', e.app.findRecordsByFilter('tags', '', '', 0, 0).length)
    r.set('base', false)
    e.app.save(r)
    return e.json(200, r)
  },
  $apis.requireAuth('users'),
)

routerAdd(
  'PATCH',
  '/api/turbine/tags/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirCEO(e)
    const body = e.requestInfo().body || {}
    let r
    try {
      r = e.app.findRecordById('tags', e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Tag não encontrada.')
    }
    if (body.nome !== undefined && !r.getBool('base')) {
      const nome = String(body.nome).trim().replace(/^@/, '')
      if (!nome) throw new BadRequestError('Dê um nome para a tag.')
      if (nome.toLowerCase() === 'ceo' || nome.toLowerCase() === 'todos') throw new BadRequestError('Esse nome é reservado.')
      r.set('nome', nome)
    }
    if (body.cor !== undefined) r.set('cor', String(body.cor))
    if (Array.isArray(body.permissoes)) r.set('permissoes', body.permissoes.filter((p) => u.AREAS.indexOf(p) >= 0))
    e.app.save(r)
    return e.json(200, r)
  },
  $apis.requireAuth('users'),
)

routerAdd(
  'DELETE',
  '/api/turbine/tags/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirCEO(e)
    let r
    try {
      r = e.app.findRecordById('tags', e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Tag não encontrada.')
    }
    if (r.getBool('base')) throw new BadRequestError('A tag @todos não pode ser excluída.')
    // tira a tag de quem tinha
    for (const p of e.app.findRecordsByFilter('perfis', 'tags ~ {:id}', '', 0, 0, { id: r.id })) {
      p.set('tags', (p.getStringSlice('tags') || []).filter((t) => t !== r.id))
      e.app.save(p)
    }
    e.app.delete(r)
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)

// ---------------------------------------------------------------------------
// Financeiro — só quem tem uma tag que libera "financeiro" (CEOs sempre)
// (cobrancas = recebimentos dos clientes, recibos = despesas)
// ---------------------------------------------------------------------------
routerAdd(
  'GET',
  '/api/turbine/fin/{col}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirArea(e, 'financeiro')
    const { nome, cfg } = u.colecaoFin(e)
    const lista = e.app.findRecordsByFilter(nome, '', cfg.ordem, 0, 0)
    return e.json(200, lista)
  },
  $apis.requireAuth('users'),
)

routerAdd(
  'POST',
  '/api/turbine/fin/{col}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirArea(e, 'financeiro')
    const { nome, cfg } = u.colecaoFin(e)
    const r = new Record(e.app.findCollectionByNameOrId(nome))
    if (nome === 'cobrancas') r.set('status', 'aberto')
    u.preencherFin(e, r, cfg)
    e.app.save(r)
    return e.json(200, r)
  },
  $apis.requireAuth('users'),
)

routerAdd(
  'PATCH',
  '/api/turbine/fin/{col}/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirArea(e, 'financeiro')
    const { nome, cfg } = u.colecaoFin(e)
    let r
    try {
      r = e.app.findRecordById(nome, e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Registro não encontrado.')
    }
    u.preencherFin(e, r, cfg)
    e.app.save(r)
    return e.json(200, r)
  },
  $apis.requireAuth('users'),
)

routerAdd(
  'DELETE',
  '/api/turbine/fin/{col}/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirArea(e, 'financeiro')
    const { nome } = u.colecaoFin(e)
    try {
      e.app.delete(e.app.findRecordById(nome, e.request.pathValue('id')))
    } catch {
      throw new NotFoundError('Registro não encontrado.')
    }
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)

// Baixar comprovante/recibo (o arquivo é protegido; só sai por aqui)
routerAdd(
  'GET',
  '/api/turbine/fin/{col}/{id}/arquivo',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirArea(e, 'financeiro')
    const { nome, cfg } = u.colecaoFin(e)
    let r
    try {
      r = e.app.findRecordById(nome, e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Registro não encontrado.')
    }
    const arquivo = r.getString(cfg.arquivo)
    if (!arquivo) throw new NotFoundError('Sem arquivo anexado.')
    const fsys = e.app.newFilesystem()
    try {
      fsys.serve(e.response, e.request, r.baseFilesPath() + '/' + arquivo, arquivo)
    } finally {
      fsys.close()
    }
  },
  $apis.requireAuth('users'),
)
