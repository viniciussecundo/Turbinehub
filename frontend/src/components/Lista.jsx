import { STATUS, dataCurta } from '../lib/constants'
import { Avatar, PilhaAvatares } from './ui'
import { estadoFluxo, quemFaz } from '../lib/fluxo'
import { ESTILO_URGENCIA, participantes, urgencia } from '../lib/prazo'

export function Lista({ conteudos, mapas, onOpen }) {
  const ordenados = [...conteudos].sort((a, b) => (a.data_publicacao || '9').localeCompare(b.data_publicacao || '9'))
  return (
    <div className="px-4 pb-6 sm:px-6">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Data</th>
              <th className="px-4 py-2.5">Cliente</th>
              <th className="px-4 py-2.5">Conteúdo</th>
              <th className="px-4 py-2.5">Formato</th>
              <th className="px-4 py-2.5">Etapa</th>
              <th className="px-4 py-2.5">Com quem</th>
              <th className="px-4 py-2.5">Quem posta</th>
              <th className="px-4 py-2.5">Envolvidos</th>
            </tr>
          </thead>
          <tbody>
            {ordenados.map((c) => {
              const st = STATUS.find((s) => s.id === c.status)
              const cli = mapas.clientes[c.cliente]
              return (
                <tr
                  key={c.id}
                  onClick={() => onOpen(c)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(c))}
                  tabIndex={0}
                  className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 focus-visible:bg-slate-50"
                >
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-600" style={{ boxShadow: `inset 4px 0 0 ${(mapas.usuarios[quemFaz(c)] || mapas.usuarios[c.responsavel])?.cor || '#94a3b8'}` }}>
                    {dataCurta(c.data_publicacao) || '—'}
                    {urgencia(c) && (
                      <span className={`ml-2 rounded px-1.5 py-0.5 text-[11px] font-semibold ${ESTILO_URGENCIA[urgencia(c).nivel].selo}`}>
                        {urgencia(c).rotulo.replace(/^[^\p{L}\d]+/u, '')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cli?.cor || '#94a3b8' }} />{cli?.empresa}</span>
                  </td>
                  <td className="px-4 py-2.5">{c.titulo}</td>
                  <td className="px-4 py-2.5 text-slate-600">{c.formato}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium">
                      <span className={`h-2 w-2 rounded-full ${st?.cor}`} /> {st?.nome}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {(() => {
                      const f = estadoFluxo(c)
                      if (c.status === 'postado' || !f.total) return '—'
                      if (f.pronto) return c.status === 'agendado' ? '✅ Agendado' : '🔍 Aprovar'
                      const nomes = [...new Set(f.vez.map((i) => mapas.usuarios[c.envolvidos[i].perfil]?.nome?.split(' ')[0]).filter(Boolean))]
                      return `▶ ${nomes.join(' + ') || '—'} (${f.feitas}/${f.total})`
                    })()}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2"><Avatar usuario={mapas.usuarios[c.responsavel]} /> {mapas.usuarios[c.responsavel]?.nome}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <PilhaAvatares usuarios={participantes(c).map((p) => mapas.usuarios[p])} max={5} />
                  </td>
                </tr>
              )
            })}
            {ordenados.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Nenhum conteúdo com esses filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
