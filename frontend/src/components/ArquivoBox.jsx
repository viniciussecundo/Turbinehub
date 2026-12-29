import { useEffect, useState } from 'react'
import { ACEITA, MAX_MB, tamanho, tipoArquivo } from '../lib/arquivos'
import { dataCurta } from '../lib/constants'
import { inputCls } from './ui'
import { Miniatura, Visor } from './Visor'

// Endereço temporário de um arquivo que ainda está no aparelho
function useBlob(file) {
  const [blob, setBlob] = useState('')
  useEffect(() => {
    if (!file) return setBlob('')
    const u = URL.createObjectURL(file)
    setBlob(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return blob
}

const Play = ({ pequeno }) => (
  <span aria-hidden="true" className={`pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white ${pequeno ? 'h-8 w-8 text-sm' : 'h-12 w-12 text-xl'}`}>
    ▶
  </span>
)

// Miniatura de um arquivo extra (já enviado ou ainda no aparelho)
function Mini({ midia, onVer, onTirar }) {
  const blob = useBlob(midia.file)
  const m = midia.file ? { ...midia, url: blob } : midia
  const grande = midia.file && midia.file.size > MAX_MB * 1024 * 1024
  return (
    <li className={`relative aspect-square overflow-hidden rounded-lg border ${grande ? 'border-red-500' : 'border-slate-200'} bg-slate-50`} title={m.nome}>
      <button type="button" onClick={onVer} className="alvo-livre block h-full w-full" aria-label={`Ver ${m.nome}`}>
        <Miniatura midia={m} />
        {m.tipo === 'video' && <Play pequeno />}
      </button>
      {midia.file && <span className="pointer-events-none absolute bottom-0 left-0 right-0 bg-black/70 px-1 text-center text-xs text-white">{grande ? `+${MAX_MB} MB` : 'novo'}</span>}
      <button
        type="button"
        onClick={onTirar}
        aria-label={`Tirar ${m.nome}`}
        className="alvo-livre absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-sm font-bold text-white hover:bg-red-600"
      >
        ×
      </button>
    </li>
  )
}

const midiaLocal = (file, chave, caixa) => ({ chave, caixa, file, nome: file.name, tipo: tipoArquivo(file), tamanho: file.size })

// O visor recebe endereços temporários só enquanto está aberto
function VisorDaCaixa({ itens, inicio, onFechar }) {
  const [prontos, setProntos] = useState(null)
  useEffect(() => {
    const feitos = itens.map((m) => (m.file ? { ...m, url: URL.createObjectURL(m.file) } : m))
    setProntos(feitos)
    return () => feitos.forEach((m) => m.file && URL.revokeObjectURL(m.url))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- a lista é a de quando abriu
  return prontos && <Visor itens={prontos} inicio={inicio} onFechar={onFechar} />
}

// Caixa de envio de arquivo: toque para escolher ou arraste, com prévia (tocar abre em tela cheia) e link do Drive opcional
// atual = arquivo principal já enviado; extras = arquivos a mais já enviados (ver lib/midias.js); novos = Files ainda no aparelho
export function ArquivoBox({ titulo, dica, icone, arquivo, atual: enviado, onEscolher, onRemover, link, onLink, extras: todosExtras = [], novos = [], onTirarExtra, onTirarNovo }) {
  // o que a limpeza automática já tirou vira só um aviso com a capa
  const removidos = [enviado, ...todosExtras].filter((m) => m?.removido)
  const atual = enviado?.removido ? null : enviado
  const extras = todosExtras.filter((m) => !m.removido)
  const [arrastando, setArrastando] = useState(false)
  const [vendo, setVendo] = useState(null)
  const blob = useBlob(arquivo)
  const principal = arquivo ? { ...midiaLocal(arquivo, 'novo-principal', titulo), url: blob } : atual
  const itens = [...(principal ? [principal] : []), ...extras, ...novos.map((f, i) => midiaLocal(f, `novo-${i}`, titulo))]
  const nome = principal?.nome || ''
  const grande = arquivo && arquivo.size > MAX_MB * 1024 * 1024

  // aceita vários de uma vez: a caixa decide o que vira o principal e o que vira extra
  const escolher = (lista) => {
    const fs = [...(lista || [])].filter((f) => f?.size)
    if (fs.length) onEscolher(fs)
  }
  const total = itens.length

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-lg">{icone}</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">{titulo}</p>
          <p className="text-xs text-slate-500">{dica}</p>
        </div>
      </div>

      {principal ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setVendo(0)}
            aria-label={`Ver ${nome} em tela cheia`}
            className="relative block aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:aspect-square"
          >
            <Miniatura midia={principal} ajuste="object-contain" />
            {principal.tipo === 'video' && <Play />}
            {arquivo && <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/70 px-1.5 text-xs text-white">novo</span>}
          </button>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="min-w-0 truncate text-slate-500" title={nome}>
              {nome}
              {arquivo && ` · ${tamanho(arquivo.size)}`}
            </span>
            <div className="flex shrink-0 gap-3">
              {!arquivo && (
                <a href={principal.url} download={nome} className="font-medium text-sky-700 hover:underline">
                  Baixar
                </a>
              )}
              <label className="cursor-pointer font-medium text-slate-700 hover:underline">
                Trocar
                <input type="file" accept={ACEITA} className="hidden" onChange={(e) => onEscolher([e.target.files?.[0]].filter(Boolean), true)} />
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
          <input type="file" multiple accept={ACEITA} className="hidden" onChange={(e) => { escolher(e.target.files); e.target.value = '' }} />
        </label>
      )}

      {(extras.length > 0 || novos.length > 0) && (
        <ul className="mt-2 grid grid-cols-3 gap-2" aria-label={`Outros arquivos de ${titulo}`}>
          {itens.slice(principal ? 1 : 0).map((m, i) => (
            <Mini
              key={m.file ? `${m.nome}-${m.tamanho}-${i}` : m.chave}
              midia={m}
              onVer={() => setVendo(i + (principal ? 1 : 0))}
              onTirar={() => (m.file ? onTirarNovo?.(i - extras.length) : onTirarExtra?.(m.chave))}
            />
          ))}
        </ul>
      )}
      {principal && (
        <label className="mt-2 flex cursor-pointer items-center justify-center gap-1 rounded-lg text-center border border-dashed border-slate-300 py-2 text-sm font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50">
          ＋ Adicionar mais{total > 1 ? ` (${total})` : ''}
          <input type="file" multiple accept={ACEITA} className="hidden" onChange={(e) => { escolher(e.target.files); e.target.value = '' }} />
        </label>
      )}

      {removidos.length > 0 && (
        <ul className="mt-2 space-y-2" aria-label={`Arquivos removidos de ${titulo}`}>
          {removidos.map((m) => (
            <li key={m.chave} className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
              {m.capa && <span className="h-12 w-12 shrink-0 overflow-hidden rounded"><Miniatura midia={m} /></span>}
              <span className="min-w-0 break-words">
                🗑️ <b className="break-all">{m.nome}</b>{m.tamanho ? ` (${tamanho(m.tamanho)})` : ''} foi removido em {dataCurta(m.removido)} para liberar espaço.
              </span>
            </li>
          ))}
        </ul>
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
      {vendo !== null && <VisorDaCaixa itens={itens} inicio={vendo} onFechar={() => setVendo(null)} />}
    </div>
  )
}
