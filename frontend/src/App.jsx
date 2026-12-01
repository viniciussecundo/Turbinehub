import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './lib/api'
import { STATUS, hojeISO, pode, statusNome } from './lib/constants'
import { Kanban } from './components/Kanban'
import { Calendario } from './components/Calendario'
import { Lista } from './components/Lista'
import { ConteudoModal } from './components/ConteudoModal'
import { Atividade } from './components/Atividade'
import { Login } from './components/Login'
import { SelecaoPerfil } from './components/Perfis'
import { Avatar } from './components/ui'
import { Clientes } from './components/Clientes'
import { Financeiro } from './components/Financeiro'
import { Equipe } from './components/Equipe'
import { Agenda } from './components/Agenda'

// "area" = precisa de uma tag que libere a área (CEO libera tudo)
const MODULOS = [
  { id: 'conteudos', nome: 'Conteúdos', pronto: true, area: 'conteudos' },
  { id: 'clientes', nome: 'Clientes', pronto: true, area: 'clientes' },
  { id: 'financeiro', nome: 'Financeiro', pronto: true, area: 'financeiro' },
  { id: 'agenda', nome: 'Agenda', pronto: true, area: 'agenda' },
  { id: 'equipe', nome: 'Equipe', pronto: true },
  { id: 'contratos', nome: 'Contratos' },
]

export default function App() {
  // undefined = carregando | null = sem acesso
  const [conta, setConta] = useState(undefined)
  const [perfil, setPerfil] = useState(undefined)

  // relê conta e perfil (usado no início e quando uma sessão expira)
  const recomecar = useCallback(async () => {
    const c = await api.getConta()
    setConta(c)
    setPerfil(c ? await api.getPerfil() : null)
  }, [])

  useEffect(() => {
    recomecar()
  }, [recomecar])

  if (conta === undefined || (conta && perfil === undefined))
    return <div className="flex h-full items-center justify-center bg-ink-950 text-slate-500">Carregando…</div>
  if (!conta)
    return (
      <Login
        onEntrar={async (c) => {
          setConta(c)
          setPerfil(await api.getPerfil())
        }}
      />
    )
  if (!perfil)
    return (
      <SelecaoPerfil
        conta={conta}
        onEntrou={setPerfil}
        onSairConta={async () => {
          await api.logout()
          setConta(null)
          setPerfil(null)
        }}
      />
    )
  return (
    <Hub
      sessao={perfil}
      onPerfilAtualizado={setPerfil}
      onSessaoExpirada={recomecar}
      onTrocarPerfil={async () => {
        await api.sairPerfil()
        setPerfil(null)
      }}
    />
  )
}

