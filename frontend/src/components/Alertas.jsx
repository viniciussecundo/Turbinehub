import { useEffect, useRef, useState } from 'react'
import { Avatar } from './ui'
import { vibrar } from '../lib/gestos'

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
    const t = setTimeout(() => onFechar(alertas[0].id), alertas[0].tipo === 'conquista' ? 6000 : paraMim(alertas[0]) ? 20000 : 5000)
    return () => clearTimeout(t)
  }, [alertas, onFechar, pausado]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!alertas.length) return null
  // celular: um aviso por vez (não cobre a tela); computador: até 3
  const visiveis = celular ? 1 : 3
  const extras = alertas.length - visiveis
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
      {alertas.slice(-visiveis).map((a) => {
        const pessoa = mapas.usuarios[a.autor]
        // comemoração (☀️ bom dia, 🔥 sequência): aviso leve, verde, some sozinho
        if (a.tipo === 'conquista')
          return (
            <Deslizavel key={a.id} onFechar={() => onFechar(a.id)} className="flex items-center gap-2 rounded-xl border border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50 aviso-conquista p-3 shadow-xl">
              <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-emerald-900">{a.texto}</p>
              <button onClick={() => onFechar(a.id)} className={`${fechar} text-emerald-800 hover:bg-emerald-100`} aria-label="Fechar aviso">
                ✕
              </button>
            </Deslizavel>
          )
        if (a.tipo === 'lembrete')
          return (
            <Deslizavel key={a.id} onFechar={() => onFechar(a.id)} className={`flex items-start gap-2 rounded-xl border border-l-4 p-3 shadow-xl ${a.nivel === 'atencao' ? 'border-amber-200 border-l-amber-500 bg-amber-50 aviso-atencao' : 'border-red-200 border-l-red-600 bg-red-50 aviso-entregas'}`}>
              <span className="text-2xl">⏰</span>
              <button onClick={() => onAbrir(a)} className={`min-w-0 flex-1 text-left text-sm leading-snug ${a.nivel === 'atencao' ? 'text-amber-900' : 'text-red-900'}`}>
                <b className="block">Suas entregas</b>
                {a.texto}
                <span className={`mt-1 block text-xs font-semibold ${a.nivel === 'atencao' ? 'text-amber-800' : 'text-red-700'}`}>{verbo} para ver as suas demandas →</span>
              </button>
              <button onClick={() => onFechar(a.id)} className={`${fechar} ${a.nivel === 'atencao' ? 'text-amber-800 hover:bg-amber-100' : 'text-red-700 hover:bg-red-100'}`} aria-label="Fechar aviso">
                ✕
              </button>
            </Deslizavel>
          )
        const mim = paraMim(a)
        return (
          <Deslizavel
            key={a.id}
            onFechar={() => onFechar(a.id)}
            className={`flex items-start gap-2 rounded-xl p-3 shadow-xl ${mim ? 'border border-indigo-200 border-l-4 border-l-indigo-500 bg-indigo-50 aviso-solido' : 'border border-slate-200 border-l-4 border-l-slate-400 bg-white'}`}
          >
            <Avatar usuario={pessoa} size="md" />
            <button onClick={() => onAbrir(a)} className="min-w-0 flex-1 text-left text-sm leading-snug text-slate-600">
              {mim && <span className="mb-0.5 block text-xs font-bold uppercase tracking-wide text-indigo-700">📣 Para você</span>}
              {!mim && <span className="mr-1">🔔</span>}
              <b className="text-slate-900">{pessoa?.nome ?? 'Alguém'}</b> {a.acao} <span className="font-medium text-slate-900">“{a.descricao}”</span>
              <span className="mt-1 block text-xs font-medium text-sky-700">{verbo} para ver na atividade da equipe →</span>
            </button>
            <button onClick={() => onFechar(a.id)} className={`${fechar} text-slate-500 hover:bg-slate-100`} aria-label="Fechar aviso">
              ✕
            </button>
          </Deslizavel>
        )
      })}
      {extras > 0 && <p className="pointer-events-auto self-end rounded-full bg-ink-900 px-3 py-1 text-xs text-white shadow">+{extras} novidades no feed</p>}
    </div>
  )
}

// Aviso que entra deslizando e pode ser arrastado para o lado para fechar (celular)
function Deslizavel({ onFechar, className = '', children }) {
  const ref = useRef(null)
  const ini = useRef(null)
  const inicio = (e) => {
    ini.current = { x: e.touches[0].clientX, dx: 0 }
    if (ref.current) ref.current.style.transition = 'none'
  }
  const mover = (e) => {
    if (!ini.current || !ref.current) return
    ini.current.dx = e.touches[0].clientX - ini.current.x
    ref.current.style.transform = `translateX(${ini.current.dx}px)`
    ref.current.style.opacity = String(Math.max(0.2, 1 - Math.abs(ini.current.dx) / 260))
  }
  const fim = () => {
    const dx = ini.current?.dx || 0
    ini.current = null
    const el = ref.current
    if (!el) return
    el.style.transition = 'transform .3s var(--suave), opacity .3s'
    if (Math.abs(dx) > 90) {
      vibrar('leve')
      el.style.transform = `translateX(${dx > 0 ? 120 : -120}%)`
      el.style.opacity = '0'
      setTimeout(onFechar, 220)
    } else {
      el.style.transform = ''
      el.style.opacity = ''
    }
  }
  return (
    <div ref={ref} onTouchStart={inicio} onTouchMove={mover} onTouchEnd={fim} onTouchCancel={fim} className={`aviso-entrar pointer-events-auto touch-pan-y ${className}`}>
      {children}
    </div>
  )
}
