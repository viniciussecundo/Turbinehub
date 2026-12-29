// Turbine Hub — API (Hono) rodando num Cloudflare Worker (entrada: server/worker.js)
//
// Acesso em 2 etapas:
//   1) conta Google da agência  -> cookie "th_conta"  (só e-mails de TURBINE_EMAILS)
//   2) perfil da pessoa + código -> cookie "th_perfil" (estilo Netflix)
// O que cada perfil vê depende das tags (estilo Discord). CEO (máx. 3) vê tudo.
//
// Ligações (wrangler.jsonc): DB (D1) e ARQUIVOS (R2)
// Variáveis: SESSION_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TURBINE_EMAILS
import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import {
  AREAS, MAX_CEOS, SESSAO_DIAS, MIME_DOC, MIME_IMAGEM, MIME_CAIXA, MAX_MIDIA_MB,
  agora, assinar, bumpVersao, codigoValido, confereCodigo, erro, garantirBanco, hashCodigo,
  json, lerCorpo, limpar, novoId, receberArquivo, salvarArquivo, servirArquivo, verificar,
} from './lib.js'
import { lerDinheiro } from '../frontend/src/lib/dinheiro.js'
import { DIAS_AVISO, DIAS_LIMPEZA, LIMITE_GRATIS, somarDias } from '../frontend/src/lib/limpeza.js'
import { POR_VEZ, anexosDe, diaBR, gravarLimpeza, limparPosts, limpezaLigada, postsVencidos } from './limpeza.js'

const app = new Hono().basePath('/api')

// ---------------------------------------------------------------------------
// Infra
// ---------------------------------------------------------------------------
app.onError((e, c) => {
  if (e instanceof HTTPException) return e.getResponse()
  console.error(e)
  return c.json({ message: 'Erro no servidor. Tente de novo.' }, 500)
})

app.use('*', async (c, next) => {
  if (!c.env.DB) throw erro(500, 'Banco D1 não está ligado ao projeto (binding "DB").')
  await garantirBanco(c.env.DB)
  await next()
})

const seguro = (c) => new URL(c.req.url).protocol === 'https:'
const cookieOpts = (c, dias = SESSAO_DIAS) => ({ path: '/', httpOnly: true, secure: seguro(c), sameSite: 'Lax', maxAge: dias * 86400 })
const emailsAutorizados = (env) =>
  String(env.TURBINE_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes('@'))

app.get('/saude', (c) => c.json({ ok: true }))

// ---------------------------------------------------------------------------
// 1) Conta Google da agência
// ---------------------------------------------------------------------------
app.get('/auth/google', async (c) => {
  if (!c.env.GOOGLE_CLIENT_ID) return c.redirect('/?erro=google')
  const state = novoId() + novoId()
  setCookie(c, 'th_state', state, cookieOpts(c, 1 / 144)) // 10 min
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID,
    redirect_uri: new URL('/api/auth/callback', c.req.url).toString(),
    response_type: 'code',
    scope: 'openid email',
    state,
    prompt: 'select_account',
  })
  return c.redirect(url.toString())
})

app.get('/auth/callback', async (c) => {
  const { code, state } = c.req.query()
  const esperado = getCookie(c, 'th_state')
  deleteCookie(c, 'th_state', { path: '/' })
  if (!code || !state || state !== esperado) return c.redirect('/?erro=login')

  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: c.env.GOOGLE_CLIENT_ID,
      client_secret: c.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: new URL('/api/auth/callback', c.req.url).toString(),
      grant_type: 'authorization_code',
    }),
  })
  if (!r.ok) return c.redirect('/?erro=login')
  const { id_token } = await r.json()
  // O id_token veio direto do Google por HTTPS (troca do código), então basta ler o conteúdo
  let dados = {}
  try {
    dados = JSON.parse(atob(id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
  } catch {}
  const email = String(dados.email || '').toLowerCase()
  if (!dados.email_verified || dados.aud !== c.env.GOOGLE_CLIENT_ID || !emailsAutorizados(c.env).includes(email)) {
    return c.redirect('/?erro=acesso')
  }
  setCookie(c, 'th_conta', await assinar(c.env.SESSION_SECRET, { t: 'conta', email }), cookieOpts(c))
  return c.redirect('/')
})

// Login de desenvolvimento/teste (só existe com DEV_LOGIN=1; nunca ligue em produção)
app.post('/auth/dev', async (c) => {
  if (c.env.DEV_LOGIN !== '1') throw erro(404, 'Não encontrado.')
  const { email } = await lerCorpo(c)
  if (!emailsAutorizados(c.env).includes(String(email || '').toLowerCase())) throw erro(403, 'E-mail sem acesso.')
  setCookie(c, 'th_conta', await assinar(c.env.SESSION_SECRET, { t: 'conta', email: String(email).toLowerCase() }), cookieOpts(c))
  return c.json({ email })
})

app.post('/auth/sair', (c) => {
  deleteCookie(c, 'th_conta', { path: '/' })
  deleteCookie(c, 'th_perfil', { path: '/' })
  return c.json({ ok: true })
})

// Daqui para baixo: exige a conta Google da agência
app.use('*', async (c, next) => {
  const s = await verificar(c.env.SESSION_SECRET, getCookie(c, 'th_conta'))
  if (!s || s.t !== 'conta' || !emailsAutorizados(c.env).includes(s.email)) throw erro(401, 'Entre com a conta Google da agência.', 'conta')
  c.set('conta', s.email)
  await next()
})

app.get('/conta', (c) => c.json({ email: c.get('conta') }))

// ---------------------------------------------------------------------------
// Perfis, CEO e tags
// ---------------------------------------------------------------------------
const publico = (p) => ({
  id: p.id, nome: p.nome, cor: p.cor, ceo: Boolean(p.ceo), tags: json(p.tags), foto: p.foto || '',
  // sequência de dias entrando no Hub (todos veem: ranking na barra do topo)
  login_dia: p.login_dia || '', login_seq: p.login_seq || 0, login_recorde: p.login_recorde || 0,
})

// "Dia do Hub": vira às 6h da manhã de Brasília (UTC-3, sem horário de verão) → UTC - 9 h
const diaHub = (ms = Date.now()) => new Date(ms - 9 * 3600e3).toISOString().slice(0, 10)
const diaAnterior = (dia) => new Date(Date.parse(dia + 'T12:00:00Z') - 86400e3).toISOString().slice(0, 10)

async function listarTags(db) {
  const { results } = await db.prepare('SELECT * FROM tags ORDER BY ordem, created').all()
  return results.map((t) => ({ ...t, base: Boolean(t.base), permissoes: json(t.permissoes) }))
}

async function permissoesDe(db, perfil) {
  if (perfil.ceo) return AREAS.slice()
  const meus = json(perfil.tags)
  const ativas = (await listarTags(db)).filter((t) => t.base || meus.includes(t.id))
  return AREAS.filter((a) => ativas.some((t) => t.permissoes.includes(a)))
}

const acharPerfil = (db, id) => db.prepare('SELECT * FROM perfis WHERE id = ?').bind(String(id || '')).first()
const totalCEOs = async (db) => (await db.prepare('SELECT COUNT(*) AS n FROM perfis WHERE ceo = 1').first()).n

async function perfilDaSessao(c) {
  const s = await verificar(c.env.SESSION_SECRET, getCookie(c, 'th_perfil'))
  if (!s || s.t !== 'perfil') return null
  const p = await acharPerfil(c.env.DB, s.id)
  // trocar o código derruba quem entrou com o antigo
  return p && s.v === versaoCodigo(p) ? p : null
}
// O sal muda a cada troca de código (e não revela o código): serve de "versão" dentro da sessão
const versaoCodigo = (p) => String(p.codigo_hash || '').split('$')[0]
const abrirSessaoPerfil = async (c, p) =>
  setCookie(c, 'th_perfil', await assinar(c.env.SESSION_SECRET, { t: 'perfil', id: p.id, v: versaoCodigo(p) }), cookieOpts(c))

// ÚNICO jeito de conferir o código de alguém: 5 erros = perfil bloqueado por 5 minutos, em qualquer rota.
// A tentativa é contada ANTES de conferir, num comando só (várias ao mesmo tempo não escapam do limite).
async function conferirCodigo(c, p, codigo) {
  if (!codigo) return false
  const db = c.env.DB
  const muitas = () => erro(429, 'Muitas tentativas. Espere 5 minutos e tente de novo.')
  const r = await db
    .prepare('UPDATE perfis SET falhas = falhas + 1 WHERE id = ?1 AND bloqueado_ate <= ?2 RETURNING falhas')
    .bind(p.id, agora())
    .first()
  if (!r) throw muitas()
  const bloquear = () =>
    db.prepare('UPDATE perfis SET falhas = 0, bloqueado_ate = ? WHERE id = ?').bind(new Date(Date.now() + 5 * 60e3).toISOString(), p.id).run()
  if (r.falhas > 5) {
    await bloquear()
    throw muitas()
  }
  if (await confereCodigo(c.env.SESSION_SECRET, String(codigo), p.codigo_hash)) {
    await db.prepare("UPDATE perfis SET falhas = 0, bloqueado_ate = '' WHERE id = ?").bind(p.id).run()
    return true
  }
  if (r.falhas >= 5) await bloquear()
  return false
}

// Autorização de CEO: pela sessão ou por { perfil, codigo } de um CEO
async function ceoAutorizou(c, body) {
  const sessao = await perfilDaSessao(c)
  if (sessao?.ceo) return sessao
  const a = body?.autorizacao
  if (!a?.perfil) return null
  const p = await acharPerfil(c.env.DB, a.perfil)
  if (p?.ceo && (await conferirCodigo(c, p, a.codigo))) return p
  return null
}

async function tagsValidas(db, lista) {
  if (!Array.isArray(lista)) return []
  const validas = new Set((await listarTags(db)).filter((t) => !t.base).map((t) => t.id))
  return [...new Set(lista.map(String).filter((id) => validas.has(id)))]
}

async function definirCEO(db, perfil, quer) {
  const total = await totalCEOs(db)
  if (quer && !perfil.ceo && total >= MAX_CEOS) throw erro(400, `As ${MAX_CEOS} vagas de CEO já estão ocupadas.`)
  if (!quer && perfil.ceo && total <= 1) throw erro(400, 'Precisa existir pelo menos um CEO.')
  perfil.ceo = quer ? 1 : 0
}

app.get('/perfis', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM perfis ORDER BY created').all()
  return c.json(results.map(publico))
})

app.get('/tags', async (c) => c.json(await listarTags(c.env.DB)))

// Entrar no perfil (com proteção contra chute de código: 5 erros = 5 minutos bloqueado)
app.post('/perfis/entrar', async (c) => {
  const db = c.env.DB
  const body = await lerCorpo(c)
  const p = await acharPerfil(db, body.perfil)
  if (!p) throw erro(404, 'Perfil não encontrado.')
  if (!(await conferirCodigo(c, p, body.codigo))) throw erro(400, 'Código incorreto.')
  await abrirSessaoPerfil(c, p)
  return c.json({ ...publico(p), permissoes: await permissoesDe(db, p) })
})

app.post('/perfis/sair', (c) => {
  deleteCookie(c, 'th_perfil', { path: '/' })
  return c.json({ ok: true })
})

