// Financeiro → Visão geral (painel do mês) e o quadro limpo para tirar print
import { brl, dataCurta, nomeMes } from '../lib/constants'
import { Modal, clicavel } from './ui'

const ROTULO = {
  pago: { nome: 'Recebido', cls: 'bg-emerald-100 text-emerald-700' },
  aberto: { nome: 'Em aberto', cls: 'bg-amber-100 text-amber-700' },
  atrasado: { nome: 'Atrasado', cls: 'bg-red-100 text-red-700' },
  previsto: { nome: 'Previsto', cls: 'bg-slate-100 text-slate-600' },
}
const curto = (v) => (v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : brl(v))
const dia = (iso) => iso.slice(8, 10)

export function Kpi({ titulo, valor, cor = '', detalhe }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm last:col-span-2 md:p-4 md:last:col-span-1">
      <p className="truncate text-xs font-medium text-slate-500">{titulo}</p>
      <p className={`mt-1 truncate text-base font-bold tabular-nums sm:text-lg md:text-xl ${cor}`}>{valor}</p>
      {detalhe && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{detalhe}</p>}
    </div>
  )
}

function Bloco({ titulo, acao, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  )
}

function Barra({ pct, cor = 'bg-sky-500' }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

export function VisaoGeral({ r, mes, mapas, onAbrirContrato, onIrPara, onConfig }) {
  const nome = (id) => mapas.clientes[id]?.empresa || 'Cliente removido'
  const maxHist = Math.max(1, ...r.historico.map((h) => Math.max(h.recebido, h.despesas + h.retiradas)))
  const semContratos = r.ativos.length === 0

  return (
    <div className="grid items-start gap-3 lg:grid-cols-3">
      {semContratos && (
        <div className="rounded-xl border border-sky-100 bg-sky-50 p-4 text-sm lg:col-span-3">
          <p className="font-semibold text-sky-800">Comece cadastrando os contratos</p>
          <p className="mt-1 text-slate-600">
            Em <b>Contratos</b>, cadastre o contrato de cada cliente (valor, dia do pagamento e data de renovação) e as despesas fixas. Daí em
            diante o painel se monta sozinho e o botão <b>⚡ Gerar mês</b> cria as cobranças de cada mês.
          </p>
          <button onClick={() => onIrPara('contratos')} className="mt-3 rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-turbo-700">
            Ir para Contratos
          </button>
        </div>
      )}

      {/* Calendário de recebimentos, dia por dia, empresa por empresa */}
      <Bloco
        className="lg:col-span-2 lg:row-span-2"
        titulo={`Recebimentos de ${nomeMes(mes)}`}
        acao={r.projecao && r.calendario.length > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">previsão pelos contratos</span>}
      >
        {r.calendario.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Nada previsto para este mês.</p>}
        <div className="space-y-3">
          {r.calendario.map((g) => (
            <div key={g.data} className="overflow-hidden rounded-lg border border-slate-200">
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2">
                <span className="text-sm font-bold">
                  Dia {dia(g.data)} <span className="font-normal text-slate-500">· {g.itens.length} {g.itens.length === 1 ? 'empresa' : 'empresas'}</span>
                </span>
                <span className="text-sm font-bold tabular-nums">{brl(g.total)}</span>
              </div>
              {g.itens.map((i) => (
                <div key={i.id} className="flex items-center gap-3 border-t border-slate-100 px-3 py-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: mapas.clientes[i.cliente]?.cor || '#94a3b8' }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{nome(i.cliente)}</p>
                    <p className="truncate text-xs text-slate-500">{i.servico || 'Mensalidade'}</p>
                  </div>
                  <span className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline ${ROTULO[i.status].cls}`}>{ROTULO[i.status].nome}</span>
                  <span className="text-sm font-semibold tabular-nums">{brl(i.valor)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        {r.calendario.length > 0 && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
            <span className="text-sm font-semibold">Total do mês</span>
            <span className="text-base font-bold tabular-nums">{brl(r.previsto)}</span>
          </div>
        )}
      </Bloco>

      {/* Resultado do mês */}
      <Bloco titulo="Resultado do mês">
        <dl className="space-y-2 text-sm">
          <Linha nome="Recebido" valor={r.recebido} cor="text-emerald-700" />
          <Linha nome="− Despesas da operação" valor={r.despesas} />
          <Linha nome="= Sobra" valor={r.sobra} forte />
          <Linha nome="− Retiradas dos sócios" valor={r.retiradas} />
          <Linha nome="= Fica na empresa" valor={r.ficaNaEmpresa} forte cor={r.ficaNaEmpresa < 0 ? 'text-red-600' : ''} />
        </dl>
        <p className="mt-3 text-xs text-slate-400">Retirada = despesa na categoria “Pró-labore”.</p>
      </Bloco>

      {/* Caixa e reserva */}
      <Bloco titulo="Caixa e reserva" acao={<button onClick={onConfig} className="text-xs text-sky-700 underline">ajustar</button>}>
        <p className="text-xs text-slate-500">Caixa da empresa hoje</p>
        <p className={`text-xl font-bold tabular-nums ${r.caixa < 0 ? 'text-red-600' : ''}`}>{brl(r.caixa)}</p>
        {r.metaReserva > 0 ? (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Reserva de {r.mesesReserva} {r.mesesReserva === 1 ? 'mês' : 'meses'} de custos</span>
              <span className="tabular-nums">{brl(r.metaReserva)}</span>
            </div>
            <Barra pct={(r.caixa / r.metaReserva) * 100} cor={r.caixa >= r.metaReserva ? 'bg-emerald-500' : 'bg-sky-500'} />
            <p className="text-xs text-slate-500">
              {r.caixa >= r.metaReserva ? '✅ Reserva completa' : `Faltam ${brl(r.metaReserva - r.caixa)}`}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400">Cadastre as despesas fixas para calcular a reserva ideal.</p>
        )}
      </Bloco>

      {/* Faturamento recorrente e meta */}
      <Bloco titulo="Faturamento recorrente" acao={<button onClick={onConfig} className="text-xs text-sky-700 underline">meta</button>}>
        <p className="text-xl font-bold tabular-nums">{brl(r.recorrente)}<span className="text-sm font-normal text-slate-500"> /mês</span></p>
        <p className="text-xs text-slate-500">
          {r.ativos.length} contrato(s) ativo(s) · {brl(r.anual)} por ano
        </p>
        {r.metaMensal > 0 && (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Meta: {brl(r.metaMensal)}</span>
              <span>{Math.round((r.recorrente / r.metaMensal) * 100)}%</span>
            </div>
            <Barra pct={(r.recorrente / r.metaMensal) * 100} cor={r.recorrente >= r.metaMensal ? 'bg-emerald-500' : 'bg-sky-500'} />
            <p className="text-xs text-slate-500">{r.recorrente >= r.metaMensal ? '🎯 Meta batida!' : `Faltam ${brl(r.metaMensal - r.recorrente)} por mês`}</p>
          </div>
        )}
      </Bloco>

      {/* Sobra prevista e divisão entre sócios */}
      <Bloco titulo="Quanto sobra por mês (previsão)">
        <dl className="space-y-2 text-sm">
          <Linha nome="Contratos ativos" valor={r.recorrente} />
          <Linha nome="− Despesas fixas" valor={r.custoFixo} />
          <Linha nome="= Sobra prevista" valor={r.sobraPrevista} forte cor={r.sobraPrevista < 0 ? 'text-red-600' : ''} />
        </dl>
        {r.sobraPrevista > 0 && (
          <p className="mt-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
            Se tudo fosse dividido entre {r.socios} sócios: <b className="tabular-nums">{brl(r.porSocio)}</b> cada. O ideal é retirar menos que isso e guardar o resto na reserva.
            {r.retiradaFixa > 0 && <> Retiradas fixas cadastradas: <b>{brl(r.retiradaFixa)}</b>.</>}
          </p>
        )}
      </Bloco>

      {/* Peso de cada cliente */}
      <Bloco titulo="Peso de cada cliente" className="lg:col-span-1">
        {r.participacao.length === 0 && <p className="text-sm text-slate-500">Sem contratos ativos.</p>}
        <div className="space-y-2.5">
          {r.participacao.map((p) => (
            <div key={p.cliente}>
              <div className="flex justify-between gap-2 text-xs">
                <span className="truncate font-medium">{nome(p.cliente)}</span>
                <span className="shrink-0 tabular-nums text-slate-500">
                  {brl(p.valor)} · <b className="text-slate-700">{p.pct.toFixed(0)}%</b>
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${p.pct}%`, background: mapas.clientes[p.cliente]?.cor || '#94a3b8' }} />
              </div>
            </div>
          ))}
        </div>
        {r.participacao[0]?.pct >= 40 && (
          <p className="mt-3 text-xs text-amber-700">⚠️ {nome(r.participacao[0].cliente)} sozinho é {r.participacao[0].pct.toFixed(0)}% do faturamento.</p>
        )}
      </Bloco>

      {/* Renovações */}
      <Bloco titulo="Renovações de contrato (próximos 60 dias)">
        {r.renovacoes.length === 0 && <p className="text-sm text-slate-500">Nenhuma renovação nos próximos 60 dias.</p>}
        <div className="space-y-2">
          {r.renovacoes.map((k) => (
            <div key={k.id} {...clicavel(() => onAbrirContrato(k))} className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{nome(k.cliente)}</p>
                <p className="truncate text-xs text-slate-500">
                  {dataCurta(k.renovacao)} · {k.servico || 'Contrato'}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${k.ren.cls}`}>{k.ren.texto}</span>
            </div>
          ))}
        </div>
      </Bloco>

      {/* Últimos 6 meses */}
      <Bloco titulo="Últimos 6 meses" className="lg:col-span-1">
        <div className="flex h-36 items-end gap-2">
          {r.historico.map((h) => (
            <div key={h.mes} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex h-full w-full items-end justify-center gap-0.5">
                <div className="w-1/2 max-w-4 rounded-t bg-emerald-500" style={{ height: `${(h.recebido / maxHist) * 100}%` }} title={`Recebido: ${brl(h.recebido)}`} />
                <div className="w-1/2 max-w-4 rounded-t bg-slate-400" style={{ height: `${((h.despesas + h.retiradas) / maxHist) * 100}%` }} title={`Saídas: ${brl(h.despesas + h.retiradas)}`} />
              </div>
              <span className={`text-[10px] ${h.mes === mes ? 'font-bold text-slate-700' : 'text-slate-500'}`}>{nomeMes(h.mes).slice(0, 3)}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> Recebido</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-400" /> Saídas</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Média recebida: <b className="tabular-nums text-slate-700">{curto(r.historico.reduce((t, h) => t + h.recebido, 0) / 6)}</b> por mês
        </p>
      </Bloco>
    </div>
  )
}

function Linha({ nome, valor, forte, cor = '' }) {
  return (
    <div className={`flex justify-between gap-2 ${forte ? 'border-t border-slate-100 pt-2 font-semibold' : 'text-slate-600'}`}>
      <dt>{nome}</dt>
      <dd className={`tabular-nums ${cor}`}>{brl(valor)}</dd>
    </div>
  )
}

// Quadro "tudo mesclado" para tirar print e mandar no grupo. Sempre com as cores da marca (igual no claro e no escuro).
export function QuadroPrint({ aberto, onClose, r, mapas }) {
  if (!aberto) return null
  const porDia = {}
  for (const k of r.ativos) (porDia[k.dia] ||= []).push(k)
  const dias = Object.keys(porDia)
    .map(Number)
    .sort((a, b) => a - b)
  const nome = (id) => mapas.clientes[id]?.empresa || 'Cliente'
  return (
    <Modal aberto onClose={onClose} titulo="Quadro para print" largura="max-w-md">
      <div className="tema-fixo p-3 sm:p-4">
        <div className="overflow-hidden rounded-2xl bg-ink-900 text-white shadow-lg" data-quadro>
          <div className="px-5 pb-4 pt-5 text-center">
            <p className="text-[11px] font-semibold tracking-[0.25em] text-turbo-400">TURBINE TECH</p>
            <p className="mt-1 text-xs uppercase tracking-wider text-slate-300">Faturamento mensal</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums">{brl(r.recorrente)}</p>
            <p className="mt-1 text-xs text-slate-400">{r.ativos.length} contratos ativos</p>
          </div>
          <div className="space-y-3 px-4 pb-4">
            {dias.length === 0 && <p className="py-4 text-center text-sm text-slate-400">Nenhum contrato ativo cadastrado.</p>}
            {dias.map((d) => (
              <div key={d} className="overflow-hidden rounded-xl bg-ink-800">
                <div className="flex items-center justify-between bg-turbo-500 px-3 py-1.5">
                  <span className="text-sm font-extrabold">DIA {String(d).padStart(2, '0')}</span>
                  <span className="text-sm font-bold tabular-nums">{brl(porDia[d].reduce((t, k) => t + Number(k.valor), 0))}</span>
                </div>
                {porDia[d].map((k) => (
                  <div key={k.id} className="flex items-center justify-between gap-3 border-t border-white/5 px-3 py-2 first:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold uppercase">{nome(k.cliente)}</p>
                      <p className="truncate text-xs text-slate-400">{k.servico || 'Mensalidade'}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(k.valor)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-px bg-white/10 text-center">
            <div className="bg-ink-900 px-3 py-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Total mensal</p>
              <p className="text-lg font-extrabold tabular-nums text-turbo-400">{brl(r.recorrente)}</p>
            </div>
            <div className="bg-ink-900 px-3 py-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Projeção anual</p>
              <p className="text-lg font-extrabold tabular-nums">{brl(r.anual)}</p>
            </div>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-slate-500">Tire o print desta tela para mandar no grupo.</p>
      </div>
    </Modal>
  )
}
