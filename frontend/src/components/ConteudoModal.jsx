import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { CORES_CLIENTE, FORMATOS, STATUS, tempoAtras } from '../lib/constants'
import { Avatar, Campo, Modal, inputCls, focoAuto, animarEntrada } from './ui'
import { ArquivoBox } from './ArquivoBox'
import { CAMPOS_ARQUIVO, MAX_MB } from '../lib/arquivos'
import { GuardarArquivos } from './Limpeza'
import { completarCapas, gerarCapa } from '../lib/capa'
import { midiasDoPost } from '../lib/midias'
import { FluxoEtapas } from './FluxoEtapas'
import { TrafegoBloco } from './TrafegoBloco'
import { ehSocial } from '../lib/trafego'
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
  envolvidos: Array.isArray(padrao?.envolvidos) ? padrao.envolvidos.filter(Boolean).map((e) => ({ perfil: '', tarefa: '', entrega: '', ...e })) : [],
})

// Só vai para o servidor o que a pessoa mudou de verdade: assim, salvar uma ficha aberta há tempo
// não desfaz o que outra pessoa fez nesse meio-tempo (entrega, etapa do quadro, legenda…).
const CAMPOS_FORM = Object.keys(vazio())
const resumoEtapas = (l) => JSON.stringify((l || []).filter((e) => e.perfil).map((e) => [e.id || '', e.perfil, e.tarefa || '', e.entrega || '', Boolean(e.paralelo)]))
const igual = (k, a, b) => (k === 'envolvidos' ? resumoEtapas(a) === resumoEtapas(b) : (a ?? '') === (b ?? ''))

const semArquivos = { arte: null, bruto: null, resultado: null }
const semRemocao = { arte: false, bruto: false, resultado: false }
const semExtras = { arte: [], bruto: [], resultado: [] }