app.post('/perfis', async (c) => {
  const db = c.env.DB
  const body = await lerCorpo(c)
  const nome = String(body.nome || '').trim()
  if (!nome || nome.length > 40) throw erro(400, 'Informe o nome do perfil (até 40 letras).')
  if (!codigoValido(body.codigo)) throw erro(400, 'O código deve ter de 4 a 8 números.')
  const primeiro = (await totalCEOs(db)) === 0
  if (!primeiro && !(await ceoAutorizou(c, body))) throw erro(403, 'Para criar um perfil, um CEO precisa autorizar com o código dele.')

  const p = {
    id: novoId(),
    nome,
    cor: String(body.cor || '#ff6b1a').slice(0, 9),
    codigo_hash: await hashCodigo(c.env.SESSION_SECRET, String(body.codigo)),
    ceo: primeiro ? 1 : 0,
    tags: JSON.stringify(await tagsValidas(db, body.tags)),
  }
  if (!primeiro && body.ceo) await definirCEO(db, p, true)
  const t = agora()
  await db.batch([
    db.prepare('INSERT INTO perfis (id, nome, cor, codigo_hash, ceo, tags, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(p.id, p.nome, p.cor, p.codigo_hash, p.ceo, p.tags, t, t),
    bumpVersao(db),
  ])
  return c.json({ ...publico(p), permissoes: await permissoesDe(db, p) })
})

// Editar perfil: a própria pessoa (código atual) muda nome, cor e código;
// um CEO também muda tags, CEO e redefine código esquecido.
app.patch('/perfis/:id', async (c) => {
  const db = c.env.DB
  const body = await lerCorpo(c)
  const p = await acharPerfil(db, c.req.param('id'))
  if (!p) throw erro(404, 'Perfil não encontrado.')
  const sessao = await perfilDaSessao(c)
  const autorizado = await ceoAutorizou(c, body)
  const donoOk = !autorizado && (await conferirCodigo(c, p, body.codigo_atual))
  const ceo = autorizado || (donoOk && p.ceo ? p : null)
  if (!donoOk && !ceo) throw erro(400, 'Código atual incorreto.')

  if (body.nome !== undefined) {
    const nome = String(body.nome).trim()
    if (!nome || nome.length > 40) throw erro(400, 'Informe o nome do perfil (até 40 letras).')
    p.nome = nome
  }
  if (body.cor !== undefined) p.cor = String(body.cor).slice(0, 9)
  if (Array.isArray(body.tags)) {
    const novas = await tagsValidas(db, body.tags)
    const antes = json(p.tags)
    if (novas.length !== antes.length || novas.some((t) => !antes.includes(t))) {
      if (!ceo) throw erro(403, 'Só um CEO pode dar ou tirar tags.')
      p.tags = JSON.stringify(novas)
    }
  }
  if (body.ceo !== undefined && Boolean(body.ceo) !== Boolean(p.ceo)) {
    if (!ceo) throw erro(403, 'Só um CEO pode dar ou tirar a tag de CEO.')
    await definirCEO(db, p, Boolean(body.ceo))
  }
  if (body.codigo_novo) {
    if (!codigoValido(body.codigo_novo)) throw erro(400, 'O código deve ter de 4 a 8 números.')
    p.codigo_hash = await hashCodigo(c.env.SESSION_SECRET, String(body.codigo_novo))
  }
  await db.batch([
    db.prepare('UPDATE perfis SET nome = ?, cor = ?, codigo_hash = ?, ceo = ?, tags = ?, updated = ? WHERE id = ?')
      .bind(p.nome, p.cor, p.codigo_hash, p.ceo, p.tags, agora(), p.id),
    // código novo: libera o bloqueio de quem errou demais
    ...(body.codigo_novo ? [db.prepare("UPDATE perfis SET falhas = 0, bloqueado_ate = '' WHERE id = ?").bind(p.id)] : []),
    bumpVersao(db),
  ])
  // quem trocou o próprio código continua dentro neste aparelho; os outros aparelhos saem
  if (body.codigo_novo && sessao?.id === p.id) await abrirSessaoPerfil(c, p)
  return c.json({ ...publico(p), permissoes: await permissoesDe(db, p) })
})

// Foto do perfil: a própria pessoa (sessão ou código atual) ou um CEO
app.post('/perfis/:id/foto', async (c) => {
  const db = c.env.DB
  const body = await lerCorpo(c)
  const p = await acharPerfil(db, c.req.param('id'))
  if (!p) throw erro(404, 'Perfil não encontrado.')
  const sessao = await perfilDaSessao(c)
  const autorizacao = body.autorizacao_perfil ? { autorizacao: { perfil: body.autorizacao_perfil, codigo: body.autorizacao_codigo } } : body
  const pode =
    sessao?.id === p.id ||
    (await ceoAutorizou(c, autorizacao)) ||
    (await conferirCodigo(c, p, body.codigo_atual))
  if (!pode) throw erro(403, 'Só a própria pessoa (com o código) ou um CEO troca a foto.')
  const antiga = p.foto
  if (String(body.remover || '') === 'true') p.foto = ''
  else {
    const key = await salvarArquivo(c.env.ARQUIVOS, 'perfis', p.id, body.foto, { tipos: MIME_IMAGEM, maxMB: 3 })
    if (!key) throw erro(400, 'Escolha uma imagem (JPG, PNG, WEBP ou GIF).')
    p.foto = key
  }
  await db.batch([db.prepare('UPDATE perfis SET foto = ?, updated = ? WHERE id = ?').bind(p.foto, agora(), p.id), bumpVersao(db)])
  if (antiga && antiga !== p.foto) await c.env.ARQUIVOS?.delete(antiga)
  return c.json({ ...publico(p), permissoes: await permissoesDe(db, p) })
})

app.get('/perfis/:id/foto', async (c) => {
  const p = await acharPerfil(c.env.DB, c.req.param('id'))
  return servirArquivo(c.env.ARQUIVOS, p?.foto)
})

app.delete('/perfis/:id', async (c) => {
  const db = c.env.DB
  const body = await lerCorpo(c)
  if (!(await ceoAutorizou(c, body))) throw erro(403, 'Só um CEO pode excluir perfis.')
  const p = await acharPerfil(db, c.req.param('id'))
  if (!p) throw erro(404, 'Perfil não encontrado.')
  if (p.ceo && (await totalCEOs(db)) <= 1) throw erro(400, 'Precisa existir pelo menos um CEO.')
  // com trabalho em aberto o fluxo travaria (a etapa ficaria na vez de ninguém): primeiro passa para outra pessoa
  const pendentes = (await db.prepare('SELECT titulo, status, envolvidos, trafego FROM conteudos').all()).results.filter((x) => {
    const t = lerTrafego(x.trafego)
    if (t && t.perfil === p.id && t.status !== 'encerrado') return true
    return x.status !== 'postado' && json(x.envolvidos).some((e) => e.perfil === p.id && !e.feito)
  })
  if (pendentes.length) {
    const nomes = pendentes.slice(0, 3).map((x) => `“${x.titulo}”`).join(', ')
    const resto = pendentes.length > 3 ? ` e mais ${pendentes.length - 3}` : ''
    throw erro(400, `${p.nome} ainda tem trabalho em aberto em ${nomes}${resto}. Passe para outra pessoa ou conclua antes de excluir.`)
  }
  await db.batch([
    db.prepare('DELETE FROM perfis WHERE id = ?').bind(p.id),
    db.prepare("UPDATE conteudos SET responsavel = '' WHERE responsavel = ?").bind(p.id),
    db.prepare("UPDATE clientes SET responsavel = '' WHERE responsavel = ?").bind(p.id),
    bumpVersao(db),
  ])
  if (p.foto) await c.env.ARQUIVOS?.delete(p.foto)
  return c.body(null, 204)
})

// ---------------------------------------------------------------------------
// Daqui para baixo: exige estar dentro de um perfil
// ---------------------------------------------------------------------------
app.use('*', async (c, next) => {
  const p = await perfilDaSessao(c)
  if (!p) throw erro(403, 'Entre de novo no seu perfil.', 'perfil')
  c.set('perfil', p)
  c.set('permissoes', await permissoesDe(c.env.DB, p))
  await next()
})

const exigir = (c, ...areas) => {
  if (!areas.some((a) => c.get('permissoes').includes(a))) throw erro(403, 'Suas tags não liberam esta área. Fale com um CEO.')
}
const exigirCEO = (c) => {
  if (!c.get('perfil').ceo) throw erro(403, 'Somente CEOs gerenciam tags e equipe.')
}

app.get('/perfis/eu', (c) => c.json({ ...publico(c.get('perfil')), permissoes: c.get('permissoes') }))

app.get('/versao', async (c) => {
  const v = await c.env.DB.prepare("SELECT valor FROM meta WHERE chave = 'versao'").first()
  return c.json({ versao: v?.valor || 0 })
})

// Tags — só CEOs
const nomeTag = (n) => {
  const nome = String(n || '').trim().replace(/^@/, '')
  if (!nome || nome.length > 32) throw erro(400, 'Dê um nome para a tag (até 32 letras).')
  if (['ceo', 'todos'].includes(nome.toLowerCase())) throw erro(400, 'Esse nome é reservado.')
  return nome
}
const permsValidas = (l) => (Array.isArray(l) ? [...new Set(l.filter((p) => AREAS.includes(p)))] : [])

app.post('/tags', async (c) => {
  exigirCEO(c)
  const db = c.env.DB
  const body = await lerCorpo(c)
  const t = agora()
  const tag = { id: novoId(), nome: nomeTag(body.nome), cor: String(body.cor || '#64748b').slice(0, 9), permissoes: permsValidas(body.permissoes) }
  const ordem = (await db.prepare('SELECT COUNT(*) AS n FROM tags').first()).n
  await db.batch([
    db.prepare('INSERT INTO tags (id, nome, cor, permissoes, base, ordem, created, updated) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
      .bind(tag.id, tag.nome, tag.cor, JSON.stringify(tag.permissoes), ordem, t, t),
    bumpVersao(db),
  ])
  return c.json({ ...tag, base: false, ordem })
})

app.patch('/tags/:id', async (c) => {
  exigirCEO(c)
  const db = c.env.DB
  const body = await lerCorpo(c)
  const tag = await db.prepare('SELECT * FROM tags WHERE id = ?').bind(c.req.param('id')).first()
  if (!tag) throw erro(404, 'Tag não encontrada.')
  if (body.nome !== undefined && !tag.base) tag.nome = nomeTag(body.nome)
  if (body.cor !== undefined) tag.cor = String(body.cor).slice(0, 9)
  if (Array.isArray(body.permissoes)) tag.permissoes = JSON.stringify(permsValidas(body.permissoes))
  await db.batch([
    db.prepare('UPDATE tags SET nome = ?, cor = ?, permissoes = ?, updated = ? WHERE id = ?').bind(tag.nome, tag.cor, tag.permissoes, agora(), tag.id),
    bumpVersao(db),
  ])
  return c.json({ ...tag, base: Boolean(tag.base), permissoes: json(tag.permissoes) })
})

// Papéis do fluxo: sem elas ninguém agenda, posta ou cuida do tráfego
const TAGS_PAPEL = ['social', 'trafego']
app.delete('/tags/:id', async (c) => {
  exigirCEO(c)
  const db = c.env.DB
  const tag = await db.prepare('SELECT * FROM tags WHERE id = ?').bind(c.req.param('id')).first()
  if (!tag) throw erro(404, 'Tag não encontrada.')
  if (tag.base) throw erro(400, 'A tag @todos não pode ser excluída.')
  if (TAGS_PAPEL.includes(tag.id)) throw erro(400, `A tag ${tag.nome} define um papel do fluxo e não pode ser excluída. Se quiser, mude o nome ou a cor.`)
  const { results } = await db.prepare('SELECT id, tags FROM perfis').all()
  const ajustes = results
    .filter((p) => json(p.tags).includes(tag.id))
    .map((p) => db.prepare('UPDATE perfis SET tags = ? WHERE id = ?').bind(JSON.stringify(json(p.tags).filter((t) => t !== tag.id)), p.id))
  await db.batch([db.prepare('DELETE FROM tags WHERE id = ?').bind(tag.id), ...ajustes, bumpVersao(db)])
  return c.body(null, 204)
})

// Presença: a 1ª vez no dia (depois das 6h) conta +1 na sequência. Responde novo=true para o confete.
app.post('/presenca', async (c) => {
  const db = c.env.DB
  const p = c.get('perfil')
  const hoje = diaHub()
  if (p.login_dia === hoje) return c.json({ novo: false, dia: hoje, seq: p.login_seq, recorde: p.login_recorde })
  const seq = p.login_dia === diaAnterior(hoje) ? (p.login_seq || 0) + 1 : 1
  const recorde = Math.max(seq, p.login_recorde || 0)
  // a condição no WHERE evita contar 2× se duas abas chamarem juntas
  const r = await db
    .prepare('UPDATE perfis SET login_dia = ?, login_seq = ?, login_recorde = ? WHERE id = ? AND login_dia != ?')
    .bind(hoje, seq, recorde, p.id, hoje)
    .run()
  if (r.meta?.changes) await bumpVersao(db).run()
  return c.json({ novo: Boolean(r.meta?.changes), dia: hoje, seq, recorde })
})

// ---------------------------------------------------------------------------
// Tudo de uma vez (1 requisição para montar a tela)
// ---------------------------------------------------------------------------
app.get('/tudo', async (c) => {
  const db = c.env.DB
  const perms = c.get('permissoes')
  const pode = (a) => perms.includes(a)
  // lida ANTES dos dados: se alguém gravar no meio da leitura, a próxima checagem percebe e recarrega
  const versao = await db.prepare("SELECT valor FROM meta WHERE chave = 'versao'").first()
  const [perfis, tags, clientes, conteudos, atividades, comentarios, eventos, anexos, campanhas, limpeza] = await Promise.all([
    db.prepare('SELECT * FROM perfis ORDER BY created').all(),
    listarTags(db),
    pode('clientes')
      ? db.prepare('SELECT * FROM clientes ORDER BY empresa COLLATE NOCASE').all()
      : pode('conteudos') || pode('agenda') || pode('financeiro')
        ? db.prepare('SELECT id, empresa, cor, status FROM clientes ORDER BY empresa COLLATE NOCASE').all()
        : { results: [] },
    pode('conteudos') ? db.prepare('SELECT * FROM conteudos ORDER BY data_publicacao').all() : { results: [] },
    // atividade privada (tarefa particular enviada): só para quem enviou e quem recebeu
    pode('conteudos')
      ? db.prepare(`SELECT * FROM atividades WHERE privada = 0 OR autor = ?1 OR instr(para, '"' || ?1 || '"') > 0 ORDER BY created DESC LIMIT 100`).bind(c.get('perfil').id).all()
      : { results: [] },
    pode('conteudos') ? db.prepare('SELECT conteudo, COUNT(*) AS n FROM comentarios GROUP BY conteudo').all() : { results: [] },
    // agenda da equipe + a agenda particular de quem está logado (e as tarefas que ele enviou)
    pode('agenda')
      ? db.prepare("SELECT * FROM eventos WHERE escopo = 'equipe' OR dono = ?1 OR autor = ?1 ORDER BY data, hora").bind(c.get('perfil').id).all()
      : { results: [] },
    pode('conteudos') ? db.prepare('SELECT id, conteudo, campo, nome, tipo, tamanho, autor, created, capa, removido_em FROM anexos ORDER BY created').all() : { results: [] },
    pode('conteudos') ? db.prepare('SELECT * FROM campanhas ORDER BY created DESC').all() : { results: [] },
    limpezaLigada(db),
  ])
  const porConteudo = {}
  for (const a of anexos.results) (porConteudo[a.conteudo] ||= []).push(saidaAnexo(a))
  return c.json({
    versao: versao?.valor || 0,
    perfil: { ...publico(c.get('perfil')), permissoes: perms },
    usuarios: perfis.results.map(publico),
    tags,
    clientes: clientes.results,
    conteudos: conteudos.results.map((x) => ({ ...saidaConteudo(x), anexos: porConteudo[x.id] || [] })),
    atividades: atividades.results.map((a) => ({ ...a, para: json(a.para) })),
    comentarios: Object.fromEntries(comentarios.results.map((r) => [r.conteudo, r.n])),
    eventos: eventos.results,
    campanhas: campanhas.results.map(saidaCampanha),
    limpeza,
  })
})

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------
const SPEC_CLIENTE = {
  empresa: { tipo: 'texto', max: 120, obrigatorio: true, nome: 'Nome do cliente' },
  cor: { tipo: 'texto', max: 9 },
  status: { tipo: 'opcao', opcoes: ['Ativo', 'Pausado', 'Cancelado'] },
  responsavel: { tipo: 'texto', max: 20 },
  segmento: { tipo: 'texto', max: 60 },
  cidade: { tipo: 'texto', max: 80 },
  contato_nome: { tipo: 'texto', max: 80 },
  whatsapp: { tipo: 'texto', max: 30 },
  email: { tipo: 'email', max: 120 },
  instagram: { tipo: 'texto', max: 60 },
  servicos: { tipo: 'texto', max: 200 },
  inicio: { tipo: 'data' },
  link_drive: { tipo: 'url', max: 500, nome: 'Pasta do Drive' },
  observacoes: { tipo: 'texto', max: 5000 },
}

app.post('/clientes', async (c) => {
  exigir(c, 'clientes', 'conteudos') // cadastro rápido também pelo Kanban
  const db = c.env.DB
  const d = limpar(SPEC_CLIENTE, await lerCorpo(c), { criando: true })
  const t = agora()
  const reg = { status: 'Ativo', ...d, id: novoId(), created: t, updated: t }
  const cols = Object.keys(reg)
  await db.batch([
    db.prepare(`INSERT INTO clientes (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((k) => reg[k])),
    bumpVersao(db),
  ])
  return c.json(reg)
})

app.patch('/clientes/:id', async (c) => {
  exigir(c, 'clientes')
  const db = c.env.DB
  const atual = await db.prepare('SELECT * FROM clientes WHERE id = ?').bind(c.req.param('id')).first()
  if (!atual) throw erro(404, 'Cliente não encontrado.')
  const d = limpar(SPEC_CLIENTE, await lerCorpo(c))
  if (d.empresa === '') throw erro(400, 'Informe o nome do cliente.')
  const reg = { ...atual, ...d, updated: agora() }
  const cols = Object.keys(d).concat('updated')
  await db.batch([
    db.prepare(`UPDATE clientes SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((k) => reg[k]), atual.id),
    bumpVersao(db),
  ])
  return c.json(reg)
})

// ---------------------------------------------------------------------------
// Conteúdos, comentários e atividades
// ---------------------------------------------------------------------------
const SPEC_CONTEUDO = {
  titulo: { tipo: 'texto', max: 200, obrigatorio: true, nome: 'Título' },
  cliente: { tipo: 'texto', max: 20, obrigatorio: true, nome: 'Cliente' },
  formato: { tipo: 'opcao', opcoes: ['Feed', 'Carrossel', 'Story', 'Reels', 'Encarte', 'Outro'] },
  status: { tipo: 'opcao', opcoes: ['ideia', 'criacao', 'revisao', 'agendado', 'postado'] },
  responsavel: { tipo: 'texto', max: 20 },
  data_publicacao: { tipo: 'data' },
  legenda: { tipo: 'texto', max: 5000 },
  link_drive: { tipo: 'url', max: 500, nome: 'Link do Drive' },
  link_canva: { tipo: 'url', max: 500, nome: 'Link do Canva' },
  link_post: { tipo: 'url', max: 500, nome: 'Link do post' },
  link_bruto: { tipo: 'url', max: 500, nome: 'Link do material bruto' },
  link_resultado: { tipo: 'url', max: 500, nome: 'Link do resultado' },
}

// Arquivos da demanda: arte final, material bruto e resultado (editado)
const ARQ_CONTEUDO = {
  arte: { pasta: 'artes', tipos: MIME_CAIXA },
  bruto: { pasta: 'brutos', tipos: MIME_CAIXA },
  resultado: { pasta: 'resultados', tipos: MIME_CAIXA },
}

// Fluxo de produção: [{ id, perfil, tarefa, feito, entrega, aceito, entregue, nota, ajuste }] em ORDEM.
// Cada item é uma etapa (a mesma pessoa pode ter mais de uma). id identifica a etapa.
// aceito/feito/entregue/nota/ajuste: só o servidor grava (vêm do registro anterior ou dos endpoints /entregar e /devolver),
// então salvar uma ficha aberta há tempo não desfaz a entrega de ninguém.
async function envolvidosValidos(db, valor, anteriores = [], eu = '') {
  let lista = valor
  if (typeof lista === 'string') lista = json(lista, null)
  if (!Array.isArray(lista)) throw erro(400, 'Lista de envolvidos inválida.')
  if (lista.length > 12) throw erro(400, 'No máximo 12 etapas por demanda.')
  const { results } = await db.prepare('SELECT id FROM perfis').all()
  const ids = new Set(results.map((r) => r.id))
  const vistos = new Set()
  const usados = new Set()
  const out = []
  for (const e of lista) {
    const perfil = String(e?.perfil || '')
    let id = String(e?.id || '')
    if (!/^[a-z0-9]{4,20}$/i.test(id) || vistos.has(id)) id = ''
    // etapa antiga: pelo id; registros de antes das etapas (sem id) casam pela pessoa
    let antes = id ? anteriores.find((x) => x.id === id) : null
    if (!antes) antes = anteriores.find((x, k) => !x.id && x.perfil === perfil && !usados.has(k))
    // quem saiu da equipe só continua nas etapas que já entregou (histórico)
    if (!ids.has(perfil) && !(antes?.feito && antes.perfil === perfil)) continue
    if (antes) usados.add(anteriores.indexOf(antes))
    if (!id) id = novoId()
    vistos.add(id)
    const tarefa = String(e?.tarefa || '').trim()
    if (tarefa.length > 500) throw erro(400, 'Descrição da tarefa passou de 500 caracteres.')
    const entrega = String(e?.entrega || '').slice(0, 10)
    if (entrega && !/^\d{4}-\d{2}-\d{2}$/.test(entrega)) throw erro(400, 'Data de entrega inválida.')
    const jaAceitou = anteriores.find((x) => x.perfil === perfil && x.aceito)?.aceito
    const aceito = antes?.aceito || jaAceitou || (perfil === eu ? agora() : '')
    const feito = Boolean(antes?.feito)
    const entregue = feito ? antes.entregue || '' : ''
    // paralelo = corre ao mesmo tempo que a etapa anterior (a 1ª etapa nunca é paralela)
    const paralelo = out.length > 0 && (e?.paralelo === true || e?.paralelo === 'true')
    out.push({ id, perfil, tarefa, feito, entrega, aceito, entregue, nota: feito ? antes?.nota || '' : '', ajuste: antes?.ajuste || '', paralelo })
  }
  return JSON.stringify(out)
}

// Fluxo de produção: as etapas seguem a ordem da lista. Entregar passa o bastão para a próxima.
// Muda a etapa do Kanban sozinho: começa → Criação; tudo entregue → Revisão interna.
function statusAposFluxo(status, lista) {
  const tudo = lista.length > 0 && lista.every((e) => e.feito)
  if (tudo && ['ideia', 'criacao'].includes(status)) return 'revisao'
  if (!tudo && lista.some((e) => e.feito) && status === 'ideia') return 'criacao'
  if (!tudo && ['revisao', 'agendado'].includes(status)) return 'criacao'
  return status
}

// grupos de etapas que correm juntas; "na vez" = pendentes do 1º grupo com pendência
function gruposFluxo(lista) {
  const g = []
  lista.forEach((e, i) => (i > 0 && e.paralelo ? g[g.length - 1].push(i) : g.push([i])))
  return g
}
function naVez(lista) {
  for (const g of gruposFluxo(lista)) {
    const p = g.filter((i) => !lista[i].feito)
    if (p.length) return p
  }
  return []
}

// Papéis: a tag "Social media" (id social) aprova, agenda e posta; a tag "Tráfego pago" (id trafego) cuida dos anúncios.
// CEOs podem tudo (cobrem férias e urgências).
const temTag = (p, id) => Boolean(p?.ceo) || json(p?.tags).includes(id)
const ehSocial = (p) => temTag(p, 'social')
const ehTrafego = (p) => temTag(p, 'trafego')

// Lê o tráfego de um post ('' ou JSON antigo/estranho = não vai para tráfego)
function lerTrafego(txt) {
  const t = json(txt || 'null', null)
  return t && typeof t === 'object' && !Array.isArray(t) && t.status ? t : null
}
// Formato de saída de um conteúdo (JSONs já abertos)
const saidaConteudo = (x) => ({ ...x, guardar: Boolean(x.guardar), removidos: typeof x.removidos === 'string' ? json(x.removidos, {}) : x.removidos || {}, envolvidos: typeof x.envolvidos === 'string' ? json(x.envolvidos) : x.envolvidos, trafego: lerTrafego(typeof x.trafego === 'string' ? x.trafego : JSON.stringify(x.trafego || '')) })

// Arquivo extra como o site recebe: sem a chave do armazenamento; da capa vai só o nome (serve de versão na URL)
const saidaAnexo = ({ chave: _k, ...a }) => ({ ...a, capa: a.capa ? a.capa.split('/').pop() : '' })

async function lerConteudo(c) {
  const atual = await c.env.DB.prepare('SELECT * FROM conteudos WHERE id = ?').bind(c.req.param('id')).first()
  if (!atual) throw erro(404, 'Conteúdo não encontrado.')
  return atual
}

async function gravarFluxo(c, atual, lista, trafego = atual.trafego || '') {
  const db = c.env.DB
  const status = statusAposFluxo(atual.status, lista)
  const t = agora()
  await db.batch([
    db.prepare('UPDATE conteudos SET envolvidos = ?, status = ?, trafego = ?, updated = ? WHERE id = ?').bind(JSON.stringify(lista), status, trafego, t, atual.id),
    bumpVersao(db),
  ])
  return saidaConteudo({ ...atual, envolvidos: lista, status, trafego, updated: t })
}

// Entregar a etapa (a própria; o responsável pelo post pode entregar por alguém)
app.post('/conteudos/:id/entregar', async (c) => {
  exigir(c, 'conteudos')
  const eu = c.get('perfil').id
  const body = await lerCorpo(c)
  const atual = await lerConteudo(c)
  const lista = json(atual.envolvidos)
  const etapa = String(body.etapa || '')
  const quem = String(body.perfil || eu)
  // a etapa pedida, ou a primeira pendente da pessoa
  const i = etapa ? lista.findIndex((e) => e.id === etapa) : lista.findIndex((e) => e.perfil === quem && !e.feito)
  if (i < 0) throw erro(400, 'Etapa não encontrada nesta demanda.')
  const perfil = lista[i].perfil
  if (perfil !== eu && atual.responsavel !== eu && !c.get('perfil').ceo) throw erro(403, 'Só a própria pessoa ou o responsável pelo post entrega esta etapa.')
  const nota = String(body.nota || '').trim()
  if (nota.length > 500) throw erro(400, 'O recado passou de 500 caracteres.')
  const e = lista[i]
  if (!e.feito) {
    Object.assign(e, { feito: true, entregue: agora(), nota, ajuste: '', aceito: e.aceito || agora() })
  }
  const salvo = await gravarFluxo(c, atual, lista)
  // para quem vai o bastão: se o grupo desta etapa ainda tem gente trabalhando, ninguém novo (aguardando);
  // senão, as pessoas do próximo grupo pendente
  const grupo = gruposFluxo(lista).find((g) => g.includes(i))
  const aguardando = [...new Set(grupo.filter((k) => !lista[k].feito).map((k) => lista[k].perfil))]
  const proximos = aguardando.length ? [] : [...new Set(naVez(lista).map((k) => lista[k].perfil))]
  return c.json({ conteudo: salvo, proximo: proximos[0] || '', proximos, aguardando, pronto: lista.every((x) => x.feito) })
})

// Quem pode pedir ajuste: Quem posta e CEO sempre; em produção/revisão, também quem participa do fluxo.
// Depois de agendado (ou da peça aprovada pelo tráfego) só quem aprovou volta atrás. Bate com podePedirAjuste() do front.
function podePedirAjuste(eu, atual, lista, t) {
  const manda = Boolean(eu.ceo) || (atual.responsavel ? atual.responsavel === eu.id : ehSocial(eu)) || (Boolean(t?.anuncio) && t.perfil === eu.id)
  if (manda) return true
  if (atual.status === 'agendado' || (t?.anuncio && t.status !== 'producao')) return false
  return !atual.responsavel || lista.some((e) => e.perfil === eu.id)
}

// Pedir ajuste: reabre a etapa de uma pessoa (o bastão volta para ela) com o motivo
app.post('/conteudos/:id/devolver', async (c) => {
  exigir(c, 'conteudos')
  const body = await lerCorpo(c)
  const atual = await lerConteudo(c)
  if (atual.status === 'postado') throw erro(400, 'Este post já foi publicado.')
  const lista = json(atual.envolvidos)
  const t = lerTrafego(atual.trafego)
  if (!podePedirAjuste(c.get('perfil'), atual, lista, t)) throw erro(403, 'Só quem posta, quem está no fluxo (antes de agendar) ou um CEO pede ajuste.')
  if (t?.anuncio && t.status === 'no_ar') throw erro(400, 'O anúncio está no ar: encerre antes de pedir ajuste.')
  if (t?.anuncio && t.status === 'encerrado') throw erro(400, 'Este anúncio já foi encerrado.')
  const etapa = String(body.etapa || '')
  const e = etapa ? lista.find((x) => x.id === etapa) : lista.findLast((x) => x.perfil === String(body.perfil || '') && x.feito)
  if (!e) throw erro(400, 'Etapa não encontrada nesta demanda.')
  const motivo = String(body.motivo || '').trim()
  if (!motivo) throw erro(400, 'Escreva o que precisa ajustar.')
  if (motivo.length > 500) throw erro(400, 'O motivo passou de 500 caracteres.')
  Object.assign(e, { feito: false, entregue: '', ajuste: motivo })
  // peça de anúncio já aprovada volta para "em produção": reaparece no Kanban e precisa ser aprovada de novo
  if (t?.anuncio && t.status === 'aprovado') Object.assign(t, { status: 'producao', aprovado_em: '' })
  return c.json(await gravarFluxo(c, atual, lista, t ? JSON.stringify(t) : atual.trafego || ''))
})

// chegou arquivo novo na caixa: some o aviso de "foi removido"
const semRemovido = (txt, campo) => {
  const { [campo]: _r, ...resto } = json(txt, {})
  return JSON.stringify(resto)
}

async function salvarConteudo(c, id) {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const body = await lerCorpo(c)
  const atual = id ? await db.prepare('SELECT * FROM conteudos WHERE id = ?').bind(id).first() : null
  if (id && !atual) throw erro(404, 'Conteúdo não encontrado.')
  const d = limpar(SPEC_CONTEUDO, body, { criando: !id })
  // a etapa do quadro é de quem posta (social media); o fluxo de produção muda Criação/Revisão sozinho
  const eu = c.get('perfil')
  if (atual && d.status && d.status !== atual.status && atual.responsavel && atual.responsavel !== eu.id && !eu.ceo) {
    throw erro(403, 'Só quem posta este conteúdo muda a etapa do quadro.')
  }
  // agendar e marcar como postado: só a social media (ou um CEO)
  if (['agendado', 'postado'].includes(d.status) && d.status !== atual?.status && !ehSocial(eu)) {
    throw erro(403, 'Só a social media (ou um CEO) agenda e marca como postado.')
  }
  // "Quem posta" tem que ser social media ou CEO (só confere quando muda: posts antigos continuam abrindo)
  if (d.responsavel && d.responsavel !== atual?.responsavel && !ehSocial(await acharPerfil(db, d.responsavel))) {
    throw erro(400, 'Quem posta precisa ter a tag Social media (ou ser CEO).')
  }
  if (d.cliente && !(await db.prepare('SELECT id FROM clientes WHERE id = ?').bind(d.cliente).first())) throw erro(400, 'Cliente não encontrado.')
  const t = agora()
  const reg = id
    ? { ...atual, ...d, updated: t }
    : { formato: 'Feed', status: 'ideia', envolvidos: '[]', ...d, id: novoId(), arte: '', bruto: '', resultado: '', created: t, updated: t }
  const temEnvolvidos = body.envolvidos !== undefined
  if (temEnvolvidos) reg.envolvidos = await envolvidosValidos(db, body.envolvidos, json(atual?.envolvidos), c.get('perfil').id)

  const antigos = []
  for (const [campo, cfg] of Object.entries(ARQ_CONTEUDO)) {
    const novo = await salvarArquivo(c.env.ARQUIVOS, cfg.pasta, reg.id, body[campo], { tipos: cfg.tipos, maxMB: MAX_MIDIA_MB })
    if (novo) reg[campo] = novo
    else if (String(body[`remover_${campo}`] || '') === 'true') reg[campo] = ''
    if (atual && atual[campo] !== reg[campo]) {
      // a capa era do arquivo que saiu
      antigos.push(...[atual[campo], atual[`capa_${campo}`]].filter(Boolean))
      reg[`capa_${campo}`] = ''
    }
    if (novo && atual) {
      reg.limpar_desde = diaBR()
      reg.removidos = semRemovido(reg.removidos, campo)
    }
  }
  // o prazo da limpeza automática conta de quando virou Postado (ou da data de publicação, se for depois)
  if (reg.status === 'postado' && atual?.status !== 'postado') reg.limpar_desde = diaBR()

  const cols = Object.keys(SPEC_CONTEUDO)
    .filter((k) => !id || k in d)
    .concat(Object.keys(ARQ_CONTEUDO).filter((k) => !id || reg[k] !== atual[k]).flatMap((k) => (id ? [k, `capa_${k}`] : [k])), 'updated', ...['limpar_desde', 'removidos'].filter((k) => reg[k] !== undefined && reg[k] !== atual?.[k]), ...(id && !temEnvolvidos ? [] : ['envolvidos']), ...(id ? [] : ['id', 'created']))
  const sql = id
    ? `UPDATE conteudos SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
    : `INSERT INTO conteudos (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
  await db.batch([db.prepare(sql).bind(...cols.map((k) => reg[k] ?? ''), ...(id ? [id] : [])), bumpVersao(db)])
  for (const k of antigos) await c.env.ARQUIVOS?.delete(k)
  return c.json(saidaConteudo(reg))
}
app.post('/conteudos', (c) => salvarConteudo(c, null))

// A pessoa marcada aceita a requisição (fica registrado quando)
app.post('/conteudos/:id/aceitar', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const eu = c.get('perfil').id
  const atual = await db.prepare('SELECT * FROM conteudos WHERE id = ?').bind(c.req.param('id')).first()
  if (!atual) throw erro(404, 'Conteúdo não encontrado.')
  const lista = json(atual.envolvidos)
  const minhas = lista.filter((e) => e.perfil === eu)
  if (!minhas.length) throw erro(403, 'Você não está nesta demanda.')
  if (minhas.some((e) => !e.aceito)) {
    const t = minhas.find((e) => e.aceito)?.aceito || agora()
    for (const e of minhas) e.aceito ||= t
    await db.batch([db.prepare('UPDATE conteudos SET envolvidos = ?, updated = ? WHERE id = ?').bind(JSON.stringify(lista), agora(), atual.id), bumpVersao(db)])
  }
  return c.json(saidaConteudo({ ...atual, envolvidos: lista }))
})
app.patch('/conteudos/:id', (c) => salvarConteudo(c, c.req.param('id')))

app.delete('/conteudos/:id', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const atual = await db.prepare('SELECT * FROM conteudos WHERE id = ?').bind(c.req.param('id')).first()
  if (!atual) throw erro(404, 'Conteúdo não encontrado.')
  const extras = await db.prepare('SELECT chave, capa FROM anexos WHERE conteudo = ?').bind(atual.id).all()
  await db.batch([
    db.prepare('DELETE FROM conteudos WHERE id = ?').bind(atual.id),
    db.prepare('DELETE FROM comentarios WHERE conteudo = ?').bind(atual.id),
    db.prepare('DELETE FROM anexos WHERE conteudo = ?').bind(atual.id),
    db.prepare("UPDATE eventos SET conteudo = '' WHERE conteudo = ?").bind(atual.id),
    bumpVersao(db),
  ])
  // tudo de uma vez (o R2 aceita até 1000 chaves por pedido)
  const chaves = [...Object.keys(ARQ_CONTEUDO).flatMap((k) => [atual[k], atual[`capa_${k}`]]), ...extras.results.flatMap((a) => [a.chave, a.capa])].filter(Boolean)
  if (chaves.length) await c.env.ARQUIVOS?.delete(chaves)
  return c.body(null, 204)
})

app.get('/conteudos/:id/arte', async (c) => {
  exigir(c, 'conteudos')
  const r = await c.env.DB.prepare('SELECT arte FROM conteudos WHERE id = ?').bind(c.req.param('id')).first()
  return servirArquivo(c.env.ARQUIVOS, r?.arte, c.req.header('range'))
})

app.get('/conteudos/:id/arquivo/:campo', async (c) => {
  exigir(c, 'conteudos')
  const campo = c.req.param('campo')
  if (!ARQ_CONTEUDO[campo]) throw erro(404, 'Não encontrado.')
  const r = await c.env.DB.prepare(`SELECT ${campo} AS k FROM conteudos WHERE id = ?`).bind(c.req.param('id')).first()
  return servirArquivo(c.env.ARQUIVOS, r?.k, c.req.header('range'))
})

// Arquivo principal de uma caixa, mandado puro (o corpo do envio é o próprio arquivo): POST …/arquivo/arte?nome=foto.jpg
app.post('/conteudos/:id/arquivo/:campo', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const campo = c.req.param('campo')
  const cfg = Object.hasOwn(ARQ_CONTEUDO, campo) ? ARQ_CONTEUDO[campo] : null
  if (!cfg) throw erro(400, 'Caixa de arquivo inválida.')
  const { id } = await lerConteudo(c)
  const novo = await receberArquivo(c.env.ARQUIVOS, cfg.pasta, id, c.req.raw, c.req.query('nome'), { tipos: cfg.tipos, maxMB: MAX_MIDIA_MB })
  // o envio pode demorar minutos: lê de novo antes de gravar
  const atual = await db.prepare('SELECT * FROM conteudos WHERE id = ?').bind(id).first()
  if (!atual) {
    await c.env.ARQUIVOS.delete(novo.chave)
    throw erro(404, 'Conteúdo não encontrado.')
  }
  const t = agora()
  const removidos = semRemovido(atual.removidos, campo)
  await db.batch([db.prepare(`UPDATE conteudos SET ${campo} = ?, capa_${campo} = '', removidos = ?, limpar_desde = ?, updated = ? WHERE id = ?`).bind(novo.chave, removidos, diaBR(), t, id), bumpVersao(db)])
  const velhos = [atual[campo], atual[`capa_${campo}`]].filter(Boolean)
  if (velhos.length) await c.env.ARQUIVOS.delete(velhos)
  return c.json(saidaConteudo({ ...atual, [campo]: novo.chave, [`capa_${campo}`]: '', removidos, limpar_desde: diaBR(), updated: t }))
})

