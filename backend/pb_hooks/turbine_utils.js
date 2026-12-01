// Turbine Hub — funções compartilhadas pelas rotas (carregadas com require dentro de cada handler).
// Este arquivo NÃO termina em .pb.js de propósito: o PocketBase não o executa sozinho.

const SESSAO_DIAS = 30
const MAX_CEOS = 3
// Áreas do app que uma tag pode liberar (mesma lista da migração 1764800000_tags.js)
const AREAS = ['conteudos', 'clientes', 'financeiro']

// Chave que assina a "sessão do perfil". Criada sozinha na primeira vez.
function segredo(app) {
  try {
    return app.findFirstRecordByData('segredos', 'chave', 'sessao_perfil').getString('valor')
  } catch {
    const r = new Record(app.findCollectionByNameOrId('segredos'))
    r.set('chave', 'sessao_perfil')
    r.set('valor', $security.randomString(64))
    app.save(r)
    return r.getString('valor')
  }
}

function ehCEO(perfil) {
  return Boolean(perfil && perfil.getBool('ceo'))
}

function totalCEOs(app) {
  return app.findRecordsByFilter('perfis', 'ceo = true', '', 0, 0).length
}

// Áreas liberadas: CEO = tudo; senão, @todos + tags do perfil
function permissoes(app, perfil) {
  if (ehCEO(perfil)) return AREAS.slice()
  const out = {}
  const ids = perfil.getStringSlice('tags') || []
  for (const t of app.findRecordsByFilter('tags', 'base = true', '', 0, 0)) {
    for (const p of t.getStringSlice('permissoes') || []) out[p] = true
  }
  for (const id of ids) {
    try {
      const t = app.findRecordById('tags', id)
      for (const p of t.getStringSlice('permissoes') || []) out[p] = true
    } catch {}
  }
  return AREAS.filter((a) => out[a])
}

function emitirToken(app, perfil) {
  return $security.createJWT({ perfil: perfil.id, tipo: 'perfil' }, segredo(app), SESSAO_DIAS * 86400)
}

// Perfil que está usando o app (header X-Perfil), ou null
function perfilDaSessao(e) {
  const token = e.request.header.get('X-Perfil')
  if (!token) return null
  try {
    const claims = $security.parseJWT(token, segredo(e.app))
    if (claims.tipo !== 'perfil') return null
    return e.app.findRecordById('perfis', String(claims.perfil))
  } catch {
    return null
  }
}

// Autorização de um CEO: pela sessão (X-Perfil) ou por { perfil, codigo } no corpo
function ceoAutorizou(e, body) {
  const sessao = perfilDaSessao(e)
  if (sessao && ehCEO(sessao)) return sessao
  const a = (body && body.autorizacao) || null
  if (!a || !a.perfil) return null
  try {
    const p = e.app.findRecordById('perfis', String(a.perfil))
    if (ehCEO(p) && p.getString('codigo') === String(a.codigo || '')) return p
  } catch {}
  return null
}

function exigirSessao(e) {
  const p = perfilDaSessao(e)
  if (!p) throw new ForbiddenError('Entre de novo no seu perfil.', { sessao: 'expirada' })
  return p
}

function exigirCEO(e) {
  const p = exigirSessao(e)
  if (!ehCEO(p)) throw new ForbiddenError('Somente CEOs gerenciam tags e equipe.')
  return p
}

function exigirArea(e, area) {
  const p = exigirSessao(e)
  if (permissoes(e.app, p).indexOf(area) < 0) throw new ForbiddenError('Suas tags não liberam esta área. Fale com um CEO.')
  return p
}

function exportar(app, perfil, comToken) {
  const out = perfil.publicExport()
  out.permissoes = permissoes(app, perfil)
  if (comToken) out.token = emitirToken(app, perfil)
  return out
}

// Valida a lista de tags enviada (só ids existentes e que não sejam a @todos)
function tagsValidas(app, lista) {
  if (!Array.isArray(lista)) return []
  const out = []
  for (const id of lista) {
    try {
      const t = app.findRecordById('tags', String(id))
      if (!t.getBool('base') && out.indexOf(t.id) < 0) out.push(t.id)
    } catch {}
  }
  return out
}

// Liga/desliga CEO respeitando as 3 vagas e o mínimo de 1
function definirCEO(app, perfil, quer) {
  const era = ehCEO(perfil)
  if (quer && !era && totalCEOs(app) >= MAX_CEOS) throw new BadRequestError('As ' + MAX_CEOS + ' vagas de CEO já estão ocupadas.')
  if (!quer && era && totalCEOs(app) <= 1) throw new BadRequestError('Precisa existir pelo menos um CEO.')
  perfil.set('ceo', Boolean(quer))
}

// ---- Financeiro
const FIN = {
  cobrancas: {
    campos: ['cliente', 'descricao', 'valor', 'vencimento', 'status', 'pago_em', 'forma', 'obs'],
    arquivo: 'comprovante',
    ordem: '-vencimento',
  },
  recibos: {
    campos: ['descricao', 'categoria', 'valor', 'data', 'obs'],
    arquivo: 'arquivo',
    ordem: '-data',
  },
}

function colecaoFin(e) {
  const nome = e.request.pathValue('col')
  if (!FIN[nome]) throw new NotFoundError('Não encontrado.')
  return { nome, cfg: FIN[nome] }
}

function preencherFin(e, r, cfg) {
  const body = e.requestInfo().body || {}
  for (const c of cfg.campos) {
    if (body[c] !== undefined) r.set(c, body[c])
  }
  let arquivos = []
  try {
    arquivos = e.findUploadedFiles(cfg.arquivo) || []
  } catch {}
  if (arquivos.length) r.set(cfg.arquivo, arquivos[0])
  else if (String(body.remover_arquivo || '') === 'true') r.set(cfg.arquivo, '')
}

module.exports = {
  AREAS,
  MAX_CEOS,
  ehCEO,
  totalCEOs,
  permissoes,
  perfilDaSessao,
  ceoAutorizou,
  exigirSessao,
  exigirCEO,
  exigirArea,
  exportar,
  tagsValidas,
  definirCEO,
  FIN,
  colecaoFin,
  preencherFin,
}
