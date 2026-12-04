import { useEffect, useState } from 'react'
import { Avatar } from './ui'

// Avisos que aparecem quando alguém da equipe faz algo (sem precisar recarregar a página)
export function Alertas({ alertas, mapas, onFechar, onAbrir, celular, eu }) {
  const paraMim = (a) => a.tipo === 'lembrete' || (a.para || []).includes(eu)
  // com o mouse/dedo em cima (ou foco do teclado) o aviso não some — dá tempo de ler
  const [pausado, setPausado] = useState(false)
  const verbo = celular ? 'Toque' : 'Clique'
  const fechar = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full md:h-8 md:w-8'
  useEffect(() => {
    if (!alertas.length || pausado) return
    // o que é para mim fica mais tempo na tela
    const t = setTimeout(() => onFechar(alertas[0].id), alertas[0].tipo === 'conquista' ? 6000 : paraMim(alertas[0]) ? 20000 : 7000)
    return () => clearTimeout(t)
  }, [alertas, onFechar, pausado]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!alertas.length) return null
  const extras = alertas.length - 3
  return (
    <div
      className="pointer-events-none fixed right-3 z-[60] flex w-[min(92vw,360px)] flex-col gap-2 md:right-4 md:top-16"
      style={celular ? { top: 'calc(3.75rem + env(safe-area-inset-top))' } : undefined}
      aria-live="polite"
      role="status"
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
    >
      {alertas.slice(-3).map((a) => {
        const pessoa = mapas.usuarios[a.autor]
        // comemoração (☀️ bom dia, 🔥 sequência): aviso leve, verde, some sozinho
        if (a.tipo === 'conquista')
          return (
            <div key={a.id} className="pointer-events-auto flex animate-[entrar_.25s_ease-out] items-center gap-2 rounded-xl border border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50 aviso-conquista p-3 shadow-xl">
              <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-emerald-900">{a.texto}</p>
              <button onClick={() => onFechar(a.id)} className={`${fechar} text-emerald-800 hover:bg-emerald-100`} aria-label="Fechar aviso">
                ✕
              </button>
            </div>
          )
        if (a.tipo === 'lembrete')
          return (
            <div key={a.id} className="pointer-events-auto flex animate-[entrar_.25s_ease-out] items-start gap-2 rounded-xl border border-red-200 border-l-4 border-l-red-600 bg-red-50 aviso-entregas p-3 shadow-xl">
              <span className="text-2xl">⏰</span>
              <button onClick={() => onAbrir(a)} className="min-w-0 flex-1 text-left text-sm leading-snug text-red-900">
                <b className="block">Suas entregas</b>
                {a.texto}
                <span className="mt-1 block text-xs font-semibold text-red-700">{verbo} para ver as suas demandas →</span>
              </button>
              <button onClick={() => onFechar(a.id)} className={`${fechar} text-red-700 hover:bg-red-100`} aria-label="Fechar aviso">
                ✕
              </button>
            </div>
          )
        const mim = paraMim(a)
        return (
          <div
            key={a.id}
            className={`pointer-events-auto flex animate-[entrar_.25s_ease-out] items-start gap-2 rounded-xl p-3 shadow-xl ${mim ? 'border border-indigo-200 border-l-4 border-l-indigo-500 bg-indigo-50 aviso-solido' : 'border border-slate-200 border-l-4 border-l-slate-400 bg-white'}`}
          >
            <Avatar usuario={pessoa} size="md" />
            <button onClick={() => onAbrir(a)} className="min-w-0 flex-1 text-left text-sm leading-snug text-slate-600">
              {mim && <span className="mb-0.5 block text-[11px] font-bold uppercase tracking-wide text-indigo-700">📣 Para você</span>}
              {!mim && <span className="mr-1">🔔</span>}
              <b className="text-slate-900">{pessoa?.nome ?? 'Alguém'}</b> {a.acao} <span className="font-medium text-slate-900">“{a.descricao}”</span>
              <span className="mt-1 block text-xs font-medium text-sky-700">{verbo} para ver na atividade da equipe →</span>
            </button>
            <button onClick={() => onFechar(a.id)} className={`${fechar} text-slate-500 hover:bg-slate-100`} aria-label="Fechar aviso">
              ✕
            </button>
          </div>
        )
      })}
      {extras > 0 && <p className="pointer-events-auto self-end rounded-full bg-ink-900 px-3 py-1 text-xs text-white shadow">+{extras} novidades no feed</p>}
    </div>
  )
}