// Capa (miniatura JPEG) de um arquivo. Quem faz é o navegador; aqui só guarda ao lado do arquivo.
// ?de= é o arquivo que a pessoa tinha na tela: se já trocaram o arquivo, a capa velha é recusada.
const LIMITE_CAPA = { tipos: ['image/jpeg'], maxMB: 0.5 }
app.post('/conteudos/:id/capa/:campo', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const campo = c.req.param('campo')
  if (!Object.hasOwn(ARQ_CONTEUDO, campo)) throw erro(400, 'Caixa de arquivo inválida.')
  const atual = await lerConteudo(c)
  if (!atual[campo] || atual[campo].split('/').pop() !== c.req.query('de')) throw erro(409, 'Este arquivo já foi trocado.')
  const { chave } = await receberArquivo(c.env.ARQUIVOS, 'capas', atual.id, c.req.raw, `capa-${campo}.jpg`, LIMITE_CAPA)
  const [r] = await db.batch([db.prepare(`UPDATE conteudos SET capa_${campo} = ? WHERE id = ? AND ${campo} = ?`).bind(chave, atual.id, atual[campo]), bumpVersao(db)])
  if (!r.meta.changes) {
    await c.env.ARQUIVOS.delete(chave)
    throw erro(409, 'Este arquivo já foi trocado.')
  }
  if (atual[`capa_${campo}`]) await c.env.ARQUIVOS.delete(atual[`capa_${campo}`])
  return c.json({ capa: chave })
})
app.get('/conteudos/:id/capa/:campo', async (c) => {
  exigir(c, 'conteudos')
  const campo = c.req.param('campo')
  if (!Object.hasOwn(ARQ_CONTEUDO, campo)) throw erro(404, 'Não encontrado.')
  const r = await c.env.DB.prepare(`SELECT capa_${campo} AS k FROM conteudos WHERE id = ?`).bind(c.req.param('id')).first()
  return servirArquivo(c.env.ARQUIVOS, r?.k)
})

