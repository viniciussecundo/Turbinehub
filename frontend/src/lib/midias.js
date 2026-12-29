// Fonte única de "quais arquivos este post tem" e "qual deles vira a capa do card"
import { api } from './api'
import { nomeArquivo, tipoArquivo } from './arquivos'

// ordem de importância: o que vai ser postado → o editado → o bruto
export const CAIXAS = [
  ['arte', 'Arte final'],
  ['resultado', 'Resultado'],
  ['bruto', 'Bruto'],
]

// removido = dia em que a limpeza automática tirou o arquivo (sobram o nome, o tamanho e a capa)
export function midiasDoPost(c) {
  if (!c?.id) return []
  return CAIXAS.flatMap(([campo, caixa]) => [
    ...(c[campo]
      ? [{ chave: campo, campo, caixa, ref: c[campo], nome: nomeArquivo(c[campo]), tipo: tipoArquivo(c[campo]), url: api.arquivoUrl(c, campo), capa: api.capaUrl(c, campo) }]
      : c.removidos?.[campo]
        ? [{ chave: campo, campo, caixa, nome: c.removidos[campo].nome, tamanho: c.removidos[campo].tamanho, tipo: tipoArquivo(c.removidos[campo].nome), url: '', capa: api.capaUrl({ ...c, [campo]: 'x' }, campo), removido: c.removidos[campo].em }]
        : []),
    ...(c.anexos || [])
      .filter((a) => a.campo === campo)
      .map((a) => ({ chave: a.id, campo, caixa, anexo: a, nome: a.nome, tipo: tipoArquivo(a.nome), url: a.removido_em ? '' : api.anexoUrl(c, a), capa: api.capaAnexoUrl(c, a), tamanho: a.tamanho, removido: a.removido_em || '' })),
  ])
}

// Capa do card: a 1ª mídia que dá para ver; sem nenhuma, o 1º arquivo (vira um quadro com o nome)
export function capaDoPost(c) {
  const lista = midiasDoPost(c)
  if (!lista.length) return null
  const m = lista.find((x) => x.capa || x.tipo !== 'outro') || lista[0]
  return { ...m, total: lista.length }
}
