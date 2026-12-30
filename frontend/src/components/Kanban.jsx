import { useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { STATUS } from '../lib/constants'
import { CardConteudo } from './Card'
import { useCelular } from './Shell'
import { vibrar } from '../lib/gestos'
import { nivelPrazo } from '../lib/fluxo'

function Coluna({ status, children, total, onNovo }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id })
  return (
    <section className="flex min-h-0 w-[82vw] max-w-[300px] shrink-0 snap-start flex-col sm:w-auto sm:min-w-[232px] sm:max-w-[340px] sm:flex-1 sm:basis-0">
      <header className="mb-2 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${status.cor}`} />
          <h3 className="text-sm font-semibold text-slate-700">{status.nome}</h3>
          <span className="rounded-full bg-slate-200 px-2 text-xs font-medium text-slate-600">{total}</span>
        </div>
        <button onClick={() => onNovo(status.id)} className="rounded-md px-2 text-lg leading-none text-slate-400 hover:bg-slate-200 hover:text-slate-700" title={`Novo em ${status.nome}`} aria-label={`Novo conteúdo em ${status.nome}`}>
          +
        </button>
      </header>
      <div
        ref={setNodeRef}
        className={`scroll-fina flex min-h-32 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl p-2 max-md:pb-24 transition ${isOver ? 'bg-sky-50 ring-2 ring-sky-400' : 'bg-slate-200/60'}`}
      >
        {children}
        {total === 0 && <p className="py-6 text-center text-xs text-slate-500">Arraste um card para cá</p>}
      </div>
    </section>
  )
}

