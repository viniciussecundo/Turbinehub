// Conteúdos → visão "🚀 Tráfego": só os posts que a social media mandou para o tráfego, por etapa do ramal.
// Ideia: um quadro próprio para a equipe de tráfego (Trello) com os estados do Gerenciador de Anúncios da Meta.
import { CardConteudo } from './Card'
import { ETAPAS_TRAFEGO, trafegoDe } from '../lib/trafego'

export function TrafegoQuadro({ conteudos, mapas, eu, onOpen }) {
  const comTrafego = conteudos.filter((c) => trafegoDe(c))
  const porEtapa = Object.fromEntries(ETAPAS_TRAFEGO.map((e) => [e.id, []]))
  for (const c of comTrafego) porEtapa[trafegoDe(c).status]?.push(c)

  if (!comTrafego.length) {
    return (
      <div className="mx-4 mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center sm:mx-6">
        <p className="text-base font-semibold text-slate-800">Nenhum post no tráfego ainda</p>
        <p className="mt-1 text-sm text-slate-600">
          Na ficha de um post já agendado, a social media toca em <b>🚀 Mandar para tráfego</b> e escolhe quem cuida. Ele aparece aqui.
        </p>
      </div>
    )
  }

  return (
    <div className="scroll-x flex gap-3 px-4 pb-6 max-md:flex-col sm:px-6 md:h-full md:overflow-x-auto">
      {ETAPAS_TRAFEGO.map((e) => {
        const lista = porEtapa[e.id]
        return (
          <section key={e.id} className={`flex shrink-0 flex-col rounded-xl bg-slate-100/70 p-2 md:w-72 ${lista.length ? '' : 'max-md:hidden'}`} aria-label={`${e.nome}: ${lista.length}`}>
            <h3 className="flex items-center justify-between px-1 pb-2 text-sm font-semibold text-slate-700">
              <span>{e.icone} {e.nome}</span>
              <span className="rounded-full bg-white px-2 text-xs font-medium text-slate-600">{lista.length}</span>
            </h3>
            <div className="flex flex-col gap-2">
              {lista.length === 0 && <p className="px-1 pb-1 text-xs text-slate-500">Nada aqui.</p>}
              {lista.map((c) => {
                const t = trafegoDe(c)
                const quem = mapas.usuarios[t.perfil]?.nome?.split(' ')[0]
                return (
                  <div key={c.id} className="space-y-1">
                    <CardConteudo
                      c={c}
                      cliente={mapas.clientes[c.cliente]}
                      responsavel={mapas.usuarios[c.responsavel]}
                      usuarios={mapas.usuarios}
                      comentarios={mapas.comentarios?.[c.id] || 0}
                      arteUrl={mapas.arteUrl(c)}
                      onOpen={() => onOpen(c)}
                      semArrastar
                      compacto
                    />
                    <p className="px-1 text-xs text-slate-600">
                      {t.perfil === eu ? 'Com você' : `Com ${quem || '—'}`} · {(t.canais || []).join(', ')}
                      {e.id === 'ajuste' && t.ajuste ? ` · “${t.ajuste}”` : ''}
                      {e.id === 'no_ar' && t.fim ? ` · até ${t.fim.slice(8, 10)}/${t.fim.slice(5, 7)}` : ''}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
