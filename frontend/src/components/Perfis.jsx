import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { CORES_CLIENTE, ehCEO, iniciais } from '../lib/constants'
import { FundoParallax, TagChip, focoAuto } from './ui'

const inputEscuro =
  'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-white outline-none placeholder:text-slate-500 focus:border-turbo-600'

function Bloco({ perfil, onClick, editando, grande = true, tags, fotoSrc }) {
  const foto = fotoSrc ?? (perfil.foto ? api.fotoUrl(perfil) : '')
  return (
    <button type="button" onClick={onClick} className="group flex flex-col items-center gap-3 focus:outline-none">
      <span
        className={`relative flex ${grande ? 'h-24 w-24 text-3xl sm:h-32 sm:w-32 sm:text-4xl' : 'h-20 w-20 text-2xl'} items-center justify-center rounded-2xl font-black text-white shadow-lg ring-white transition group-hover:ring-4 group-focus-visible:ring-4`}
        style={{ background: perfil.cor || '#ff6b1a' }}
      >
        {foto ? <img src={foto} alt="" className="absolute inset-0 h-full w-full rounded-2xl object-cover" /> : iniciais(perfil.nome)}
        {editando && (
          <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/55 text-2xl">✎</span>
        )}
      </span>
      <span className="max-w-32 truncate text-sm text-slate-300 group-hover:text-white">{perfil.nome}</span>
      {/* o CEO não ganha selo aqui: visual igual para todos (o acesso continua igual por trás) */}
      {tags && perfil.tags?.length > 0 && (
        <span className="flex max-w-36 flex-wrap justify-center gap-1">
          {perfil.tags.slice(0, 2).map((id) => tags[id] && <TagChip key={id} nome={tags[id].nome} cor={tags[id].cor} escuro />)}
        </span>
      )}
    </button>
  )
}

