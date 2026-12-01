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
// ---------------------------------------------------------------------------

// Entrar num perfil: confere o código
routerAdd(
  'POST',
  '/api/turbine/perfis/entrar',
  (e) => {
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
    return e.json(200, perfil)
  },
  $apis.requireAuth('users'),
)

// Criar perfil
routerAdd(
  'POST',
  '/api/turbine/perfis',
  (e) => {
    const body = e.requestInfo().body || {}
    const nome = String(body.nome || '').trim()
    const codigo = String(body.codigo || '')
    if (!nome) throw new BadRequestError('Informe o nome do perfil.')
    if (!/^[0-9]{4,8}$/.test(codigo)) throw new BadRequestError('O código deve ter de 4 a 8 números.')

    const col = e.app.findCollectionByNameOrId('perfis')
    const r = new Record(col)
    r.set('nome', nome)
    r.set('cor', String(body.cor || '#ff6b1a'))
    r.set('papeis', Array.isArray(body.papeis) ? body.papeis : [])
    r.set('codigo', codigo)
    e.app.save(r)
    return e.json(200, r)
  },
  $apis.requireAuth('users'),
)

// Editar perfil (nome, cor, papéis e/ou código) — exige o código atual
routerAdd(
  'PATCH',
  '/api/turbine/perfis/{id}',
  (e) => {
    const body = e.requestInfo().body || {}
    let r
    try {
      r = e.app.findRecordById('perfis', e.request.pathValue('id'))
    } catch {
      throw new NotFoundError('Perfil não encontrado.')
    }
    if (r.getString('codigo') !== String(body.codigo_atual || '')) {
      throw new BadRequestError('Código atual incorreto.')
    }
    if (body.nome !== undefined) {
      const nome = String(body.nome).trim()
      if (!nome) throw new BadRequestError('Informe o nome do perfil.')
      r.set('nome', nome)
    }
    if (body.cor !== undefined) r.set('cor', String(body.cor))
    if (Array.isArray(body.papeis)) r.set('papeis', body.papeis)
    if (body.codigo_novo) {
      const novo = String(body.codigo_novo)
      if (!/^[0-9]{4,8}$/.test(novo)) throw new BadRequestError('O código deve ter de 4 a 8 números.')
      r.set('codigo', novo)
    }
    e.app.save(r)
    return e.json(200, r)
  },
  $apis.requireAuth('users'),
)