// Arquivos extras de uma caixa (várias mídias por caixa). Sobe UM arquivo por envio:
// assim cada arquivo pode ter até 95 MB sem estourar o limite de 100 MB por envio do Cloudflare.
const MAX_ANEXOS = 40
app.post('/conteudos/:id/anexos', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const atual = await lerConteudo(c)
  // jeito atual: arquivo puro com ?campo=&nome=. O formulário continua aceito (página aberta desde antes da atualização)
  const formulario = (c.req.header('content-type') || '').includes('multipart/form-data')
  const body = formulario ? await lerCorpo(c) : {}
  const campo = String((formulario ? body.campo : c.req.query('campo')) || '')
  const cfg = Object.hasOwn(ARQ_CONTEUDO, campo) ? ARQ_CONTEUDO[campo] : null
  if (!cfg) throw erro(400, 'Caixa de arquivo inválida.')
  if (formulario && (!(body.arquivo instanceof File) || !body.arquivo.size)) throw erro(400, 'Escolha um arquivo.')
  const n = await db.prepare('SELECT COUNT(*) AS n FROM anexos WHERE conteudo = ? AND chave != \'\'').bind(atual.id).first()
  if ((n?.n || 0) >= MAX_ANEXOS) throw erro(400, `No máximo ${MAX_ANEXOS} arquivos extras por demanda. Use a pasta do Drive.`)
  const limites = { tipos: cfg.tipos, maxMB: MAX_MIDIA_MB }
  const arq = formulario
    ? {
        chave: await salvarArquivo(c.env.ARQUIVOS, cfg.pasta, atual.id, body.arquivo, limites),
        nome: String(body.arquivo.name || 'arquivo').slice(-120),
        tipo: body.arquivo.type,
        tamanho: body.arquivo.size,
      }
    : await receberArquivo(c.env.ARQUIVOS, cfg.pasta, atual.id, c.req.raw, c.req.query('nome'), limites)
  // excluíram a demanda enquanto o arquivo subia: não deixa arquivo solto
  if (!(await db.prepare('SELECT id FROM conteudos WHERE id = ?').bind(atual.id).first())) {
    await c.env.ARQUIVOS.delete(arq.chave)
    throw erro(404, 'Conteúdo não encontrado.')
  }
  const reg = {
    id: novoId(),
    conteudo: atual.id,
    campo,
    ...arq,
    autor: c.get('perfil').id,
    created: agora(),
  }
  await db.batch([
    db.prepare('INSERT INTO anexos (id, conteudo, campo, chave, nome, tipo, tamanho, autor, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(
      reg.id, reg.conteudo, reg.campo, reg.chave, reg.nome, reg.tipo, reg.tamanho, reg.autor, reg.created,
    ),
    db.prepare('UPDATE conteudos SET updated = ?, limpar_desde = ? WHERE id = ?').bind(reg.created, diaBR(), atual.id),
    bumpVersao(db),
  ])
  return c.json(saidaAnexo(reg))
})

app.get('/conteudos/:id/anexos/:aid', async (c) => {
  exigir(c, 'conteudos')
  const r = await c.env.DB.prepare('SELECT chave FROM anexos WHERE id = ? AND conteudo = ?').bind(c.req.param('aid'), c.req.param('id')).first()
  return servirArquivo(c.env.ARQUIVOS, r?.chave, c.req.header('range'))
})

app.post('/conteudos/:id/anexos/:aid/capa', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const r = await db.prepare('SELECT * FROM anexos WHERE id = ? AND conteudo = ?').bind(c.req.param('aid'), c.req.param('id')).first()
  if (!r) throw erro(404, 'Arquivo não encontrado.')
  const { chave } = await receberArquivo(c.env.ARQUIVOS, 'capas', r.conteudo, c.req.raw, `capa-${r.id}.jpg`, LIMITE_CAPA)
  const [u] = await db.batch([db.prepare('UPDATE anexos SET capa = ? WHERE id = ?').bind(chave, r.id), bumpVersao(db)])
  if (!u.meta.changes) {
    await c.env.ARQUIVOS.delete(chave)
    throw erro(404, 'Arquivo não encontrado.')
  }
  if (r.capa) await c.env.ARQUIVOS.delete(r.capa)
  return c.json(saidaAnexo({ ...r, capa: chave }))
})
app.get('/conteudos/:id/anexos/:aid/capa', async (c) => {
  exigir(c, 'conteudos')
  const r = await c.env.DB.prepare('SELECT capa FROM anexos WHERE id = ? AND conteudo = ?').bind(c.req.param('aid'), c.req.param('id')).first()
  return servirArquivo(c.env.ARQUIVOS, r?.capa)
})

app.delete('/conteudos/:id/anexos/:aid', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const r = await db.prepare('SELECT * FROM anexos WHERE id = ? AND conteudo = ?').bind(c.req.param('aid'), c.req.param('id')).first()
  if (!r) throw erro(404, 'Arquivo não encontrado.')
  await db.batch([db.prepare('DELETE FROM anexos WHERE id = ?').bind(r.id), bumpVersao(db)])
  await c.env.ARQUIVOS?.delete([r.chave, r.capa].filter(Boolean))
  return c.body(null, 204)
})

// ---------------------------------------------------------------------------
// 🚀 Tráfego (ramal opcional): a social media manda, quem tem a tag Tráfego pago cuida
// aguardando → aprovado → no_ar → encerrado; "ajuste" volta para a social media
// ---------------------------------------------------------------------------
const CANAIS_TRAFEGO = ['Meta Ads', 'Google Ads', 'Impulsionar']
const podeMandarTrafego = (eu, atual) => eu.ceo || (ehSocial(eu) && (!atual.responsavel || atual.responsavel === eu.id))

async function gravarTrafego(c, atual, t) {
  const db = c.env.DB
  const agoraT = agora()
  const txt = t ? JSON.stringify(t) : ''
  await db.batch([db.prepare('UPDATE conteudos SET trafego = ?, updated = ? WHERE id = ?').bind(txt, agoraT, atual.id), bumpVersao(db)])
  return c.json(saidaConteudo({ ...atual, trafego: txt, updated: agoraT }))
}

