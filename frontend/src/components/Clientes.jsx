import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { CORES_CLIENTE, SITUACOES, STATUS_CLIENTE, brl, dataCurta, hojeISO, linkInsta, linkWhats } from '../lib/constants'
import { renovacao } from '../lib/financas'
import { encerrado } from '../lib/trafego'
import { Avatar, Campo, Modal, clicavel, inputCls, focoAuto } from './ui'
import { Fab } from './Shell'

const vazio = () => ({
  empresa: '',
  cor: CORES_CLIENTE[0],
  status: 'Ativo',
  responsavel: '',
  segmento: '',
  cidade: '',
  contato_nome: '',
  whatsapp: '',
  email: '',
  instagram: '',
  servicos: '',
  inicio: '',
  link_drive: '',
  observacoes: '',
})

const corStatus = {
  Ativo: 'bg-emerald-100 text-emerald-700',
  Pausado: 'bg-amber-100 text-amber-700',
  Cancelado: 'bg-slate-200 text-slate-600',
}

function Atalho({ href, children, titulo }) {
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={titulo}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs max-md:min-h-11 max-md:px-3.5 font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900"
    >
      {children}
    </a>
  )
}

export function Clientes({ clientes, conteudos, usuarios, mapas, onAlterado, onVerConteudos, onPdf, verContratos, onIrFinanceiro }) {
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState('Ativo')
  const [modal, setModal] = useState(null) // null | {} | cliente
  const [contratos, setContratos] = useState([]) // só para quem tem acesso ao Financeiro

  useEffect(() => {
    if (!verContratos) return
    api.listFin('contratos').then(setContratos, () => setContratos([]))
  }, [verContratos])
  const contratosDe = (id) => contratos.filter((k) => k.cliente === id)

  const porCliente = useMemo(() => {
    const hoje = hojeISO()
    const out = {}
    for (const c of conteudos) {
      const o = (out[c.cliente] ||= { pendentes: 0, proximo: '' })
      if (encerrado(c)) continue
      o.pendentes++
      if (c.data_publicacao >= hoje && (!o.proximo || c.data_publicacao < o.proximo)) o.proximo = c.data_publicacao
    }
    return out
  }, [conteudos])

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return clientes.filter(
      (c) =>
        (!status || (c.status || 'Ativo') === status) &&
        (!b || [c.empresa, c.segmento, c.cidade, c.contato_nome].some((x) => x?.toLowerCase().includes(b))),
    )
  }, [clientes, busca, status])

  const contagem = (s) => clientes.filter((c) => (c.status || 'Ativo') === s).length

  return (
    <div className="pagina flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 px-4 pb-3 pt-3 sm:px-6 md:pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="hidden font-display text-2xl font-extrabold tracking-tight text-slate-900 md:block">Clientes</h2>
            <p className="text-sm text-slate-500">
              <b>{contagem('Ativo')}</b> ativos · <b>{contagem('Pausado')}</b> pausados
            </p>
          </div>
          <button onClick={() => setModal({})} className="hidden rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-700 md:block">
            + Novo cliente
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar cliente, cidade, segmento…"
            type="search"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-turbo-600 sm:w-56 sm:py-1.5 sm:text-sm"
          />
          <div className="flex w-full rounded-lg bg-white p-0.5 shadow-sm sm:w-auto">
            {[...STATUS_CLIENTE, ''].map((s) => (
              <button key={s || 'todos'} onClick={() => setStatus(s)} className={`flex-1 rounded-md px-3 py-2 text-sm sm:flex-none sm:py-1.5 ${status === s ? 'bg-ink-900 text-white' : 'text-slate-600'}`}>
                {s || 'Todos'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="pagina-lista min-h-0 flex-1 overflow-y-auto px-4 pb-28 sm:px-6 md:pb-6">
        {lista.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nenhum cliente aqui.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((c) => {
            const info = porCliente[c.id] || { pendentes: 0 }
            const resp = mapas.usuarios[c.responsavel]
            return (
              <div
                key={c.id}
                {...clicavel(() => setModal(c), { semPapel: true })}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-400 hover:shadow"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: c.cor || '#94a3b8' }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-semibold">{c.empresa}</h3>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${corStatus[c.status || 'Ativo']}`}>{c.status || 'Ativo'}</span>
                    </div>
                    <p className="truncate text-xs text-slate-500">{[c.segmento, c.cidade].filter(Boolean).join(' · ') || 'Sem segmento'}</p>
                    {c.servicos && <p className="mt-1 truncate text-xs text-slate-600">{c.servicos}</p>}
                    {contratosDe(c.id)
                      .filter((k) => k.situacao !== 'encerrado')
                      .map((k) => ({ k, ren: renovacao(k) }))
                      .filter(({ ren }) => ren && ren.n <= 60)
                      .slice(0, 1)
                      .map(({ k, ren }) => (
                        <span key={k.id} className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${ren.cls}`}>🔁 {ren.texto}</span>
                      ))}
                  </div>
                  {resp && <Avatar usuario={resp} />}
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onVerConteudos(c.id)
                    }}
                    className="hover:text-sky-700"
                  >
                    <b className="text-slate-700">{info.pendentes}</b> conteúdos em andamento
                    {info.proximo && <> · próximo {dataCurta(info.proximo)}</>}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Atalho href={linkWhats(c.whatsapp)} titulo={c.contato_nome}>WhatsApp</Atalho>
                  <Atalho href={linkInsta(c.instagram)}>Instagram</Atalho>
                  <Atalho href={c.link_drive} titulo="Pasta de mídias no Google Drive">📁 Drive</Atalho>
                  {onPdf && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onPdf(c.id)
                      }}
                      aria-label={`PDF para ${c.empresa}`}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                    >
                      📄 PDF
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <Fab rotulo="Novo cliente" onClick={() => setModal({})} />

      <ClienteModal
        aberto={modal !== null}
        cliente={modal?.id ? modal : null}
        usuarios={usuarios}
        total={clientes.length}
        contratos={modal?.id && verContratos ? contratosDe(modal.id) : null}
        onIrFinanceiro={onIrFinanceiro}
        onClose={() => setModal(null)}
        onSalvo={async (c, novo) => {
          await api.logAtividade({ acao: novo ? 'cadastrou o cliente' : 'editou o cliente', descricao: c.empresa, conteudo: null })
          setModal(null)
          onAlterado(novo ? 'Cliente cadastrado' : 'Cliente salvo')
        }}
      />
    </div>
  )
}

