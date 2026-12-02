import { useEffect } from 'react'
import { Avatar } from './ui'

// Avisos que aparecem quando alguém da equipe faz algo (sem precisar recarregar a página)
export function Alertas({ alertas, mapas, onFechar, onAbrir, celular }) {
  useEffect(() => {
    if (!alertas.length) return
    const t = setTimeout(() => onFechar(alertas[0].id), 7000)
    return () => clearTimeout(t)
  }, [alertas, onFechar])

  if (!alertas.length) return null
  const extras = alertas.length - 3
  return (
    <div
      className="pointer-events-none fixed right-3 z-[60] flex w-[min(92vw,360px)] flex-col gap-2 md:right-4 md:top-16"
      style={celular ? { top: 'calc(3.75rem + env(safe-area-inset-top))' } : undefined}
      aria-live="polite"
    >
      {alertas.slice(-3).map((a) => {
        const pessoa = mapas.usuarios[a.autor]
        return (
          <div key={a.id} className="pointer-events-auto flex animate-[entrar_.25s_ease-out] items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
            <Avatar usuario={pessoa} size="md" />
            <button onClick={() => onAbrir(a)} className="min-w-0 flex-1 text-left text-sm leading-snug text-slate-600">
              <span className="mr-1">🔔</span>
              <b className="text-slate-900">{pessoa?.nome ?? 'Alguém'}</b> {a.acao} <span className="font-medium text-slate-900">“{a.descricao}”</span>
              {a.conteudo && <span className="mt-0.5 block text-xs font-medium text-turbo-600">Toque para abrir</span>}
            </button>
            <button onClick={() => onFechar(a.id)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100" aria-label="Fechar aviso">
              ✕
            </button>
          </div>
        )
      })}
      {extras > 0 && <p className="pointer-events-auto self-end rounded-full bg-ink-900 px-3 py-1 text-xs text-white shadow">+{extras} novidades no feed</p>}
    </div>
  )
}
