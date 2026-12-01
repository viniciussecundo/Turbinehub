// Turbine Hub — funções compartilhadas pelas rotas (carregadas com require dentro de cada handler).
// Este arquivo NÃO termina em .pb.js de propósito: o PocketBase não o executa sozinho.

const SESSAO_DIAS = 30
const PAPEIS = ['socio', 'design', 'social', 'trafego', 'atendimento']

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

function papeis(perfil) {
  return perfil.getStringSlice('papeis') || []
}

function ehSocio(perfil) {
  return papeis(perfil).indexOf('socio') >= 0
}

function totalSocios(app) {
  return app.findRecordsByFilter('perfis', "papeis ~ 'socio'", '', 0, 0).length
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

// Autorização de um sócio: pela sessão (X-Perfil) ou por { perfil, codigo } no corpo
function socioAutorizou(e, body) {
  const sessao = perfilDaSessao(e)
  if (sessao && ehSocio(sessao)) return sessao
  const a = (body && body.autorizacao) || null
  if (!a || !a.perfil) return null
  try {
    const p = e.app.findRecordById('perfis', String(a.perfil))
    if (ehSocio(p) && p.getString('codigo') === String(a.codigo || '')) return p
  } catch {}
  return null
}

function exigirSocio(e) {
  const p = perfilDaSessao(e)
  if (!p) throw new ForbiddenError('Entre de novo no seu perfil.', { sessao: 'expirada' })
  if (!ehSocio(p)) throw new ForbiddenError('Somente sócios acessam o Financeiro.')
  return p
}

function exportar(app, perfil, comToken) {
  const out = perfil.publicExport()
  if (comToken) out.token = emitirToken(app, perfil)
  return out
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
  PAPEIS,
  ehSocio,
  totalSocios,
  perfilDaSessao,
  socioAutorizou,
  exigirSocio,
  exportar,
  FIN,
  colecaoFin,
  preencherFin,
}
