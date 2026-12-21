import { lerDinheiro } from '../lib/dinheiro'
import { useMemo, useState } from 'react'
import { api } from '../lib/api'
import { CATEGORIAS_DESPESA, RETIRADA, brl, dataCurta } from '../lib/constants'
import { clienteDaLinha, norm, numerarIguais, repetidas } from '../lib/importar'
import { Modal, inputCls } from './ui'

// "📥 Importar" do Financeiro: lê uma planilha (CSV) com recebimentos e despesas — por exemplo o relatório do
// Mobills passado para planilha — mostra tudo para conferir (cliente de cada recebimento, categoria de cada
// despesa, o que parece repetido) e só então grava. Ideia de apps como Mobills/Organizze/Conta Azul ("importar extrato").
// Colunas: tipo;data;descricao;valor;categoria;cliente  (tipo = receita | despesa; data AAAA-MM-DD ou DD/MM/AAAA)

const MODELO = 'tipo;data;descricao;valor;categoria;cliente\nreceita;2026-12-08;Mensalidade dezembro;1297,00;;Super Pac\ndespesa;2026-12-04;Uber reunião cliente;50,88;Transporte;\n'
const CATS = CATEGORIAS_DESPESA
const texto = (s) => String(s ?? '').trim().toLowerCase()
const centavos = (v) => Math.round(Number(v) * 100)

// CSV simples com aspas; separador ; ou ,
function lerCSV(texto) {
  const linhas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!linhas.length) return []
  const sep = (linhas[0].match(/;/g) || []).length >= (linhas[0].match(/,/g) || []).length ? ';' : ','
  const quebrar = (l) => {
    const out = []
    let atual = ''
    let aspas = false
    for (let i = 0; i < l.length; i++) {
      const ch = l[i]
      if (ch === '"') {
        if (aspas && l[i + 1] === '"') {
          atual += '"'
          i++
        } else aspas = !aspas
      } else if (ch === sep && !aspas) {
        out.push(atual)
        atual = ''
      } else atual += ch
    }
    out.push(atual)
    return out.map((x) => x.trim())
  }
  const cab = quebrar(linhas[0]).map(norm)
  const col = (...nomes) => cab.findIndex((c) => nomes.includes(c))
  const idx = { tipo: col('tipo'), data: col('data'), descricao: col('descricao', 'historico', 'nome'), valor: col('valor'), categoria: col('categoria'), cliente: col('cliente') }
  if (idx.data < 0 || idx.valor < 0 || idx.descricao < 0) throw new Error('A planilha precisa ter as colunas data, descricao e valor (veja o modelo).')
  return linhas.slice(1).map((l, i) => {
    const c = quebrar(l)
    const bruto = c[idx.valor] || ''
    const valorTxt = bruto.replace(/[^\d,.-]/g, '')
    const valor = lerDinheiro(valorTxt)
    const dt = c[idx.data] || ''
    const m = dt.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
    const data = m ? `${m[3]}-${m[2]}-${m[1]}` : dt.slice(0, 10)
    const tipoTxt = norm(idx.tipo >= 0 ? c[idx.tipo] : '')
    const tipo = tipoTxt.startsWith('rec') || tipoTxt.startsWith('entr') ? 'receita' : tipoTxt.startsWith('desp') || tipoTxt.startsWith('said') ? 'despesa' : valor < 0 ? 'despesa' : 'receita'
    const cat = idx.categoria >= 0 ? c[idx.categoria] : ''
    return {
      i,
      tipo,
      data,
      descricao: (c[idx.descricao] || '').slice(0, 200),
      valor: Math.abs(valor),
      categoria: CATS.includes(cat) && cat !== RETIRADA ? cat : cat === RETIRADA ? RETIRADA : 'Outros',
      sugerido: idx.cliente >= 0 ? c[idx.cliente] || '' : '',
      valida: /^\d{4}-\d{2}-\d{2}$/.test(data) && Number.isFinite(valor) && valor !== 0,
    }
  })
}