function TelaCodigo({ perfil, onVoltar, onEntrou }) {
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [tremendo, setTremendo] = useState(false)
  const ref = useRef(null)
  useEffect(() => ref.current?.focus(), [])

  async function enviar(e) {
    e?.preventDefault()
    if (codigo.length < 4) return
    try {
      onEntrou(await api.entrarPerfil(perfil.id, codigo))
    } catch (err) {
      setErro(err.message)
      setCodigo('')
      setTremendo(true)
      setTimeout(() => setTremendo(false), 400)
      ref.current?.focus()
    }
  }

  const tecla = (n) => setCodigo((c) => (c.length < 8 ? c + n : c))

  return (
    <div className="flex flex-col items-center">
      <Bloco perfil={perfil} onClick={() => {}} />
      <p className="mt-6 text-sm text-slate-400">Digite o código do perfil</p>
      <form onSubmit={enviar} className="mt-3 flex flex-col items-center">
        <input
          ref={ref}
          value={codigo}
          onChange={(e) => {
            setErro('')
            setCodigo(e.target.value.replace(/\D/g, '').slice(0, 8))
          }}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Código"
          className={`w-48 rounded-xl border border-white/20 bg-white/5 py-3 text-center text-2xl tracking-[0.5em] text-white outline-none focus:border-turbo-600 ${tremendo ? 'animate-pulse border-red-500' : ''}`}
        />
        <div className="mt-4 grid grid-cols-3 gap-2 sm:hidden">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((t, i) =>
            t ? (
              <button
                key={i}
                type="button"
                onClick={() => (t === '⌫' ? setCodigo((c) => c.slice(0, -1)) : tecla(t))}
                className="h-14 w-16 rounded-xl bg-white/10 text-xl font-semibold text-white active:bg-white/20"
              >
                {t}
              </button>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
        {erro && <p className="mt-3 text-sm text-red-400">{erro}</p>}
        <button disabled={codigo.length < 4} className="mt-5 w-48 rounded-xl bg-turbo-600 py-3 font-semibold text-white hover:bg-turbo-700 disabled:opacity-40">
          Entrar
        </button>
        <button type="button" onClick={onVoltar} className="mt-4 text-sm text-slate-400 hover:text-white">
          ← Voltar aos perfis
        </button>
      </form>
    </div>
  )
}

function AutorizacaoCEO({ ceos, valor, onChange, texto }) {
  return (
    <div className="rounded-xl border border-turbo-500/40 bg-turbo-500/10 p-3">
      <p className="mb-2 text-xs text-turbo-100">{texto}</p>
      <div className="grid grid-cols-2 gap-2">
        <select className={inputEscuro} value={valor.perfil} onChange={(e) => onChange({ ...valor, perfil: e.target.value })}>
          <option value="">CEO…</option>
          {ceos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <input
          className={inputEscuro}
          type="password"
          inputMode="numeric"
          placeholder="Código do CEO"
          value={valor.codigo}
          onChange={(e) => onChange({ ...valor, codigo: e.target.value.replace(/\D/g, '').slice(0, 8) })}
        />
      </div>
    </div>
  )
}

function FormPerfil({ perfil, perfis, onCancelar, onSalvo }) {
  const editando = Boolean(perfil)
  const ceos = perfis.filter(ehCEO)
  const primeiro = ceos.length === 0
  const [f, setF] = useState({
    nome: perfil?.nome || '',
    cor: perfil?.cor || CORES_CLIENTE[perfis.length % CORES_CLIENTE.length],
    codigo: '',
    confirmar: '',
    codigo_atual: '',
  })
  const [aut, setAut] = useState({ perfil: ceos.length === 1 ? ceos[0].id : '', codigo: '' })
  const [esqueci, setEsqueci] = useState(false)
  const [excluir, setExcluir] = useState(false)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const enviando = useRef(false) // toque duplo no Salvar não cria o perfil duas vezes
  const [foto, setFoto] = useState(null) // File novo
  const [removerFoto, setRemoverFoto] = useState(false)
  const [previa, setPrevia] = useState('')
  useEffect(() => {
    if (!foto) return setPrevia('')
    const u = URL.createObjectURL(foto)
    setPrevia(u)
    return () => URL.revokeObjectURL(u)
  }, [foto])
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: k.startsWith('codigo') || k === 'confirmar' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value }))

  const precisaCEO = !primeiro && (!editando || esqueci || excluir)
  const autorizacao = precisaCEO && aut.perfil ? aut : undefined

  async function salvar(e) {
    e.preventDefault()
    if (enviando.current) return
    enviando.current = true
    setSalvando(true)
    try {
      await gravar()
    } finally {
      enviando.current = false
      setSalvando(false)
    }
  }

  async function gravar() {
    setErro('')
    if (precisaCEO && (!aut.perfil || aut.codigo.length < 4)) return setErro('Peça para um CEO escolher o nome e digitar o código dele.')
    try {
      if (excluir) {
        await api.excluirPerfil(perfil.id, autorizacao)
        return await onSalvo()
      }
      if (f.codigo && f.codigo !== f.confirmar) return setErro('Os códigos não conferem.')
      if (foto && foto.size > 3 * 1024 * 1024) return setErro('A foto passa de 3 MB.')
      if (editando) {
        // a foto vai antes, enquanto o código atual ainda vale
        if (foto || removerFoto) await api.salvarFoto(perfil.id, foto, { codigo_atual: esqueci ? '' : f.codigo_atual, autorizacao })
        await api.editarPerfil(perfil.id, {
          nome: f.nome,
          cor: f.cor,
          codigo_atual: f.codigo_atual,
          autorizacao,
          ...(f.codigo ? { codigo_novo: f.codigo } : {}),
        })
      } else {
        const novo = await api.criarPerfil({ nome: f.nome, cor: f.cor, codigo: f.codigo, autorizacao })
        if (foto) await api.salvarFoto(novo.id, foto, { codigo_atual: f.codigo })
      }
      await onSalvo()
    } catch (err) {
      setErro(err.message)
    }
  }

  return (
    <form onSubmit={salvar} className="mx-auto w-full max-w-md space-y-4 text-left">
      <h2 className="text-center text-2xl font-bold text-white">{excluir ? 'Excluir perfil' : editando ? 'Editar perfil' : 'Novo perfil'}</h2>
      <div className="flex justify-center">
        <Bloco
          perfil={{ nome: f.nome || '?', cor: f.cor }}
          fotoSrc={previa || (!removerFoto && perfil?.foto ? api.fotoUrl(perfil) : '')}
          onClick={() => {}}
          grande={false}
        />
      </div>
      {!excluir && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <label className="cursor-pointer rounded-lg border border-white/20 px-3 py-2 text-slate-200 hover:bg-white/5">
            📷 {previa || perfil?.foto ? 'Trocar foto' : 'Escolher foto'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                setFoto(e.target.files?.[0] || null)
                setRemoverFoto(false)
              }}
            />
          </label>
          {(previa || (perfil?.foto && !removerFoto)) && (
            <button
              type="button"
              onClick={() => {
                setFoto(null)
                setRemoverFoto(Boolean(perfil?.foto))
              }}
              className="text-slate-400 underline hover:text-white"
            >
              Remover
            </button>
          )}
        </div>
      )}
      {primeiro && !editando && (
        <p className="rounded-lg bg-white/5 p-3 text-sm text-slate-300">
          Primeiro acesso: este perfil será <b>👑 CEO</b> (até 3 vagas). Depois, novos perfis precisam da autorização de um CEO, que distribui as tags na área <b>Equipe</b>.
        </p>
      )}
      {!excluir && (
        <>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Nome</span>
            <input className={inputEscuro} value={f.nome} onChange={set('nome')} maxLength={40} placeholder="Ex.: Vinicius" autoFocus={focoAuto} />
          </label>
          <div>
            <span className="mb-1 block text-xs text-slate-400">Cor</span>
            <div className="flex flex-wrap gap-2">
              {CORES_CLIENTE.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setF((x) => ({ ...x, cor: c }))}
                  className={`h-9 w-9 rounded-lg ${f.cor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-ink-950' : ''}`}
                  style={{ background: c }}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
          </div>
          {editando && !esqueci && (
            <label className="block">
              <span className="mb-1 flex justify-between text-xs text-slate-400">
                Código atual (obrigatório para salvar)
                <button type="button" onClick={() => setEsqueci(true)} className="text-turbo-400 hover:underline">Esqueci o código</button>
              </span>
              <input className={inputEscuro} type="password" inputMode="numeric" value={f.codigo_atual} onChange={set('codigo_atual')} />
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">{editando ? 'Novo código (opcional)' : 'Código (4 a 8 números)'}</span>
              <input className={inputEscuro} type="password" inputMode="numeric" value={f.codigo} onChange={set('codigo')} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Confirmar código</span>
              <input className={inputEscuro} type="password" inputMode="numeric" value={f.confirmar} onChange={set('confirmar')} />
            </label>
          </div>
        </>
      )}
      {precisaCEO && (
        <AutorizacaoCEO
          ceos={ceos}
          valor={aut}
          onChange={setAut}
          texto={
            excluir
              ? `Para excluir “${perfil.nome}”, um CEO precisa confirmar.`
              : esqueci
                ? 'Um CEO pode redefinir o código: escolha o CEO e digite o código dele, depois defina o novo código acima.'
                : 'Novo perfil precisa da autorização de um CEO. As tags (o que a pessoa vê) são dadas depois, na área Equipe.'
          }
        />
      )}
      {erro && <p className="text-sm text-red-400">{erro}</p>}
      <div className="flex gap-3 pt-2">
        <button type="button" onClick={excluir ? () => setExcluir(false) : onCancelar} className="flex-1 rounded-xl border border-white/20 py-3 text-slate-300 hover:bg-white/5">
          {excluir ? 'Voltar' : 'Cancelar'}
        </button>
        <button disabled={salvando} className={`flex-1 rounded-xl py-3 font-semibold text-white disabled:opacity-60 ${excluir ? 'bg-red-600 hover:bg-red-700' : 'bg-turbo-600 hover:bg-turbo-700'}`}>
          {excluir ? 'Excluir perfil' : 'Salvar'}
        </button>
      </div>
      {editando && !excluir && (
        <button type="button" onClick={() => setExcluir(true)} className="block w-full text-center text-xs text-slate-500 hover:text-red-400">
          Excluir este perfil
        </button>
      )}
    </form>
  )
}