function ClienteModal({ aberto, cliente, usuarios, total, contratos, onIrFinanceiro, onClose, onSalvo }) {
  const [f, setF] = useState(vazio())
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setErro('')
    setF(cliente ? { ...vazio(), ...cliente } : { ...vazio(), cor: CORES_CLIENTE[total % CORES_CLIENTE.length] })
  }, [aberto, cliente?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- só ao abrir: alguém cadastrar outro cliente não pode apagar o que está sendo digitado

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function salvar(e) {
    e.preventDefault()
    if (!f.empresa.trim()) return setErro('Informe o nome do cliente.')
    setSalvando(true)
    setErro('')
    try {
      const dados = Object.fromEntries(Object.keys(vazio()).map((k) => [k, typeof f[k] === 'string' ? f[k].trim() : f[k]]))
      const salvo = await api.saveCliente(dados, cliente?.id)
      await onSalvo(salvo, !cliente)
    } catch (err) {
      setErro(err.message)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal aberto={aberto} onClose={onClose} titulo={cliente ? cliente.empresa : 'Novo cliente'}>
      <form onSubmit={salvar} className="grid gap-4 p-5 sm:grid-cols-2">
        <Campo label="Nome do cliente / empresa *" className="sm:col-span-2">
          <input className={inputCls} value={f.empresa} onChange={set('empresa')} placeholder="Ex.: Mercado Padrão" autoFocus={focoAuto && (!cliente)} />
        </Campo>
        <Campo label="Status">
          <select className={inputCls} value={f.status} onChange={set('status')}>
            {STATUS_CLIENTE.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Campo>
        <Campo label="Responsável na Turbine">
          <select className={inputCls} value={f.responsavel} onChange={set('responsavel')}>
            <option value="">Ninguém</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </Campo>
        <Campo label="Segmento">
          <input className={inputCls} value={f.segmento} onChange={set('segmento')} placeholder="Supermercado, farmácia, moda…" />
        </Campo>
        <Campo label="Cidade">
          <input className={inputCls} value={f.cidade} onChange={set('cidade')} />
        </Campo>
        <Campo label="Serviços contratados" className="sm:col-span-2">
          <input className={inputCls} value={f.servicos} onChange={set('servicos')} placeholder="Ex.: Social media + Tráfego + Encartes" />
        </Campo>

        <p className="-mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 sm:col-span-2">Contato</p>
        <Campo label="Nome do contato">
          <input className={inputCls} value={f.contato_nome} onChange={set('contato_nome')} />
        </Campo>
        <Campo label="WhatsApp">
          <input className={inputCls} value={f.whatsapp} onChange={set('whatsapp')} placeholder="(84) 99999-0000" inputMode="tel" />
        </Campo>
        <Campo label="E-mail">
          <input className={inputCls} value={f.email} onChange={set('email')} type="email" />
        </Campo>
        <Campo label="Instagram">
          <input className={inputCls} value={f.instagram} onChange={set('instagram')} placeholder="@perfil" />
        </Campo>

        <p className="-mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 sm:col-span-2">Arquivos e contrato</p>
        <Campo label="Pasta de mídias no Google Drive" className="sm:col-span-2">
          <input className={inputCls} value={f.link_drive} onChange={set('link_drive')} placeholder="https://drive.google.com/drive/folders/…" type="url" />
        </Campo>
        <Campo label="Cliente desde">
          <input className={inputCls} value={f.inicio} onChange={set('inicio')} type="date" />
        </Campo>
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600">Cor no calendário</span>
          <div className="flex flex-wrap gap-1.5">
            {CORES_CLIENTE.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setF((x) => ({ ...x, cor: c }))}
                className={`h-8 w-8 rounded-lg ${f.cor === c ? 'ring-2 ring-ink-900 ring-offset-2' : ''}`}
                style={{ background: c }}
                aria-label={`Cor ${c}`}
              />
            ))}
          </div>
        </div>
        <Campo label="Observações (tom de voz, restrições, acessos combinados…)" className="sm:col-span-2">
          <textarea className={`${inputCls} min-h-24`} value={f.observacoes} onChange={set('observacoes')} />
        </Campo>

        {contratos && (
          <div className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">📄 Contratos</span>
              <button type="button" onClick={onIrFinanceiro} className="text-xs text-sky-700 underline">
                {contratos.length ? 'editar no Financeiro' : 'cadastrar no Financeiro'}
              </button>
            </div>
            {contratos.length === 0 && <p className="text-xs text-slate-500">Nenhum contrato cadastrado para este cliente.</p>}
            <div className="space-y-2">
              {contratos.map((k) => {
                const ren = k.situacao !== 'encerrado' && renovacao(k)
                const sit = SITUACOES.find((x) => x.id === k.situacao)
                return (
                  <div key={k.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{k.servico || 'Contrato'}</span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(k.valor)}/mês</span>
                    </div>
                    <p className="mt-1 text-slate-500">
                      Paga todo dia {k.dia}
                      {k.inicio && ` · início ${dataCurta(k.inicio)}`}
                      {k.renovacao && ` · renovação ${dataCurta(k.renovacao)}`}
                      {k.reajuste && ` · reajuste: ${k.reajuste}`}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {sit && k.situacao !== 'ativo' && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sit.cls}`}>{sit.nome}</span>}
                      {ren && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ren.cls}`}>🔁 {ren.texto}</span>}
                    </div>
                    {(k.itens || []).length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-slate-600">
                        {k.itens.map((i, n) => (
                          <li key={n} className="flex justify-between gap-2">
                            <span className="truncate">{i.qtd > 1 && `${i.qtd}× `}{i.nome}</span>
                            <span className="shrink-0 tabular-nums">{brl(i.qtd * i.valor)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {k.obs && <p className="mt-1 whitespace-pre-line text-slate-600">{k.obs}</p>}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {erro && <p className="text-sm text-red-600 sm:col-span-2">{erro}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button>
          <button disabled={salvando} className="rounded-lg bg-turbo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-turbo-700 disabled:opacity-50">
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