app.post('/conteudos/:id/trafego', async (c) => {
  exigir(c, 'conteudos')
  const eu = c.get('perfil')
  const atual = await lerConteudo(c)
  if (!podeMandarTrafego(eu, atual)) throw erro(403, 'Só a social media deste post (ou um CEO) manda para o tráfego.')
  if (!['agendado', 'postado'].includes(atual.status)) throw erro(400, 'Mande para o tráfego depois de aprovar e agendar o post.')
  const antes = lerTrafego(atual.trafego)
  if (antes && !['aguardando', 'ajuste'].includes(antes.status)) throw erro(400, 'O tráfego já aprovou este post. Peça para ele pelo próprio post.')
  const body = await lerCorpo(c)
  const alvo = await acharPerfil(c.env.DB, body.perfil)
  if (!alvo || !ehTrafego(alvo)) throw erro(400, 'Escolha quem cuida do tráfego (alguém com a tag Tráfego pago).')
  const canais = [...new Set((Array.isArray(body.canais) ? body.canais : []).filter((x) => CANAIS_TRAFEGO.includes(x)))]
  if (!canais.length) throw erro(400, 'Escolha pelo menos uma opção: Meta Ads, Google Ads ou Impulsionar.')
  const verba = body.verba === undefined || body.verba === '' || body.verba === null ? '' : lerDinheiro(body.verba)
  if (verba !== '' && (!Number.isFinite(verba) || verba < 0 || verba > 1e7)) throw erro(400, 'Verba inválida.')
  const recado = String(body.recado || '').trim()
  if (recado.length > 500) throw erro(400, 'O recado passou de 500 caracteres.')
  return gravarTrafego(c, atual, {
    status: 'aguardando', perfil: alvo.id, canais, verba, recado, campanha: antes?.campanha || '',
    pedido_por: eu.id, pedido_em: agora(), ajuste: '', aprovado_em: '', no_ar_em: '', encerrado_em: '', link: '', inicio: '', fim: '',
  })
})

app.delete('/conteudos/:id/trafego', async (c) => {
  exigir(c, 'conteudos')
  const eu = c.get('perfil')
  const atual = await lerConteudo(c)
  if (lerTrafego(atual.trafego)?.anuncio) throw erro(400, 'Esta peça foi pedida pelo tráfego: para desistir, exclua a demanda.')
  if (!podeMandarTrafego(eu, atual)) throw erro(403, 'Só a social media deste post (ou um CEO) tira do tráfego.')
  if (lerTrafego(atual.trafego)?.status === 'no_ar') throw erro(400, 'O anúncio está no ar: peça para encerrar antes de tirar.')
  return gravarTrafego(c, atual, null)
})

// Ações de quem cuida do tráfego: aprovar, ajuste (com motivo), no_ar (link e datas), encerrar
const PASSOS_TRAFEGO = {
  aprovar: ['aguardando', 'producao'], ajuste: ['aguardando', 'aprovado'], no_ar: ['aprovado'], encerrar: ['aprovado', 'no_ar'],
  campanha: ['producao', 'aguardando', 'ajuste', 'aprovado', 'no_ar', 'encerrado'],
}
app.post('/conteudos/:id/trafego/:acao', async (c) => {
  exigir(c, 'conteudos')
  const eu = c.get('perfil')
  const acao = c.req.param('acao')
  if (!PASSOS_TRAFEGO[acao]) throw erro(404, 'Ação não encontrada.')
  const atual = await lerConteudo(c)
  const t = lerTrafego(atual.trafego)
  if (!t) throw erro(400, 'Este post não foi mandado para o tráfego.')
  // ligar a uma campanha: qualquer pessoa do tráfego; o resto: quem cuida deste post (ou CEO)
  if (acao === 'campanha' ? !ehTrafego(eu) : t.perfil !== eu.id && !eu.ceo) throw erro(403, 'Só quem cuida do tráfego deste post (ou um CEO) faz isso.')
  if (!PASSOS_TRAFEGO[acao].includes(t.status)) throw erro(400, 'Esta ação não vale para a etapa atual do tráfego.')
  // peça pedida pelo tráfego: o ajuste é pedido na etapa do fluxo (volta para quem fez)
  if (t.anuncio && acao === 'ajuste') throw erro(400, 'Peça o ajuste na etapa do fluxo de produção.')
  const body = await lerCorpo(c)
  if (acao === 'campanha') {
    const id = String(body.campanha || '')
    if (id && !(await c.env.DB.prepare('SELECT id FROM campanhas WHERE id = ?').bind(id).first())) throw erro(400, 'Campanha não encontrada.')
    t.campanha = id
  }
  if (acao === 'aprovar' && t.status === 'producao' && !json(atual.envolvidos).every((e) => e.feito)) {
    throw erro(400, 'A peça ainda está em produção: aprove depois que todas as etapas forem entregues.')
  }
  if (acao === 'aprovar') Object.assign(t, { status: 'aprovado', aprovado_em: agora(), ajuste: '' })
  if (acao === 'ajuste') {
    const motivo = String(body.motivo || '').trim()
    if (!motivo) throw erro(400, 'Escreva o que precisa ajustar.')
    if (motivo.length > 500) throw erro(400, 'O motivo passou de 500 caracteres.')
    Object.assign(t, { status: 'ajuste', ajuste: motivo, aprovado_em: '' })
  }
  if (acao === 'no_ar') {
    const d = limpar({ link: { tipo: 'url', max: 500, nome: 'Link da campanha' }, inicio: { tipo: 'data' }, fim: { tipo: 'data' } }, body)
    if (d.inicio && d.fim && d.fim < d.inicio) throw erro(400, 'O fim da campanha vem antes do início.')
    Object.assign(t, { status: 'no_ar', no_ar_em: agora(), link: d.link || '', inicio: d.inicio || '', fim: d.fim || '' })
  }
  if (acao === 'encerrar') Object.assign(t, { status: 'encerrado', encerrado_em: agora() })
  return gravarTrafego(c, atual, t)
})


// ---------------------------------------------------------------------------
// 🎨 Pedido de peça do tráfego: quem tem a tag Tráfego pago pede uma arte/vídeo para anúncio.
// Vira uma demanda normal (aceitar → entregar), com o tráfego como "Quem posta": no fim ele aprova a peça,
// que vai direto para "Aprovado" no tráfego (não passa por Agendado/Postado).
// ---------------------------------------------------------------------------
const OBJETIVOS_TRAFEGO = ['Vendas', 'Mensagens no WhatsApp', 'Alcance', 'Visitas na loja', 'Seguidores', 'Outro']
app.post('/anuncios', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const eu = c.get('perfil')
  if (!ehTrafego(eu)) throw erro(403, 'Só quem tem a tag Tráfego pago (ou um CEO) pede peças para anúncio.')
  const body = await lerCorpo(c)
  const d = limpar({
    titulo: { tipo: 'texto', max: 200, obrigatorio: true, nome: 'Título' },
    cliente: { tipo: 'texto', max: 20, obrigatorio: true, nome: 'Cliente' },
    formato: SPEC_CONTEUDO.formato,
    prazo: { tipo: 'data', obrigatorio: true, nome: 'Prazo' },
    briefing: { tipo: 'texto', max: 5000 },
    link_drive: SPEC_CONTEUDO.link_drive,
    objetivo: { tipo: 'opcao', opcoes: OBJETIVOS_TRAFEGO },
  }, body, { criando: true })
  if (!(await db.prepare('SELECT id FROM clientes WHERE id = ?').bind(d.cliente).first())) throw erro(400, 'Cliente não encontrado.')
  const alvo = await acharPerfil(db, body.perfil)
  if (!alvo) throw erro(400, 'Escolha quem vai fazer a peça.')
  const canais = [...new Set((Array.isArray(body.canais) ? body.canais : []).filter((x) => CANAIS_TRAFEGO.includes(x)))]
  if (!canais.length) throw erro(400, 'Escolha pelo menos uma opção: Meta Ads, Google Ads ou Impulsionar.')
  const campanha = String(body.campanha || '')
  if (campanha && !(await db.prepare('SELECT id FROM campanhas WHERE id = ?').bind(campanha).first())) throw erro(400, 'Campanha não encontrada.')
  const tarefa = String(body.tarefa || '').trim().slice(0, 120) || 'Peça para anúncio'
  const t = agora()
  const reg = {
    id: novoId(), titulo: d.titulo, cliente: d.cliente, formato: d.formato || 'Feed', status: 'ideia', responsavel: eu.id,
    data_publicacao: d.prazo, legenda: d.briefing || '', link_drive: d.link_drive || '',
    envolvidos: JSON.stringify([{ id: novoId(), perfil: alvo.id, tarefa, feito: false, entrega: d.prazo, aceito: alvo.id === eu.id ? t : '', entregue: '', nota: '', ajuste: '', paralelo: false }]),
    trafego: JSON.stringify({
      status: 'producao', anuncio: true, perfil: eu.id, canais, verba: '', recado: '', objetivo: d.objetivo || '', campanha,
      pedido_por: eu.id, pedido_em: t, ajuste: '', aprovado_em: '', no_ar_em: '', encerrado_em: '', link: '', inicio: '', fim: '',
    }),
    created: t, updated: t,
  }
  const cols = Object.keys(reg)
  await db.batch([db.prepare(`INSERT INTO conteudos (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((k) => reg[k])), bumpVersao(db)])
  return c.json(saidaConteudo(reg))
})

// ---------------------------------------------------------------------------
// 🗑️ Limpeza automática de arquivos (a rotina diária está em server/limpeza.js)
// ---------------------------------------------------------------------------
// nos testes dá para "viajar no tempo" com ?hoje=; em produção DEV_LOGIN não existe
const hojeDe = (c) => (c.env.DEV_LOGIN === '1' && /^\d{4}-\d\d-\d\d$/.test(c.req.query('hoje') || '') ? c.req.query('hoje') : diaBR())

// 📌 Guardar para sempre (qualquer pessoa). Ao soltar, os arquivos ainda ficam pelo menos 7 dias
app.post('/conteudos/:id/guardar', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const atual = await lerConteudo(c)
  const guardar = (await lerCorpo(c)).guardar === true ? 1 : 0
  const folga = somarDias(hojeDe(c), DIAS_AVISO - DIAS_LIMPEZA)
  const limpar_desde = !guardar && atual.guardar && folga > atual.limpar_desde ? folga : atual.limpar_desde
  await db.batch([db.prepare('UPDATE conteudos SET guardar = ?, limpar_desde = ? WHERE id = ?').bind(guardar, limpar_desde, atual.id), bumpVersao(db)])
  return c.json(saidaConteudo({ ...atual, guardar, limpar_desde }))
})

// Espaço usado e o que já pode sair (só CEOs)
app.get('/limpeza', async (c) => {
  exigirCEO(c)
  const db = c.env.DB
  const tamanhos = new Map()
  let bytes = 0
  let cursor
  for (let i = 0; i < 20; i++) {
    const l = await c.env.ARQUIVOS.list({ cursor })
    for (const o of l.objects) {
      bytes += o.size
      tamanhos.set(o.key, o.size)
    }
    if (!l.truncated) break
    cursor = l.cursor
  }
  const posts = await postsVencidos(db, hojeDe(c))
  const extras = await anexosDe(db, posts)
  return c.json({
    ligada: await limpezaLigada(db),
    bytes,
    limite: LIMITE_GRATIS,
    por_vez: POR_VEZ,
    lista: posts.map((p) => {
      const chaves = [...Object.keys(ARQ_CONTEUDO).map((k) => p[k]), ...extras.filter((a) => a.conteudo === p.id).map((a) => a.chave)].filter(Boolean)
      return { id: p.id, arquivos: chaves.length, bytes: chaves.reduce((s, k) => s + (tamanhos.get(k) || 0), 0) }
    }),
  })
})

// CEO viu a lista e confirmou: limpa só os posts da lista que ele viu (em lotes) e liga a rotina diária. {ligar: false} pausa
app.post('/limpeza', async (c) => {
  exigirCEO(c)
  const db = c.env.DB
  const body = await lerCorpo(c)
  const hoje = hojeDe(c)
  const ids = Array.isArray(body.ids) ? body.ids.slice(0, POR_VEZ) : []
  if (typeof body.ligar === 'boolean') {
    const antes = await limpezaLigada(db)
    if (body.ligar !== Boolean(antes)) await db.batch([gravarLimpeza(db, body.ligar ? hoje : ''), bumpVersao(db)])
  }
  const posts = ids.length ? (await postsVencidos(db, hoje)).filter((p) => ids.includes(p.id)) : []
  const limpos = posts.length ? await limparPosts(c.env, posts, hoje) : 0
  return c.json({ limpos, ligada: await limpezaLigada(db) })
})

// ⧉ Duplicar uma demanda para outro cliente: igual à original, mas começa do zero (Ideia, nada entregue, sem link do post).
// Um cliente por pedido (a tela manda um de cada vez). Os arquivos são copiados: apagar um post não mexe no outro.
app.post('/conteudos/:id/duplicar', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const eu = c.get('perfil')
  const atual = await lerConteudo(c)
  const body = await lerCorpo(c)
  const cliente = String(body.cliente || '')
  if (!cliente || !(await db.prepare('SELECT id FROM clientes WHERE id = ?').bind(cliente).first())) throw erro(400, 'Escolha o cliente da cópia.')
  const antes = lerTrafego(atual.trafego)
  if (antes?.anuncio && !ehTrafego(eu)) throw erro(403, 'Só quem tem a tag Tráfego pago (ou um CEO) duplica peças para anúncio.')
  const pessoas = new Map((await db.prepare('SELECT id, ceo, tags FROM perfis').all()).results.map((p) => [p.id, p]))
  const t = agora()
  // data que já passou não vai: a cópia nasceria atrasada (hoje no horário de Brasília)
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)
  const futura = (d) => (d && d >= hoje ? d : '')
  const etapas = json(atual.envolvidos)
    .filter((e) => pessoas.has(e?.perfil))
    .map((e, i) => ({
      id: novoId(), perfil: e.perfil, tarefa: e.tarefa || '', feito: false, entrega: futura(e.entrega), aceito: e.perfil === eu.id ? t : '',
      entregue: '', nota: '', ajuste: '', paralelo: i > 0 && Boolean(e.paralelo),
    }))
  const posta = pessoas.get(atual.responsavel)
  const id = novoId()
  const reg = {
    id, titulo: atual.titulo, cliente, formato: atual.formato, status: 'ideia', data_publicacao: futura(atual.data_publicacao), legenda: atual.legenda || '',
    responsavel: antes?.anuncio ? (posta && ehTrafego(posta) ? posta.id : eu.id) : posta && ehSocial(posta) ? posta.id : '',
    link_drive: atual.link_drive || '', link_canva: atual.link_canva || '', link_bruto: atual.link_bruto || '', link_resultado: atual.link_resultado || '',
    envolvidos: JSON.stringify(etapas), trafego: '', arte: '', bruto: '', resultado: '', capa_arte: '', capa_bruto: '', capa_resultado: '', created: t, updated: t,
  }
  // peça de anúncio continua peça de anúncio, em produção; a campanha é do outro cliente, então não vai
  if (antes?.anuncio) {
    reg.trafego = JSON.stringify({
      status: 'producao', anuncio: true, perfil: reg.responsavel, canais: antes.canais || [], verba: '', recado: '', objetivo: antes.objetivo || '', campanha: '',
      pedido_por: eu.id, pedido_em: t, ajuste: '', aprovado_em: '', no_ar_em: '', encerrado_em: '', link: '', inicio: '', fim: '',
    })
  }
  const r2 = c.env.ARQUIVOS
  const copiadas = []
  const copiar = async (chave) => {
    const obj = chave ? await r2.get(chave) : null
    if (!obj) return ''
    const nova = `${chave.split('/')[0]}/${id}/${chave.split('/').pop()}`
    await r2.put(nova, obj.body, { httpMetadata: obj.httpMetadata })
    copiadas.push(nova)
    return nova
  }
  const extras = []
  try {
    if (body.arquivos === true && r2) {
      for (const campo of Object.keys(ARQ_CONTEUDO)) {
        reg[campo] = await copiar(atual[campo])
        if (reg[campo]) reg[`capa_${campo}`] = await copiar(atual[`capa_${campo}`])
      }
      const { results } = await db.prepare('SELECT * FROM anexos WHERE conteudo = ? ORDER BY created').bind(atual.id).all()
      for (const a of results) {
        const chave = await copiar(a.chave)
        if (chave) extras.push({ ...a, id: novoId(), conteudo: id, chave, capa: await copiar(a.capa) })
      }
    }
    const inserir = (tabela, x) => {
      const cols = Object.keys(x)
      return db.prepare(`INSERT INTO ${tabela} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((k) => x[k]))
    }
    await db.batch([inserir('conteudos', reg), ...extras.map((a) => inserir('anexos', a)), bumpVersao(db)])
  } catch (e) {
    // não deixa arquivo solto no armazenamento
    if (copiadas.length) await r2.delete(copiadas).catch(() => {})
    console.error(e)
    throw erro(500, 'Não deu para copiar os arquivos. Tente de novo ou duplique sem eles.')
  }
  return c.json({ ...saidaConteudo(reg), anexos: extras.map(saidaAnexo) })
})