export function SelecaoPerfil({ conta, onEntrou, onSairConta }) {
  const [perfis, setPerfis] = useState(null)
  const [tela, setTela] = useState({ tipo: 'lista' }) // lista | codigo | novo | editar
  const [gerenciar, setGerenciar] = useState(false)

  const [tags, setTags] = useState({})
  const carregar = () => {
    api.listTags().then((l) => setTags(Object.fromEntries(l.map((t) => [t.id, t])))).catch(() => {})
    return api.listPerfis().then(setPerfis)
  }
  useEffect(() => {
    carregar()
  }, [])

  return (
    <div className="tema-fixo relative isolate overflow-hidden flex min-h-full flex-col bg-ink-950 px-4 py-8">
      <FundoParallax />
      <h1 className="text-center text-lg font-black tracking-tight text-white">
        TURBINE <span className="text-turbo-500">HUB</span>
      </h1>
      <div className="flex flex-1 items-center justify-center py-8">
        {perfis === null && <p className="text-slate-500">Carregando…</p>}

        {perfis && tela.tipo === 'lista' && (
          <div className="text-center">
            <h2 className="mb-10 text-3xl font-bold text-white sm:text-4xl">
              {gerenciar ? 'Gerenciar perfis' : perfis.length ? 'Quem está usando?' : 'Crie o primeiro perfil'}
            </h2>
            <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-6 sm:gap-8">
              {perfis.map((p) => (
                <Bloco
                  key={p.id}
                  perfil={p}
                  editando={gerenciar}
                  tags={tags}
                  onClick={() => setTela(gerenciar ? { tipo: 'editar', perfil: p } : { tipo: 'codigo', perfil: p })}
                />
              ))}
              <button onClick={() => setTela({ tipo: 'novo' })} className="group flex flex-col items-center gap-3">
                <span className="flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-dashed border-white/25 text-4xl text-slate-500 transition group-hover:border-white group-hover:text-white sm:h-32 sm:w-32">
                  +
                </span>
                <span className="text-sm text-slate-400 group-hover:text-white">Adicionar perfil</span>
              </button>
            </div>
            <div className="mt-12 flex flex-col items-center gap-3">
              {perfis.length > 0 && (
                <button
                  onClick={() => setGerenciar((g) => !g)}
                  className={`rounded-lg border px-6 py-2 text-sm tracking-wide ${gerenciar ? 'border-white bg-white text-ink-950' : 'border-slate-500 text-slate-400 hover:border-white hover:text-white'}`}
                >
                  {gerenciar ? 'Concluir' : 'Gerenciar perfis'}
                </button>
              )}
              <button onClick={onSairConta} className="text-xs text-slate-500 hover:text-slate-300">
                Sair da conta Google ({conta?.email})
              </button>
            </div>
          </div>
        )}

        {tela.tipo === 'codigo' && (
          <TelaCodigo perfil={tela.perfil} onVoltar={() => setTela({ tipo: 'lista' })} onEntrou={onEntrou} />
        )}

        {(tela.tipo === 'novo' || tela.tipo === 'editar') && (
          <FormPerfil
            perfil={tela.perfil}
            perfis={perfis || []}
            onCancelar={() => setTela({ tipo: 'lista' })}
            onSalvo={async () => {
              await carregar()
              setGerenciar(false)
              setTela({ tipo: 'lista' })
            }}
          />
        )}
      </div>
    </div>
  )
}
