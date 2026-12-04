import { useState } from 'react'
import { STATUS, hojeISO } from '../lib/constants'
import { PilhaAvatares } from './ui'
import { participantes } from '../lib/prazo'

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function Calendario({ conteudos, mapas, onOpen, onNovoData }) {
  const h = new Date()
  const [mes, setMes] = useState({ y: h.getFullYear(), m: h.getMonth() })
  const primeiro = new Date(mes.y, mes.m, 1).getDay()
  const diasNoMes = new Date(mes.y, mes.m + 1, 0).getDate()
  const celulas = [...Array(primeiro).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)]
  while (celulas.length % 7) celulas.push(null)
  const hoje = hojeISO()
  const navegar = (n) => setMes(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }))

  return (
    <div className="px-4 pb-6 sm:px-6">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => navegar(-1)} className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm hover:bg-slate-50">‹</button>
        <h3 className="min-w-40 text-center font-semibold">{MESES[mes.m]} {mes.y}</h3>
        <button onClick={() => navegar(1)} className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm hover:bg-slate-50">›</button>
        <button onClick={() => setMes({ y: h.getFullYear(), m: h.getMonth() })} className="ml-2 text-sm text-sky-700 hover:underline">Hoje</button>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 gap-px">
        {DIAS.map((d) => (
          <div key={d} className="bg-slate-50 py-2 text-center text-xs font-semibold text-slate-500">{d}</div>
        ))}
        {celulas.map((d, i) => {
          const data = d && iso(mes.y, mes.m, d)
          const itens = d ? conteudos.filter((c) => c.data_publicacao === data) : []
          return (
            <div
              key={i}
              onClick={() => d && onNovoData(data)}
              className={`min-h-20 bg-white p-1 sm:min-h-28 sm:p-1.5 ${d ? 'cursor-pointer hover:bg-slate-50' : 'bg-slate-50'}`}
            >
              {d && (
                <span className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${data === hoje ? 'bg-ink-900 font-bold text-white' : 'text-slate-500'}`}>
                  {d}
                </span>
              )}
              <div className="space-y-1">
                {itens.map((c) => {
                  const st = STATUS.find((s) => s.id === c.status)
                  return (
                    <button
                      key={c.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen(c)
                      }}
                      className="flex w-full items-center gap-1 truncate rounded-md px-1 py-0.5 text-left text-[10px] font-medium text-white sm:text-xs"
                      style={{ background: mapas.clientes[c.cliente]?.cor || '#64748b' }}
                      title={`${mapas.clientes[c.cliente]?.empresa} · ${c.titulo} · ${st?.nome}`}
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full bg-white ${c.status === 'postado' ? '' : 'opacity-50'}`} />
                      <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                      <span className="hidden sm:flex">
                        <PilhaAvatares usuarios={participantes(c).map((p) => mapas.usuarios[p])} max={3} size="xs" />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">Toque num dia vazio para criar um conteúdo naquela data. Ponto cheio = já postado.</p>
    </div>
  )
}
