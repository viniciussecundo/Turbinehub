// 🗑️ Limpeza automática de arquivos — fonte única da regra (o site e o servidor usam esta conta)
// Bruto, Resultado e Arte final saem 60 dias depois da publicação. A capa e o histórico ficam.
import { trafegoDe } from './trafego.js'

export const DIAS_LIMPEZA = 60
export const DIAS_AVISO = 7
export const LIMITE_GRATIS = 10e9 // 10 GB do plano grátis do Cloudflare R2

export function somarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Dia em que os arquivos do post podem sair; '' = nunca (não publicado, anúncio em andamento ou guardado para sempre).
// limpar_desde = quando virou Postado ou recebeu o último arquivo: publicar atrasado não encurta o prazo.
export function dataLimpeza(c) {
  if (!c || Number(c.guardar)) return ''
  const t = trafegoDe(c)
  if (t && t.status !== 'encerrado') return ''
  if (c.status !== 'postado' && !t?.anuncio) return ''
  const datas = [c.data_publicacao, c.limpar_desde, t?.encerrado_em?.slice(0, 10)].filter(Boolean).sort()
  const base = datas.at(-1) || String(c.updated || '').slice(0, 10)
  return base ? somarDias(base, DIAS_LIMPEZA) : ''
}

// Dia em que a limpeza automática passa neste post. Quem ligou a limpeza hoje dá pelo menos 7 dias de aviso.
export function dataAutomatica(c, ligadaEm) {
  const d = ligadaEm && dataLimpeza(c)
  if (!d) return ''
  const minimo = somarDias(ligadaEm, DIAS_AVISO)
  return d > minimo ? d : minimo
}

export const temArquivos = (c) => Boolean(c?.arte || c?.bruto || c?.resultado || c?.anexos?.some((a) => !a.removido_em))
