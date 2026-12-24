// Turbine Hub — utilidades do servidor (Cloudflare Workers)
import { HTTPException } from 'hono/http-exception'
import { MIGRACOES } from './migracoes.js'
import { lerDinheiro } from '../frontend/src/lib/dinheiro.js'

export const AREAS = ['conteudos', 'clientes', 'financeiro', 'agenda']
export const MAX_CEOS = 3
export const SESSAO_DIAS = 30

// ---------------------------------------------------------------------------
// Erros com mensagem em português. "codigo" ajuda o front a reagir:
//   conta  = precisa entrar com o Google de novo
//   perfil = precisa escolher o perfil / digitar o código de novo
// ---------------------------------------------------------------------------
export function erro(status, message, codigo) {
  return new HTTPException(status, { res: Response.json({ message, ...(codigo ? { codigo } : {}) }, { status }) })
}

// ---------------------------------------------------------------------------
// Banco: migrações automáticas (uma vez por instância)
// ---------------------------------------------------------------------------
let migrado = false
export async function garantirBanco(db) {
  if (migrado) return
  await db.prepare('CREATE TABLE IF NOT EXISTS _migracoes (id TEXT PRIMARY KEY, aplicada TEXT NOT NULL)').run()
  const { results } = await db.prepare('SELECT id FROM _migracoes').all()
  const feitas = new Set(results.map((r) => r.id))
  for (const m of MIGRACOES) {
    if (feitas.has(m.id)) continue
    await db.batch([
      ...m.sql.map((s) => db.prepare(s)),
      db.prepare("INSERT OR IGNORE INTO _migracoes (id, aplicada) VALUES (?, datetime('now'))").bind(m.id),
    ])
  }
  migrado = true
}

export const novoId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 15)
export const agora = () => new Date().toISOString()

// Toda escrita aumenta a "versão": o app de cada pessoa confere isso para se atualizar
export const bumpVersao = (db) => db.prepare("UPDATE meta SET valor = valor + 1 WHERE chave = 'versao'")

export const json = (txt, padrao = []) => {
  try {
    return JSON.parse(txt || '')
  } catch {
    return padrao
  }
}

