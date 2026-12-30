import { lerDinheiro as num } from '../lib/dinheiro'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { CATEGORIAS_DESPESA, FORMAS_PAGAMENTO, RETIRADA, SITUACOES, brl, dataCurta, hojeISO, mesISO, nomeCategoria, nomeMes, somaMes } from '../lib/constants'
import { calcular, renovacao, soma } from '../lib/financas'
import { Campo, Modal, clicavel, inputCls, focoAuto } from './ui'
import { Fab } from './Shell'
import { Kpi, QuadroPrint, VisaoGeral } from './FinVisao'
import { Estrategia } from './FinEstrategia'
import { ImportarModal } from './FinImportar'

const ABAS = [
  ['visao', 'Visão geral'],
  ['cobrancas', 'Recebimentos'],
  ['recibos', 'Despesas'],
  ['contratos', 'Contratos'],
]
const NOVO = { cobrancas: ['+ Nova cobrança', 'Cobrança'], recibos: ['+ Nova despesa', 'Despesa'], contratos: ['+ Novo contrato', 'Contrato'] }
const situacaoDe = (id) => SITUACOES.find((s) => s.id === id) || SITUACOES[0]

const situacao = (c) => {
  if (c.status === 'pago') return { nome: 'Pago', cls: 'bg-emerald-100 text-emerald-700' }
  if (c.status === 'cancelado') return { nome: 'Cancelado', cls: 'bg-slate-200 text-slate-600' }
  if (c.vencimento < hojeISO()) return { nome: 'Atrasado', cls: 'bg-red-100 text-red-700' }
  return { nome: 'Em aberto', cls: 'bg-amber-100 text-amber-700' }
}

