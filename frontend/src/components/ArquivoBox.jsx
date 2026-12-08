import { useEffect, useState } from 'react'
import { MAX_MB, nomeArquivo, tamanho, tipoArquivo } from '../lib/arquivos'
import { inputCls } from './ui'

// Prévia de imagem/vídeo/arquivo (sem precisar abrir)
export function Previa({ src, tipo, nome, className = '' }) {
  if (tipo === 'imagem') return <img src={src} alt="" className={`h-full w-full object-cover ${className}`} />
  if (tipo === 'video')
    return (
      <video
        src={src.startsWith('data:') || src.startsWith('blob:') ? src : `${src}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        className={`h-full w-full bg-black object-contain ${className}`}
      />
    )
  return (
    <div className={`flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-100 p-3 text-center ${className}`}>
      <span className="text-3xl">📄</span>
      <span className="line-clamp-2 break-all text-xs text-slate-600">{nome}</span>
    </div>
  )
}

// Caixa de envio de arquivo: toque para escolher ou arraste, com prévia e link do Drive opcional
// Miniatura de um arquivo extra (já enviado: src; ainda no aparelho: file)
function Mini({ file, src, nome, onTirar, rotulo }) {
  const [blob, setBlob] = useState('')
  useEffect(() => {
    if (!file) return setBlob('')
    const u = URL.createObjectURL(file)
    setBlob(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  const url = blob || src
  const tipo = tipoArquivo(file || nome || src)
  const n = file ? nomeArquivo(file) : nome || nomeArquivo(src)
  const grande = file && file.size > MAX_MB * 1024 * 1024
  const conteudo =
    tipo === 'imagem' ? (
      <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
    ) : tipo === 'video' ? (
      <video src={url.startsWith('blob:') || url.startsWith('data:') ? url : `${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full bg-black object-cover" />
    ) : (
      <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-slate-100 p-1 text-center">
        <span className="text-xl">📄</span>
        <span className="line-clamp-2 break-all text-xs text-slate-600">{n}</span>
      </span>
    )
  return (
    <li className={`relative aspect-square overflow-hidden rounded-lg border ${grande ? 'border-red-500' : 'border-slate-200'} bg-slate-50`} title={n}>
      {src && !file ? (
        <a href={src} target="_blank" rel="noreferrer" className="block h-full w-full alvo-livre" aria-label={`Abrir ${n}`}>
          {conteudo}
        </a>
      ) : (
        conteudo
      )}
      {file && <span className="absolute bottom-0 left-0 right-0 bg-black/60 px-1 text-center text-xs text-white">{grande ? `+${MAX_MB} MB` : rotulo}</span>}
      <button
        type="button"
        onClick={onTirar}
        aria-label={`Tirar ${n}`}
        className="alvo-livre absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-sm font-bold text-white hover:bg-red-600"
      >
        ×
      </button>
    </li>
  )
}

export function ArquivoBox({ titulo, dica, icone, aceita, arquivo, atualUrl, removido, onEscolher, onRemover, link, onLink, extras = [], novos = [], onTirarExtra, onTirarNovo, cor = 'turbo' }) {
  const [arrastando, setArrastando] = useState(false)
  const [blob, setBlob] = useState('')
  useEffect(() => {
    if (!arquivo) return setBlob('')
    const u = URL.createObjectURL(arquivo)
    setBlob(u)
    return () => URL.revokeObjectURL(u)
  }, [arquivo])

  const src = blob || (!removido ? atualUrl : '')
  const tipo = arquivo ? tipoArquivo(arquivo) : tipoArquivo(atualUrl)
  const nome = arquivo ? nomeArquivo(arquivo) : nomeArquivo(atualUrl)
  const grande = arquivo && arquivo.size > MAX_MB * 1024 * 1024

  // aceita vários de uma vez: a caixa decide o que vira o principal e o que vira extra
  const escolher = (lista) => {
    const fs = [...(lista || [])].filter((f) => f?.size)
    if (fs.length) onEscolher(fs)
  }
  const total = (src ? 1 : 0) + extras.length + novos.length

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-lg">{icone}</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">{titulo}</p>
          <p className="text-xs text-slate-500">{dica}</p>
        </div>
      </div>

      {src ? (
        <div className="space-y-2">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:aspect-square">
            <Previa src={src} tipo={tipo} nome={nome} />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="min-w-0 truncate text-slate-500" title={nome}>
              {nome}
              {arquivo && ` · ${tamanho(arquivo.size)}`}
            </span>
            <div className="flex shrink-0 gap-3">
              {!arquivo && atualUrl && (
                <a href={atualUrl} target="_blank" rel="noreferrer" className="font-medium text-sky-700 hover:underline">
                  Baixar
                </a>
              )}
              <label className="cursor-pointer font-medium text-slate-700 hover:underline">
                Trocar
                <input type="file" accept={aceita} className="hidden" onChange={(e) => onEscolher([e.target.files?.[0]].filter(Boolean), true)} />
              </label>
              <button type="button" onClick={onRemover} className="font-medium text-red-600 hover:underline">
                Remover
              </button>
            </div>
          </div>
          {grande && <p className="text-xs text-red-600">Arquivo com mais de {MAX_MB} MB: use o link do Drive.</p>}
        </div>
      ) : (
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setArrastando(true)
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault()
            setArrastando(false)
            escolher(e.dataTransfer.files)
          }}
          className={`flex aspect-video cursor-pointer flex-col sm:aspect-square items-center justify-center gap-1 rounded-lg border-2 border-dashed p-3 text-center transition ${
            arrastando ? 'border-sky-600 bg-sky-50' : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100'
          }`}
        >
          <span className="text-3xl">⬆️</span>
          <span className="text-sm font-semibold text-slate-700">Enviar arquivos</span>
          <span className="text-xs text-slate-500">Toque para escolher (pode ser vários) ou arraste aqui</span>
          <span className="text-xs text-slate-500">até {MAX_MB} MB cada</span>
          <input type="file" multiple accept={aceita} className="hidden" onChange={(e) => { escolher(e.target.files); e.target.value = '' }} />
        </label>
      )}

      {(extras.length > 0 || novos.length > 0) && (
        <ul className="mt-2 grid grid-cols-3 gap-2" aria-label={`Outros arquivos de ${titulo}`}>
          {extras.map((x) => (
            <Mini key={x.id} src={x.url} nome={x.nome} onTirar={() => onTirarExtra?.(x.id)} />
          ))}
          {novos.map((f, i) => (
            <Mini key={`${f.name}-${f.size}-${i}`} file={f} rotulo="novo" onTirar={() => onTirarNovo?.(i)} />
          ))}
        </ul>
      )}
      {src && (
        <label className="mt-2 flex cursor-pointer items-center justify-center gap-1 rounded-lg text-center border border-dashed border-slate-300 py-2 text-sm font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50">
          ＋ Adicionar mais{total > 1 ? ` (${total})` : ''}
          <input type="file" multiple accept={aceita} className="hidden" onChange={(e) => { escolher(e.target.files); e.target.value = '' }} />
        </label>
      )}

      {onLink && (
        <div className="mt-2 flex gap-2">
          <input className={`${inputCls} text-xs`} value={link} onChange={(e) => onLink(e.target.value)} placeholder="ou cole o link do Drive" />
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="flex shrink-0 items-center rounded-lg bg-slate-100 px-2 text-xs font-medium text-slate-700 hover:bg-slate-200">
              Abrir ↗
            </a>
          )}
        </div>
      )}
    </div>
  )
}
