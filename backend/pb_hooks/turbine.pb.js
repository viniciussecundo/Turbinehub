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
//   - Depois que existe um sócio, criar/excluir perfis e mudar funções exige autorização de um sócio.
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

// Perfil da sessão atual (confere se a sessão ainda vale)
routerAdd(
  'GET',
  '/api/turbine/perfis/eu',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const p = u.perfilDaSessao(e)
    if (!p) throw new ForbiddenError('Sessão do perfil expirada.', { sessao: 'expirada' })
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
    const papeis = (Array.isArray(body.papeis) ? body.papeis : []).filter((p) => u.PAPEIS.indexOf(p) >= 0)
    if (!nome) throw new BadRequestError('Informe o nome do perfil.')
    if (!/^[0-9]{4,8}$/.test(codigo)) throw new BadRequestError('O código deve ter de 4 a 8 números.')

    const primeiroSocio = u.totalSocios(e.app) === 0
    if (!primeiroSocio && !u.socioAutorizou(e, body)) {
      throw new ForbiddenError('Para criar um perfil, um sócio precisa autorizar com o código dele.')
    }
    if (primeiroSocio && papeis.indexOf('socio') < 0) {
      throw new BadRequestError('O primeiro perfil precisa ser de um sócio.')
    }

    const r = new Record(e.app.findCollectionByNameOrId('perfis'))
    r.set('nome', nome)
    r.set('cor', String(body.cor || '#ff6b1a'))
    r.set('papeis', papeis)
    r.set('codigo', codigo)
    e.app.save(r)
    return e.json(200, u.exportar(e.app, r, false))
  },
  $apis.requireAuth('users'),
)

// Editar perfil (nome, cor, funções e/ou código)
//   - a própria pessoa: com o código atual (nome, cor, código)
//   - um sócio: sem o código atual (ex.: redefinir código esquecido) e pode mudar funções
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
    const socio = u.socioAutorizou(e, body) || (donoOk && u.ehSocio(r) ? r : null)
    if (!donoOk && !socio) throw new BadRequestError('Código atual incorreto.')

    if (body.nome !== undefined) {
      const nome = String(body.nome).trim()
      if (!nome) throw new BadRequestError('Informe o nome do perfil.')
      r.set('nome', nome)
    }
    if (body.cor !== undefined) r.set('cor', String(body.cor))
    if (Array.isArray(body.papeis)) {
      const novos = body.papeis.filter((p) => u.PAPEIS.indexOf(p) >= 0)
      const antes = r.getStringSlice('papeis') || []
      const mudou = novos.length !== antes.length || novos.some((p) => antes.indexOf(p) < 0)
      if (mudou) {
        if (!socio) throw new ForbiddenError('Só um sócio pode mudar as funções de um perfil.')
        if (u.ehSocio(r) && novos.indexOf('socio') < 0 && u.totalSocios(e.app) <= 1) {
          throw new BadRequestError('Precisa existir pelo menos um sócio.')
        }
        r.set('papeis', novos)
      }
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

// Excluir perfil — só com autorização de um sócio
routerAdd(
  'DELETE',
  '/api/turbine/perfis/{id}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    const body = e.requestInfo().body || {}
    if (!u.socioAutorizou(e, body)) throw new ForbiddenError('Só um sócio pode excluir perfis.')
    let r
    try {
      r = e.app.findRecordById('perfis', e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Perfil não encontrado.')
    }
    if (u.ehSocio(r) && u.totalSocios(e.app) <= 1) throw new BadRequestError('Precisa existir pelo menos um sócio.')
    e.app.delete(r)
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)

// ---------------------------------------------------------------------------
// Financeiro — só sócios (cobrancas = recebimentos dos clientes, recibos = despesas)
// ---------------------------------------------------------------------------
routerAdd(
  'GET',
  '/api/turbine/fin/{col}',
  (e) => {
    const u = require(`${__hooks}/turbine_utils.js`)
    u.exigirSocio(e)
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
    u.exigirSocio(e)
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
    u.exigirSocio(e)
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
    u.exigirSocio(e)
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
    u.exigirSocio(e)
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
