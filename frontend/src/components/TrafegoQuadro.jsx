// Conteúdos → visão "🚀 Tráfego": o lugar do tráfego pago.
// • Quadro: os posts que a social media mandou + as peças que o tráfego pediu, por etapa (Trello + estados do Gerenciador da Meta).
// • 🎯 Campanhas: o tráfego organiza cada campanha (nome, cliente, objetivo, canais, verba, datas, peças) —
//   estrutura simplificada do Gerenciador de Anúncios (Campanha → Anúncios).
// • "🎨 Pedir peça": o tráfego pede uma arte/vídeo para anúncio (pedido de criativo do Monday/Asana).
import { lerDinheiro } from '../lib/dinheiro'
import { useMemo, useState } from 'react'
import { CardConteudo } from './Card'
import { Campo, Modal, focoAuto, inputCls } from './ui'
import { FORMATOS, brl, dataCurta, hojeISO } from '../lib/constants'
import { CANAIS_TRAFEGO, ETAPAS_TRAFEGO, OBJETIVOS_TRAFEGO, STATUS_CAMPANHA, ehTrafego, etapaTrafego, statusCampanha, trafegoDe } from '../lib/trafego'

const primeiro = (u) => u?.nome?.split(' ')[0] || ''
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000)

function Chips({ valor = [], onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CANAIS_TRAFEGO.map((x) => {
        const ativo = valor.includes(x)
        return (
          <button
            key={x}
            type="button"
            aria-pressed={ativo}
            onClick={() => onChange(ativo ? valor.filter((k) => k !== x) : [...valor, x])}
            className={`rounded-full border px-3 py-1.5 text-sm ${ativo ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-700'}`}
          >
            {x}
          </button>
        )
      })}
    </div>
  )
}

