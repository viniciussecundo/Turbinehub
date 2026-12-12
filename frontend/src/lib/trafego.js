// 🚀 Tráfego: ramal opcional depois de "Agendado" — fonte única das regras do front (o servidor confere tudo de novo)
// Papéis = tags: "Social media" (id social) aprova, agenda e posta; "Tráfego pago" (id trafego) cuida dos anúncios. CEO pode tudo.

export const CANAIS_TRAFEGO = ['Meta Ads', 'Google Ads', 'Impulsionar']

// Etapas do ramal, na ordem do quadro "🚀 Tráfego"
export const ETAPAS_TRAFEGO = [
  { id: 'aguardando', nome: 'Para aprovar', icone: '🚀', selo: 'Aguardando tráfego', classe: 'bg-indigo-50 text-indigo-800' },
  { id: 'ajuste', nome: 'Ajuste com a social media', icone: '↩️', selo: 'Ajuste do tráfego', classe: 'bg-red-50 text-red-700' },
  { id: 'aprovado', nome: 'Aprovado', icone: '✅', selo: 'Aprovado p/ tráfego', classe: 'bg-emerald-50 text-emerald-800' },
  { id: 'no_ar', nome: 'No ar', icone: '🟢', selo: 'Anúncio no ar', classe: 'bg-emerald-50 text-emerald-800' },
  { id: 'encerrado', nome: 'Encerrado', icone: '⏹', selo: 'Anúncio encerrado', classe: 'bg-slate-100 text-slate-600' },
]
export const etapaTrafego = (id) => ETAPAS_TRAFEGO.find((e) => e.id === id)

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
// pode ir para o tráfego a partir de "Agendado"
export const prontoParaTrafego = (c) => ['agendado', 'postado'].includes(c?.status)
