// ⧉ Duplicar uma demanda: mesma demanda, outro(s) cliente(s) (ideia do "Duplicar" do Trello e do Notion)
import { useEffect, useState } from 'react'
import { midiasDoPost } from '../lib/midias'
import { Modal } from './ui'

export function DuplicarModal({ pedido, clientes, onDuplicar, onClose, onPronto }) {
  const [marcados, setMarcados] = useState([])
  const [arquivos, setArquivos] = useState(true)
  const [andamento, setAndamento] = useState('')
  const [erro, setErro] = useState('')
  const c = pedido?.conteudo
  useEffect(() => {
    if (!pedido) return
    setMarcados([])
    setArquivos(true)
    setErro('')
  }, [pedido])

  const outros = clientes.filter((x) => x.id !== c?.cliente && (x.status || 'Ativo') === 'Ativo').sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR'))
  const n = midiasDoPost(c).filter((m) => !m.removido).length
  const nomeDe = (id) => clientes.find((x) => x.id === id)?.empresa
  const fechar = () => !andamento && onClose()

  async function duplicar(e) {
    e.preventDefault()
    if (!marcados.length) return setErro('Escolha pelo menos um cliente.')
    setErro('')
    const feitos = []
    try {
      for (const id of marcados) {
        setAndamento(marcados.length > 1 ? `Duplicando ${feitos.length + 1} de ${marcados.length}…` : 'Duplicando…')
        await onDuplicar(c, id, arquivos && n > 0)
        feitos.push(id)
      }
      onPronto(feitos.length === 1 ? `Duplicado para ${nomeDe(feitos[0])}` : `Duplicado para ${feitos.length} clientes`)
      onClose()
    } catch (err) {
      // o que já foi copiado sai da lista: tentar de novo não faz cópia em dobro
      setMarcados((l) => l.filter((x) => !feitos.includes(x)))
      setErro(`${feitos.length ? `Já duplicado para ${feitos.map(nomeDe).join(', ')}. Faltou o resto: ` : ''}${err?.message || 'não deu para duplicar agora.'}`)
    } finally {
      setAndamento('')
    }
  }

  return (
    <Modal aberto={Boolean(pedido)} onClose={fechar} titulo="Duplicar para outro cliente" largura="max-w-lg">
      <form onSubmit={duplicar} className="space-y-4 p-5">
        <p className="text-sm text-slate-600">
          <b className="text-slate-900">{c?.titulo}</b> vai igual, só muda o cliente. A cópia começa em <b>Ideia</b>, com as etapas por fazer. Datas que já passaram ficam em branco.
        </p>
        {pedido?.mudou && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">Você mudou algo na ficha e ainda não salvou. A cópia sai da última versão salva.</p>}
        <fieldset disabled={Boolean(andamento)}>
          <legend className="mb-2 text-sm font-semibold text-slate-800">Para qual cliente? Pode marcar mais de um.</legend>
          {outros.length === 0 && <p className="text-sm text-slate-500">Nenhum outro cliente cadastrado.</p>}
          <div className="flex flex-wrap gap-2">
            {outros.map((x) => {
              const sim = marcados.includes(x.id)
              return (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={sim}
                  onClick={() => {
                    setErro('')
                    setMarcados((l) => (sim ? l.filter((y) => y !== x.id) : [...l, x.id]))
                  }}
                  className={`flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium ${sim ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.cor || '#94a3b8' }} />
                  <span className="truncate">{x.empresa}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        {n > 0 && (
          <label className="flex items-start gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={arquivos} disabled={Boolean(andamento)} onChange={(e) => setArquivos(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              Levar {n === 1 ? 'o arquivo' : `os ${n} arquivos`} junto
              <span className="block text-xs text-slate-500">Desmarque se a arte tem a marca do cliente atual.</span>
            </span>
          </label>
        )}
        {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={fechar} disabled={Boolean(andamento)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-60">Cancelar</button>
          <button disabled={Boolean(andamento) || !outros.length} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-60">
            {andamento || (marcados.length > 1 ? `Duplicar para ${marcados.length}` : 'Duplicar')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
