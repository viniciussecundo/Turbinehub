// Gamificação leve — tudo calculado com dados que já existem (fonte única dessas regras no front).
// 1) 🔥 Sequência de entregas no prazo (pessoal)  2) 🎯 Meta da semana (coletiva)  3) ☀️ Sequência de dias no Hub (ranking)
import { hojeISO } from './constants'

export const META_SEMANAL = 20

// ---------------------------------------------------------------------------
// ☀️ Dias seguidos entrando no Hub — o "dia" vira às 6h de Brasília (igual ao servidor)
// ---------------------------------------------------------------------------
export const diaHub = (ms = Date.now()) => new Date(ms - 9 * 3600e3).toISOString().slice(0, 10)
const diaAntes = (dia) => new Date(Date.parse(dia + 'T12:00:00Z') - 86400e3).toISOString().slice(0, 10)

// sequência que ainda vale: entrou hoje ou ontem (se pulou um dia, zerou)
export function seqLogin(u, hoje = diaHub()) {
  if (!u?.login_dia || !u.login_seq) return 0
  return u.login_dia === hoje || u.login_dia === diaAntes(hoje) ? u.login_seq : 0
}
export const entrouHoje = (u, hoje = diaHub()) => u?.login_dia === hoje

// ranking: maior sequência primeiro; empate → recorde; depois nome
export const rankingLogin = (usuarios = []) =>
  usuarios
    .map((u) => ({ u, seq: seqLogin(u), hoje: entrouHoje(u) }))
    .sort((a, b) => b.seq - a.seq || (b.u.login_recorde || 0) - (a.u.login_recorde || 0) || a.u.nome.localeCompare(b.u.nome))

// ---------------------------------------------------------------------------
// 🔥 Entregas seguidas no prazo (só as etapas com data de entrega contam)
// ---------------------------------------------------------------------------
// data (calendário de Brasília) de um horário ISO do servidor
const diaBrasilia = (iso) => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(0, 10)

export function sequenciaEntregas(conteudos = [], eu) {
  const hoje = hojeISO()
  const fatos = []
  for (const c of conteudos) {
    for (const e of c?.envolvidos || []) {
      if (e?.perfil !== eu || !e.entrega) continue
      if (e.feito && e.entregue) fatos.push({ quando: e.entregue, ok: diaBrasilia(e.entregue) <= e.entrega })
      // etapa vencida e ainda não entregue também quebra a sequência
      else if (!e.feito && e.entrega < hoje) fatos.push({ quando: e.entrega + 'T23:59:59Z', ok: false })
    }
  }
  fatos.sort((a, b) => (a.quando < b.quando ? -1 : 1))
  let seq = 0
  for (let i = fatos.length - 1; i >= 0 && fatos[i].ok; i--) seq++
  return seq
}

// ---------------------------------------------------------------------------
// 🎯 Meta da semana: posts publicados de segunda a domingo
// ---------------------------------------------------------------------------
export function semanaAtual(hoje = hojeISO()) {
  const [y, m, d] = hoje.split('-').map(Number)
  const x = new Date(Date.UTC(y, m - 1, d))
  const seg = new Date(x - ((x.getUTCDay() + 6) % 7) * 86400e3)
  const dom = new Date(+seg + 6 * 86400e3)
  return { inicio: seg.toISOString().slice(0, 10), fim: dom.toISOString().slice(0, 10) }
}

export function progressoSemana(conteudos = [], meta = META_SEMANAL) {
  const { inicio, fim } = semanaAtual()
  const naSemana = (c) => c?.data_publicacao >= inicio && c.data_publicacao <= fim
  const postados = conteudos.filter((c) => c?.status === 'postado' && naSemana(c)).length
  const agendados = conteudos.filter((c) => c?.status === 'agendado' && naSemana(c)).length
  return { postados, agendados, meta, pct: Math.min(100, Math.round((postados / meta) * 100)), batida: postados >= meta, semana: inicio }
}

// ---------------------------------------------------------------------------
// 🎉 Confete leve (sem biblioteca). Respeita "reduzir movimento".
// ---------------------------------------------------------------------------
export function confete({ pecas = 90 } = {}) {
  if (typeof document === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const cores = ['#ea580c', '#fb923c', '#0ea5e9', '#22c55e', '#a855f7', '#facc15', '#f43f5e']
  const caixa = document.createElement('div')
  caixa.setAttribute('aria-hidden', 'true')
  caixa.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:90'
  for (let i = 0; i < pecas; i++) {
    const p = document.createElement('i')
    const tam = 6 + Math.random() * 6
    p.style.cssText = `position:absolute;top:-16px;left:${Math.random() * 100}%;width:${tam}px;height:${tam * 0.45}px;background:${cores[i % cores.length]};border-radius:2px;opacity:.95`
    caixa.appendChild(p)
    const dx = (Math.random() - 0.5) * 240
    const giro = (Math.random() - 0.5) * 1080
    p.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)' },
        { transform: `translate(${dx}px, ${window.innerHeight + 40}px) rotate(${giro}deg)` },
      ],
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 400, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' },
    )
  }
  document.body.appendChild(caixa)
  setTimeout(() => caixa.remove(), 4200)
}