export function TrafegoQuadro({ conteudos, campanhas = [], clientes = [], usuarios = [], mapas, sessao, onOpen, onPedirPeca, onSalvarCampanha, onExcluirCampanha, onLigarCampanha }) {
  const [aba, setAba] = useState('quadro')
  const [peca, setPeca] = useState(null) // dados do pedido de peça
  const [camp, setCamp] = useState(null) // campanha sendo editada ({} = nova)
  const [addEm, setAddEm] = useState(null) // campanha que está recebendo um post
  const eu = sessao.id
  const souTrafego = ehTrafego(sessao)

  const comTrafego = conteudos.filter((c) => trafegoDe(c))
  const porEtapa = Object.fromEntries(ETAPAS_TRAFEGO.map((e) => [e.id, []]))
  for (const c of comTrafego) porEtapa[trafegoDe(c).status]?.push(c)
  const pecasDe = useMemo(() => {
    const m = {}
    for (const c of conteudos) {
      const k = trafegoDe(c)?.campanha
      if (k) (m[k] ||= []).push(c)
    }
    return m
  }, [conteudos])
  const livres = comTrafego.filter((c) => !trafegoDe(c).campanha)

  function novaPeca(extra = {}) {
    const k = campanhas.find((x) => x.id === extra.campanha)
    setPeca({ titulo: '', cliente: k?.cliente || '', formato: 'Feed', tarefa: 'Arte', objetivo: k?.objetivo || 'Vendas', canais: k?.canais?.length ? k.canais : ['Meta Ads'], prazo: '', perfil: '', briefing: '', link_drive: '', campanha: '', ...extra })
  }

  return (
    <div className="flex min-h-0 flex-col md:h-full">
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-6">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5" role="tablist" aria-label="Tráfego">
          {[['quadro', 'Quadro'], ['campanhas', `🎯 Campanhas${campanhas.length ? ` (${campanhas.length})` : ''}`]].map(([id, rot]) => (
            <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)} className={`rounded-md px-3 py-1.5 text-sm ${aba === id ? 'bg-ink-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {rot}
            </button>
          ))}
        </div>
        {souTrafego && (
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" onClick={() => novaPeca()} className="rounded-lg bg-turbo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-turbo-700">
              🎨 Pedir peça
            </button>
            <button type="button" onClick={() => setCamp({ status: 'planejando', canais: ['Meta Ads'], objetivo: 'Vendas' })} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              + Campanha
            </button>
          </div>
        )}
      </div>

      {aba === 'quadro' &&
        (!comTrafego.length ? (
          <div className="mx-4 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center sm:mx-6">
            <p className="text-base font-semibold text-slate-800">Nada no tráfego ainda</p>
            <p className="mt-1 text-sm text-slate-600">
              A social media manda posts agendados com <b>🚀 Mandar para tráfego</b>. Quem cuida do tráfego também pode pedir artes e vídeos em <b>🎨 Pedir peça</b>.
            </p>
          </div>
        ) : (
          <div className="scroll-x flex min-h-0 flex-1 gap-3 px-4 pb-6 max-md:flex-col sm:px-6 md:overflow-x-auto">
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
                      const k = campanhas.find((x) => x.id === t.campanha)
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
                            {t.perfil === eu ? 'Com você' : `Com ${primeiro(mapas.usuarios[t.perfil]) || '—'}`} · {(t.canais || []).join(', ')}
                            {k ? ` · 🎯 ${k.nome}` : ''}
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
        ))}

      {aba === 'campanhas' && (
        <div className="space-y-3 px-4 pb-6 sm:px-6">
          {!campanhas.length && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="text-base font-semibold text-slate-800">Nenhuma campanha ainda</p>
              <p className="mt-1 text-sm text-slate-600">
                {souTrafego ? <>Toque em <b>+ Campanha</b> para juntar as peças, a verba e as datas de cada ação.</> : 'Quem cuida do tráfego organiza as campanhas aqui.'}
              </p>
            </div>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {campanhas.map((k) => {
              const st = statusCampanha(k.status)
              const pecas = pecasDe[k.id] || []
              const hoje = hojeISO()
              const total = k.inicio && k.fim ? Math.max(1, diasEntre(k.inicio, k.fim)) : 0
              const passados = total ? Math.min(total, Math.max(0, diasEntre(k.inicio, hoje))) : 0
              const faltam = k.fim ? diasEntre(hoje, k.fim) : null
              const prontas = pecas.filter((c) => ['aprovado', 'no_ar', 'encerrado'].includes(trafegoDe(c).status)).length
              return (
                <article key={k.id} className="rounded-xl border border-slate-200 bg-white p-3" aria-label={`Campanha ${k.nome}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900">🎯 {k.nome}</h3>
                      <p className="text-xs text-slate-600">
                        {[mapas.clientes[k.cliente]?.empresa, k.objetivo, (k.canais || []).join(', '), k.verba != null && k.verba !== '' ? `Verba ${brl(k.verba)}` : '', k.verba_dia != null && k.verba_dia !== '' ? `${brl(k.verba_dia)}/dia` : ''].filter(Boolean).join(' · ') || 'Sem detalhes'}
                      </p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.classe}`}>{st.icone} {st.nome}</span>
                  </div>

                  {k.inicio && k.fim && (
                    <div className="mt-2">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                        <div className="h-full rounded-full bg-sky-500" style={{ width: `${(passados / total) * 100}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        📅 {dataCurta(k.inicio)} a {dataCurta(k.fim)}
                        {k.status !== 'encerrada' && faltam != null && (faltam > 0 ? ` · faltam ${faltam} dia${faltam > 1 ? 's' : ''}` : faltam === 0 ? ' · termina hoje' : ' · já passou do fim')}
                      </p>
                    </div>
                  )}
                  {k.notas && <p className="mt-2 whitespace-pre-line rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700">{k.notas}</p>}

                  <p className="mt-3 text-xs font-semibold text-slate-700">Peças: {pecas.length ? `${prontas} de ${pecas.length} prontas` : 'nenhuma ainda'}</p>
                  <ul className="mt-1 divide-y divide-slate-100">
                    {pecas.map((c) => {
                      const et = etapaTrafego(trafegoDe(c).status)
                      return (
                        <li key={c.id}>
                          <button type="button" onClick={() => onOpen(c)} className="flex w-full items-center justify-between gap-2 py-1.5 text-left text-sm hover:bg-slate-50">
                            <span className="min-w-0 truncate text-slate-800">{c.titulo}</span>
                            {et && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${et.classe}`}>{et.icone} {et.nome}</span>}
                          </button>
                        </li>
                      )
                    })}
                  </ul>

                  {souTrafego && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => novaPeca({ campanha: k.id })} className="rounded-lg bg-turbo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-turbo-700">
                        🎨 Pedir peça
                      </button>
                      {livres.length > 0 && (
                        <button type="button" onClick={() => setAddEm(k)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                          + Juntar post do tráfego
                        </button>
                      )}
                      <button type="button" onClick={() => setCamp(k)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                        Editar
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </div>
      )}

      <PecaModal dados={peca} onClose={() => setPeca(null)} clientes={clientes} usuarios={usuarios} campanhas={campanhas} onPedir={onPedirPeca} />
      <CampanhaModal dados={camp} onClose={() => setCamp(null)} clientes={clientes} onSalvar={onSalvarCampanha} onExcluir={onExcluirCampanha} />
      <Modal aberto={Boolean(addEm)} onClose={() => setAddEm(null)} titulo={`Juntar à campanha ${addEm?.nome || ''}`} largura="max-w-md">
        <p className="mb-2 text-sm text-slate-600">Posts do tráfego que ainda não estão em nenhuma campanha:</p>
        <ul className="divide-y divide-slate-100">
          {livres.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 truncate text-sm text-slate-800">
                {c.titulo} <span className="text-xs text-slate-500">· {mapas.clientes[c.cliente]?.empresa}</span>
              </span>
              <button
                type="button"
                onClick={async () => {
                  await onLigarCampanha(c, addEm.id)
                  setAddEm(null)
                }}
                className="shrink-0 rounded-lg bg-ink-900 px-3 py-1.5 text-sm font-semibold text-white"
              >
                Juntar
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  )
}

// Copia "dados" para o formulário sempre que a janela abre com dados novos
function useFormulario(dados, preparar = (d) => d) {
  const [f, setF] = useState(dados)
  const [chave, setChave] = useState(dados)
  if (dados !== chave) {
    setChave(dados)
    setF(dados && preparar(dados))
  }
  return [f || {}, setF]
}

function PecaModal({ dados, onClose, clientes, usuarios, campanhas, onPedir }) {
  const [v, setF] = useFormulario(dados)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setF({ ...v, [k]: e?.target ? e.target.value : e })

  async function enviar(e) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    try {
      await onPedir(v)
      onClose()
    } catch (err) {
      setErro(err?.message || 'Não deu para pedir agora.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal aberto={Boolean(dados)} onClose={onClose} titulo="🎨 Pedir peça para anúncio" largura="max-w-lg">
      {dados && (
        <form onSubmit={enviar} className="space-y-3 p-5">
          <p className="text-xs text-slate-600">
            A peça cai como requisição para quem vai fazer. Quando ela entregar, volta para você aprovar e vai direto para <b>Aprovado</b> no tráfego (não passa pelo Agendado).
          </p>
          <Campo label="O que precisa (título)">
            <input className={inputCls} autoFocus={focoAuto} required maxLength={200} placeholder="Ex.: Arte oferta de panetone" value={v.titulo || ''} onChange={set('titulo')} />
          </Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Cliente">
              <select className={inputCls} required value={v.cliente || ''} onChange={set('cliente')}>
                <option value="">Escolha…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
              </select>
            </Campo>
            <Campo label="Quem faz">
              <select className={inputCls} required value={v.perfil || ''} onChange={set('perfil')}>
                <option value="">Escolha…</option>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </Campo>
            <Campo label="Tipo de peça">
              <select className={inputCls} value={v.tarefa} onChange={set('tarefa')}>
                {['Arte', 'Vídeo', 'Carrossel', 'Story', 'Copy do anúncio'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
            <Campo label="Formato">
              <select className={inputCls} value={v.formato} onChange={set('formato')}>
                {FORMATOS.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
            <Campo label="Objetivo">
              <select className={inputCls} value={v.objetivo} onChange={set('objetivo')}>
                {OBJETIVOS_TRAFEGO.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
            <Campo label="Prazo de entrega">
              <input type="date" className={inputCls} required value={v.prazo || ''} onChange={set('prazo')} />
            </Campo>
          </div>
          <fieldset>
            <legend className="mb-1 text-xs font-medium text-slate-600">Onde vai rodar</legend>
            <Chips valor={v.canais || []} onChange={set('canais')} />
          </fieldset>
          {campanhas.length > 0 && (
            <Campo label="Campanha (opcional)">
              <select className={inputCls} value={v.campanha || ''} onChange={set('campanha')}>
                <option value="">Sem campanha</option>
                {campanhas.filter((k) => k.status !== 'encerrada' || k.id === v.campanha).map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
              </select>
            </Campo>
          )}
          <Campo label="Briefing (oferta, público, medidas, texto da arte)">
            <textarea rows={3} maxLength={5000} className={`${inputCls} py-1.5`} placeholder="Ex.: Panetone R$ 19,90 · 1080×1350 · público até 5 km da loja" value={v.briefing || ''} onChange={set('briefing')} />
          </Campo>
          <Campo label="Link de referência no Drive (opcional)">
            <input className={inputCls} placeholder="https://drive.google.com/…" value={v.link_drive || ''} onChange={set('link_drive')} />
          </Campo>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
            <button type="submit" disabled={enviando} className="rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-60">
              {enviando ? 'Enviando…' : '🎨 Enviar pedido'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

// sugestão de verba por dia: verba total ÷ dias da campanha (só como exemplo no campo)
function sugestaoDia(v) {
  const total = lerDinheiro(v.verba)
  if (!total || !v.inicio || !v.fim || v.fim < v.inicio) return ''
  const dias = diasEntre(v.inicio, v.fim) + 1
  return (total / dias).toFixed(2).replace('.', ',')
}

function CampanhaModal({ dados, onClose, clientes, onSalvar, onExcluir }) {
  const texto = (x) => (x == null || x === '' ? '' : String(x).replace('.', ','))
  const [v, setF] = useFormulario(dados, (d) => ({ ...d, verba: texto(d.verba), verba_dia: texto(d.verba_dia) }))
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setF({ ...v, [k]: e?.target ? e.target.value : e })
  const editando = Boolean(dados?.id)

  async function rodar(fn) {
    setEnviando(true)
    setErro('')
    try {
      await fn()
      onClose()
    } catch (err) {
      setErro(err?.message || 'Não deu certo. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal aberto={Boolean(dados)} onClose={onClose} titulo={editando ? 'Editar campanha' : '🎯 Nova campanha'} largura="max-w-lg">
      {dados && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const { nome, cliente, objetivo, canais, verba, verba_dia, inicio, fim, status, notas } = v
            rodar(() => onSalvar({ nome, cliente: cliente || '', objetivo: objetivo || '', canais: canais || [], verba, verba_dia: verba_dia ?? '', inicio: inicio || '', fim: fim || '', status: status || 'planejando', notas: notas || '' }, dados.id))
          }}
          className="space-y-3 p-5"
        >
          <Campo label="Nome da campanha">
            <input className={inputCls} autoFocus={focoAuto} required maxLength={120} placeholder="Ex.: Natal Mercado Padrão" value={v.nome || ''} onChange={set('nome')} />
          </Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Cliente">
              <select className={inputCls} value={v.cliente || ''} onChange={set('cliente')}>
                <option value="">Escolha…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
              </select>
            </Campo>
            <Campo label="Objetivo">
              <select className={inputCls} value={v.objetivo || ''} onChange={set('objetivo')}>
                <option value="">—</option>
                {OBJETIVOS_TRAFEGO.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Campo>
            <Campo label="Começa">
              <input type="date" className={inputCls} value={v.inicio || ''} onChange={set('inicio')} />
            </Campo>
            <Campo label="Termina">
              <input type="date" className={inputCls} value={v.fim || ''} onChange={set('fim')} />
            </Campo>
            <Campo label="Verba total (R$)">
              <input className={inputCls} inputMode="decimal" placeholder="Ex.: 300,00" value={v.verba ?? ''} onChange={set('verba')} />
            </Campo>
            <Campo label="Verba por dia (R$)">
              <input className={inputCls} inputMode="decimal" placeholder={sugestaoDia(v) ? `Ex.: ${sugestaoDia(v)}` : 'Ex.: 20,00'} value={v.verba_dia ?? ''} onChange={set('verba_dia')} />
            </Campo>
            <Campo label="Situação">
              <select className={inputCls} value={v.status || 'planejando'} onChange={set('status')}>
                {STATUS_CAMPANHA.map((s) => <option key={s.id} value={s.id}>{s.icone} {s.nome}</option>)}
              </select>
            </Campo>
          </div>
          <fieldset>
            <legend className="mb-1 text-xs font-medium text-slate-600">Onde vai rodar</legend>
            <Chips valor={v.canais || []} onChange={set('canais')} />
          </fieldset>
          <Campo label="Anotações (público, raio, horários…)">
            <textarea rows={3} maxLength={2000} className={`${inputCls} py-1.5`} value={v.notas || ''} onChange={set('notas')} />
          </Campo>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {editando ? (
              <button
                type="button"
                disabled={enviando}
                onClick={() => window.confirm('Excluir esta campanha? As peças continuam no tráfego.') && rodar(() => onExcluir(dados))}
                className="text-sm font-medium text-red-700 underline"
              >
                Excluir campanha
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
              <button type="submit" disabled={enviando} className="rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-60">
                {enviando ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  )
}
