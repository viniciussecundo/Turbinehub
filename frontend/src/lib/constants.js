// Etapas do fluxo de conteúdo (uso interno, sem participação do cliente)
export const STATUS = [
  { id: 'ideia', nome: 'Ideia', cor: 'bg-slate-400' },
  { id: 'criacao', nome: 'Criação', cor: 'bg-sky-500' },
  { id: 'revisao', nome: 'Revisão interna', cor: 'bg-amber-500' },
  { id: 'agendado', nome: 'Agendado', cor: 'bg-violet-500' },
  { id: 'postado', nome: 'Postado', cor: 'bg-emerald-500' },
]

export const FORMATOS = ['Feed', 'Carrossel', 'Story', 'Reels', 'Encarte', 'Outro']

// Áreas do app que as tags liberam (estilo Discord). CEO (máx. 3) libera tudo.
export const AREAS = {
  conteudos: { nome: 'Conteúdos', desc: 'Kanban, calendário e lista de posts' },
  clientes: { nome: 'Clientes', desc: 'Fichas, contatos e pastas do Drive' },
  financeiro: { nome: 'Financeiro', desc: 'Contratos, cobranças, despesas, metas e caixa' },
  agenda: { nome: 'Agenda', desc: 'Compromissos da equipe e datas do varejo' },
}
export const MAX_CEOS = 3
export const COR_CEO = '#f5b301'
export const ehCEO = (perfil) => Boolean(perfil?.ceo)
export const pode = (perfil, area) => ehCEO(perfil) || Boolean(perfil?.permissoes?.includes(area))

export const STATUS_CLIENTE = ['Ativo', 'Pausado', 'Cancelado']
export const FORMAS_PAGAMENTO = ['Pix', 'Boleto', 'Transferência', 'Cartão', 'Dinheiro']
export const CATEGORIAS_DESPESA = [
  'Ferramentas e assinaturas',
  'Impostos',
  'Pró-labore',
  'Equipe / freelas',
  'Equipamentos',
  'Anúncios (verba própria)',
  'Outros',
]

// Situação de contratos e despesas fixas (igual ao servidor)
export const SITUACOES = [
  { id: 'ativo', nome: 'Ativo', cls: 'bg-emerald-100 text-emerald-700' },
  { id: 'pausado', nome: 'Pausado', cls: 'bg-amber-100 text-amber-700' },
  { id: 'encerrado', nome: 'Encerrado', cls: 'bg-slate-200 text-slate-600' },
]
// "Pró-labore" = retirada dos sócios (fica separado das despesas da operação)
export const RETIRADA = 'Pró-labore'
export const nomeCategoria = (c) => (c === RETIRADA ? 'Retirada dos sócios (pró-labore)' : c || 'Sem categoria')

export const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const mesISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const nomeMes = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  const s = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const somaMes = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  return mesISO(new Date(y, m - 1 + n, 1))
}
export const linkWhats = (tel) => {
  let d = String(tel || '').replace(/\D/g, '')
  if (!d) return ''
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}`
}
export const linkInsta = (user) => {
  const u = String(user || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '')
  return u ? `https://instagram.com/${u}` : ''
}

export const CORES_CLIENTE = ['#0ea5e9', '#22c55e', '#a855f7', '#ff6b1a', '#14b8a6', '#ec4899', '#eab308', '#ef4444']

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
