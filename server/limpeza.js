// 🗑️ Limpeza automática: apaga do R2 os arquivos de posts publicados há mais de 60 dias. Regra em frontend/src/lib/limpeza.js
import { dataAutomatica, dataLimpeza } from '../frontend/src/lib/limpeza.js'
import { bumpVersao, garantirBanco, json } from './lib.js'

const CAIXAS = ['arte', 'bruto', 'resultado']
// o plano grátis aceita 50 consultas ao banco por execução; cada post usa 2
export const POR_VEZ = 15

export const diaBR = (ms = Date.now()) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10)

// Dia em que um CEO ligou a limpeza ('' = desligada). Fica na tabela meta como número AAAAMMDD
export async function limpezaLigada(db) {
  const v = String((await db.prepare("SELECT valor FROM meta WHERE chave = 'limpeza_desde'").first())?.valor || '')
  return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : ''
}
export const gravarLimpeza = (db, dia) =>
  db.prepare("INSERT INTO meta (chave, valor) VALUES ('limpeza_desde', ?1) ON CONFLICT (chave) DO UPDATE SET valor = ?1").bind(Number(dia.replaceAll('-', '')) || 0)

// Posts com arquivo cujo prazo já venceu, do mais antigo para o mais novo
export async function postsVencidos(db, hoje, dataDe = dataLimpeza) {
  const { results } = await db
    .prepare(
      `SELECT * FROM conteudos WHERE guardar = 0 AND (status = 'postado' OR trafego LIKE '%"encerrado"%')
       AND (arte != '' OR bruto != '' OR resultado != '' OR EXISTS (SELECT 1 FROM anexos WHERE anexos.conteudo = conteudos.id AND anexos.chave != ''))`,
    )
    .all()
  return results
    .map((c) => [dataDe(c), c])
    .filter(([d]) => d && d <= hoje)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, c]) => c)
}

export async function anexosDe(db, posts) {
  if (!posts.length) return []
  const ids = JSON.stringify(posts.map((c) => c.id))
  return (await db.prepare("SELECT * FROM anexos WHERE chave != '' AND conteudo IN (SELECT value FROM json_each(?))").bind(ids).all()).results
}

// Marca no banco e só então apaga: se alguém mexeu no post nesse meio tempo (📌, arquivo novo, saiu de Postado), nada é apagado
export async function limparPosts(env, posts, hoje) {
  const { DB: db, ARQUIVOS: r2 } = env
  const anexos = await anexosDe(db, posts)
  let feitos = 0
  for (const c of posts) {
    const removidos = json(c.removidos, {})
    const cheias = CAIXAS.filter((k) => c[k])
    for (const k of cheias) {
      removidos[k] = { nome: c[k].split('/').pop().replace(/^\d+-/, ''), tamanho: (await r2.head(c[k]))?.size || 0, em: hoje }
    }
    const igual = 'guardar = 0 AND status = ? AND trafego = ? AND limpar_desde = ? AND data_publicacao = ? AND arte = ? AND bruto = ? AND resultado = ?'
    const como = [c.status, c.trafego, c.limpar_desde, c.data_publicacao, c.arte, c.bruto, c.resultado]
    const [, r] = await db.batch([
      db.prepare(`UPDATE anexos SET chave = '', removido_em = ? WHERE conteudo = ? AND chave != '' AND EXISTS (SELECT 1 FROM conteudos WHERE id = ? AND ${igual})`).bind(hoje, c.id, c.id, ...como),
      db.prepare(`UPDATE conteudos SET arte = '', bruto = '', resultado = '', removidos = ? WHERE id = ? AND ${igual}`).bind(JSON.stringify(removidos), c.id, ...como),
    ])
    if (!r.meta.changes) continue
    feitos++
    const chaves = [...cheias.map((k) => c[k]), ...anexos.filter((a) => a.conteudo === c.id).map((a) => a.chave)]
    await r2.delete(chaves).catch((e) => console.error('limpeza: não apagou do R2', chaves, e))
  }
  if (feitos) await bumpVersao(db).run()
  return feitos
}

// Chamada todo dia pelo Cron Trigger (wrangler.jsonc). Não faz nada enquanto um CEO não ligar.
export async function limpezaDiaria(env, quando) {
  await garantirBanco(env.DB)
  const ligada = await limpezaLigada(env.DB)
  if (!ligada || !env.ARQUIVOS) return 0
  const hoje = diaBR(quando)
  const posts = await postsVencidos(env.DB, hoje, (c) => dataAutomatica(c, ligada))
  return limparPosts(env, posts.slice(0, POR_VEZ), hoje)
}
