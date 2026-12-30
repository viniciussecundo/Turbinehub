import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { brl, corTexto, hojeISO, pode } from '../lib/constants'
import { datasVarejo } from '../lib/varejo'
import { Avatar, Campo, Modal, PilhaAvatares, inputCls, focoAuto } from './ui'
import { Fab } from './Shell'
import { ehMinha, diasUteisAntes, participantes } from '../lib/prazo'
import { SeloEntregas } from './Gamificacao'
import { sequenciaEntregas } from '../lib/gamificacao'
import { estadoFluxo, precisaRevisar, prazoRevisao, quemFaz } from '../lib/fluxo'
import { encerrado, trafegoDe } from '../lib/trafego'

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const somaDiasISO = (dataISO, n) => {
  const [y, m, d] = dataISO.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return iso(x.getFullYear(), x.getMonth(), x.getDate())
}

export const TIPOS_EVENTO = {
  tarefa: { nome: 'Tarefa', cor: '#10b981', icone: '✅' },
  reuniao: { nome: 'Reunião', cor: '#0ea5e9', icone: '👥' },
  entrega: { nome: 'Entrega', cor: '#8b5cf6', icone: '📦' },
  gravacao: { nome: 'Captura de mídia', cor: '#ec4899', icone: '🎬' },
  evento: { nome: 'Evento', cor: '#f59e0b', icone: '🎉' },
  prazo: { nome: 'Prazo', cor: '#ef4444', icone: '⏰' },
  outro: { nome: 'Outro', cor: '#64748b', icone: '📌' },
}

