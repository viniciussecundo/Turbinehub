import { useEffect, useMemo, useState } from 'react'
import { brl, dataCurta, hojeISO, mesISO, somaMes } from '../lib/constants'
import { CATEGORIA_IMPOSTO, TETO_MEI, ALIQUOTA_SIMPLES, diasAte, dividir, projetar, soma } from '../lib/financas'
import { Campo, Modal, inputCls } from './ui'

// Aba "🎯 Estratégia" do Financeiro (só CEOs): para onde vai a sobra do mês, reserva, avisos,
// um "E se…?" simples e a projeção dos próximos 12 meses. Tudo calculado em lib/financas.js.

const CORES = { despesas: 'bg-slate-400', socios: 'bg-turbo-600', reserva: 'bg-sky-600', reinvest: 'bg-emerald-600', imposto: 'bg-red-500' }
const DESTINO = { socios: 'os sócios', reinvest: 'o reinvestimento', reserva: 'a reserva' }
const RITMOS = [
  [0, 'Sem cliente novo'],
  [3, '1 a cada 3 meses'],
  [2, '1 a cada 2 meses'],
  [1, '1 por mês'],
]
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const num = (v) => Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0
const txt = (v) => (v ? String(Math.round(v * 100) / 100).replace('.', ',') : '')
const somaPct = (e) => (e.pct_socios || 0) + (e.pct_reserva || 0) + (e.pct_reinvest || 0)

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

// Barra única dividida em partes (despesas, sócios, reserva, reinvestimento)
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

// Próxima data de retirada (o dia escolhido; se já passou neste mês, o do mês que vem)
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

