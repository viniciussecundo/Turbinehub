// Contas do Financeiro (fonte única: Visão geral, quadro para print e ficha do cliente usam daqui)
import { RETIRADA, hojeISO, somaMes } from './constants'

export const soma = (l) => l.reduce((t, x) => t + (Number(x.valor) || 0), 0)

const DIA_MS = 86400000
export const diasAte = (iso) => {
  if (!iso) return null
  const [y, m, d] = iso.split('-').map(Number)
  const [hy, hm, hd] = hojeISO().split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hy, hm - 1, hd)) / DIA_MS)
}

// Selo de renovação do contrato: vencido, perto (≤ 30 dias), em breve (≤ 60) ou ok
export function renovacao(k) {
  const n = diasAte(k.renovacao)
  if (n === null) return null
  if (n < 0) return { n, nivel: 'vencida', texto: `Renovação venceu há ${-n} dia(s)`, cls: 'bg-red-100 text-red-700' }
  if (n === 0) return { n, nivel: 'perto', texto: 'Renova hoje', cls: 'bg-red-100 text-red-700' }
  if (n <= 30) return { n, nivel: 'perto', texto: `Renova em ${n} dia(s)`, cls: 'bg-amber-100 text-amber-700' }
  if (n <= 60) return { n, nivel: 'breve', texto: `Renova em ${n} dias`, cls: 'bg-sky-50 text-sky-700' }
  return { n, nivel: 'ok', texto: `Renova em ${n} dias`, cls: 'bg-slate-100 text-slate-600' }
}

