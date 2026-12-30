import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './lib/api'
import { ehCEO, pode, statusNome } from './lib/constants'
import { Kanban } from './components/Kanban'
import { Calendario } from './components/Calendario'
import { Lista } from './components/Lista'
import { ConteudoModal } from './components/ConteudoModal'
import { DuplicarModal } from './components/DuplicarModal'
import { PdfCliente } from './components/PdfCliente'
import { Armazenamento, AvisoLimpeza } from './components/Limpeza'
import { Atividade } from './components/Atividade'
import { Requisicoes } from './components/Requisicoes'
import { TrafegoQuadro } from './components/TrafegoQuadro'
import { anuncioForaDoKanban, ehAnuncio, ehSocial, encerrado, trafegoDe } from './lib/trafego'
import { Login } from './components/Login'
import { SelecaoPerfil } from './components/Perfis'
import { Avatar, Esqueleto, Modal, ProtegeErro, animarEntrada } from './components/ui'
import { Clientes } from './components/Clientes'
import { Financeiro } from './components/Financeiro'
import { Equipe } from './components/Equipe'
import { Agenda } from './components/Agenda'
import { Alertas } from './components/Alertas'
import { ehMinha, participantes, urgenciaPara, aguardandoMeuAceite } from './lib/prazo'
import { nivelPrazo } from './lib/fluxo'
import { capaDoPost } from './lib/midias'
import { PERIODOS, noPeriodo } from './lib/periodo'
import { useTema } from './lib/tema'
import { MetaSemana, SequenciaLogin } from './components/Gamificacao'
import { confete, sequenciaEntregas } from './lib/gamificacao'
import { BarraInferior, Fab, ICONES, useCelular } from './components/Shell'
import { PUXAR_LIMITE, usePuxarAtualizar, useVoltar, vibrar } from './lib/gestos'

// "area" = precisa de uma tag que libere a área (CEO libera tudo)
const MODULOS = [
  { id: 'conteudos', nome: 'Conteúdos', pronto: true, area: 'conteudos' },
  { id: 'clientes', nome: 'Clientes', pronto: true, area: 'clientes' },
  { id: 'financeiro', nome: 'Financeiro', pronto: true, area: 'financeiro' },
  { id: 'agenda', nome: 'Agenda', pronto: true, area: 'agenda' },
  { id: 'equipe', nome: 'Equipe', pronto: true },
]

export default function App() {
  // undefined = carregando | null = sem acesso
  const [conta, setConta] = useState(undefined)
  const [perfil, setPerfil] = useState(undefined)

  // relê conta e perfil (usado no início e quando uma sessão expira)
  const recomecar = useCallback(async () => {
    const c = await api.getConta()
    setConta(c)
    setPerfil(c ? await api.getPerfil() : null)
  }, [])

  useEffect(() => {
    recomecar()
  }, [recomecar])

  if (conta === undefined || (conta && perfil === undefined))
    return <div className="tema-fixo flex h-full items-center justify-center bg-ink-950 text-slate-500">Carregando…</div>
  if (!conta)
    return (
      <Login
        onEntrar={async (c) => {
          setConta(c)
          setPerfil(await api.getPerfil())
        }}
      />
    )
  if (!perfil)
    return (
      <SelecaoPerfil
        conta={conta}
        onEntrou={setPerfil}
        onSairConta={async () => {
          await api.logout()
          setConta(null)
          setPerfil(null)
        }}
      />
    )
  return (
    <Hub
      sessao={perfil}
      onPerfilAtualizado={setPerfil}
      onSessaoExpirada={recomecar}
      onTrocarPerfil={async () => {
        await api.sairPerfil()
        setPerfil(null)
      }}
    />
  )
}

