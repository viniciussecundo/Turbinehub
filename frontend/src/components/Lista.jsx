import { STATUS, dataCurta } from '../lib/constants'
import { Avatar, PilhaAvatares, clicavel } from './ui'
import { estadoFluxo, prazoDaVez, quemFaz, urgenciaDaVez } from '../lib/fluxo'
import { ESTILO_URGENCIA, participantes } from '../lib/prazo'

// "Com quem" está o post agora (fluxo de produção)
function comQuem(c, mapas) {
  const f = estadoFluxo(c)
  if (c.status === 'postado' || !f.total) return '—'
  if (f.pronto) return c.status === 'agendado' ? '✅ Agendado' : '🔍 Aprovar'
  const nomes = [...new Set(f.vez.map((i) => mapas.usuarios[c.envolvidos[i]?.perfil]?.nome?.split(' ')[0]).filter(Boolean))]
  return `▶ ${nomes.join(' + ') || '—'} (${f.feitas}/${f.total})`
}

// Selo do prazo que importa agora (o mesmo do card do Kanban)
const NOME_PRAZO = { etapa: 'Entrega da etapa', revisao: 'Prazo para aprovar', publicacao: 'Publicação' }
function SeloPrazo({ c }) {
  const u = urgenciaDaVez(c)
  if (!u) return null
  const p = prazoDaVez(c)
  return (
    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold ${ESTILO_URGENCIA[u.nivel].selo}`} title={`${NOME_PRAZO[p.tipo]}: ${dataCurta(p.data)}`}>
      {u.rotulo.replace(/^[^\p{L}\d]+/u, '')}
    </span>
  )
}

// Celular: um cartão por post (a tabela não cabe numa tela de 390 px)
function CartaoLista({ c, mapas, onOpen, i = 0 }) {
  const st = STATUS.find((s) => s.id === c.status)
  const cli = mapas.clientes[c.cliente]
  const cor = (mapas.usuarios[quemFaz(c)] || mapas.usuarios[c.responsavel])?.cor || '#94a3b8'
  const quem = comQuem(c, mapas)
  return (
    <div
      {...clicavel(() => onOpen(c))}
      className="item-entrar rounded-xl border border-slate-200 bg-white p-3 active:bg-slate-50"
      style={{ boxShadow: `inset 4px 0 0 ${cor}`, '--i': i }}
    >
      <div className="flex items-center gap-2 pl-1 text-xs text-slate-600">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cli?.cor || '#94a3b8' }} />
        <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{cli?.empresa || 'Sem cliente'}</span>
        <span className="shrink-0 tabular-nums">{dataCurta(c.data_publicacao) || 'Sem data'}</span>
      </div>
      <p className="mt-1 pl-1 font-medium text-slate-900">{c.titulo}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-1 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
          <span className={`h-2 w-2 rounded-full ${st?.cor}`} /> {st?.nome}
        </span>
        {c.formato && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{c.formato}</span>}
        {quem !== '—' && <span className="text-slate-700">{quem}</span>}
        <SeloPrazo c={c} />
        <span className="ml-auto"><PilhaAvatares usuarios={participantes(c).map((p) => mapas.usuarios[p])} max={4} /></span>
      </div>
    </div>
  )
}

export function Lista({ conteudos, mapas, onOpen }) {
  const ordenados = [...conteudos].sort((a, b) => (a.data_publicacao || '9').localeCompare(b.data_publicacao || '9'))
  return (
    <div className="px-4 pb-6 sm:px-6">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:hidden">
        {ordenados.map((c, i) => <CartaoLista key={c.id} c={c} mapas={mapas} onOpen={onOpen} i={i} />)}
        {ordenados.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate-500">Nenhum conteúdo com esses filtros.</p>}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white max-lg:hidden">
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
                    {prazoDaVez(c).tipo === 'publicacao' && <span className="ml-2"><SeloPrazo c={c} /></span>}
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
                    {comQuem(c, mapas)}
                    {/* o prazo da etapa/aprovação fica ao lado de quem está com o post; o da publicação, na coluna Data */}
                    {prazoDaVez(c).tipo !== 'publicacao' && <span className="mt-1 block"><SeloPrazo c={c} /></span>}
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