// 🎯 Campanhas do tráfego (organizar: nome, cliente, objetivo, canais, verba, datas, situação, peças)
const SPEC_CAMPANHA = {
  nome: { tipo: 'texto', max: 120, obrigatorio: true, nome: 'Nome da campanha' },
  cliente: { tipo: 'texto', max: 20 },
  objetivo: { tipo: 'opcao', opcoes: OBJETIVOS_TRAFEGO },
  inicio: { tipo: 'data' },
  fim: { tipo: 'data' },
  status: { tipo: 'opcao', opcoes: ['planejando', 'no_ar', 'pausada', 'encerrada'] },
  notas: { tipo: 'texto', max: 2000 },
}
const saidaCampanha = (x) => ({ ...x, canais: json(x.canais) })
async function salvarCampanha(c, id) {
  exigir(c, 'conteudos')
  const db = c.env.DB
  if (!ehTrafego(c.get('perfil'))) throw erro(403, 'Só quem tem a tag Tráfego pago (ou um CEO) organiza campanhas.')
  const atual = id ? await db.prepare('SELECT * FROM campanhas WHERE id = ?').bind(id).first() : null
  if (id && !atual) throw erro(404, 'Campanha não encontrada.')
  const body = await lerCorpo(c)
  const d = limpar(SPEC_CAMPANHA, body, { criando: !id })
  if (d.cliente && !(await db.prepare('SELECT id FROM clientes WHERE id = ?').bind(d.cliente).first())) throw erro(400, 'Cliente não encontrado.')
  if (body.canais !== undefined) d.canais = JSON.stringify([...new Set((Array.isArray(body.canais) ? body.canais : []).filter((x) => CANAIS_TRAFEGO.includes(x)))])
  // verba total e verba por dia (as duas opcionais; vazio = sem valor)
  for (const [k, nome] of [['verba', 'Verba total'], ['verba_dia', 'Verba por dia']]) {
    if (body[k] === undefined) continue
    const v = body[k] === '' || body[k] === null ? null : lerDinheiro(body[k])
    if (v !== null && (!Number.isFinite(v) || v < 0 || v > 1e7)) throw erro(400, `${nome} inválida.`)
    d[k] = v
  }
  const t = agora()
  const reg = id ? { ...atual, ...d, updated: t } : { status: 'planejando', canais: '[]', verba: null, verba_dia: null, ...d, id: novoId(), autor: c.get('perfil').id, created: t, updated: t }
  if (reg.inicio && reg.fim && reg.fim < reg.inicio) throw erro(400, 'O fim da campanha vem antes do início.')
  const cols = ['nome', 'cliente', 'objetivo', 'canais', 'verba', 'verba_dia', 'inicio', 'fim', 'status', 'notas', 'updated', ...(id ? [] : ['id', 'autor', 'created'])]
  const sql = id
    ? `UPDATE campanhas SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
    : `INSERT INTO campanhas (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
  await db.batch([db.prepare(sql).bind(...cols.map((k) => (k === 'verba' || k === 'verba_dia' ? reg[k] ?? null : reg[k] ?? '')), ...(id ? [id] : [])), bumpVersao(db)])
  return c.json(saidaCampanha(reg))
}
app.post('/campanhas', (c) => salvarCampanha(c, null))
app.patch('/campanhas/:id', (c) => salvarCampanha(c, c.req.param('id')))
app.delete('/campanhas/:id', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  if (!ehTrafego(c.get('perfil'))) throw erro(403, 'Só quem tem a tag Tráfego pago (ou um CEO) organiza campanhas.')
  const id = c.req.param('id')
  if (!(await db.prepare('SELECT id FROM campanhas WHERE id = ?').bind(id).first())) throw erro(404, 'Campanha não encontrada.')
  // as peças continuam no tráfego, só saem da campanha
  const { results } = await db.prepare("SELECT id, trafego FROM conteudos WHERE trafego LIKE ?").bind(`%"campanha":"${id}"%`).all()
  const soltar = results.map((r) => {
    const t = lerTrafego(r.trafego)
    if (t) t.campanha = ''
    return db.prepare('UPDATE conteudos SET trafego = ? WHERE id = ?').bind(t ? JSON.stringify(t) : '', r.id)
  })
  await db.batch([...soltar, db.prepare('DELETE FROM campanhas WHERE id = ?').bind(id), bumpVersao(db)])
  return c.body(null, 204)
})

app.get('/conteudos/:id/comentarios', async (c) => {
  exigir(c, 'conteudos')
  const { results } = await c.env.DB.prepare('SELECT * FROM comentarios WHERE conteudo = ? ORDER BY created').bind(c.req.param('id')).all()
  return c.json(results)
})

app.post('/conteudos/:id/comentarios', async (c) => {
  exigir(c, 'conteudos')
  const db = c.env.DB
  const texto = String((await lerCorpo(c)).texto || '').trim()
  if (!texto || texto.length > 2000) throw erro(400, 'Escreva o comentário (até 2000 letras).')
  if (!(await db.prepare('SELECT id FROM conteudos WHERE id = ?').bind(c.req.param('id')).first())) throw erro(404, 'Conteúdo não encontrado.')
  const reg = { id: novoId(), conteudo: c.req.param('id'), autor: c.get('perfil').id, texto, created: agora() }
  await db.batch([
    db.prepare('INSERT INTO comentarios (id, conteudo, autor, texto, created) VALUES (?, ?, ?, ?, ?)').bind(reg.id, reg.conteudo, reg.autor, reg.texto, reg.created),
    bumpVersao(db),
  ])
  return c.json(reg)
})

