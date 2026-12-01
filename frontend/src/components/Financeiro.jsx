import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { CATEGORIAS_DESPESA, FORMAS_PAGAMENTO, brl, dataCurta, hojeISO, mesISO, nomeMes, somaMes } from '../lib/constants'
import { Campo, Modal, inputCls } from './ui'
import { Fab } from './Shell'

const situacao = (c) => {
  if (c.status === 'pago') return { nome: 'Pago', cls: 'bg-emerald-100 text-emerald-700' }
  if (c.status === 'cancelado') return { nome: 'Cancelado', cls: 'bg-slate-200 text-slate-600' }
  if (c.vencimento < hojeISO()) return { nome: 'Atrasado', cls: 'bg-red-100 text-red-700' }
  return { nome: 'Em aberto', cls: 'bg-amber-100 text-amber-700' }
}

function Kpi({ titulo, valor, cor = '', detalhe }) {
  return (
    <div className="w-[42vw] shrink-0 snap-start rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:w-auto md:p-4">
      <p className="text-xs font-medium text-slate-500">{titulo}</p>
      <p className={`mt-1 text-lg font-bold tabular-nums md:text-xl ${cor}`}>{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-slate-400">{detalhe}</p>}
    </div>
  )
}

export function Financeiro({ clientes, mapas, onSessaoExpirada, notificar }) {
  const [mes, setMes] = useState(mesISO())
  const [aba, setAba] = useState('cobrancas')
  const [cobrancas, setCobrancas] = useState(null)
  const [recibos, setRecibos] = useState(null)
  const [erro, setErro] = useState('')
  const [modal, setModal] = useState(null) // { col, registro }

  const tratar = useCallback(
    (err) => {
      if (err?.sessaoExpirada) return onSessaoExpirada()
      setErro(err?.message || 'Algo deu errado.')
    },
    [onSessaoExpirada],
  )

  const carregar = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([api.listFin('cobrancas'), api.listFin('recibos')])
      setCobrancas(c)
      setRecibos(r)
      setErro('')
    } catch (err) {
      tratar(err)
    }
  }, [tratar])

  useEffect(() => {
    carregar()
  }, [carregar])

  const doMes = useMemo(
    () => ({
      cobrancas: (cobrancas || []).filter((c) => c.vencimento.startsWith(mes)),
      recibos: (recibos || []).filter((r) => r.data.startsWith(mes)),
    }),
    [cobrancas, recibos, mes],
  )

  const resumo = useMemo(() => {
    const hoje = hojeISO()
    const soma = (l) => l.reduce((t, x) => t + (Number(x.valor) || 0), 0)
    const atrasadas = (cobrancas || []).filter((c) => c.status === 'aberto' && c.vencimento < hoje)
    const recebido = soma(doMes.cobrancas.filter((c) => c.status === 'pago'))
    const despesas = soma(doMes.recibos)
    return {
      previsto: soma(doMes.cobrancas.filter((c) => c.status !== 'cancelado')),
      recebido,
      aReceber: soma(doMes.cobrancas.filter((c) => c.status === 'aberto')),
      atrasado: soma(atrasadas),
      qtdAtrasadas: atrasadas.length,
      despesas,
      saldo: recebido - despesas,
    }
  }, [cobrancas, doMes])

  async function marcarPago(c) {
    try {
      await api.saveFin('cobrancas', { status: 'pago', pago_em: hojeISO() }, c.id)
      notificar(`💰 ${mapas.clientes[c.cliente]?.empresa || 'Cobrança'} marcada como paga`)
      carregar()
    } catch (err) {
      tratar(err)
    }
  }

  // Repete as mensalidades do mês anterior para os clientes que ainda não têm cobrança neste mês
  async function repetirMesAnterior() {
    const anterior = (cobrancas || []).filter((c) => c.vencimento.startsWith(somaMes(mes, -1)) && c.status !== 'cancelado')
    const jaTem = new Set(doMes.cobrancas.map((c) => c.cliente + '|' + c.descricao))
    const novas = anterior.filter((c) => !jaTem.has(c.cliente + '|' + c.descricao) && mapas.clientes[c.cliente]?.status !== 'Cancelado')
    if (!novas.length) return notificar('Nada para repetir: o mês já está completo.')
    try {
      for (const c of novas) {
        const dia = c.vencimento.slice(8, 10)
        const [y, m] = mes.split('-').map(Number)
        const ultimo = new Date(y, m, 0).getDate()
        await api.saveFin('cobrancas', {
          cliente: c.cliente,
          descricao: c.descricao,
          valor: c.valor,
          vencimento: `${mes}-${String(Math.min(Number(dia), ultimo)).padStart(2, '0')}`,
          forma: c.forma || '',
        })
      }
      notificar(`${novas.length} cobrança(s) criadas para ${nomeMes(mes)}`)
      carregar()
    } catch (err) {
      tratar(err)
    }
  }

  async function abrirArquivo(col, r) {
    try {
      await api.abrirArquivoFin(col, r)
    } catch (err) {
      tratar(err)
    }
  }

  const carregando = cobrancas === null || recibos === null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 px-4 pb-3 pt-3 sm:px-6 md:pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="hidden text-xl font-bold md:block">Financeiro <span className="ml-1 rounded-full bg-ink-900 px-2 py-0.5 align-middle text-[11px] font-medium text-white">só sócios</span></h2>
            <div className="flex items-center gap-1 text-sm md:mt-1">
              <button onClick={() => setMes((m) => somaMes(m, -1))} className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-white active:bg-white" aria-label="Mês anterior">‹</button>
              <span className="min-w-36 text-center font-medium">{nomeMes(mes)}</span>
              <button onClick={() => setMes((m) => somaMes(m, 1))} className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-white active:bg-white" aria-label="Próximo mês">›</button>
              {mes !== mesISO() && <button onClick={() => setMes(mesISO())} className="ml-1 text-xs text-turbo-600 underline">hoje</button>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {aba === 'cobrancas' && (
              <button onClick={repetirMesAnterior} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50 max-md:px-2.5 max-md:text-xs" title="Cria as mensalidades deste mês com base no mês anterior">
                ↻ Repetir mês anterior
              </button>
            )}
            <button
              onClick={() => setModal({ col: aba, registro: null })}
              className="hidden rounded-lg bg-turbo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-600 md:block"
            >
              {aba === 'cobrancas' ? '+ Nova cobrança' : '+ Novo recibo'}
            </button>
          </div>
        </div>

        <div className="scroll-x -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-5">
          <Kpi titulo="Previsto no mês" valor={brl(resumo.previsto)} />
          <Kpi titulo="Recebido" valor={brl(resumo.recebido)} cor="text-emerald-600" />
          <Kpi titulo="A receber" valor={brl(resumo.aReceber)} cor="text-amber-600" />
          <Kpi
            titulo="Atrasado (todos os meses)"
            valor={brl(resumo.atrasado)}
            cor={resumo.atrasado ? 'text-red-600' : ''}
            detalhe={resumo.qtdAtrasadas ? `${resumo.qtdAtrasadas} cobrança(s)` : 'Nenhum atraso'}
          />
          <Kpi titulo="Despesas · Saldo" valor={brl(resumo.despesas)} detalhe={`Saldo do mês: ${brl(resumo.saldo)}`} />
        </div>

        <div className="flex rounded-lg bg-white p-0.5 shadow-sm sm:w-fit">
          {[['cobrancas', `Recebimentos (${doMes.cobrancas.length})`], ['recibos', `Despesas e recibos (${doMes.recibos.length})`]].map(([id, nome]) => (
            <button key={id} onClick={() => setAba(id)} className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs sm:text-sm ${aba === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
              {nome}
            </button>
          ))}
        </div>
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-28 sm:px-6 md:pb-6">
        {carregando && <p className="py-10 text-center text-sm text-slate-500">Carregando…</p>}

        {!carregando && aba === 'cobrancas' && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {doMes.cobrancas.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-slate-500">
                Nenhuma cobrança em {nomeMes(mes)}. Use “Repetir mês anterior” ou “Nova cobrança”.
              </p>
            )}
            {[...doMes.cobrancas]
              .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
              .map((c) => {
                const s = situacao(c)
                const cli = mapas.clientes[c.cliente]
                return (
                  <div
                    key={c.id}
                    onClick={() => setModal({ col: 'cobrancas', registro: c })}
                    className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50"
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cli?.cor || '#94a3b8' }} />
                    <div className="min-w-0 flex-1 basis-[75%] sm:basis-0">
                      <p className="truncate text-sm font-medium">{cli?.empresa || 'Cliente removido'}</p>
                      <p className="truncate text-xs text-slate-500">
                        {c.descricao || 'Cobrança'} · vence {dataCurta(c.vencimento)}
                        {c.status === 'pago' && c.pago_em && <> · pago {dataCurta(c.pago_em)}{c.forma && ` via ${c.forma}`}</>}
                      </p>
                    </div>
                    <span className="ml-auto text-sm font-semibold tabular-nums sm:ml-0">{brl(c.valor)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>{s.nome}</span>
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      {c.comprovante && (
                        <button onClick={() => abrirArquivo('cobrancas', c)} className="rounded-lg px-2 py-1 text-sm hover:bg-slate-200" title="Ver comprovante">📎</button>
                      )}
                      {c.status === 'aberto' && (
                        <button onClick={() => marcarPago(c)} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                          Recebido
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
          </div>
        )}

        {!carregando && aba === 'recibos' && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {doMes.recibos.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-500">Nenhum recibo em {nomeMes(mes)}.</p>}
            {doMes.recibos.map((r) => (
              <div
                key={r.id}
                onClick={() => setModal({ col: 'recibos', registro: r })}
                className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50"
              >
                <span className="w-12 text-xs text-slate-500">{dataCurta(r.data)}</span>
                <div className="min-w-0 flex-1 basis-[75%] sm:basis-0">
                  <p className="truncate text-sm font-medium">{r.descricao}</p>
                  <p className="truncate text-xs text-slate-500">{r.categoria || 'Sem categoria'}</p>
                </div>
                <span className="ml-auto text-sm font-semibold tabular-nums sm:ml-0">{brl(r.valor)}</span>
                <div onClick={(e) => e.stopPropagation()}>
                  {r.arquivo ? (
                    <button onClick={() => abrirArquivo('recibos', r)} className="rounded-lg px-2 py-1 text-sm hover:bg-slate-200" title="Ver recibo">📎</button>
                  ) : (
                    <span className="px-2 text-xs text-slate-400" title="Sem arquivo">—</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Fab rotulo={aba === 'cobrancas' ? 'Cobrança' : 'Recibo'} onClick={() => setModal({ col: aba, registro: null })} />

      <FinModal
        modal={modal}
        clientes={clientes}
        mes={mes}
        onClose={() => setModal(null)}
        onErro={tratar}
        onSalvo={(msg) => {
          setModal(null)
          notificar(msg)
          carregar()
        }}
      />
    </div>
  )
}

function FinModal({ modal, clientes, mes, onClose, onSalvo, onErro }) {
  const col = modal?.col
  const reg = modal?.registro
  const [f, setF] = useState({})
  const [arquivo, setArquivo] = useState(null)
  const [remover, setRemover] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!modal) return
    setArquivo(null)
    setRemover(false)
    setErro('')
    setConfirmar(false)
    const diaPadrao = mes === mesISO() ? hojeISO() : `${mes}-10`
    if (col === 'cobrancas') {
      setF(reg ? { ...reg, valor: String(reg.valor).replace('.', ',') } : { cliente: '', descricao: 'Mensalidade', valor: '', vencimento: diaPadrao, status: 'aberto', pago_em: '', forma: 'Pix', obs: '' })
    } else {
      setF(reg ? { ...reg, valor: String(reg.valor).replace('.', ',') } : { descricao: '', categoria: CATEGORIAS_DESPESA[0], valor: '', data: diaPadrao, obs: '' })
    }
  }, [modal, col, reg, mes])

  if (!modal) return null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const temArquivo = reg && (col === 'cobrancas' ? reg.comprovante : reg.arquivo) && !remover

  async function salvar(e) {
    e.preventDefault()
    const valor = Number(String(f.valor).replace(/\./g, '').replace(',', '.'))
    if (!(valor >= 0) || f.valor === '') return setErro('Informe o valor.')
    if (col === 'cobrancas' && !f.cliente) return setErro('Escolha o cliente.')
    if (col === 'recibos' && !f.descricao?.trim()) return setErro('Descreva a despesa.')
    setSalvando(true)
    setErro('')
    try {
      const campos =
        col === 'cobrancas'
          ? ['cliente', 'descricao', 'vencimento', 'status', 'pago_em', 'forma', 'obs']
          : ['descricao', 'categoria', 'data', 'obs']
      const dados = Object.fromEntries(campos.map((k) => [k, f[k] ?? '']))
      dados.valor = valor
      if (col === 'cobrancas' && dados.status === 'pago' && !dados.pago_em) dados.pago_em = hojeISO()
      if (col === 'cobrancas' && dados.status !== 'pago') dados.pago_em = ''
      if (arquivo) dados.arquivo_novo = arquivo
      else if (remover) dados.remover_arquivo = 'true'
      await api.saveFin(col, dados, reg?.id)
      onSalvo('Salvo')
    } catch (err) {
      if (err?.sessaoExpirada) return onErro(err)
      setErro(err.message)
    } finally {
      setSalvando(false)
    }
  }

  async function excluir() {
    try {
      await api.deleteFin(col, reg.id)
      onSalvo('Excluído')
    } catch (err) {
      if (err?.sessaoExpirada) return onErro(err)
      setErro(err.message)
    }
  }

  const titulo = col === 'cobrancas' ? (reg ? 'Editar cobrança' : 'Nova cobrança') : reg ? 'Editar recibo' : 'Novo recibo / despesa'

  return (
    <Modal aberto onClose={onClose} titulo={titulo} largura="max-w-lg">
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        {col === 'cobrancas' ? (
          <>
            <Campo label="Cliente *" className="sm:col-span-2">
              <select className={inputCls} value={f.cliente} onChange={set('cliente')}>
                <option value="">Selecione…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
              </select>
            </Campo>
            <Campo label="Descrição" className="sm:col-span-2">
              <input className={inputCls} value={f.descricao} onChange={set('descricao')} placeholder="Mensalidade, encarte extra, identidade visual…" />
            </Campo>
            <Campo label="Valor (R$) *">
              <input className={inputCls} value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder="1500,00" />
            </Campo>
            <Campo label="Vencimento *">
              <input className={inputCls} type="date" value={f.vencimento} onChange={set('vencimento')} required />
            </Campo>
            <Campo label="Situação">
              <select className={inputCls} value={f.status} onChange={set('status')}>
                <option value="aberto">Em aberto</option>
                <option value="pago">Pago</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </Campo>
            <Campo label="Forma de pagamento">
              <select className={inputCls} value={f.forma} onChange={set('forma')}>
                <option value="">—</option>
                {FORMAS_PAGAMENTO.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
            {f.status === 'pago' && (
              <Campo label="Pago em">
                <input className={inputCls} type="date" value={f.pago_em} onChange={set('pago_em')} />
              </Campo>
            )}
          </>
        ) : (
          <>
            <Campo label="Descrição *" className="sm:col-span-2">
              <input className={inputCls} value={f.descricao} onChange={set('descricao')} placeholder="Ex.: Canva Pro, DAS, freela de vídeo…" autoFocus={!reg} />
            </Campo>
            <Campo label="Categoria">
              <select className={inputCls} value={f.categoria} onChange={set('categoria')}>
                {CATEGORIAS_DESPESA.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
            <Campo label="Valor (R$) *">
              <input className={inputCls} value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder="34,90" />
            </Campo>
            <Campo label="Data *">
              <input className={inputCls} type="date" value={f.data} onChange={set('data')} required />
            </Campo>
          </>
        )}

        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-600">{col === 'cobrancas' ? 'Comprovante (PDF ou imagem)' : 'Recibo / nota (PDF ou imagem)'}</span>
          {temArquivo && !arquivo ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-emerald-700">📎 Arquivo anexado</span>
              <button type="button" onClick={() => setRemover(true)} className="text-xs text-red-600 underline">remover</button>
            </div>
          ) : (
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm"
            />
          )}
          <p className="mt-1 text-xs text-slate-400">Até 10 MB. Fica guardado aqui e só sócios abrem.</p>
        </div>
        <Campo label="Observações" className="sm:col-span-2">
          <textarea className={`${inputCls} min-h-16`} value={f.obs} onChange={set('obs')} />
        </Campo>

        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}
        <div className="flex items-center justify-between gap-2 sm:col-span-2">
          {reg ? (
            confirmar ? (
              <span className="text-sm">
                Excluir mesmo?{' '}
                <button type="button" onClick={excluir} className="font-semibold text-red-600 underline">Sim</button>{' '}
                <button type="button" onClick={() => setConfirmar(false)} className="text-slate-500 underline">Não</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmar(true)} className="text-sm text-red-600 hover:underline">Excluir</button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button>
            <button disabled={salvando} className="rounded-lg bg-turbo-500 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-600 disabled:opacity-50">
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
