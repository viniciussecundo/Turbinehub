// "🔁 Fluxo de produção" na ficha do conteúdo: etapas em ordem, cada uma com uma pessoa.
// Quem termina entrega e o bastão passa para a próxima etapa; no fim, quem posta revisa e agenda.
import { useState } from 'react'
import { dataCurta } from '../lib/constants'
import { dataHora, diasUteisAntes, fimDeSemana, haQuanto, urgenciaData, ESTILO_URGENCIA } from '../lib/prazo'
import { MODELOS_FLUXO, distribuirPrazos, grupos, indicesNaVez, podePedirAjuste, prazoRevisao } from '../lib/fluxo'
import { inputCls, focoAuto } from './ui'
import { trafegoDe } from '../lib/trafego'

const novoIdLocal = () => Math.random().toString(36).slice(2, 12)
const primeiro = (u) => u?.nome?.split(' ')[0] || ''

export function FluxoEtapas({ form, setForm, conteudo, usuarios, mapas, sessao, onEntregar, onDevolver, onAprovar, onAceitar, onAprovarPeca, aoGravar = () => {} }) {
  const tPeca = trafegoDe(conteudo)?.anuncio ? trafegoDe(conteudo) : null // 🎨 peça pedida pelo tráfego
  const etapas = form.envolvidos
  const eu = sessao.id
  const [acao, setAcao] = useState(null) // { id, tipo: 'entregar' | 'ajuste', texto }
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  const setEtapas = (fn) => setForm((f) => ({ ...f, envolvidos: fn(f.envolvidos) }))
  const mudar = (i, mud) => setEtapas((l) => l.map((e, j) => (j === i ? { ...e, ...mud } : e)))
  const mover = (i, d) =>
    setEtapas((l) => {
      const n = [...l]
      ;[n[i], n[i + d]] = [n[i + d], n[i]]
      return n
    })
  const salvaNoServidor = (e) => Boolean(conteudo?.id && (conteudo.envolvidos || []).some((x) => (x.id || '') === (e.id || '') && x.perfil === e.perfil))
  const vez = indicesNaVez({ envolvidos: etapas })
  const pronto = etapas.length > 0 && vez.length === 0
  const gs = grupos(etapas)
  const grupoDe = (i) => gs.find((g) => g.includes(i)) || [i]
  const [aprovando, setAprovando] = useState(null) // data escolhida ao aprovar
  const quemPosta = mapas.usuarios[form.responsavel]
  const modelo = MODELOS_FLUXO[form.formato] || MODELOS_FLUXO.Outro

  function usarModelo() {
    const lista = modelo.map((tarefa, k) => ({ id: novoIdLocal(), perfil: k === 0 ? eu : '', tarefa, feito: false, entrega: '' }))
    setForm((f) => ({ ...f, envolvidos: distribuirPrazos(lista, f.data_publicacao) }))
  }

  // para quem vai o bastão depois da etapa i (etapas que correm juntas esperam todas terminarem)
  const destinoDepois = (i) => {
    const g = grupoDe(i)
    const juntos = g.filter((k) => k !== i && !etapas[k].feito && etapas[k].perfil)
    const seguinte = gs.slice(gs.indexOf(g) + 1).map((x) => x.filter((k) => !etapas[k].feito && etapas[k].perfil)).find((x) => x.length) || []
    const nomes = [...new Set(seguinte.map((k) => primeiro(mapas.usuarios[etapas[k].perfil])))].join(' + ')
    const destino = seguinte.length ? { nome: nomes, tarefa: seguinte.map((k) => etapas[k].tarefa).filter(Boolean).join(' / ') } : { nome: quemPosta ? primeiro(quemPosta) : 'quem posta', tarefa: 'aprovar e agendar' }
    return { ...destino, esperando: [...new Set(juntos.map((k) => primeiro(mapas.usuarios[etapas[k].perfil])))].join(' e ') }
  }

  async function confirmar(e) {
    setEnviando(true)
    setErro('')
    try {
      if (acao.tipo === 'entregar') {
        const r = await onEntregar(conteudo, e, acao.texto.trim())
        const salvo = r?.conteudo
        aoGravar(salvo)
        const doServidor = e.id ? salvo?.envolvidos?.find((x) => x.id === e.id) : null
        if (doServidor) setEtapas((l) => l.map((x) => (x.id === e.id ? { ...x, ...doServidor } : x)))
        else if (salvo?.envolvidos) setEtapas(() => salvo.envolvidos.map((x) => ({ ...x })))
        if (salvo?.status) setForm((f) => ({ ...f, status: salvo.status }))
      } else {
        if (!acao.texto.trim()) throw new Error('Escreva o que precisa ajustar.')
        const salvo = await onDevolver(conteudo, e, acao.texto.trim())
        aoGravar(salvo)
        const doServidor = e.id ? salvo?.envolvidos?.find((x) => x.id === e.id) : null
        if (doServidor) setEtapas((l) => l.map((x) => (x.id === e.id ? { ...x, ...doServidor } : x)))
        else if (salvo?.envolvidos) setEtapas(() => salvo.envolvidos.map((x) => ({ ...x })))
        if (salvo?.status) setForm((f) => ({ ...f, status: salvo.status }))
      }
      setAcao(null)
    } catch (err) {
      setErro(err?.message || 'Não deu certo. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-800">🔁 Fluxo de produção</p>
          <p className="text-xs text-slate-600">Etapas em ordem. Cada pessoa <b>aceita</b>, faz a sua parte, sobe o arquivo e clica em <b>Entregar</b>: o bastão passa para a próxima. No fim, quem posta <b>aprova</b> (ou pede ajuste) e agenda.</p>
        </div>
        {etapas.length > 0 && (
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
            ✓ {etapas.filter((e) => e.feito).length}/{etapas.length} entregues
          </span>
        )}
      </div>

      {etapas.length === 0 && (
        <button
          type="button"
          onClick={usarModelo}
          className="w-full rounded-lg border border-sky-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:border-sky-400"
        >
          <span className="font-semibold text-sky-700">⚡ Usar etapas de {form.formato}:</span> {modelo.join(' → ')}
          <span className="block text-xs text-slate-500">Você fica na 1ª etapa; escolha quem faz as outras.</span>
        </button>
      )}

      <ol className="space-y-2">
        {etapas.map((e, i) => {
          const situacao = e.feito ? 'entregue' : vez.includes(i) ? 'vez' : 'fila'
          const ativa = salvaNoServidor(e)
          // a própria pessoa entrega a sua; quem posta (ou CEO) pode entregar por alguém quando é a vez dela
          const minha = e.perfil === eu
          const posso = minha || (situacao === 'vez' && (form.responsavel === eu || sessao.ceo))
          const urg = !e.feito && urgenciaData(e.entrega)
          const destino = destinoDepois(i)
          const aberto = Boolean(acao) && acao.chave === (e.id || `i${i}`)
          return (
            <li
              key={e.id || i}
              className={`rounded-lg border bg-white p-2 ${situacao === 'vez' ? 'border-sky-400 ring-1 ring-sky-200' : situacao === 'entregue' ? 'border-emerald-200' : 'border-slate-200'}`}
            >
              <div className="flex items-start gap-2">
                <span
                  className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    situacao === 'entregue' ? 'bg-emerald-600 text-white' : situacao === 'vez' ? 'bg-sky-700 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                  aria-hidden
                >
                  {situacao === 'entregue' ? '✓' : i + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-700">Etapa {i + 1}</span>
                    {e.paralelo && i > 0 && <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-medium text-indigo-800">⇉ junto com a {i}</span>}
                    {situacao === 'entregue' && (
                      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                        ✅ Entregue{e.entregue ? ` ${dataHora(e.entregue)}` : ''}
                      </span>
                    )}
                    {situacao === 'vez' && <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-800">▶ Na vez{e.perfil === eu ? ' (sua!)' : ''}</span>}
                    {situacao === 'fila' && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">⏳ Na fila</span>}
                    {urg && <span className={`rounded-md px-1.5 py-0.5 font-medium ${ESTILO_URGENCIA[urg.nivel].selo}`}>{urg.rotulo}</span>}
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                    <select aria-label={`Pessoa da etapa ${i + 1}`} className={`${inputCls} py-1.5`} value={e.perfil} onChange={(ev) => mudar(i, { perfil: ev.target.value })}>
                      <option value="">Escolha a pessoa…</option>
                      {e.perfil && !usuarios.some((u) => u.id === e.perfil) && <option value={e.perfil}>Saiu da equipe</option>}
                      {usuarios.map((u) => (
                        <option key={u.id} value={u.id}>{u.nome}</option>
                      ))}
                    </select>
                    <input
                      aria-label={`O que fazer na etapa ${i + 1}`}
                      className={`${inputCls} py-1.5`}
                      value={e.tarefa}
                      maxLength={500}
                      onChange={(ev) => mudar(i, { tarefa: ev.target.value })}
                      placeholder="O que fazer? Ex.: roteiro, gravação, arte"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="flex items-center gap-1.5 font-medium text-slate-600">
                      📦 Entregar até
                      <input
                        type="date"
                        value={e.entrega || ''}
                        onChange={(ev) => mudar(i, { entrega: ev.target.value })}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </label>
                    {i > 0 && (
                      <label className="flex items-center gap-1 text-slate-600" title="As duas etapas começam juntas; o bastão só segue quando todas terminarem">
                        <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={Boolean(e.paralelo)} onChange={(ev) => mudar(i, { paralelo: ev.target.checked })} />
                        Ao mesmo tempo que a anterior
                      </label>
                    )}
                    {fimDeSemana(e.entrega) && <span className="font-medium text-amber-700">⚠️ Cai no fim de semana</span>}
                    {e.entrega && form.data_publicacao && e.entrega > form.data_publicacao && <span className="font-medium text-red-600">⚠️ Depois da publicação</span>}
                    {ativa && e.perfil && !e.feito && (e.aceito ? (
                      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700" title={`Aceitou em ${dataHora(e.aceito)}`}>
                        ✅ Aceitou ({haQuanto(e.aceito)})
                      </span>
                    ) : (
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-medium text-amber-700">⏳ Ainda não aceitou</span>
                    ))}
                    {ativa && !e.aceito && !e.feito && e.perfil === eu && onAceitar && (
                      <button
                        type="button"
                        onClick={async () => {
                          const salvo = await onAceitar(conteudo)
                          const aceito = salvo?.envolvidos?.find((x) => x.perfil === eu)?.aceito
                          if (aceito) setEtapas((l) => l.map((x) => (x.perfil === eu ? { ...x, aceito: x.aceito || aceito } : x)))
                        }}
                        className="rounded-md bg-emerald-600 px-2 py-1 font-semibold text-white hover:bg-emerald-700"
                      >
                        ✅ Aceitar agora
                      </button>
                    )}
                  </div>

                  {e.ajuste && !e.feito && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-800">↩️ <b>Ajuste pedido:</b> {e.ajuste}</p>
                  )}
                  {e.feito && e.nota && <p className="rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700">💬 <b>Recado da entrega:</b> {e.nota}</p>}

                  {/* Ações do fluxo (só depois de salvo) */}
                  {ativa && !aberto && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {!e.feito && posso && (
                        <button
                          type="button"
                          onClick={() => setAcao({ chave: e.id || `i${i}`, tipo: 'entregar', texto: '' })}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${situacao === 'vez' ? 'bg-turbo-600 text-white hover:bg-turbo-700' : 'border border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                        >
                          📤 {minha ? 'Entregar' : `Entregar por ${primeiro(mapas.usuarios[e.perfil])}`}
                          {destino.esperando ? ` (falta ${destino.esperando})` : ` e passar para ${destino.nome}`}
                        </button>
                      )}
                      {e.feito && podePedirAjuste(conteudo, sessao, form.status) && (
                        <button
                          type="button"
                          onClick={() => setAcao({ chave: e.id || `i${i}`, tipo: 'ajuste', texto: '' })}
                          className="rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                        >
                          ↩️ Pedir ajuste
                        </button>
                      )}
                    </div>
                  )}
                  {!ativa && conteudo?.id && e.perfil && <p className="text-xs text-slate-500">Salve para ativar esta etapa.</p>}

                  {aberto && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <label className="block text-xs font-medium text-slate-700">
                        {acao.tipo === 'entregar'
                          ? `Recado para ${destino.nome} (${destino.tarefa || 'próxima etapa'}) — opcional`
                          : `O que ${primeiro(mapas.usuarios[e.perfil]) || 'a pessoa'} precisa ajustar?`}
                        <textarea
                          rows={2}
                          autoFocus={focoAuto}
                          maxLength={500}
                          value={acao.texto}
                          onChange={(ev) => setAcao((a) => ({ ...a, texto: ev.target.value }))}
                          className={`${inputCls} mt-1 py-1.5`}
                          placeholder={acao.tipo === 'entregar' ? 'Ex.: arquivos no Drive, falta só a trilha' : 'Ex.: trocar o preço do tomate para R$ 4,99'}
                        />
                      </label>
                      {acao.tipo === 'entregar' && <p className="text-xs text-slate-500">Anexe o arquivo nas caixas de “Arquivos” abaixo (ou cole o link do Drive) e salve.</p>}
                      {erro && <p className="text-xs text-red-600">{erro}</p>}
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setAcao(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200">Cancelar</button>
                        <button
                          type="button"
                          disabled={enviando}
                          onClick={() => confirmar(e)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60 ${acao.tipo === 'entregar' ? 'bg-turbo-600 hover:bg-turbo-700' : 'bg-amber-700 hover:bg-amber-800'}`}
                        >
                          {enviando ? 'Enviando…' : acao.tipo === 'entregar' ? '📤 Confirmar entrega' : '↩️ Devolver para ajuste'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-center">
                  <button type="button" disabled={i === 0} onClick={() => mover(i, -1)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-30" aria-label={`Subir etapa ${i + 1}`}>↑</button>
                  <button type="button" disabled={i === etapas.length - 1} onClick={() => mover(i, 1)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-30" aria-label={`Descer etapa ${i + 1}`}>↓</button>
                  <button type="button" onClick={() => setEtapas((l) => l.filter((_, j) => j !== i))} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-red-600" aria-label={`Tirar etapa ${i + 1}`}>✕</button>
                </div>
              </div>
            </li>
          )
        })}

        {/* 🎨 Peça pedida pelo tráfego: no fim, quem pediu aprova e ela vai direto para o tráfego */}
        {etapas.length > 0 && tPeca && (
          <li className={`flex items-start gap-2 rounded-lg border bg-white p-2 ${pronto && tPeca.status === 'producao' ? 'border-sky-400 ring-1 ring-sky-200' : 'border-dashed border-slate-300'}`}>
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm" aria-hidden>🎨</span>
            <div className="min-w-0 flex-1 text-xs">
              <p className="text-sm font-semibold text-slate-800">Aprovação da peça (tráfego)</p>
              <p className="text-slate-600"><b>{quemPosta?.nome || 'Quem pediu'}</b> aprova e a peça vai para o tráfego (sem Agendado/Postado)</p>
              {tPeca.status !== 'producao' ? (
                <p className="mt-0.5 font-medium text-emerald-700">✅ Peça aprovada — já está no tráfego</p>
              ) : pronto ? (
                <p className="mt-0.5 font-semibold text-sky-800">▶ Tudo entregue: {quemPosta ? primeiro(quemPosta) : 'o tráfego'} analisa e aprova{form.responsavel === eu ? ' (sua vez!)' : ''}</p>
              ) : (
                <p className="mt-0.5 text-slate-500">⏳ Começa quando todas as etapas forem entregues.</p>
              )}
              {pronto && tPeca.status === 'producao' && (tPeca.perfil === eu || sessao.ceo) && conteudo?.id && onAprovarPeca && (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={async () => {
                      setEnviando(true)
                      setErro('')
                      try {
                        await onAprovarPeca(conteudo)
                      } catch (err) {
                        setErro(err?.message || 'Não deu para aprovar agora.')
                      } finally {
                        setEnviando(false)
                      }
                    }}
                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {enviando ? 'Aprovando…' : '✅ Aprovar peça'}
                  </button>
                  <span className="self-center text-slate-500">ou use “↩️ Pedir ajuste” na etapa que precisa mudar</span>
                  {erro && <p className="w-full text-red-600">{erro}</p>}
                </div>
              )}
            </div>
          </li>
        )}
        {/* Fim do fluxo: quem posta revisa e agenda */}
        {etapas.length > 0 && !tPeca && (
          <li className={`flex items-start gap-2 rounded-lg border bg-white p-2 ${pronto && !['agendado', 'postado'].includes(form.status) ? 'border-sky-400 ring-1 ring-sky-200' : 'border-dashed border-slate-300'}`}>
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm" aria-hidden>🔍</span>
            <div className="min-w-0 flex-1 text-xs">
              <p className="text-sm font-semibold text-slate-800">Aprovação, agendamento e postagem</p>
              <p className="text-slate-600">
                {quemPosta ? <b>{quemPosta.nome}</b> : <span className="font-medium text-amber-700">Escolha “Quem posta” lá em cima</span>}
                {form.data_publicacao && <> · aprovar até {dataCurta(prazoRevisao(form))} · publica {dataCurta(form.data_publicacao)}</>}
              </p>
              {['agendado', 'postado'].includes(form.status) ? (
                <p className="mt-0.5 font-medium text-emerald-700">✅ {form.status === 'postado' ? 'Postado' : 'Aprovado e agendado'}</p>
              ) : pronto ? (
                <p className="mt-0.5 font-semibold text-sky-800">▶ Tudo entregue: {quemPosta ? primeiro(quemPosta) : 'quem posta'} analisa e aprova{form.responsavel === eu ? ' (sua vez!)' : ''}</p>
              ) : (
                <p className="mt-0.5 text-slate-500">⏳ Começa quando todas as etapas forem entregues.</p>
              )}
              {pronto && (form.responsavel === eu || sessao.ceo) && conteudo?.id && !['agendado', 'postado'].includes(form.status) && onAprovar && (
                aprovando === null ? (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setAprovando(form.data_publicacao || '')} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800">
                      ✅ Aprovar e agendar
                    </button>
                    <span className="self-center text-slate-500">ou use “↩️ Pedir ajuste” na etapa que precisa mudar</span>
                  </div>
                ) : (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <label className="flex items-center gap-1.5 font-medium text-slate-700">
                      📅 Publicar em
                      <input type="date" value={aprovando} onChange={(ev) => setAprovando(ev.target.value)} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs" />
                    </label>
                    <button type="button" onClick={() => setAprovando(null)} className="rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-200">Cancelar</button>
                    <button
                      type="button"
                      disabled={enviando}
                      onClick={async () => {
                        setEnviando(true)
                        setErro('')
                        try {
                          const salvo = await onAprovar(conteudo, aprovando)
                          aoGravar(salvo)
                          setForm((f) => ({ ...f, status: salvo?.status || 'agendado', data_publicacao: salvo?.data_publicacao ?? f.data_publicacao }))
                          setAprovando(null)
                        } catch (err) {
                          setErro(err?.message || 'Não deu para aprovar agora.')
                        } finally {
                          setEnviando(false)
                        }
                      }}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {enviando ? 'Aprovando…' : '✅ Confirmar aprovação'}
                    </button>
                    {erro && <p className="w-full text-red-600">{erro}</p>}
                  </div>
                )
              )}
            </div>
          </li>
        )}
      </ol>

      <div className="flex flex-wrap gap-2">
        {etapas.length < 12 && (
          <button
            type="button"
            onClick={() => setEtapas((l) => [...l, { id: novoIdLocal(), perfil: '', tarefa: '', feito: false, entrega: form.data_publicacao ? diasUteisAntes(form.data_publicacao, 2) : '' }])}
            className="flex-1 rounded-lg border border-dashed border-slate-300 bg-white py-2 text-sm font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900"
          >
            + Adicionar etapa
          </button>
        )}
        {form.data_publicacao && etapas.some((e) => !e.feito) && (
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, envolvidos: distribuirPrazos(f.envolvidos, f.data_publicacao) }))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-sky-700 hover:bg-sky-50"
            title="A última etapa entrega 2 dias úteis antes da publicação; cada etapa anterior, 1 dia útil antes da seguinte"
          >
            📅 Distribuir prazos
          </button>
        )}
      </div>
    </div>
  )
}
