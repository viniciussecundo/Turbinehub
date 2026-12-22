// Peças da navegação no celular: barra inferior com ícones, botão flutuante (+) e detector de tela pequena.
import { useEffect, useState } from 'react'

// true em telas de celular (abaixo de 768 px, o "md" do Tailwind)
export function useCelular() {
  const consulta = '(max-width: 767px)'
  const [celular, setCelular] = useState(() => typeof window !== 'undefined' && window.matchMedia(consulta).matches)
  useEffect(() => {
    const m = window.matchMedia(consulta)
    const aoMudar = () => setCelular(m.matches)
    m.addEventListener('change', aoMudar)
    return () => m.removeEventListener('change', aoMudar)
  }, [])
  return celular
}

const tracos = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

export const ICONES = {
  conteudos: (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...tracos}>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="9.5" y="4" width="5" height="11" rx="1.5" />
      <rect x="16" y="4" width="5" height="7" rx="1.5" />
    </svg>
  ),
  clientes: (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...tracos}>
      <path d="M3 21V8l6-4 6 4v13" />
      <path d="M15 21V11h6v10" />
      <path d="M7 12h4M7 16h4M3 21h18" />
    </svg>
  ),
  agenda: (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...tracos}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M8 14h2M14 14h2M8 17.5h2" />
    </svg>
  ),
  financeiro: (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...tracos}>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="14.5" r="1.2" />
    </svg>
  ),
  equipe: (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...tracos}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M16 4.5a3.2 3.2 0 0 1 0 6.3M18 14.3c1.8.8 3 2.6 3 4.7" />
    </svg>
  ),
  sino: (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...tracos}>
      <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  ),
  lua: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" {...tracos}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  ),
  sol: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" {...tracos}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  filtro: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" {...tracos}>
      <path d="M4 5h16l-6 7.5V19l-4 1.5v-8z" />
    </svg>
  ),
}

// Barra de navegação inferior (só no celular)
export function BarraInferior({ modulos, ativo, onTrocar }) {
  return (
    <nav
      aria-label="Áreas do app"
      className="shrink-0 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex">
        {modulos.map((m) => {
          const on = m.id === ativo
          return (
            <button
              key={m.id}
              onClick={() => onTrocar(m.id)}
              aria-current={on ? 'page' : undefined}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 pt-1.5 text-xs font-medium transition ${on ? 'text-turbo-600' : 'text-slate-500 active:text-slate-800'}`}
            >
              <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${on ? 'bg-turbo-100' : ''}`}>{ICONES[m.id]}</span>
              {m.curto || m.nome}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

// Botão flutuante de ação principal (só no celular), acima da barra inferior.
// Só o "+": com o texto ele cobria os botões dos cards. O nome fica para o leitor de tela.
export function Fab({ onClick, rotulo }) {
  return (
    <button
      onClick={onClick}
      aria-label={rotulo}
      className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-turbo-600 font-semibold text-white shadow-lg shadow-turbo-600/30 active:scale-95 md:hidden"
      style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
    >
      <span aria-hidden="true" className="text-3xl leading-none">+</span>
    </button>
  )
}