export function ConteudoModal({ aberto, conteudo, padrao, usuarios, clientes, conteudos = [], eventos = [], sessao, mapas, onClose, onSalvo, onExcluir, onAceitar, onEntregar, onDevolver, onAprovar, onAgendar, onTrafego, onDuplicar, onCapas, onGuardar, limpeza = '', campanhas = [] }) {
  const editando = Boolean(conteudo?.id)
  const [jaPronto, setJaPronto] = useState(false)
  const [form, setForm] = useState(vazio())
  const [arquivos, setArquivos] = useState(semArquivos)
  const [remover, setRemover] = useState(semRemocao)
  const [extras, setExtras] = useState(semExtras) // arquivos novos a mais em cada caixa (sobem um por vez)
  const [tirarAnexos, setTirarAnexos] = useState([]) // ids de arquivos extras já enviados que serão tirados
  const [progresso, setProgresso] = useState('')
  const [idSalvo, setIdSalvo] = useState(null) // se o post salvou mas um arquivo falhou, o próximo "Salvar" edita (não duplica)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [comentarios, setComentarios] = useState([])
  const [novoComentario, setNovoComentario] = useState('')
  const [novoCliente, setNovoCliente] = useState(null)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)
  const [aba, setAba] = useState('resumo') // só no celular: a ficha vira abas
  const formRef = useRef(null)
  const base = useRef(null) // como estava no servidor quando a ficha abriu (ou na última gravação)
  const conversaRef = useRef(null)

  useEffect(() => {
    if (!aberto) return
    setForm(conteudo ? vazio(conteudo) : vazio(padrao))
    base.current = conteudo ? vazio(conteudo) : null
    setArquivos(semArquivos)
    setRemover(semRemocao)
    setExtras(semExtras)
    setTirarAnexos([])
    setProgresso('')
    setIdSalvo(null)
    setErro('')
    setNovoComentario('')
    setNovoCliente(null)
    setConfirmarExclusao(false)
    setJaPronto(false)
    setAba('resumo')
    if (conteudo?.id) api.listComentarios(conteudo.id).then(setComentarios)
    else setComentarios([])
    // arquivos de antes das capas: faz as que faltam em segundo plano enquanto a ficha está aberta
    let continua = aberto && Boolean(conteudo?.id)
    if (continua) completarCapas(conteudo, () => continua).then((n) => n && onCapas?.())
    return () => {
      continua = false
    }
  }, [aberto, conteudo, padrao, sessao?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- recarregar a tela troca o objeto da sessão; não pode apagar o que está sendo editado

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const vinculados = conteudo?.id ? eventos.filter((ev) => ev.conteudo === conteudo.id).sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || ''))) : []
  // ao escolher o cliente, sugere quem costuma postar para ele
  const escolherCliente = (e) => {
    const cliente = e.target.value
    setForm((f) => {
      if (f.responsavel || !cliente) return { ...f, cliente }
      const ultimo = conteudos.filter((c) => c.cliente === cliente && c.responsavel).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0]
      return { ...f, cliente, responsavel: ultimo?.responsavel || '' }
    })
  }

  async function salvar(e) {
    e.preventDefault()
    if (!form.titulo.trim() || !form.cliente) return setErro('Preencha o título e o cliente.')
    setSalvando(true)
    try {
      const { id, created, updated, collectionId, arte, bruto, resultado, ...dados } = form
      for (const k of CAMPOS_ARQUIVO) {
        const f = arquivos[k]
        if (f && f.size > MAX_MB * 1024 * 1024) throw new Error(`O arquivo "${f.name}" passa de ${MAX_MB} MB. Use o link do Drive.`)
        if (!f && remover[k]) dados[`remover_${k}`] = 'true'
      }
      if (form.envolvidos.some((e) => !e.perfil && (e.tarefa || '').trim())) throw new Error('Escolha a pessoa de cada etapa do fluxo (ou tire a etapa).')
      dados.envolvidos = form.envolvidos.filter((e) => e.perfil)
      // qualquer pessoa pode começar: quem cria sem montar etapas entra como "Criação" e quem posta aprova no fim
      const criacaoSozinho = !editando && !dados.envolvidos.length && form.responsavel && form.responsavel !== sessao.id
      if (criacaoSozinho && !idSalvo) dados.envolvidos = [{ id: Math.random().toString(36).slice(2, 12), perfil: sessao.id, tarefa: 'Criação', feito: false, entrega: '' }]
      const idAtual = conteudo?.id || idSalvo
      for (const k of CAMPOS_ARQUIVO) for (const f of extras[k]) if (f.size > MAX_MB * 1024 * 1024) throw new Error(`O arquivo "${f.name}" passa de ${MAX_MB} MB. Use o link do Drive.`)
      for (const k of Object.keys(dados)) {
        if (k.startsWith('remover_')) continue
        if (!CAMPOS_FORM.includes(k) || (idAtual && base.current && igual(k, dados[k], base.current[k]))) delete dados[k]
      }
      let salvo = await api.saveConteudo(dados, idAtual)
      base.current = vazio(form)
      // para o feed: o que mudou por outra pessoa enquanto a ficha estava aberta não é "minha" mudança
      const antes = conteudo && { ...conteudo, ...('status' in dados ? {} : { status: salvo.status }), ...('envolvidos' in dados ? {} : { envolvidos: salvo.envolvidos }) }
      setIdSalvo(salvo.id)
      setRemover(semRemocao)
      // arquivos: tira os extras marcados e sobe os novos, um por vez (cada um até o limite) — primeiro o principal de cada caixa
      const fila = CAMPOS_ARQUIVO.flatMap((k) => [...(arquivos[k] ? [[k, arquivos[k], true]] : []), ...extras[k].map((f) => [k, f, false])])
      let anexos = (conteudo?.anexos || []).filter((a) => !tirarAnexos.includes(a.id))
      for (const aid of tirarAnexos) await api.deleteAnexo(salvo.id, aid).catch(() => {})
      setTirarAnexos([])
      for (let i = 0; i < fila.length; i++) {
        const [k, f, principal] = fila[i]
        setProgresso(`Enviando ${i + 1} de ${fila.length}…`)
        try {
          let anexo
          if (principal) salvo = await api.enviarArquivo(salvo.id, k, f)
          else {
            anexo = await api.addAnexo(salvo.id, k, f)
            anexos = [...anexos, anexo]
          }
          // a capa é um extra: se não der para fazer (ou a internet cair), o arquivo já está salvo
          const capa = await gerarCapa(f)
          if (capa && principal) salvo = { ...salvo, [`capa_${k}`]: await api.enviarCapa(salvo, k, capa).then((r) => r.capa, () => '') }
          else if (capa) {
            const comCapa = await api.enviarCapaAnexo(salvo.id, anexo.id, capa).catch(() => anexo)
            anexos = anexos.map((a) => (a.id === anexo.id ? comCapa : a))
          }
        } catch (err) {
          // o que já subiu sai da fila; o resto fica para tentar de novo
          const subiram = fila.slice(0, i)
          setExtras((ex) => Object.fromEntries(CAMPOS_ARQUIVO.map((c) => [c, ex[c].filter((x) => !subiram.some(([, s]) => s === x))])))
          setArquivos((a) => Object.fromEntries(CAMPOS_ARQUIVO.map((c) => [c, subiram.some(([, s]) => s === a[c]) ? null : a[c]])))
          await onSalvo({ ...salvo, anexos }, antes)
          throw new Error(`O post foi salvo, mas “${f.name}” não subiu (${err?.message || 'erro'}). Toque em Salvar para tentar de novo os que faltam.`)
        }
      }
      setProgresso('')
      await onSalvo({ ...salvo, anexos }, antes)
      if (criacaoSozinho && jaPronto && onEntregar && salvo.envolvidos?.[0]) await onEntregar(salvo, salvo.envolvidos[0], '')
      onClose()
    } catch (err) {
      setErro(err?.message || 'Não foi possível salvar.')
    } finally {
      setSalvando(false)
      setProgresso('')
    }
  }

  // algo na ficha que ainda não foi salvo (a cópia sai da versão salva)
  const temMudanca = () =>
    (base.current && CAMPOS_FORM.some((k) => !igual(k, form[k], base.current[k]))) ||
    tirarAnexos.length > 0 || CAMPOS_ARQUIVO.some((k) => arquivos[k] || remover[k] || extras[k].length)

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

  const midias = midiasDoPost(conteudo)
  const caixa = (campo) => ({
    arquivo: arquivos[campo],
    atual: remover[campo] ? null : midias.find((m) => m.chave === campo) || null,
    // vários de uma vez: o 1º vira o principal (se a caixa está vazia) e os outros entram como extras; trocar = só o principal
    onEscolher: (fs, trocar = false) => {
      const vazia = !arquivos[campo] && (!conteudo?.[campo] || remover[campo])
      const [primeiro, ...resto] = fs
      if (trocar || vazia) {
        setArquivos((a) => ({ ...a, [campo]: primeiro }))
        setRemover((r) => ({ ...r, [campo]: false }))
        if (!trocar && resto.length) setExtras((ex) => ({ ...ex, [campo]: [...ex[campo], ...resto] }))
      } else setExtras((ex) => ({ ...ex, [campo]: [...ex[campo], ...fs] }))
    },
    extras: midias.filter((m) => m.anexo && m.campo === campo && !tirarAnexos.includes(m.chave)).map((m) => ({ ...m, tamanho: m.anexo.tamanho })),
    novos: extras[campo],
    onTirarExtra: (aid) => setTirarAnexos((t) => [...t, aid]),
    onTirarNovo: (i) => setExtras((ex) => ({ ...ex, [campo]: ex[campo].filter((_, k) => k !== i) })),
    onRemover: () => {
      setArquivos((a) => ({ ...a, [campo]: null }))
      setRemover((r) => ({ ...r, [campo]: Boolean(conteudo?.[campo]) }))
    },
  })
  // a etapa do quadro (Agendado, Postado…) é de quem posta; o fluxo muda Criação/Revisão sozinho
  const podeEtapa = !editando || !conteudo.responsavel || conteudo.responsavel === sessao?.id || Boolean(sessao?.ceo)
  // Agendado e Postado: só a social media (ou um CEO)
  const socialEu = ehSocial(sessao)

  // celular: cada aba mostra uma parte da ficha; no computador aparece tudo
  const so = (id) => (aba === id ? 'contents' : 'contents max-md:hidden')
  const etapasFluxo = form.envolvidos.filter((e) => e?.perfil)
  const abas = [
    ['resumo', 'Resumo'],
    ['fluxo', `Fluxo${etapasFluxo.length ? ` ${etapasFluxo.filter((e) => e.feito).length}/${etapasFluxo.length}` : ''}`],
    ['arquivos', 'Arquivos'],
    ...(editando ? [['conversa', `Conversa${comentarios.length ? ` (${comentarios.length})` : ''}`]] : []),
  ]
  const irPara = (id) => {
    const ordem = abas.map(([x]) => x)
    const lado = ordem.indexOf(id) > ordem.indexOf(aba) ? 'direita' : 'esquerda'
    setAba(id)
    const rolagem = document.getElementById('ficha-topo')?.parentElement
    if (rolagem) rolagem.scrollTo({ top: 0, behavior: 'smooth' })
    // a parte nova entra deslizando do lado da aba escolhida
    requestAnimationFrame(() => animarEntrada(id === 'conversa' ? conversaRef.current : formRef.current, lado))
  }

  return (
    <Modal aberto={aberto} onClose={onClose} titulo={editando ? 'Editar conteúdo' : 'Novo conteúdo'} cheia>
      <div id="ficha-topo" className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 md:hidden" role="tablist" aria-label="Partes da ficha">
        {abas.map(([id, nome]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => irPara(id)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium ${aba === id ? 'bg-ink-900 text-white' : 'text-slate-600 active:bg-slate-100'}`}
          >
            {nome}
          </button>
        ))}
      </div>
      <form ref={formRef} onSubmit={salvar} className={`grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 ${aba === 'conversa' ? 'max-md:hidden' : ''}`}>
        <div className={so('resumo')}>
        <Campo label="Título *" className="sm:col-span-2">
          <input className={inputCls} value={form.titulo} onChange={set('titulo')} placeholder="Ex.: Ofertas de fim de semana" autoFocus={focoAuto && (!editando)} />
        </Campo>

        <Campo label="Cliente *">
          {novoCliente === null ? (
            <div className="flex gap-2">
              <select className={inputCls} value={form.cliente} onChange={escolherCliente}>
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
              <input className={inputCls} value={novoCliente} onChange={(e) => setNovoCliente(e.target.value)} placeholder="Nome do cliente" autoFocus={focoAuto} />
              <button type="button" onClick={criarCliente} className="shrink-0 rounded-lg bg-ink-900 px-3 text-sm text-white">OK</button>
            </div>
          )}
        </Campo>

        <Campo label="📣 Quem posta (social media)">
          <select className={inputCls} value={form.responsavel} onChange={set('responsavel')}>
            <option value="">Escolha…</option>
            {/* só quem tem a tag Social media (ou é CEO); posts antigos mantêm quem já estava */}
            {usuarios.filter((u) => ehSocial(u) || u.id === conteudo?.responsavel).map((u) => (
              <option key={u.id} value={u.id}>{u.nome}{ehSocial(u) ? '' : ' (sem a tag Social media)'}</option>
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

        <Campo label="Etapa no quadro" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {STATUS.map((s) => (
              <button
                type="button"
                key={s.id}
                disabled={!podeEtapa || (!socialEu && ['agendado', 'postado'].includes(s.id) && form.status !== s.id)}
                aria-pressed={form.status === s.id}
                onClick={() => setForm((f) => ({ ...f, status: s.id }))}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  form.status === s.id ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${s.cor}`} /> {s.nome}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-xs text-slate-500">
            {podeEtapa
              ? 'Criação e Revisão interna mudam sozinhas conforme as entregas do fluxo.'
              : `Só ${mapas.usuarios[conteudo.responsavel]?.nome || 'quem posta'} (quem posta) muda a etapa. O fluxo de produção move sozinho para Criação e Revisão.`}
            {!socialEu && ' Agendado e Postado são só da social media.'}
          </span>
        </Campo>

        <Campo label={`Legenda (${form.legenda.length} caracteres)`} className="sm:col-span-2">
          <textarea className={`${inputCls} min-h-24`} value={form.legenda} onChange={set('legenda')} placeholder="Texto do post, hashtags, CTA…" />
        </Campo>

        {!editando && !form.envolvidos.some((e) => e.perfil) && form.responsavel !== sessao?.id && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-slate-700 sm:col-span-2">
            {form.responsavel ? (
              <>
                <p>
                  💡 Você está criando e quem posta é <b>{mapas.usuarios[form.responsavel]?.nome}</b>. Ao salvar, você entra como etapa
                  “Criação” e, quando entregar, vai para {mapas.usuarios[form.responsavel]?.nome?.split(' ')[0]} aprovar.
                </p>
                <label className="mt-2 flex items-center gap-2 font-medium">
                  <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={jaPronto} onChange={(e) => setJaPronto(e.target.checked)} />
                  ✅ Já terminei — mandar direto para {mapas.usuarios[form.responsavel]?.nome?.split(' ')[0]} aprovar
                </label>
              </>
            ) : (
              <p>💡 Criou algo por conta própria? Escolha <b>“Quem posta”</b> lá em cima para a social media aprovar quando você entregar.</p>
            )}
          </div>
        )}

        </div>

        <div className={so('fluxo')}>
        <FluxoEtapas
          form={form}
          setForm={setForm}
          conteudo={conteudo}
          usuarios={usuarios}
          mapas={mapas}
          sessao={sessao}
          onEntregar={onEntregar}
          onDevolver={onDevolver}
          onAprovar={onAprovar}
          onAceitar={onAceitar}
          aoGravar={(salvo) => {
            if (salvo && base.current) base.current = vazio({ ...base.current, status: salvo.status, data_publicacao: salvo.data_publicacao, envolvidos: salvo.envolvidos })
          }}
          onAprovarPeca={onTrafego ? (c) => onTrafego.acao(c, 'aprovar') : undefined}
        />

        {editando && onTrafego && (
          <TrafegoBloco conteudo={conteudo} sessao={sessao} usuarios={usuarios} mapas={mapas} campanhas={campanhas} onMandar={onTrafego.mandar} onTirar={onTrafego.tirar} onAcao={onTrafego.acao} />
        )}

        {/* O que está marcado na agenda para este conteúdo (gravação, reunião…) */}
        {editando && (vinculados.length > 0 || onAgendar) && (
          <div className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">📅 Na agenda</p>
              {onAgendar && (
                <button type="button" onClick={() => onAgendar(conteudo)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50">
                  + Marcar na agenda (gravação, reunião…)
                </button>
              )}
            </div>
            {vinculados.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">Nada marcado ainda. As entregas do fluxo já aparecem na agenda de cada pessoa.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {vinculados.map((ev) => (
                  <li key={ev.id} className="flex items-center gap-2 text-sm">
                    <span className="shrink-0 tabular-nums text-slate-600">{dataCurta(ev.data)}{ev.hora ? ` ${ev.hora}` : ''}</span>
                    <span className="min-w-0 flex-1 truncate">{ev.titulo}</span>
                    <span className="shrink-0 text-xs text-slate-500">{ev.escopo === 'equipe' ? '👥 Equipe' : `🔒 ${mapas.usuarios[ev.dono]?.nome?.split(' ')[0] || ''}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        </div>

        <div className={so('arquivos')}>
        {/* Arquivos da demanda */}
        <div className="sm:col-span-2">
          <p className="mb-2 text-sm font-semibold text-slate-800">📁 Arquivos</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <ArquivoBox
              titulo="Material bruto"
              dica="Para a equipe trabalhar"
              icone="🎞️"
              {...caixa('bruto')}
              link={form.link_bruto}
              onLink={(v) => setForm((f) => ({ ...f, link_bruto: v }))}
            />
            <ArquivoBox
              titulo="Resultado (editado)"
              dica="Vídeo/arte pronto para aprovar"
              icone="🎬"
              {...caixa('resultado')}
              link={form.link_resultado}
              onLink={(v) => setForm((f) => ({ ...f, link_resultado: v }))}
            />
            <ArquivoBox titulo="Arte final" dica="O que vai ser postado (vira a capa do card)" icone="🖼️" {...caixa('arte')} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Pode mandar vários arquivos em cada caixa, inclusive ZIP e RAR (até {MAX_MB} MB cada; eles sobem um por vez). Toque na prévia para ver em tela cheia. Vídeos maiores: suba no Drive e cole o link.</p>
        </div>

        {editando && <GuardarArquivos conteudo={conteudo} ligadaEm={limpeza} onGuardar={onGuardar} />}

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

        </div>

        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}

        {/* barra de ações: no celular fica presa embaixo da tela */}
        <div
          className="flex items-center justify-between gap-2 sm:col-span-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-5 max-md:-mb-5 max-md:border-t max-md:border-slate-200 bg-white max-md:px-5 max-md:py-3 max-[359px]:!px-3"
        >
          {editando ? (
            confirmarExclusao ? (
              <span className="flex items-center gap-2 text-sm">
                Excluir mesmo?
                <button type="button" onClick={() => onExcluir(conteudo)} className="rounded-md bg-red-600 px-2 py-1 text-white">Sim</button>
                <button type="button" onClick={() => setConfirmarExclusao(false)} className="text-slate-500 hover:underline">Não</button>
              </span>
            ) : (
              <span className="flex items-center gap-4 max-[359px]:gap-1">
                <button type="button" onClick={() => setConfirmarExclusao(true)} className="text-sm text-red-600 hover:underline">
                  Excluir
                </button>
                {onDuplicar && (
                  <button type="button" disabled={salvando} onClick={() => onDuplicar(conteudo, temMudanca())} className="text-sm font-medium text-slate-700 hover:underline disabled:opacity-60">
                    Duplicar
                  </button>
                )}
              </span>
            )
          ) : <span />}
          <div className="flex gap-2 max-[359px]:gap-1">
            <button type="button" onClick={onClose} className="rounded-lg max-[359px]:!px-2 px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
            <button disabled={salvando} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-60 max-[359px]:!px-3">
              {salvando ? progresso || 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>

      {editando && (
        <div ref={conversaRef} className={`border-t border-slate-200 bg-slate-50 p-5 ${aba === 'conversa' ? 'max-md:min-h-full max-md:border-t-0' : 'max-md:hidden'}`}>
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