// ---------------------------------------------------------------------------
// Criptografia (WebCrypto): assinatura de sessões e hash dos códigos
// ---------------------------------------------------------------------------
const enc = new TextEncoder()
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function chave(segredo) {
  if (!segredo || segredo.length < 16) throw erro(500, 'SESSION_SECRET não configurado (mínimo 16 caracteres).')
  return crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function hmac(segredo, texto) {
  return b64url(await crypto.subtle.sign('HMAC', await chave(segredo), enc.encode(texto)))
}

export async function assinar(segredo, dados, dias = SESSAO_DIAS) {
  const corpo = b64url(enc.encode(JSON.stringify({ ...dados, exp: Date.now() + dias * 86400e3 })))
  return `${corpo}.${await hmac(segredo, corpo)}`
}

export async function verificar(segredo, token) {
  if (!token || !token.includes('.')) return null
  const [corpo, assinatura] = token.split('.')
  try {
    const ok = await crypto.subtle.verify('HMAC', await chave(segredo), deB64url(assinatura), enc.encode(corpo))
    if (!ok) return null
    const dados = JSON.parse(new TextDecoder().decode(deB64url(corpo)))
    return dados.exp > Date.now() ? dados : null
  } catch {
    return null
  }
}

// Código do perfil: HMAC(segredo, sal:código) — sem o segredo do servidor não dá para testar códigos
export async function hashCodigo(segredo, codigo) {
  const sal = b64url(crypto.getRandomValues(new Uint8Array(12)))
  return `${sal}$${await hmac(segredo, `${sal}:${codigo}`)}`
}
export async function confereCodigo(segredo, codigo, guardado) {
  const [sal, h] = String(guardado || '').split('$')
  if (!sal || !h) return false
  const calc = await hmac(segredo, `${sal}:${codigo}`)
  // comparação em tempo constante
  if (calc.length !== h.length) return false
  let dif = 0
  for (let i = 0; i < calc.length; i++) dif |= calc.charCodeAt(i) ^ h.charCodeAt(i)
  return dif === 0
}
export const codigoValido = (c) => /^[0-9]{4,8}$/.test(String(c || ''))

// ---------------------------------------------------------------------------
// Validação de campos
// ---------------------------------------------------------------------------
const reData = /^\d{4}-\d{2}-\d{2}$/
const reEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// spec: { campo: { tipo: 'texto'|'data'|'url'|'email'|'numero'|'opcao'|'id', max, opcoes, obrigatorio } }
export function limpar(spec, body, { criando = false } = {}) {
  const out = {}
  for (const [campo, r] of Object.entries(spec)) {
    let v = body[campo]
    if (v === undefined) {
      if (criando && r.obrigatorio) throw erro(400, `Preencha o campo "${r.nome || campo}".`)
      continue
    }
    if (v === null) v = ''
    if (r.tipo === 'numero') {
      const n = r.inteiro ? Number(v) : lerDinheiro(v)
      if (!Number.isFinite(n) || n < 0) throw erro(400, `Valor inválido em "${r.nome || campo}".`)
      if (r.inteiro && (!Number.isInteger(n) || n < (r.de ?? 0) || n > (r.ate ?? Infinity))) {
        throw erro(400, `"${r.nome || campo}" precisa ser um número inteiro entre ${r.de ?? 0} e ${r.ate}.`)
      }
      out[campo] = Math.round(n * 100) / 100
      continue
    }
    v = String(v).trim()
    if (!v) {
      if (r.obrigatorio) throw erro(400, `Preencha o campo "${r.nome || campo}".`)
      out[campo] = ''
      continue
    }
    if (r.max && v.length > r.max) throw erro(400, `"${r.nome || campo}" passou do limite de ${r.max} caracteres.`)
    if (r.tipo === 'data' && !reData.test(v.slice(0, 10))) throw erro(400, `Data inválida em "${r.nome || campo}".`)
    if (r.tipo === 'data') v = v.slice(0, 10)
    if (r.tipo === 'url' && !/^https?:\/\/\S+$/i.test(v)) throw erro(400, `Link inválido em "${r.nome || campo}".`)
    if (r.tipo === 'email' && !reEmail.test(v)) throw erro(400, 'E-mail inválido.')
    if (r.tipo === 'opcao' && !r.opcoes.includes(v)) throw erro(400, `Opção inválida em "${r.nome || campo}".`)
    out[campo] = v
  }
  return out
}

// Lê JSON ou multipart (com arquivo)
export async function lerCorpo(c) {
  const tipo = c.req.header('content-type') || ''
  if (tipo.includes('multipart/form-data')) return c.req.parseBody()
  if (tipo.includes('application/json')) return c.req.json().catch(() => ({}))
  return {}
}

// ---------------------------------------------------------------------------
// Arquivos no R2
// ---------------------------------------------------------------------------
export const MIME_IMAGEM = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const MIME_DOC = [...MIME_IMAGEM, 'image/heic', 'application/pdf']
export const MIME_VIDEO = ['video/mp4', 'video/quicktime', 'video/webm']
// O que entra nas caixas dos Conteúdos (bruto, resultado e arte final): mídia, PDF, áudio e pacotes ZIP/RAR
export const MIME_CAIXA = [
  ...MIME_IMAGEM, ...MIME_VIDEO, 'image/heic', 'image/heif', 'application/pdf', 'application/zip', 'application/vnd.rar',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/ogg',
]
// Cada navegador chama o mesmo arquivo de um jeito (o Windows manda RAR e até ZIP sem tipo): acerta pelo apelido ou pela extensão
const APELIDOS = {
  'application/x-zip-compressed': 'application/zip', 'application/x-zip': 'application/zip', 'multipart/x-zip': 'application/zip',
  'application/x-rar-compressed': 'application/vnd.rar', 'application/x-rar': 'application/vnd.rar', 'application/rar': 'application/vnd.rar',
  'video/x-m4v': 'video/mp4',
}
const POR_EXTENSAO = {
  zip: 'application/zip', rar: 'application/vnd.rar', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
}
export function tipoReal(mime, nome) {
  const t = String(mime || '').split(';')[0].trim().toLowerCase()
  if (t && t !== 'application/octet-stream') return APELIDOS[t] || t
  return POR_EXTENSAO[String(nome || '').split('.').pop().toLowerCase()] || t
}

// O Cloudflare aceita até 100 MB por envio; arquivos maiores vão pelo link do Drive
export const MAX_MIDIA_MB = 95

export async function salvarArquivo(r2, pasta, id, arquivo, { tipos, maxMB }) {
  if (!(arquivo instanceof File) || !arquivo.size) return null
  if (!r2) throw erro(500, 'Armazenamento de arquivos não está ligado ao projeto (binding "ARQUIVOS").')
  const tipo = tipoReal(arquivo.type, arquivo.name)
  if (!tipos.includes(tipo)) throw erro(400, 'Tipo de arquivo não aceito.')
  if (arquivo.size > maxMB * 1024 * 1024) throw erro(400, `Arquivo maior que ${maxMB} MB.`)
  const nome = (arquivo.name || 'arquivo').replace(/[^\w.-]+/g, '_').slice(-80)
  const key = `${pasta}/${id}/${Date.now()}-${nome}`
  await r2.put(key, await arquivo.arrayBuffer(), { httpMetadata: { contentType: tipo } })
  return key
}

// Arquivo mandado como corpo puro do envio (sem formulário): vai direto para o R2, sem passar inteiro pela
// memória do Worker (limite de 128 MB) — um vídeo de 90 MB num formulário podia derrubar o envio.
export async function receberArquivo(r2, pasta, id, req, nomeOriginal, { tipos, maxMB }) {
  if (!r2) throw erro(500, 'Armazenamento de arquivos não está ligado ao projeto (binding "ARQUIVOS").')
  const tipo = tipoReal(req.headers.get('content-type'), nomeOriginal)
  if (!tipos.includes(tipo)) throw erro(400, 'Tipo de arquivo não aceito.')
  const tamanho = Number(req.headers.get('content-length'))
  if (!req.body || !Number.isInteger(tamanho) || tamanho <= 0) throw erro(400, 'Escolha um arquivo.')
  if (tamanho > maxMB * 1024 * 1024) throw erro(400, `Arquivo maior que ${maxMB} MB.`)
  const nome = String(nomeOriginal || 'arquivo').slice(-120)
  const chave = `${pasta}/${id}/${Date.now()}-${nome.replace(/[^\w.-]+/g, '_').slice(-80)}`
  // o R2 só aceita um fluxo de tamanho conhecido; se o envio cair no meio, nada é gravado
  const fluxo = new FixedLengthStream(tamanho)
  const copia = req.body.pipeTo(fluxo.writable)
  try {
    await Promise.all([copia, r2.put(chave, fluxo.readable, { httpMetadata: { contentType: tipo } })])
  } catch {
    throw erro(400, 'O envio do arquivo foi interrompido. Tente de novo.')
  }
  return { chave, nome, tipo, tamanho }
}

// Serve o arquivo; aceita "Range" (o iPhone exige isso para tocar vídeo)
export async function servirArquivo(r2, key, faixa) {
  if (!key) throw erro(404, 'Sem arquivo anexado.')
  if (!r2) throw erro(500, 'Armazenamento de arquivos não está ligado ao projeto (binding "ARQUIVOS").')
  const nome = key.split('/').pop().replace(/^\d+-/, '')
  const m = /^bytes=(\d*)-(\d*)$/.exec(faixa || '')
  if (m && (m[1] || m[2])) {
    const head = await r2.head(key)
    if (!head) throw erro(404, 'Arquivo não encontrado.')
    const total = head.size
    let ini = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]))
    let fim = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1
    if (ini >= total || ini > fim) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } })
    const parte = await r2.get(key, { range: { offset: ini, length: fim - ini + 1 } })
    return new Response(parte.body, {
      status: 206,
      headers: {
        'Content-Type': head.httpMetadata?.contentType || 'application/octet-stream',
        'Content-Range': `bytes ${ini}-${fim}/${total}`,
        'Content-Length': String(fim - ini + 1),
        'Accept-Ranges': 'bytes',
        'Content-Disposition': `inline; filename="${nome}"`,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
  const obj = await r2.get(key)
  if (!obj) throw erro(404, 'Arquivo não encontrado.')
  return new Response(obj.body, {
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(obj.size),
      'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${nome}"`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
