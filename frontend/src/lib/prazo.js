// Quem participa de uma demanda e quão perto está a entrega
import { hojeISO } from './constants'

export const participantes = (c) => [...new Set([c?.responsavel, ...(c?.envolvidos || []).map((e) => e.perfil)].filter(Boolean))]

// é "minha" se sou o responsável ou tenho tarefa pendente
export const ehMinha = (c, eu) => c?.responsavel === eu || (c?.envolvidos || []).some((e) => e.perfil === eu && !e.feito)

// requisição que eu ainda não aceitei (fui marcado e não aceitei nem concluí)
export const aguardandoMeuAceite = (c, eu) => (c?.envolvidos || []).some((e) => e.perfil === eu && !e.aceito && !e.feito)

// "há 3 h", "há 2 dias" — tempo desde um horário ISO (para o aceite)
export function haQuanto(iso) {
  if (!iso) return ''
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
}
export const dataHora = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const diasAte = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  const [hy, hm, hd] = hojeISO().split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hy, hm - 1, hd)) / 86400e3)
}

// Urgência de uma data qualquer (ex.: entrega de uma pessoa)
export function urgenciaData(iso) {
  if (!iso) return null
  const d = diasAte(iso)
  if (d < 0) return { nivel: 'atrasado', dias: -d, rotulo: d === -1 ? '⚠️ Atrasado 1 dia' : `⚠️ Atrasado ${-d} dias` }
  if (d === 0) return { nivel: 'hoje', dias: 0, rotulo: '🔥 Hoje' }
  if (d === 1) return { nivel: 'amanha', dias: 1, rotulo: '⏰ Amanhã' }
  if (d <= 3) return { nivel: 'breve', dias: d, rotulo: `Em ${d} dias` }
  return null
}

// Volta N dias úteis (pula sábado e domingo). Ex.: publica segunda → entrega quinta (2 dias úteis antes)
export function diasUteisAntes(iso, n = 2) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const x = new Date(y, m - 1, d)
  let falta = n
  while (falta > 0) {
    x.setDate(x.getDate() - 1)
    if (x.getDay() !== 0 && x.getDay() !== 6) falta--
  }
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export const fimDeSemana = (iso) => {
  if (!iso) return false
  const [y, m, d] = iso.split('-').map(Number)
  const dia = new Date(y, m - 1, d).getDay()
  return dia === 0 || dia === 6
}

// Minha entrega pendente nesta demanda (se eu tiver tarefa com data)
export const minhaEntrega = (c, eu) => (c?.envolvidos || []).find((e) => e.perfil === eu && !e.feito && e.entrega)

// Urgência "para mim": minha data de entrega se houver; senão a da publicação
export const urgenciaPara = (c, eu) => {
  if (['agendado', 'postado'].includes(c?.status)) return null
  const minha = minhaEntrega(c, eu)
  return minha ? urgenciaData(minha.entrega) : urgencia(c)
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