const ultimoDia = (mes) => {
  const [y, m] = mes.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
export const dataNoMes = (mes, dia) => `${mes}-${String(Math.min(Number(dia) || 1, ultimoDia(mes))).padStart(2, '0')}`

export function calcular({ mes, cobrancas, recibos, contratos, fixas, config, clientesMap }) {
  const hoje = hojeISO()
  const ativos = contratos.filter((k) => k.situacao === 'ativo' && clientesMap[k.cliente])
  const fixasAtivas = fixas.filter((x) => x.situacao === 'ativo')
  const recorrente = soma(ativos)
  const custoFixo = soma(fixasAtivas.filter((x) => x.categoria !== RETIRADA))
  const retiradaFixa = soma(fixasAtivas.filter((x) => x.categoria === RETIRADA))

  const cobMes = cobrancas.filter((c) => c.vencimento.startsWith(mes) && c.status !== 'cancelado')
  const recMes = recibos.filter((r) => r.data.startsWith(mes))
  const recebido = soma(cobMes.filter((c) => c.status === 'pago'))
  const despesas = soma(recMes.filter((r) => r.categoria !== RETIRADA))
  const retiradas = soma(recMes.filter((r) => r.categoria === RETIRADA))
  const atrasadas = cobrancas.filter((c) => c.status === 'aberto' && c.vencimento < hoje)

  // Calendário de recebimentos do mês. Sem cobranças lançadas, mostra a previsão pelos contratos.
  const projecao = cobMes.length === 0
  const itens = projecao
    ? ativos.map((k) => ({ id: k.id, cliente: k.cliente, servico: k.servico, valor: k.valor, data: dataNoMes(mes, k.dia), status: 'previsto' }))
    : cobMes.map((c) => ({
        id: c.id,
        cliente: c.cliente,
        servico: c.descricao,
        valor: c.valor,
        data: c.vencimento,
        status: c.status === 'pago' ? 'pago' : c.vencimento < hoje ? 'atrasado' : 'aberto',
      }))
  const porDia = {}
  for (const i of itens) (porDia[i.data] ||= []).push(i)
  const calendario = Object.keys(porDia)
    .sort()
    .map((data) => ({ data, itens: porDia[data].sort((a, b) => b.valor - a.valor), total: soma(porDia[data]) }))
  const previsto = soma(itens)

  // Peso de cada cliente no faturamento recorrente
  const porCliente = {}
  for (const k of ativos) porCliente[k.cliente] = (porCliente[k.cliente] || 0) + Number(k.valor || 0)
  const participacao = Object.entries(porCliente)
    .map(([cliente, valor]) => ({ cliente, valor, pct: recorrente ? (valor / recorrente) * 100 : 0 }))
    .sort((a, b) => b.valor - a.valor)

  // Caixa da empresa: valor inicial + tudo que entrou − tudo que saiu (a partir da data do caixa inicial)
  const desde = config.caixa_desde || ''
  const entrou = soma(cobrancas.filter((c) => c.status === 'pago' && (c.pago_em || c.vencimento) >= desde && (c.pago_em || c.vencimento) <= hoje))
  const saiu = soma(recibos.filter((r) => r.data >= desde && r.data <= hoje))
  const caixa = (Number(config.caixa_inicial) || 0) + entrou - saiu
  const mesesReserva = config.meses_reserva ?? 3
  const metaReserva = mesesReserva * custoFixo

  // Últimos 6 meses (até o mês escolhido)
  const historico = Array.from({ length: 6 }, (_, i) => {
    const m = somaMes(mes, i - 5)
    const r = recibos.filter((x) => x.data.startsWith(m))
    return {
      mes: m,
      recebido: soma(cobrancas.filter((c) => c.status === 'pago' && c.vencimento.startsWith(m))),
      despesas: soma(r.filter((x) => x.categoria !== RETIRADA)),
      retiradas: soma(r.filter((x) => x.categoria === RETIRADA)),
    }
  })

  const renovacoes = contratos
    .filter((k) => k.situacao !== 'encerrado' && k.renovacao && clientesMap[k.cliente])
    .map((k) => ({ ...k, ren: renovacao(k) }))
    .filter((k) => k.ren.n <= 60)
    .sort((a, b) => a.ren.n - b.ren.n)

  const socios = Number(config.socios) || 3
  const sobraPrevista = recorrente - custoFixo

  return {
    ativos,
    fixasAtivas,
    recorrente,
    anual: recorrente * 12,
    custoFixo,
    retiradaFixa,
    sobraPrevista,
    socios,
    porSocio: sobraPrevista > 0 ? sobraPrevista / socios : 0,
    previsto,
    projecao,
    recebido,
    aReceber: soma(itens.filter((i) => i.status === 'aberto' || i.status === 'atrasado' || i.status === 'previsto')),
    atrasado: soma(atrasadas),
    qtdAtrasadas: atrasadas.length,
    despesas,
    retiradas,
    sobra: recebido - despesas,
    ficaNaEmpresa: recebido - despesas - retiradas,
    calendario,
    participacao,
    caixa,
    metaReserva,
    mesesReserva,
    metaMensal: Number(config.meta_mensal) || 0,
    historico,
    renovacoes,
    alertasRenovacao: renovacoes.filter((k) => k.ren.nivel === 'vencida' || k.ren.nivel === 'perto').length,
  }
}

// ---- Estratégia de distribuição da sobra (aba 🎯 Estratégia, só CEOs)
// Teto do MEI: R$ 81 mil por ano = R$ 6.750 por mês, em média. Acima disso o DAS fixo vira uma porcentagem
// do faturamento (Simples Nacional). Os 6% são estimativa — quem confirma é o contador.
export const TETO_MEI = 6750
export const ALIQUOTA_SIMPLES = 6
export const CATEGORIA_IMPOSTO = 'Impostos'

// Divide a sobra conforme as porcentagens. Com a reserva cheia, a parte dela vai para o destino escolhido.
export function dividir(sobra, est, socios, reservaCheia = false) {
  const s = Math.max(0, sobra)
  let soc = (s * (est.pct_socios || 0)) / 100
  let res = (s * (est.pct_reserva || 0)) / 100
  let rei = (s * (est.pct_reinvest || 0)) / 100
  const imp = (s * (est.pct_impostos || 0)) / 100
  const desviou = reservaCheia && res > 0 && est.apos_meta !== 'reserva'
  if (desviou) {
    if (est.apos_meta === 'reinvest') rei += res
    else soc += res
    res = 0
  }
  return { sobra, soc, porSocio: soc / (socios || 1), res, rei, imp, desviou }
}

// Próximos 12 meses: entra 1 cliente novo a cada `cada` meses (0 = nenhum), com valor `ticket`.
// `custo` = despesas fixas sem impostos; `impostoFixo` = DAS (despesas fixas da categoria Impostos).
export function projetar({ faturamento, custo, impostoFixo, ticket, cada, est, socios, reserva = 0, mesesReserva = 3 }) {
  const meses = []
  let guardado = reserva
  for (let m = 1; m <= 12; m++) {
    const f = faturamento + (cada > 0 ? Math.floor(m / cada) * ticket : 0)
    const mei = f <= TETO_MEI
    const imposto = mei ? impostoFixo : (f * ALIQUOTA_SIMPLES) / 100
    const despesas = custo + imposto
    const meta = mesesReserva * despesas
    const d = dividir(f - despesas, est, socios, meta > 0 && guardado >= meta)
    guardado += d.res
    meses.push({ m, f, mei, imposto, despesas, ...d, guardado })
  }
  return meses
}

export const POTES = [
  { id: 'reserva', nome: 'Reserva', cor: 'bg-sky-600' },
  { id: 'reinvest', nome: 'Reinvestimento', cor: 'bg-emerald-600' },
  { id: 'impostos', nome: 'Impostos', cor: 'bg-violet-600' },
]

// Saldo de cada pote = entradas − saídas (a reserva começa no "saldo inicial" das Regras)
export function saldos(movimentos = [], est = {}) {
  const out = { reserva: Number(est.reserva_guardada) || 0, reinvest: 0, impostos: 0 }
  for (const m of movimentos) if (m.pote in out) out[m.pote] += (m.sentido === 'saida' ? -1 : 1) * (Number(m.valor) || 0)
  return out
}

// Reserva como estava ANTES da divisão deste mês. É ela que diz se a reserva já estava cheia: usar o saldo atual
// fazia o "Atualizar" desviar (e tirar do pote) justamente o dinheiro do mês que encheu a reserva.
export const reservaAntesDoMes = (movimentos = [], est = {}, mes) => saldos(movimentos.filter((m) => !m.mes || m.mes < mes), est).reserva

// O saldo do reinvestimento enche os objetivos na ordem; `porMes` = quanto entra por mês (para "faltam N meses")
export function encherObjetivos(objetivos = [], saldo = 0, porMes = 0) {
  let resta = Math.max(0, saldo)
  let acumulado = 0
  return objetivos
    .filter((o) => !o.feito_em)
    .map((o) => {
      const guardado = Math.min(resta, Number(o.valor) || 0)
      resta -= guardado
      acumulado += (Number(o.valor) || 0) - guardado
      const meses = acumulado <= 0 ? 0 : porMes > 0 ? Math.ceil(acumulado / porMes) : null
      return { ...o, guardado, falta: (Number(o.valor) || 0) - guardado, meses }
    })
}

// Gasto do mês por categoria × limite. nivel: ok | atencao (≥ 80%) | estourou (> 100%) | livre (sem limite)
export function gastosPorCategoria(recibosMes = [], limites = {}, categorias = []) {
  const gasto = {}
  for (const r of recibosMes) if (r.categoria !== RETIRADA) gasto[r.categoria || 'Outros'] = (gasto[r.categoria || 'Outros'] || 0) + (Number(r.valor) || 0)
  return categorias
    .filter((c) => c !== RETIRADA && (limites[c] > 0 || gasto[c] > 0))
    .map((c) => {
      const limite = Number(limites[c]) || 0
      const g = gasto[c] || 0
      const pct = limite ? (g / limite) * 100 : 0
      const nivel = !limite ? 'livre' : pct > 100 ? 'estourou' : pct >= 80 ? 'atencao' : 'ok'
      return { categoria: c, gasto: g, limite, pct, nivel }
    })
    .sort((a, b) => (b.limite ? b.pct : -1) - (a.limite ? a.pct : -1))
}

// Média de gasto por categoria nos 3 meses anteriores (sugestão de limite)
export function mediaCategoria(recibos = [], mes, categoria) {
  const meses = [1, 2, 3].map((i) => somaMes(mes, -i))
  const total = recibos.filter((r) => r.categoria === categoria && meses.some((m) => r.data.startsWith(m))).reduce((t, r) => t + (Number(r.valor) || 0), 0)
  return total / 3
}
