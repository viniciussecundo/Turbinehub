import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { CORES_CLIENTE, FORMATOS, STATUS, tempoAtras } from '../lib/constants'
import { Avatar, Campo, Modal, inputCls } from './ui'

const vazio = (padrao) => ({
  titulo: '',
  cliente: '',
  formato: 'Feed',
  status: 'ideia',
  responsavel: '',
  data_publicacao: '',
  legenda: '',
  link_drive: '',
  link_canva: '',
  link_post: '',
  ...padrao,
})

export function ConteudoModal({ aberto, conteudo, padrao, usuarios, clientes, sessao, mapas, onClose, onSalvo, onExcluir }) {
  const editando = Boolean(conteudo?.id)
  const [form, setForm] = useState(vazio())
  const [arquivo, setArquivo] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [comentarios, setComentarios] = useState([])
  const [novoComentario, setNovoComentario] = useState('')
  const [novoCliente, setNovoCliente] = useState(null)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setForm(conteudo ? vazio(conteudo) : vazio({ responsavel: sessao?.id, ...padrao }))
    setArquivo(null)
    setErro('')
    setNovoComentario('')
    setNovoCliente(null)
    setConfirmarExclusao(false)
    if (conteudo?.id) api.listComentarios(conteudo.id).then(setComentarios)
    else setComentarios([])
  }, [aberto, conteudo, padrao, sessao])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function salvar(e) {
    e.preventDefault()
    if (!form.titulo.trim() || !form.cliente) return setErro('Preencha o título e o cliente.')
    setSalvando(true)
    try {
      const { id, created, updated, collectionId, arte, ...dados } = form
      if (arquivo) dados.arte = arquivo
      const salvo = await api.saveConteudo(dados, conteudo?.id)
      await onSalvo(salvo, conteudo)
      onClose()
    } catch (err) {
      setErro(err?.message || 'Não foi possível salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function criarCliente() {
    if (!novoCliente?.trim()) return
    const c = await api.createCliente({ empresa: novoCliente.trim(), cor: CORES_CLIENTE[clientes.length % CORES_CLIENTE.length] })
    setForm((f) => ({ ...f, cliente: c.id }))
    setNovoCliente(null)
  }

  async function comentar(e) {
    e.preventDefault()
    if (!novoComentario.trim()) return
    await api.addComentario(conteudo.id, novoComentario.trim())
    await api.logAtividade({ acao: 'comentou em', descricao: conteudo.titulo, conteudo: conteudo.id })
    setNovoComentario('')
    setComentarios(await api.listComentarios(conteudo.id))
  }

  const arteAtual = conteudo?.id ? mapas.arteUrl(conteudo) : ''

  return (
    <Modal aberto={aberto} onClose={onClose} titulo={editando ? 'Editar conteúdo' : 'Novo conteúdo'}>
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        <Campo label="Título *" className="sm:col-span-2">
          <input className={inputCls} value={form.titulo} onChange={set('titulo')} placeholder="Ex.: Ofertas de fim de semana" autoFocus={!editando} />
        </Campo>

        <Campo label="Cliente *">
          {novoCliente === null ? (
            <div className="flex gap-2">
              <select className={inputCls} value={form.cliente} onChange={set('cliente')}>
                <option value="">Selecione…</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>{c.empresa}</option>
                ))}
              </select>
              <button type="button" onClick={() => setNovoCliente('')} className="shrink-0 rounded-lg border border-slate-300 px-3 text-sm hover:bg-slate-50" title="Cadastrar cliente">
                +
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input className={inputCls} value={novoCliente} onChange={(e) => setNovoCliente(e.target.value)} placeholder="Nome do cliente" autoFocus />
              <button type="button" onClick={criarCliente} className="shrink-0 rounded-lg bg-ink-900 px-3 text-sm text-white">OK</button>
            </div>
          )}
        </Campo>

        <Campo label="Responsável">
          <select className={inputCls} value={form.responsavel} onChange={set('responsavel')}>
            <option value="">Ninguém</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>{u.nome}</option>
            ))}
          </select>
        </Campo>

        <Campo label="Formato">
          <select className={inputCls} value={form.formato} onChange={set('formato')}>
            {FORMATOS.map((f) => <option key={f}>{f}</option>)}
          </select>
        </Campo>

        <Campo label="Data de publicação">
          <input type="date" className={inputCls} value={form.data_publicacao} onChange={set('data_publicacao')} />
        </Campo>

        <Campo label="Etapa" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {STATUS.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => setForm((f) => ({ ...f, status: s.id }))}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  form.status === s.id ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${s.cor}`} /> {s.nome}
              </button>
            ))}
          </div>
        </Campo>

        <Campo label={`Legenda (${form.legenda.length} caracteres)`} className="sm:col-span-2">
          <textarea className={`${inputCls} min-h-24`} value={form.legenda} onChange={set('legenda')} placeholder="Texto do post, hashtags, CTA…" />
        </Campo>

        <Campo label="Arte final (imagem leve)" className="sm:col-span-2">
          <div className="flex items-center gap-3">
            {(arquivo || arteAtual) && (
              <img src={arquivo ? URL.createObjectURL(arquivo) : arteAtual} alt="" className="h-16 w-16 rounded-lg object-cover" />
            )}
            <input type="file" accept="image/*" onChange={(e) => setArquivo(e.target.files?.[0] || null)} className="text-sm" />
          </div>
        </Campo>

        <Campo label="Link do Google Drive (vídeos, brutos)">
          <input className={inputCls} value={form.link_drive} onChange={set('link_drive')} placeholder="https://drive.google.com/…" />
        </Campo>
        <Campo label="Link do Canva">
          <input className={inputCls} value={form.link_canva} onChange={set('link_canva')} placeholder="https://canva.com/…" />
        </Campo>
        <Campo label="Link do post publicado" className="sm:col-span-2">
          <input className={inputCls} value={form.link_post} onChange={set('link_post')} placeholder="https://instagram.com/p/…" />
        </Campo>

        {(form.link_drive || form.link_canva || form.link_post) && (
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {[['Abrir Drive', form.link_drive], ['Abrir Canva', form.link_canva], ['Ver post', form.link_post]]
              .filter(([, u]) => u)
              .map(([t, u]) => (
                <a key={t} href={u} target="_blank" rel="noreferrer" className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200">
                  {t} ↗
                </a>
              ))}
          </div>
        )}

        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}

        <div className="flex items-center justify-between gap-2 sm:col-span-2">
          {editando ? (
            confirmarExclusao ? (
              <span className="flex items-center gap-2 text-sm">
                Excluir mesmo?
                <button type="button" onClick={() => onExcluir(conteudo)} className="rounded-md bg-red-600 px-2 py-1 text-white">Sim</button>
                <button type="button" onClick={() => setConfirmarExclusao(false)} className="text-slate-500 hover:underline">Não</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmarExclusao(true)} className="text-sm text-red-600 hover:underline">
                Excluir
              </button>
            )
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
            <button disabled={salvando} className="rounded-lg bg-turbo-500 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-600 disabled:opacity-60">
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>

      {editando && (
        <div className="border-t border-slate-200 bg-slate-50 p-5">
          <h3 className="mb-3 text-sm font-semibold">Comentários da equipe</h3>
          <div className="mb-3 space-y-3">
            {comentarios.map((cm) => (
              <div key={cm.id} className="flex gap-2">
                <Avatar usuario={mapas.usuarios[cm.autor]} size="md" />
                <div className="rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
                  <p className="text-xs text-slate-500">
                    <b className="text-slate-700">{mapas.usuarios[cm.autor]?.nome}</b> · {tempoAtras(cm.created)}
                  </p>
                  <p className="whitespace-pre-wrap">{cm.texto}</p>
                </div>
              </div>
            ))}
            {comentarios.length === 0 && <p className="text-xs text-slate-400">Nenhum comentário ainda.</p>}
          </div>
          <form onSubmit={comentar} className="flex gap-2">
            <input className={inputCls} value={novoComentario} onChange={(e) => setNovoComentario(e.target.value)} placeholder="Escreva para a equipe… (use @nome para chamar alguém)" />
            <button className="shrink-0 rounded-lg bg-ink-900 px-4 text-sm font-medium text-white">Enviar</button>
          </form>
        </div>
      )}
    </Modal>
  )
}