// Feed "quem fez o quê" — o autor é sempre o perfil da sessão
app.post('/atividades', async (c) => {
  exigir(c, 'conteudos', 'clientes', 'agenda')
  const db = c.env.DB
  const b = await lerCorpo(c)
  const reg = {
    id: novoId(),
    autor: c.get('perfil').id,
    acao: String(b.acao || '').slice(0, 80),
    descricao: String(b.descricao || '').slice(0, 200),
    conteudo: String(b.conteudo || '').slice(0, 20),
    para: '[]',
    // tarefa particular: o título não aparece para o resto da equipe (o texto cobre telas antigas ainda abertas)
    privada: b.privada === true || /^enviou uma tarefa para /.test(String(b.acao || '')) ? 1 : 0,
    created: agora(),
  }
  if (Array.isArray(b.para) && b.para.length) {
    const { results } = await db.prepare('SELECT id FROM perfis').all()
    const ids = new Set(results.map((r) => r.id))
    reg.para = JSON.stringify([...new Set(b.para.map(String))].filter((id) => ids.has(id) && id !== reg.autor).slice(0, 20))
  }
  if (!reg.acao) throw erro(400, 'Ação vazia.')
  await db.batch([
    db.prepare('INSERT INTO atividades (id, autor, acao, descricao, conteudo, para, privada, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(reg.id, reg.autor, reg.acao, reg.descricao, reg.conteudo, reg.para, reg.privada, reg.created),
    db.prepare("DELETE FROM atividades WHERE id NOT IN (SELECT id FROM atividades ORDER BY created DESC LIMIT 500)"),
    bumpVersao(db),
  ])
  return c.json({ ...reg, para: json(reg.para) })
})

// ---------------------------------------------------------------------------
// Agenda — compromissos da equipe (reuniões, entregas, prazos)
// ---------------------------------------------------------------------------
const SPEC_EVENTO = {
  titulo: { tipo: 'texto', max: 200, obrigatorio: true, nome: 'Título' },
  tipo: { tipo: 'opcao', opcoes: ['tarefa', 'reuniao', 'entrega', 'gravacao', 'evento', 'prazo', 'outro'] },
  data: { tipo: 'data', obrigatorio: true, nome: 'Data' },
  hora: { tipo: 'texto', max: 5 },
  cliente: { tipo: 'texto', max: 20 },
  responsavel: { tipo: 'texto', max: 20 },
  descricao: { tipo: 'texto', max: 2000 },
  link: { tipo: 'url', max: 500, nome: 'Link' },
  conteudo: { tipo: 'texto', max: 20 },
}

// quem pode ver/mexer: equipe = todos com a área; pessoal = o dono e quem enviou
const podeMexer = (ev, eu) => ev.escopo === 'equipe' || ev.dono === eu || ev.autor === eu

async function salvarEvento(c, id) {
  exigir(c, 'agenda')
  const db = c.env.DB
  const eu = c.get('perfil').id
  const atual = id ? await db.prepare('SELECT * FROM eventos WHERE id = ?').bind(id).first() : null
  if (id && (!atual || !podeMexer(atual, eu))) throw erro(404, 'Compromisso não encontrado.')
  const body = await lerCorpo(c)
  const d = limpar(SPEC_EVENTO, body, { criando: !id })
  if (d.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora)) throw erro(400, 'Horário inválido (use HH:MM).')
  if (d.conteudo && !(await db.prepare('SELECT id FROM conteudos WHERE id = ?').bind(d.conteudo).first())) throw erro(400, 'Conteúdo vinculado não encontrado.')
  const t = agora()
  const reg = id
    ? { ...atual, ...d, updated: t }
    : { tipo: 'reuniao', escopo: 'equipe', dono: '', feito: 0, ...d, id: novoId(), autor: eu, created: t, updated: t }
  // para quem é: equipe, só para mim, ou para outra pessoa
  if (body.escopo !== undefined || body.dono !== undefined) {
    const escopo = String(body.escopo ?? reg.escopo)
    if (!['equipe', 'pessoal'].includes(escopo)) throw erro(400, 'Escolha se é da equipe ou particular.')
    reg.escopo = escopo
    reg.dono = escopo === 'pessoal' ? String(body.dono ?? reg.dono) || eu : ''
    if (reg.dono && !(await acharPerfil(db, reg.dono))) throw erro(400, 'Pessoa não encontrada.')
  }
  if (body.feito !== undefined) reg.feito = body.feito === true || body.feito === 'true' || body.feito === 1 ? 1 : 0
  const cols = Object.keys(SPEC_EVENTO)
    .filter((k) => !id || k in d)
    .concat('escopo', 'dono', 'feito', 'updated', ...(id ? [] : ['id', 'autor', 'created']))
  const sql = id
    ? `UPDATE eventos SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
    : `INSERT INTO eventos (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
  await db.batch([db.prepare(sql).bind(...cols.map((k) => reg[k] ?? ''), ...(id ? [id] : [])), bumpVersao(db)])
  return c.json(reg)
}
app.post('/eventos', (c) => salvarEvento(c, null))
app.patch('/eventos/:id', (c) => salvarEvento(c, c.req.param('id')))
app.delete('/eventos/:id', async (c) => {
  exigir(c, 'agenda')
  const db = c.env.DB
  const r = await db.prepare('SELECT * FROM eventos WHERE id = ?').bind(c.req.param('id')).first()
  if (!r || !podeMexer(r, c.get('perfil').id)) throw erro(404, 'Compromisso não encontrado.')
  await db.batch([db.prepare('DELETE FROM eventos WHERE id = ?').bind(r.id), bumpVersao(db)])
  return c.body(null, 204)
})

// ---------------------------------------------------------------------------
// Financeiro — só quem tem tag que libera "financeiro" (CEOs sempre)
// ---------------------------------------------------------------------------
const FORMAS = ['Pix', 'Boleto', 'Transferência', 'Cartão', 'Dinheiro']
// Igual a CATEGORIAS_DESPESA do front. Só acrescente no fim (registros antigos guardam o nome).
const CATEGORIAS = [
  'Ferramentas e assinaturas', 'Impostos', 'Pró-labore', 'Equipe / freelas', 'Equipamentos', 'Anúncios (verba própria)', 'Outros',
  'Transporte', 'Alimentação e eventos', 'Telefone e internet', 'Tarifas bancárias', 'Cursos',
]
const SITUACOES = ['ativo', 'pausado', 'encerrado']
const FIN = {
  cobrancas: {
    arquivo: 'comprovante',
    ordem: 'vencimento DESC',
    spec: {
      cliente: { tipo: 'texto', max: 20, obrigatorio: true, nome: 'Cliente' },
      descricao: { tipo: 'texto', max: 200 },
      valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor' },
      vencimento: { tipo: 'data', obrigatorio: true, nome: 'Vencimento' },
      status: { tipo: 'opcao', opcoes: ['aberto', 'pago', 'cancelado'] },
      pago_em: { tipo: 'data' },
      forma: { tipo: 'opcao', opcoes: FORMAS },
      obs: { tipo: 'texto', max: 1000 },
      contrato: { tipo: 'texto', max: 20 },
    },
  },
  recibos: {
    arquivo: 'arquivo',
    ordem: 'data DESC',
    spec: {
      descricao: { tipo: 'texto', max: 200, obrigatorio: true, nome: 'Descrição' },
      categoria: { tipo: 'opcao', opcoes: CATEGORIAS },
      valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor' },
      data: { tipo: 'data', obrigatorio: true, nome: 'Data' },
      obs: { tipo: 'texto', max: 1000 },
      fixa: { tipo: 'texto', max: 20 },
    },
  },
  // Contrato de cada cliente (gera a cobrança do mês)
  contratos: {
    arquivo: 'arquivo',
    ordem: 'created',
    padrao: { situacao: 'ativo', dia: 10 },
    spec: {
      cliente: { tipo: 'texto', max: 20, obrigatorio: true, nome: 'Cliente' },
      servico: { tipo: 'texto', max: 200 },
      valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor mensal' },
      dia: { tipo: 'numero', inteiro: true, de: 1, ate: 31, obrigatorio: true, nome: 'Dia do pagamento' },
      inicio: { tipo: 'data' },
      renovacao: { tipo: 'data' },
      reajuste: { tipo: 'texto', max: 200 },
      situacao: { tipo: 'opcao', opcoes: SITUACOES },
      forma: { tipo: 'opcao', opcoes: FORMAS },
      obs: { tipo: 'texto', max: 2000 },
      itens: { tipo: 'texto', max: 60000 }, // JSON validado em itensDoContrato()
    },
  },
  // Tabela de preços: planos e serviços avulsos
  servicos: {
    arquivo: 'arquivo',
    ordem: "CASE tipo WHEN 'plano' THEN 0 ELSE 1 END, valor, nome",
    padrao: { situacao: 'ativo', tipo: 'plano' },
    spec: {
      nome: { tipo: 'texto', max: 120, obrigatorio: true, nome: 'Nome' },
      tipo: { tipo: 'opcao', opcoes: ['plano', 'avulso'] },
      valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor' },
      descricao: { tipo: 'texto', max: 4000 },
      situacao: { tipo: 'opcao', opcoes: ['ativo', 'pausado'] },
      obs: { tipo: 'texto', max: 1000 },
    },
  },
  // Despesa que se repete todo mês (gera o lançamento do mês)
  fixas: {
    arquivo: 'arquivo',
    ordem: 'dia, descricao',
    padrao: { situacao: 'ativo', dia: 10 },
    spec: {
      descricao: { tipo: 'texto', max: 200, obrigatorio: true, nome: 'Descrição' },
      categoria: { tipo: 'opcao', opcoes: CATEGORIAS },
      valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor' },
      dia: { tipo: 'numero', inteiro: true, de: 1, ate: 31, obrigatorio: true, nome: 'Dia do pagamento' },
      situacao: { tipo: 'opcao', opcoes: SITUACOES },
      obs: { tipo: 'texto', max: 1000 },
    },
  },
}
// Itens do contrato (planos, avulsos): valida e devolve { itens (JSON), valor (soma) }
function itensDoContrato(bruto) {
  let lista = bruto
  if (typeof bruto === 'string') {
    try {
      lista = JSON.parse(bruto || '[]')
    } catch {
      throw erro(400, 'Itens do contrato inválidos.')
    }
  }
  if (!Array.isArray(lista) || lista.length > 30) throw erro(400, 'Itens do contrato inválidos.')
  const itens = lista.map((x) => {
    const i = limpar(
      {
        servico: { tipo: 'texto', max: 40 },
        nome: { tipo: 'texto', max: 120, obrigatorio: true, nome: 'Nome do item' },
        descricao: { tipo: 'texto', max: 4000 },
        qtd: { tipo: 'numero', inteiro: true, de: 1, ate: 999, nome: 'Quantidade' },
        valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor do item' },
      },
      x && typeof x === 'object' ? x : {},
      { criando: true },
    )
    return { servico: i.servico || '', nome: i.nome, descricao: i.descricao || '', qtd: i.qtd || 1, valor: i.valor }
  })
  const valor = Math.round(itens.reduce((t, i) => t + i.qtd * i.valor, 0) * 100) / 100
  return { itens: JSON.stringify(itens), valor }
}
const comItens = (k) => ({ ...k, itens: json(k.itens) })

const fin = (c) => {
  exigir(c, 'financeiro')
  const cfg = FIN[c.req.param('col')]
  if (!cfg) throw erro(404, 'Não encontrado.')
  return { nome: c.req.param('col'), ...cfg }
}

app.get('/fin/:col', async (c) => {
  const f = fin(c)
  const { results } = await c.env.DB.prepare(`SELECT * FROM ${f.nome} ORDER BY ${f.ordem}`).all()
  return c.json(f.nome === 'contratos' ? results.map(comItens) : results)
})

async function salvarFin(c, id) {
  const f = fin(c)
  const db = c.env.DB
  const body = await lerCorpo(c)
  const atual = id ? await db.prepare(`SELECT * FROM ${f.nome} WHERE id = ?`).bind(id).first() : null
  if (id && !atual) throw erro(404, 'Registro não encontrado.')
  // contrato com itens: o valor é sempre a soma dos itens (o servidor recalcula)
  let doItens = null
  if (f.nome === 'contratos' && body.itens !== undefined) {
    doItens = itensDoContrato(body.itens)
    body.itens = doItens.itens
    if (JSON.parse(doItens.itens).length) body.valor = doItens.valor
  }
  const d = limpar(f.spec, body, { criando: !id })
  const t = agora()
  const padrao = f.nome === 'cobrancas' ? { status: 'aberto' } : f.padrao || {}
  const reg = id ? { ...atual, ...d, updated: t } : { ...padrao, ...d, id: novoId(), [f.arquivo]: '', created: t, updated: t }
  if ((f.nome === 'cobrancas' || f.nome === 'contratos') && reg.cliente && !(await db.prepare('SELECT id FROM clientes WHERE id = ?').bind(reg.cliente).first())) {
    throw erro(400, 'Cliente não encontrado.')
  }
  const novo = await salvarArquivo(c.env.ARQUIVOS, f.nome, reg.id, body[f.arquivo] || body.arquivo_novo, { tipos: MIME_DOC, maxMB: 10 })
  const antigo = atual?.[f.arquivo]
  if (novo) reg[f.arquivo] = novo
  else if (String(body.remover_arquivo || '') === 'true') reg[f.arquivo] = ''

  // lançamento ligado a um contrato/despesa fixa guarda o mês a que se refere (não muda se o vencimento mudar)
  const origem = { cobrancas: ['contrato', 'vencimento'], recibos: ['fixa', 'data'] }[f.nome]
  const novaCompetencia = Boolean(origem && reg[origem[0]] && !reg.competencia)
  if (novaCompetencia) reg.competencia = reg[origem[1]].slice(0, 7)

  const cols = Object.keys(f.spec).filter((k) => !id || k in d).concat(f.arquivo, 'updated', ...(novaCompetencia ? ['competencia'] : []), ...(id ? [] : ['id', 'created']))
  const sql = id
    ? `UPDATE ${f.nome} SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
    : `INSERT INTO ${f.nome} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
  await db.prepare(sql).bind(...cols.map((k) => reg[k] ?? ''), ...(id ? [id] : [])).run()
  if (antigo && antigo !== reg[f.arquivo]) await c.env.ARQUIVOS?.delete(antigo)
  return c.json(f.nome === 'contratos' ? comItens(reg) : reg)
}
app.post('/fin/:col', (c) => salvarFin(c, null))
app.patch('/fin/:col/:id', (c) => salvarFin(c, c.req.param('id')))

app.delete('/fin/:col/:id', async (c) => {
  const f = fin(c)
  const atual = await c.env.DB.prepare(`SELECT * FROM ${f.nome} WHERE id = ?`).bind(c.req.param('id')).first()
  if (!atual) throw erro(404, 'Registro não encontrado.')
  await c.env.DB.prepare(`DELETE FROM ${f.nome} WHERE id = ?`).bind(atual.id).run()
  if (atual[f.arquivo]) await c.env.ARQUIVOS?.delete(atual[f.arquivo])
  return c.body(null, 204)
})

// Importar lançamentos de uma planilha (ex.: relatório do Mobills): recebimentos já pagos e despesas.
// Não duplica: pula o que já existe com a mesma data, valor e descrição (e, nas cobranças, o mesmo cliente).
app.post('/fin-importar', async (c) => {
  exigir(c, 'financeiro')
  const db = c.env.DB
  const b = await lerCorpo(c)
  const cobs = Array.isArray(b.cobrancas) ? b.cobrancas : []
  const recs = Array.isArray(b.recibos) ? b.recibos : []
  if (!cobs.length && !recs.length) throw erro(400, 'Nada para importar.')
  if (cobs.length + recs.length > 1000) throw erro(400, 'Importe no máximo 1000 lançamentos por vez.')
  const clientes = new Set((await db.prepare('SELECT id FROM clientes').all()).results.map((x) => x.id))
  const chave = (...p) => p.map((x) => String(x ?? '').trim().toLowerCase()).join('|')
  const contar = (lista) => lista.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())
  const jaCob = contar((await db.prepare('SELECT cliente, vencimento, valor, descricao FROM cobrancas').all()).results.map((x) => chave(x.cliente, x.vencimento, x.valor, x.descricao)))
  const jaRec = contar((await db.prepare('SELECT data, valor, descricao FROM recibos').all()).results.map((x) => chave(x.data, x.valor, x.descricao)))
  // Duas linhas iguais na planilha são dois lançamentos de verdade (ex.: 2 Ubers do mesmo valor no dia).
  // `vez` = é a 1ª (0), 2ª (1)… linha igual da planilha: só é repetida se o Hub já tem mais do que isso.
  const vistas = new Map()
  const repetida = (ja, tipo, k, vez) => {
    const n = vistas.get(tipo + k) || 0
    vistas.set(tipo + k, n + 1)
    return (Number.isInteger(vez) && vez >= 0 ? vez : n) < (ja.get(k) || 0)
  }
  const t = agora()
  const ops = []
  let repetidos = 0
  let nCob = 0
  let nRec = 0
  cobs.forEach((x, i) => {
    let d
    try {
      d = limpar(FIN.cobrancas.spec, { status: 'pago', forma: 'Pix', ...x }, { criando: true })
    } catch (e) {
      throw erro(400, `Recebimento ${i + 1}: ${e.message}`)
    }
    if (!clientes.has(d.cliente)) throw erro(400, `Recebimento ${i + 1}: cliente não encontrado.`)
    const k = chave(d.cliente, d.vencimento, d.valor, d.descricao)
    if (repetida(jaCob, 'c', k, x.vez)) return repetidos++
    if (d.status === 'pago' && !d.pago_em) d.pago_em = d.vencimento
    ops.push(
      db.prepare(
        `INSERT INTO cobrancas (id, cliente, descricao, valor, vencimento, status, pago_em, forma, comprovante, obs, contrato, created, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, '', ?, ?)`,
      ).bind(novoId(), d.cliente, d.descricao || '', d.valor, d.vencimento, d.status, d.pago_em || '', d.forma || 'Pix', d.obs || 'Importado', t, t),
    )
    nCob++
  })
  recs.forEach((x, i) => {
    let d
    try {
      d = limpar(FIN.recibos.spec, { categoria: 'Outros', ...x }, { criando: true })
    } catch (e) {
      throw erro(400, `Despesa ${i + 1}: ${e.message}`)
    }
    const k = chave(d.data, d.valor, d.descricao)
    if (repetida(jaRec, 'r', k, x.vez)) return repetidos++
    ops.push(
      db.prepare(
        `INSERT INTO recibos (id, descricao, categoria, valor, data, arquivo, obs, fixa, created, updated)
         VALUES (?, ?, ?, ?, ?, '', ?, '', ?, ?)`,
      ).bind(novoId(), d.descricao, d.categoria, d.valor, d.data, d.obs || 'Importado', t, t),
    )
    nRec++
  })
  // D1 aceita lotes grandes, mas em pedaços fica mais seguro
  for (let i = 0; i < ops.length; i += 90) await db.batch(ops.slice(i, i + 90))
  if (ops.length) await db.batch([bumpVersao(db)])
  return c.json({ cobrancas: nCob, recibos: nRec, repetidos })
})

// Gera os lançamentos do mês: uma cobrança por contrato ativo e uma despesa por despesa fixa ativa.
// Não duplica: o que já foi gerado para o mês (mesmo contrato / mesma fixa) é pulado.
app.post('/fin-gerar', async (c) => {
  exigir(c, 'financeiro')
  const db = c.env.DB
  const { mes } = await lerCorpo(c)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes || ''))) throw erro(400, 'Mês inválido.')
  const [y, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const dataDo = (dia) => `${mes}-${String(Math.min(Number(dia) || 1, ultimo)).padStart(2, '0')}`
  const fimMes = `${mes}-${String(ultimo).padStart(2, '0')}`
  const t = agora()
  const ops = []

  const { results: contratos } = await db
    .prepare("SELECT k.* FROM contratos k JOIN clientes cl ON cl.id = k.cliente WHERE k.situacao = 'ativo' AND (k.inicio = '' OR k.inicio <= ?)")
    .bind(fimMes)
    .all()
  const jaCob = new Set((await db.prepare("SELECT contrato FROM cobrancas WHERE contrato != '' AND competencia = ?").bind(mes).all()).results.map((r) => r.contrato))
  // cobrança do mês sem contrato (feita à mão, repetida ou importada) com o mesmo cliente e valor: conta como já
  // lançada, uma para cada contrato, e a tela avisa quais foram puladas
  const soltas = {}
  const chaveSolta = (cliente, valor) => `${cliente}|${Math.round(valor * 100)}`
  for (const x of (await db.prepare("SELECT cliente, valor FROM cobrancas WHERE contrato = '' AND status != 'cancelado' AND vencimento LIKE ?").bind(mes + '%').all()).results) {
    const k = chaveSolta(x.cliente, x.valor)
    soltas[k] = (soltas[k] || 0) + 1
  }
  const puladas = []
  const comecam = [] // começou depois do dia do pagamento: a 1ª cobrança é no mês seguinte (senão já nasceria vencida)
  for (const k of contratos.filter((k) => !jaCob.has(k.id))) {
    if (k.inicio && dataDo(k.dia) < k.inicio) {
      comecam.push({ cliente: k.cliente, valor: k.valor })
      continue
    }
    const ch = chaveSolta(k.cliente, k.valor)
    if (soltas[ch] > 0) {
      soltas[ch]--
      puladas.push({ cliente: k.cliente, valor: k.valor })
      continue
    }
    ops.push(
      db
        .prepare(
          `INSERT INTO cobrancas (id, cliente, descricao, valor, vencimento, status, pago_em, forma, comprovante, obs, contrato, competencia, created, updated)
           VALUES (?, ?, ?, ?, ?, 'aberto', '', ?, '', '', ?, ?, ?, ?)`,
        )
        .bind(novoId(), k.cliente, k.servico || 'Mensalidade', k.valor, dataDo(k.dia), k.forma, k.id, mes, t, t),
    )
  }
  const cobrancas = ops.length

  const { results: fixas } = await db.prepare("SELECT * FROM fixas WHERE situacao = 'ativo'").all()
  const jaRec = new Set((await db.prepare("SELECT fixa FROM recibos WHERE fixa != '' AND competencia = ?").bind(mes).all()).results.map((r) => r.fixa))
  for (const x of fixas.filter((x) => !jaRec.has(x.id))) {
    ops.push(
      db
        .prepare(
          `INSERT INTO recibos (id, descricao, categoria, valor, data, arquivo, obs, fixa, competencia, created, updated)
           VALUES (?, ?, ?, ?, ?, '', '', ?, ?, ?, ?)`,
        )
        .bind(novoId(), x.descricao, x.categoria, x.valor, dataDo(x.dia), x.id, mes, t, t),
    )
  }
  if (ops.length) await db.batch(ops)
  return c.json({ cobrancas, despesas: ops.length - cobrancas, puladas, comecam })
})

