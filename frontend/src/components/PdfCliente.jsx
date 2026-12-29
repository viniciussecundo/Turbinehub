// 📄 PDF para o cliente (ideias: relatório com a marca da agência do mLabs/Etus; enviar direto pela folha "Compartilhar" do celular)
import { useEffect, useMemo, useState } from 'react'
import { tamanho } from '../lib/arquivos'
import { dataCurta, linkWhats, statusNome } from '../lib/constants'
import { TIPOS_PDF, gerarPdf, nomeArquivoPdf, nomePeriodo, postsDoPdf } from '../lib/pdfCliente'
import { intervalo } from '../lib/periodo'
import { Campo, Modal, inputCls } from './ui'

const PERIODOS = [['semana', 'Esta semana'], ['prox7', 'Próximos 7 dias'], ['mes', 'Este mês'], ['proxmes', 'Próximo mês'], ['mespassado', 'Mês passado'], ['personalizado', 'Escolher datas']]
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function datas(periodo, de, ate) {
  if (periodo !== 'mespassado') return intervalo(periodo, de, ate)
  const h = new Date()
  return [iso(new Date(h.getFullYear(), h.getMonth() - 1, 1)), iso(new Date(h.getFullYear(), h.getMonth(), 0))]
}
// no fim do mês o planejamento costuma ser o do próximo; no começo, o relatório é do mês que passou
const periodoPadrao = (tipo) => {
  const dia = new Date().getDate()
  return tipo === 'publicados' ? (dia <= 10 ? 'mespassado' : 'mes') : dia >= 20 ? 'proxmes' : 'mes'
}

const chip = (ativo) => `rounded-full border px-3 py-1.5 text-sm font-medium ${ativo ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`

