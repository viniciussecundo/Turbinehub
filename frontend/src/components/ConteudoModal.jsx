import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { CORES_CLIENTE, FORMATOS, STATUS, tempoAtras } from '../lib/constants'
import { Avatar, Campo, Modal, inputCls } from './ui'
import { ArquivoBox } from './ArquivoBox'
import { CAMPOS_ARQUIVO, MAX_MB } from '../lib/arquivos'
import { dataHora, diasUteisAntes, fimDeSemana, haQuanto } from '../lib/prazo'
import { dataCurta } from '../lib/constants'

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
  link_bruto: '',
  link_resultado: '',
  ...padrao,
  envolvidos: Array.isArray(padrao?.envolvidos) ? padrao.envolvidos.map((e) => ({ ...e })) : [],
})

const semArquivos = { arte: null, bruto: null, resultado: null }
const semRemocao = { arte: false, bruto: false, resultado: false }

export function ConteudoModal({ aberto, conteudo, padrao, usuarios, clientes, sessao, mapas, onClose, onSalvo, onExcluir, onAceitar }) {
  const [aceitando, setAceitando] = useState(false)
  const editando = Boolean(conteudo?.id)
  const [form, setForm] = useState(vazio())
  const [arquivos, setArquivos] = useState(semArquivos)
  const [remover, setRemover] = useState(semRemocao)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [comentarios, setComentarios] = useState([])
  const [novoComentario, setNovoComentario] = useState('')
  const [novoCliente, setNovoCliente] = useState(null)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setForm(conteudo ? vazio(conteudo) : vazio({ responsavel: sessao?.id, ...padrao }))
    setArquivos(semArquivos)
    setRemover(semRemocao)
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
      const { id, created, updated, collectionId, arte, bruto, resultado, ...dados } = form
      for (const k of CAMPOS_ARQUIVO) {
        const f = arquivos[k]
        if (f && f.size > MAX_MB * 1024 * 1024) throw new Error(`O arquivo "${f.name}" passa de ${MAX_MB} MB. Use o link do Drive.`)
        if (f) dados[k] = f
        else if (remover[k]) dados[`remover_${k}`] = 'true'
      }
      const soma = CAMPOS_ARQUIVO.reduce((t, k) => t + (arquivos[k]?.size || 0), 0)
      if (soma > MAX_MB * 1024 * 1024) throw new Error(`Os arquivos juntos passam de ${MAX_MB} MB. Envie um por vez ou use o link do Drive.`)
      dados.envolvidos = form.envolvidos.filter((e) => e.perfil)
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
    // @nome chama a pessoa; quem participa da demanda também é avisado
    const texto = novoComentario.toLowerCase()
    const mencionados = usuarios.filter((u) => texto.includes('@' + u.nome.toLowerCase().split(' ')[0])).map((u) => u.id)
    const envolvidos = [conteudo.responsavel, ...(conteudo.envolvidos || []).map((e) => e.perfil)].filter(Boolean)
    await api.logAtividade({
      acao: mencionados.length ? `mencionou ${usuarios.filter((u) => mencionados.includes(u.id)).map((u) => u.nome).join(', ')} em` : 'comentou em',
      descricao: conteudo.titulo,
      conteudo: conteudo.id,
      para: [...new Set([...mencionados, ...envolvidos])],
    })
    setNovoComentario('')
    setComentarios(await api.listComentarios(conteudo.id))
  }

  const urlDe = (campo) => (conteudo?.id && conteudo[campo] ? api.arquivoUrl(conteudo, campo) : '')
  const caixa = (campo) => ({
    arquivo: arquivos[campo],
    atualUrl: urlDe(campo),
    removido: remover[campo],
    onEscolher: (f) => {
      setArquivos((a) => ({ ...a, [campo]: f }))
      setRemover((r) => ({ ...r, [campo]: false }))
    },
    onRemover: () => {
      setArquivos((a) => ({ ...a, [campo]: null }))
      setRemover((r) => ({ ...r, [campo]: Boolean(conteudo?.[campo]) }))
    },
  })
  const setEnv = (i, mud) => setForm((f) => ({ ...f, envolvidos: f.envolvidos.map((e, j) => (j === i ? { ...e, ...mud } : e)) }))
  const livres = (i) => usuarios.filter((u) => !form.envolvidos.some((e, j) => j !== i && e.perfil === u.id))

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

        {/* Quem participa: cada pessoa com o que vai fazer */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">👥 Quem participa</p>
              <p className="text-xs text-slate-500">Marque quem está envolvido e o que cada um vai fazer.</p>
            </div>
            {form.envolvidos.length > 0 && (
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600">
                ✓ {form.envolvidos.filter((e) => e.feito).length}/{form.envolvidos.length}
              </span>
            )}
          </div>
          {form.envolvidos.map((e, i) => (
            <div key={i} className={`flex items-start gap-2 rounded-lg border bg-white p-2 ${e.feito ? 'border-emerald-200' : 'border-slate-200'}`}>
              <button
                type="button"
                onClick={() => setEnv(i, { feito: !e.feito })}
                className={`mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-sm ${e.feito ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent'}`}
                title={e.feito ? 'Feito' : 'Marcar como feito'}
                aria-label="Feito"
              >
                ✓
              </button>
              <div className="min-w-0 flex-1 space-y-1.5">
                <select className={`${inputCls} py-1.5`} value={e.perfil} onChange={(ev) => setEnv(i, { perfil: ev.target.value })}>
                  <option value="">Escolha a pessoa…</option>
                  {livres(i).map((u) => (
                    <option key={u.id} value={u.id}>{u.nome}</option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  className={`${inputCls} py-1.5 ${e.feito ? 'text-slate-400 line-through' : ''}`}
                  value={e.tarefa}
                  maxLength={500}
                  onChange={(ev) => setEnv(i, { tarefa: ev.target.value })}
                  placeholder="O que essa pessoa vai fazer? Ex.: enviar roteiro para o cliente gravar"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5 font-medium text-slate-600">
                    📦 Entregar até
                    <input
                      type="date"
                      value={e.entrega || ''}
                      onChange={(ev) => setEnv(i, { entrega: ev.target.value })}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </label>
                  {form.data_publicacao && e.entrega !== diasUteisAntes(form.data_publicacao, 2) && (
                    <button
                      type="button"
                      onClick={() => setEnv(i, { entrega: diasUteisAntes(form.data_publicacao, 2) })}
                      className="rounded-md px-1.5 py-1 text-turbo-600 underline hover:bg-turbo-50"
                      title="2 dias úteis antes da publicação, sem cair em fim de semana"
                    >
                      Usar {dataCurta(diasUteisAntes(form.data_publicacao, 2))} (2 dias úteis antes)
                    </button>
                  )}
                  {fimDeSemana(e.entrega) && <span className="font-medium text-amber-700">⚠️ Cai no fim de semana</span>}
                  {e.entrega && form.data_publicacao && e.entrega > form.data_publicacao && (
                    <span className="font-medium text-red-600">⚠️ Depois da publicação</span>
                  )}
                </div>
                {conteudo && e.perfil && (conteudo.envolvidos || []).some((x) => x.perfil === e.perfil) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {e.aceito ? (
                      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700" title={`Aceitou em ${dataHora(e.aceito)}`}>
                        ✅ Aceitou {dataHora(e.aceito)} ({haQuanto(e.aceito)})
                      </span>
                    ) : e.feito ? null : (
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-medium text-amber-700">⏳ Ainda não aceitou</span>
                    )}
                    {!e.aceito && !e.feito && e.perfil === sessao.id && onAceitar && (
                      <button
                        type="button"
                        disabled={aceitando}
                        onClick={async () => {
                          setAceitando(true)
                          const salvo = await onAceitar(conteudo)
                          setAceitando(false)
                          const meu = salvo?.envolvidos?.find((x) => x.perfil === sessao.id)
                          if (meu?.aceito) setEnv(i, { aceito: meu.aceito })
                        }}
                        className="rounded-md bg-emerald-600 px-2 py-1 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {aceitando ? 'Aceitando…' : '✅ Aceitar agora'}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, envolvidos: f.envolvidos.filter((_, j) => j !== i) }))}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-red-600"
                aria-label="Tirar pessoa"
              >
                ✕
              </button>
            </div>
          ))}
          {form.envolvidos.length < usuarios.length && (
            <button
              type="button"
              onClick={() =>
                setForm((f) => ({ ...f, envolvidos: [...f.envolvidos, { perfil: '', tarefa: '', feito: false, entrega: diasUteisAntes(f.data_publicacao, 2) }] }))
              }
              className="w-full rounded-lg border border-dashed border-slate-300 bg-white py-2 text-sm font-medium text-slate-600 hover:border-turbo-400 hover:text-turbo-600"
            >
              + Marcar pessoa
            </button>
          )}
        </div>

        {/* Arquivos da demanda */}
        <div className="sm:col-span-2">
          <p className="mb-2 text-sm font-semibold text-slate-800">📁 Arquivos</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <ArquivoBox
              titulo="Material bruto"
              dica="Para a equipe trabalhar"
              icone="🎞️"
              aceita="image/*,video/*,audio/*,.pdf,.zip"
              {...caixa('bruto')}
              link={form.link_bruto}
              onLink={(v) => setForm((f) => ({ ...f, link_bruto: v }))}
            />
            <ArquivoBox
              titulo="Resultado (editado)"
              dica="Vídeo/arte pronto para aprovar"
              icone="🎬"
              aceita="image/*,video/*"
              {...caixa('resultado')}
              link={form.link_resultado}
              onLink={(v) => setForm((f) => ({ ...f, link_resultado: v }))}
            />
            <ArquivoBox titulo="Arte final" dica="O que vai ser postado (aparece no card)" icone="🖼️" aceita="image/*,video/*" {...caixa('arte')} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Arquivos até {MAX_MB} MB. Vídeos maiores: suba no Drive e cole o link.</p>
        </div>

        <Campo label="Pasta do Google Drive (geral)">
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
