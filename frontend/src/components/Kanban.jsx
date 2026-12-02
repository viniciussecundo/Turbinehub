import { useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { STATUS } from '../lib/constants'
import { CardConteudo } from './Card'
import { useCelular } from './Shell'

function Coluna({ status, children, total, onNovo }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id })
  return (
    <section className="flex min-h-0 w-[82vw] max-w-[300px] shrink-0 snap-start flex-col sm:w-72">
      <header className="mb-2 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${status.cor}`} />
          <h3 className="text-sm font-semibold text-slate-700">{status.nome}</h3>
          <span className="rounded-full bg-slate-200 px-2 text-xs font-medium text-slate-600">{total}</span>
        </div>
        <button onClick={() => onNovo(status.id)} className="rounded-md px-2 text-lg leading-none text-slate-400 hover:bg-slate-200 hover:text-slate-700" title="Novo nesta etapa">
          +
        </button>
      </header>
      <div
        ref={setNodeRef}
        className={`scroll-fina flex min-h-32 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl p-2 transition ${isOver ? 'bg-turbo-50 ring-2 ring-turbo-400' : 'bg-slate-200/60'}`}
      >
        {children}
        {total === 0 && <p className="py-6 text-center text-xs text-slate-400">Arraste um card para cá</p>}
      </div>
    </section>
  )
}

// Celular: uma etapa por vez (chips no topo) e botão para avançar o card
function KanbanCelular({ conteudos, props, onMover }) {
  const contagem = Object.fromEntries(STATUS.map((s) => [s.id, conteudos.filter((c) => c.status === s.id).length]))
  const [etapa, setEtapa] = useState(() => STATUS.find((s) => s.id !== 'postado' && contagem[s.id])?.id || 'ideia')
  const idx = STATUS.findIndex((s) => s.id === etapa)
  const proxima = STATUS[idx + 1]
  const itens = conteudos
    .filter((c) => c.status === etapa)
    .sort((a, b) => (a.data_publicacao || '9').localeCompare(b.data_publicacao || '9'))
  return (
    <div className="pb-28">
      <div className="scroll-x sticky top-0 z-10 flex gap-2 overflow-x-auto bg-slate-100/95 px-4 py-2 backdrop-blur">
        {STATUS.map((s) => (
          <button
            key={s.id}
            onClick={() => setEtapa(s.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${etapa === s.id ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
          >
            <span className={`h-2 w-2 rounded-full ${s.cor}`} />
            {s.nome}
            <span className={`rounded-full px-1.5 text-xs ${etapa === s.id ? 'bg-white/20' : 'bg-slate-100'}`}>{contagem[s.id]}</span>
          </button>
        ))}
      </div>
      <div className="space-y-3 px-4 pt-2">
        {itens.length === 0 && <p className="py-12 text-center text-sm text-slate-400">Nada em “{STATUS[idx].nome}”.</p>}
        {itens.map((c) => (
          <div key={c.id}>
            <CardConteudo {...props(c)} semArrastar />
            {proxima && (
              <button
                onClick={() => onMover(c, proxima.id)}
                className="mt-1 flex w-full items-center justify-end gap-1 px-1 py-1.5 text-sm font-medium text-slate-500 active:text-turbo-600"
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

const lerCompacto = () => {
  try {
    return localStorage.getItem('turbine-kanban-compacto') === '1'
  } catch {
    return false
  }
}

export function Kanban({ conteudos, mapas, onMover, onOpen, onNovo }) {
  const celular = useCelular()
  const [ativo, setAtivo] = useState(null)
  const [compacto, setCompacto] = useState(lerCompacto)
  const trocarCompacto = (v) => {
    setCompacto(v)
    try {
      localStorage.setItem('turbine-kanban-compacto', v ? '1' : '0')
    } catch {}
  }
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  )
  const props = (c) => ({
    c,
    cliente: mapas.clientes[c.cliente],
    responsavel: mapas.usuarios[c.responsavel],
    comentarios: mapas.comentarios[c.id] || 0,
    arteUrl: mapas.arteUrl(c),
    usuarios: mapas.usuarios,
    onOpen,
    compacto,
  })

  if (celular) return <KanbanCelular conteudos={conteudos} props={props} onMover={onMover} />

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setAtivo(conteudos.find((c) => c.id === e.active.id))}
      onDragCancel={() => setAtivo(null)}
      onDragEnd={(e) => {
        setAtivo(null)
        const c = conteudos.find((x) => x.id === e.active.id)
        if (c && e.over && e.over.id !== c.status) onMover(c, e.over.id)
      }}
    >
      <div className="flex h-full flex-col">
      <div className="flex shrink-0 justify-end px-4 pb-2 sm:px-6">
        <div className="flex rounded-lg bg-white p-0.5 text-xs shadow-sm">
          {[[false, 'Cards completos'], [true, 'Compacto']].map(([v, nome]) => (
            <button key={nome} onClick={() => trocarCompacto(v)} className={`rounded-md px-2.5 py-1 ${compacto === v ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
              {nome}
            </button>
          ))}
        </div>
      </div>
      <div className="scroll-x flex min-h-0 flex-1 snap-x gap-3 overflow-x-auto px-4 pb-4 sm:px-6">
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
