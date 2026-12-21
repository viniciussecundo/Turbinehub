// Filtro de período dos conteúdos (pela data de publicação)
import { hojeISO } from './constants'
import { concluido } from './trafego'

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const PERIODOS = {
  tudo: 'Todo o período',
  hoje: 'Hoje',
  semana: 'Esta semana',
  prox7: 'Próximos 7 dias',
  mes: 'Este mês',
  proxmes: 'Próximo mês',
  atrasados: 'Atrasados',
  personalizado: 'Personalizado…',
}

// devolve [de, até] em AAAA-MM-DD (vazio = sem limite)
export function intervalo(periodo, de = '', ate = '') {
  const h = new Date()
  const hoje = hojeISO()
  switch (periodo) {
    case 'hoje':
      return [hoje, hoje]
    case 'semana': {
      const ini = new Date(h.getFullYear(), h.getMonth(), h.getDate() - ((h.getDay() + 6) % 7)) // segunda
      return [iso(ini), iso(new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 6))]
    }
    case 'prox7':
      return [hoje, iso(new Date(h.getFullYear(), h.getMonth(), h.getDate() + 6))]
    case 'mes':
      return [iso(new Date(h.getFullYear(), h.getMonth(), 1)), iso(new Date(h.getFullYear(), h.getMonth() + 1, 0))]
    case 'proxmes':
      return [iso(new Date(h.getFullYear(), h.getMonth() + 1, 1)), iso(new Date(h.getFullYear(), h.getMonth() + 2, 0))]
    case 'personalizado':
      return [de, ate]
    default:
      return ['', '']
  }
}

export function noPeriodo(c, periodo, de, ate) {
  if (!periodo || periodo === 'tudo') return true
  if (periodo === 'atrasados') return Boolean(c.data_publicacao) && c.data_publicacao < hojeISO() && !concluido(c)
  if (!c.data_publicacao) return false
  const [a, b] = intervalo(periodo, de, ate)
  return (!a || c.data_publicacao >= a) && (!b || c.data_publicacao <= b)
}
