// Etapas do fluxo de conteúdo (uso interno, sem participação do cliente)
export const STATUS = [
  { id: 'ideia', nome: 'Ideia', cor: 'bg-slate-400' },
  { id: 'criacao', nome: 'Criação', cor: 'bg-sky-500' },
  { id: 'revisao', nome: 'Revisão interna', cor: 'bg-amber-500' },
  { id: 'agendado', nome: 'Agendado', cor: 'bg-violet-500' },
  { id: 'postado', nome: 'Postado', cor: 'bg-emerald-500' },
]

export const FORMATOS = ['Feed', 'Carrossel', 'Story', 'Reels', 'Encarte', 'Outro']

export const PAPEIS = {
  admin: 'Admin',
  financeiro: 'Financeiro / Atendimento',
  criacao: 'Criação',
  trafego: 'Tráfego pago',
}

export const CORES_CLIENTE = ['#ff6b1a', '#0ea5e9', '#22c55e', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899']

export const statusNome = (id) => STATUS.find((s) => s.id === id)?.nome ?? id

// Datas no formato YYYY-MM-DD (sem fuso) para evitar posts "pulando" de dia
export const hojeISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const dataCurta = (iso) => {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}${y !== String(new Date().getFullYear()) ? '/' + y.slice(2) : ''}`
}

export const tempoAtras = (iso) => {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'agora'
  if (diff < 3600) return `${Math.floor(diff / 60)} min`
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`
  return `${Math.floor(diff / 86400)} d`
}

export const iniciais = (nome = '?') =>
  nome
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
