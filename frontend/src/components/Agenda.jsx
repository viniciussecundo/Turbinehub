import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { brl, hojeISO, pode } from '../lib/constants'
import { datasVarejo } from '../lib/varejo'
import { Avatar, Campo, Modal, inputCls } from './ui'
import { Fab } from './Shell'

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const somaDiasISO = (dataISO, n) => {
  const [y, m, d] = dataISO.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return iso(x.getFullYear(), x.getMonth(), x.getDate())
}

export const TIPOS_EVENTO = {
  reuniao: { nome: 'Reunião', cor: '#0ea5e9', icone: '👥' },
  entrega: { nome: 'Entrega', cor: '#8b5cf6', icone: '📦' },
  gravacao: { nome: 'Gravação / foto', cor: '#ec4899', icone: '🎬' },
  prazo: { nome: 'Prazo', cor: '#ef4444', icone: '⏰' },
  outro: { nome: 'Outro', cor: '#64748b', icone: '📌' },
}

const FILTROS = {
  eventos: 'Compromissos',
  varejo: 'Datas do varejo',
  posts: 'Posts',
  vencimentos: 'Vencimentos',
}

function rotuloDia(data, hoje) {
  if (data === hoje) return 'Hoje'
  if (data === somaDiasISO(hoje, 1)) return 'Amanhã'
  const [y, m, d] = data.split('-').map(Number)
  const s = new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function Agenda({ sessao, eventos, conteudos, clientes, usuarios, mapas, notificar, onAlterado, onAbrirConteudo, onSessaoExpirada }) {
  const h = new Date()
  const hoje = hojeISO()
  const [mes, setMes] = useState({ y: h.getFullYear(), m: h.getMonth() })
  const [visao, setVisao] = useState('proximos')
  const verPosts = pode(sessao, 'conteudos')
  const verFin = pode(sessao, 'financeiro')
  const [filtros, setFiltros] = useState({ eventos: true, varejo: true, posts: verPosts, vencimentos: verFin })
  const [cobrancas, setCobrancas] = useState([])
  const [modal, setModal] = useState(null) // null | { evento } | { padrao }

  useEffect(() => {
    if (!verFin) return setCobrancas([])
    api.listFin('cobrancas').then(setCobrancas).catch((e) => e?.sessaoExpirada && onSessaoExpirada())
  }, [verFin, eventos, onSessaoExpirada])

  // Tudo que aparece na agenda, num formato só
  const itens = useMemo(() => {
    const out = []
    if (filtros.eventos) {
      for (const e of eventos) {
        const t = TIPOS_EVENTO[e.tipo] || TIPOS_EVENTO.outro
        out.push({ chave: 'e' + e.id, tipo: 'evento', data: e.data, hora: e.hora, titulo: e.titulo, cor: t.cor, icone: t.icone, sub: [t.nome, mapas.clientes[e.cliente]?.empresa].filter(Boolean).join(' · '), ref: e, pessoa: mapas.usuarios[e.responsavel] })
      }
    }
    if (filtros.varejo) {
      for (const ano of [h.getFullYear() - 1, h.getFullYear(), h.getFullYear() + 1]) {
        for (const v of datasVarejo(ano)) {
          out.push({ chave: 'v' + v.data + v.nome, tipo: 'varejo', data: v.data, titulo: v.nome, cor: '#f59e0b', icone: '🛍️', sub: v.dica || 'Data do varejo', ref: v })
          if (v.planejar) out.push({ chave: 'p' + v.data + v.nome, tipo: 'planejar', data: v.planejar, titulo: `Planejar: ${v.nome}`, cor: '#fbbf24', icone: '💡', sub: `Faltam ${v.antecedencia} dias para ${v.nome}`, ref: v })
        }
      }
    }
    if (filtros.posts && verPosts) {
      for (const c of conteudos) {
        if (!c.data_publicacao) continue
        const cli = mapas.clientes[c.cliente]
        out.push({ chave: 'c' + c.id, tipo: 'post', data: c.data_publicacao, titulo: c.titulo, cor: cli?.cor || '#64748b', icone: c.status === 'postado' ? '✅' : '📱', sub: [cli?.empresa, c.formato].filter(Boolean).join(' · '), ref: c, pessoa: mapas.usuarios[c.responsavel] })
      }
    }
    if (filtros.vencimentos && verFin) {
      for (const c of cobrancas) {
        if (c.status !== 'aberto') continue
        const atrasada = c.vencimento < hoje
        out.push({ chave: 'f' + c.id, tipo: 'vencimento', data: c.vencimento, titulo: `${atrasada ? 'Atrasado' : 'Vence'}: ${mapas.clientes[c.cliente]?.empresa || 'Cliente'}`, cor: atrasada ? '#dc2626' : '#059669', icone: '💰', sub: `${c.descricao || 'Cobrança'} · ${brl(c.valor)}`, ref: c })
      }
    }
    return out.sort((a, b) => (a.data + (a.hora || '99')).localeCompare(b.data + (b.hora || '99')))
  }, [filtros, eventos, conteudos, cobrancas, mapas, verPosts, verFin, hoje]) // eslint-disable-line react-hooks/exhaustive-deps

  const porDia = useMemo(() => {
    const m = {}
    for (const i of itens) (m[i.data] ||= []).push(i)
    return m
  }, [itens])

  function abrirItem(i) {
    if (i.tipo === 'evento') setModal({ evento: i.ref })
    else if (i.tipo === 'post') onAbrirConteudo(i.ref)
    else notificar(`${i.icone} ${i.titulo} — ${i.sub}`)
  }

  const proximos = itens.filter((i) => i.data >= hoje && i.data <= somaDiasISO(hoje, 60))
  const diasProximos = [...new Set(proximos.map((i) => i.data))]
  const atrasados = itens.filter((i) => i.tipo === 'vencimento' && i.data < hoje)

  const primeiro = new Date(mes.y, mes.m, 1).getDay()
  const diasNoMes = new Date(mes.y, mes.m + 1, 0).getDate()
  const celulas = [...Array(primeiro).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)]
  while (celulas.length % 7) celulas.push(null)
  const navegar = (n) => setMes(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 px-4 pb-3 pt-3 sm:px-6 md:pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="hidden md:block">
            <h2 className="text-xl font-bold">Agenda</h2>
            <p className="text-sm text-slate-500">Compromissos da equipe, datas do varejo{verPosts && ', posts'}{verFin && ' e vencimentos'} num lugar só.</p>
          </div>
          <div className="flex w-full items-center gap-2 md:w-auto">
            <div className="flex flex-1 rounded-lg bg-white p-0.5 shadow-sm md:flex-none">
              {[['proximos', 'Próximos'], ['mes', 'Mês']].map(([id, nome]) => (
                <button key={id} onClick={() => setVisao(id)} className={`flex-1 rounded-md px-3 py-2 text-sm md:flex-none md:py-1.5 ${visao === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
                  {nome}
                </button>
              ))}
            </div>
            <button onClick={() => setModal({ padrao: {} })} className="hidden rounded-lg bg-turbo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-600 md:block">
              + Compromisso
            </button>
          </div>
        </div>
        <div className="scroll-x -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {Object.entries(FILTROS)
            .filter(([id]) => (id === 'posts' ? verPosts : id === 'vencimentos' ? verFin : true))
            .map(([id, nome]) => (
              <button
                key={id}
                onClick={() => setFiltros((f) => ({ ...f, [id]: !f[id] }))}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium md:py-1 ${filtros[id] ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 bg-white text-slate-500'}`}
              >
                {filtros[id] ? '✓ ' : ''}
                {nome}
              </button>
            ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-28 sm:px-6 md:pb-6">
        {visao === 'proximos' && (
          <div className="mx-auto max-w-3xl space-y-4">
            {atrasados.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="mb-2 text-sm font-semibold text-red-700">Cobranças atrasadas ({atrasados.length})</p>
                {atrasados.map((i) => <Linha key={i.chave} item={i} onClick={() => abrirItem(i)} />)}
              </div>
            )}
            {diasProximos.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nada nos próximos 60 dias.</p>}
            {diasProximos.map((d) => (
              <section key={d}>
                <h3 className={`mb-1.5 text-xs font-semibold uppercase tracking-wide ${d === hoje ? 'text-turbo-600' : 'text-slate-500'}`}>{rotuloDia(d, hoje)}</h3>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {porDia[d].map((i) => <Linha key={i.chave} item={i} onClick={() => abrirItem(i)} />)}
                </div>
              </section>
            ))}
          </div>
        )}

        {visao === 'mes' && (
          <>
            <div className="mb-3 flex items-center gap-2">
              <button onClick={() => navegar(-1)} className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm hover:bg-slate-50" aria-label="Mês anterior">‹</button>
              <h3 className="min-w-40 text-center font-semibold">{MESES[mes.m]} {mes.y}</h3>
              <button onClick={() => navegar(1)} className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm hover:bg-slate-50" aria-label="Próximo mês">›</button>
              <button onClick={() => setMes({ y: h.getFullYear(), m: h.getMonth() })} className="ml-2 text-sm text-turbo-600 hover:underline">Hoje</button>
            </div>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200">
              {DIAS.map((d) => (
                <div key={d} className="bg-slate-50 py-2 text-center text-xs font-semibold text-slate-500">{d}</div>
              ))}
              {celulas.map((d, idx) => {
                const data = d && iso(mes.y, mes.m, d)
                const doDia = (d && porDia[data]) || []
                return (
                  <div
                    key={idx}
                    onClick={() => d && setModal({ padrao: { data } })}
                    className={`min-h-20 bg-white p-1 sm:min-h-28 sm:p-1.5 ${d ? 'cursor-pointer hover:bg-slate-50' : 'bg-slate-50'}`}
                  >
                    {d && (
                      <span className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${data === hoje ? 'bg-turbo-500 font-bold text-white' : 'text-slate-500'}`}>{d}</span>
                    )}
                    <div className="space-y-1">
                      {doDia.slice(0, 3).map((i) => (
                        <button
                          key={i.chave}
                          onClick={(e) => {
                            e.stopPropagation()
                            abrirItem(i)
                          }}
                          title={`${i.titulo} · ${i.sub}`}
                          className={`flex w-full items-center gap-1 truncate rounded-md px-1 py-0.5 text-left text-[10px] font-medium sm:text-xs ${i.tipo === 'planejar' ? 'border border-dashed border-amber-400 bg-amber-50 text-amber-800' : 'text-white'}`}
                          style={i.tipo === 'planejar' ? undefined : { background: i.cor }}
                        >
                          <span className="hidden sm:inline">{i.icone}</span>
                          <span className="truncate">{i.hora ? `${i.hora} ` : ''}{i.titulo}</span>
                        </button>
                      ))}
                      {doDia.length > 3 && <p className="px-1 text-[10px] text-slate-500">+{doDia.length - 3}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">Toque num dia para marcar um compromisso naquela data. 💡 = hora de começar a planejar a campanha.</p>
          </>
        )}
      </div>

      <Fab rotulo="Compromisso" onClick={() => setModal({ padrao: {} })} />

      <EventoModal
        modal={modal}
        clientes={clientes}
        usuarios={usuarios}
        sessao={sessao}
        onClose={() => setModal(null)}
        onSalvo={(msg) => {
          setModal(null)
          notificar(msg)
          onAlterado()
        }}
        onSessaoExpirada={onSessaoExpirada}
      />
    </div>
  )
}

function Linha({ item: i, onClick }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-slate-50">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base ${i.tipo === 'planejar' ? 'border border-dashed border-amber-400 bg-amber-50' : ''}`}
        style={i.tipo === 'planejar' ? undefined : { background: i.cor + '22' }}
      >
        {i.icone}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{i.titulo}</span>
        <span className="block truncate text-xs text-slate-500">{i.sub}</span>
      </span>
      {i.hora && <span className="text-sm font-semibold tabular-nums text-slate-700">{i.hora}</span>}
      {i.pessoa && <Avatar usuario={i.pessoa} />}
    </button>
  )
}

const vazio = { titulo: '', tipo: 'reuniao', data: '', hora: '', cliente: '', responsavel: '', descricao: '', link: '' }

function EventoModal({ modal, clientes, usuarios, sessao, onClose, onSalvo, onSessaoExpirada }) {
  const ev = modal?.evento
  const [f, setF] = useState(vazio)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!modal) return
    setErro('')
    setConfirmar(false)
    setF(ev ? { ...vazio, ...ev } : { ...vazio, data: hojeISO(), responsavel: sessao.id, ...modal.padrao })
  }, [modal, ev, sessao.id])

  if (!modal) return null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function salvar(e) {
    e.preventDefault()
    if (!f.titulo.trim() || !f.data) return setErro('Preencha o título e a data.')
    setSalvando(true)
    setErro('')
    try {
      const dados = Object.fromEntries(Object.keys(vazio).map((k) => [k, typeof f[k] === 'string' ? f[k].trim() : f[k]]))
      await api.saveEvento(dados, ev?.id)
      onSalvo(ev ? 'Compromisso atualizado' : 'Compromisso marcado')
    } catch (err) {
      if (err?.sessaoExpirada) return onSessaoExpirada()
      setErro(err.message)
    } finally {
      setSalvando(false)
    }
  }

  async function excluir() {
    try {
      await api.deleteEvento(ev.id)
      onSalvo('Compromisso excluído')
    } catch (err) {
      setErro(err.message)
    }
  }

  return (
    <Modal aberto onClose={onClose} titulo={ev ? 'Editar compromisso' : 'Novo compromisso'} largura="max-w-lg">
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        <Campo label="Título *" className="sm:col-span-2">
          <input className={inputCls} value={f.titulo} onChange={set('titulo')} placeholder="Ex.: Reunião de pauta com o Mercado Padrão" autoFocus={!ev} />
        </Campo>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-600">Tipo</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(TIPOS_EVENTO).map(([id, t]) => (
              <button
                type="button"
                key={id}
                onClick={() => setF((x) => ({ ...x, tipo: id }))}
                className={`rounded-full border px-3 py-1.5 text-sm ${f.tipo === id ? 'text-white' : 'border-slate-300 text-slate-600'}`}
                style={f.tipo === id ? { background: t.cor, borderColor: t.cor } : undefined}
              >
                {t.icone} {t.nome}
              </button>
            ))}
          </div>
        </div>
        <Campo label="Data *">
          <input className={inputCls} type="date" value={f.data} onChange={set('data')} required />
        </Campo>
        <Campo label="Horário (opcional)">
          <input className={inputCls} type="time" value={f.hora} onChange={set('hora')} />
        </Campo>
        <Campo label="Cliente">
          <select className={inputCls} value={f.cliente} onChange={set('cliente')}>
            <option value="">Nenhum (interno)</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
          </select>
        </Campo>
        <Campo label="Responsável">
          <select className={inputCls} value={f.responsavel} onChange={set('responsavel')}>
            <option value="">Ninguém</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </Campo>
        <Campo label="Link (Meet, Zoom, Drive…)" className="sm:col-span-2">
          <input className={inputCls} type="url" value={f.link} onChange={set('link')} placeholder="https://meet.google.com/…" />
        </Campo>
        <Campo label="Detalhes" className="sm:col-span-2">
          <textarea className={`${inputCls} min-h-20`} value={f.descricao} onChange={set('descricao')} />
        </Campo>
        {ev?.link && (
          <a href={ev.link} target="_blank" rel="noreferrer" className="text-sm font-medium text-turbo-600 underline sm:col-span-2">
            Abrir link do compromisso ↗
          </a>
        )}
        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}
        <div className="flex items-center justify-between gap-2 sm:col-span-2">
          {ev ? (
            confirmar ? (
              <span className="text-sm">
                Excluir? <button type="button" onClick={excluir} className="font-semibold text-red-600 underline">Sim</button>{' '}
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
            <button disabled={salvando} className="rounded-lg bg-turbo-500 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-600 disabled:opacity-50">
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
