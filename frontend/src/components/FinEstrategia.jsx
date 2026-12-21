import { lerDinheiro } from '../lib/dinheiro'
import { useEffect, useMemo, useState } from 'react'
import { CATEGORIAS_DESPESA, RETIRADA, brl, dataCurta, hojeISO, mesISO, nomeMes, somaMes } from '../lib/constants'
import {
  ALIQUOTA_SIMPLES,
  CATEGORIA_IMPOSTO,
  POTES,
  TETO_MEI,
  diasAte,
  dividir,
  encherObjetivos,
  gastosPorCategoria,
  mediaCategoria,
  projetar,
  reservaAntesDoMes,
  saldos,
  soma,
} from '../lib/financas'
import { Campo, Modal, inputCls } from './ui'

// Aba "🎯 Estratégia" do Financeiro (só CEOs). Ideias de apps do mercado:
// - divisão da sobra em % e revisão a cada 3 meses (método Profit First);
// - potes com saldo, onde cada real tem destino (YNAB / contas separadas do Profit First);
// - limite de gasto por categoria com barra âmbar em 80% e vermelha ao estourar (Mobills / Organizze);
// - objetivos com barra de progresso e "faltam N meses" (Objetivos do Mobills / Nubank).
// Todas as contas ficam em lib/financas.js.

const COR = { despesas: 'bg-slate-400', socios: 'bg-turbo-600', reserva: 'bg-sky-600', reinvest: 'bg-emerald-600', impostos: 'bg-violet-600' }
const DESTINO = { socios: 'os sócios', reinvest: 'o reinvestimento', reserva: 'a reserva' }
const RITMOS = [
  [0, 'Sem cliente novo'],
  [3, '1 a cada 3 meses'],
  [2, '1 a cada 2 meses'],
  [1, '1 por mês'],
]
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const CATS = CATEGORIAS_DESPESA.filter((c) => c !== RETIRADA)
const num = (v) => lerDinheiro(v) || 0
const txt = (v) => (v ? String(Math.round(v * 100) / 100).replace('.', ',') : '')
const PCTS = [
  ['pct_socios', 'Sócios (todos juntos)', 'accent-turbo-600'],
  ['pct_reserva', 'Reserva', 'accent-sky-600'],
  ['pct_reinvest', 'Reinvestimento', 'accent-emerald-600'],
  ['pct_impostos', 'Impostos (guardar para o futuro)', 'accent-violet-600'],
]
const somaPct = (e) => PCTS.reduce((t, [k]) => t + (Number(e[k]) || 0), 0)
const botao = 'rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50'
const principal = 'rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-40'

function Bloco({ titulo, acao, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  )
}

function BarraDivisao({ partes, total }) {
  if (!(total > 0)) return null
  return (
    <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100" role="img" aria-label={partes.map((p) => `${p.nome} ${brl(p.valor)}`).join(', ')}>
      {partes.map((p) => (p.valor > 0 ? <div key={p.nome} className={p.cor} style={{ width: `${Math.min(100, (p.valor / total) * 100)}%` }} /> : null))}
    </div>
  )
}