function Hub({ sessao, onTrocarPerfil, onPerfilAtualizado, onSessaoExpirada }) {
  const [dados, setDados] = useState({ conteudos: [], clientes: [], usuarios: [], tags: [], atividades: [], comentarios: {}, eventos: [], campanhas: [], limpeza: '' })
  const [carregado, setCarregado] = useState(false) // até a 1ª carga mostra o esqueleto
  const liberados = MODULOS.filter((m) => m.pronto && (!m.area || pode(sessao, m.area)))
  // a área aberta fica no endereço (#agenda...): recarregar volta para ela e o "voltar" do celular troca de área
  const [escolhido, setEscolhido] = useState(() => {
    const h = location.hash.slice(1)
    return liberados.some((m) => m.id === h) ? h : liberados[0]?.id || 'equipe'
  })
  const setModulo = useCallback((m) => {
    setEscolhido(m)
    if (history.state?.modulo === m && !history.state?.janela) return
    history.pushState({ modulo: m }, '', '#' + m)
  }, [])
  useEffect(() => {
    if (!history.state?.modulo) history.replaceState({ ...(history.state || {}), modulo: escolhido }, '', '#' + escolhido)
    const aoVoltar = () => history.state?.modulo && setEscolhido(history.state.modulo)
    window.addEventListener('popstate', aoVoltar)
    return () => window.removeEventListener('popstate', aoVoltar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // se um CEO tirar a tag que liberava a área aberta, volta para a primeira liberada
  const modulo = liberados.some((m) => m.id === escolhido) ? escolhido : liberados[0]?.id || 'equipe'
  const [visao, setVisao] = useState('kanban')
  const [filtros, setFiltros] = useState(() => {
    let p = {}
    try {
      p = JSON.parse(localStorage.getItem('turbine-periodo') || '{}')
    } catch {}
    return { cliente: '', responsavel: '', meus: false, prazo: '', busca: '', periodo: p.periodo || 'tudo', de: p.de || '', ate: p.ate || '' }
  })
  useEffect(() => {
    try {
      localStorage.setItem('turbine-periodo', JSON.stringify({ periodo: filtros.periodo, de: filtros.de, ate: filtros.ate }))
    } catch {}
  }, [filtros.periodo, filtros.de, filtros.ate])
  const [modal, setModal] = useState({ aberto: false, conteudo: null, padrao: {} })
  const [feedAberto, setFeedAberto] = useState(false)
  const [destaque, setDestaque] = useState(null) // atividade aberta a partir de um aviso
  const brilhoTimer = useRef(null)
  const [brilho, setBrilho] = useState(null) // card que brilha no quadro ao tocar numa atividade do feed
  // no computador o feed fica fixo do lado; dá para minimizar (lembra a escolha neste navegador).
  // Sem escolha ainda: em notebook começa minimizado, para as 5 etapas do Kanban caberem na tela.
  const [feedMinimizado, setFeedMinimizado] = useState(() => {
    try {
      const salvo = localStorage.getItem('turbine-feed-min')
      return salvo ? salvo === '1' : window.innerWidth < 1600
    } catch {
      return window.innerWidth < 1600
    }
  })
  const minimizarFeed = (v) => {
    setFeedMinimizado(v)
    try {
      localStorage.setItem('turbine-feed-min', v ? '1' : '0')
    } catch {}
  }
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const celular = useCelular()
  // celular: o topo de Conteúdos some ao rolar para baixo e volta ao rolar para cima
  const [topoOculto, setTopoOculto] = useState(false)
  const ultimaRolagem = useRef(0)
  const topoRef = useRef(null)
  const aoRolar = (e) => {
    if (!celular) return
    const el = e.currentTarget
    const folga = el.scrollHeight - el.clientHeight
    // o "quique" do iPhone passa do começo/fim da lista: não conta como rolagem
    const y = Math.max(0, Math.min(el.scrollTop, folga))
    const dy = y - ultimaRolagem.current
    const podeRecolher = folga > (topoRef.current?.offsetHeight || 0) + 160
    // parallax: o resumo sobe mais devagar que a lista e vai sumindo (só quando desce;
    // ao voltar ele reaparece inteiro, não apagado)
    if (y < 24 || dy < -12 || !podeRecolher) topoRef.current?.style.setProperty('--p', '0')
    else if (dy > 0) topoRef.current?.style.setProperty('--p', Math.min(y / 140, 1).toFixed(3))
    // lista curta: esconder o topo aumenta a lista, acaba a rolagem, o topo volta… e fica piscando.
    // Só esconde se ainda sobrar bastante para rolar depois que ele sumir.
    if (y < 24) setTopoOculto(false)
    else if (dy > 12 && podeRecolher) setTopoOculto(true)
    else if (dy < -12) setTopoOculto(false)
    if (Math.abs(dy) > 12 || y < 24) ultimaRolagem.current = y
  }
  useEffect(() => {
    setTopoOculto(false)
    ultimaRolagem.current = 0
  }, [visao, modulo])
  // puxar a lista para baixo e soltar recarrega os dados (celular)
  const puxar = usePuxarAtualizar(() => carregar(), celular)
  useVoltar(feedAberto && celular, () => setFeedAberto(false)) // voltar do celular fecha o painel
  const [escuro, alternarTema] = useTema()
  const [compacto, setCompacto] = useState(() => {
    try {
      return localStorage.getItem('turbine-kanban-compacto') === '1'
    } catch {
      return false
    }
  })
  const trocarCompacto = () =>
    setCompacto((v) => {
      try {
        localStorage.setItem('turbine-kanban-compacto', v ? '0' : '1')
      } catch {}
      return !v
    })
  // "Turbine Hub" volta para a tela inicial (a primeira área liberada)
  const irInicio = () => {
    setModulo(liberados[0]?.id || 'equipe')
    setFeedAberto(false)
    setFiltrosAbertos(false)
  }
  const botaoTema = () => (
    <button
      onClick={alternarTema}
      className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white"
      aria-label={escuro ? 'Usar modo claro' : 'Usar modo noturno'}
      title={escuro ? 'Modo claro' : 'Modo noturno'}
    >
      {escuro ? ICONES.sol : ICONES.lua}
    </button>
  )
  const [aviso, setAviso] = useState('')

  // avisos de novidades feitas por outras pessoas
  const [alertas, setAlertas] = useState([])
  const vistos = useRef(null)
  const eu = useRef(sessao.id)
  eu.current = sessao.id
  const fecharAlerta = useCallback((id) => setAlertas((l) => l.filter((a) => a.id !== id)), [])
  // (2) Turbine Hub na aba enquanto houver novidade para mim não vista
  const [naoVistas, setNaoVistas] = useState(0)
  useEffect(() => {
    document.title = naoVistas ? `(${naoVistas}) Turbine Hub` : 'Turbine Hub'
    const voltar = () => document.visibilityState === 'visible' && setNaoVistas(0)
    document.addEventListener('visibilitychange', voltar)
    return () => document.removeEventListener('visibilitychange', voltar)
  }, [naoVistas])

  const carregar = useCallback(async () => {
    try {
      const { perfil, conteudos, clientes, usuarios, tags, atividades, comentarios, eventos = [], campanhas = [], limpeza = '' } = await api.carregarTudo()
      setDados({ conteudos, clientes, usuarios, tags, atividades, comentarios, eventos, campanhas, limpeza })
      if (vistos.current) {
        const novas = atividades.filter((a) => !vistos.current.has(a.id) && a.autor !== eu.current).reverse()
        if (novas.length) setAlertas((l) => [...l, ...novas].slice(-8))
        const minhas = novas.filter((a) => (a.para || []).includes(eu.current)).length
        if (minhas && document.visibilityState !== 'visible') setNaoVistas((n) => n + minhas)
      } else {
        // primeira carga: lembrete das minhas entregas (uma vez por dia)
        const minhas = conteudos.filter((c) => ehMinha(c, eu.current)).map((c) => urgenciaPara(c, eu.current)).filter(Boolean)
        const conta = (n) => minhas.filter((u) => u.nivel === n).length
        const partes = [
          conta('atrasado') && `${conta('atrasado')} atrasada${conta('atrasado') > 1 ? 's' : ''}`,
          conta('hoje') && `${conta('hoje')} para hoje`,
          conta('amanha') && `${conta('amanha')} para amanhã`,
        ].filter(Boolean)
        const chave = `turbine-lembrete-${eu.current}-${new Date().toDateString()}`
        let jaViu = false
        try {
          jaViu = localStorage.getItem(chave) === '1'
          localStorage.setItem(chave, '1')
        } catch {}
        if (partes.length && !jaViu) {
          const txt = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes.at(-1) : partes[0]
          // vermelho só quando há algo atrasado; senão é só atenção (âmbar)
          setAlertas((l) => [...l, { id: 'lembrete', tipo: 'lembrete', nivel: conta('atrasado') ? 'atrasado' : 'atencao', texto: `Você tem ${txt}.` }])
        }
      }
      vistos.current = new Set(atividades.map((a) => a.id))
      // as tags da pessoa podem ter mudado: atualiza as áreas liberadas
      if (perfil) onPerfilAtualizado(perfil)
    } catch (err) {
      if (err?.sessaoExpirada || err?.codigo === 'conta') onSessaoExpirada()
    } finally {
      setCarregado(true)
    }
  }, [onPerfilAtualizado, onSessaoExpirada])

  useEffect(() => {
    carregar()
    return api.subscribe(() => carregar())
  }, [carregar])

  const mapas = useMemo(
    () => ({
      clientes: Object.fromEntries(dados.clientes.map((c) => [c.id, c])),
      usuarios: Object.fromEntries(dados.usuarios.map((u) => [u.id, u])),
      comentarios: dados.comentarios,
      midia: capaDoPost,
    }),
    [dados],
  )

  const filtrados = useMemo(() => {
    const b = filtros.busca.trim().toLowerCase()
    return dados.conteudos.filter(
      (c) =>
        (!filtros.cliente || c.cliente === filtros.cliente) &&
        (!filtros.responsavel || c.responsavel === filtros.responsavel) &&
        (!filtros.meus || ehMinha(c, sessao.id)) &&
        (!filtros.prazo || nivelPrazo(c) === filtros.prazo) &&
        noPeriodo(c, filtros.periodo, filtros.de, filtros.ate) &&
        (!b || c.titulo.toLowerCase().includes(b) || c.legenda?.toLowerCase().includes(b)),
    )
  }, [dados.conteudos, filtros, sessao.id])

  const resumo = useMemo(() => {
    // mesmo prazo que aparece no card (etapa na vez → aprovação → publicação)
    const niveis = dados.conteudos.map(nivelPrazo)
    return {
      hoje: niveis.filter((n) => n === 'hoje').length,
      atrasados: niveis.filter((n) => n === 'atrasado').length,
      meus: dados.conteudos.filter((c) => ehMinha(c, sessao.id) && !encerrado(c)).length,
    }
  }, [dados.conteudos, sessao.id])

  // tocar em "para hoje"/"atrasados" mostra só esses (limpa os outros filtros para a lista bater com o número); tocar de novo volta
  const filtrarPrazo = (nivel) => {
    if (filtros.prazo !== nivel && visao === 'trafego') setVisao('kanban')
    setFiltros((f) => (f.prazo === nivel ? { ...f, prazo: '' } : { ...f, busca: '', cliente: '', responsavel: '', meus: false, periodo: 'tudo', de: '', ate: '', prazo: nivel }))
  }
  const botaoPrazo = (nivel, n, texto, cor) => (
    <button
      onClick={() => filtrarPrazo(nivel)}
      disabled={!n && filtros.prazo !== nivel}
      aria-pressed={filtros.prazo === nivel}
      className={`alvo-texto rounded ${filtros.prazo === nivel ? 'bg-ink-900 px-1.5 text-white' : n ? 'underline decoration-slate-400 underline-offset-2 hover:text-slate-800' : ''}`}
    >
      <b className={n && filtros.prazo !== nivel ? cor : ''}>{n}</b> {texto}
    </button>
  )

  // aviso rápido embaixo; um aviso novo reinicia o tempo (antes o cronômetro do anterior apagava o novo)
  const avisoTimer = useRef(null)
  const notificar = (t) => {
    setAviso(t)
    clearTimeout(avisoTimer.current)
    avisoTimer.current = setTimeout(() => setAviso(''), 2800)
  }

  // requisições que eu ainda não aceitei (mais antigas primeiro)
  const requisicoes = useMemo(
    () => dados.conteudos.filter((c) => !encerrado(c) && aguardandoMeuAceite(c, sessao.id)).sort((a, b) => a.updated.localeCompare(b.updated)),
    [dados.conteudos, sessao.id],
  )
  // 🚀 posts que a social media mandou para eu aprovar no tráfego
  const pedidosTrafego = useMemo(
    () => dados.conteudos.filter((c) => { const t = trafegoDe(c); return t?.status === 'aguardando' && t.perfil === sessao.id }).sort((a, b) => (trafegoDe(a).pedido_em || '').localeCompare(trafegoDe(b).pedido_em || '')),
    [dados.conteudos, sessao.id],
  )

  // Resposta na hora: a tela muda primeiro; o registro no feed e a recarga vão em segundo plano
  const emSegundoPlano = (...tarefas) => Promise.allSettled(tarefas).then(() => carregar())
  const trocarLocal = (salvo) =>
    salvo?.id && setDados((d) => ({ ...d, conteudos: d.conteudos.some((x) => x.id === salvo.id) ? d.conteudos.map((x) => (x.id === salvo.id ? { ...x, ...salvo } : x)) : [salvo, ...d.conteudos] }))

  async function aceitar(c) {
    try {
      const salvo = await api.aceitarDemanda(c.id)
      trocarLocal(salvo)
      vibrar('medio')
      notificar(`✅ Você aceitou “${c.titulo}”`)
      const quem = participantes(c).filter((p) => p !== sessao.id)
      emSegundoPlano(api.logAtividade({ acao: 'aceitou a demanda', descricao: c.titulo, conteudo: c.id, para: quem }))
      return salvo
    } catch (err) {
      notificar(err.message || 'Não deu para aceitar agora.')
    }
  }

  // Fluxo de produção: entregar a etapa passa o bastão para a próxima pessoa
  async function entregar(c, etapa, nota) {
    const r = await api.entregarEtapa(c.id, { etapa: etapa.id || '', perfil: etapa.perfil, nota })
    const nome = (id) => mapas.usuarios[id]?.nome?.split(' ')[0] || ''
    const oque = etapa.tarefa ? `“${etapa.tarefa}”` : 'a sua parte'
    const proximos = r.proximos || (r.proximo ? [r.proximo] : [])
    const lista = (ids) => {
      const n = ids.map(nome).filter(Boolean)
      return n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n.at(-1) : n[0] || ''
    }
    trocarLocal(r?.conteudo || (r?.id ? r : null))
    vibrar('firme') // entregou: "bastão passado"
    let registro
    if (proximos.length) {
      notificar(`📤 Entregue! Agora é a vez de ${lista(proximos)}`)
      registro = api.logAtividade({ acao: `entregou ${oque} e passou o bastão para ${lista(proximos)} em`, descricao: c.titulo, conteudo: c.id, para: [...new Set([...proximos, c.responsavel].filter((x) => x && x !== sessao.id))] })
    } else if (r.pronto) {
      const oQue = trafegoDe(c)?.anuncio ? 'aprovar a peça' : 'aprovar e agendar'
      notificar(`📤 Tudo entregue! Agora ${nome(c.responsavel) || 'quem posta'} vai ${oQue}`)
      registro = api.logAtividade({ acao: `entregou a última etapa — pronto para ${nome(c.responsavel) || 'quem posta'} ${oQue}:`, descricao: c.titulo, conteudo: c.id, para: [c.responsavel].filter((x) => x && x !== sessao.id) })
    } else {
      notificar(r.aguardando?.length ? `📤 Entregue! Falta ${lista(r.aguardando)} terminar a parte que corre junto` : '📤 Entregue!')
      registro = api.logAtividade({ acao: `entregou ${oque} em`, descricao: c.titulo, conteudo: c.id, para: [c.responsavel].filter((x) => x && x !== sessao.id) })
    }
    emSegundoPlano(registro)
    return r
  }

  async function devolver(c, etapa, motivo) {
    const salvo = await api.devolverEtapa(c.id, etapa.id || '', motivo, etapa.perfil)
    const quem = mapas.usuarios[etapa.perfil]?.nome?.split(' ')[0] || ''
    trocarLocal(salvo)
    notificar(`↩️ Devolvido para ${quem} ajustar`)
    emSegundoPlano(api.logAtividade({ acao: `pediu ajuste para ${quem} (“${motivo.slice(0, 80)}”) em`, descricao: c.titulo, conteudo: c.id, para: [etapa.perfil].filter((x) => x !== sessao.id) }))
    return salvo
  }

  // Quem posta aprova o que foi entregue e agenda (pode ajustar a data)
  async function aprovar(c, data) {
    const salvo = await api.saveConteudo({ status: 'agendado', data_publicacao: data || c.data_publicacao || '' }, c.id)
    const quando = salvo.data_publicacao ? ` para ${salvo.data_publicacao.slice(8, 10)}/${salvo.data_publicacao.slice(5, 7)}` : ''
    trocarLocal(salvo)
    vibrar('firme')
    notificar(`✅ Aprovado e agendado${quando}`)
    emSegundoPlano(api.logAtividade({ acao: `aprovou e agendou${quando}:`, descricao: c.titulo, conteudo: c.id, para: participantes(c).filter((x) => x !== sessao.id) }))
    return salvo
  }

  // 🚀 Tráfego: a social media manda; quem cuida aprova, pede ajuste, coloca no ar e encerra
  const primeiroNome = (id) => mapas.usuarios[id]?.nome?.split(' ')[0] || ''
  const TEXTO_TRAFEGO = {
    aprovar: ['✅ Aprovado para tráfego', 'aprovou para o tráfego:'],
    ajuste: ['↩️ Ajuste pedido para a social media', 'pediu ajuste no tráfego de'],
    no_ar: ['🟢 Anúncio no ar', 'colocou o anúncio no ar:'],
    encerrar: ['⏹ Anúncio encerrado', 'encerrou o anúncio de'],
    campanha: ['🎯 Campanha atualizada', 'mudou a campanha de'],
  }
  const trafego = {
    async mandar(c, dados) {
      const salvo = await api.mandarTrafego(c.id, dados)
      trocarLocal(salvo)
      vibrar('medio')
      notificar(`🚀 Mandado para ${primeiroNome(dados.perfil) || 'o tráfego'}`)
      emSegundoPlano(api.logAtividade({ acao: 'mandou para o tráfego:', descricao: c.titulo, conteudo: c.id, para: [dados.perfil] }))
      return salvo
    },
    async tirar(c) {
      const salvo = await api.tirarTrafego(c.id)
      const quem = trafegoDe(c)?.perfil
      trocarLocal({ ...salvo, trafego: null })
      notificar('Tirado do tráfego')
      emSegundoPlano(api.logAtividade({ acao: 'tirou do tráfego:', descricao: c.titulo, conteudo: c.id, para: quem ? [quem] : [] }))
      return { ...salvo, trafego: null }
    },
    async acao(c, acao, dados = {}) {
      const salvo = await api.acaoTrafego(c.id, acao, dados)
      const t = trafegoDe(c)
      trocarLocal(salvo)
      vibrar(acao === 'aprovar' || acao === 'no_ar' ? 'firme' : 'medio')
      const [aviso, texto] = TEXTO_TRAFEGO[acao]
      notificar(aviso)
      const para = [...new Set([c.responsavel, t?.pedido_por].filter((x) => x && x !== sessao.id))]
      emSegundoPlano(api.logAtividade({ acao: acao === 'ajuste' ? `${texto} (${String(dados.motivo || '').slice(0, 80)})` : texto, descricao: c.titulo, conteudo: c.id, para }))
      return salvo
    },
  }
  // 🎨 peça pedida pelo tráfego e 🎯 campanhas
  async function pedirPeca(dados) {
    const salvo = await api.pedirPeca(dados)
    trocarLocal(salvo)
    vibrar('medio')
    notificar(`🎨 Peça pedida para ${primeiroNome(dados.perfil) || 'a equipe'}`)
    emSegundoPlano(api.logAtividade({ acao: 'pediu uma peça para anúncio:', descricao: salvo.titulo, conteudo: salvo.id, para: [dados.perfil].filter((x) => x && x !== sessao.id) }))
    return salvo
  }
  async function salvarCampanha(dados, id) {
    const salvo = await api.saveCampanha(dados, id)
    setDados((d) => ({ ...d, campanhas: id ? d.campanhas.map((k) => (k.id === id ? salvo : k)) : [salvo, ...d.campanhas] }))
    notificar(id ? '🎯 Campanha salva' : '🎯 Campanha criada')
    emSegundoPlano(id ? Promise.resolve() : api.logAtividade({ acao: 'criou a campanha', descricao: salvo.nome }))
    return salvo
  }
  async function excluirCampanha(k) {
    await api.deleteCampanha(k.id)
    setDados((d) => ({ ...d, campanhas: d.campanhas.filter((x) => x.id !== k.id) }))
    notificar('Campanha excluída')
    emSegundoPlano()
  }
  async function ligarCampanha(c, campanha) {
    try {
      await trafego.acao(c, 'campanha', { campanha })
    } catch (err) {
      notificar(err?.message || 'Não deu para juntar agora.')
    }
  }
  async function aprovarTrafego(c) {
    try {
      await trafego.acao(c, 'aprovar')
    } catch (err) {
      notificar(err?.message || 'Não deu para aprovar agora.')
    }
  }

  // "+ Marcar na agenda" a partir da ficha do conteúdo
  const [agendaNovo, setAgendaNovo] = useState(null)
  function agendarDoConteudo(c) {
    setModal({ aberto: false, conteudo: null, padrao: {} })
    setModulo('agenda')
    setAgendaNovo({ conteudo: c.id, cliente: c.cliente, titulo: `Captura de mídia: ${c.titulo}`, tipo: 'gravacao', chave: Date.now() })
  }

  async function mover(c, novoStatus) {
    if (c.responsavel && c.responsavel !== sessao.id && !sessao.ceo) return notificar('Só quem posta (social media) pode mover este card.')
    if (['agendado', 'postado'].includes(novoStatus) && !ehSocial(sessao)) return notificar('Só a social media (ou um CEO) agenda e marca como postado.')
    setDados((d) => ({ ...d, conteudos: d.conteudos.map((x) => (x.id === c.id ? { ...x, status: novoStatus } : x)) }))
    vibrar(novoStatus === 'postado' ? 'firme' : 'leve')
    notificar(novoStatus === 'postado' ? `✅ “${c.titulo}” marcado como postado` : `Movido para ${statusNome(novoStatus)}`)
    try {
      await api.saveConteudo({ status: novoStatus }, c.id)
    } catch (err) {
      notificar(err?.message || 'Não deu para mover agora.')
      return carregar() // desfaz na tela
    }
    emSegundoPlano(
      api.logAtividade({
        acao: novoStatus === 'postado' ? 'postou' : `moveu para ${statusNome(novoStatus)}`,
        descricao: c.titulo,
        conteudo: c.id,
        para: participantes(c),
      }),
    )
  }

  async function aoSalvar(salvo, antes) {
    let acao = 'criou'
    if (antes?.id) acao = antes.status !== salvo.status ? (salvo.status === 'postado' ? 'postou' : `moveu para ${statusNome(salvo.status)}`) : 'editou'
    // quem entrou agora na demanda recebe "marcou você"; os demais participantes, a atualização
    const antes_ = new Set(participantes(antes))
    const novos = participantes(salvo).filter((id) => !antes_.has(id) && id !== sessao.id)
    const outros = participantes(salvo).filter((id) => !novos.includes(id))
    trocarLocal(salvo)
    notificar('Salvo')
    const registros = []
    if (novos.length) {
      const nomes = novos.map((id) => mapas.usuarios[id]?.nome).filter(Boolean).join(', ')
      registros.push(api.logAtividade({ acao: `marcou ${nomes} em`, descricao: salvo.titulo, conteudo: salvo.id, para: novos }))
    }
    if (acao !== 'criou' || !novos.length) registros.push(api.logAtividade({ acao, descricao: salvo.titulo, conteudo: salvo.id, para: outros }))
    emSegundoPlano(...registros)
  }

  // 📌 guardar os arquivos para sempre (fora da limpeza automática); devolve se deu certo
  async function guardarArquivos(c, guardar) {
    try {
      trocarLocal(await api.guardarArquivos(c.id, guardar))
      notificar(guardar ? '📌 Arquivos guardados para sempre' : 'Os arquivos voltaram para a limpeza automática')
      return true
    } catch (err) {
      notificar(err?.message || 'Não deu para guardar agora.')
      return false
    }
  }

  const [pdfPedido, setPdfPedido] = useState(null) // 📄 PDF para o cliente: {cliente}

  // ⧉ copia a demanda para outro cliente; devolve a cópia (o DuplicarModal chama uma vez por cliente)
  const [duplicando, setDuplicando] = useState(null)
  async function duplicar(c, cliente, arquivos) {
    const copia = await api.duplicarConteudo(c.id, { cliente, arquivos })
    trocarLocal(copia)
    emSegundoPlano(api.logAtividade({ acao: `duplicou para ${mapas.clientes[cliente]?.empresa || 'outro cliente'}`.slice(0, 80), descricao: copia.titulo, conteudo: copia.id, para: participantes(copia).filter((p) => p !== sessao.id) }))
    return copia
  }

  async function excluir(c) {
    setModal({ aberto: false, conteudo: null, padrao: {} })
    setDados((d) => ({
      ...d,
      conteudos: d.conteudos.filter((x) => x.id !== c.id),
      eventos: d.eventos.map((e) => (e.conteudo === c.id ? { ...e, conteudo: '' } : e)),
    }))
    try {
      await api.deleteConteudo(c.id)
    } catch (err) {
      notificar(err?.message || 'Não deu para excluir agora.')
      return carregar()
    }
    emSegundoPlano(api.logAtividade({ acao: 'excluiu', descricao: c.titulo, conteudo: null, para: participantes(c) }))
  }

  // ☀️ Presença no Hub: 1ª vez no dia (vira às 6h) → confete + conta no ranking.
  // Confere ao abrir, ao voltar para a aba e a cada 10 min (aba aberta de um dia para o outro).
  useEffect(() => {
    if (typeof api.registrarPresenca !== 'function') return
    let vivo = true
    const marcar = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const r = await api.registrarPresenca()
        if (!vivo || !r?.novo) return
        confete()
        vibrar('firme')
        setAlertas((l) => [
          ...l,
          { id: `presenca-${r.dia}`, tipo: 'conquista', texto: r.seq > 1 ? `☀️ Bom dia! ${r.seq} dias seguidos no Hub.` : '☀️ Bom dia! Primeiro dia da sua sequência no Hub.' },
        ])
        carregar()
      } catch {}
    }
    marcar()
    const t = setInterval(marcar, 10 * 60e3)
    document.addEventListener('visibilitychange', marcar)
    return () => {
      vivo = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', marcar)
    }
  }, [carregar])

  // 🔥 Entregas seguidas no prazo: comemora quando a sequência sobe (confete a cada 5)
  const seqEntregas = useMemo(() => sequenciaEntregas(dados.conteudos, sessao.id), [dados.conteudos, sessao.id])
  const seqAntes = useRef(null)
  useEffect(() => {
    if (!dados.conteudos.length) return
    const antes = seqAntes.current
    seqAntes.current = seqEntregas
    if (antes === null || seqEntregas <= antes) return
    if (seqEntregas % 5 === 0) confete({ pecas: 60 })
    setAlertas((l) => [...l, { id: `seq-${seqEntregas}-${Date.now()}`, tipo: 'conquista', texto: `🔥 ${seqEntregas} ${seqEntregas === 1 ? 'entrega' : 'entregas seguidas'} no prazo! Continue assim.` }])
  }, [seqEntregas, dados.conteudos.length])

  const abrir = (c) => setModal({ aberto: true, conteudo: c, padrao: {} })
  const novo = (padrao = {}) => setModal({ aberto: true, conteudo: null, padrao })

  // controles de filtro de Conteúdos: em linha no computador, numa folha no celular
  const controlesFiltro = (
    <>
      <select aria-label="Filtrar por cliente" value={filtros.cliente} onChange={(e) => setFiltros((f) => ({ ...f, cliente: e.target.value }))} className="min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm md:py-1.5">
        <option value="">Todos os clientes</option>
        {dados.clientes.map((c) => <option key={c.id} value={c.id}>{c.empresa}</option>)}
      </select>
      <select aria-label="Filtrar por pessoa" value={filtros.responsavel} onChange={(e) => setFiltros((f) => ({ ...f, responsavel: e.target.value }))} className="min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm md:py-1.5">
        <option value="">Toda a equipe</option>
        {dados.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
      </select>
      <button
        onClick={() => setFiltros((f) => ({ ...f, meus: !f.meus }))}
        className={`col-span-2 rounded-lg border px-3 py-2 text-sm md:py-1.5 ${filtros.meus ? 'border-ink-900 bg-ink-900 font-medium text-white' : 'border-slate-300 bg-white text-slate-600'}`}
      >
        Só os meus
      </button>
      <select
        value={filtros.periodo}
        onChange={(e) => setFiltros((f) => ({ ...f, periodo: e.target.value }))}
        className={`col-span-2 min-w-0 rounded-lg border px-2 py-2 text-sm md:col-span-1 md:py-1.5 ${filtros.periodo !== 'tudo' ? 'border-ink-900 bg-ink-900 font-medium text-white' : 'border-slate-300 bg-white'}`}
        aria-label="Período"
        title="Período (data de publicação)"
      >
        {Object.entries(PERIODOS).map(([id, nome]) => (
          <option key={id} value={id}>📅 {nome}</option>
        ))}
      </select>
      {filtros.periodo === 'personalizado' && (
        <div className="col-span-2 flex items-center gap-1.5 text-sm md:col-span-1">
          <input type="date" value={filtros.de} onChange={(e) => setFiltros((f) => ({ ...f, de: e.target.value }))} className="min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm" aria-label="De" />
          <span className="text-slate-400">até</span>
          <input type="date" value={filtros.ate} onChange={(e) => setFiltros((f) => ({ ...f, ate: e.target.value }))} className="min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm" aria-label="Até" />
        </div>
      )}
      {(filtros.periodo !== 'tudo' || filtros.cliente || filtros.responsavel || filtros.meus || filtros.prazo) && (
        <button
          onClick={() => setFiltros((f) => ({ ...f, cliente: '', responsavel: '', meus: false, prazo: '', periodo: 'tudo', de: '', ate: '' }))}
          className="col-span-2 px-2 py-1.5 text-sm text-slate-500 underline hover:text-slate-800 md:col-span-1"
        >
          Limpar filtros
        </button>
      )}
    </>
  )

  return (
    <div className="flex h-[100dvh] flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* Topo */}
      <header className="tema-fixo shrink-0 bg-ink-950 text-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        {/* Celular: barra compacta com o nome da área */}
        <div className="flex h-14 items-center gap-1 px-3 md:hidden">
          <button onClick={irInicio} className="alvo-texto mr-1.5 rounded-md text-lg font-black tracking-tight max-[359px]:hidden" aria-label="Turbine Hub: voltar ao início" title="Início">
            T<span className="text-turbo-500">H</span>
          </button>
          <h1 className="flex-1 truncate text-lg font-extrabold tracking-tight">{MODULOS.find((m) => m.id === modulo)?.nome}</h1>
          <SequenciaLogin usuarios={dados.usuarios} sessao={sessao} />
          {botaoTema()}
          {modulo === 'conteudos' && (
            <button onClick={() => setFeedAberto(true)} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 active:bg-white/10" aria-label="Atividade da equipe">
              {ICONES.sino}
            </button>
          )}
          <button onClick={onTrocarPerfil} className="rounded-full" aria-label={`${sessao.nome}: trocar perfil`} title="Trocar perfil">
            <Avatar usuario={sessao} size="md" />
          </button>
        </div>

        {/* Computador: menu completo */}
        <div className="hidden items-center gap-2 px-4 py-3 md:flex lg:gap-4 lg:px-6">
          <h1>
            <button onClick={irInicio} className="rounded-md text-lg font-black tracking-tight hover:opacity-80" title="Voltar ao início">
              TURBINE <span className="text-turbo-500">HUB</span>
            </button>
          </h1>
          <nav aria-label="Áreas do app" className="scroll-x flex flex-1 gap-1 overflow-x-auto">
            {liberados.map((m) => (
              <button
                key={m.id}
                onClick={() => setModulo(m.id)}
                aria-current={modulo === m.id ? 'page' : undefined}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm lg:px-3 ${modulo === m.id ? 'bg-white/15 font-semibold text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
              >
                {m.nome}
              </button>
            ))}
          </nav>
          <button
            onClick={() => setFeedAberto((v) => !v)}
            className={`${modulo === 'conteudos' ? 'flex' : 'hidden'} h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white xl:hidden`}
            aria-label="Atividade da equipe"
            title="Atividade da equipe"
          >
            {ICONES.sino}
          </button>
          <SequenciaLogin usuarios={dados.usuarios} sessao={sessao} />
          {botaoTema()}
          <button onClick={onTrocarPerfil} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm text-slate-300 hover:bg-white/10 hover:text-white" title="Trocar de perfil">
            <Avatar usuario={sessao} size="md" />
            <span className="max-lg:hidden">
              {sessao.nome} <span className="text-slate-500">·</span> Trocar
            </span>
          </button>
        </div>
        {api.modo === 'demo' && (
          <div className="flex items-center justify-between gap-2 bg-turbo-500 px-4 py-1 text-xs font-medium sm:px-6">
            <span className="truncate">
              <span className="sm:hidden">Demonstração · código 1234</span>
              <span className="hidden sm:inline">Modo demonstração — os dados ficam só neste navegador. Código de todos os perfis: 1234</span>
            </span>
            <button onClick={async () => { await api.resetDemo(); location.reload() }} className="shrink-0 underline">Restaurar exemplo</button>
          </div>
        )}
      </header>

      {/* Puxar para atualizar (celular): aparece conforme o dedo puxa a lista para baixo */}
      {(puxar.dist > 0 || puxar.atualizando) && (
        <div
          className="flex shrink-0 items-end justify-center overflow-hidden text-xs font-medium text-slate-500 md:hidden"
          style={{ height: puxar.dist }}
          role="status"
          aria-live="polite"
        >
          <span className="mb-2 flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`inline-block text-base ${puxar.atualizando ? 'animate-spin' : ''}`}
              style={puxar.atualizando ? undefined : { transform: `rotate(${puxar.dist * 4}deg)` }}
            >
              ↻
            </span>
            {puxar.atualizando ? 'Atualizando…' : puxar.dist >= PUXAR_LIMITE ? 'Solte para atualizar' : 'Puxe para atualizar'}
          </span>
        </div>
      )}

      {!carregado ? (
        <EsqueletoTela />
      ) : (
      <div key={modulo} className="area-entrar flex min-h-0 flex-1 flex-col">
      {modulo === 'clientes' && (
        <Clientes
          clientes={dados.clientes}
          conteudos={dados.conteudos}
          usuarios={dados.usuarios}
          mapas={mapas}
          onAlterado={(msg) => {
            notificar(msg)
            carregar()
          }}
          onVerConteudos={(cliente) => {
            setFiltros((f) => ({ ...f, cliente, prazo: '' }))
            setModulo('conteudos')
          }}
          onPdf={pode(sessao, 'conteudos') ? (cliente) => setPdfPedido({ cliente }) : null}
          verContratos={pode(sessao, 'financeiro')}
          onIrFinanceiro={() => setModulo('financeiro')}
        />
      )}

      {modulo === 'financeiro' && (
        <Financeiro clientes={dados.clientes} mapas={mapas} notificar={notificar} onSessaoExpirada={onTrocarPerfil} ceo={ehCEO(sessao)} />
      )}

      {modulo === 'agenda' && (
        <Agenda
          sessao={sessao}
          eventos={dados.eventos}
          conteudos={dados.conteudos}
          clientes={dados.clientes}
          usuarios={dados.usuarios}
          mapas={mapas}
          notificar={notificar}
          onAlterado={carregar}
          onAbrirConteudo={(c) => abrir(c)}
          onEntregar={entregar}
          novoPadrao={agendaNovo}
          onNovoPadraoUsado={() => setAgendaNovo(null)}
          onSessaoExpirada={onTrocarPerfil}
        />
      )}

      {modulo === 'equipe' && (
        <Equipe
          sessao={sessao}
          usuarios={dados.usuarios}
          tags={dados.tags}
          armazenamento={sessao.ceo && <Armazenamento conteudos={dados.conteudos} mapas={mapas} notificar={notificar} onGuardar={guardarArquivos} onAlterado={carregar} />}
          notificar={notificar}
          onAlterado={carregar}
          onSessaoExpirada={onTrocarPerfil}
        />
      )}

      {/* Celular: filtros numa folha que sobe de baixo */}
      <Modal aberto={modulo === 'conteudos' && celular && filtrosAbertos} onClose={() => setFiltrosAbertos(false)} titulo="Filtros">
        <div className="grid grid-cols-2 gap-2 p-5">{controlesFiltro}</div>
        <div className="sticky bottom-0 border-t border-slate-200 bg-white px-5 py-3">
          <button onClick={() => setFiltrosAbertos(false)} className="w-full rounded-lg bg-ink-900 py-3 text-sm font-semibold text-white">
            Ver {filtrados.length} post{filtrados.length === 1 ? '' : 's'}
          </button>
        </div>
      </Modal>

      {modulo === 'conteudos' && (
      <div className="flex min-h-0 flex-1">
        <main className="pagina-conteudos flex min-w-0 flex-1 flex-col">
          {/* Cabeçalho do módulo */}
          <div className={celular ? `topo-recolhe ${topoOculto ? 'recolhido' : ''}` : ''} inert={celular && topoOculto}>
          <div ref={topoRef} className={`space-y-2.5 px-4 pb-3 pt-3 sm:px-6 md:space-y-3 md:pt-4 ${celular ? 'parallax' : ''}`}>
            <div className="flex flex-wrap items-end justify-between gap-2 md:gap-3">
              <div>
                <h2 className="hidden font-display text-2xl font-extrabold tracking-tight text-slate-900 md:block">Conteúdos</h2>
                <p className="text-sm text-slate-500">
                  {botaoPrazo('hoje', resumo.hoje, 'para hoje', 'text-amber-700')} · {botaoPrazo('atrasado', resumo.atrasados, resumo.atrasados === 1 ? 'atrasado' : 'atrasados', 'text-red-600')} ·{' '}
                  <b>{resumo.meus}</b> comigo
                  {filtrados.length !== dados.conteudos.length && (
                    <span className="ml-1 inline-block whitespace-nowrap rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">
                      Mostrando {filtrados.length} de {dados.conteudos.length}
                    </span>
                  )}
                </p>
                <div className="mt-1"><MetaSemana conteudos={dados.conteudos} /></div>
              </div>
              <div className="flex w-full items-center gap-2 md:w-auto">
                <div className="flex flex-1 rounded-lg bg-white p-0.5 shadow-sm md:flex-none">
                  {[['kanban', 'Kanban'], ['calendario', 'Calendário'], ['lista', 'Lista'], ['trafego', '🚀 Tráfego']].map(([id, nome]) => (
                    <button
                      key={id}
                      onClick={() => setVisao(id)}
                      aria-pressed={visao === id}
                      className={`flex-1 rounded-md px-1.5 py-2 text-sm max-[359px]:px-0 max-[359px]:text-xs md:flex-none md:px-3 md:py-1.5 ${visao === id ? 'bg-ink-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      {id === 'trafego' ? <><span aria-hidden="true" className="max-md:hidden">🚀 </span>Tráfego</> : nome}
                    </button>
                  ))}
                </div>
                {visao === 'kanban' && (
                  <button
                    onClick={trocarCompacto}
                    aria-pressed={compacto}
                    className={`hidden rounded-lg border px-3 py-1.5 text-sm md:block ${compacto ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
                    title="Cards menores, sem imagem: cabe mais na tela"
                  >
                    {compacto ? '▤ Compacto' : '▦ Compacto'}
                  </button>
                )}
                <button
                  onClick={() => setPdfPedido({ cliente: filtros.cliente })}
                  className="hidden rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 md:block"
                  title="Planejamento ou relatório em PDF para mandar ao cliente"
                >
                  📄 PDF
                </button>
                <button onClick={() => novo()} className="hidden rounded-lg bg-turbo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-turbo-700 md:block">
                  + Novo
                </button>
              </div>
            </div>
            <div className="flex gap-2 md:hidden">
              <input
                value={filtros.busca}
                onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
                placeholder="Buscar post…"
                type="search"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-turbo-600"
              />
              <button
                onClick={() => setFiltrosAbertos((v) => !v)}
                className={`relative flex items-center gap-1.5 rounded-lg border px-3 text-sm font-medium ${filtrosAbertos ? 'border-ink-900 bg-ink-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                {ICONES.filtro} Filtros
                {(filtros.cliente || filtros.responsavel || filtros.meus || filtros.prazo || filtros.periodo !== 'tudo') && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-sky-600 ring-2 ring-slate-100" />}
              </button>
              <button onClick={() => setPdfPedido({ cliente: filtros.cliente })} aria-label="PDF para o cliente" className="rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700">
                PDF
              </button>
            </div>
            <div className="hidden gap-2 md:flex md:flex-wrap">
              <input
                value={filtros.busca}
                onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
                placeholder="Buscar…"
                className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-turbo-600"
              />
              {controlesFiltro}
            </div>
          </div>
          </div>

          <Requisicoes itens={requisicoes} trafego={pedidosTrafego} eu={sessao.id} mapas={mapas} onAceitar={aceitar} onAprovarTrafego={aprovarTrafego} onVer={abrir} />
          <AvisoLimpeza conteudos={dados.conteudos} mapas={mapas} ligadaEm={dados.limpeza} onGuardar={guardarArquivos} />
          <div onScroll={aoRolar} className={`pagina-lista min-h-0 flex-1 overflow-y-auto ${visao === 'kanban' ? '' : 'max-md:pb-24'}`}>
            <div key={visao} className="area-entrar h-full">
            {visao === 'kanban' && <Kanban conteudos={filtrados.filter((c) => !anuncioForaDoKanban(c))} mapas={mapas} compacto={compacto} eu={sessao.id} ceo={Boolean(sessao.ceo)} brilho={brilho} prazo={filtros.prazo} onMover={mover} onOpen={abrir} onNovo={(status) => novo({ status })} />}
            {visao === 'calendario' && <Calendario conteudos={filtrados.filter((c) => !ehAnuncio(c))} mapas={mapas} onOpen={abrir} onNovoData={(data_publicacao) => novo({ data_publicacao })} />}
            {visao === 'lista' && <Lista conteudos={filtrados} mapas={mapas} onOpen={abrir} />}
            {visao === 'trafego' && (
              <TrafegoQuadro
                conteudos={filtrados}
                campanhas={dados.campanhas}
                clientes={dados.clientes}
                usuarios={dados.usuarios}
                mapas={mapas}
                sessao={sessao}
                onOpen={abrir}
                onPedirPeca={pedirPeca}
                onSalvarCampanha={salvarCampanha}
                onExcluirCampanha={excluirCampanha}
                onLigarCampanha={ligarCampanha}
              />
            )}
            </div>
          </div>
        </main>

        {/* Feed de atividade */}
        {feedMinimizado && !feedAberto && (
          <button
            onClick={() => minimizarFeed(false)}
            className="hidden w-11 shrink-0 flex-col items-center gap-2 border-l border-slate-200 bg-white pt-4 text-slate-500 hover:bg-slate-50 hover:text-slate-900 xl:flex"
            aria-label="Mostrar a atividade da equipe"
            title="Mostrar a atividade da equipe"
          >
            {ICONES.sino}
            <span className="text-xs font-medium [writing-mode:vertical-rl]">Atividade da equipe</span>
          </button>
        )}
        <aside
          className={`${feedAberto ? 'fixed inset-y-0 right-0 z-40 shadow-2xl' : 'hidden'} w-[88vw] max-w-80 shrink-0 overflow-y-auto border-l border-slate-200 bg-white p-4 xl:static xl:shadow-none ${feedMinimizado && !feedAberto ? '' : 'xl:block'}`}
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Atividade da equipe</h3>
            <button
              onClick={() => {
                minimizarFeed(true)
                setFeedAberto(false)
              }}
              className="hidden h-8 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 xl:flex"
              aria-label="Minimizar a atividade da equipe"
              title="Minimizar"
            >
              Minimizar ⇥
            </button>
            <button onClick={() => setFeedAberto(false)} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 active:bg-slate-100 xl:hidden" aria-label="Fechar">✕</button>
          </div>
          <Atividade
            eu={sessao.id}
            destaque={destaque}
            itens={dados.atividades}
            mapas={mapas}
            onOpenId={(id) => {
              // não abre o post: só faz o card brilhar no quadro (a pessoa abre se quiser)
              const c = dados.conteudos.find((x) => x.id === id)
              if (!c) return notificar('Esse post não existe mais.')
              setVisao('kanban')
              if (!filtrados.some((x) => x.id === id)) setFiltros((f) => ({ ...f, busca: '', cliente: '', responsavel: '', meus: false, prazo: '', periodo: 'tudo' }))
              setFeedAberto(false)
              setBrilho(null)
              setTimeout(() => setBrilho(id), 0)
              clearTimeout(brilhoTimer.current)
              brilhoTimer.current = setTimeout(() => setBrilho(null), 6000)
            }}
          />
        </aside>
      </div>
      )}
      </div>
      )}

      <ProtegeErro onFechar={() => setModal({ aberto: false, conteudo: null, padrao: {} })}>
      <ConteudoModal
        aberto={modal.aberto}
        conteudo={modal.conteudo}
        padrao={modal.padrao}
        usuarios={dados.usuarios}
        clientes={dados.clientes}
        sessao={sessao}
        mapas={mapas}
        onClose={() => !duplicando && setModal({ aberto: false, conteudo: null, padrao: {} })}
        onSalvo={aoSalvar}
        onExcluir={excluir}
        onAceitar={aceitar}
        onEntregar={entregar}
        onDevolver={devolver}
        onAprovar={aprovar}
        onTrafego={trafego}
        onCapas={carregar}
        onGuardar={guardarArquivos}
        limpeza={dados.limpeza}
        onDuplicar={(conteudo, mudou) => setDuplicando({ conteudo, mudou })}
        campanhas={dados.campanhas}
        onAgendar={pode(sessao, 'agenda') ? agendarDoConteudo : undefined}
        conteudos={dados.conteudos}
        eventos={dados.eventos}
      />
      <PdfCliente
        pedido={pdfPedido}
        clientes={dados.clientes}
        conteudos={dados.conteudos}
        notificar={notificar}
        onClose={() => setPdfPedido(null)}
        onEnviado={(cliente, tipo) => emSegundoPlano(api.logAtividade({ acao: tipo === 'publicados' ? 'gerou o PDF de publicados de' : 'gerou o PDF do planejamento de', descricao: cliente.empresa, conteudo: null }))}
      />
      <DuplicarModal pedido={duplicando} clientes={dados.clientes} onDuplicar={duplicar} onClose={() => setDuplicando(null)} onPronto={notificar} />
      </ProtegeErro>

      <Alertas
        alertas={alertas}
        eu={sessao.id}
        mapas={mapas}
        celular={celular}
        onFechar={fecharAlerta}
        onAbrir={(a) => {
          fecharAlerta(a.id)
          if (a.tipo === 'lembrete') {
            setModulo('conteudos')
            setFiltros((f) => ({ ...f, meus: true, prazo: '' }))
            return
          }
          // vai direto para a atividade no feed "Atividade da equipe"
          setModulo('conteudos')
          setFeedMinimizado(false) // só agora: não muda a preferência salva
          setFeedAberto(true)
          setDestaque(null)
          setTimeout(() => setDestaque(a.id), 0)
          setTimeout(() => setDestaque((d) => (d === a.id ? null : d)), 5000)
        }}
      />

      {modulo === 'conteudos' && <Fab rotulo="Novo post" onClick={() => novo()} />}

      <BarraInferior modulos={liberados} ativo={modulo} onTrocar={(id) => { setModulo(id); setFeedAberto(false) }} />

      {aviso && (
        <div
          key={aviso}
          className="aviso-entrar fixed bottom-4 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full bg-ink-900 px-4 py-2 text-center text-sm text-white shadow-lg"
          style={celular ? (alertas.length ? { top: 'calc(4rem + env(safe-area-inset-top))', bottom: 'auto' } : { bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }) : undefined}
        >
          {aviso}
        </div>
      )}
    </div>
  )
}

// Esqueleto da tela enquanto os dados chegam (em vez de tela vazia "piscando")
function EsqueletoTela() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pt-4 sm:px-6" role="status" aria-label="Carregando">
      <Esqueleto className="h-5 w-56" />
      <Esqueleto className="h-4 w-40" />
      <div className="mt-2 flex gap-3">
        {[0, 1, 2, 3].map((col) => (
          <div key={col} className={`w-full max-w-72 shrink-0 space-y-2 ${col ? 'max-md:hidden' : ''}`}>
            <Esqueleto className="h-4 w-24" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 rounded-xl bg-white p-3 shadow-sm">
                <Esqueleto className="h-3 w-20" />
                <Esqueleto className="h-4 w-full" />
                <Esqueleto className="h-4 w-2/3" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
