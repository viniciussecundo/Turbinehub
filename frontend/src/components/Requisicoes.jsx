// "📥 Requisições para você": demandas em que a pessoa foi marcada e ainda não aceitou (tipo aceitar uma missão)
import { useState } from 'react'
import { dataCurta } from '../lib/constants'
import { haQuanto } from '../lib/prazo'
import { indicesNaVez } from '../lib/fluxo'
import { Avatar } from './ui'
import { trafegoDe } from '../lib/trafego'

export function Requisicoes({ itens, trafego = [], eu, mapas, onAceitar, onAprovarTrafego, onVer }) {
  const [aberto, setAberto] = useState(false) // fechado = uma linha só, para o quadro não descer
  const [aceitando, setAceitando] = useState(null)
  const total = itens.length + trafego.length
  if (!total) return null

  async function aceitar(c, fn = onAceitar) {
    setAceitando(c.id)
    try {
      await fn(c)
    } finally {
      setAceitando(null)
    }
  }

  return (
    <section className="mx-4 mb-3 overflow-hidden rounded-xl border border-indigo-200 border-l-4 border-l-indigo-500 bg-indigo-50 aviso-solido shadow-sm sm:mx-6" aria-label="Requisições para você">
      <button
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <span className="text-sm font-bold text-indigo-800">
          📥 {total === 1 ? '1 requisição nova para você' : `${total} requisições novas para você`}
          <span className="ml-1 font-normal text-slate-600 max-md:hidden">· {itens.length ? 'aceite para começar' : 'aprove para o tráfego'}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-indigo-700">
          {aberto ? 'Fechar' : 'Ver'}
          <span aria-hidden="true" className={`text-xs transition ${aberto ? 'rotate-180' : ''}`}>▾</span>
        </span>
      </button>
      {aberto && (
        <ul className="scroll-x flex gap-2 overflow-x-auto px-3 pb-3">
          {trafego.map((c) => {
            const t = trafegoDe(c)
            const quem = mapas.usuarios[t.pedido_por] || mapas.usuarios[c.responsavel]
            const cliente = mapas.clientes[c.cliente]
            return (
              <li key={'t' + c.id} className="flex w-72 shrink-0 flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex items-start gap-2">
                  <Avatar usuario={quem} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.titulo}</p>
                    <p className="truncate text-xs text-slate-500">
                      {cliente?.empresa || 'Sem cliente'} · {quem ? `de ${quem.nome.split(' ')[0]}` : ''} · {haQuanto(t.pedido_em || c.updated)}
                    </p>
                  </div>
                </div>
                <p className="rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700">🚀 Tráfego: {(t.canais || []).join(', ')}</p>
                {t.recado && <p className="line-clamp-2 text-xs text-slate-600">💬 {t.recado}</p>}
                <p className="text-xs text-slate-500">{c.data_publicacao ? <>Publica {dataCurta(c.data_publicacao)}</> : 'Sem data de publicação'}</p>
                <div className="mt-auto flex gap-2">
                  <button onClick={() => onVer(c)} className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
                    Ver
                  </button>
                  <button
                    onClick={() => aceitar(c, onAprovarTrafego)}
                    disabled={aceitando === c.id}
                    className="flex-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {aceitando === c.id ? 'Aprovando…' : '✅ Aprovar'}
                  </button>
                </div>
              </li>
            )
          })}
          {itens.map((c) => {
            const i = c.envolvidos.findIndex((e) => e.perfil === eu && !e.feito)
            const minha = c.envolvidos[i]
            const vez = indicesNaVez(c).includes(i)
            const antes = mapas.usuarios[c.envolvidos[i - 1]?.perfil]
            const quem = mapas.usuarios[c.responsavel]
            const cliente = mapas.clientes[c.cliente]
            return (
              <li key={c.id} className="flex w-72 shrink-0 flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex items-start gap-2">
                  <Avatar usuario={quem} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.titulo}</p>
                    <p className="truncate text-xs text-slate-500">
                      {cliente?.empresa || 'Sem cliente'} · {quem ? `posta: ${quem.nome.split(' ')[0]}` : 'sem quem posta'} · {haQuanto(c.updated)}
                    </p>
                  </div>
                </div>
                {minha?.tarefa && <p className="line-clamp-2 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700">🎯 Etapa {i + 1}: {minha.tarefa}</p>}
                <p className={`text-xs font-medium ${vez ? 'text-sky-800' : 'text-slate-600'}`}>
                  {vez ? '▶ Já é a sua vez' : `⏳ Na fila: começa quando ${antes?.nome?.split(' ')[0] || 'a etapa anterior'} entregar`}
                </p>
                <p className="text-xs text-slate-500">
                  {minha?.entrega ? <>📦 Entregar até <b className="text-slate-700">{dataCurta(minha.entrega)}</b></> : 'Sem data de entrega'}
                  {c.data_publicacao && <> · publica {dataCurta(c.data_publicacao)}</>}
                </p>
                <div className="mt-auto flex gap-2">
                  <button onClick={() => onVer(c)} className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
                    Ver
                  </button>
                  <button
                    onClick={() => aceitar(c)}
                    disabled={aceitando === c.id}
                    className="flex-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {aceitando === c.id ? 'Aceitando…' : '✅ Aceitar'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
