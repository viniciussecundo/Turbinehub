import { tempoAtras } from '../lib/constants'
import { Avatar } from './ui'

export function Atividade({ itens, mapas, onOpenId }) {
  return (
    <div className="space-y-3">
      {itens.map((a) => (
        <button key={a.id} onClick={() => a.conteudo && onOpenId(a.conteudo)} className="flex w-full gap-2 rounded-lg p-1 text-left hover:bg-slate-100">
          <Avatar usuario={mapas.usuarios[a.autor]} size="md" />
          <p className="text-sm leading-snug text-slate-600">
            <b className="text-slate-900">{mapas.usuarios[a.autor]?.nome ?? 'Alguém'}</b> {a.acao}{' '}
            <span className="font-medium text-slate-900">“{a.descricao}”</span>
            <span className="block text-xs text-slate-400">{tempoAtras(a.created)}</span>
          </p>
        </button>
      ))}
      {itens.length === 0 && <p className="text-sm text-slate-400">Sem movimentações ainda.</p>}
    </div>
  )
}
