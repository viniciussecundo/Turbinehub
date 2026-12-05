import { Component, useEffect } from 'react'
import { corTexto, iniciais } from '../lib/constants'
import { api } from '../lib/api'
import { useVoltar } from '../lib/gestos'

// Foco automático só no computador: no celular ele abre o teclado e cobre metade da tela
export const focoAuto = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

export function Avatar({ usuario, size = 'sm' }) {
  const s = (size === 'xs' ? 'h-4 w-4 text-[7px] ring-1' : size === 'sm' ? 'h-6 w-6 text-[10px] ring-2' : 'h-8 w-8 text-xs ring-2')
  const foto = usuario?.foto && api.fotoUrl(usuario)
  if (foto)
    return (
      <img
        src={foto}
        alt={usuario.nome}
        title={usuario?.nome}
        loading="lazy"
        className={`${s} inline-block shrink-0 rounded-full object-cover ring-white`}
        style={{ background: usuario.cor }}
      />
    )
  return (
    <span
      title={usuario?.nome}
      className={`${s} inline-flex shrink-0 items-center justify-center rounded-full bg-ink-800 font-semibold text-white ring-white`}
      style={usuario?.cor ? { background: usuario.cor, color: corTexto(usuario.cor) } : undefined}
    >
      {iniciais(usuario?.nome)}
    </span>
  )
}

// Pilha de fotos de quem está envolvido (uma por cima da outra), com "+N" quando passa do máximo
export function PilhaAvatares({ usuarios = [], max = 4, size = 'sm' }) {
  const lista = usuarios.filter(Boolean)
  if (!lista.length) return null
  const extra = lista.length - max
  const nomes = lista.map((u) => u.nome).join(', ')
  return (
    <span className={`flex shrink-0 items-center ${size === 'xs' ? '-space-x-1' : '-space-x-1.5'}`} role="img" aria-label={`Envolvidos: ${nomes}`} title={nomes}>
      {lista.slice(0, extra > 0 ? max - 1 : max).map((u) => (
        <Avatar key={u.id} usuario={u} size={size} />
      ))}
      {extra > 0 && (
        <span
          className={`${size === 'xs' ? 'h-4 w-4 text-[7px] ring-1' : 'h-6 w-6 text-[10px] ring-2'} inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-700 ring-white`}
        >
          +{extra + 1}
        </span>
      )}
    </span>
  )
}

// cheia: no celular ocupa a tela inteira (ficha do post), no computador continua janela
export function Modal({ aberto, onClose, titulo, children, largura = 'max-w-2xl', cheia = false }) {
  useVoltar(aberto, onClose) // voltar do celular fecha a janela
  useEffect(() => {
    if (!aberto) return
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto, onClose])
  if (!aberto) return null
  return (
    <div className={`fixed inset-0 z-50 flex items-end justify-center bg-ink-950/50 sm:items-center sm:p-4 ${cheia ? 'max-md:p-0' : ''}`} onMouseDown={onClose}>
      <div
        className={`flex max-h-[94dvh] w-full ${largura} flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${cheia ? 'max-md:h-dvh max-md:max-h-dvh max-md:rounded-none' : ''}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3" style={cheia ? { paddingTop: 'max(0.75rem, env(safe-area-inset-top))' } : undefined}>
          <h2 className="text-lg font-bold tracking-tight">{titulo}</h2>
          <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Fechar">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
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

// Se algo quebrar dentro de uma janela, mostra um aviso com "Fechar" em vez da tela preta
export class ProtegeErro extends Component {
  state = { erro: null }
  static getDerivedStateFromError(erro) {
    return { erro }
  }
  componentDidCatch(erro) {
    console.error('Erro na tela:', erro)
  }
  render() {
    if (!this.state.erro) return this.props.children
    return (
      <div role="alertdialog" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
        <div className="max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl">
          <p className="text-lg font-semibold text-slate-900">Ops, essa tela deu um erro</p>
          <p className="mt-1 text-sm text-slate-600">Seus dados estão salvos. Feche e tente abrir de novo; se repetir, mande um print para o suporte.</p>
          <button
            onClick={() => {
              this.setState({ erro: null })
              this.props.onFechar?.()
            }}
            className="mt-4 rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700"
          >
            Fechar
          </button>
        </div>
      </div>
    )
  }
}
