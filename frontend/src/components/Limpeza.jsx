// 🗑️ Limpeza automática de arquivos: aviso antes de remover, 📌 guardar para sempre e o medidor de espaço dos CEOs
// (ideias: medidor de armazenamento do Google Fotos/iCloud e "manter para sempre" do Slack/Google Drive)
import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { tamanho } from '../lib/arquivos'
import { completarCapas } from '../lib/capa'
import { dataCurta, hojeISO } from '../lib/constants'
import { DIAS_AVISO, DIAS_LIMPEZA, dataAutomatica, dataLimpeza, somarDias, temArquivos } from '../lib/limpeza'
import { midiasDoPost } from '../lib/midias'
import { Miniatura } from './Visor'
import { Modal } from './ui'

const gb = (b) => (b < 1e8 ? tamanho(b).replace('.', ',') : `${(b / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`)
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const quandoSai = (d) => (d <= hojeISO() ? 'na próxima madrugada' : `em ${dataCurta(d)}`)

// Na ficha: quando os arquivos saem e o botão 📌
export function GuardarArquivos({ conteudo, ligadaEm, onGuardar }) {
  const [guardado, setGuardado] = useState(false)
  const [mexendo, setMexendo] = useState(false)
  useEffect(() => setGuardado(Boolean(conteudo?.guardar)), [conteudo])
  if (!temArquivos(conteudo) || !onGuardar) return null
  const sai = !guardado && dataAutomatica({ ...conteudo, guardar: false }, ligadaEm)
  async function trocar() {
    setMexendo(true)
    if (await onGuardar(conteudo, !guardado)) setGuardado(!guardado)
    setMexendo(false)
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 sm:col-span-2">
      <span className="min-w-0 flex-1">
        {guardado ? '📌 Estes arquivos ficam guardados para sempre.' : sai ? <>🗑️ Os arquivos serão removidos <b>{quandoSai(sai)}</b>. A capa e o histórico ficam.</> : ligadaEm ? `Os arquivos saem ${DIAS_LIMPEZA} dias depois da publicação.` : 'Os arquivos estão guardados: a limpeza automática está desligada.'}
      </span>
      <button type="button" aria-pressed={guardado} disabled={mexendo} onClick={trocar} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
        {guardado ? 'Não guardar mais' : '📌 Guardar para sempre'}
      </button>
    </div>
  )
}

