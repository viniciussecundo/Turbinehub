// Gamificação leve: ☀️ dias seguidos no Hub (barra do topo + ranking), 🎯 meta da semana, 🔥 entregas no prazo
import { useEffect, useMemo, useRef, useState } from 'react'
import { Avatar } from './ui'
import { confete, progressoSemana, rankingLogin, seqLogin } from '../lib/gamificacao'

const dias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`

// ☀️ Chip discreto na barra do topo; tocar abre o ranking de dias seguidos (todos veem)
export function SequenciaLogin({ usuarios = [], sessao }) {
  const [aberto, setAberto] = useState(false)
  const caixa = useRef(null)
  const eu = usuarios.find((u) => u.id === sessao.id) || sessao
  const seq = seqLogin(eu)
  const ranking = useMemo(() => rankingLogin(usuarios), [usuarios])

  useEffect(() => {
    if (!aberto) return
    const fora = (e) => !caixa.current?.contains(e.target) && setAberto(false)
    const esc = (e) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  return (
    <div ref={caixa} className="relative">
      <button
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-label={`Você está há ${dias(seq)} seguidos no Hub. Ver ranking`}
        title="Dias seguidos no Hub"
        className={`flex h-9 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums transition ${
          aberto ? 'bg-white/15 text-white' : 'text-amber-200 hover:bg-white/10 hover:text-white'
        }`}
      >
        <span aria-hidden="true">{seq >= 7 ? '🔥' : '☀️'}</span>
        {seq}
      </button>
      {aberto && (
        <div
          className="fixed inset-x-4 top-[calc(3.75rem+env(safe-area-inset-top))] z-50 rounded-2xl border border-white/10 bg-ink-950 p-3 text-white shadow-2xl md:absolute md:inset-x-auto md:right-0 md:top-11 md:w-72"
          role="dialog"
          aria-label="Ranking de dias seguidos no Hub"
        >
          <p className="px-1 font-display text-sm font-bold">☀️ Dias seguidos no Hub</p>
          <p className="px-1 pb-2 text-xs text-slate-400">Entre todo dia para manter a chama. O dia vira às 6h.</p>
          <ol className="space-y-0.5">
            {ranking.map(({ u, seq: s, hoje }, i) => (
              <li key={u.id} className={`flex items-center gap-2 rounded-lg px-1.5 py-1 ${u.id === sessao.id ? 'bg-white/10' : ''}`}>
                <span className="w-4 text-center text-xs text-slate-400 tabular-nums">{i + 1}</span>
                <Avatar usuario={u} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {u.nome.split(' ')[0]}
                  {u.id === sessao.id && <span className="text-slate-400"> (você)</span>}
                </span>
                {!hoje && s > 0 && <span className="text-[11px] text-amber-300" title="Ainda não entrou hoje">falta hoje</span>}
                <span className={`text-sm font-semibold tabular-nums ${s ? 'text-amber-200' : 'text-slate-500'}`}>
                  {s >= 7 ? '🔥' : '☀️'} {s}
                </span>
              </li>
            ))}
          </ol>
          {(eu.login_recorde || 0) > 0 && <p className="px-1 pt-2 text-xs text-slate-400">Seu recorde: {dias(eu.login_recorde)}</p>}
        </div>
      )}
    </div>
  )
}

// 🎯 Meta coletiva da semana (posts publicados de segunda a domingo); confete 1× por semana ao bater
export function MetaSemana({ conteudos }) {
  const p = useMemo(() => progressoSemana(conteudos), [conteudos])
  useEffect(() => {
    if (!p.batida) return
    const chave = `turbine-meta-${p.semana}`
    try {
      if (localStorage.getItem(chave)) return
      localStorage.setItem(chave, '1')
    } catch {}
    confete()
  }, [p.batida, p.semana])
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600" title={`${p.postados} publicados e ${p.agendados} agendados nesta semana (segunda a domingo)`}>
      <span className="whitespace-nowrap font-medium">{p.batida ? '🎉 Meta batida!' : '🎯 Meta da semana'}</span>
      <span
        className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 sm:w-32"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={p.meta}
        aria-valuenow={p.postados}
        aria-label="Posts publicados na semana"
      >
        <span className={`block h-full rounded-full ${p.batida ? 'bg-emerald-500' : 'bg-sky-500'}`} style={{ width: `${p.pct}%` }} />
      </span>
      <span className="whitespace-nowrap tabular-nums">
        <b className="text-slate-800">{p.postados}</b>/{p.meta} publicados
      </span>
      {/* em linha separada quando não cabe (no celular a linha toda estourava a largura da tela) */}
      {p.agendados > 0 && <span className="whitespace-nowrap text-slate-500">+{p.agendados} {p.agendados === 1 ? 'agendado' : 'agendados'}</span>}
    </div>
  )
}

// 🔥 Selo da minha sequência de entregas no prazo (Minha agenda)
export function SeloEntregas({ seq }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <span aria-hidden="true" className="text-lg">{seq ? '🔥' : '🌱'}</span>
      {seq ? (
        <span>
          <b className="tabular-nums">{seq}</b> {seq === 1 ? 'entrega' : 'entregas seguidas'} no prazo
          <span className="text-amber-900/80"> · atrasar uma etapa zera</span>
        </span>
      ) : (
        <span>Entregue a próxima etapa no prazo para começar sua sequência 🔥</span>
      )}
    </div>
  )
}

