// Quem participa de uma demanda e quão perto está a entrega
import { hojeISO } from './constants'

export const participantes = (c) => [...new Set([c?.responsavel, ...(c?.envolvidos || []).map((e) => e.perfil)].filter(Boolean))]

// é "minha" se sou o responsável ou tenho tarefa pendente
export const ehMinha = (c, eu) => c?.responsavel === eu || (c?.envolvidos || []).some((e) => e.perfil === eu && !e.feito)

const diasAte = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  const [hy, hm, hd] = hojeISO().split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hy, hm - 1, hd)) / 86400e3)
}

// nivel: atrasado | hoje | amanha | breve | null (só para o que ainda não foi agendado/postado)
export function urgencia(c) {
  if (!c?.data_publicacao || ['agendado', 'postado'].includes(c.status)) return null
  const d = diasAte(c.data_publicacao)
  if (d < 0) return { nivel: 'atrasado', dias: -d, rotulo: d === -1 ? '⚠️ Atrasado 1 dia' : `⚠️ Atrasado ${-d} dias` }
  if (d === 0) return { nivel: 'hoje', dias: 0, rotulo: '🔥 Entrega hoje' }
  if (d === 1) return { nivel: 'amanha', dias: 1, rotulo: '⏰ Amanhã' }
  if (d <= 3) return { nivel: 'breve', dias: d, rotulo: `Em ${d} dias` }
  return null
}

export const ESTILO_URGENCIA = {
  atrasado: { selo: 'bg-red-600 text-white', borda: 'ring-2 ring-red-500' },
  hoje: { selo: 'bg-orange-500 text-white animate-pulse', borda: 'ring-2 ring-orange-400' },
  amanha: { selo: 'bg-amber-400 text-amber-950', borda: 'ring-1 ring-amber-300' },
  breve: { selo: 'bg-yellow-100 text-yellow-800', borda: '' },
}
