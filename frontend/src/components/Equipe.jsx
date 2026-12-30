import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { AREAS, CORES_CLIENTE, CORES_PESSOA, COR_CEO, corTexto, MAX_CEOS, ehCEO } from '../lib/constants'
import { Avatar, Campo, Modal, TagChip, focoAuto, inputCls } from './ui'

const CORES_TAG = [...CORES_CLIENTE, '#64748b', '#6366f1']

// Áreas que um perfil teria com estas tags (mesma regra do servidor)
function areasDe(perfil, tags) {
  if (perfil.ceo) return Object.keys(AREAS)
  const ativas = tags.filter((t) => t.base || perfil.tags?.includes(t.id))
  return Object.keys(AREAS).filter((a) => ativas.some((t) => t.permissoes?.includes(a)))
}

function Areas({ lista, vazio = 'Nenhuma área' }) {
  if (!lista.length) return <span className="text-xs text-slate-400">{vazio}</span>
  return (
    <span className="flex flex-wrap gap-1">
      {lista.map((a) => (
        <span key={a} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{AREAS[a]?.nome || a}</span>
      ))}
    </span>
  )
}

export function Equipe({ sessao, usuarios, tags, armazenamento, notificar, onAlterado, onSessaoExpirada }) {
  const souCEO = ehCEO(sessao)
  const [modalTag, setModalTag] = useState(null) // null | {} | tag
  const [modalMembro, setModalMembro] = useState(null)

  const ceos = usuarios.filter((u) => u.ceo)
  const base = tags.find((t) => t.base)
  const custom = tags.filter((t) => !t.base)
  const contagem = useMemo(() => {
    const c = {}
    usuarios.forEach((u) => u.tags?.forEach((t) => (c[t] = (c[t] || 0) + 1)))
    return c
  }, [usuarios])
  const mapaTags = Object.fromEntries(tags.map((t) => [t.id, t]))

  const tratar = (err) => {
    if (err?.sessaoExpirada) return onSessaoExpirada()
    throw err
  }

  return (
    <div className="pagina flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-3 pt-3 sm:px-6 md:pt-4">
        <h2 className="hidden font-display text-2xl font-extrabold tracking-tight text-slate-900 md:block">Equipe e tags</h2>
        <p className="text-sm text-slate-500">
          As tags liberam áreas do app.
          {souCEO && (
            <>
              {' '}<b>CEOs</b> ({ceos.length}/{MAX_CEOS} vagas) veem tudo e distribuem as tags. O selo de CEO só aparece para quem é CEO.
            </>
          )}
        </p>
        {souCEO && (
          <button
            onClick={() => api.baixarBackup().catch((e) => notificar(e.message))}
            className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Baixa uma cópia de todos os dados. Guarde no Google Drive da agência."
          >
            ⬇ Baixar backup dos dados
          </button>
        )}
        {armazenamento}
      </div>

      <div className="pagina-lista grid min-h-0 flex-1 grid-cols-1 content-start gap-4 overflow-y-auto px-4 pb-6 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* Tags */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tags</h3>
            {souCEO && (
              <button onClick={() => setModalTag({})} className="rounded-lg bg-turbo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-turbo-700">
                + Nova tag
              </button>
            )}
          </div>

          {/* quadro de CEOs: só quem é CEO vê (visual igualitário para o resto da equipe) */}
          {souCEO && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
            <div className="flex items-center justify-between">
              <TagChip ceo />
              <span className="text-xs font-medium text-amber-800">{ceos.length}/{MAX_CEOS} vagas</span>
            </div>
            <p className="mt-1.5 text-xs text-amber-900/80">Acesso total. Cria tags, dá e tira tags, autoriza novos perfis.</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {ceos.map((u) => <Avatar key={u.id} usuario={u} />)}
              {Array.from({ length: Math.max(0, MAX_CEOS - ceos.length) }).map((_, i) => (
                <span key={i} className="h-6 w-6 rounded-full border-2 border-dashed border-amber-300" title="Vaga livre" />
              ))}
            </div>
          </div>}

          {base && (
            <button
              disabled={!souCEO}
              onClick={() => setModalTag(base)}
              className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-left enabled:hover:border-slate-400"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700">@todos</span>
                <span className="text-xs text-slate-400">vale para todo mundo</span>
              </div>
              <div className="mt-1.5"><Areas lista={base.permissoes || []} vazio="Sem tag, ninguém vê nada" /></div>
            </button>
          )}

          {custom.map((t) => (
            <button
              key={t.id}
              disabled={!souCEO}
              onClick={() => setModalTag(t)}
              className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-left enabled:hover:border-slate-400"
            >
              <div className="flex items-center justify-between">
                <TagChip nome={t.nome} cor={t.cor} />
                <span className="text-xs text-slate-400">{contagem[t.id] || 0} membro(s)</span>
              </div>
              <div className="mt-1.5"><Areas lista={t.permissoes || []} /></div>
            </button>
          ))}
        </section>

        {/* Membros */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Membros ({usuarios.length})</h3>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {usuarios.map((u) => (
              <button
                key={u.id}
                disabled={!souCEO && u.id !== sessao.id}
                onClick={() => setModalMembro(u)}
                className="flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-0 enabled:hover:bg-slate-50"
              >
                <Avatar usuario={u} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {u.nome} {u.id === sessao.id && <span className="font-normal text-slate-400">(você)</span>}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {u.ceo && souCEO && <TagChip ceo />}
                    {u.tags?.map((id) => mapaTags[id] && <TagChip key={id} nome={mapaTags[id].nome} cor={mapaTags[id].cor} />)}
                    {(!u.ceo || !souCEO) && !u.tags?.length && <span className="text-xs text-slate-400">sem tags</span>}
                  </div>
                  <div className="mt-1.5"><Areas lista={areasDe(u, tags)} /></div>
                </div>
                {(souCEO || u.id === sessao.id) && <span className="text-xs text-slate-400">{souCEO ? 'editar' : 'sua foto'}</span>}
              </button>
            ))}
          </div>
          {souCEO && <p className="text-xs text-slate-400">Novos membros: tela “Quem está usando?” → Adicionar perfil (com o código de um CEO).</p>}
        </section>
      </div>

      <TagModal
        tag={modalTag}
        onClose={() => setModalTag(null)}
        onSalvo={(msg) => {
          setModalTag(null)
          notificar(msg)
          onAlterado()
        }}
        tratar={tratar}
      />
      <MembroModal
        souCEO={souCEO}
        membro={modalMembro}
        tags={tags}
        totalCEOs={ceos.length}
        onClose={() => setModalMembro(null)}
        onSalvo={(msg) => {
          setModalMembro(null)
          notificar(msg)
          onAlterado()
        }}
        tratar={tratar}
      />
    </div>
  )
}

function TagModal({ tag, onClose, onSalvo, tratar }) {
  const ehBase = Boolean(tag?.base)
  const [f, setF] = useState({ nome: '', cor: CORES_TAG[0], permissoes: [] })
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)

  useEffect(() => {
    if (!tag) return
    setErro('')
    setConfirmar(false)
    setF(tag.id ? { nome: tag.nome, cor: tag.cor || CORES_TAG[0], permissoes: tag.permissoes || [] } : { nome: '', cor: CORES_TAG[0], permissoes: ['conteudos'] })
  }, [tag])

  if (!tag) return null

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    try {
      await api.saveTag(ehBase ? { permissoes: f.permissoes } : f, tag.id).catch(tratar)
      onSalvo(tag.id ? 'Tag atualizada' : 'Tag criada')
    } catch (err) {
      setErro(err.message)
    }
  }
  async function excluir() {
    try {
      await api.deleteTag(tag.id).catch(tratar)
      onSalvo('Tag excluída')
    } catch (err) {
      setErro(err.message)
    }
  }

  return (
    <Modal aberto onClose={onClose} titulo={ehBase ? '@todos' : tag.id ? 'Editar tag' : 'Nova tag'} largura="max-w-md">
      <form onSubmit={salvar} className="space-y-4 p-5">
        {ehBase ? (
          <p className="text-sm text-slate-600">O que a @todos liberar, qualquer perfil vê, mesmo sem tag nenhuma.</p>
        ) : (
          <>
            <Campo label="Nome da tag">
              <input className={inputCls} value={f.nome} onChange={(e) => setF((x) => ({ ...x, nome: e.target.value }))} maxLength={32} placeholder="Ex.: Financeiro, Freela, Estagiário" autoFocus={focoAuto} />
            </Campo>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-600">Cor</span>
              <div className="flex flex-wrap gap-1.5">
                {CORES_TAG.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setF((x) => ({ ...x, cor: c }))}
                    className={`h-8 w-8 rounded-full ${f.cor === c ? 'ring-2 ring-ink-900 ring-offset-2' : ''}`}
                    style={{ background: c }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              Prévia: <TagChip nome={f.nome || 'tag'} cor={f.cor} />
            </div>
          </>
        )}
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600">Áreas que esta tag libera</span>
          <div className="space-y-1.5">
            {Object.entries(AREAS).map(([id, a]) => {
              const on = f.permissoes.includes(id)
              return (
                <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 ${on ? 'border-sky-600 bg-sky-50' : 'border-slate-200'}`}>
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-sky-600"
                    checked={on}
                    onChange={() => setF((x) => ({ ...x, permissoes: on ? x.permissoes.filter((p) => p !== id) : [...x.permissoes, id] }))}
                  />
                  <span>
                    <span className="block text-sm font-medium">{a.nome}</span>
                    <span className="block text-xs text-slate-500">{a.desc}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {f.permissoes.includes('financeiro') && <p className="mt-2 text-xs text-amber-700">Atenção: quem tiver esta tag vê valores, comprovantes e recibos.</p>}
        </div>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <div className="flex items-center justify-between">
          {['social', 'trafego'].includes(tag.id) ? (
            <span className="mr-3 text-xs text-slate-500">Papel do fluxo: não dá para excluir.</span>
          ) : tag.id && !ehBase ? (
            confirmar ? (
              <span className="text-sm">
                Excluir a tag? <button type="button" onClick={excluir} className="font-semibold text-red-600 underline">Sim</button>{' '}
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
            <button className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700">Salvar</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

// Foto do perfil: envia na hora (a sessão autoriza a própria pessoa ou um CEO)
function FotoPerfil({ membro, onSalvo, tratar }) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  async function enviar(arquivo) {
    setErro('')
    if (arquivo && arquivo.size > 3 * 1024 * 1024) return setErro('A foto passa de 3 MB.')
    setEnviando(true)
    try {
      await api.salvarFoto(membro.id, arquivo).catch(tratar)
      onSalvo(arquivo ? 'Foto atualizada' : 'Foto removida')
    } catch (err) {
      setErro(err.message)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-3">
      {membro.foto ? (
        <img src={api.fotoUrl(membro)} alt="" className="h-16 w-16 rounded-xl object-cover" style={{ background: membro.cor }} />
      ) : (
        <span className="flex h-16 w-16 items-center justify-center rounded-xl text-xl font-black text-white" style={{ background: membro.cor, color: corTexto(membro.cor || '#1e293b') }}>
          {membro.nome.slice(0, 2).toUpperCase()}
        </span>
      )}
      <div className="flex-1 space-y-1">
        <p className="text-sm font-semibold">Foto do perfil</p>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className={`cursor-pointer rounded-lg bg-ink-900 px-3 py-1.5 font-medium text-white ${enviando ? 'opacity-50' : ''}`}>
            {enviando ? 'Enviando…' : membro.foto ? 'Trocar foto' : 'Escolher foto'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={enviando} onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])} />
          </label>
          {membro.foto && (
            <button type="button" onClick={() => enviar(null)} className="text-slate-500 underline">
              Remover
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400">JPG, PNG ou GIF até 3 MB. Fica melhor quadrada.</p>
        {erro && <p className="text-xs text-red-600">{erro}</p>}
      </div>
    </div>
  )
}

function MembroModal({ membro, tags, totalCEOs, onClose, onSalvo, tratar, souCEO = true }) {
  const [f, setF] = useState({ ceo: false, tags: [], cor: '' })
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!membro) return
    setErro('')
    setF({ ceo: Boolean(membro.ceo), tags: membro.tags || [], cor: membro.cor || '' })
  }, [membro])

  if (!membro) return null
  const custom = tags.filter((t) => !t.base)
  const vagaLivre = membro.ceo || totalCEOs < MAX_CEOS
  const previa = areasDe({ ...membro, ...f }, tags)

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    try {
      await api.editarPerfil(membro.id, { tags: f.tags, ceo: f.ceo, ...(f.cor && f.cor !== membro.cor ? { cor: f.cor } : {}) }).catch(tratar)
      onSalvo(`Perfil de ${membro.nome} atualizado`)
    } catch (err) {
      setErro(err.message)
    }
  }

  return (
    <Modal aberto onClose={onClose} titulo={souCEO ? `Perfil de ${membro.nome}` : 'Sua foto'} largura="max-w-md">
      <div className="px-5 pt-5">
        <FotoPerfil membro={membro} onSalvo={onSalvo} tratar={tratar} />
      </div>
      {souCEO && (
      <form onSubmit={salvar} className="space-y-4 p-5">
        <label
          className={`flex items-center justify-between rounded-xl border p-3 ${f.ceo ? 'border-amber-400 bg-amber-50' : 'border-slate-200'} ${!vagaLivre ? 'opacity-60' : 'cursor-pointer'}`}
        >
          <span>
            <span className="flex items-center gap-2 text-sm font-semibold"><TagChip ceo /> Acesso total</span>
            <span className="mt-0.5 block text-xs text-slate-500">
              {vagaLivre ? `${totalCEOs}/${MAX_CEOS} vagas ocupadas` : `As ${MAX_CEOS} vagas estão ocupadas. Tire a tag de alguém primeiro.`}
            </span>
          </span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-amber-500"
            disabled={!vagaLivre}
            checked={f.ceo}
            onChange={(e) => setF((x) => ({ ...x, ceo: e.target.checked }))}
          />
        </label>

        {/* cor da pessoa: pinta as etiquetas do Calendário dos posts que ela está fazendo */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-slate-600">Cor da pessoa <span className="font-normal text-slate-500">(etiquetas do Calendário)</span></span>
          <div className="flex flex-wrap items-center gap-2">
            {CORES_PESSOA.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setF((x) => ({ ...x, cor: c }))}
                aria-label={`Cor ${c}`}
                aria-pressed={f.cor === c}
                className={`h-8 w-8 rounded-full ${f.cor === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}
                style={{ background: c }}
              />
            ))}
            <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-2.5 text-xs text-slate-600" title="Escolher outra cor">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(f.cor) ? f.cor : '#64748b'} onChange={(e) => setF((x) => ({ ...x, cor: e.target.value }))} className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0" aria-label="Outra cor" />
              Outra
            </label>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-slate-600">Tags</span>
          {custom.length === 0 && <p className="text-sm text-slate-400">Nenhuma tag criada ainda.</p>}
          <div className="flex flex-wrap gap-2">
            {custom.map((t) => {
              const on = f.tags.includes(t.id)
              return (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setF((x) => ({ ...x, tags: on ? x.tags.filter((id) => id !== t.id) : [...x.tags, t.id] }))}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${on ? 'text-white' : 'border-slate-300 text-slate-600'}`}
                  style={on ? { background: t.cor, borderColor: t.cor } : undefined}
                >
                  {!on && <span className="h-2 w-2 rounded-full" style={{ background: t.cor }} />}
                  {t.nome}
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <p className="mb-1 text-xs font-medium text-slate-600">Vai enxergar</p>
          <Areas lista={previa} vazio="Nada: sem acesso a nenhuma área" />
        </div>

        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button>
          <button className={`rounded-lg px-5 py-2 text-sm font-semibold ${f.ceo ? 'text-amber-950' : 'bg-turbo-600 text-white hover:bg-turbo-700'}`} style={f.ceo ? { background: COR_CEO } : undefined}>
            Salvar
          </button>
        </div>
      </form>
      )}
      {!souCEO && <div className="h-5" />}
    </Modal>
  )
}