function Fatia({ cor, nome, valor, detalhe, destaque }) {
  return (
    <div className={`min-w-0 rounded-lg bg-slate-50 p-3 ${destaque ? 'col-span-2 sm:col-span-1' : ''}`}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${cor}`} aria-hidden />
        {nome}
      </p>
      <p className={`mt-1 font-bold tabular-nums ${destaque ? 'text-xl' : 'text-lg'}`}>{brl(valor)}</p>
      {detalhe && <p className="text-xs text-slate-500">{detalhe}</p>}
    </div>
  )
}

function Progresso({ valor, total, cor }) {
  const pct = total > 0 ? Math.min(100, (valor / total) * 100) : 0
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

function proximaRetirada(dia) {
  const hoje = hojeISO()
  const noMes = (m) => {
    const [y, mm] = m.split('-').map(Number)
    const ult = new Date(y, mm, 0).getDate()
    return `${m}-${String(Math.min(dia, ult)).padStart(2, '0')}`
  }
  const esta = noMes(mesISO())
  return esta >= hoje ? esta : noMes(somaMes(mesISO(), 1))
}
const somaMesesData = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  const x = new Date(y, m - 1 + n, d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export function Estrategia({ r, est, mes, recibos, acao }) {
  const socios = r.socios
  const impostoFixo = soma(r.fixasAtivas.filter((x) => x.categoria === CATEGORIA_IMPOSTO))
  const ticketPadrao = r.ativos.length ? Math.round(r.recorrente / r.ativos.length) : 1000
  const salvarEst = (dados, msg) => acao((api) => api.saveEstrategia(dados), msg)

  const [modo, setModo] = useState('planejado')
  const [regras, setRegras] = useState(false)
  const [movimento, setMovimento] = useState(null) // { pote, sentido }
  const [verMov, setVerMov] = useState(false)
  const [limitesAberto, setLimitesAberto] = useState(false)
  const [objetivo, setObjetivo] = useState(null) // {} novo | objetivo
  const [comprar, setComprar] = useState(null)
  const [sim, setSim] = useState(null)
  const [ritmo, setRitmo] = useState(3)
  const [ticket, setTicket] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  const base = useMemo(
    () => ({ fat: txt(r.recorrente), gasto: '', pct_socios: est.pct_socios, pct_reserva: est.pct_reserva, pct_reinvest: est.pct_reinvest, pct_impostos: est.pct_impostos || 0 }),
    [r.recorrente, est],
  )
  useEffect(() => setSim(base), [base])
  const s = sim || base

  // ---- Potes
  const saldo = saldos(est.movimentos, est)
  const reservaCheia = r.metaReserva > 0 && saldo.reserva >= r.metaReserva

  // ---- Este mês
  const planejado = { entra: r.recorrente, sai: r.custoFixo }
  const realizado = { entra: r.recebido, sai: r.despesas }
  const atual = modo === 'planejado' ? planejado : realizado
  const cheiaAntes = r.metaReserva > 0 && reservaAntesDoMes(est.movimentos, est, mes) >= r.metaReserva
  const div = dividir(atual.entra - atual.sai, est, socios, cheiaAntes)
  const divPlan = dividir(planejado.entra - planejado.sai, est, socios, cheiaAntes)
  const divReal = dividir(realizado.entra - realizado.sai, est, socios, cheiaAntes)
  const guardadoMes = (est.movimentos || []).filter((m) => m.mes === mes)
  const faltaReserva = Math.max(0, r.metaReserva - saldo.reserva)
  const mesesFalta = divPlan.res > 0 ? Math.ceil(faltaReserva / divPlan.res) : null

  // ---- Limites e objetivos
  const categorias = gastosPorCategoria(
    recibos.filter((x) => x.data.startsWith(mes)),
    est.limites || {},
    CATS,
  )
  const objetivos = encherObjetivos(est.objetivos, saldo.reinvest, dividir(planejado.entra - planejado.sai, est, socios, reservaCheia).rei)
  const concluidos = (est.objetivos || []).filter((o) => o.feito_em)

  // ---- Avisos
  const avisos = []
  const ret = proximaRetirada(est.dia_retirada || 10)
  const nRet = diasAte(ret)
  avisos.push({
    nivel: nRet <= 2 ? 'atencao' : 'info',
    texto: nRet === 0 ? `💸 Hoje é dia da retirada dos sócios: ${brl(divPlan.porSocio)} para cada um.` : `💸 Retirada dos sócios em ${nRet} dia(s) (${dataCurta(ret)}): ${brl(divPlan.porSocio)} para cada um.`,
  })
  for (const c of categorias) {
    if (c.nivel === 'estourou') avisos.push({ nivel: 'alerta', texto: `🚨 ${c.categoria}: gastou ${brl(c.gasto)}, passou ${brl(c.gasto - c.limite)} do limite do mês.` })
    else if (c.nivel === 'atencao') avisos.push({ nivel: 'atencao', texto: `🟡 ${c.categoria}: já usou ${Math.round(c.pct)}% do limite (${brl(c.gasto)} de ${brl(c.limite)}).` })
  }
  if (!est.revisado_em) avisos.push({ nivel: 'info', texto: '🔁 Salve as porcentagens no "E se…?" para começar a contar a revisão de 3 em 3 meses.' })
  else {
    const prox = somaMesesData(est.revisado_em, 3)
    avisos.push(
      diasAte(prox) <= 0
        ? { nivel: 'atencao', texto: `🔁 Hora de revisar as porcentagens (última revisão em ${dataCurta(est.revisado_em)}).` }
        : { nivel: 'info', texto: `🔁 Próxima revisão das porcentagens em ${dataCurta(prox)}.` },
    )
  }
  if (r.recorrente > TETO_MEI) avisos.push({ nivel: 'alerta', texto: `⚠️ O faturamento dos contratos (${brl(r.recorrente)}/mês) passou do teto do MEI (${brl(TETO_MEI)}/mês). Fale com o contador.` })
  else if (r.recorrente >= TETO_MEI * 0.85) avisos.push({ nivel: 'atencao', texto: `⚠️ Vocês estão a ${brl(TETO_MEI - r.recorrente)} do teto do MEI. Planeje a mudança com o contador.` })
  if (planejado.entra > 0 && planejado.entra - planejado.sai <= 0) avisos.push({ nivel: 'alerta', texto: '⚠️ As despesas fixas estão maiores que o faturamento: não sobra nada para dividir.' })

  // ---- E se…?
  const simEst = { ...est, pct_socios: s.pct_socios, pct_reserva: s.pct_reserva, pct_reinvest: s.pct_reinvest, pct_impostos: s.pct_impostos }
  const simDiv = dividir(num(s.fat) - planejado.sai - num(s.gasto), simEst, socios, cheiaAntes)
  const totalPct = somaPct(s)
  const pctMudou = PCTS.some(([k]) => (s[k] || 0) !== (est[k] || 0))
  const simMudou = pctMudou || num(s.fat) !== Math.round(r.recorrente * 100) / 100 || num(s.gasto) !== 0

  // ---- 12 meses
  const proj = projetar({
    faturamento: num(s.fat),
    custo: r.custoFixo - impostoFixo + num(s.gasto),
    impostoFixo,
    ticket: ticket === '' ? ticketPadrao : num(ticket),
    cada: ritmo,
    est: simEst,
    socios,
    reserva: saldo.reserva,
    mesesReserva: r.mesesReserva,
  })
  const fim = proj[11]
  const maxSocio = Math.max(1, ...proj.map((p) => p.porSocio))
  const passaTeto = proj.find((p) => !p.mei)
  const reservaBate = proj.find((p) => p.desviou)
  const somaAno = proj.reduce((t, p) => t + p.porSocio, 0)

  async function rodar(fn, msg) {
    setOcupado(true)
    setErro('')
    try {
      await acao(fn, msg)
    } catch (err) {
      setErro(err?.message || 'Algo deu errado.')
    } finally {
      setOcupado(false)
    }
  }

  const corAviso = { info: 'border-slate-200 bg-white text-slate-700', atencao: 'border-amber-300 bg-amber-50 text-amber-800', alerta: 'border-red-300 bg-red-50 text-red-700' }
  const variacao = (novo, velho) => {
    const d = novo - velho
    if (Math.abs(d) < 0.5) return <span className="text-slate-500">igual</span>
    return <span className={d > 0 ? 'text-emerald-700' : 'text-red-600'}>{d > 0 ? '+' : '−'}{brl(Math.abs(d))}</span>
  }
  const corLimite = { ok: 'bg-emerald-600', atencao: 'bg-amber-500', estourou: 'bg-red-500', livre: 'bg-slate-400' }
  const temImpostos = (est.pct_impostos || 0) > 0 || saldo.impostos !== 0

  return (
    <div className="space-y-4">
      {erro && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {erro}
        </p>
      )}
      {/* Avisos */}
      <ul className="grid gap-2 md:grid-cols-2">
        {avisos.map((a) => (
          <li key={a.texto} className={`rounded-lg border px-3 py-2 text-sm ${corAviso[a.nivel]}`}>{a.texto}</li>
        ))}
      </ul>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Este mês */}
        <Bloco
          titulo="Para onde vai o dinheiro do mês"
          acao={
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-sm">
              {[['planejado', 'Planejado'], ['realizado', 'Realizado']].map(([id, nome]) => (
                <button key={id} onClick={() => setModo(id)} aria-pressed={modo === id} className={`rounded-md px-3 py-1 ${modo === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
                  {nome}
                </button>
              ))}
            </div>
          }
        >
          <p className="mb-2 text-sm text-slate-600">
            {modo === 'planejado' ? 'Contratos ativos' : `Recebido em ${nomeMes(mes).toLowerCase()}`} <b className="tabular-nums text-slate-900">{brl(atual.entra)}</b>
            {' − '}despesas <b className="tabular-nums text-slate-900">{brl(atual.sai)}</b>
            {' = '}sobra <b className={`tabular-nums ${div.sobra < 0 ? 'text-red-600' : 'text-slate-900'}`}>{brl(div.sobra)}</b>
          </p>
          <BarraDivisao
            total={atual.entra}
            partes={[
              { nome: 'Despesas', valor: Math.min(atual.sai, atual.entra), cor: COR.despesas },
              { nome: 'Sócios', valor: div.soc, cor: COR.socios },
              { nome: 'Reserva', valor: div.res, cor: COR.reserva },
              { nome: 'Reinvestimento', valor: div.rei, cor: COR.reinvest },
              { nome: 'Impostos', valor: div.imp, cor: COR.impostos },
            ]}
          />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fatia cor={COR.socios} nome="Cada sócio" valor={div.porSocio} detalhe={`${socios} sócios · ${est.pct_socios}% no total`} destaque />
            <Fatia cor={COR.reserva} nome="Reserva" valor={div.res} detalhe={div.desviou ? 'Reserva completa' : `${est.pct_reserva}%`} />
            <Fatia cor={COR.reinvest} nome="Reinvestimento" valor={div.rei} detalhe={`${est.pct_reinvest}%`} />
            {(est.pct_impostos || 0) > 0 && <Fatia cor={COR.impostos} nome="Impostos" valor={div.imp} detalhe={`${est.pct_impostos}%`} />}
          </div>
          {div.desviou && <p className="mt-2 text-xs text-slate-500">A reserva já bateu a meta, então a parte dela foi para {DESTINO[est.apos_meta]}.</p>}
          {modo === 'realizado' && (
            <div className="mt-3 space-y-3">
              <div>
                <p className="mb-1 flex justify-between gap-2 text-sm">
                  <span>Retiradas dos sócios no mês</span>
                  <span className="tabular-nums">
                    <b>{brl(r.retiradas)}</b> de {brl(div.soc)}
                  </span>
                </p>
                <Progresso valor={r.retiradas} total={div.soc} cor={r.retiradas > div.soc ? 'bg-red-500' : COR.socios} />
                {r.retiradas > div.soc && <p className="mt-1 text-xs text-red-600">Os sócios já tiraram {brl(r.retiradas - div.soc)} a mais do que o combinado.</p>}
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                {guardadoMes.length ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>✅ A divisão de {nomeMes(mes).toLowerCase()} já foi guardada nos potes ({brl(soma(guardadoMes))}).</span>
                    <span className="flex gap-2">
                      <button
                        disabled={ocupado || divReal.sobra <= 0}
                        onClick={() => rodar((api) => api.guardarMes({ mes, reserva: divReal.res, reinvest: divReal.rei, impostos: divReal.imp }), 'Potes atualizados')}
                        className={botao}
                      >
                        Atualizar
                      </button>
                      <button disabled={ocupado} onClick={() => rodar((api) => api.guardarMes({ mes }), 'Divisão do mês desfeita')} className={botao}>
                        Desfazer
                      </button>
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Fechou o mês? Mande a reserva, o reinvestimento e os impostos para os potes.</span>
                    <button
                      disabled={ocupado || divReal.sobra <= 0}
                      onClick={() => rodar((api) => api.guardarMes({ mes, reserva: divReal.res, reinvest: divReal.rei, impostos: divReal.imp }), 'Guardado nos potes')}
                      className={principal}
                    >
                      📥 Guardar nos potes
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </Bloco>

        {/* Potes */}
        <Bloco
          titulo="Potes da empresa"
          acao={
            <button onClick={() => setRegras(true)} className={botao}>
              ⚙ Regras
            </button>
          }
        >
          <ul className="space-y-4">
            {POTES.filter((p) => p.id !== 'impostos' || temImpostos).map((p) => (
              <li key={p.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <span className={`h-2.5 w-2.5 rounded-full ${p.cor}`} aria-hidden />
                    {p.nome}
                  </p>
                  <div className="flex items-center gap-2">
                    <b className={`text-lg tabular-nums ${saldo[p.id] < 0 ? 'text-red-600' : ''}`}>{brl(saldo[p.id])}</b>
                    <button onClick={() => setMovimento({ pote: p.id, sentido: 'saida' })} className={botao} aria-label={`Tirar do pote ${p.nome}`}>
                      − Tirar
                    </button>
                    <button onClick={() => setMovimento({ pote: p.id, sentido: 'entrada' })} className={botao} aria-label={`Pôr no pote ${p.nome}`}>
                      + Pôr
                    </button>
                  </div>
                </div>
                {p.id === 'reserva' && (
                  <div className="mt-2">
                    <Progresso valor={saldo.reserva} total={r.metaReserva} cor={reservaCheia ? 'bg-emerald-600' : COR.reserva} />
                    <p className="mt-1 text-xs text-slate-600">
                      {r.metaReserva <= 0
                        ? 'Cadastre as despesas fixas para o app calcular a meta.'
                        : reservaCheia
                          ? `✅ Meta de ${brl(r.metaReserva)} batida (${r.mesesReserva} meses de despesas). A parte da reserva vai para ${DESTINO[est.apos_meta]}.`
                          : `Meta: ${brl(r.metaReserva)} (${r.mesesReserva} meses de despesas). Faltam ${brl(faltaReserva)}${mesesFalta ? `, cerca de ${mesesFalta} ${mesesFalta === 1 ? 'mês' : 'meses'} no ritmo planejado` : ''}.`}
                    </p>
                  </div>
                )}
                {p.id === 'reinvest' && objetivos.length > 0 && (
                  <p className="mt-1 text-xs text-slate-600">{brl(Math.min(Math.max(0, saldo.reinvest), soma(objetivos.map((o) => ({ valor: o.valor })))))} já separados para os objetivos abaixo.</p>
                )}
              </li>
            ))}
          </ul>
          <button onClick={() => setVerMov((v) => !v)} aria-expanded={verMov} className="mt-4 text-sm text-sky-700 underline">
            {verMov ? 'Esconder movimentos' : `Ver movimentos (${(est.movimentos || []).length})`}
          </button>
          {verMov && (
            <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm">
              {(est.movimentos || []).length === 0 && <li className="py-2 text-slate-500">Nenhum movimento ainda.</li>}
              {(est.movimentos || []).slice(0, 50).map((m) => (
                <li key={m.id} className="flex items-center gap-2 py-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${POTES.find((p) => p.id === m.pote)?.cor}`} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">
                    {m.descricao || (m.sentido === 'saida' ? 'Saída' : 'Entrada')} <span className="text-xs text-slate-500">· {dataCurta(m.data)}</span>
                  </span>
                  <span className={`whitespace-nowrap tabular-nums ${m.sentido === 'saida' ? 'text-red-600' : 'text-emerald-700'}`}>
                    {m.sentido === 'saida' ? '−' : '+'}
                    {brl(m.valor)}
                  </span>
                  <button
                    onClick={() => rodar((api) => api.delMovimento(m.id), 'Movimento apagado')}
                    className="alvo-texto px-1 text-slate-500 hover:text-red-600"
                    aria-label={`Apagar movimento ${m.descricao}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        {/* Limites por categoria */}
        <Bloco
          titulo={`Limite de gastos · ${nomeMes(mes)}`}
          acao={
            <button onClick={() => setLimitesAberto(true)} className={botao}>
              Definir limites
            </button>
          }
        >
          {categorias.length === 0 ? (
            <p className="text-sm text-slate-600">
              Defina um teto de gasto por categoria (ferramentas, equipe, anúncios…). A barra fica amarela em 80% e vermelha quando passa do limite.
            </p>
          ) : (
            <ul className="space-y-3">
              {categorias.map((c) => (
                <li key={c.categoria}>
                  <p className="mb-1 flex flex-wrap justify-between gap-x-2 text-sm">
                    <span>{c.categoria}</span>
                    <span className="tabular-nums">
                      <b className={c.nivel === 'estourou' ? 'text-red-600' : ''}>{brl(c.gasto)}</b>
                      {c.limite ? ` de ${brl(c.limite)}` : <span className="text-slate-500"> · sem limite</span>}
                    </span>
                  </p>
                  <Progresso valor={c.limite ? c.gasto : 1} total={c.limite || 1} cor={corLimite[c.nivel]} />
                  {c.limite > 0 && c.nivel !== 'estourou' && <p className="mt-0.5 text-xs text-slate-500">Ainda pode gastar {brl(c.limite - c.gasto)}.</p>}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">Conta as despesas lançadas no mês escolhido lá em cima (aba Despesas). Retiradas dos sócios não entram.</p>
        </Bloco>

        {/* Objetivos */}
        <Bloco
          titulo="Objetivos do reinvestimento"
          acao={
            <button onClick={() => setObjetivo({})} className={botao}>
              + Novo objetivo
            </button>
          }
        >
          {objetivos.length === 0 ? (
            <p className="text-sm text-slate-600">
              Para que serve o reinvestimento? Ex.: câmera nova, curso, notebook. O saldo do pote enche os objetivos na ordem da lista.
            </p>
          ) : (
            <ul className="space-y-4">
              {objetivos.map((o, i) => {
                const atrasa = o.prazo && o.meses != null && somaMesesData(hojeISO(), o.meses) > o.prazo
                return (
                  <li key={o.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="min-w-0 text-sm font-medium">
                        {i + 1}. {o.nome}
                      </p>
                      <div className="flex gap-2">
                        {i > 0 && (
                          <button
                            onClick={() => rodar(async (api) => {
                              const ant = objetivos[i - 1]
                              await api.saveObjetivo({ ordem: ant.ordem }, o.id)
                              await api.saveObjetivo({ ordem: o.ordem === ant.ordem ? o.ordem + 1 : o.ordem }, ant.id)
                            })}
                            className={botao}
                            aria-label={`Passar ${o.nome} para a frente`}
                          >
                            ↑
                          </button>
                        )}
                        <button onClick={() => setObjetivo(o)} className={botao}>
                          Editar
                        </button>
                        <button onClick={() => setComprar(o)} className={botao}>
                          ✅ Comprei
                        </button>
                      </div>
                    </div>
                    <p className="my-1 text-sm tabular-nums">
                      <b>{brl(o.guardado)}</b> de {brl(o.valor)}
                    </p>
                    <Progresso valor={o.guardado} total={o.valor} cor={o.falta <= 0 ? 'bg-emerald-600' : COR.reinvest} />
                    <p className={`mt-1 text-xs ${atrasa ? 'text-red-600' : 'text-slate-600'}`}>
                      {o.falta <= 0
                        ? '🎉 Dinheiro completo, já pode comprar.'
                        : o.meses == null
                          ? `Faltam ${brl(o.falta)}. Sem porcentagem para o reinvestimento, não enche.`
                          : `Faltam ${brl(o.falta)}, cerca de ${o.meses} ${o.meses === 1 ? 'mês' : 'meses'}.`}
                      {o.prazo && ` Prazo: ${dataCurta(o.prazo)}${atrasa ? ' (não chega a tempo nesse ritmo)' : ''}.`}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
          {concluidos.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-slate-600">Concluídos ({concluidos.length})</summary>
              <ul className="mt-2 space-y-1">
                {concluidos.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2">
                    <span>
                      ✅ {o.nome} <span className="text-xs text-slate-500">· {dataCurta(o.feito_em)}</span>
                    </span>
                    <span className="tabular-nums">{brl(o.valor)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Bloco>

        {/* E se…? */}
        <Bloco
          titulo="E se…?"
          acao={
            simMudou && (
              <button onClick={() => setSim(base)} className="text-sm text-sky-700 underline">
                Voltar ao atual
              </button>
            )
          }
        >
          <p className="mb-3 text-sm text-slate-600">Mude os valores e veja na hora quanto muda para cada um. Nada é salvo até você clicar no botão.</p>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Faturamento por mês (R$)">
              <input className={inputCls} inputMode="decimal" value={s.fat} onChange={(e) => setSim({ ...s, fat: e.target.value })} />
            </Campo>
            <Campo label="Gasto novo por mês (R$)">
              <input className={inputCls} inputMode="decimal" placeholder="0,00" value={s.gasto} onChange={(e) => setSim({ ...s, gasto: e.target.value })} />
            </Campo>
          </div>
          <div className="mt-3 space-y-1">
            {PCTS.map(([k, nome, cor]) => (
              <label key={k} className="block">
                <span className="flex justify-between text-sm">
                  <span>{nome}</span>
                  <b className="tabular-nums">{s[k] || 0}%</b>
                </span>
                <input type="range" min="0" max="100" step="1" value={s[k] || 0} onChange={(e) => setSim({ ...s, [k]: Number(e.target.value) })} className={`w-full ${cor}`} />
              </label>
            ))}
          </div>
          {totalPct !== 100 && (
            <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              A soma está em {totalPct}%. {totalPct < 100 ? `Faltam ${100 - totalPct}%` : `Passou ${totalPct - 100}%`} para fechar 100%.
            </p>
          )}

          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="py-1 font-medium" />
                <th className="hidden py-1 text-right font-medium sm:table-cell">Hoje</th>
                <th className="py-1 pl-2 text-right font-medium">E se</th>
                <th className="py-1 pl-2 text-right font-medium">Diferença</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[
                ['Cada sócio', divPlan.porSocio, simDiv.porSocio],
                ['Reserva', divPlan.res, simDiv.res],
                ['Reinvestimento', divPlan.rei, simDiv.rei],
                ...((est.pct_impostos || 0) > 0 || (s.pct_impostos || 0) > 0 ? [['Impostos', divPlan.imp, simDiv.imp]] : []),
              ].map(([nome, a, b]) => (
                <tr key={nome} className="border-t border-slate-100">
                  <td className="py-1.5">{nome}</td>
                  <td className="hidden py-1.5 text-right sm:table-cell">{brl(a)}</td>
                  <td className="whitespace-nowrap py-1.5 pl-2 text-right font-semibold">{brl(b)}</td>
                  <td className="whitespace-nowrap py-1.5 pl-2 text-right">{variacao(b, a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {num(s.gasto) > 0 && (
            <p className="mt-2 text-sm text-slate-600">
              Para esse gasto se pagar, ele precisa trazer pelo menos <b>{brl(num(s.gasto))}</b> por mês de faturamento novo.
            </p>
          )}
          <button
            onClick={() => rodar((api) => api.saveEstrategia({ pct_socios: s.pct_socios, pct_reserva: s.pct_reserva, pct_reinvest: s.pct_reinvest, pct_impostos: s.pct_impostos || 0, revisado_em: hojeISO() }), 'Estratégia salva como oficial')}
            disabled={!pctMudou || totalPct !== 100 || ocupado}
            className={`mt-3 w-full ${principal}`}
          >
            {ocupado ? 'Salvando…' : 'Salvar estas porcentagens como oficiais'}
          </button>
          <p className="mt-1 text-xs text-slate-500">Só as porcentagens são salvas. O faturamento e o gasto novo servem só para testar.</p>
        </Bloco>

        {/* 12 meses */}
        <Bloco titulo="Próximos 12 meses">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ritmo de clientes novos">
            {RITMOS.map(([n, nome]) => (
              <button
                key={n}
                onClick={() => setRitmo(n)}
                aria-pressed={ritmo === n}
                className={`rounded-full border px-3 py-1 text-sm ${ritmo === n ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-700'}`}
              >
                {nome}
              </button>
            ))}
          </div>
          <Campo label="Valor médio de um cliente novo (R$/mês)" className="mt-3 max-w-60">
            <input className={inputCls} inputMode="decimal" value={ticket === '' ? txt(ticketPadrao) : ticket} onChange={(e) => setTicket(e.target.value)} />
          </Campo>

          <p className="mt-4 text-base">
            Em 12 meses, cada sócio tira <b className="tabular-nums">{brl(fim.porSocio)}</b> por mês{' '}
            <span className="text-sm">({variacao(fim.porSocio, simDiv.porSocio)} em relação a hoje)</span>.
          </p>
          <p className="text-sm text-slate-600">
            No ano todo, {brl(somaAno)} para cada sócio. Faturamento no mês 12: {brl(fim.f)}.
          </p>

          <div className="mt-3 flex h-36 items-end gap-1" role="img" aria-label="Quanto cada sócio tira em cada um dos próximos 12 meses">
            {proj.map((p) => (
              <div key={p.m} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <div className={`w-full rounded-t ${p.mei ? COR.socios : 'bg-turbo-400'}`} style={{ height: `${Math.max(2, (p.porSocio / maxSocio) * 100)}%` }} title={`${brl(p.porSocio)} por sócio`} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1 text-center text-xs text-slate-500">
            {proj.map((p) => (
              <span key={p.m} className="min-w-0 flex-1">
                {MES_CURTO[Number(somaMes(mesISO(), p.m).slice(5)) - 1]}
              </span>
            ))}
          </div>
          {reservaBate && (
            <p className="mt-3 text-sm text-slate-600">
              🔵 A partir do mês {reservaBate.m} a reserva já está completa, e a parte dela ({simEst.pct_reserva}%) passa para {DESTINO[est.apos_meta]}. Por isso o valor sobe.
            </p>
          )}
          {passaTeto ? (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              ⚠️ No mês {passaTeto.m} o faturamento passa do teto do MEI ({brl(TETO_MEI)}/mês). A partir daí a conta já considera um imposto de cerca de {ALIQUOTA_SIMPLES}%
              sobre o faturamento no lugar do DAS (barras mais claras). Confirme com o contador.
            </p>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Nesse ritmo, vocês continuam dentro do teto do MEI ({brl(TETO_MEI)}/mês).</p>
          )}
        </Bloco>
      </div>

      <RegrasModal aberto={regras} est={est} metaReserva={r.metaReserva} onClose={() => setRegras(false)} onSalvar={salvarEst} />
      <MovimentoModal mov={movimento} saldo={saldo} onClose={() => setMovimento(null)} acao={acao} />
      <LimitesModal aberto={limitesAberto} est={est} mes={mes} recibos={recibos} onClose={() => setLimitesAberto(false)} onSalvar={salvarEst} />
      <ObjetivoModal objetivo={objetivo} onClose={() => setObjetivo(null)} acao={acao} />
      <CompreiModal objetivo={comprar} onClose={() => setComprar(null)} acao={acao} />
    </div>
  )
}

// Formulário padrão dos modais desta aba
function Rodape({ erro, onClose, rotulo = 'Salvar', extra }) {
  return (
    <>
      {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        {extra}
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
          Cancelar
        </button>
        <button className={principal}>{rotulo}</button>
      </div>
    </>
  )
}
const enviar = (setErro, fn) => async (e) => {
  e.preventDefault()
  try {
    await fn()
  } catch (err) {
    setErro(err.message)
  }
}

function RegrasModal({ aberto, est, metaReserva, onClose, onSalvar }) {
  const [f, setF] = useState({})
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!aberto) return
    setF({ dia_retirada: String(est.dia_retirada || 10), reserva_guardada: txt(est.reserva_guardada), apos_meta: est.apos_meta || 'socios' })
    setErro('')
  }, [aberto, est])
  if (!aberto) return null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Modal aberto onClose={onClose} titulo="Regras da estratégia" largura="max-w-lg">
      <form
        onSubmit={enviar(setErro, async () => {
          await onSalvar({ dia_retirada: Number(f.dia_retirada) || 10, reserva_guardada: num(f.reserva_guardada), apos_meta: f.apos_meta }, 'Regras salvas')
          onClose()
        })}
        className="grid gap-4 p-5 sm:grid-cols-2"
      >
        <Campo label="Dia da retirada dos sócios">
          <input className={inputCls} type="number" min="1" max="31" value={f.dia_retirada} onChange={set('dia_retirada')} />
        </Campo>
        <Campo label="Saldo inicial da reserva (R$)">
          <input className={inputCls} inputMode="decimal" placeholder="0,00" value={f.reserva_guardada} onChange={set('reserva_guardada')} />
        </Campo>
        <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">Quanto a reserva já tinha antes de vocês começarem a usar os potes. O que entrar e sair depois soma em cima.</p>
        <Campo label="Quando a reserva bater a meta, a parte dela vai para" className="sm:col-span-2">
          <select className={inputCls} value={f.apos_meta} onChange={set('apos_meta')}>
            <option value="socios">Os sócios</option>
            <option value="reinvest">O reinvestimento</option>
            <option value="reserva">Continua na reserva</option>
          </select>
        </Campo>
        <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">
          A meta da reserva hoje é {brl(metaReserva)} (muda em ⚙ Metas → “Reserva ideal”). As porcentagens se ajustam no quadro “E se…?”.
        </p>
        <Rodape erro={erro} onClose={onClose} />
      </form>
    </Modal>
  )
}

function MovimentoModal({ mov, saldo, onClose, acao }) {
  const [f, setF] = useState({})
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!mov) return
    setF({ valor: '', descricao: '', data: hojeISO() })
    setErro('')
  }, [mov])
  if (!mov) return null
  const pote = POTES.find((p) => p.id === mov.pote)
  const saida = mov.sentido === 'saida'
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Modal aberto onClose={onClose} titulo={`${saida ? 'Tirar do' : 'Pôr no'} pote ${pote.nome}`} largura="max-w-md">
      <form
        onSubmit={enviar(setErro, async () => {
          await acao((api) => api.addMovimento({ pote: mov.pote, sentido: mov.sentido, valor: num(f.valor), descricao: f.descricao, data: f.data }), saida ? 'Saída registrada' : 'Entrada registrada')
          onClose()
        })}
        className="grid gap-4 p-5 sm:grid-cols-2"
      >
        <p className="text-sm text-slate-600 sm:col-span-2">Saldo hoje: <b className="tabular-nums">{brl(saldo[mov.pote])}</b></p>
        <Campo label="Valor (R$)">
          <input className={inputCls} inputMode="decimal" placeholder="0,00" value={f.valor} onChange={set('valor')} required />
        </Campo>
        <Campo label="Data">
          <input className={inputCls} type="date" value={f.data} onChange={set('data')} required />
        </Campo>
        <Campo label="Para quê?" className="sm:col-span-2">
          <input className={inputCls} maxLength={120} placeholder={saida ? 'Ex.: Conserto do notebook' : 'Ex.: Sobra extra do mês'} value={f.descricao} onChange={set('descricao')} />
        </Campo>
        <Rodape erro={erro} onClose={onClose} rotulo={saida ? 'Tirar' : 'Pôr'} />
      </form>
    </Modal>
  )
}

function LimitesModal({ aberto, est, mes, recibos, onClose, onSalvar }) {
  const [f, setF] = useState({})
  const [erro, setErro] = useState('')
  const medias = useMemo(() => Object.fromEntries(CATS.map((c) => [c, mediaCategoria(recibos, mes, c)])), [recibos, mes])
  useEffect(() => {
    if (!aberto) return
    setF(Object.fromEntries(CATS.map((c) => [c, txt(est.limites?.[c])])))
    setErro('')
  }, [aberto, est])
  if (!aberto) return null
  const temMedia = CATS.some((c) => medias[c] > 0)
  return (
    <Modal aberto onClose={onClose} titulo="Limite de gastos por mês" largura="max-w-lg">
      <form
        onSubmit={enviar(setErro, async () => {
          await onSalvar({ limites: Object.fromEntries(CATS.map((c) => [c, num(f[c])])) }, 'Limites salvos')
          onClose()
        })}
        className="grid gap-4 p-5 sm:grid-cols-2"
      >
        <p className="text-sm text-slate-600 sm:col-span-2">Deixe em branco a categoria que não precisa de limite.</p>
        {CATS.map((c) => (
          <Campo key={c} label={c}>
            <input
              className={inputCls}
              inputMode="decimal"
              placeholder={medias[c] > 0 ? `Média: ${brl(medias[c])}` : 'Sem limite'}
              value={f[c] ?? ''}
              onChange={(e) => setF((x) => ({ ...x, [c]: e.target.value }))}
            />
          </Campo>
        ))}
        <Rodape
          erro={erro}
          onClose={onClose}
          extra={
            temMedia && (
              <button
                type="button"
                onClick={() => setF((x) => ({ ...x, ...Object.fromEntries(CATS.filter((c) => medias[c] > 0).map((c) => [c, txt(Math.ceil(medias[c]))])) }))}
                className="mr-auto rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                Usar a média dos últimos 3 meses
              </button>
            )
          }
        />
      </form>
    </Modal>
  )
}

function ObjetivoModal({ objetivo, onClose, acao }) {
  const [f, setF] = useState({})
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  useEffect(() => {
    if (!objetivo) return
    setF({ nome: objetivo.nome || '', valor: txt(objetivo.valor), prazo: objetivo.prazo || '' })
    setErro('')
    setConfirmar(false)
  }, [objetivo])
  if (!objetivo) return null
  const editando = Boolean(objetivo.id)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Modal aberto onClose={onClose} titulo={editando ? 'Editar objetivo' : 'Novo objetivo'} largura="max-w-md">
      <form
        onSubmit={enviar(setErro, async () => {
          await acao((api) => api.saveObjetivo({ nome: f.nome, valor: num(f.valor), prazo: f.prazo }, objetivo.id), editando ? 'Objetivo atualizado' : 'Objetivo criado')
          onClose()
        })}
        className="grid gap-4 p-5 sm:grid-cols-2"
      >
        <Campo label="O que vocês querem comprar?" className="sm:col-span-2">
          <input className={inputCls} maxLength={80} placeholder="Ex.: Câmera nova" value={f.nome} onChange={set('nome')} required />
        </Campo>
        <Campo label="Valor (R$)">
          <input className={inputCls} inputMode="decimal" placeholder="0,00" value={f.valor} onChange={set('valor')} required />
        </Campo>
        <Campo label="Prazo (opcional)">
          <input className={inputCls} type="date" value={f.prazo} onChange={set('prazo')} />
        </Campo>
        <Rodape
          erro={erro}
          onClose={onClose}
          extra={
            editando && (
              <button
                type="button"
                onClick={async () => {
                  if (!confirmar) return setConfirmar(true)
                  try {
                    await acao((api) => api.delObjetivo(objetivo.id), 'Objetivo excluído')
                    onClose()
                  } catch (err) {
                    setErro(err.message)
                  }
                }}
                className="mr-auto rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700"
              >
                {confirmar ? 'Confirmar exclusão' : 'Excluir'}
              </button>
            )
          }
        />
      </form>
    </Modal>
  )
}

function CompreiModal({ objetivo, onClose, acao }) {
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!objetivo) return
    setValor(txt(objetivo.valor))
    setErro('')
  }, [objetivo])
  if (!objetivo) return null
  return (
    <Modal aberto onClose={onClose} titulo={`✅ Comprei: ${objetivo.nome}`} largura="max-w-md">
      <form
        onSubmit={enviar(setErro, async () => {
          await acao((api) => api.concluirObjetivo(objetivo.id, { valor: num(valor), data: hojeISO() }), `🎉 Objetivo concluído: ${objetivo.nome}`)
          onClose()
        })}
        className="grid gap-4 p-5 sm:grid-cols-2"
      >
        <p className="text-sm text-slate-600 sm:col-span-2">O valor sai do pote de Reinvestimento e o objetivo vai para a lista de concluídos.</p>
        <Campo label="Quanto custou de verdade (R$)" className="sm:col-span-2">
          <input className={inputCls} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
        </Campo>
        <Rodape erro={erro} onClose={onClose} rotulo="Confirmar" />
      </form>
    </Modal>
  )
}
