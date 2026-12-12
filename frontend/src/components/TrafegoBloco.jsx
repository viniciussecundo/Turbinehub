// Bloco "🚀 Tráfego" da ficha do post: a social media manda (a partir de Agendado), quem tem a tag Tráfego pago
// aprova, pede ajuste, coloca no ar e encerra. Ideia: estados do Gerenciador de Anúncios da Meta + aprovação do mLabs.
import { useEffect, useState } from 'react'
import { brl, dataCurta } from '../lib/constants'
import { haQuanto } from '../lib/prazo'
import { CANAIS_TRAFEGO, cuidaDoTrafego, ehTrafego, etapaTrafego, podeMandarTrafego, prontoParaTrafego, trafegoDe } from '../lib/trafego'
import { focoAuto, inputCls } from './ui'

const primeiro = (u) => u?.nome?.split(' ')[0] || ''
const botao = 'rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-60'

export function TrafegoBloco({ conteudo, sessao, usuarios, mapas, campanhas = [], onMandar, onTirar, onAcao }) {
  const [c, setC] = useState(conteudo)
  useEffect(() => setC(conteudo), [conteudo])
  const [modo, setModo] = useState(null) // 'pedido' | 'ajuste' | 'no_ar'
  const [f, setF] = useState({})
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  if (!c?.id) return null

  const t = trafegoDe(c)
  const etapa = t && etapaTrafego(t.status)
  const peca = Boolean(t?.anuncio) // 🎨 pedida pelo tráfego: não tem "mandar/tirar" nem ajuste por aqui (é pelo fluxo)
  const manda = podeMandarTrafego(c, sessao) && !peca
  const campanha = t && campanhas.find((k) => k.id === t.campanha)
  const cuida = cuidaDoTrafego(c, sessao)
  const opcoesPessoa = usuarios.filter(ehTrafego)
  const pessoa = t && mapas.usuarios[t.perfil]

  function abrir(m) {
    setErro('')
    if (m === 'pedido') {
      const so = usuarios.filter((u) => u.tags?.includes('trafego'))
      setF({
        perfil: t?.perfil || (so.length === 1 ? so[0].id : ''),
        canais: t?.canais?.length ? t.canais : ['Meta Ads'],
        verba: t?.verba === '' || t?.verba == null ? '' : String(t.verba).replace('.', ','),
        recado: t?.recado || '',
      })
    } else setF({ motivo: '', link: '', inicio: c.data_publicacao || '', fim: '' })
    setModo(m)
  }

  async function rodar(fn) {
    setEnviando(true)
    setErro('')
    try {
      const novo = await fn()
      if (novo?.id) setC(novo)
      setModo(null)
    } catch (err) {
      setErro(err?.message || 'Não deu certo. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const canal = (x) => setF((v) => ({ ...v, canais: v.canais.includes(x) ? v.canais.filter((k) => k !== x) : [...v.canais, x] }))

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 sm:col-span-2" aria-label="Tráfego">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">🚀 Tráfego</p>
          <p className="text-xs text-slate-600">
            {peca ? 'Peça pedida pelo tráfego para anúncio: quando for entregue e aprovada, vai direto para o tráfego.' : 'Opcional. A social media decide se o post vira anúncio; quem cuida do tráfego aprova e coloca no ar.'}
          </p>
        </div>
        {etapa && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${etapa.classe}`}>{etapa.icone} {etapa.selo}</span>}
      </div>

      {!t && modo !== 'pedido' && (
        manda ? (
          prontoParaTrafego(c) ? (
            <button type="button" onClick={() => abrir('pedido')} className={`${botao} bg-turbo-600 text-white hover:bg-turbo-700`}>
              🚀 Mandar para tráfego
            </button>
          ) : (
            <p className="text-xs text-slate-500">Fica disponível depois de <b>✅ Aprovar e agendar</b>.</p>
          )
        ) : (
          <p className="text-xs text-slate-500">Este post não foi para o tráfego.</p>
        )
      )}

      {t && modo !== 'pedido' && (
        <div className="space-y-1.5 text-sm">
          <p className="text-slate-700">
            Com <b>{primeiro(pessoa) || 'alguém que saiu da equipe'}</b> · pedido por {primeiro(mapas.usuarios[t.pedido_por]) || '—'} {t.pedido_em ? haQuanto(t.pedido_em) : ''}
          </p>
          <p className="flex flex-wrap gap-1">
            {(t.canais || []).map((x) => (
              <span key={x} className="rounded-full border border-slate-300 px-2 py-0.5 text-xs text-slate-700">{x}</span>
            ))}
            {t.verba !== '' && t.verba != null && <span className="rounded-full border border-slate-300 px-2 py-0.5 text-xs text-slate-700">Verba {brl(t.verba)}</span>}
          </p>
          {t.objetivo && <p className="text-xs text-slate-700">Objetivo: <b>{t.objetivo}</b></p>}
          {ehTrafego(sessao) ? (
            <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
              🎯 Campanha
              <select
                className="min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
                value={t.campanha || ''}
                disabled={enviando}
                onChange={(e) => rodar(() => onAcao(c, 'campanha', { campanha: e.target.value }))}
              >
                <option value="">Sem campanha</option>
                {campanhas.filter((k) => k.status !== 'encerrada' || k.id === t.campanha).map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
              </select>
            </label>
          ) : (
            campanha && <p className="text-xs text-slate-700">🎯 Campanha: <b>{campanha.nome}</b></p>
          )}
          {t.recado && <p className="rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700">💬 {t.recado}</p>}
          {t.status === 'ajuste' && (
            <p className="rounded-md bg-red-50 px-2 py-1 text-sm text-red-700">↩️ {primeiro(pessoa) || 'O tráfego'} pediu ajuste: <b>{t.ajuste}</b></p>
          )}
          {(t.status === 'no_ar' || t.status === 'encerrado') && (t.inicio || t.link) && (
            <p className="text-xs text-slate-600">
              {t.inicio && <>📅 {dataCurta(t.inicio)}{t.fim ? ` a ${dataCurta(t.fim)}` : ''} </>}
              {t.link && (
                <a href={t.link} target="_blank" rel="noreferrer" className="font-medium text-sky-700 underline">
                  Abrir campanha ↗
                </a>
              )}
            </p>
          )}
        </div>
      )}

      {/* Ações de quem cuida do tráfego */}
      {t && cuida && !modo && (
        <div className="flex flex-wrap gap-2">
          {t.status === 'aguardando' && (
            <button type="button" disabled={enviando} onClick={() => rodar(() => onAcao(c, 'aprovar'))} className={`${botao} bg-emerald-700 text-white hover:bg-emerald-800`}>
              ✅ Aprovar para tráfego
            </button>
          )}
          {t.status === 'aprovado' && (
            <button type="button" onClick={() => abrir('no_ar')} className={`${botao} bg-emerald-700 text-white hover:bg-emerald-800`}>
              🟢 Anúncio no ar
            </button>
          )}
          {['aguardando', 'aprovado'].includes(t.status) && !peca && (
            <button type="button" onClick={() => abrir('ajuste')} className={`${botao} border border-slate-300 text-slate-700 hover:bg-slate-50`}>
              ↩️ Pedir ajuste
            </button>
          )}
          {['aprovado', 'no_ar'].includes(t.status) && (
            <button type="button" disabled={enviando} onClick={() => rodar(() => onAcao(c, 'encerrar'))} className={`${botao} border border-slate-300 text-slate-700 hover:bg-slate-50`}>
              ⏹ Encerrar
            </button>
          )}
        </div>
      )}

      {/* Ações da social media */}
      {t && manda && !modo && t.status !== 'no_ar' && (
        <div className="flex flex-wrap gap-3 text-sm">
          {['aguardando', 'ajuste'].includes(t.status) && (
            <button type="button" onClick={() => abrir('pedido')} className={t.status === 'ajuste' ? `${botao} bg-turbo-600 text-white hover:bg-turbo-700` : 'font-medium text-sky-700 underline'}>
              {t.status === 'ajuste' ? '🚀 Ajustei: reenviar para tráfego' : 'Editar pedido'}
            </button>
          )}
          <button type="button" disabled={enviando} onClick={() => rodar(() => onTirar(c))} className="font-medium text-red-700 underline">
            Tirar do tráfego
          </button>
        </div>
      )}

      {modo === 'pedido' && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
          <label className="block text-xs font-medium text-slate-700">
            Para quem
            <select className={`${inputCls} mt-1`} value={f.perfil} onChange={(e) => setF({ ...f, perfil: e.target.value })}>
              <option value="">Escolha…</option>
              {opcoesPessoa.map((u) => (
                <option key={u.id} value={u.id}>{u.nome}{u.tags?.includes('trafego') ? '' : ' (CEO)'}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend className="text-xs font-medium text-slate-700">Onde vai rodar</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {CANAIS_TRAFEGO.map((x) => (
                <button
                  key={x}
                  type="button"
                  aria-pressed={f.canais.includes(x)}
                  onClick={() => canal(x)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${f.canais.includes(x) ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 text-slate-700'}`}
                >
                  {x}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block text-xs font-medium text-slate-700">
            Verba (opcional, R$)
            <input className={`${inputCls} mt-1`} inputMode="decimal" placeholder="Ex.: 150,00" value={f.verba} onChange={(e) => setF({ ...f, verba: e.target.value })} />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Recado (objetivo, público, período)
            <textarea rows={2} maxLength={500} className={`${inputCls} mt-1 py-1.5`} placeholder="Ex.: alcance num raio de 5 km da loja, de sexta a domingo" value={f.recado} onChange={(e) => setF({ ...f, recado: e.target.value })} />
          </label>
          {erro && <p className="text-xs text-red-600">{erro}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo(null)} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200">Cancelar</button>
            <button
              type="button"
              disabled={enviando}
              onClick={() => rodar(() => onMandar(c, { ...f, verba: f.verba }))}
              className={`${botao} bg-turbo-600 text-white hover:bg-turbo-700`}
            >
              {enviando ? 'Enviando…' : `🚀 Enviar${f.perfil ? ` para ${primeiro(mapas.usuarios[f.perfil])}` : ''}`}
            </button>
          </div>
        </div>
      )}

      {modo === 'ajuste' && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
          <label className="block text-xs font-medium text-slate-700">
            O que {primeiro(mapas.usuarios[c.responsavel]) || 'a social media'} precisa ajustar?
            <textarea rows={2} maxLength={500} autoFocus={focoAuto} className={`${inputCls} mt-1 py-1.5`} placeholder="Ex.: a arte precisa de uma versão 4:5 para o feed" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} />
          </label>
          {erro && <p className="text-xs text-red-600">{erro}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo(null)} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200">Cancelar</button>
            <button type="button" disabled={enviando} onClick={() => rodar(() => onAcao(c, 'ajuste', { motivo: f.motivo }))} className={`${botao} bg-amber-700 text-white hover:bg-amber-800`}>
              {enviando ? 'Enviando…' : '↩️ Devolver para a social media'}
            </button>
          </div>
        </div>
      )}

      {modo === 'no_ar' && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
          <label className="block text-xs font-medium text-slate-700">
            Link da campanha (opcional)
            <input className={`${inputCls} mt-1`} placeholder="https://business.facebook.com/adsmanager/…" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-medium text-slate-700">
              Começa
              <input type="date" className={`${inputCls} mt-1`} value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Termina
              <input type="date" className={`${inputCls} mt-1`} value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} />
            </label>
          </div>
          {erro && <p className="text-xs text-red-600">{erro}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo(null)} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200">Cancelar</button>
            <button type="button" disabled={enviando} onClick={() => rodar(() => onAcao(c, 'no_ar', { link: f.link, inicio: f.inicio, fim: f.fim }))} className={`${botao} bg-emerald-700 text-white hover:bg-emerald-800`}>
              {enviando ? 'Salvando…' : '🟢 Confirmar: está no ar'}
            </button>
          </div>
        </div>
      )}
      {erro && !modo && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}
