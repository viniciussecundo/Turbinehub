import { useEffect, useMemo, useState } from 'react'
import { tempoAtras } from '../lib/constants'
import { Avatar } from './ui'

// Dia local (AAAA-MM-DD) de um horário ISO
const diaDe = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const rotuloDia = (dia) => {
  const hoje = diaDe(new Date().toISOString())
  const ontem = diaDe(new Date(Date.now() - 86400e3).toISOString())
  if (dia === hoje) return 'hoje'
  if (dia === ontem) return 'ontem'
  const [, m, d] = dia.split('-')
  return `em ${d}/${m}`
}

// Junta ações repetidas em sequência (ex.: "editou X" 3 vezes vira uma linha com 3x)
function compactar(itens) {
  const out = []
  for (const a of itens) {
    const ult = out[out.length - 1]
    if (ult && ult.acao === a.acao && ult.descricao === a.descricao && ult.conteudo === a.conteudo) {
      ult.vezes++
      ult.ids.push(a.id)
    } else out.push({ ...a, vezes: 1, ids: [a.id] })
  }
  return out
}

// Agrupa por pessoa + dia: quem fez muita coisa no dia vira um bloco só, que abre ao tocar
function agrupar(itens) {
  const grupos = new Map()
  for (const a of itens) {
    const chave = `${a.autor}|${diaDe(a.created)}`
    if (!grupos.has(chave)) grupos.set(chave, { chave, autor: a.autor, dia: diaDe(a.created), itens: [] })
    grupos.get(chave).itens.push(a)
  }
  return [...grupos.values()].map((g) => ({ ...g, linhas: compactar(g.itens) }))
}

function Linha({ a, nome, onOpenId, compacta, eu, destaque }) {
  const mim = (a.para || []).includes(eu)
  const marcado = destaque && a.ids.includes(destaque)
  return (
    <button
      onClick={() => a.conteudo && onOpenId(a.conteudo)}
      data-atividade={a.ids.join(' ')}
      title={a.conteudo ? 'Mostrar o post no quadro' : undefined}
      className={`w-full rounded-lg text-left text-sm leading-snug text-slate-600 transition ${mim ? 'border-l-4 border-indigo-500 bg-indigo-50 hover:bg-indigo-100' : 'hover:bg-slate-100'} ${compacta ? 'px-2 py-1' : 'p-1'} ${marcado ? '!bg-indigo-100 ring-2 ring-indigo-500' : ''}`}
    >
      {mim && <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-indigo-700">📣 Para você</span>}
      {nome && <b className="text-slate-900">{nome} </b>}
      {a.acao} <span className="font-medium text-slate-900">“{a.descricao}”</span>
      {a.vezes > 1 && <span className="ml-1 rounded bg-slate-200 px-1 text-[11px] font-semibold text-slate-600">{a.vezes}x</span>}
      <span className="block text-xs text-slate-400">{tempoAtras(a.created)}</span>
    </button>
  )
}

// destaque = id da atividade que veio de um aviso: abre o grupo dela, rola até ela e pisca
export function Atividade({ itens, mapas, onOpenId, eu, destaque }) {
  const [abertos, setAbertos] = useState({})
  const [soComigo, setSoComigo] = useState(false)
  const qtdComigo = itens.filter((a) => (a.para || []).includes(eu)).length
  const grupos = useMemo(() => agrupar(soComigo ? itens.filter((a) => (a.para || []).includes(eu)) : itens), [itens, soComigo, eu])

  useEffect(() => {
    if (!destaque) return
    const g = grupos.find((x) => x.itens.some((a) => a.id === destaque))
    if (!g) {
      if (soComigo) setSoComigo(false)
      return
    }
    setAbertos((x) => ({ ...x, [g.chave]: true }))
    const t = setTimeout(() => {
      document.querySelector(`[data-atividade~="${destaque}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
    return () => clearTimeout(t)
  }, [destaque, grupos, soComigo])

  return (
    <div className="space-y-3">
      <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
        {[[false, 'Toda a equipe'], [true, `Só comigo${qtdComigo ? ` (${qtdComigo})` : ''}`]].map(([v, nome]) => (
          <button key={String(v)} onClick={() => setSoComigo(v)} className={`flex-1 rounded-md px-2 py-1 ${soComigo === v ? 'bg-white font-semibold text-slate-900 shadow-sm' : 'text-slate-500'}`}>
            {nome}
          </button>
        ))}
      </div>
      {grupos.map((g) => {
        const pessoa = mapas.usuarios[g.autor]
        const nome = pessoa?.nome ?? 'Alguém'
        const [ultima, ...resto] = g.linhas
        const total = g.itens.length
        const aberto = abertos[g.chave]

        if (g.linhas.length === 1)
          return (
            <div key={g.chave} className="flex gap-2">
              <Avatar usuario={pessoa} size="md" />
              <div className="min-w-0 flex-1">
                <Linha a={ultima} nome={nome} onOpenId={onOpenId} eu={eu} destaque={destaque} />
              </div>
            </div>
          )

        return (
          <div key={g.chave} className="flex gap-2">
            <Avatar usuario={pessoa} size="md" />
            <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white">
              <button
                onClick={() => setAbertos((x) => ({ ...x, [g.chave]: !x[g.chave] }))}
                className="flex w-full items-center justify-between gap-2 px-2 pt-1.5 text-left"
                aria-expanded={Boolean(aberto)}
              >
                <span className="text-sm text-slate-600">
                  <b className="text-slate-900">{nome}</b> · {total} atualizações {rotuloDia(g.dia)}
                  {g.itens.some((a) => (a.para || []).includes(eu)) && (
                    <span className="ml-1 rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold text-white">📣 você</span>
                  )}
                </span>
                <span className={`text-xs text-slate-400 transition ${aberto ? 'rotate-180' : ''}`}>▾</span>
              </button>
              <Linha a={ultima} onOpenId={onOpenId} compacta eu={eu} destaque={destaque} />
              {aberto ? (
                <div className="border-t border-slate-100 pb-1">
                  {resto.map((a) => (
                    <Linha key={a.id} a={a} onOpenId={onOpenId} compacta eu={eu} destaque={destaque} />
                  ))}
                </div>
              ) : (
                <button
                  onClick={() => setAbertos((x) => ({ ...x, [g.chave]: true }))}
                  className="w-full border-t border-slate-100 px-2 py-1.5 text-left text-xs font-medium text-sky-700 hover:bg-slate-50"
                >
                  Ver mais {resto.length} {resto.length === 1 ? 'atualização' : 'atualizações'}
                </button>
              )}
            </div>
          </div>
        )
      })}
      {grupos.length === 0 && <p className="text-sm text-slate-400">{soComigo ? 'Nada marcado para você.' : 'Sem movimentações ainda.'}</p>}
    </div>
  )
}
