import { useEffect } from 'react'
import { iniciais } from '../lib/constants'
import { api } from '../lib/api'

export function Avatar({ usuario, size = 'sm' }) {
  const s = size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs'
  const foto = usuario?.foto && api.fotoUrl(usuario)
  if (foto)
    return (
      <img
        src={foto}
        alt={usuario.nome}
        title={usuario?.nome}
        loading="lazy"
        className={`${s} inline-block shrink-0 rounded-full object-cover ring-2 ring-white`}
        style={{ background: usuario.cor }}
      />
    )
  return (
    <span
      title={usuario?.nome}
      className={`${s} inline-flex shrink-0 items-center justify-center rounded-full bg-ink-800 font-semibold text-white ring-2 ring-white`}
      style={usuario?.cor ? { background: usuario.cor } : undefined}
    >
      {iniciais(usuario?.nome)}
    </span>
  )
}

export function Modal({ aberto, onClose, titulo, children, largura = 'max-w-2xl' }) {
  useEffect(() => {
    if (!aberto) return
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto, onClose])
  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        className={`flex max-h-[94dvh] w-full ${largura} flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-lg font-bold tracking-tight">{titulo}</h2>
          <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Fechar">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {children}
        </div>
      </div>
    </div>
  )
}

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-turbo-600 focus:ring-2 focus:ring-turbo-100'

export function Campo({ label, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  )
}

// Tag no estilo Discord: bolinha colorida + nome
export function TagChip({ nome, cor = '#64748b', ceo = false, onRemover, escuro = false }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${
        escuro ? 'border-white/15 bg-white/5 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
      } ${ceo ? 'border-amber-400/60' : ''}`}
    >
      {ceo ? <span className="text-[11px] leading-none">👑</span> : <span className="h-2 w-2 rounded-full" style={{ background: cor }} />}
      {ceo ? 'CEO' : nome}
      {onRemover && (
        <button type="button" onClick={onRemover} className="-mr-0.5 text-slate-400 hover:text-red-500" aria-label={`Tirar ${nome}`}>
          ×
        </button>
      )}
    </span>
  )
}

// Torna um elemento clicável acessível pelo teclado (Tab + Enter/Espaço)
// semPapel: para linhas que têm outros botões dentro (evita "botão dentro de botão")
export const clicavel = (acao, { semPapel = false } = {}) => ({
  ...(semPapel ? {} : { role: 'button' }),
  tabIndex: 0,
  onClick: acao,
  onKeyDown: (e) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      acao(e)
    }
  },
})