// Celular: uma etapa por vez (chips no topo) e botão para avançar o card
function KanbanCelular({ conteudos, props, onMover, eu, ceo, brilho, prazo }) {
  const contagem = Object.fromEntries(STATUS.map((s) => [s.id, conteudos.filter((c) => c.status === s.id).length]))
  const atrasados = Object.fromEntries(STATUS.map((s) => [s.id, conteudos.filter((c) => c.status === s.id && nivelPrazo(c) === 'atrasado').length]))
  // abre na etapa mais urgente: com atraso → com algo para hoje → a primeira que tiver post
  const maisUrgente = () => {
    const com = (nivel) => STATUS.find((s) => conteudos.some((c) => c.status === s.id && nivelPrazo(c) === nivel))
    return (com('atrasado') || com('hoje') || STATUS.find((s) => s.id !== 'postado' && contagem[s.id]))?.id || 'ideia'
  }
  const [etapa, setEtapaBruta] = useState(maisUrgente)
  const [lado, setLado] = useState('') // de que lado a etapa nova entra (deslizar)
  const chips = useRef(null)
  const setEtapa = (id) => {
    if (id === etapa) return
    setLado(STATUS.findIndex((s) => s.id === id) > STATUS.findIndex((s) => s.id === etapa) ? 'da-direita' : 'da-esquerda')
    setEtapaBruta(id)
    // a etapa nova começa do primeiro card, não do meio
    chips.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0, behavior: 'instant' })
    vibrar('leve')
  }
  // o chip da etapa escolhida rola até ficar visível
  useEffect(() => {
    chips.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [etapa])
  // deslizar o dedo para o lado troca de etapa
  const toque = useRef(null)
  const inicioToque = (e) => {
    // a fileira de etapas rola de lado sozinha: arrastar nela não troca de etapa
    if (e.target.closest('.scroll-x')) return (toque.current = null)
    const t = e.touches[0]
    toque.current = { x: t.clientX, y: t.clientY, t: Date.now() }
  }
  const fimToque = (e) => {
    const ini = toque.current
    toque.current = null
    if (!ini) return
    const t = e.changedTouches[0]
    const dx = t.clientX - ini.x
    const dy = t.clientY - ini.y
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - ini.t > 700) return
    const i = STATUS.findIndex((s) => s.id === etapa)
    const nova = STATUS[i + (dx < 0 ? 1 : -1)]
    if (nova) setEtapa(nova.id)
  }
  // card destacado pelo feed: mostra a etapa dele
  const etapaBrilho = brilho && conteudos.find((c) => c.id === brilho)?.status
  useEffect(() => {
    if (etapaBrilho) setEtapaBruta(etapaBrilho)
  }, [etapaBrilho, brilho])
  // tocou em "para hoje"/"atrasados" no topo: vai para a etapa que tem esses posts
  useEffect(() => {
    if (prazo) setEtapaBruta(maisUrgente())
  }, [prazo]) // eslint-disable-line react-hooks/exhaustive-deps
  const idx = STATUS.findIndex((s) => s.id === etapa)
  const proxima = STATUS[idx + 1]
  const itens = conteudos
    .filter((c) => c.status === etapa)
    .sort((a, b) => (a.data_publicacao || '9').localeCompare(b.data_publicacao || '9'))
  return (
    <div className="min-h-full pb-28" onTouchStart={inicioToque} onTouchEnd={fimToque}>
      <div ref={chips} className="scroll-x sticky top-0 z-10 flex gap-2 overflow-x-auto bg-slate-100/95 px-4 py-2 backdrop-blur" data-sem-puxar>
        {STATUS.map((s) => (
          <button
            key={s.id}
            aria-pressed={etapa === s.id}
            onClick={() => setEtapa(s.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${etapa === s.id ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
          >
            <span className={`h-2 w-2 rounded-full ${s.cor}`} />
            {s.nome}
            <span className={`rounded-full px-1.5 text-xs ${etapa === s.id ? 'bg-white/20' : 'bg-slate-100'}`}>{contagem[s.id]}</span>
            {atrasados[s.id] > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">
                <span aria-hidden="true">!</span>
                <span className="sr-only">, </span> {atrasados[s.id]}
                <span className="sr-only"> {atrasados[s.id] === 1 ? 'atrasado' : 'atrasados'}</span>
              </span>
            )}
          </button>
        ))}
      </div>
      <div key={etapa} className={`space-y-3 px-4 pt-2 ${lado}`}>
        {itens.length === 0 && <p className="py-12 text-center text-sm text-slate-500">Nada em “{STATUS[idx].nome}”. Deslize para o lado para ver outras etapas.</p>}
        {itens.map((c, i) => (
          <div key={c.id} className="item-entrar" style={{ '--i': i }}>
            <CardConteudo {...props(c)} semArrastar />
            {proxima && (!c.responsavel || c.responsavel === eu || ceo) && (
              <button
                onClick={() => onMover(c, proxima.id)}
                className="mt-1 flex w-full items-center gap-1 px-1 py-1.5 text-sm font-medium text-slate-500 active:text-slate-900"
              >
                Mover para {proxima.nome} <span aria-hidden>›</span>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Kanban({ conteudos, mapas, onMover, onOpen, onNovo, compacto = false, eu, ceo = false, brilho, prazo = '' }) {
  const celular = useCelular()
  const [ativo, setAtivo] = useState(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 12 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  )
  const props = (c) => ({
    c,
    cliente: mapas.clientes[c.cliente],
    responsavel: mapas.usuarios[c.responsavel],
    comentarios: mapas.comentarios[c.id] || 0,
    midia: mapas.midia(c),
    usuarios: mapas.usuarios,
    onOpen,
    compacto,
    travado: Boolean(c.responsavel) && c.responsavel !== eu && !ceo,
    brilho: brilho === c.id,
  })

  if (celular) return <KanbanCelular conteudos={conteudos} props={props} onMover={onMover} eu={eu} ceo={ceo} brilho={brilho} prazo={prazo} />

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => {
        vibrar('leve')
        setAtivo(conteudos.find((c) => c.id === e.active.id))
      }}
      onDragCancel={() => setAtivo(null)}
      onDragEnd={(e) => {
        setAtivo(null)
        const c = conteudos.find((x) => x.id === e.active.id)
        if (c && (!c.responsavel || c.responsavel === eu || ceo) && e.over && e.over.id !== c.status) onMover(c, e.over.id)
      }}
    >
      <div className="flex h-full flex-col" data-kanban>
      <div className="scroll-x flex min-h-0 flex-1 snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:scroll-px-6 sm:px-6">
        {STATUS.map((s) => {
          const itens = conteudos
            .filter((c) => c.status === s.id)
            .sort((a, b) => (a.data_publicacao || '9').localeCompare(b.data_publicacao || '9'))
          return (
            <Coluna key={s.id} status={s} total={itens.length} onNovo={onNovo}>
              {itens.map((c) => (
                <CardConteudo key={c.id} {...props(c)} />
              ))}
            </Coluna>
          )
        })}
      </div>
      </div>
      <DragOverlay>{ativo ? <CardConteudo {...props(ativo)} overlay /> : null}</DragOverlay>
    </DndContext>
  )
}
