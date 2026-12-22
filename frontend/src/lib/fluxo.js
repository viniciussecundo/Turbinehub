import { concluido, ehSocial, encerrado, trafegoDe } from './trafego'
// Fluxo de produção de um conteúdo: etapas em ordem, cada uma com uma pessoa.
// Quem termina "entrega" e o bastão passa para a próxima etapa. Depois da última,
// o responsável pelo post revisa e agenda. Fonte única dessas regras no front.
import { diasUteisAntes, urgencia, urgenciaData } from './prazo'
import { hojeISO } from './constants'

// Etapas sugeridas por formato (o texto vira a "tarefa" de cada etapa)
export const MODELOS_FLUXO = {
  Reels: ['Roteiro', 'Captação (gravação)', 'Edição do vídeo', 'Legenda e capa'],
  Story: ['Roteiro / texto', 'Arte ou vídeo'],
  Feed: ['Copy (texto da arte)', 'Arte'],
  Carrossel: ['Copy dos slides', 'Arte dos slides'],
  Encarte: ['Lista de ofertas e preços', 'Arte do encarte', 'Conferência de preços'],
  Outro: ['Criação'],
}

const etapas = (c) => c?.envolvidos || []

// Grupos de etapas: uma etapa marcada "ao mesmo tempo que a anterior" (paralelo) entra no grupo da anterior.
// Ex.: [Roteiro] → [Arte, Vídeo] → [Legenda]: Arte e Vídeo correm juntas.
export function grupos(lista) {
  const g = []
  lista.forEach((e, i) => (i > 0 && e.paralelo ? g[g.length - 1].push(i) : g.push([i])))
  return g
}

// índices das etapas "na vez": as pendentes do primeiro grupo que ainda tem pendência
export function indicesNaVez(c) {
  const lista = etapas(c)
  for (const g of grupos(lista)) {
    const p = g.filter((i) => !lista[i].feito)
    if (p.length) return p
  }
  return []
}

// índice da primeira etapa na vez; -1 se não há etapas ou todas foram entregues
export const indiceAtual = (c) => indicesNaVez(c)[0] ?? -1

// Quem pode pedir ajuste (bate com o servidor): Quem posta e CEO sempre; antes de agendar, também quem está no fluxo
export function podePedirAjuste(c, eu, status = c?.status) {
  const t = trafegoDe(c)
  if (status === 'postado' || (t?.anuncio && ['no_ar', 'encerrado'].includes(t.status))) return false
  if (eu?.ceo || (c?.responsavel ? c.responsavel === eu?.id : ehSocial(eu)) || (t?.anuncio && t.perfil === eu?.id)) return true
  if (status === 'agendado' || (t?.anuncio && t.status !== 'producao')) return false
  return !c?.responsavel || etapas(c).some((e) => e.perfil === eu?.id)
}

// Resumo do fluxo para cards, agenda e ficha
export function estadoFluxo(c) {
  const lista = etapas(c)
  const vez = indicesNaVez(c)
  return {
    total: lista.length,
    feitas: lista.filter((e) => e.feito).length,
    vez,
    indice: vez[0] ?? -1,
    atual: vez.length ? lista[vez[0]] : null,
    // todas as etapas entregues: falta quem posta aprovar e agendar
    pronto: lista.length > 0 && vez.length === 0,
  }
}

// situação da etapa i: entregue | vez | fila
export const situacaoEtapa = (c, i) => {
  const e = etapas(c)[i]
  if (!e) return null
  if (e.feito) return 'entregue'
  return indicesNaVez(c).includes(i) ? 'vez' : 'fila'
}

// é a minha vez em alguma etapa?
export const minhaVez = (c, eu) => indicesNaVez(c).some((i) => etapas(c)[i].perfil === eu)