const FILTROS = {
  producao: 'Produção (entregas)',
  eventos: 'Compromissos e tarefas',
  enviadas: 'Que enviei p/ outros',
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

export function Agenda({ sessao, eventos, conteudos, clientes, usuarios, mapas, notificar, onAlterado, onAbrirConteudo, onEntregar, novoPadrao, onNovoPadraoUsado, onSessaoExpirada }) {
  const h = new Date()
  const hoje = hojeISO()
  const [mes, setMes] = useState({ y: h.getFullYear(), m: h.getMonth() })
  const [visao, setVisao] = useState('proximos')
  const verPosts = pode(sessao, 'conteudos')
  const verFin = pode(sessao, 'financeiro')
  const eu = sessao.id
  const [quem, setQuem] = useState('minha') // minha | equipe
  const [filtros, setFiltros] = useState({ producao: verPosts, eventos: true, enviadas: false, varejo: true, posts: verPosts, vencimentos: verFin })
  const [cobrancas, setCobrancas] = useState([])
  const [modal, setModal] = useState(null) // null | { evento } | { padrao }

  // veio da ficha do conteúdo ("+ Marcar na agenda"): abre o formulário já vinculado
  useEffect(() => {
    if (!novoPadrao) return
    const { chave, ...padrao } = novoPadrao
    setQuem('equipe')
    setModal({ padrao })
    onNovoPadraoUsado?.() // senão o formulário abriria de novo toda vez que a pessoa voltasse para a Agenda
  }, [novoPadrao]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!verFin) return setCobrancas([])
    api.listFin('cobrancas').then(setCobrancas).catch((e) => e?.sessaoExpirada && onSessaoExpirada())
  }, [verFin, eventos, onSessaoExpirada])

  // Tudo que aparece na agenda, num formato só
  const itens = useMemo(() => {
    const out = []
    if (filtros.eventos) {
      for (const e of eventos) {
        const pessoal = e.escopo === 'pessoal'
        const meu = pessoal && e.dono === eu
        const enviei = pessoal && e.autor === eu && e.dono !== eu
        // Minha agenda: o que é meu + eventos da equipe (+ o que enviei, se ligado) | Equipe: só os da equipe
        if (quem === 'equipe' ? pessoal : pessoal && !meu && !(enviei && filtros.enviadas)) continue
        const t = TIPOS_EVENTO[e.tipo] || TIPOS_EVENTO.outro
        const origem = !pessoal ? '👥 Equipe' : enviei ? `📨 Para ${mapas.usuarios[e.dono]?.nome || '—'}` : e.autor !== eu ? `📨 De ${mapas.usuarios[e.autor]?.nome || '—'}` : '🔒 Particular'
        const vinculo = e.conteudo && conteudos.find((c) => c.id === e.conteudo)
        out.push({
          chave: 'e' + e.id, tipo: 'evento', data: e.data, hora: e.hora, titulo: e.titulo, cor: t.cor, icone: t.icone,
          sub: [origem, t.nome, mapas.clientes[e.cliente]?.empresa, vinculo && `🔗 ${vinculo.titulo}`].filter(Boolean).join(' · '),
          ref: e, pessoa: mapas.usuarios[pessoal ? e.dono : e.responsavel],
          // envolvidos: o dono/responsável, quem enviou e, se estiver ligado a um post, a equipe do post
          pessoas: [...new Set([pessoal ? e.dono : e.responsavel, pessoal ? e.autor : '', ...participantes(conteudos.find((c) => c.id === e.conteudo))].filter(Boolean))].map((p) => mapas.usuarios[p]),
          checavel: pessoal, feito: Boolean(e.feito), atrasavel: pessoal && !e.feito,
        })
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
    // Produção: as etapas do fluxo de cada conteúdo, na data de entrega de cada pessoa
    // Minha agenda = as minhas etapas (▶ sua vez / ⏳ na fila) + "Revisar e agendar" se eu posto
    // Agenda da equipe = as etapas de todo mundo
    if (filtros.producao && verPosts) {
      for (const c of conteudos) {
        if (encerrado(c)) continue
        const cli = mapas.clientes[c.cliente]
        const fluxo = estadoFluxo(c)
        const pub = c.data_publicacao && `publica ${c.data_publicacao.slice(8, 10)}/${c.data_publicacao.slice(5, 7)}`
        ;(c.envolvidos || []).forEach((e, i) => {
          if (e.feito || !mapas.usuarios[e.perfil]) return
          if (quem === 'minha' && e.perfil !== eu) return
          const vez = fluxo.vez.includes(i)
          // quem vem antes (pula as etapas que correm junto com esta)
          let k = i
          while (k > 0 && (c.envolvidos || [])[k].paralelo) k--
          const antes = (c.envolvidos || [])[k - 1]
          const nome = mapas.usuarios[e.perfil].nome.split(' ')[0]
          const data = e.entrega || (c.data_publicacao ? diasUteisAntes(c.data_publicacao, 2) : hoje)
          out.push({
            chave: `en${c.id}${e.id || i}`, tipo: 'entrega', data, ref: c, etapa: e, vez,
            titulo: `${quem === 'equipe' ? nome + ': ' : vez ? 'Sua vez: ' : ''}${e.tarefa || 'Etapa ' + (i + 1)} · ${c.titulo}`,
            cor: mapas.usuarios[e.perfil].cor || '#0369a1', corCliente: cli?.cor, icone: vez ? '▶️' : '⏳',
            sub: [vez ? (e.ajuste ? `↩️ Ajuste: ${e.ajuste}` : 'Na vez') : `Na fila · depois de ${mapas.usuarios[antes?.perfil]?.nome?.split(' ')[0] || 'etapa anterior'}`, cli?.empresa, pub].filter(Boolean).join(' · '),
            pessoa: mapas.usuarios[e.perfil],
            // a pessoa da etapa primeiro, depois o resto da equipe do post
            pessoas: [e.perfil, ...participantes(c).filter((p) => p !== e.perfil)].map((p) => mapas.usuarios[p]),
            // entregar direto da agenda: a própria pessoa (ou quem posta), quando é a vez
            checavel: vez && (e.perfil === eu || c.responsavel === eu), atrasavel: vez,
          })
        })
        if (precisaRevisar(c) && (quem === 'equipe' || c.responsavel === eu)) {
          out.push({
            chave: 'rv' + c.id, tipo: 'revisao', data: prazoRevisao(c) || hoje, ref: c, atrasavel: true,
            titulo: `${trafegoDe(c)?.anuncio ? 'Aprovar peça do anúncio' : 'Aprovar e agendar'}: ${c.titulo}`, cor: mapas.usuarios[c.responsavel]?.cor || '#4f46e5', corCliente: cli?.cor, icone: '🔍',
            sub: ['Tudo entregue', cli?.empresa, pub].filter(Boolean).join(' · '), pessoa: mapas.usuarios[c.responsavel],
            pessoas: participantes(c).map((p) => mapas.usuarios[p]),
          })
        }
      }
    }
    // 🚀 Tráfego: aprovar (quem cuida), ajuste (social media) e fim do anúncio
    if (filtros.producao && verPosts) {
      for (const c of conteudos) {
        const t = trafegoDe(c)
        if (!t) continue
        const cli = mapas.clientes[c.cliente]
        const dono = mapas.usuarios[t.perfil]
        const base = { ref: c, corCliente: cli?.cor, pessoas: [t.perfil, c.responsavel].filter(Boolean).map((p) => mapas.usuarios[p]) }
        const nome = dono?.nome?.split(' ')[0] || 'tráfego'
        if (t.status === 'aguardando' && (quem === 'equipe' || t.perfil === eu)) {
          out.push({ ...base, chave: 'ta' + c.id, tipo: 'trafego', data: c.data_publicacao || hoje, atrasavel: true, icone: '🚀', cor: dono?.cor || '#4f46e5', pessoa: dono,
            titulo: `${quem === 'equipe' ? nome + ': ' : ''}Aprovar para tráfego · ${c.titulo}`, sub: [(t.canais || []).join(', '), cli?.empresa].filter(Boolean).join(' · ') })
        }
        if (t.status === 'ajuste' && (quem === 'equipe' || c.responsavel === eu || t.pedido_por === eu)) {
          const sm = mapas.usuarios[c.responsavel] || mapas.usuarios[t.pedido_por]
          out.push({ ...base, chave: 'tj' + c.id, tipo: 'trafego', data: hoje, atrasavel: false, icone: '↩️', cor: sm?.cor || '#dc2626', pessoa: sm,
            titulo: `Ajuste do tráfego · ${c.titulo}`, sub: [t.ajuste, cli?.empresa].filter(Boolean).join(' · ') })
        }
        if (t.status === 'no_ar' && t.fim && (quem === 'equipe' || t.perfil === eu)) {
          out.push({ ...base, chave: 'tf' + c.id, tipo: 'trafego', data: t.fim, icone: '🟢', cor: dono?.cor || '#059669', pessoa: dono,
            titulo: `Anúncio termina · ${c.titulo}`, sub: [(t.canais || []).join(', '), cli?.empresa].filter(Boolean).join(' · ') })
        }
      }
    }
    if (filtros.posts && verPosts) {
      for (const c of conteudos) {
        if (!c.data_publicacao) continue
        if (quem === 'minha' && !ehMinha(c, eu)) continue
        const cli = mapas.clientes[c.cliente]
        out.push({ chave: 'c' + c.id, tipo: 'post', data: c.data_publicacao, titulo: c.titulo, cor: (mapas.usuarios[quemFaz(c)] || mapas.usuarios[c.responsavel])?.cor || cli?.cor || '#64748b', corCliente: cli?.cor, icone: c.status === 'postado' ? '✅' : '📱', sub: [cli?.empresa, c.formato].filter(Boolean).join(' · '), ref: c, pessoa: mapas.usuarios[c.responsavel], pessoas: participantes(c).map((p) => mapas.usuarios[p]) })
      }
    }
    if (filtros.vencimentos && verFin) {
      for (const c of cobrancas) {
        if (c.status !== 'aberto') continue
        const atrasada = c.vencimento < hoje
        out.push({ atrasavel: true, chave: 'f' + c.id, tipo: 'vencimento', data: c.vencimento, titulo: `${atrasada ? 'Atrasado' : 'Vence'}: ${mapas.clientes[c.cliente]?.empresa || 'Cliente'}`, cor: atrasada ? '#dc2626' : '#059669', icone: '💰', sub: `${c.descricao || 'Cobrança'} · ${brl(c.valor)}`, ref: c })
      }
    }
    return out.sort((a, b) => (a.data + (a.hora || '99')).localeCompare(b.data + (b.hora || '99')))
  }, [filtros, eventos, conteudos, cobrancas, mapas, verPosts, verFin, hoje, quem, eu]) // eslint-disable-line react-hooks/exhaustive-deps

  const porDia = useMemo(() => {
    const m = {}
    for (const i of itens) (m[i.data] ||= []).push(i)
    return m
  }, [itens])

  async function marcarFeito(i) {
    if (i.tipo === 'entrega') {
      try {
        await onEntregar(i.ref, i.etapa, '')
      } catch (err) {
        if (err?.sessaoExpirada) return onSessaoExpirada()
        notificar(err.message)
      }
      return
    }
    try {
      await api.saveEvento({ feito: !i.feito }, i.ref.id)
      notificar(i.feito ? 'Tarefa reaberta' : '✅ Tarefa concluída')
      onAlterado()
    } catch (err) {
      if (err?.sessaoExpirada) return onSessaoExpirada()
      notificar(err.message)
    }
  }

  function abrirItem(i) {
    if (i.tipo === 'evento') setModal({ evento: i.ref })
    else if (['post', 'entrega', 'revisao', 'trafego'].includes(i.tipo)) onAbrirConteudo(i.ref)
    else notificar(`${i.icone} ${i.titulo} — ${i.sub}`)
  }

  const proximos = itens.filter((i) => i.data >= hoje && i.data <= somaDiasISO(hoje, 60))
  const diasProximos = [...new Set(proximos.map((i) => i.data))]
  const atrasados = itens.filter((i) => i.atrasavel && i.data < hoje)

  const primeiro = new Date(mes.y, mes.m, 1).getDay()
  const diasNoMes = new Date(mes.y, mes.m + 1, 0).getDate()
  const celulas = [...Array(primeiro).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)]
  while (celulas.length % 7) celulas.push(null)
  const navegar = (n) => setMes(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }))

  return (
    <div className="pagina flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 px-4 pb-3 pt-3 sm:px-6 md:pt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex w-full flex-col gap-2 md:w-auto">
            <h2 className="hidden font-display text-2xl font-extrabold tracking-tight text-slate-900 md:block">Agenda</h2>
            <div className="tema-fixo flex rounded-xl bg-ink-900 p-1 md:w-fit">
              {[['minha', '📅 Minha', ' agenda'], ['equipe', '👥', ' Agenda da equipe']].map(([id, curto, resto]) => (
                <button
                  key={id}
                  onClick={() => setQuem(id)}
                  aria-pressed={quem === id}
                  className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold md:flex-none ${quem === id ? 'bg-white text-ink-900' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
                >
                  {curto}
                  {id === 'equipe' && <span className="sm:hidden"> Equipe</span>}
                  <span className="hidden sm:inline">{resto}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {quem === 'minha'
                ? 'Só você vê: suas etapas de produção (▶ sua vez · ⏳ na fila), suas tarefas, o que te enviaram e os eventos da equipe.'
                : 'Todos veem: as etapas de produção de cada pessoa, reuniões, eventos e capturas de mídia.'}
            </p>
          </div>
          <div className="flex w-full items-center gap-2 md:w-auto">
            <div className="flex flex-1 rounded-lg bg-white p-0.5 shadow-sm md:flex-none">
              {[['proximos', 'Próximos'], ['mes', 'Mês']].map(([id, nome]) => (
                <button key={id} onClick={() => setVisao(id)} className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium md:flex-none ${visao === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
                  {nome}
                </button>
              ))}
            </div>
            <button onClick={() => setModal({ padrao: {} })} className="hidden rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-700 md:block">
              {quem === 'equipe' ? '+ Na agenda da equipe' : '+ Tarefa'}
            </button>
          </div>
        </div>
        <div className="scroll-x -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {Object.entries(FILTROS)
            .filter(([id]) => (id === 'posts' ? verPosts : id === 'vencimentos' ? verFin : id === 'enviadas' ? quem === 'minha' : true))
            .map(([id, nome]) => (
              <button
                key={id}
                onClick={() => setFiltros((f) => ({ ...f, [id]: !f[id] }))}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium md:py-1 ${filtros[id] ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                {filtros[id] ? '✓ ' : ''}
                {nome}
              </button>
            ))}
        </div>
      </div>

      <div className="pagina-lista min-h-0 flex-1 overflow-y-auto px-4 pb-28 sm:px-6 md:pb-6">
        {visao === 'proximos' && (
          <div className="max-w-3xl space-y-4">
            {quem === 'minha' && <SeloEntregas seq={sequenciaEntregas(conteudos, sessao.id)} />}
            {atrasados.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="mb-2 text-sm font-semibold text-red-700">⚠️ Atrasados ({atrasados.length})</p>
                <div className="overflow-hidden rounded-lg border border-red-100 bg-white">
                  {atrasados.map((i) => <Linha key={i.chave} item={i} atrasado={rotuloDia(i.data, hoje)} onClick={() => abrirItem(i)} onFeito={() => marcarFeito(i)} />)}
                </div>
              </div>
            )}
            {diasProximos.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nada nos próximos 60 dias.</p>}
            {diasProximos.map((d) => (
              <section key={d}>
                <h3 className={`mb-1.5 text-xs font-semibold uppercase tracking-wide ${d === hoje ? 'text-sky-700' : 'text-slate-500'}`}>{rotuloDia(d, hoje)}</h3>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {porDia[d].map((i) => <Linha key={i.chave} item={i} onClick={() => abrirItem(i)} onFeito={() => marcarFeito(i)} />)}
                </div>
              </section>
            ))}
          </div>
        )}

        {visao === 'mes' && (
          <>
            <div className="mb-3 flex items-center gap-2">
              <button onClick={() => navegar(-1)} className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm hover:bg-slate-50" aria-label="Mês anterior">‹</button>
              <h3 className="min-w-40 text-center font-semibold max-[359px]:min-w-0 max-[359px]:flex-1">{MESES[mes.m]} {mes.y}</h3>
              <button onClick={() => navegar(1)} className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm hover:bg-slate-50" aria-label="Próximo mês">›</button>
              <button onClick={() => setMes({ y: h.getFullYear(), m: h.getMonth() })} className="text-sm text-sky-700 hover:underline sm:ml-2">Hoje</button>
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
                      <span className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${data === hoje ? 'bg-ink-900 font-bold text-white' : 'text-slate-500'}`}>{d}</span>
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
                          className={`alvo-livre flex w-full items-center gap-1 truncate rounded-md px-1 py-0.5 text-left text-xs font-medium ${i.tipo === 'planejar' ? 'border border-dashed border-amber-400 bg-amber-50 text-amber-800' : ''} ${i.tipo === 'entrega' && !i.vez ? 'opacity-60' : ''}`}
                          style={i.tipo === 'planejar' ? undefined : { background: i.cor, color: corTexto(i.cor) }}
                        >
                          <span className="hidden sm:inline">{i.icone}</span>
                          <span className="truncate">{i.hora ? `${i.hora} ` : ''}{i.titulo}</span>
                        </button>
                      ))}
                      {doDia.length > 3 && <p className="px-1 text-xs text-slate-500">+{doDia.length - 3}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">Toque num dia para marcar um compromisso naquela data. 💡 = hora de começar a planejar a campanha.</p>
          </>
        )}
      </div>

      <Fab rotulo={quem === 'equipe' ? 'Evento' : 'Tarefa'} onClick={() => setModal({ padrao: {} })} />

      <EventoModal
        modal={modal}
        quem={quem}
        conteudos={conteudos}
        mapas={mapas}
        clientes={clientes}
        usuarios={usuarios}
        sessao={sessao}
        onClose={() => setModal(null)}
        onSalvo={(msg, _salvo, abrirConteudo) => {
          setModal(null)
          if (abrirConteudo) return onAbrirConteudo(abrirConteudo)
          notificar(msg)
          onAlterado()
        }}
        onSessaoExpirada={onSessaoExpirada}
      />
    </div>
  )
}

function Linha({ item: i, onClick, onFeito, atrasado }) {
  const entrega = i.tipo === 'entrega'
  return (
    <div
      className="flex w-full items-center gap-2 border-b border-slate-100 pl-2 last:border-0 hover:bg-slate-50"
      /* filete = cor da pessoa (só nos itens de conteúdo: posts, etapas e aprovação) */
      style={'corCliente' in i ? { boxShadow: `inset 4px 0 0 ${i.cor}` } : undefined}
    >
      {i.checavel && onFeito && (
        <button
          onClick={onFeito}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 text-sm ${entrega ? 'border-sky-300 bg-sky-50 hover:border-sky-600' : i.feito ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-emerald-400'}`}
          aria-label={entrega ? `Entregar: ${i.titulo}` : i.feito ? 'Reabrir tarefa' : 'Concluir tarefa'}
          title={entrega ? 'Entregar e passar para a próxima pessoa' : undefined}
        >
          {entrega ? '📤' : '✓'}
        </button>
      )}
    <button onClick={onClick} className={`flex min-w-0 flex-1 items-center gap-3 px-2 py-2.5 text-left ${i.feito ? 'opacity-50' : ''}`}>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base ${i.tipo === 'planejar' ? 'border border-dashed border-amber-400 bg-amber-50' : ''} ${entrega && !i.vez ? 'opacity-60' : ''}`}
        style={i.tipo === 'planejar' ? undefined : { background: i.cor + '22' }}
      >
        {i.icone}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-medium ${i.feito ? 'line-through' : ''}`}>{i.titulo}</span>
        <span className="flex items-center gap-1.5 truncate text-xs text-slate-500">
          {i.corCliente && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: i.corCliente }} title="Cor do cliente" />}
          <span className="truncate">{atrasado ? <b className="text-red-700">{atrasado} · </b> : null}{i.sub}</span>
        </span>
      </span>
      {i.hora && <span className="text-sm font-semibold tabular-nums text-slate-700">{i.hora}</span>}
      {i.pessoas?.filter(Boolean).length ? <PilhaAvatares usuarios={i.pessoas} /> : i.pessoa && <Avatar usuario={i.pessoa} />}
    </button>
    </div>
  )
}

