import { useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { STATUS } from '../lib/constants'
import { CardConteudo } from './Card'

function Coluna({ status, children, total, onNovo }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id })
  return (
    <section className="flex w-[82vw] max-w-[300px] shrink-0 snap-start flex-col sm:w-72">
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
        className={`flex min-h-32 flex-1 flex-col gap-2 rounded-2xl p-2 transition ${isOver ? 'bg-turbo-50 ring-2 ring-turbo-400' : 'bg-slate-200/60'}`}
      >
        {children}
        {total === 0 && <p className="py-6 text-center text-xs text-slate-400">Arraste um card para cá</p>}
      </div>
    </section>
  )
}

export function Kanban({ conteudos, mapas, onMover, onOpen, onNovo }) {
  const [ativo, setAtivo] = useState(null)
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
    onOpen,
  })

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
      <div className="scroll-x flex h-full snap-x gap-3 overflow-x-auto px-4 pb-4 sm:px-6">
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
      <DragOverlay>{ativo ? <CardConteudo {...props(ativo)} overlay /> : null}</DragOverlay>
    </DndContext>
  )
}
