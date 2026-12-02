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
export function ArquivoBox({ titulo, dica, icone, aceita, arquivo, atualUrl, removido, onEscolher, onRemover, link, onLink, cor = 'turbo' }) {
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

  const escolher = (f) => f && onEscolher(f)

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
                <a href={atualUrl} target="_blank" rel="noreferrer" className="font-medium text-turbo-600 hover:underline">
                  Baixar
                </a>
              )}
              <label className="cursor-pointer font-medium text-slate-700 hover:underline">
                Trocar
                <input type="file" accept={aceita} className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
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
            escolher(e.dataTransfer.files?.[0])
          }}
          className={`flex aspect-video cursor-pointer flex-col sm:aspect-square items-center justify-center gap-1 rounded-lg border-2 border-dashed p-3 text-center transition ${
            arrastando ? 'border-turbo-500 bg-turbo-50' : 'border-slate-300 bg-slate-50 hover:border-turbo-400 hover:bg-turbo-50/50'
          }`}
        >
          <span className="text-3xl">⬆️</span>
          <span className="text-sm font-semibold text-slate-700">Enviar arquivo</span>
          <span className="text-xs text-slate-500">Toque para escolher ou arraste aqui</span>
          <span className="text-[11px] text-slate-400">até {MAX_MB} MB</span>
          <input type="file" accept={aceita} className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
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
