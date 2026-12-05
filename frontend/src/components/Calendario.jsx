import { useState } from 'react'
import { STATUS, corTexto, dataCurta, hojeISO } from '../lib/constants'
import { PilhaAvatares } from './ui'
import { useCelular } from './Shell'
import { quemFaz } from '../lib/fluxo'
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
  const celular = useCelular()
  const [dia, setDia] = useState(hoje) // celular: dia escolhido, com a lista embaixo
  const navegar = (n) => {
    const novo = { y: mes.m + n < 0 ? mes.y - 1 : mes.m + n > 11 ? mes.y + 1 : mes.y, m: (mes.m + n + 12) % 12 }
    setMes(novo)
    // ao trocar de mês, o dia escolhido vai para hoje (se for o mês atual) ou para o dia 1
    setDia(hoje.startsWith(iso(novo.y, novo.m, 1).slice(0, 8)) ? hoje : iso(novo.y, novo.m, 1))
  }
  const doDia = (data) => conteudos.filter((c) => c.data_publicacao === data)
  const corPessoa = (c) => (mapas.usuarios[quemFaz(c)] || mapas.usuarios[c.responsavel])?.cor || mapas.clientes[c.cliente]?.cor || '#64748b'

  if (celular) {
    const itensDia = doDia(dia)
    return (
      <div className="px-4 pb-6">
        <div className="mb-3 flex items-center gap-1">
          <button onClick={() => navegar(-1)} className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-lg shadow-sm" aria-label="Mês anterior">‹</button>
          <h3 className="flex-1 text-center font-semibold">{MESES[mes.m]} {mes.y}</h3>
          <button onClick={() => navegar(1)} className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-lg shadow-sm" aria-label="Próximo mês">›</button>
          <button
            onClick={() => {
              setMes({ y: h.getFullYear(), m: h.getMonth() })
              setDia(hoje)
            }}
            className="h-11 px-3 text-sm font-medium text-sky-700"
          >
            Hoje
          </button>
        </div>
        <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {DIAS.map((d) => (
            <div key={d} className="py-1.5 text-center text-xs font-semibold text-slate-500">{d[0]}</div>
          ))}
          {celulas.map((d, i) => {
            if (!d) return <div key={i} />
            const data = iso(mes.y, mes.m, d)
            const itens = doDia(data)
            const escolhido = data === dia
            return (
              <button
                key={i}
                onClick={() => setDia(data)}
                aria-pressed={escolhido}
                aria-label={`${d} de ${MESES[mes.m]}: ${itens.length ? `${itens.length} post${itens.length > 1 ? 's' : ''}` : 'nenhum post'}`}
                className={`flex h-14 flex-col items-center justify-start gap-1 pt-1.5 ${escolhido ? 'bg-sky-50' : ''}`}
              >
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${data === hoje ? 'bg-ink-900 font-bold text-white' : escolhido ? 'font-bold text-slate-900 ring-2 ring-ink-900' : 'text-slate-700'}`}>
                  {d}
                </span>
                <span className="flex items-center gap-0.5" aria-hidden>
                  {itens.slice(0, 3).map((c) => (
                    <span key={c.id} className="h-1.5 w-1.5 rounded-full" style={{ background: corPessoa(c) }} />
                  ))}
                  {itens.length > 3 && <span className="text-[9px] font-semibold leading-none text-slate-500">+{itens.length - 3}</span>}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="font-semibold text-slate-800">{dia === hoje ? 'Hoje' : dataCurta(dia)} · {itensDia.length ? `${itensDia.length} post${itensDia.length > 1 ? 's' : ''}` : 'nenhum post'}</h4>
            <button onClick={() => onNovoData(dia)} className="rounded-lg px-3 py-2 text-sm font-medium text-sky-700 active:bg-sky-50">+ Novo neste dia</button>
          </div>
          <div key={dia} className="space-y-2">
            {itensDia.map((c, i) => {
              const st = STATUS.find((x) => x.id === c.status)
              const cli = mapas.clientes[c.cliente]
              return (
                <button
                  key={c.id}
                  onClick={() => onOpen(c)}
                  className="item-entrar flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left active:bg-slate-50"
                  style={{ boxShadow: `inset 4px 0 0 ${corPessoa(c)}`, '--i': i }}
                >
                  <span className="min-w-0 flex-1 pl-1">
                    <span className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cli?.cor || '#94a3b8' }} />
                      <span className="truncate">{cli?.empresa}</span>
                    </span>
                    <span className="mt-0.5 block font-medium text-slate-900">{c.titulo}</span>
                    <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <span className={`h-2 w-2 rounded-full ${st?.cor}`} /> {st?.nome} · {c.formato}
                    </span>
                  </span>
                  <PilhaAvatares usuarios={participantes(c).map((p) => mapas.usuarios[p])} max={3} />
                </button>
              )
            })}
            {!itensDia.length && <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-sm text-slate-500">Nada marcado para este dia.</p>}
          </div>
          <p className="mt-3 text-xs text-slate-500">Bolinha = cor de quem faz o post. Toque num dia para ver os posts.</p>
        </div>
      </div>
    )
  }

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
                  // cor da etiqueta = quem está fazendo o conteúdo (etapa na vez); sem fluxo, quem posta; senão o cliente
                  const dono = mapas.usuarios[quemFaz(c)] || mapas.usuarios[c.responsavel]
                  const corCliente = mapas.clientes[c.cliente]?.cor || '#64748b'
                  const fundo = dono?.cor || corCliente
                  const texto = corTexto(fundo)
                  return (
                    <button
                      key={c.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen(c)
                      }}
                      className="flex w-full items-center gap-1 truncate rounded-md border-l-4 px-1 py-0.5 text-left text-[10px] font-medium sm:text-xs"
                      style={{ background: fundo, color: texto, borderLeftColor: corCliente }}
                      title={`${mapas.clientes[c.cliente]?.empresa} · ${c.titulo} · ${st?.nome}${dono ? ` · Responsável: ${dono.nome}` : ''}`}
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${c.status === 'postado' ? '' : 'opacity-50'}`} style={{ background: texto }} />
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
      <p className="mt-2 text-xs text-slate-500">Cor da etiqueta = quem a 1ª etapa escolheu para fazer · faixa à esquerda = cor do cliente · ponto cheio = já postado. Toque num dia vazio para criar um conteúdo naquela data.</p>
    </div>
  )
}