// quem posta precisa aprovar e agendar (tudo entregue e ainda não foi agendado/postado)
export const precisaRevisar = (c) => {
  const t = trafegoDe(c)
  // peça pedida pelo tráfego: quem aprova é o tráfego, e só enquanto está em produção
  if (t?.anuncio) return estadoFluxo(c).pronto && t.status === 'producao'
  return estadoFluxo(c).pronto && !['agendado', 'postado'].includes(c?.status)
}

// data sugerida para a revisão: 1 dia útil antes da publicação
export const prazoRevisao = (c) => (c?.data_publicacao ? diasUteisAntes(c.data_publicacao, 1) : '')

// Distribui as datas de trás para frente (etapas que correm juntas têm a mesma data): a última etapa entrega 2 dias úteis antes da publicação,
// cada etapa anterior 1 dia útil antes da seguinte (nunca no fim de semana)
export function distribuirPrazos(lista, publicacao) {
  if (!publicacao) return lista
  const out = lista.map((e) => ({ ...e }))
  let data = diasUteisAntes(publicacao, 2)
  const gs = grupos(out)
  for (let k = gs.length - 1; k >= 0; k--) {
    for (const i of gs[k]) if (!out[i].feito) out[i].entrega = data
    data = diasUteisAntes(data, 1)
  }
  return out
}

// prazos que já ficaram para trás (para avisar ao distribuir)
export const prazoNoPassado = (lista) => lista.some((e) => !e.feito && e.entrega && e.entrega < hojeISO())

// Quem está encarregado de FAZER o conteúdo (para a cor da etiqueta no Calendário):
// a pessoa da etapa na vez; com tudo entregue, quem fez a última etapa; sem fluxo, quem posta.
// Cor da etiqueta no Calendário = quem vai FAZER o conteúdo. A 1ª etapa é de quem distribui
// (ex.: Maria "comunicar"); a cor é de quem ela escolheu em seguida (1ª pessoa diferente dela).
// Só uma pessoa no fluxo → ela mesma. Sem etapas → Quem posta.
export function quemFaz(c) {
  const lista = etapas(c).filter((e) => e?.perfil)
  if (!lista.length) return c?.responsavel || ''
  const outra = lista.find((e) => e.perfil !== lista[0].perfil)
  return (outra || lista[0]).perfil
}

// Prazo que importa AGORA no card: a entrega da etapa na vez; com tudo entregue, a data para aprovar;
// sem fluxo (ou já agendado/postado), a data de publicação.
// tipo: 'etapa' | 'revisao' | 'publicacao'
export function prazoDaVez(c) {
  const pub = { tipo: 'publicacao', data: c?.data_publicacao || '' }
  if (!c || concluido(c)) return pub
  const lista = etapas(c)
  const st = estadoFluxo(c)
  if (st.pronto) return prazoRevisao(c) ? { tipo: 'revisao', data: prazoRevisao(c) } : pub
  // etapas na vez com data (dados antigos podem não ter): vale a mais próxima
  const comData = st.vez.map((i) => lista[i]).filter((e) => e?.entrega).sort((a, b) => (a.entrega < b.entrega ? -1 : 1))
  if (!comData.length) return pub
  const d = comData[0].entrega
  return { tipo: 'etapa', data: d, etapas: comData.filter((e) => e.entrega === d) }
}

// Urgência do prazo que importa agora (o mesmo do card): etapa na vez → aprovação → publicação.
// Fonte única: card, Lista, contador do topo, filtro de prazo e etapas do Kanban no celular.
export function urgenciaDaVez(c) {
  const p = prazoDaVez(c)
  return p.tipo === 'publicacao' ? urgencia(c) : urgenciaData(p.data)
}

// 'atrasado' | 'hoje' | ... para contar e filtrar. O que já está agendado e publica hoje também é "para hoje".
export function nivelPrazo(c) {
  if (encerrado(c)) return ''
  if (c.status === 'agendado' && c.data_publicacao === hojeISO()) return 'hoje'
  return urgenciaDaVez(c)?.nivel || ''
}