export function ImportarModal({ aberto, onClose, clientes, dados, onImportado }) {
  const [linhas, setLinhas] = useState(null)
  const [aba, setAba] = useState('receitas')
  const [fora, setFora] = useState({}) // i -> true (desmarcado pela pessoa) | false (marcado)
  const [escolha, setEscolha] = useState({}) // i -> clienteId escolhido à mão
  const [categoria, setCategoria] = useState({}) // i -> categoria escolhida à mão
  const [novos, setNovos] = useState([]) // clientes criados aqui
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const todosClientes = useMemo(() => [...clientes, ...novos.filter((n) => !clientes.some((c) => c.id === n.id))], [clientes, novos])

  // Monta a lista para conferir: cliente, repetido, marcado ou não
  const itens = useMemo(() => {
    if (!linhas) return []
    const validas = linhas.filter((l) => l.valida)
    const desp = validas.filter((l) => l.tipo === 'despesa')
    const rec = validas
      .filter((l) => l.tipo !== 'despesa')
      .map((l) => ({ ...l, cliente: (escolha[l.i] ? todosClientes.find((c) => c.id === escolha[l.i]) : clienteDaLinha(todosClientes, l))?.id || '' }))
    const chaveDesp = (x) => [x.data, centavos(x.valor), texto(x.descricao)].join('|')
    const chaveRec = (x) => [x.cliente, x.vencimento || x.data, centavos(x.valor), texto(x.descricao)].join('|')
    const jaDesp = repetidas(desp, dados.recibos, chaveDesp, (x) => [x.data, centavos(x.valor)].join('|'))
    const jaRec = repetidas(rec.filter((l) => l.cliente), dados.cobrancas, chaveRec, (x) => [x.cliente, (x.vencimento || x.data).slice(0, 7), centavos(x.valor)].join('|'))
    const vezDesp = numerarIguais(desp, chaveDesp)
    const vezRec = numerarIguais(rec, chaveRec)
    const marcar = (l, repetido) => (fora[l.i] === undefined ? !repetido : !fora[l.i])
    return [
      ...desp.map((l) => ({ ...l, categoria: categoria[l.i] || l.categoria, vez: vezDesp.get(l.i), repetido: jaDesp.has(l.i), marcado: marcar(l, jaDesp.has(l.i)) })),
      ...rec.map((l) => ({ ...l, vez: vezRec.get(l.i), repetido: jaRec.has(l.i), semCliente: !l.cliente, marcado: Boolean(l.cliente) && marcar(l, jaRec.has(l.i)) })),
    ]
  }, [linhas, dados, fora, escolha, categoria, todosClientes])

  const receitas = itens.filter((x) => x.tipo === 'receita')
  const despesas = itens.filter((x) => x.tipo === 'despesa')
  const marcadas = (l) => l.filter((x) => x.marcado)
  const total = (l) => l.reduce((t, x) => t + x.valor, 0)
  const faltam = [...new Set(receitas.filter((x) => x.semCliente && x.sugerido).map((x) => x.sugerido.trim()))]
  const invalidas = linhas ? linhas.filter((l) => !l.valida).length : 0

  function fechar() {
    setLinhas(null)
    setFora({})
    setEscolha({})
    setCategoria({})
    setErro('')
    onClose()
  }

  async function abrirArquivo(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErro('')
    try {
      const l = lerCSV(await f.text())
      if (!l.length) throw new Error('A planilha está vazia.')
      setLinhas(l)
      setAba(l.some((x) => x.tipo === 'receita') ? 'receitas' : 'despesas')
    } catch (err) {
      setErro(err.message)
    }
  }

  async function criarClientes() {
    setOcupado(true)
    setErro('')
    try {
      const criados = []
      for (const nome of faltam) criados.push(await api.saveCliente({ empresa: nome }))
      setNovos((n) => [...n, ...criados])
    } catch (err) {
      setErro(err.message)
    } finally {
      setOcupado(false)
    }
  }

  async function importar() {
    setOcupado(true)
    setErro('')
    try {
      const r = await api.importarFin({
        cobrancas: marcadas(receitas).map((x) => ({ cliente: x.cliente, descricao: x.descricao, valor: x.valor, vencimento: x.data, status: 'pago', pago_em: x.data, vez: x.vez })),
        recibos: marcadas(despesas).map((x) => ({ descricao: x.descricao, categoria: x.categoria, valor: x.valor, data: x.data, vez: x.vez })),
      })
      fechar()
      onImportado(`Importado: ${r.cobrancas} recebimento(s) e ${r.recibos} despesa(s)${r.repetidos ? ` · ${r.repetidos} já existiam e foram pulados` : ''}`)
    } catch (err) {
      if (err?.sessaoExpirada) throw err
      setErro(err.message)
    } finally {
      setOcupado(false)
    }
  }

  if (!aberto) return null
  const lista = aba === 'receitas' ? receitas : despesas
  const nMarcados = marcadas(receitas).length + marcadas(despesas).length

  return (
    <Modal aberto onClose={fechar} titulo="📥 Importar lançamentos" largura="max-w-3xl" cheia>
      {!linhas ? (
        <div className="space-y-4 p-5">
          <p className="text-sm text-slate-700">
            Traga os recebimentos e as despesas de uma planilha (ex.: o relatório do Mobills). Você confere tudo antes de gravar, e o que já existir no
            Hub é pulado.
          </p>
          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 p-6 text-center hover:bg-slate-50">
            <span className="block text-base font-semibold">Escolher planilha (.csv)</span>
            <span className="mt-1 block text-sm text-slate-500">Colunas: tipo; data; descricao; valor; categoria; cliente</span>
            <input type="file" accept=".csv,.txt,text/csv" className="sr-only" onChange={abrirArquivo} />
          </label>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(MODELO)}`} download="modelo-importar-turbine-hub.csv" className="text-sm text-sky-700 underline">
            Baixar planilha modelo
          </a>
          {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        </div>
      ) : (
        <div className="flex min-h-0 flex-col">
          <div className="space-y-3 p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-emerald-50 p-3">
                <p className="text-xs font-medium text-emerald-700">Recebimentos marcados</p>
                <p className="text-lg font-bold tabular-nums">{brl(total(marcadas(receitas)))}</p>
                <p className="text-xs text-slate-600">
                  {marcadas(receitas).length} de {receitas.length}
                </p>
              </div>
              <div className="rounded-lg bg-slate-100 p-3">
                <p className="text-xs font-medium text-slate-600">Despesas marcadas</p>
                <p className="text-lg font-bold tabular-nums">{brl(total(marcadas(despesas)))}</p>
                <p className="text-xs text-slate-600">
                  {marcadas(despesas).length} de {despesas.length}
                </p>
              </div>
            </div>
            {faltam.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                <p>
                  Estes clientes ainda não estão cadastrados no Hub: <b>{faltam.join(', ')}</b>. Os recebimentos deles ficam de fora até existir o cliente.
                </p>
                <button onClick={criarClientes} disabled={ocupado} className="mt-2 rounded-lg bg-turbo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-40">
                  {ocupado ? 'Criando…' : `Criar ${faltam.length === 1 ? 'o cliente' : `os ${faltam.length} clientes`}`}
                </button>
              </div>
            )}
            {invalidas > 0 && <p className="text-xs text-slate-500">{invalidas} linha(s) sem data ou valor foram ignoradas.</p>}
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-sm" role="group" aria-label="Tipo de lançamento">
              {[
                ['receitas', `Recebimentos (${receitas.length})`],
                ['despesas', `Despesas (${despesas.length})`],
              ].map(([id, nome]) => (
                <button key={id} onClick={() => setAba(id)} aria-pressed={aba === id} className={`flex-1 rounded-md px-3 py-1.5 ${aba === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
                  {nome}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-slate-100 border-y border-slate-100 px-4 sm:px-5">
            {lista.length === 0 && <li className="py-6 text-center text-sm text-slate-500">Nada aqui.</li>}
            {lista.map((x) => (
              <li key={x.i} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 ${x.marcado ? '' : 'rounded-lg bg-slate-100 px-2'}`}>
                <input
                  type="checkbox"
                  checked={x.marcado}
                  disabled={x.tipo === 'receita' && x.semCliente}
                  onChange={(e) => setFora((f) => ({ ...f, [x.i]: !e.target.checked }))}
                  className="h-5 w-5 accent-ink-900"
                  aria-label={`Importar ${x.descricao}`}
                />
                <span className="w-12 text-xs tabular-nums text-slate-500">{dataCurta(x.data)}</span>
                <span className="min-w-0 flex-1 text-sm">
                  {x.descricao}
                  {x.repetido && <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-800">parece já lançado</span>}
                </span>
                <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{brl(x.valor)}</span>
                {x.tipo === 'receita' ? (
                  <select
                    value={x.cliente}
                    onChange={(e) => {
                      setEscolha((s) => ({ ...s, [x.i]: e.target.value }))
                      setFora((f) => ({ ...f, [x.i]: !e.target.value }))
                    }}
                    className={`${inputCls} w-full sm:w-44`}
                    aria-label={`Cliente de ${x.descricao}`}
                  >
                    <option value="">{x.sugerido ? `Falta cadastrar: ${x.sugerido}` : 'Escolher cliente…'}</option>
                    {todosClientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.empresa}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select value={x.categoria} onChange={(e) => setCategoria((s) => ({ ...s, [x.i]: e.target.value }))} className={`${inputCls} w-full sm:w-44`} aria-label={`Categoria de ${x.descricao}`}>
                    {CATS.map((c) => (
                      <option key={c} value={c}>
                        {c === RETIRADA ? 'Pró-labore (retirada)' : c}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>

          <div className="sticky bottom-0 space-y-2 bg-white p-4 sm:p-5">
            {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => setLinhas(null)} className="mr-auto rounded-lg border border-slate-300 px-4 py-2 text-sm">
                Outra planilha
              </button>
              <button onClick={fechar} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
                Cancelar
              </button>
              <button onClick={importar} disabled={ocupado || nMarcados === 0} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-40">
                {ocupado ? 'Importando…' : `Importar ${nMarcados} lançamento(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