function Hub({ sessao, onTrocarPerfil, onPerfilAtualizado, onSessaoExpirada }) {
  const [dados, setDados] = useState({ conteudos: [], clientes: [], usuarios: [], tags: [], atividades: [], comentarios: {}, eventos: [] })
  const liberados = MODULOS.filter((m) => m.pronto && (!m.area || pode(sessao, m.area)))
  const [escolhido, setModulo] = useState(liberados[0]?.id || 'equipe')
  // se um CEO tirar a tag que liberava a área aberta, volta para a primeira liberada
  const modulo = liberados.some((m) => m.id === escolhido) ? escolhido : liberados[0]?.id || 'equipe'
  const [visao, setVisao] = useState('kanban')
  const [filtros, setFiltros] = useState({ cliente: '', responsavel: '', meus: false, busca: '' })
  const [modal, setModal] = useState({ aberto: false, conteudo: null, padrao: {} })
  const [feedAberto, setFeedAberto] = useState(false)
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => {
    try {
      const { perfil, conteudos, clientes, usuarios, tags, atividades, comentarios, eventos = [] } = await api.carregarTudo()
      setDados({ conteudos, clientes, usuarios, tags, atividades, comentarios, eventos })
      // as tags da pessoa podem ter mudado: atualiza as áreas liberadas
      if (perfil) onPerfilAtualizado(perfil)
    } catch (err) {
      if (err?.sessaoExpirada || err?.codigo === 'conta') onSessaoExpirada()
    }
  }, [onPerfilAtualizado, onSessaoExpirada])

  useEffect(() => {
    carregar()
    return api.subscribe(() => carregar())
  }, [carregar])

  const mapas = useMemo(
    () => ({
      clientes: Object.fromEntries(dados.clientes.map((c) => [c.id, c])),
      usuarios: Object.fromEntries(dados.usuarios.map((u) => [u.id, u])),
      comentarios: dados.comentarios,
      arteUrl: (c) => api.arteUrl(c),
    }),
    [dados],
  )

  const filtrados = useMemo(() => {
    const b = filtros.busca.trim().toLowerCase()
    return dados.conteudos.filter(
      (c) =>
        (!filtros.cliente || c.cliente === filtros.cliente) &&
        (!filtros.responsavel || c.responsavel === filtros.responsavel) &&
        (!filtros.meus || c.responsavel === sessao.id) &&
        (!b || c.titulo.toLowerCase().includes(b) || c.legenda?.toLowerCase().includes(b)),
    )
  }, [dados.conteudos, filtros, sessao.id])

  const resumo = useMemo(() => {
    const hoje = hojeISO()
    return {
      hoje: dados.conteudos.filter((c) => c.data_publicacao === hoje && c.status !== 'postado').length,
      atrasados: dados.conteudos.filter((c) => c.data_publicacao && c.data_publicacao < hoje && !['agendado', 'postado'].includes(c.status)).length,
      meus: dados.conteudos.filter((c) => c.responsavel === sessao.id && c.status !== 'postado').length,
    }
  }, [dados.conteudos, sessao.id])

  const notificar = (t) => {
    setAviso(t)
    setTimeout(() => setAviso(''), 2500)
  }

  async function mover(c, novoStatus) {
    setDados((d) => ({ ...d, conteudos: d.conteudos.map((x) => (x.id === c.id ? { ...x, status: novoStatus } : x)) }))
    await api.saveConteudo({ status: novoStatus }, c.id)
    await api.logAtividade({
      acao: novoStatus === 'postado' ? 'postou' : `moveu para ${statusNome(novoStatus)}`,
      descricao: c.titulo,
      conteudo: c.id,
    })
    notificar(novoStatus === 'postado' ? `✅ “${c.titulo}” marcado como postado` : `Movido para ${statusNome(novoStatus)}`)
  }

  async function aoSalvar(salvo, antes) {
    let acao = 'criou'
    if (antes?.id) acao = antes.status !== salvo.status ? (salvo.status === 'postado' ? 'postou' : `moveu para ${statusNome(salvo.status)}`) : 'editou'
    await api.logAtividade({ acao, descricao: salvo.titulo, conteudo: salvo.id })
    notificar('Salvo')
    carregar()
  }

  async function excluir(c) {
    await api.deleteConteudo(c.id)
    await api.logAtividade({ acao: 'excluiu', descricao: c.titulo, conteudo: null })
    setModal({ aberto: false, conteudo: null, padrao: {} })
    carregar()
  }

  const abrir = (c) => setModal({ aberto: true, conteudo: c, padrao: {} })
  const novo = (padrao = {}) => setModal({ aberto: true, conteudo: null, padrao })

  return (
    <div className="flex h-full flex-col">
      {/* Topo */}
      <header className="bg-ink-950 text-white">
        <div className="flex items-center gap-4 px-4 py-3 sm:px-6">
          <h1 className="text-lg font-black tracking-tight">
            TURBINE <span className="text-turbo-500">HUB</span>
          </h1>
          <nav className="scroll-x flex flex-1 gap-1 overflow-x-auto">
            {MODULOS.filter((m) => !m.pronto || liberados.includes(m)).map((m) =>
              m.pronto ? (
                <button
                  key={m.id}
                  onClick={() => setModulo(m.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${modulo === m.id ? 'bg-white/15 font-semibold text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}
                >
                  {m.nome}
                </button>
              ) : (
                <span key={m.id} title="Em breve" className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-slate-600">
                  {m.nome}
                </span>
              ),
            )}
          </nav>
          <button onClick={() => setFeedAberto((v) => !v)} className={`${modulo === 'conteudos' ? '' : 'hidden'} rounded-lg px-2 py-1 text-sm text-slate-300 hover:bg-white/10 xl:hidden`} title="Atividade">
            🔔
          </button>
          <button onClick={onTrocarPerfil} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white" title="Trocar perfil">
            <Avatar usuario={sessao} size="md" />
            <span className="hidden sm:inline">{sessao.nome} · Trocar</span>
          </button>
        </div>
        {api.modo === 'demo' && (
          <div className="flex items-center justify-between bg-turbo-500 px-4 py-1 text-xs font-medium sm:px-6">
            <span>Modo demonstração — os dados ficam só neste navegador.</span>
            <span>Código de todos os perfis: 1234 · <button onClick={async () => { await api.resetDemo(); location.reload() }} className="underline">Restaurar exemplo</button></span>
          </div>
        )}
      </header>

      {modulo === 'clientes' && (
        <Clientes
          clientes={dados.clientes}
          conteudos={dados.conteudos}
          usuarios={dados.usuarios}
          mapas={mapas}
          onAlterado={(msg) => {
            notificar(msg)
            carregar()
          }}
          onVerConteudos={(cliente) => {
            setFiltros((f) => ({ ...f, cliente }))
            setModulo('conteudos')
          }}
        />
      )}

      {modulo === 'financeiro' && (
        <Financeiro clientes={dados.clientes} mapas={mapas} notificar={notificar} onSessaoExpirada={onTrocarPerfil} />
      )}

      {modulo === 'agenda' && (
        <Agenda
          sessao={sessao}
          eventos={dados.eventos}
          conteudos={dados.conteudos}
          clientes={dados.clientes}
          usuarios={dados.usuarios}
          mapas={mapas}
          notificar={notificar}
          onAlterado={carregar}
          onAbrirConteudo={(c) => abrir(c)}
          onSessaoExpirada={onTrocarPerfil}
        />
      )}

      {modulo === 'equipe' && (
        <Equipe
          sessao={sessao}
          usuarios={dados.usuarios}
          tags={dados.tags}
          notificar={notificar}
          onAlterado={carregar}
          onSessaoExpirada={onTrocarPerfil}
        />
      )}

      {modulo === 'conteudos' && (
      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Cabeçalho do módulo */}
          <div className="space-y-3 px-4 pb-3 pt-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Conteúdos</h2>
                <p className="text-sm text-slate-500">
                  <b className="text-turbo-600">{resumo.hoje}</b> para hoje · <b className={resumo.atrasados ? 'text-red-600' : ''}>{resumo.atrasados}</b> atrasados ·{' '}
                  <b>{resumo.meus}</b> comigo
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg bg-white p-0.5 shadow-sm">
                  {[['kanban', 'Kanban'], ['calendario', 'Calendário'], ['lista', 'Lista']].map(([id, nome]) => (
                    <button key={id} onClick={() => setVisao(id)} className={`rounded-md px-3 py-1.5 text-sm ${visao === id ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
                      {nome}
                    </button>
                  ))}
                </div>
                <button onClick={() => novo()} className="rounded-lg bg-turbo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-600">
                  + Novo
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={filtros.busca}
                onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
                placeholder="Buscar…"
                className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-turbo-500 sm:w-48"
              />
              <select value={filtros.cliente} onChange={(e) => setFiltros((f) => ({ ...f, cliente: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                <option value="">Todos os clientes</option>
                {dados.clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
              </select>
              <select value={filtros.responsavel} onChange={(e) => setFiltros((f) => ({ ...f, responsavel: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                <option value="">Toda a equipe</option>
                {dados.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
              <button
                onClick={() => setFiltros((f) => ({ ...f, meus: !f.meus }))}
                className={`rounded-lg border px-3 py-1.5 text-sm ${filtros.meus ? 'border-turbo-500 bg-turbo-50 font-medium text-turbo-600' : 'border-slate-300 bg-white text-slate-600'}`}
              >
                Só os meus
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {visao === 'kanban' && <Kanban conteudos={filtrados} mapas={mapas} onMover={mover} onOpen={abrir} onNovo={(status) => novo({ status })} />}
            {visao === 'calendario' && <Calendario conteudos={filtrados} mapas={mapas} onOpen={abrir} onNovoData={(data_publicacao) => novo({ data_publicacao })} />}
            {visao === 'lista' && <Lista conteudos={filtrados} mapas={mapas} onOpen={abrir} />}
          </div>
        </main>

        {/* Feed de atividade */}
        <aside
          className={`${feedAberto ? 'fixed inset-y-0 right-0 z-40 shadow-2xl' : 'hidden'} w-80 shrink-0 overflow-y-auto border-l border-slate-200 bg-white p-4 xl:static xl:block xl:shadow-none`}
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Atividade da equipe</h3>
            <button onClick={() => setFeedAberto(false)} className="text-slate-400 xl:hidden">✕</button>
          </div>
          <Atividade
            itens={dados.atividades}
            mapas={mapas}
            onOpenId={(id) => {
              const c = dados.conteudos.find((x) => x.id === id)
              if (c) abrir(c)
            }}
          />
          <div className="mt-6 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            <p className="mb-1 font-semibold text-slate-700">Etapas</p>
            {STATUS.map((s) => (
              <p key={s.id} className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${s.cor}`} /> {s.nome}</p>
            ))}
          </div>
        </aside>
      </div>
      )}

      <ConteudoModal
        aberto={modal.aberto}
        conteudo={modal.conteudo}
        padrao={modal.padrao}
        usuarios={dados.usuarios}
        clientes={dados.clientes}
        sessao={sessao}
        mapas={mapas}
        onClose={() => setModal({ aberto: false, conteudo: null, padrao: {} })}
        onSalvo={aoSalvar}
        onExcluir={excluir}
      />

      {aviso && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink-900 px-4 py-2 text-sm text-white shadow-lg">{aviso}</div>
      )}
    </div>
  )
}
