import { useEffect, useRef } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { dataCurta, hojeISO } from '../lib/constants'
import { Avatar, PilhaAvatares } from './ui'
import { participantes } from '../lib/prazo'
import { iconeArquivo } from '../lib/arquivos'
import { Miniatura } from './Visor'
import { ESTILO_URGENCIA, urgenciaData } from '../lib/prazo'
import { estadoFluxo, prazoDaVez, quemFaz, urgenciaDaVez } from '../lib/fluxo'
import { etapaTrafego, trafegoDe } from '../lib/trafego'

// travado = quem não é o responsável pelo post não arrasta (evita mover sem querer)
// brilho = card destacado a partir do feed de atividade
export function CardConteudo({ c, cliente, responsavel, comentarios, midia, usuarios = {}, onOpen, overlay = false, semArrastar = false, compacto = false, travado = false, brilho = false }) {
  const parado = overlay || semArrastar || travado
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id, disabled: parado })
  const ref = useRef(null)
  useEffect(() => {
    if (brilho) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
  }, [brilho])
  const hoje = hojeISO()
  // a data da frente do card é o prazo que importa agora (etapa na vez → aprovação → publicação)
  const prazo = prazoDaVez(c)
  const nomeDe = (e) => usuarios[e.perfil]?.nome?.split(' ')[0] || 'alguém'
  const quemPrazo =
    prazo.tipo === 'etapa' ? prazo.etapas.map((e) => `${nomeDe(e)}${e.tarefa ? ` · ${e.tarefa}` : ''}`).join(' + ') : prazo.tipo === 'revisao' ? (trafegoDe(c)?.anuncio ? 'aprovar a peça' : 'aprovar e agendar') : ''
  const urg = urgenciaDaVez(c)
  const ICONE_PRAZO = { etapa: '📦', revisao: '🔍', publicacao: '📅' }
  const tituloPrazo =
    prazo.tipo === 'etapa'
      ? `Entrega da etapa: ${quemPrazo}`
      : prazo.tipo === 'revisao'
        ? (trafegoDe(c)?.anuncio ? 'Prazo para aprovar a peça' : 'Prazo para aprovar e agendar')
        : 'Publicação'
  // entregas por pessoa (no compacto, só a mais próxima pendente)
  const comData = (c.envolvidos || []).map((e, i) => ({ ...e, n: i })).filter((e) => e.entrega && usuarios[e.perfil])
  const entregas = compacto ? comData.filter((e) => !e.feito).slice(0, 1) : comData
  const estilo = urg ? ESTILO_URGENCIA[urg.nivel] : null
  const fluxo = estadoFluxo(c)
  // quem está com o bastão agora (pode ser mais de uma pessoa quando as etapas correm juntas)
  const naVez = [...new Set(fluxo.vez.map((i) => c.envolvidos[i].perfil))].map((p) => usuarios[p]).filter(Boolean)
  const comQuem = naVez[0]

  return (
    <div
      ref={
        overlay
          ? undefined
          : (n) => {
              setNodeRef(n)
              ref.current = n
            }
      }
      {...(parado ? {} : listeners)}
      {...(parado ? {} : attributes)}
      data-card={c.id}
      title={travado && !semArrastar ? 'Só quem posta (social media) pode arrastar' : undefined}
      onClick={() => !overlay && onOpen(c)}
      onKeyDown={(e) => !overlay && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(c))}
      tabIndex={overlay ? -1 : 0}
      aria-label={`${c.titulo}${cliente ? ` · ${cliente.empresa}` : ''}`}
      className={`group relative shrink-0 ${parado && !overlay ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} touch-manipulation select-none overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md ${brilho ? 'brilho-card' : ''} ${
        isDragging ? 'opacity-30' : ''
      } ${overlay ? 'rotate-2 shadow-xl' : ''} ${estilo?.borda || ''}`}
    >
      {urg && (urg.nivel === 'atrasado' || urg.nivel === 'hoje') && (
        <div className={`relative z-10 truncate px-3 py-1 pl-4 text-xs font-bold uppercase tracking-wide ${estilo.selo}`}>
          {urg.rotulo}
          {quemPrazo && ` · ${quemPrazo}`}
        </div>
      )}
      {/* filete à esquerda = cor de quem faz o conteúdo (mesma regra do Calendário) */}
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: (usuarios[quemFaz(c)] || responsavel)?.cor || '#94a3b8' }} title={`Responsável: ${(usuarios[quemFaz(c)] || responsavel)?.nome || '—'}`} />
      {midia && !compacto && (
        <div className={`relative w-full ${midia.capa || midia.tipo !== 'outro' ? (semArrastar ? 'h-40' : 'h-28') : 'h-20'}`}>
          <Miniatura midia={midia} />
          {/* o que é a capa: vídeo, de qual caixa veio (quando ainda não é a arte final) e quantos arquivos a mais */}
          <span className="absolute bottom-1.5 right-1.5 flex gap-1 text-xs font-semibold text-white">
            {midia.tipo === 'video' && <span className="rounded bg-black/70 px-1.5 py-0.5">🎬 Vídeo</span>}
            {midia.removido && <span className="rounded bg-black/70 px-1.5 py-0.5" title="O arquivo já foi removido para liberar espaço; ficou a capa">🗑️ Só a capa</span>}
            {midia.campo !== 'arte' && <span className="rounded bg-black/70 px-1.5 py-0.5">{midia.caixa}</span>}
            {midia.total > 1 && <span className="rounded bg-black/70 px-1.5 py-0.5" title={`${midia.total} arquivos neste post`}>+{midia.total - 1}</span>}
          </span>
        </div>
      )}
      <div className={compacto ? 'space-y-1 px-3 py-2 pl-4' : 'space-y-2 p-3 pl-4'}>
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cliente?.cor || '#94a3b8' }} />
            <span className="truncate">{cliente?.empresa ?? 'Sem cliente'}</span>
          </span>
          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{c.formato}</span>
        </div>
        <p className={`text-sm font-medium leading-snug text-slate-900 ${compacto ? 'line-clamp-1' : ''}`}>
          {compacto && midia && <span className="mr-1" title={`Tem arquivo: ${midia.nome}`}>{iconeArquivo(midia.nome)}</span>}
          {c.titulo}
        </p>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs [&>span]:whitespace-nowrap">
            {prazo.data && (
              <span
                className={`rounded-md px-1.5 py-0.5 font-medium ${
                  urg?.nivel === 'amanha' || urg?.nivel === 'breve' ? estilo.selo : urg ? 'text-slate-700' : 'text-slate-500'
                }`}
                title={`${tituloPrazo}: ${dataCurta(prazo.data)}${urg ? ` · ${urg.rotulo}` : ''}${prazo.tipo !== 'publicacao' && c.data_publicacao ? ` · publicação ${dataCurta(c.data_publicacao)}` : ''}`}
                aria-label={`${tituloPrazo}: ${dataCurta(prazo.data)}`}
              >
                {ICONE_PRAZO[prazo.tipo]} {prazo.data === hoje ? 'Hoje' : dataCurta(prazo.data)}
                {(urg?.nivel === 'amanha' || urg?.nivel === 'breve') && ` · ${urg.nivel === 'amanha' ? 'amanhã' : urg.rotulo.toLowerCase()}`}
              </span>
            )}
            {comentarios > 0 && <span className="text-slate-400">💬 {comentarios}</span>}
            {comQuem && c.status !== 'postado' && (
              <span className="rounded bg-sky-50 px-1 font-medium text-sky-800" title={`Na vez: ${fluxo.vez.map((i) => `${usuarios[c.envolvidos[i].perfil]?.nome} (${c.envolvidos[i].tarefa || 'etapa ' + (i + 1)})`).join(', ')} · ${fluxo.feitas}/${fluxo.total} entregues`}>
                ▶ {naVez.map((u) => u.nome.split(' ')[0]).join(' + ')} · {fluxo.feitas}/{fluxo.total}
              </span>
            )}
            {fluxo.pronto && !['agendado', 'postado'].includes(c.status) && (
              <span className="rounded bg-indigo-50 px-1 font-medium text-indigo-800" title="Tudo entregue: quem posta aprova e agenda">🔍 Aprovar</span>
            )}
            {(() => {
              const n = (c.envolvidos || []).filter((e) => !e.aceito && !e.feito).length
              return n > 0 && c.status !== 'postado' ? (
                <span className="rounded bg-amber-100 px-1 font-medium text-amber-700" title="Pessoas que ainda não aceitaram a demanda">⏳ {n}</span>
              ) : null
            })()}
            {(() => {
              const e = etapaTrafego(trafegoDe(c)?.status)
              return e ? (
                <span className={`rounded px-1 font-medium ${e.classe}`} title={`Tráfego: ${e.selo}`}>
                  {e.icone}{compacto ? '' : ` ${e.id === 'aguardando' ? 'Tráfego' : e.nome}`}
                </span>
              ) : null
            })()}
            {(c.bruto || c.link_bruto) && <span title="Tem material bruto">🎞️</span>}
            {(c.resultado || c.link_resultado) && <span title="Tem resultado editado">🎬</span>}
            {c.link_post && <span title="Publicado">🔗</span>}
          </div>
          <PilhaAvatares usuarios={[responsavel, ...participantes(c).filter((p) => p !== responsavel?.id).map((p) => usuarios[p])]} />
        </div>
        {entregas.length > 0 && (
          <ul className="space-y-1 border-t border-slate-100 pt-2" aria-label="Entregas da equipe">
            {entregas.map((e) => {
              const u = !e.feito && urgenciaData(e.entrega)
              const cor = u ? ESTILO_URGENCIA[u.nivel].selo : e.feito ? 'text-slate-400 line-through' : 'text-slate-600'
              return (
                <li key={e.id || e.n} className="flex items-center gap-1.5 text-xs" title={`${e.n + 1}. ${usuarios[e.perfil]?.nome}: ${e.tarefa || 'tarefa'}`}>
                  <Avatar usuario={usuarios[e.perfil]} />
                  <span className={`min-w-0 flex-1 truncate ${fluxo.vez.includes(e.n) ? 'font-semibold text-sky-800' : 'text-slate-600'}`}>
                    {fluxo.vez.includes(e.n) ? '▶ ' : ''}
                    {usuarios[e.perfil]?.nome?.split(' ')[0]}
                    {e.tarefa ? <span className="font-normal text-slate-500"> · {e.tarefa}</span> : null}
                  </span>
                  <span className={`shrink-0 rounded-md px-1.5 py-0.5 font-medium ${cor}`}>
                    {e.feito ? '✓ ' : u?.nivel === 'atrasado' ? '⚠️ ' : '📦 '}
                    {e.entrega === hoje ? 'hoje' : dataCurta(e.entrega)}
                    {u?.nivel === 'atrasado' && <span className="sr-only"> atrasada</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