function Opcao({ marcado, onMudar, children, dica }) {
  return (
    <label className="flex items-start gap-3 text-sm text-slate-700">
      <input type="checkbox" checked={marcado} onChange={(e) => onMudar(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
      <span>
        {children}
        {dica && <span className="block text-xs text-slate-500">{dica}</span>}
      </span>
    </label>
  )
}

export function PdfCliente({ pedido, clientes, conteudos, onClose, notificar, onEnviado }) {
  const [cliente, setCliente] = useState('')
  const [tipo, setTipo] = useState('planejamento')
  const [periodo, setPeriodo] = useState('mes')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [fora, setFora] = useState([]) // posts desmarcados
  const [legendas, setLegendas] = useState(true)
  const [artes, setArtes] = useState(true)
  const [recado, setRecado] = useState('')
  const [andamento, setAndamento] = useState('')
  const [erro, setErro] = useState('')
  const [pronto, setPronto] = useState(null) // {file, url, paginas, assinatura}

  useEffect(() => {
    if (!pedido) return
    setCliente(pedido.cliente || '')
    setTipo('planejamento')
    setPeriodo(periodoPadrao('planejamento'))
    setFora([])
    setRecado('')
    setErro('')
    setPronto(null)
  }, [pedido])
  useEffect(() => () => pronto && URL.revokeObjectURL(pronto.url), [pronto])

  const [ini, fim] = datas(periodo, de, ate)
  const datasOk = Boolean(ini && fim && ini <= fim)
  const posts = useMemo(() => (cliente && datasOk ? postsDoPdf(conteudos, { cliente, tipo, de: ini, ate: fim }) : []), [conteudos, cliente, tipo, ini, fim, datasOk])
  const vao = posts.filter((c) => !fora.includes(c.id))
  const dono = clientes.find((c) => c.id === cliente)
  // mudou qualquer coisa: o PDF pronto não vale mais
  const assinatura = JSON.stringify([cliente, tipo, ini, fim, legendas, artes, recado, vao.map((c) => [c.id, c.updated])])
  const pdf = pronto?.assinatura === assinatura ? pronto : null
  const podeEnviar = Boolean(pdf && navigator.canShare?.({ files: [pdf.file] }))
  const texto = dono && datasOk ? `Olá! Segue ${tipo === 'publicados' ? 'o relatório dos conteúdos publicados' : 'o planejamento de conteúdo'} de ${dono.empresa} (${nomePeriodo(ini, fim)}).` : ''

  async function gerar(e) {
    e.preventDefault()
    if (!dono) return setErro('Escolha o cliente.')
    if (!datasOk) return setErro('Confira as datas do período.')
    if (!vao.length) return setErro('Marque pelo menos um post.')
    setErro('')
    setAndamento('Preparando…')
    try {
      const { blob, paginas } = await gerarPdf({ tipo, cliente: dono, posts: vao, de: ini, ate: fim, recado, legendas, artes, onProgresso: setAndamento })
      const file = new File([blob], nomeArquivoPdf(tipo, dono.empresa, ini, fim), { type: 'application/pdf' })
      setPronto({ file, url: URL.createObjectURL(file), paginas, assinatura })
    } catch (err) {
      console.error(err)
      setErro('Não deu para montar o PDF. Recarregue a página e tente de novo.')
    } finally {
      setAndamento('')
    }
  }
  const registrar = () => onEnviado(dono, tipo)
  async function enviar() {
    try {
      await navigator.share({ files: [pdf.file], title: pdf.file.name, text: texto })
      registrar()
    } catch (err) {
      if (err?.name !== 'AbortError') notificar('Não deu para abrir o compartilhar. Use Baixar.')
    }
  }

  const ordem = [...clientes].filter((c) => (c.status || 'Ativo') === 'Ativo' || c.id === cliente).sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR'))
  const whats = linkWhats(dono?.whatsapp)

  return (
    <Modal aberto={Boolean(pedido)} onClose={() => !andamento && onClose()} titulo="PDF para o cliente" largura="max-w-xl">
      <form onSubmit={gerar} className="space-y-4 p-5">
        <fieldset disabled={Boolean(andamento)} className="min-w-0 space-y-4">
          <Campo label="Cliente">
            <select className={inputCls} value={cliente} onChange={(e) => { setCliente(e.target.value); setFora([]) }}>
              <option value="">Escolha…</option>
              {ordem.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
            </select>
          </Campo>
          <div className="flex flex-wrap gap-2" role="group" aria-label="O que mostrar">
            {[['planejamento', '📅 Planejamento'], ['publicados', '✅ O que foi publicado']].map(([id, nome]) => (
              <button key={id} type="button" aria-pressed={tipo === id} className={chip(tipo === id)} onClick={() => { setTipo(id); setPeriodo(periodoPadrao(id)); setFora([]) }}>{nome}</button>
            ))}
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-800">Período</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
              {PERIODOS.map(([id, nome]) => (
                <button key={id} type="button" aria-pressed={periodo === id} className={chip(periodo === id)} onClick={() => { if (id === 'personalizado' && datasOk) { setDe(ini); setAte(fim) } setPeriodo(id) }}>{nome}</button>
              ))}
            </div>
            {periodo === 'personalizado' && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Campo label="De"><input type="date" className={inputCls} value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
                <Campo label="Até"><input type="date" className={inputCls} value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
              </div>
            )}
          </div>

          {dono && datasOk && (
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">{posts.length ? `Posts no PDF: ${vao.length} de ${posts.length}` : TIPOS_PDF[tipo].vazio}</p>
              {posts.length > 0 && (
                <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200" tabIndex={0} aria-label="Posts no PDF">
                  {posts.map((c) => (
                    <li key={c.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                        <input type="checkbox" className="h-5 w-5 shrink-0" checked={!fora.includes(c.id)} onChange={(e) => setFora((l) => (e.target.checked ? l.filter((x) => x !== c.id) : [...l, c.id]))} />
                        <span className="w-12 shrink-0 tabular-nums text-slate-500">{dataCurta(c.data_publicacao).slice(0, 5)}</span>
                        <span className="min-w-0 flex-1 truncate text-slate-900">{c.titulo}</span>
                        <span className="shrink-0 text-xs text-slate-500">{statusNome(c.status)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <Opcao marcado={artes} onMudar={setArtes} dica="Arte final ou resultado, mesmo se ainda não foi aprovado. O material bruto nunca vai.">Mostrar as artes</Opcao>
          <Opcao marcado={legendas} onMudar={setLegendas}>Mostrar as legendas</Opcao>
          <Campo label="Recado para o cliente (opcional)">
            <textarea className={`${inputCls} min-h-20`} maxLength={1000} value={recado} onChange={(e) => setRecado(e.target.value)} placeholder="Ex.: Neste mês o foco é o hortifruti e o Dia das Mães." />
          </Campo>
        </fieldset>
        <p className="text-xs text-slate-500">O cliente não vê equipe, prazos internos, comentários nem verba.</p>
        {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}

        {pdf ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3" role="status">
            <p className="text-sm text-slate-700"><b className="break-words text-slate-900">{pdf.file.name}</b><br />{pdf.paginas} {pdf.paginas === 1 ? 'página' : 'páginas'} · {tamanho(pdf.file.size)}</p>
            <div className="flex flex-wrap gap-2">
              {podeEnviar && <button type="button" onClick={enviar} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700">Enviar para o cliente</button>}
              <a href={pdf.url} download={pdf.file.name} onClick={registrar} className={`flex items-center rounded-lg px-4 py-2 text-sm font-semibold ${podeEnviar ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100' : 'bg-turbo-600 text-white hover:bg-turbo-700'}`}>Baixar</a>
              <a href={pdf.url} target="_blank" rel="noreferrer" className="flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Ver</a>
              {!podeEnviar && whats && <a href={`${whats}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Abrir WhatsApp</a>}
            </div>
            <p className="text-xs text-slate-500">{podeEnviar ? 'Enviar abre o compartilhar do aparelho: escolha o WhatsApp e o contato.' : 'Baixe o PDF e anexe na conversa com o cliente.'}</p>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={Boolean(andamento)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-60">Cancelar</button>
            <button disabled={Boolean(andamento)} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-60">{andamento || 'Gerar PDF'}</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