// Metas e caixa do Financeiro
const SPEC_FIN_CONFIG = {
  caixa_inicial: { tipo: 'numero', nome: 'Caixa inicial' },
  caixa_desde: { tipo: 'data', nome: 'Data do caixa inicial' },
  meses_reserva: { tipo: 'numero', inteiro: true, de: 0, ate: 24, nome: 'Meses de reserva' },
  meta_mensal: { tipo: 'numero', nome: 'Meta de faturamento' },
  socios: { tipo: 'numero', inteiro: true, de: 1, ate: 20, nome: 'Número de sócios' },
}
app.get('/fin-config', async (c) => {
  exigir(c, 'financeiro')
  const { results } = await c.env.DB.prepare('SELECT * FROM fin_config').all()
  const out = {}
  for (const r of results) if (r.chave in SPEC_FIN_CONFIG) out[r.chave] = SPEC_FIN_CONFIG[r.chave].tipo === 'numero' ? Number(r.valor) || 0 : r.valor
  return c.json(out)
})
app.put('/fin-config', async (c) => {
  exigir(c, 'financeiro')
  const db = c.env.DB
  const d = limpar(SPEC_FIN_CONFIG, await lerCorpo(c))
  const ops = Object.entries(d).map(([k, v]) =>
    db.prepare('INSERT INTO fin_config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').bind(k, String(v)),
  )
  if (ops.length) await db.batch(ops)
  return c.json(d)
})

// Estratégia de distribuição da sobra (só CEOs). Fica na mesma tabela fin_config, com chaves próprias
// que o GET /fin-config não devolve.
const SPEC_ESTRATEGIA = {
  pct_socios: { tipo: 'numero', inteiro: true, de: 0, ate: 100, nome: 'Sócios (%)' },
  pct_reserva: { tipo: 'numero', inteiro: true, de: 0, ate: 100, nome: 'Reserva (%)' },
  pct_reinvest: { tipo: 'numero', inteiro: true, de: 0, ate: 100, nome: 'Reinvestimento (%)' },
  pct_impostos: { tipo: 'numero', inteiro: true, de: 0, ate: 100, nome: 'Impostos (%)' },
  dia_retirada: { tipo: 'numero', inteiro: true, de: 1, ate: 31, nome: 'Dia da retirada' },
  // Saldo da reserva antes de começar a usar os potes (os movimentos somam em cima dele)
  reserva_guardada: { tipo: 'numero', nome: 'Saldo inicial da reserva' },
  apos_meta: { tipo: 'opcao', opcoes: ['socios', 'reinvest', 'reserva'], nome: 'Depois da meta da reserva' },
  revisado_em: { tipo: 'data', nome: 'Última revisão' },
}
const PADRAO_ESTRATEGIA = { pct_socios: 40, pct_reserva: 30, pct_reinvest: 30, pct_impostos: 0, dia_retirada: 10, reserva_guardada: 0, apos_meta: 'socios', revisado_em: '' }
const POTES = ['reserva', 'reinvest', 'impostos']
const exigirEstrategia = (c) => {
  exigir(c, 'financeiro')
  if (!c.get('perfil').ceo) throw erro(403, 'Somente CEOs veem a estratégia de distribuição.')
}
async function lerEstrategia(db) {
  const chaves = [...Object.keys(SPEC_ESTRATEGIA), 'limites']
  const { results } = await db.prepare(`SELECT * FROM fin_config WHERE chave IN (${chaves.map(() => '?').join(',')})`).bind(...chaves).all()
  const out = { ...PADRAO_ESTRATEGIA, limites: {} }
  for (const r of results) {
    if (r.chave === 'limites') out.limites = json(r.valor, {})
    else out[r.chave] = SPEC_ESTRATEGIA[r.chave].tipo === 'numero' ? Number(r.valor) || 0 : r.valor
  }
  return out
}
// Limite de gasto por categoria: { categoria: valor }. Categoria fora da lista ou valor inválido = recusado.
function limparLimites(l) {
  if (l === undefined) return undefined
  if (!l || typeof l !== 'object' || Array.isArray(l)) throw erro(400, 'Limites inválidos.')
  const out = {}
  for (const [cat, v] of Object.entries(l)) {
    if (!CATEGORIAS.includes(cat) || cat === 'Pró-labore') throw erro(400, `Categoria inválida nos limites: ${cat}`)
    if (v === '' || v === null) continue
    const n = lerDinheiro(v)
    if (!Number.isFinite(n) || n < 0) throw erro(400, `Limite inválido em "${cat}".`)
    if (n > 0) out[cat] = Math.round(n * 100) / 100
  }
  return out
}
app.get('/estrategia', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const [est, mov, obj] = await Promise.all([
    lerEstrategia(db),
    db.prepare('SELECT * FROM movimentos_pote ORDER BY data DESC, created DESC').all(),
    db.prepare('SELECT * FROM objetivos ORDER BY (feito_em <> \'\'), ordem, created').all(),
  ])
  return c.json({ ...est, movimentos: mov.results, objetivos: obj.results })
})
app.put('/estrategia', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const corpo = await lerCorpo(c)
  const d = limpar(SPEC_ESTRATEGIA, corpo)
  const limites = limparLimites(corpo.limites)
  const final = { ...(await lerEstrategia(db)), ...d }
  if (limites) final.limites = limites
  if (final.pct_socios + final.pct_reserva + final.pct_reinvest + final.pct_impostos !== 100) {
    throw erro(400, 'As porcentagens (sócios, reserva, reinvestimento e impostos) precisam somar 100%.')
  }
  const grava = (k, v) => db.prepare('INSERT INTO fin_config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').bind(k, v)
  const ops = Object.entries(d).map(([k, v]) => grava(k, String(v)))
  if (limites) ops.push(grava('limites', JSON.stringify(limites)))
  if (ops.length) await db.batch([...ops, bumpVersao(db)])
  return c.json(final)
})

// Movimentos dos potes: entrada/saída manual (ex.: "comprei a câmera", "ajuste do saldo")
const SPEC_MOVIMENTO = {
  pote: { tipo: 'opcao', opcoes: POTES, obrigatorio: true, nome: 'Pote' },
  sentido: { tipo: 'opcao', opcoes: ['entrada', 'saida'], obrigatorio: true, nome: 'Entrada ou saída' },
  valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor' },
  descricao: { tipo: 'texto', max: 120, nome: 'Descrição' },
  data: { tipo: 'data', obrigatorio: true, nome: 'Data' },
}
app.post('/potes/movimentos', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const d = limpar(SPEC_MOVIMENTO, await lerCorpo(c), { criando: true })
  if (!(d.valor > 0)) throw erro(400, 'Informe um valor maior que zero.')
  const m = { id: novoId(), descricao: '', ...d, mes: '', autor: c.get('perfil').id, created: agora() }
  await db.batch([
    db.prepare('INSERT INTO movimentos_pote (id, pote, sentido, valor, descricao, data, mes, autor, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(m.id, m.pote, m.sentido, m.valor, m.descricao, m.data, m.mes, m.autor, m.created),
    bumpVersao(db),
  ])
  return c.json(m)
})
app.delete('/potes/movimentos/:id', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  await db.batch([db.prepare('DELETE FROM movimentos_pote WHERE id = ?').bind(c.req.param('id')), bumpVersao(db)])
  return c.json({ ok: true })
})
// "Guardar nos potes" a divisão de um mês. Guardar de novo o mesmo mês substitui (não duplica).
// Mandar tudo zero desfaz.
app.post('/potes/guardar-mes', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const b = await lerCorpo(c)
  const mes = String(b.mes || '')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw erro(400, 'Mês inválido.')
  const ops = [db.prepare("DELETE FROM movimentos_pote WHERE mes = ?").bind(mes)]
  const t = agora()
  const criados = []
  for (const pote of POTES) {
    const v = Math.round(Number(b[pote] || 0) * 100) / 100
    if (!Number.isFinite(v) || v < 0) throw erro(400, `Valor inválido no pote ${pote}.`)
    if (!v) continue
    const m = { id: novoId(), pote, sentido: 'entrada', valor: v, descricao: `Divisão de ${mes}`, data: `${mes}-01`, mes, autor: c.get('perfil').id, created: t }
    criados.push(m)
    ops.push(
      db.prepare('INSERT INTO movimentos_pote (id, pote, sentido, valor, descricao, data, mes, autor, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(m.id, m.pote, m.sentido, m.valor, m.descricao, m.data, m.mes, m.autor, m.created),
    )
  }
  await db.batch([...ops, bumpVersao(db)])
  return c.json({ movimentos: criados })
})

// Objetivos do reinvestimento
const SPEC_OBJETIVO = {
  nome: { tipo: 'texto', max: 80, obrigatorio: true, nome: 'Nome do objetivo' },
  valor: { tipo: 'numero', obrigatorio: true, nome: 'Valor' },
  prazo: { tipo: 'data', nome: 'Prazo' },
  ordem: { tipo: 'numero', inteiro: true, de: 0, ate: 999, nome: 'Ordem' },
}
app.post('/objetivos', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const d = limpar(SPEC_OBJETIVO, await lerCorpo(c), { criando: true })
  if (!(d.valor > 0)) throw erro(400, 'Informe o valor do objetivo.')
  const ultimo = await db.prepare('SELECT MAX(ordem) AS m FROM objetivos').first()
  const t = agora()
  const o = { id: novoId(), prazo: '', ordem: (ultimo?.m ?? -1) + 1, ...d, feito_em: '', created: t, updated: t }
  await db.batch([
    db.prepare('INSERT INTO objetivos (id, nome, valor, prazo, ordem, feito_em, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(o.id, o.nome, o.valor, o.prazo, o.ordem, o.feito_em, o.created, o.updated),
    bumpVersao(db),
  ])
  return c.json(o)
})
app.patch('/objetivos/:id', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const atual = await db.prepare('SELECT * FROM objetivos WHERE id = ?').bind(c.req.param('id')).first()
  if (!atual) throw erro(404, 'Objetivo não encontrado.')
  const o = { ...atual, ...limpar(SPEC_OBJETIVO, await lerCorpo(c)), updated: agora() }
  if (!(o.valor > 0) || !o.nome) throw erro(400, 'Informe nome e valor do objetivo.')
  await db.batch([
    db.prepare('UPDATE objetivos SET nome = ?, valor = ?, prazo = ?, ordem = ?, updated = ? WHERE id = ?').bind(o.nome, o.valor, o.prazo, o.ordem, o.updated, o.id),
    bumpVersao(db),
  ])
  return c.json(o)
})
app.delete('/objetivos/:id', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  await db.batch([db.prepare('DELETE FROM objetivos WHERE id = ?').bind(c.req.param('id')), bumpVersao(db)])
  return c.json({ ok: true })
})
// "✅ Comprei": marca o objetivo como feito e tira o valor do pote de reinvestimento
app.post('/objetivos/:id/concluir', async (c) => {
  exigirEstrategia(c)
  const db = c.env.DB
  const o = await db.prepare('SELECT * FROM objetivos WHERE id = ?').bind(c.req.param('id')).first()
  if (!o) throw erro(404, 'Objetivo não encontrado.')
  if (o.feito_em) throw erro(400, 'Esse objetivo já foi concluído.')
  const b = await lerCorpo(c)
  const valor = b.valor === undefined ? o.valor : lerDinheiro(b.valor)
  if (!Number.isFinite(valor) || valor < 0) throw erro(400, 'Valor inválido.')
  const t = agora()
  const hoje = /^\d{4}-\d{2}-\d{2}$/.test(String(b.data || '')) ? b.data : t.slice(0, 10) // data do navegador (Brasília)
  const ops = [db.prepare('UPDATE objetivos SET feito_em = ?, updated = ? WHERE id = ?').bind(hoje, t, o.id), bumpVersao(db)]
  if (valor > 0) {
    ops.push(
      db.prepare('INSERT INTO movimentos_pote (id, pote, sentido, valor, descricao, data, mes, autor, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(novoId(), 'reinvest', 'saida', valor, `Objetivo: ${o.nome}`.slice(0, 120), hoje, '', c.get('perfil').id, t),
    )
  }
  await db.batch(ops)
  return c.json({ ...o, feito_em: hoje })
})

app.get('/fin/:col/:id/arquivo', async (c) => {
  const f = fin(c)
  const r = await c.env.DB.prepare(`SELECT ${f.arquivo} AS k FROM ${f.nome} WHERE id = ?`).bind(c.req.param('id')).first()
  return servirArquivo(c.env.ARQUIVOS, r?.k)
})

// ---------------------------------------------------------------------------
// Backup completo do banco (JSON) — só CEOs. Guarde no Google Drive da agência.
// ---------------------------------------------------------------------------
app.get('/backup', async (c) => {
  exigirCEO(c)
  const db = c.env.DB
  const out = { gerado_em: agora(), versao_app: 1 }
  for (const t of ['perfis', 'tags', 'clientes', 'conteudos', 'comentarios', 'atividades', 'eventos', 'cobrancas', 'recibos', 'contratos', 'fixas', 'fin_config', 'servicos', 'movimentos_pote', 'objetivos', 'anexos', 'campanhas']) {
    out[t] = (await db.prepare(`SELECT * FROM ${t}`).all()).results
  }
  const dia = agora().slice(0, 10)
  return new Response(JSON.stringify(out, null, 1), {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="turbine-hub-backup-${dia}.json"` },
  })
})

app.notFound((c) => c.json({ message: 'Não encontrado.' }, 404))

export default app