export function Estrategia({ r, est, onSalvar }) {
  const socios = r.socios
  const impostoFixo = soma(r.fixasAtivas.filter((x) => x.categoria === CATEGORIA_IMPOSTO))
  const ticketPadrao = r.ativos.length ? Math.round(r.recorrente / r.ativos.length) : 1000

  const [modo, setModo] = useState('planejado')
  const [regras, setRegras] = useState(false)
  // "E se…?": começa com os números de hoje
  const [sim, setSim] = useState(null)
  const [ritmo, setRitmo] = useState(3)
  const [ticket, setTicket] = useState('')
  const [salvando, setSalvando] = useState(false)

  const base = useMemo(
    () => ({ fat: txt(r.recorrente), gasto: '', pct_socios: est.pct_socios, pct_reserva: est.pct_reserva, pct_reinvest: est.pct_reinvest }),
    [r.recorrente, est],
  )
  useEffect(() => setSim(base), [base])
  const s = sim || base

  // ---- Este mês
  const reservaCheia = r.metaReserva > 0 && est.reserva_guardada >= r.metaReserva
  const planejado = { entra: r.recorrente, sai: r.custoFixo }
  const realizado = { entra: r.recebido, sai: r.despesas }
  const atual = modo === 'planejado' ? planejado : realizado
  const div = dividir(atual.entra - atual.sai, est, socios, reservaCheia)
  const divPlan = dividir(planejado.entra - planejado.sai, est, socios, reservaCheia)

  // ---- Reserva
  const faltaReserva = Math.max(0, r.metaReserva - est.reserva_guardada)
  const mesesFalta = divPlan.res > 0 ? Math.ceil(faltaReserva / divPlan.res) : null

  // ---- Avisos
  const avisos = []
  const ret = proximaRetirada(est.dia_retirada || 10)
  const nRet = diasAte(ret)
  avisos.push({
    nivel: nRet <= 2 ? 'atencao' : 'info',
    texto: nRet === 0 ? `💸 Hoje é dia da retirada dos sócios: ${brl(divPlan.porSocio)} para cada um.` : `💸 Retirada dos sócios em ${nRet} dia(s) (${dataCurta(ret)}): ${brl(divPlan.porSocio)} para cada um.`,
  })
  if (!est.revisado_em) avisos.push({ nivel: 'info', texto: '🔁 Salve as porcentagens no "E se…?" para começar a contar a revisão de 3 em 3 meses.' })
  else {
    const prox = somaMesesData(est.revisado_em, 3)
    const n = diasAte(prox)
    avisos.push(
      n <= 0
        ? { nivel: 'atencao', texto: `🔁 Hora de revisar as porcentagens (última revisão em ${dataCurta(est.revisado_em)}).` }
        : { nivel: 'info', texto: `🔁 Próxima revisão das porcentagens em ${dataCurta(prox)}.` },
    )
  }
  if (r.recorrente > TETO_MEI) avisos.push({ nivel: 'alerta', texto: `⚠️ O faturamento dos contratos (${brl(r.recorrente)}/mês) passou do teto do MEI (${brl(TETO_MEI)}/mês). Fale com o contador.` })
  else if (r.recorrente >= TETO_MEI * 0.85) avisos.push({ nivel: 'atencao', texto: `⚠️ Vocês estão a ${brl(TETO_MEI - r.recorrente)} do teto do MEI. Planeje a mudança com o contador.` })
  if (planejado.entra > 0 && planejado.entra - planejado.sai <= 0) avisos.push({ nivel: 'alerta', texto: '⚠️ As despesas fixas estão maiores que o faturamento: não sobra nada para dividir.' })

  // ---- E se…?
  const simEst = { ...est, pct_socios: s.pct_socios, pct_reserva: s.pct_reserva, pct_reinvest: s.pct_reinvest }
  const simDiv = dividir(num(s.fat) - planejado.sai - num(s.gasto), simEst, socios, reservaCheia)
  const totalPct = somaPct(s)
  const pctMudou = s.pct_socios !== est.pct_socios || s.pct_reserva !== est.pct_reserva || s.pct_reinvest !== est.pct_reinvest
  const simMudou = pctMudou || num(s.fat) !== Math.round(r.recorrente * 100) / 100 || num(s.gasto) !== 0

  // ---- 12 meses (usa os números do "E se…?")
  const proj = projetar({
    faturamento: num(s.fat),
    custo: r.custoFixo - impostoFixo + num(s.gasto),
    impostoFixo,
    ticket: ticket === '' ? ticketPadrao : num(ticket),
    cada: ritmo,
    est: simEst,
    socios,
    reserva: est.reserva_guardada,
    mesesReserva: r.mesesReserva,
  })
  const fim = proj[11]
  const maxSocio = Math.max(1, ...proj.map((p) => p.porSocio))
  const passaTeto = proj.find((p) => !p.mei)
  const somaAno = proj.reduce((t, p) => t + p.porSocio, 0)
  const reservaBate = proj.find((p) => p.desviou)

  async function salvarPct() {
    setSalvando(true)
    try {
      await onSalvar({ pct_socios: s.pct_socios, pct_reserva: s.pct_reserva, pct_reinvest: s.pct_reinvest, revisado_em: hojeISO() }, 'Estratégia salva como oficial')
    } finally {
      setSalvando(false)
    }
  }

  const corAviso = { info: 'border-slate-200 bg-white text-slate-700', atencao: 'border-amber-300 bg-amber-50 text-amber-800', alerta: 'border-red-300 bg-red-50 text-red-700' }
  const variacao = (novo, velho) => {
    const d = novo - velho
    if (Math.abs(d) < 0.5) return <span className="text-slate-500">igual</span>
    return <span className={d > 0 ? 'text-emerald-700' : 'text-red-600'}>{d > 0 ? '+' : '−'}{brl(Math.abs(d))}</span>
  }

  return (
    <div className="space-y-4">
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
            {modo === 'planejado' ? 'Contratos ativos' : 'Recebido no mês'} <b className="tabular-nums text-slate-900">{brl(atual.entra)}</b>
            {' − '}despesas <b className="tabular-nums text-slate-900">{brl(atual.sai)}</b>
            {' = '}sobra <b className={`tabular-nums ${div.sobra < 0 ? 'text-red-600' : 'text-slate-900'}`}>{brl(div.sobra)}</b>
          </p>
          <BarraDivisao
            total={atual.entra}
            partes={[
              { nome: 'Despesas', valor: Math.min(atual.sai, atual.entra), cor: CORES.despesas },
              { nome: 'Sócios', valor: div.soc, cor: CORES.socios },
              { nome: 'Reserva', valor: div.res, cor: CORES.reserva },
              { nome: 'Reinvestimento', valor: div.rei, cor: CORES.reinvest },
            ]}
          />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fatia cor={CORES.socios} nome="Cada sócio" valor={div.porSocio} detalhe={`${socios} sócios · ${est.pct_socios}% no total`} destaque />
            <Fatia cor={CORES.reserva} nome="Reserva" valor={div.res} detalhe={div.desviou ? 'Reserva completa' : `${est.pct_reserva}%`} />
            <Fatia cor={CORES.reinvest} nome="Reinvestimento" valor={div.rei} detalhe={`${est.pct_reinvest}%`} />
          </div>
          {div.desviou && <p className="mt-2 text-xs text-slate-500">A reserva já bateu a meta, então a parte dela foi para {DESTINO[est.apos_meta]}.</p>}
          {modo === 'realizado' && (
            <div className="mt-3">
              <p className="mb-1 flex justify-between gap-2 text-sm">
                <span>Retiradas dos sócios no mês</span>
                <span className="tabular-nums">
                  <b>{brl(r.retiradas)}</b> de {brl(div.soc)}
                </span>
              </p>
              <Progresso valor={r.retiradas} total={div.soc} cor={r.retiradas > div.soc ? 'bg-red-500' : CORES.socios} />
              {r.retiradas > div.soc && <p className="mt-1 text-xs text-red-600">Os sócios já tiraram {brl(r.retiradas - div.soc)} a mais do que o combinado.</p>}
            </div>
          )}
        </Bloco>

        {/* Reserva */}
        <Bloco
          titulo="Reserva da empresa"
          acao={
            <button onClick={() => setRegras(true)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
              ⚙ Regras
            </button>
          }
        >
          <p className="mb-1 flex flex-wrap justify-between gap-2 text-sm">
            <span>Guardado</span>
            <span className="tabular-nums">
              <b>{brl(est.reserva_guardada)}</b> de {brl(r.metaReserva)}
            </span>
          </p>
          <Progresso valor={est.reserva_guardada} total={r.metaReserva} cor={reservaCheia ? 'bg-emerald-600' : CORES.reserva} />
          <p className="mt-2 text-sm text-slate-600">
            {r.metaReserva <= 0
              ? 'Cadastre as despesas fixas para o app calcular a meta da reserva.'
              : reservaCheia
                ? `✅ Meta batida: ${r.mesesReserva} meses de despesas guardados. A parte da reserva vai para ${DESTINO[est.apos_meta]}.`
                : mesesFalta
                  ? `Faltam ${brl(faltaReserva)}. No ritmo planejado (${brl(divPlan.res)}/mês), a meta fica pronta em cerca de ${mesesFalta} ${mesesFalta === 1 ? 'mês' : 'meses'}.`
                  : `Faltam ${brl(faltaReserva)}. Sem porcentagem para a reserva, ela não cresce.`}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Meta = {r.mesesReserva} meses de despesas fixas. Atualize o valor guardado em ⚙ Regras sempre que mexer na reserva.
          </p>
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
            {[
              ['pct_socios', 'Sócios (todos juntos)', 'accent-turbo-600'],
              ['pct_reserva', 'Reserva', 'accent-sky-600'],
              ['pct_reinvest', 'Reinvestimento', 'accent-emerald-600'],
            ].map(([k, nome, cor]) => (
              <label key={k} className="block">
                <span className="flex justify-between text-sm">
                  <span>{nome}</span>
                  <b className="tabular-nums">{s[k]}%</b>
                </span>
                <input type="range" min="0" max="100" step="1" value={s[k]} onChange={(e) => setSim({ ...s, [k]: Number(e.target.value) })} className={`w-full ${cor}`} />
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
            onClick={salvarPct}
            disabled={!pctMudou || totalPct !== 100 || salvando}
            className="mt-3 w-full rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-40"
          >
            {salvando ? 'Salvando…' : 'Salvar estas porcentagens como oficiais'}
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
                <div className={`w-full rounded-t ${p.mei ? CORES.socios : 'bg-turbo-400'}`} style={{ height: `${Math.max(2, (p.porSocio / maxSocio) * 100)}%` }} title={`${brl(p.porSocio)} por sócio`} />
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

      <RegrasModal aberto={regras} est={est} metaReserva={r.metaReserva} onClose={() => setRegras(false)} onSalvar={onSalvar} />
    </div>
  )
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

  async function salvar(e) {
    e.preventDefault()
    try {
      await onSalvar({ dia_retirada: Number(f.dia_retirada) || 10, reserva_guardada: num(f.reserva_guardada), apos_meta: f.apos_meta }, 'Regras salvas')
      onClose()
    } catch (err) {
      setErro(err.message)
    }
  }

  return (
    <Modal aberto onClose={onClose} titulo="Regras da estratégia" largura="max-w-lg">
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        <Campo label="Dia da retirada dos sócios">
          <input className={inputCls} type="number" min="1" max="31" value={f.dia_retirada} onChange={set('dia_retirada')} />
        </Campo>
        <Campo label="Quanto já está na reserva (R$)">
          <input className={inputCls} inputMode="decimal" placeholder="0,00" value={f.reserva_guardada} onChange={set('reserva_guardada')} />
        </Campo>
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
        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button>
          <button className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700">Salvar</button>
        </div>
      </form>
    </Modal>
  )
}