const vazio = { titulo: '', tipo: 'reuniao', data: '', hora: '', cliente: '', responsavel: '', descricao: '', link: '', conteudo: '' }

function EventoModal({ modal, quem, conteudos, mapas, clientes, usuarios, sessao, onClose, onSalvo, onSessaoExpirada }) {
  const ev = modal?.evento
  const eu = sessao.id
  const [f, setF] = useState(vazio)
  const [para, setPara] = useState('mim') // mim | equipe | pessoa
  const [dono, setDono] = useState('')
  const [feito, setFeito] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!modal) return
    setErro('')
    setConfirmar(false)
    if (ev) {
      setF({ ...vazio, ...ev })
      setPara(ev.escopo === 'equipe' ? 'equipe' : ev.dono === eu ? 'mim' : 'pessoa')
      setDono(ev.dono || '')
      setFeito(Boolean(ev.feito))
    } else {
      const daEquipe = quem === 'equipe'
      setF({ ...vazio, tipo: daEquipe ? 'reuniao' : 'tarefa', data: hojeISO(), responsavel: daEquipe ? eu : '', ...modal.padrao })
      setPara(daEquipe ? 'equipe' : 'mim')
      setDono('')
      setFeito(false)
    }
  }, [modal, ev, eu, quem])

  if (!modal) return null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const vinculo = f.conteudo && conteudos.find((c) => c.id === f.conteudo)
  // só o que ainda não foi publicado (mantém o já vinculado), por cliente e pela data
  const opcoesConteudo = Object.entries(
    conteudos
      .filter((c) => c.status !== 'postado' || c.id === f.conteudo)
      .sort((a, b) => (a.data_publicacao || '9999').localeCompare(b.data_publicacao || '9999') || a.titulo.localeCompare(b.titulo))
      .reduce((g, c) => {
        const nome = mapas.clientes[c.cliente]?.empresa || 'Sem cliente'
        ;(g[nome] ||= []).push(c)
        return g
      }, {}),
  ).sort(([a], [b]) => a.localeCompare(b))
  const recebido = ev && ev.escopo === 'pessoal' && ev.autor !== eu

  async function salvar(e) {
    e.preventDefault()
    if (!f.titulo.trim() || !f.data) return setErro('Preencha o título e a data.')
    if (para === 'pessoa' && !dono) return setErro('Escolha para quem é a tarefa.')
    setSalvando(true)
    setErro('')
    try {
      const dados = Object.fromEntries(Object.keys(vazio).map((k) => [k, typeof f[k] === 'string' ? f[k].trim() : f[k]]))
      dados.escopo = para === 'equipe' ? 'equipe' : 'pessoal'
      dados.dono = para === 'equipe' ? '' : para === 'mim' ? eu : dono
      if (para !== 'equipe') dados.feito = feito
      const salvo = await api.saveEvento(dados, ev?.id)
      // quem recebeu a tarefa é avisado (📣 Para você)
      if (para === 'pessoa' && dono !== eu && (!ev || ev.dono !== dono)) {
        const [, m, d] = dados.data.split('-')
        await api.logAtividade({ acao: `enviou uma tarefa para ${mapas.usuarios[dono]?.nome} (dia ${d}/${m}):`, descricao: dados.titulo, conteudo: dados.conteudo, para: [dono], privada: true })
      }
      onSalvo(ev ? 'Atualizado' : para === 'pessoa' ? `Enviado para a agenda de ${mapas.usuarios[dono]?.nome}` : para === 'mim' ? 'Adicionado à sua agenda' : 'Adicionado à agenda da equipe', salvo)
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
      onSalvo('Excluído')
    } catch (err) {
      setErro(err.message)
    }
  }

  return (
    <Modal aberto onClose={onClose} titulo={ev ? 'Editar' : para === 'equipe' ? 'Novo na agenda da equipe' : 'Nova tarefa'} largura="max-w-lg">
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        {recebido && (
          <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800 sm:col-span-2">
            📨 Enviado por <b>{mapas.usuarios[ev.autor]?.nome}</b>
          </p>
        )}
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-600">Para quem?</span>
          <div className="grid grid-cols-3 gap-1.5">
            {[['mim', '🔒 Só para mim'], ['pessoa', '📨 Para uma pessoa'], ['equipe', '👥 Para a equipe']].map(([id, nome]) => (
              <button
                type="button"
                key={id}
                onClick={() => {
                  setPara(id)
                  if (id === 'equipe' && f.tipo === 'tarefa') setF((x) => ({ ...x, tipo: 'reuniao' }))
                }}
                className={`rounded-lg border px-2 py-2 text-xs font-medium sm:text-sm ${para === id ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
              >
                {nome}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {para === 'mim' && 'Só aparece na sua agenda.'}
            {para === 'pessoa' && 'Aparece na agenda particular da pessoa, na data escolhida. Ela é avisada.'}
            {para === 'equipe' && 'Aparece para todos (e na agenda de cada um).'}
          </p>
          {para === 'pessoa' && (
            <select className={`${inputCls} mt-2`} value={dono} onChange={(e) => setDono(e.target.value)}>
              <option value="">Escolha a pessoa…</option>
              {usuarios.filter((u) => u.id !== eu).map((u) => (
                <option key={u.id} value={u.id}>{u.nome}</option>
              ))}
            </select>
          )}
        </div>
        <Campo label="Título *" className="sm:col-span-2">
          <input
            className={inputCls}
            value={f.titulo}
            onChange={set('titulo')}
            placeholder={para === 'equipe' ? 'Ex.: Reunião de pauta com o Mercado Padrão' : 'Ex.: Enviar roteiro para o cliente gravar'}
            autoFocus={focoAuto && (!ev)}
          />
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
        <Campo label={para === 'pessoa' ? 'Aparece para a pessoa em *' : 'Data *'}>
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
        {para === 'equipe' ? (
          <Campo label="Responsável">
            <select className={inputCls} value={f.responsavel} onChange={set('responsavel')}>
              <option value="">Ninguém</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </Campo>
        ) : (
          <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={feito} onChange={(e) => setFeito(e.target.checked)} />
            Concluída
          </label>
        )}
        <Campo label="Vincular a um conteúdo (opcional)" className="sm:col-span-2">
          <select className={inputCls} value={f.conteudo} onChange={set('conteudo')}>
            <option value="">Nenhum</option>
            {opcoesConteudo.map(([cliente, lista]) => (
              <optgroup key={cliente} label={cliente}>
                {lista.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.data_publicacao ? `${c.data_publicacao.slice(8, 10)}/${c.data_publicacao.slice(5, 7)} · ` : ''}
                    {c.titulo}
                    {c.status === 'postado' ? ' (já publicado)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {vinculo && <span className="mt-1 block text-xs text-slate-500">🔗 Ao abrir, dá para ir direto ao conteúdo.</span>}
        </Campo>
        <Campo label="Link (Meet, Zoom, Drive…)" className="sm:col-span-2">
          <input className={inputCls} type="url" value={f.link} onChange={set('link')} placeholder="https://meet.google.com/…" />
        </Campo>
        <Campo label="Detalhes" className="sm:col-span-2">
          <textarea className={`${inputCls} min-h-20`} value={f.descricao} onChange={set('descricao')} />
        </Campo>
        {ev?.conteudo && vinculo && (
          <button type="button" onClick={() => onSalvo(null, null, vinculo)} className="rounded-lg bg-slate-100 px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-200 sm:col-span-2">
            🔗 Abrir conteúdo: {vinculo.titulo} ↗
          </button>
        )}
        {ev?.link && (
          <a href={ev.link} target="_blank" rel="noreferrer" className="text-sm font-medium text-sky-700 underline sm:col-span-2">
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
            <button disabled={salvando} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-50">
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