function ItemDaLista({ c, cliente, quando, extra, onGuardar, travado, baixar }) {
  const [mexendo, setMexendo] = useState(false)
  const midias = midiasDoPost(c).filter((m) => !m.removido)
  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-center gap-3">
        <span className="h-12 w-12 shrink-0 overflow-hidden rounded bg-slate-100">{midias[0] && <Miniatura midia={midias[0]} />}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{c.titulo}</p>
          <p className="text-xs text-slate-500">{[cliente?.empresa || 'Sem cliente', quando, extra].filter(Boolean).join(' · ')}</p>
        </div>
        <button
          type="button"
          disabled={travado || mexendo}
          onClick={async () => {
            setMexendo(true)
            await onGuardar(c, true)
            setMexendo(false)
          }}
          aria-label={`Guardar para sempre: ${c.titulo}`}
          className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          📌 Guardar
        </button>
      </div>
      {baixar && (
        <ul className="mt-2 space-y-1">
          {midias.map((m) => (
            <li key={m.chave}>
              <a href={m.url} download={m.nome} className="break-all text-sm font-medium text-sky-700 hover:underline">⬇ {m.nome}</a>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

// Em Conteúdos: uma linha com os posts cujos arquivos saem nos próximos 7 dias
export function AvisoLimpeza({ conteudos, mapas, ligadaEm, onGuardar }) {
  const [aberto, setAberto] = useState(false)
  const [escondido, setEscondido] = useState(() => localStorage.getItem('turbine-limpeza-visto') || '')
  const itens = useMemo(() => {
    if (!ligadaEm) return []
    const limite = somarDias(hojeISO(), DIAS_AVISO)
    return conteudos
      .filter(temArquivos)
      .map((c) => [dataAutomatica(c, ligadaEm), c])
      .filter(([d]) => d && d <= limite)
      .sort(([a], [b]) => a.localeCompare(b))
  }, [conteudos, ligadaEm])
  // última chance de fazer a capa dos arquivos antigos que ainda não têm
  useEffect(() => {
    if (!aberto) return
    let continua = true
    ;(async () => {
      for (const [, c] of itens) if (continua) await completarCapas(c, () => continua)
    })()
    return () => {
      continua = false
    }
  }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps -- a lista de quando abriu
  const hoje = hojeISO()
  if (!aberto && (!itens.length || escondido === hoje)) return null
  return (
    <>
      <section className="mx-4 mb-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 sm:mx-6" aria-label="Arquivos que serão removidos">
        <span className="min-w-0 flex-1">🗑️ {plural(itens.length, 'post terá', 'posts terão')} os arquivos removidos em até {DIAS_AVISO} dias</span>
        <button onClick={() => setAberto(true)} className="shrink-0 px-2 py-1 font-semibold text-sky-700 hover:underline">Ver</button>
        <button
          aria-label="Esconder este aviso hoje"
          onClick={() => {
            localStorage.setItem('turbine-limpeza-visto', hoje)
            setEscondido(hoje)
          }}
          className="shrink-0 px-2 py-1 text-slate-500 hover:text-slate-800"
        >
          ✕
        </button>
      </section>
      <Modal aberto={aberto} onClose={() => setAberto(false)} titulo="Arquivos que serão removidos" largura="max-w-lg">
        <div className="space-y-3 p-5">
          <p className="text-sm text-slate-600">Estes posts foram publicados há cerca de {DIAS_LIMPEZA} dias. Baixe o que quiser ou toque em <b>📌 Guardar</b>. A capa e o histórico ficam.</p>
          {itens.length === 0 && <p className="text-sm text-slate-500">Nada para remover nos próximos dias.</p>}
          <ul className="space-y-2">
            {itens.map(([d, c]) => <ItemDaLista key={c.id} c={c} cliente={mapas.clientes[c.cliente]} quando={`sai ${quandoSai(d)}`} onGuardar={onGuardar} baixar />)}
          </ul>
        </div>
      </Modal>
    </>
  )
}

// Em Equipe, só CEOs: espaço usado e a confirmação da primeira limpeza
export function Armazenamento({ conteudos, mapas, notificar, onGuardar, onAlterado }) {
  const [info, setInfo] = useState(null)
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState(false)
  const [andamento, setAndamento] = useState('')
  const carregar = () => api.getLimpeza().then((i) => (setInfo(i), setErro('')), (e) => setErro(e?.message || 'Não deu para ver o espaço.'))
  useEffect(() => {
    carregar()
  }, [])
  const porId = useMemo(() => Object.fromEntries(conteudos.map((c) => [c.id, c])), [conteudos])
  if (erro) return <p className="mt-3 text-sm text-red-600">{erro}</p>
  if (!info) return <p className="mt-3 text-sm text-slate-500">Vendo o espaço usado…</p>

  // só o que o CEO está vendo agora: quem recebeu 📌 sai da lista na hora
  const lista = info.lista.filter((x) => porId[x.id] && dataLimpeza(porId[x.id]))
  const total = lista.reduce((s, x) => s + x.bytes, 0)
  const pct = Math.min(100, (info.bytes / info.limite) * 100)
  const cor = pct >= 95 ? 'bg-red-600' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-600'

  async function confirmar() {
    setErro('')
    let limpos = 0
    try {
      const ids = lista.map((x) => x.id)
      // sem a capa, o card ficaria só com o nome do arquivo
      for (let i = 0; i < ids.length; i++) {
        setAndamento(`Fazendo as capas ${i + 1} de ${ids.length}…`)
        await completarCapas(porId[ids[i]], () => true)
      }
      let i = 0
      do {
        if (ids.length) setAndamento(`Limpando ${Math.min(i + info.por_vez, ids.length)} de ${ids.length}…`)
        limpos += (await api.limparArquivos({ ligar: true, ids: ids.slice(i, i + info.por_vez) })).limpos
        i += info.por_vez
      } while (i < ids.length)
      notificar(limpos ? `Limpeza ligada. Arquivos de ${plural(limpos, 'post removidos', 'posts removidos')}.` : 'Limpeza automática ligada.')
      if (limpos) api.logAtividade({ acao: 'limpou os arquivos antigos de', descricao: plural(limpos, 'post', 'posts') }).catch(() => {})
      setAberto(false)
    } catch (e) {
      notificar(e?.message || 'Não deu para terminar a limpeza. Tente de novo.')
    } finally {
      setAndamento('')
      carregar()
      onAlterado()
    }
  }
  async function pausar() {
    try {
      await api.limparArquivos({ ligar: false })
      notificar('Limpeza automática pausada.')
    } catch (e) {
      notificar(e?.message || 'Não deu para pausar.')
    }
    carregar()
    onAlterado()
  }

  return (
    <section className="mt-3 max-w-xl rounded-xl border border-slate-200 bg-white p-3" aria-label="Espaço dos arquivos">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <h3 className="font-semibold text-slate-900">Espaço dos arquivos</h3>
        <span className="text-slate-600"><b className="text-slate-900">{gb(info.bytes)}</b> de {gb(info.limite)} grátis</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Espaço usado" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(1, pct)}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <span className="min-w-0 flex-1">
          {info.ligada ? `🗑️ Limpeza ligada: os arquivos saem ${DIAS_LIMPEZA} dias depois da publicação.` : '🗑️ A limpeza automática está desligada. Nada é removido até um CEO conferir a lista.'}
        </span>
        <span className="flex shrink-0 gap-2">
          {info.ligada && <button onClick={pausar} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">Pausar</button>}
          {(!info.ligada || lista.length > 0) && (
            <button onClick={() => setAberto(true)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              {info.ligada ? `Ver ${lista.length} para limpar` : 'Conferir e ligar'}
            </button>
          )}
        </span>
      </div>

      <Modal aberto={aberto} onClose={() => !andamento && setAberto(false)} titulo={info.ligada ? 'Limpar arquivos antigos' : 'Ligar a limpeza automática'} largura="max-w-lg">
        <div className="space-y-4 p-5">
          <p className="text-sm text-slate-600">
            {lista.length
              ? <>Estes posts foram publicados há mais de {DIAS_LIMPEZA} dias. Os arquivos deles serão <b>apagados agora, sem volta</b>. A capa e o histórico ficam. Toque em <b>📌 Guardar</b> no que não pode sair.</>
              : <>Nenhum post passou dos {DIAS_LIMPEZA} dias, então nada será apagado agora.</>}
          </p>
          {lista.length > 0 && (
            <ul className="max-h-[45dvh] space-y-2 overflow-y-auto" tabIndex={0} aria-label="Posts que serão limpos">
              {lista.map((x) => {
                const c = porId[x.id]
                return (
                  <ItemDaLista
                    key={x.id}
                    c={c}
                    cliente={mapas.clientes[c.cliente]}
                    quando={c.data_publicacao ? `publicado em ${dataCurta(c.data_publicacao)}` : ''}
                    extra={`${plural(x.arquivos, 'arquivo', 'arquivos')}, ${tamanho(x.bytes)}`}
                    onGuardar={onGuardar}
                    travado={Boolean(andamento)}
                  />
                )
              })}
            </ul>
          )}
          {!info.ligada && <p className="text-sm text-slate-600">Depois disso, o Hub limpa sozinho toda madrugada e avisa a equipe {DIAS_AVISO} dias antes.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={Boolean(andamento)} onClick={() => setAberto(false)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-60">Cancelar</button>
            {(!info.ligada || lista.length > 0) && (
              <button type="button" disabled={Boolean(andamento)} onClick={confirmar} className={`rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 ${lista.length ? 'bg-red-600 hover:bg-red-700' : 'bg-turbo-600 hover:bg-turbo-700'}`}>
                {andamento || (lista.length ? `Apagar arquivos de ${plural(lista.length, 'post', 'posts')} (${tamanho(total)})` : 'Ligar limpeza')}
              </button>
            )}
          </div>
        </div>
      </Modal>
    </section>
  )
}
