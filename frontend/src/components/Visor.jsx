// Prévia em tela cheia (estilo WhatsApp): passa para o lado, arrasta para baixo para fechar, mostra o que tem no ZIP
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ehZip, iconeArquivo, tamanho } from '../lib/arquivos'
import { useVoltar } from '../lib/gestos'
import { listarZip } from '../lib/zip'

// Miniatura de um arquivo: capa pronta → o próprio arquivo → quadro com o nome (nunca um espaço quebrado)
export function Miniatura({ midia, className = '', ajuste = 'object-cover' }) {
  const { capa, url, tipo, nome } = midia
  const [falhou, setFalhou] = useState({})
  useEffect(() => setFalhou({}), [capa, url])
  const cls = `h-full w-full ${ajuste} ${className}`
  if (capa && !falhou.capa) return <img src={capa} alt="" loading="lazy" draggable={false} className={cls} onError={() => setFalhou((f) => ({ ...f, capa: true }))} />
  if (url && tipo === 'imagem' && !falhou.url) return <img src={url} alt="" loading="lazy" draggable={false} className={cls} onError={() => setFalhou((f) => ({ ...f, url: true }))} />
  if (url && tipo === 'video' && !falhou.url)
    return (
      <video
        src={/^(data|blob):/.test(url) ? url : `${url}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        className={`pointer-events-none bg-black ${cls}`}
        onLoadedMetadata={(e) => !e.currentTarget.videoWidth && setFalhou((f) => ({ ...f, url: true }))}
        onError={() => setFalhou((f) => ({ ...f, url: true }))}
      />
    )
  return (
    <span className={`flex h-full w-full flex-col items-center justify-center gap-0.5 bg-slate-100 p-1 text-center ${className}`}>
      <span className="text-2xl" aria-hidden="true">{iconeArquivo(nome)}</span>
      <span className="line-clamp-2 break-all text-xs text-slate-600">{nome}</span>
    </span>
  )
}

function ConteudoZip({ fonte }) {
  const [itens, setItens] = useState(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    listarZip(fonte).then((l) => vivo && setItens(l), (e) => vivo && setErro(e?.message || 'Não deu para ler o ZIP.'))
    return () => {
      vivo = false
    }
  }, [fonte])
  if (erro) return <p className="text-sm text-slate-300">{erro} Baixe para abrir.</p>
  if (!itens) return <p className="text-sm text-slate-300">Lendo o que tem dentro…</p>
  return (
    <div className="w-full max-w-md">
      <p className="mb-2 text-sm font-semibold text-white">{itens.length === 1 ? '1 arquivo dentro' : `${itens.length} arquivos dentro`}</p>
      <ul className="max-h-[45dvh] divide-y divide-white/10 overflow-y-auto rounded-xl bg-white/10 text-left" tabIndex={0} aria-label="Arquivos dentro do ZIP">
        {itens.slice(0, 300).map((x, i) => (
          <li key={i} className="flex items-center gap-2 px-3 py-2 text-sm text-white">
            <span aria-hidden="true">{iconeArquivo(x.nome)}</span>
            <span className="min-w-0 flex-1 break-all">{x.nome}</span>
            <span className="shrink-0 text-xs text-slate-300">{tamanho(x.tamanho)}</span>
          </li>
        ))}
        {itens.length > 300 && <li className="px-3 py-2 text-xs text-slate-300">e mais {itens.length - 300}…</li>}
      </ul>
    </div>
  )
}

function Item({ m }) {
  const [falhou, setFalhou] = useState(false)
  if (m.tipo === 'imagem' && !falhou) return <img src={m.url} alt={m.nome} className="max-h-full max-w-full object-contain" onError={() => setFalhou(true)} />
  if (m.tipo === 'video' && !falhou)
    return (
      <video
        src={m.url}
        poster={m.capa || undefined}
        controls
        autoPlay
        playsInline
        className="max-h-full max-w-full bg-black"
        onLoadedMetadata={(e) => !e.currentTarget.videoWidth && setFalhou(true)}
        onError={() => setFalhou(true)}
      />
    )
  return (
    <div className="flex w-full flex-col items-center gap-3 px-6 text-center">
      {m.capa ? <img src={m.capa} alt="" className="max-h-[50dvh] rounded-lg object-contain" /> : <span className="text-6xl" aria-hidden="true">{iconeArquivo(m.nome)}</span>}
      <p className="max-w-md break-all font-semibold text-white">{m.nome}</p>
      {falhou && <p className="max-w-sm text-sm text-slate-300">Este navegador não abre este formato. O arquivo está certo: baixe para ver.</p>}
      {ehZip(m.nome) && <ConteudoZip fonte={m.file || m.url} />}
    </div>
  )
}

export function Visor({ itens, inicio = 0, onFechar }) {
  const [i, setI] = useState(inicio)
  const n = itens.length
  const m = itens[Math.min(i, n - 1)]
  const ir = (d) => setI((x) => Math.max(0, Math.min(n - 1, x + d)))
  useVoltar(true, onFechar)
  const acoes = useRef({})
  acoes.current = { ir, onFechar }
  const fecharRef = useRef(null)
  useEffect(() => {
    const antes = document.activeElement
    fecharRef.current?.focus()
    // na captura: o Esc fecha só a prévia, não a ficha que está atrás
    const tecla = (e) => {
      if (!['Escape', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') acoes.current.onFechar()
      else if (e.target.tagName !== 'VIDEO') acoes.current.ir(e.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', tecla, true)
    return () => {
      window.removeEventListener('keydown', tecla, true)
      antes?.focus?.({ preventScroll: true })
    }
  }, [])
  const toque = useRef(null)
  if (!m) return null
  const seta = 'absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-2xl text-white hover:bg-black/80'
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Prévia: ${m.nome}`}
      className="tema-fixo fundo-entrar fixed inset-0 z-[80] flex flex-col bg-ink-950 text-white"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-3 px-4 py-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{m.nome}</p>
          <p className="text-xs text-slate-300">
            {[m.caixa, n > 1 && `${Math.min(i, n - 1) + 1} de ${n}`, m.tamanho && tamanho(m.tamanho), m.file && 'ainda não enviado'].filter(Boolean).join(' · ')}
          </p>
        </div>
        {!m.file && (
          <a href={m.url} download={m.nome} className="flex h-10 items-center rounded-lg bg-white/15 px-3 text-sm font-medium hover:bg-white/25">
            ⬇ Baixar
          </a>
        )}
        <button ref={fecharRef} type="button" onClick={onFechar} aria-label="Fechar prévia" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg hover:bg-white/25">
          ✕
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onTouchStart={(e) => {
          // no vídeo o dedo é da barra de tempo; na lista do ZIP, da rolagem
          toque.current = e.touches.length === 1 && !e.target.closest('video, ul') ? [e.touches[0].clientX, e.touches[0].clientY] : null
        }}
        onTouchEnd={(e) => {
          if (!toque.current) return
          const dx = e.changedTouches[0].clientX - toque.current[0]
          const dy = e.changedTouches[0].clientY - toque.current[1]
          toque.current = null
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) ir(dx > 0 ? -1 : 1)
          else if (dy > 90) onFechar()
        }}
      >
        <Item key={m.chave} m={m} />
        {i > 0 && <button type="button" onClick={() => ir(-1)} aria-label="Anterior" className={`${seta} left-2`}>‹</button>}
        {i < n - 1 && <button type="button" onClick={() => ir(1)} aria-label="Próximo" className={`${seta} right-2`}>›</button>}
      </div>
    </div>,
    document.body,
  )
}
