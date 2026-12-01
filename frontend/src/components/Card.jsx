import { useDraggable } from '@dnd-kit/core'
import { dataCurta, hojeISO } from '../lib/constants'
import { Avatar } from './ui'

export function CardConteudo({ c, cliente, responsavel, comentarios, arteUrl, onOpen, overlay = false, semArrastar = false }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id, disabled: overlay || semArrastar })
  const hoje = hojeISO()
  const atrasado = c.data_publicacao && c.data_publicacao < hoje && !['agendado', 'postado'].includes(c.status)
  const ehHoje = c.data_publicacao === hoje

  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      {...(overlay || semArrastar ? {} : listeners)}
      {...(overlay || semArrastar ? {} : attributes)}
      onClick={() => !overlay && onOpen(c)}
      className={`group relative cursor-grab touch-manipulation select-none overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md active:cursor-grabbing ${
        isDragging ? 'opacity-30' : ''
      } ${overlay ? 'rotate-2 shadow-xl' : ''}`}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: cliente?.cor || '#94a3b8' }} />
      {arteUrl && <img src={arteUrl} alt="" loading="lazy" className={`w-full object-cover ${semArrastar ? 'h-40' : 'h-28'}`} draggable={false} />}
      <div className="space-y-2 p-3 pl-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wide" style={{ color: cliente?.cor }}>
            {cliente?.empresa ?? 'Sem cliente'}
          </span>
          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">{c.formato}</span>
        </div>
        <p className="text-sm font-medium leading-snug text-slate-900">{c.titulo}</p>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs">
            {c.data_publicacao && (
              <span
                className={`rounded-md px-1.5 py-0.5 font-medium ${
                  atrasado ? 'bg-red-100 text-red-700' : ehHoje ? 'bg-turbo-100 text-turbo-600' : 'text-slate-500'
                }`}
              >
                {ehHoje ? 'Hoje' : dataCurta(c.data_publicacao)}
                {atrasado && ' · atrasado'}
              </span>
            )}
            {comentarios > 0 && <span className="text-slate-400">💬 {comentarios}</span>}
            {c.link_post && <span title="Publicado">🔗</span>}
          </div>
          {responsavel && <Avatar usuario={responsavel} />}
        </div>
      </div>
    </div>
  )
}