export function Financeiro({ clientes, mapas, onSessaoExpirada, notificar, ceo = false }) {
  const [mes, setMes] = useState(mesISO())
  const [aba, setAba] = useState('visao')
  const [dados, setDados] = useState(null) // { cobrancas, recibos, contratos, fixas, config }
  const [erro, setErro] = useState('')
  const [modal, setModal] = useState(null) // { col, registro }
  const [quadro, setQuadro] = useState(false)
  const [config, setConfig] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [importar, setImportar] = useState(false)
  const [est, setEst] = useState(null) // estratégia de distribuição (só CEOs)

  const tratar = useCallback(
    (err) => {
      if (err?.sessaoExpirada) return onSessaoExpirada()
      setErro(err?.message || 'Algo deu errado.')
    },
    [onSessaoExpirada],
  )

  const carregar = useCallback(async () => {
    try {
      const [cobrancas, recibos, contratos, fixas, servicos, config] = await Promise.all([
        api.listFin('cobrancas'),
        api.listFin('recibos'),
        api.listFin('contratos'),
        api.listFin('fixas'),
        api.listFin('servicos'),
        api.getFinConfig(),
      ])
      setDados({ cobrancas, recibos, contratos, fixas, servicos, config })
      if (ceo) setEst(await api.getEstrategia())
      setErro('')
    } catch (err) {
      tratar(err)
    }
  }, [tratar, ceo])

  useEffect(() => {
    carregar()
  }, [carregar])

  const cobrancas = dados?.cobrancas
  const doMes = useMemo(
    () => ({
      cobrancas: (dados?.cobrancas || []).filter((c) => c.vencimento.startsWith(mes)),
      recibos: (dados?.recibos || []).filter((r) => r.data.startsWith(mes)),
    }),
    [dados, mes],
  )

  const r = useMemo(
    () =>
      dados &&
      calcular({ mes, cobrancas: dados.cobrancas, recibos: dados.recibos, contratos: dados.contratos, fixas: dados.fixas, config: dados.config, clientesMap: mapas.clientes }),
    [dados, mes, mapas.clientes],
  )

  async function gerarMes() {
    setGerando(true)
    try {
      const n = await api.gerarMes(mes)
      const puladas = n.puladas || []
      const nomes = (l) => l.map((p) => mapas.clientes[p.cliente]?.empresa || 'cliente').join(', ')
      const comecam = n.comecam || []
      const avisoInicio = comecam.length ? ` · ${nomes(comecam)}: o contrato começa depois do dia do pagamento, a 1ª cobrança é no mês seguinte` : ''
      const aviso = (puladas.length ? ` · Pulei ${nomes(puladas)}: já tinha cobrança do mesmo valor no mês` : '') + avisoInicio
      if (!n.cobrancas && !n.despesas && aviso) notificar(`Nada novo em ${nomeMes(mes)}${aviso}`)
      else if (!n.cobrancas && !n.despesas) notificar(dados?.contratos.length ? `${nomeMes(mes)} já está gerado.` : 'Cadastre os contratos primeiro (aba Contratos).')
      else notificar(`⚡ ${nomeMes(mes)}: ${n.cobrancas} cobrança(s) e ${n.despesas} despesa(s) fixa(s) lançadas${aviso}`)
      carregar()
    } catch (err) {
      tratar(err)
    } finally {
      setGerando(false)
    }
  }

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
    // mês a que a cobrança se refere (mensalidade adiada continua sendo do mês dela)
    const mesDe = (c) => c.competencia || c.vencimento.slice(0, 7)
    const anterior = (cobrancas || []).filter((c) => mesDe(c) === somaMes(mes, -1) && c.status !== 'cancelado')
    const doMesmo = (cobrancas || []).filter((c) => mesDe(c) === mes)
    const jaTem = new Set(doMesmo.map((c) => c.cliente + '|' + c.descricao))
    const contratosJa = new Set(doMesmo.map((c) => c.contrato).filter(Boolean))
    const novas = anterior.filter((c) => !jaTem.has(c.cliente + '|' + c.descricao) && !contratosJa.has(c.contrato) && mapas.clientes[c.cliente]?.status !== 'Cancelado')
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
          contrato: c.contrato || '', // mantém a ligação: o ⚡ Gerar mês sabe que já foi lançada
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

  const carregando = dados === null
  const contratosPorCliente = useMemo(() => {
    const out = {}
    for (const k of dados?.contratos || []) (out[k.cliente] ||= []).push(k)
    return Object.entries(out).sort(([a], [b]) => (mapas.clientes[a]?.empresa || '').localeCompare(mapas.clientes[b]?.empresa || ''))
  }, [dados, mapas.clientes])

  const novo = NOVO[aba]
  const contagem = {
    cobrancas: doMes.cobrancas.length,
    recibos: doMes.recibos.length,
    contratos: (dados?.contratos || []).filter((k) => k.situacao === 'ativo').length,
  }

  return (
    <div className="pagina flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 px-4 pb-3 pt-3 sm:px-6 md:pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="hidden font-display text-2xl font-extrabold tracking-tight text-slate-900 md:block">Financeiro</h2>
            <div className="flex items-center gap-1 text-sm md:mt-1">
              <button onClick={() => setMes((m) => somaMes(m, -1))} className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-white active:bg-white" aria-label="Mês anterior">‹</button>
              <span className="min-w-32 text-center font-semibold">{nomeMes(mes)}</span>
              <button onClick={() => setMes((m) => somaMes(m, 1))} className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-white active:bg-white" aria-label="Próximo mês">›</button>
              {mes !== mesISO() && <button onClick={() => setMes(mesISO())} className="ml-1 text-xs text-sky-700 underline">hoje</button>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={gerarMes}
              disabled={gerando || carregando}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 max-md:px-2.5 max-md:text-xs"
              title="Lança as cobranças dos contratos ativos e as despesas fixas deste mês (não duplica)"
            >
              {gerando ? 'Gerando…' : '⚡ Gerar mês'}
            </button>
            <button onClick={() => setImportar(true)} disabled={carregando} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50 max-md:px-2.5 max-md:text-xs" title="Trazer recebimentos e despesas de uma planilha (ex.: Mobills)">
              📥 Importar
            </button>
            <button onClick={() => setQuadro(true)} disabled={carregando} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50 max-md:px-2.5 max-md:text-xs">
              📸 Quadro
            </button>
            <button onClick={() => setConfig(true)} disabled={carregando} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50 max-md:px-2.5 max-md:text-xs" aria-label="Metas e caixa" title="Metas e caixa">
              ⚙<span className="hidden sm:inline"> Metas</span>
            </button>
            {novo && (
              <button onClick={() => setModal({ col: aba, registro: null })} className="hidden rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-700 md:block">
                {novo[0]}
              </button>
            )}
          </div>
        </div>

        {r && (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 lg:grid-cols-5">
            <Kpi titulo={r.projecao ? 'Previsto no mês (contratos)' : 'Previsto no mês'} valor={brl(r.previsto)} detalhe={`Recorrente: ${brl(r.recorrente)}/mês`} />
            <Kpi titulo="Recebido" valor={brl(r.recebido)} cor="text-emerald-700" detalhe={r.previsto ? `${Math.round((r.recebido / r.previsto) * 100)}% do previsto` : undefined} />
            <Kpi titulo="A receber" valor={brl(r.aReceber)} cor="text-sky-700" />
            <Kpi
              titulo="Atrasado (todos os meses)"
              valor={brl(r.atrasado)}
              cor={r.atrasado ? 'text-red-600' : ''}
              detalhe={r.qtdAtrasadas ? `${r.qtdAtrasadas} cobrança(s)` : 'Nenhum atraso'}
            />
            <Kpi titulo="Fica na empresa" valor={brl(r.ficaNaEmpresa)} cor={r.ficaNaEmpresa < 0 ? 'text-red-600' : ''} detalhe={`Despesas ${brl(r.despesas)} · Retiradas ${brl(r.retiradas)}`} />
          </div>
        )}

        <div className="scroll-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex w-max rounded-lg bg-white p-0.5 shadow-sm sm:w-fit">
            {(ceo ? [...ABAS, ['estrategia', '🎯 Estratégia']] : ABAS).map(([id, nome]) => (
              <button
                key={id}
                onClick={() => setAba(id)}
                aria-pressed={aba === id}
                className={`flex items-center gap-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs sm:text-sm ${aba === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}
              >
                {nome}
                {contagem[id] !== undefined && <span className="font-normal">({contagem[id]})</span>}
                {id === 'contratos' && r?.alertasRenovacao > 0 && (
                  <span className="rounded-full bg-red-500 px-1.5 text-xs font-bold text-white" title="Renovações próximas ou vencidas">{r.alertasRenovacao}</span>
                )}
              </button>
            ))}
          </div>
        </div>
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      </div>

      <div className="pagina-lista min-h-0 flex-1 overflow-y-auto px-4 pb-28 sm:px-6 md:pb-6">
        {carregando && <p className="py-10 text-center text-sm text-slate-500">Carregando…</p>}

        {!carregando && aba === 'visao' && (
          <VisaoGeral
            r={r}
            mes={mes}
            mapas={mapas}
            onIrPara={setAba}
            onConfig={() => setConfig(true)}
            onAbrirContrato={(k) => setModal({ col: 'contratos', registro: k })}
          />
        )}

        {!carregando && aba === 'estrategia' && ceo && est && r && (
          <Estrategia
            r={r}
            est={est}
            mes={mes}
            recibos={dados.recibos}
            acao={async (fn, msg) => {
              try {
                await fn(api)
                setEst(await api.getEstrategia())
                if (msg) notificar(msg)
              } catch (err) {
                if (err?.sessaoExpirada) onSessaoExpirada()
                throw err
              }
            }}
          />
        )}

        {!carregando && aba === 'cobrancas' && (
          <>
            <div className="mb-2 flex justify-end">
              <button onClick={repetirMesAnterior} className="text-xs text-slate-500 underline hover:text-sky-700" title="Cria as cobranças deste mês copiando as do mês anterior">
                ↻ Repetir cobranças do mês anterior
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {doMes.cobrancas.length === 0 && (
                <p className="px-4 py-10 text-center text-sm text-slate-500">
                  Nenhuma cobrança em {nomeMes(mes)}. Use “⚡ Gerar mês” para lançar as cobranças dos contratos.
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
                      {...clicavel(() => setModal({ col: 'cobrancas', registro: c }), { semPapel: true })}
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
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.nome}</span>
                      <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                        {c.comprovante && (
                          <button onClick={() => abrirArquivo('cobrancas', c)} className="rounded-lg px-2 py-1 text-sm hover:bg-slate-200" title="Ver comprovante" aria-label="Ver comprovante">📎</button>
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
          </>
        )}

        {!carregando && aba === 'recibos' && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {doMes.recibos.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-500">Nenhuma despesa em {nomeMes(mes)}. As despesas fixas entram com “⚡ Gerar mês”.</p>}
            {[...doMes.recibos]
              .sort((a, b) => a.data.localeCompare(b.data))
              .map((r) => (
                <div
                  key={r.id}
                  {...clicavel(() => setModal({ col: 'recibos', registro: r }), { semPapel: true })}
                  className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50"
                >
                  <span className="w-12 text-xs text-slate-500">{dataCurta(r.data)}</span>
                  <div className="min-w-0 flex-1 basis-[75%] sm:basis-0">
                    <p className="truncate text-sm font-medium">{r.descricao}</p>
                    <p className="truncate text-xs text-slate-500">
                      {nomeCategoria(r.categoria)}
                      {r.fixa && ' · fixa'}
                    </p>
                  </div>
                  <span className={`ml-auto text-sm font-semibold tabular-nums sm:ml-0 ${r.categoria === RETIRADA ? 'text-violet-600' : ''}`}>{brl(r.valor)}</span>
                  <div onClick={(e) => e.stopPropagation()}>
                    {r.arquivo ? (
                      <button onClick={() => abrirArquivo('recibos', r)} className="rounded-lg px-2 py-1 text-sm hover:bg-slate-200" title="Ver recibo" aria-label="Ver recibo">📎</button>
                    ) : (
                      <span className="px-2 text-xs text-slate-400" title="Sem arquivo">—</span>
                    )}
                  </div>
                </div>
              ))}
            {doMes.recibos.length > 0 && (
              <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 bg-slate-50 px-4 py-2 text-xs text-slate-600">
                <span>Operação: <b className="tabular-nums">{brl(r.despesas)}</b></span>
                <span>Retiradas: <b className="tabular-nums">{brl(r.retiradas)}</b></span>
                <span>Total: <b className="tabular-nums">{brl(soma(doMes.recibos))}</b></span>
              </div>
            )}
          </div>
        )}

        {!carregando && aba === 'contratos' && (
          <div className="space-y-6">
            <section>
              <div className="mb-2 flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Contratos por cliente</h3>
                  <p className="text-xs text-slate-500">
                    {r.ativos.length} ativo(s) · <b className="tabular-nums">{brl(r.recorrente)}</b>/mês · {brl(r.anual)}/ano
                  </p>
                </div>
              </div>
              {contratosPorCliente.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
                  Nenhum contrato ainda. Cadastre o de cada cliente: serviço, valor mensal, dia do pagamento e data de renovação.
                  <div>
                    <button onClick={() => setModal({ col: 'contratos', registro: null })} className="mt-3 rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-turbo-700">
                      + Novo contrato
                    </button>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {contratosPorCliente.map(([cliente, lista]) => {
                  const cli = mapas.clientes[cliente]
                  const ativo = soma(lista.filter((k) => k.situacao === 'ativo'))
                  return (
                    <div key={cliente} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: cli?.cor || '#94a3b8' }} />
                        <h4 className="min-w-0 flex-1 truncate font-semibold">{cli?.empresa || 'Cliente removido'}</h4>
                        <span className="text-sm font-bold tabular-nums">{brl(ativo)}</span>
                      </div>
                      {lista.map((k) => {
                        const ren = renovacao(k)
                        const sit = situacaoDe(k.situacao)
                        return (
                          <div
                            key={k.id}
                            {...clicavel(() => setModal({ col: 'contratos', registro: k }), { semPapel: true })}
                            className={`cursor-pointer border-b border-slate-100 px-4 py-2.5 last:border-0 hover:bg-slate-50 ${k.situacao === 'encerrado' ? 'opacity-60' : ''}`}
                          >
                            <div className="flex items-center gap-2">
                              <p className="min-w-0 flex-1 truncate text-sm font-medium">{k.servico || 'Contrato'}</p>
                              <span className="text-sm font-semibold tabular-nums">{brl(k.valor)}</span>
                            </div>
                            {(k.itens || []).length > 1 && (
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {k.itens.map((i) => `${i.qtd > 1 ? i.qtd + '× ' : ''}${i.nome} ${brl(i.qtd * i.valor)}`).join(' · ')}
                              </p>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span>todo dia {k.dia}</span>
                              {k.inicio && <span>· desde {dataCurta(k.inicio)}</span>}
                              {k.situacao !== 'ativo' && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sit.cls}`}>{sit.nome}</span>}
                              {ren && k.situacao !== 'encerrado' && (
                                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ren.cls}`} title={`Renovação: ${dataCurta(k.renovacao)}`}>
                                  🔁 {ren.texto}
                                </span>
                              )}
                              {k.arquivo && <span title="Contrato anexado">📎</span>}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Planos e serviços (tabela de preços)</h3>
                  <p className="text-xs text-slate-500">Escolha no contrato e o valor entra sozinho. Mudar aqui vale para contratos novos.</p>
                </div>
                <button onClick={() => setModal({ col: 'servicos', registro: null })} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50">
                  + Plano / serviço
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {(dados.servicos || []).map((sv) => {
                  const linhas = sv.descricao.split('\n').filter(Boolean)
                  return (
                    <div
                      key={sv.id}
                      {...clicavel(() => setModal({ col: 'servicos', registro: sv }))}
                      className={`cursor-pointer rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-slate-400 ${sv.situacao !== 'ativo' ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{sv.nome}</p>
                          <p className="text-xs text-slate-500">{sv.tipo === 'plano' ? 'Plano mensal' : 'Avulso / adicional'}{sv.situacao !== 'ativo' && ' · pausado'}</p>
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{sv.valor ? brl(sv.valor) : 'definir'}</span>
                      </div>
                      {linhas.length > 0 && (
                        <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                          {linhas.slice(0, 4).map((l, i) => <li key={i} className="truncate">• {l}</li>)}
                          {linhas.length > 4 && <li className="text-slate-400">+ {linhas.length - 4} {linhas.length - 4 === 1 ? 'item' : 'itens'}</li>}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Despesas fixas (todo mês)</h3>
                  <p className="text-xs text-slate-500">
                    Operação: <b className="tabular-nums">{brl(r.custoFixo)}</b>/mês
                    {r.retiradaFixa > 0 && <> · Retiradas fixas: <b className="tabular-nums">{brl(r.retiradaFixa)}</b></>}
                  </p>
                </div>
                <button onClick={() => setModal({ col: 'fixas', registro: null })} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50">
                  + Despesa fixa
                </button>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {(dados.fixas || []).length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">Ferramentas, funcionária, DAS, retiradas fixas… cadastre aqui o que se repete todo mês.</p>
                )}
                {dados.fixas.map((x) => (
                  <div
                    key={x.id}
                    {...clicavel(() => setModal({ col: 'fixas', registro: x }))}
                    className={`flex cursor-pointer items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-0 hover:bg-slate-50 ${x.situacao !== 'ativo' ? 'opacity-60' : ''}`}
                  >
                    <span className="w-14 shrink-0 text-xs text-slate-500">dia {x.dia}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{x.descricao}</p>
                      <p className="truncate text-xs text-slate-500">
                        {nomeCategoria(x.categoria)}
                        {x.situacao !== 'ativo' && ` · ${situacaoDe(x.situacao).nome}`}
                      </p>
                    </div>
                    <span className={`text-sm font-semibold tabular-nums ${x.categoria === RETIRADA ? 'text-violet-600' : ''}`}>{brl(x.valor)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      {novo && <Fab rotulo={novo[1]} onClick={() => setModal({ col: aba, registro: null })} />}

      <FinModal
        modal={modal}
        clientes={clientes}
        servicos={dados?.servicos || []}
        mes={mes}
        onClose={() => setModal(null)}
        onErro={tratar}
        onSalvo={(msg) => {
          setModal(null)
          notificar(msg)
          carregar()
        }}
      />
      {dados && (
        <ImportarModal
          aberto={importar}
          onClose={() => setImportar(false)}
          clientes={clientes}
          dados={dados}
          onImportado={(msg) => {
            notificar(msg)
            carregar()
          }}
        />
      )}
      {r && <QuadroPrint aberto={quadro} onClose={() => setQuadro(false)} r={r} mapas={mapas} />}
      {dados && (
        <ConfigModal
          aberto={config}
          config={dados.config}
          onClose={() => setConfig(false)}
          onErro={tratar}
          onSalvo={() => {
            setConfig(false)
            notificar('Metas e caixa salvos')
            carregar()
          }}
        />
      )}
    </div>
  )
}

function ConfigModal({ aberto, config, onClose, onSalvo, onErro }) {
  const [f, setF] = useState({})
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!aberto) return
    const txt = (v) => (v === undefined || v === null ? '' : String(v).replace('.', ','))
    setF({
      caixa_inicial: txt(config.caixa_inicial),
      caixa_desde: config.caixa_desde || '',
      meses_reserva: String(config.meses_reserva ?? 3),
      meta_mensal: txt(config.meta_mensal),
      socios: String(config.socios ?? 3),
    })
    setErro('')
  }, [aberto, config])
  if (!aberto) return null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function salvar(e) {
    e.preventDefault()
    try {
      await api.saveFinConfig({
        caixa_inicial: num(f.caixa_inicial),
        caixa_desde: f.caixa_desde,
        meses_reserva: Number(f.meses_reserva) || 0,
        meta_mensal: num(f.meta_mensal),
        socios: Number(f.socios) || 1,
      })
      onSalvo()
    } catch (err) {
      if (err?.sessaoExpirada) return onErro(err)
      setErro(err.message)
    }
  }

  return (
    <Modal aberto onClose={onClose} titulo="Metas e caixa" largura="max-w-lg">
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        <Campo label="Caixa da empresa (R$)">
          <input className={inputCls} value={f.caixa_inicial} onChange={set('caixa_inicial')} inputMode="decimal" placeholder="0,00" />
        </Campo>
        <Campo label="Saldo do caixa em">
          <input className={inputCls} type="date" value={f.caixa_desde} onChange={set('caixa_desde')} />
        </Campo>
        <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">
          Quanto a empresa tinha guardado nessa data. Daí em diante o app soma o que for recebido e desconta as despesas e retiradas.
        </p>
        <Campo label="Reserva ideal (meses de custos)">
          <input className={inputCls} type="number" min="0" max="24" value={f.meses_reserva} onChange={set('meses_reserva')} />
        </Campo>
        <Campo label="Número de sócios">
          <input className={inputCls} type="number" min="1" max="20" value={f.socios} onChange={set('socios')} />
        </Campo>
        <Campo label="Meta de faturamento mensal (R$)" className="sm:col-span-2">
          <input className={inputCls} value={f.meta_mensal} onChange={set('meta_mensal')} inputMode="decimal" placeholder="Ex.: 8.000,00" />
        </Campo>
        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button>
          <button className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700">Salvar</button>
        </div>
      </form>
    </Modal>
  )
}

function FinModal({ modal, clientes, servicos, mes, onClose, onSalvo, onErro }) {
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
    const txt = (v) => String(v ?? '').replace('.', ',')
    const base = reg
      ? { ...reg, valor: txt(reg.valor), dia: String(reg.dia ?? ''), itens: (reg.itens || []).map((i) => ({ ...i, qtd: String(i.qtd), valor: txt(i.valor) })) }
      : null
    if (col === 'cobrancas') {
      setF(base || { cliente: '', descricao: 'Mensalidade', valor: '', vencimento: diaPadrao, status: 'aberto', pago_em: '', forma: 'Pix', obs: '' })
    } else if (col === 'contratos') {
      setF(base || { cliente: modal.cliente || '', servico: '', valor: '', dia: '10', inicio: hojeISO(), renovacao: '', reajuste: '', situacao: 'ativo', forma: 'Pix', obs: '', itens: [] })
    } else if (col === 'servicos') {
      setF(base || { nome: '', tipo: 'plano', valor: '', descricao: '', situacao: 'ativo', obs: '' })
    } else if (col === 'fixas') {
      setF(base || { descricao: '', categoria: CATEGORIAS_DESPESA[0], valor: '', dia: '10', situacao: 'ativo', obs: '' })
    } else {
      setF(reg ? { ...reg, valor: String(reg.valor).replace('.', ',') } : { descricao: '', categoria: CATEGORIAS_DESPESA[0], valor: '', data: diaPadrao, obs: '' })
    }
  }, [modal, col, reg, mes])

  if (!modal) return null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const total = Math.round((f.itens || []).reduce((t, i) => t + (Number(i.qtd) || 0) * (num(i.valor) || 0), 0) * 100) / 100
  // itens do contrato: o rótulo "serviço" acompanha os nomes dos itens
  const mudarItens = (fn) =>
    setF((x) => {
      const itens = fn(x.itens || [])
      return { ...x, itens, servico: itens.length ? itens.map((i) => (Number(i.qtd) > 1 ? `${i.qtd}× ` : '') + i.nome).join(' + ') : x.servico }
    })
  const setItem = (n, k) => (e) => mudarItens((l) => l.map((i, j) => (j === n ? { ...i, [k]: e.target.value } : i)))
  function addItem(e) {
    const id = e.target.value
    e.target.value = ''
    if (!id) return
    const sv = servicos.find((x) => x.id === id)
    mudarItens((l) => [...l, sv ? { servico: sv.id, nome: sv.nome, descricao: sv.descricao, qtd: '1', valor: String(sv.valor).replace('.', ',') } : { servico: '', nome: '', descricao: '', qtd: '1', valor: '' }])
  }
  const temArquivo = reg && (col === 'cobrancas' ? reg.comprovante : reg.arquivo) && !remover

  async function salvar(e) {
    e.preventDefault()
    const itens = col === 'contratos' ? (f.itens || []).map((i) => ({ servico: i.servico || '', nome: i.nome.trim(), descricao: i.descricao || '', qtd: Number(i.qtd) || 1, valor: num(i.valor) })) : null
    if (itens?.some((i) => !i.nome)) return setErro('Dê um nome para cada item do contrato.')
    if (itens?.some((i) => !(i.valor >= 0))) return setErro('Confira o valor dos itens.')
    const valor = itens?.length ? total : num(f.valor)
    if (!(valor >= 0) || (!itens?.length && f.valor === '')) return setErro('Informe o valor.')
    if ((col === 'cobrancas' || col === 'contratos') && !f.cliente) return setErro('Escolha o cliente.')
    if ((col === 'recibos' || col === 'fixas') && !f.descricao?.trim()) return setErro('Descreva a despesa.')
    if (col === 'servicos' && !f.nome?.trim()) return setErro('Dê um nome ao plano ou serviço.')
    const dia = Number(f.dia)
    if ((col === 'contratos' || col === 'fixas') && !(Number.isInteger(dia) && dia >= 1 && dia <= 31)) return setErro('O dia do pagamento vai de 1 a 31.')
    setSalvando(true)
    setErro('')
    try {
      const campos = {
        cobrancas: ['cliente', 'descricao', 'vencimento', 'status', 'pago_em', 'forma', 'obs'],
        recibos: ['descricao', 'categoria', 'data', 'obs'],
        contratos: ['cliente', 'servico', 'dia', 'inicio', 'renovacao', 'reajuste', 'situacao', 'forma', 'obs'],
        fixas: ['descricao', 'categoria', 'dia', 'situacao', 'obs'],
        servicos: ['nome', 'tipo', 'descricao', 'situacao', 'obs'],
      }[col]
      const dados = Object.fromEntries(campos.map((k) => [k, f[k] ?? '']))
      dados.valor = valor
      if (itens) dados.itens = JSON.stringify(itens)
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

  const titulo = {
    cobrancas: reg ? 'Editar cobrança' : 'Nova cobrança',
    recibos: reg ? 'Editar despesa' : 'Nova despesa / recibo',
    contratos: reg ? 'Editar contrato' : 'Novo contrato',
    fixas: reg ? 'Editar despesa fixa' : 'Nova despesa fixa',
    servicos: reg ? 'Editar plano / serviço' : 'Novo plano / serviço',
  }[col]
  const opcoesCategoria = CATEGORIAS_DESPESA.map((x) => <option key={x} value={x}>{nomeCategoria(x)}</option>)
  const campoSituacao = (
    <Campo label="Situação">
      <select className={inputCls} value={f.situacao} onChange={set('situacao')}>
        {SITUACOES.filter((x) => col === 'contratos' || x.id !== 'encerrado').map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
      </select>
    </Campo>
  )
  const ren = col === 'contratos' && f.renovacao ? renovacao(f) : null

  return (
    <Modal aberto onClose={onClose} titulo={titulo} largura="max-w-lg">
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        {col === 'contratos' && (
          <>
            <Campo label="Cliente *" className="sm:col-span-2">
              <select className={inputCls} value={f.cliente} onChange={set('cliente')}>
                <option value="">Selecione…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
              </select>
            </Campo>
            <div className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">Planos e serviços do contrato</span>
                {(f.itens || []).length > 0 && <span className="text-sm font-bold tabular-nums text-slate-900">{brl(total)}/mês</span>}
              </div>
              <div className="space-y-2">
                {(f.itens || []).map((i, n) => (
                  <div key={n} className="rounded-lg bg-slate-50 p-2">
                    <div className="flex items-center gap-2">
                      <input className={`${inputCls} min-w-0 flex-1`} value={i.nome} onChange={setItem(n, 'nome')} placeholder="Nome do item" aria-label="Nome do item" />
                      <button type="button" onClick={() => mudarItens((l) => l.filter((_, j) => j !== n))} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200" aria-label={`Remover ${i.nome || 'item'}`}>
                        ✕
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      <label className="flex items-center gap-1">
                        Qtd
                        <input className={`${inputCls} !w-16 shrink-0`} type="number" min="1" max="999" value={i.qtd} onChange={setItem(n, 'qtd')} aria-label="Quantidade" />
                      </label>
                      <span>×</span>
                      <label className="flex min-w-0 flex-1 items-center gap-1">
                        R$
                        <input className={`${inputCls} min-w-0`} value={i.valor} onChange={setItem(n, 'valor')} inputMode="decimal" placeholder="0,00" aria-label="Valor unitário" />
                      </label>
                      <span className="shrink-0 font-semibold tabular-nums text-slate-700">= {brl((Number(i.qtd) || 0) * (num(i.valor) || 0))}</span>
                    </div>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-sky-700">O que está incluso</summary>
                      <textarea className={`${inputCls} mt-1 min-h-20 text-xs`} value={i.descricao} onChange={setItem(n, 'descricao')} placeholder="Um item por linha" />
                    </details>
                  </div>
                ))}
              </div>
              <select className={`${inputCls} mt-2`} defaultValue="" onChange={addItem} aria-label="Adicionar plano ou serviço">
                <option value="">+ Adicionar plano ou serviço…</option>
                <optgroup label="Planos">
                  {servicos.filter((x) => x.tipo === 'plano' && x.situacao === 'ativo').map((x) => <option key={x.id} value={x.id}>{x.nome} — {brl(x.valor)}</option>)}
                </optgroup>
                <optgroup label="Avulsos / adicionais">
                  {servicos.filter((x) => x.tipo === 'avulso' && x.situacao === 'ativo').map((x) => <option key={x.id} value={x.id}>{x.nome}{x.valor ? ` — ${brl(x.valor)}` : ''}</option>)}
                  <option value="_avulso">Item avulso (digitar nome e valor)</option>
                </optgroup>
              </select>
              {(f.itens || []).length === 0 && <p className="mt-1 text-xs text-slate-400">Ou deixe sem itens e digite o valor abaixo.</p>}
            </div>
            <Campo label="Nome do serviço (aparece na cobrança e no quadro)" className="sm:col-span-2">
              <input className={inputCls} value={f.servico} onChange={set('servico')} placeholder="Plano Crescimento + Encarte" />
            </Campo>
            <Campo label="Valor mensal (R$) *">
              {(f.itens || []).length > 0 ? (
                <div className={`${inputCls} bg-slate-50 font-semibold tabular-nums`} aria-live="polite">{brl(total)} <span className="text-xs font-normal text-slate-500">(soma dos itens)</span></div>
              ) : (
                <input className={inputCls} value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder="997,00" />
              )}
            </Campo>
            <Campo label="Dia do pagamento *">
              <input className={inputCls} type="number" min="1" max="31" value={f.dia} onChange={set('dia')} />
            </Campo>
            <Campo label="Início do contrato">
              <input className={inputCls} type="date" value={f.inicio} onChange={set('inicio')} />
            </Campo>
            <Campo label="Data de renovação">
              <input className={inputCls} type="date" value={f.renovacao} onChange={set('renovacao')} />
              {ren && <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${ren.cls}`}>{ren.texto}</span>}
            </Campo>
            <Campo label="Reajuste combinado" className="sm:col-span-2">
              <input className={inputCls} value={f.reajuste} onChange={set('reajuste')} placeholder="Ex.: IPCA a cada 12 meses, +10% na renovação…" />
            </Campo>
            {campoSituacao}
            <Campo label="Forma de pagamento">
              <select className={inputCls} value={f.forma} onChange={set('forma')}>
                <option value="">—</option>
                {FORMAS_PAGAMENTO.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
          </>
        )}
        {col === 'servicos' && (
          <>
            <Campo label="Nome *" className="sm:col-span-2">
              <input className={inputCls} value={f.nome} onChange={set('nome')} placeholder="Ex.: Plano Turbo, Encarte, Vídeo extra…" autoFocus={focoAuto && (!reg)} />
            </Campo>
            <Campo label="Tipo">
              <select className={inputCls} value={f.tipo} onChange={set('tipo')}>
                <option value="plano">Plano mensal</option>
                <option value="avulso">Avulso / adicional</option>
              </select>
            </Campo>
            <Campo label="Valor (R$) *">
              <input className={inputCls} value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder="1.497,00" />
            </Campo>
            <Campo label="O que está incluso (um item por linha)" className="sm:col-span-2">
              <textarea className={`${inputCls} min-h-40`} value={f.descricao} onChange={set('descricao')} />
            </Campo>
            <Campo label="Situação">
              <select className={inputCls} value={f.situacao} onChange={set('situacao')}>
                <option value="ativo">Ativo (aparece no contrato)</option>
                <option value="pausado">Pausado (escondido)</option>
              </select>
            </Campo>
            <p className="self-end text-xs text-slate-500">Mudar o preço aqui não altera os contratos que já existem.</p>
          </>
        )}
        {col === 'fixas' && (
          <>
            <Campo label="Descrição *" className="sm:col-span-2">
              <input className={inputCls} value={f.descricao} onChange={set('descricao')} placeholder="Ex.: ChatGPT Plus, funcionária, DAS do MEI…" autoFocus={focoAuto && (!reg)} />
            </Campo>
            <Campo label="Categoria" className="sm:col-span-2">
              <select className={inputCls} value={f.categoria} onChange={set('categoria')}>{opcoesCategoria}</select>
            </Campo>
            <Campo label="Valor (R$) *">
              <input className={inputCls} value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder="100,00" />
            </Campo>
            <Campo label="Dia do pagamento *">
              <input className={inputCls} type="number" min="1" max="31" value={f.dia} onChange={set('dia')} />
            </Campo>
            {campoSituacao}
          </>
        )}
        {col === 'cobrancas' && (
          <>
            <Campo label="Cliente *" className="sm:col-span-2">
              <select className={inputCls} value={f.cliente} onChange={set('cliente')}>
                <option value="">Selecione…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
              </select>
            </Campo>
            <Campo label="Puxar da tabela de preços (opcional)" className="sm:col-span-2">
              <select
                className={inputCls}
                defaultValue=""
                onChange={(e) => {
                  const sv = servicos.find((x) => x.id === e.target.value)
                  e.target.value = ''
                  if (sv) setF((x) => ({ ...x, descricao: sv.nome, valor: sv.valor ? String(sv.valor).replace('.', ',') : x.valor }))
                }}
              >
                <option value="">Escolher serviço…</option>
                {servicos.filter((x) => x.situacao === 'ativo').map((x) => <option key={x.id} value={x.id}>{x.nome}{x.valor ? ` — ${brl(x.valor)}` : ''}</option>)}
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
        )}
        {col === 'recibos' && (
          <>
            <Campo label="Descrição *" className="sm:col-span-2">
              <input className={inputCls} value={f.descricao} onChange={set('descricao')} placeholder="Ex.: Canva Pro, DAS, freela de vídeo, retirada…" autoFocus={focoAuto && (!reg)} />
            </Campo>
            <Campo label="Categoria">
              <select className={inputCls} value={f.categoria} onChange={set('categoria')}>{opcoesCategoria}</select>
            </Campo>
            <Campo label="Valor (R$) *">
              <input className={inputCls} value={f.valor} onChange={set('valor')} inputMode="decimal" placeholder="34,90" />
            </Campo>
            <Campo label="Data *">
              <input className={inputCls} type="date" value={f.data} onChange={set('data')} required />
            </Campo>
          </>
        )}

        <div className={`sm:col-span-2 ${col === 'servicos' ? 'hidden' : ''}`}>
          <span className="mb-1 block text-xs font-medium text-slate-600">
            {{ cobrancas: 'Comprovante (PDF ou imagem)', recibos: 'Recibo / nota (PDF ou imagem)', contratos: 'Contrato assinado (PDF ou imagem)', fixas: 'Anexo (opcional)' }[col]}
          </span>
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
          <p className="mt-1 text-xs text-slate-400">Até 10 MB. Só quem tem acesso ao Financeiro abre.</p>
        </div>
        <Campo label={col === 'contratos' ? 'Detalhes do contrato (fidelidade, multa, o que está incluso, combinados…)' : 'Observações'} className="sm:col-span-2">
          <textarea className={`${inputCls} ${col === 'contratos' ? 'min-h-24' : 'min-h-16'}`} value={f.obs} onChange={set('obs')} />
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
            <button disabled={salvando} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-50">
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
