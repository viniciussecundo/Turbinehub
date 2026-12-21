// 🚀 Tráfego: ramal opcional depois de "Agendado" — fonte única das regras do front (o servidor confere tudo de novo)
// Papéis = tags: "Social media" (id social) aprova, agenda e posta; "Tráfego pago" (id trafego) cuida dos anúncios. CEO pode tudo.

export const CANAIS_TRAFEGO = ['Meta Ads', 'Google Ads', 'Impulsionar']

// Etapas do ramal, na ordem do quadro "🚀 Tráfego"
export const ETAPAS_TRAFEGO = [
  { id: 'producao', nome: 'Peças em produção', icone: '🎨', selo: 'Peça p/ anúncio', classe: 'bg-amber-50 text-amber-800' },
  { id: 'aguardando', nome: 'Para aprovar', icone: '🚀', selo: 'Aguardando tráfego', classe: 'bg-indigo-50 text-indigo-800' },
  { id: 'ajuste', nome: 'Ajuste com a social media', icone: '↩️', selo: 'Ajuste do tráfego', classe: 'bg-red-50 text-red-700' },
  { id: 'aprovado', nome: 'Aprovado', icone: '✅', selo: 'Aprovado p/ tráfego', classe: 'bg-emerald-50 text-emerald-800' },
  { id: 'no_ar', nome: 'No ar', icone: '🟢', selo: 'Anúncio no ar', classe: 'bg-emerald-50 text-emerald-800' },
  { id: 'encerrado', nome: 'Encerrado', icone: '⏹', selo: 'Anúncio encerrado', classe: 'bg-slate-100 text-slate-600' },
]
export const etapaTrafego = (id) => ETAPAS_TRAFEGO.find((e) => e.id === id)

// Objetivo da peça/campanha (os mesmos do Gerenciador de Anúncios, em português simples) — bate com o servidor
export const OBJETIVOS_TRAFEGO = ['Vendas', 'Mensagens no WhatsApp', 'Alcance', 'Visitas na loja', 'Seguidores', 'Outro']
export const STATUS_CAMPANHA = [
  { id: 'planejando', nome: 'Planejando', icone: '📝', classe: 'bg-amber-50 text-amber-800' },
  { id: 'no_ar', nome: 'No ar', icone: '🟢', classe: 'bg-emerald-50 text-emerald-800' },
  { id: 'pausada', nome: 'Pausada', icone: '⏸', classe: 'bg-slate-100 text-slate-700' },
  { id: 'encerrada', nome: 'Encerrada', icone: '⏹', classe: 'bg-slate-100 text-slate-600' },
]
export const statusCampanha = (id) => STATUS_CAMPANHA.find((s) => s.id === id) || STATUS_CAMPANHA[0]

const temTag = (u, id) => Boolean(u?.ceo) || (Array.isArray(u?.tags) && u.tags.includes(id))
export const ehSocial = (u) => temTag(u, 'social')
export const ehTrafego = (u) => temTag(u, 'trafego')

// Dados antigos: o campo pode não existir, vir como texto ou vazio
export function trafegoDe(c) {
  let t = c?.trafego
  if (typeof t === 'string') {
    try {
      t = JSON.parse(t || 'null')
    } catch {
      t = null
    }
  }
  return t && typeof t === 'object' && !Array.isArray(t) && t.status ? t : null
}

// quem pode mandar/tirar do tráfego: a social media do post (ou, sem quem posta, qualquer social media) e CEOs
export const podeMandarTrafego = (c, eu) => Boolean(eu?.ceo) || (ehSocial(eu) && (!c?.responsavel || c.responsavel === eu?.id))
// quem age no ramal: a pessoa escolhida e CEOs
export const cuidaDoTrafego = (c, eu) => {
  const t = trafegoDe(c)
  return Boolean(t) && (t.perfil === eu?.id || Boolean(eu?.ceo))
}
// 🎨 peça pedida pelo tráfego (só para anúncio: não passa por Agendado/Postado nem entra no Calendário)
export const ehAnuncio = (c) => Boolean(trafegoDe(c)?.anuncio)
// some do Kanban quando o tráfego aprova (a partir daí ela vive só no quadro do tráfego)
export const anuncioForaDoKanban = (c) => ehAnuncio(c) && trafegoDe(c).status !== 'producao'
// trabalho terminado: post agendado/postado ou peça de anúncio já aprovada (não atrasa nem cobra mais ninguém)
export const concluido = (c) => ['agendado', 'postado'].includes(c?.status) || anuncioForaDoKanban(c)
// saiu das listas de "a fazer": postado ou peça de anúncio já aprovada
export const encerrado = (c) => c?.status === 'postado' || anuncioForaDoKanban(c)
// pode ir para o tráfego a partir de "Agendado"
export const prontoParaTrafego = (c) => ['agendado', 'postado'].includes(c?.status)
