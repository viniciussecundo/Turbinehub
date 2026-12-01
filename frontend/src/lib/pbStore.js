// Modo real: conversa com o PocketBase (VITE_PB_URL). Mesma interface do demoStore.
// Acesso em 2 etapas: 1) conta Google da agência  2) perfil da pessoa + código interno.
import PocketBase from 'pocketbase'

const pb = new PocketBase(import.meta.env.VITE_PB_URL)
pb.autoCancellation(false)

const PERFIL_KEY = 'turbine-hub-perfil'
let perfilAtual = null
let sessaoToken = '' // sessão assinada pelo servidor (header X-Perfil)

const hdr = () => (sessaoToken ? { 'X-Perfil': sessaoToken } : {})
const dia = (v) => (v ? String(v).slice(0, 10) : '')
const meioDia = (v) => (v ? v.slice(0, 10) + ' 12:00:00.000Z' : '')

// Erros do servidor -> mensagens em português (e marca sessão vencida)
function erro(err, padrao) {
  const e = new Error(err?.response?.message || padrao)
  e.sessaoExpirada = err?.response?.data?.sessao === 'expirada'
  return e
}

const toPerfil = (r) => r && { id: r.id, nome: r.nome, cor: r.cor, ceo: Boolean(r.ceo), tags: r.tags || [], permissoes: r.permissoes }

const toConteudo = (r) => ({
  id: r.id,
  titulo: r.titulo,
  cliente: r.cliente,
  formato: r.formato,
  status: r.status,
  responsavel: r.responsavel,
  data_publicacao: r.data_publicacao ? r.data_publicacao.slice(0, 10) : '',
  legenda: r.legenda,
  link_drive: r.link_drive,
  link_canva: r.link_canva,
  link_post: r.link_post,
  arte: r.arte,
  collectionId: r.collectionId,
  created: r.created,
  updated: r.updated,
})

const lembrar = (p, token) => {
  perfilAtual = p
  if (token !== undefined) sessaoToken = token || ''
  if (!p) sessaoToken = ''
  try {
    p ? localStorage.setItem(PERFIL_KEY, JSON.stringify({ ...p, token: sessaoToken })) : localStorage.removeItem(PERFIL_KEY)
  } catch {}
}

const toCliente = (r) => ({ ...r, inicio: dia(r.inicio) })
const toFin = (r) => ({ ...r, vencimento: dia(r.vencimento), pago_em: dia(r.pago_em), data: dia(r.data) })

export const pbStore = {
  modo: 'pocketbase',

  // ---- Etapa 1: conta Google da agência
  async getConta() {
    if (!pb.authStore.isValid) return null
    try {
      await pb.collection('users').authRefresh()
    } catch {
      pb.authStore.clear()
      return null
    }
    return { email: pb.authStore.record.email }
  },
  async loginGoogle() {
    try {
      const { record } = await pb.collection('users').authWithOAuth2({ provider: 'google' })
      return { email: record.email }
    } catch (err) {
      const msg = String(err?.message || '')
      if (err?.status === 400 || err?.status === 403 || /create|authenticate/i.test(msg)) {
        throw new Error('Este e-mail não tem acesso. Entre com a conta Google da Turbine Tech.')
      }
      if (/provider|oauth2/i.test(msg)) throw new Error('Login com Google ainda não foi configurado no servidor.')
      throw new Error('Não foi possível entrar com o Google. Tente de novo.')
    }
  },
  async logout() {
    lembrar(null)
    pb.authStore.clear()
  },

  // ---- Etapa 2: perfis
  async listPerfis() {
    return (await pb.collection('perfis').getFullList({ sort: 'created' })).map(toPerfil)
  },
  async getPerfil() {
    if (perfilAtual) return perfilAtual
    try {
      const salvo = JSON.parse(localStorage.getItem(PERFIL_KEY) || 'null')
      if (!salvo?.token) return null
      sessaoToken = salvo.token
      // o servidor confere a sessão e devolve o perfil atualizado (funções podem ter mudado)
      const atual = toPerfil(await pb.send('/api/turbine/perfis/eu', { headers: hdr() }))
      lembrar(atual)
      return atual
    } catch {
      lembrar(null)
      return null
    }
  },
  // relê o perfil da sessão (as tags podem ter mudado)
  async atualizarPerfil() {
    if (!sessaoToken) return perfilAtual
    try {
      const p = toPerfil(await pb.send('/api/turbine/perfis/eu', { headers: hdr() }))
      lembrar(p)
      return p
    } catch {
      return perfilAtual
    }
  },
  async entrarPerfil(id, codigo) {
    try {
      const r = await pb.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: id, codigo } })
      const p = toPerfil(r)
      lembrar(p, r.token)
      return p
    } catch (err) {
      throw new Error(err?.response?.message || 'Código incorreto.')
    }
  },
  async criarPerfil(dados) {
    try {
      return toPerfil(await pb.send('/api/turbine/perfis', { method: 'POST', body: dados, headers: hdr() }))
    } catch (err) {
      throw erro(err, 'Não foi possível criar o perfil.')
    }
  },
  async editarPerfil(id, dados) {
    try {
      const p = toPerfil(await pb.send(`/api/turbine/perfis/${id}`, { method: 'PATCH', body: dados, headers: hdr() }))
      if (perfilAtual?.id === id) lembrar(p)
      return p
    } catch (err) {
      throw erro(err, 'Não foi possível salvar.')
    }
  },
  async excluirPerfil(id, autorizacao) {
    try {
      await pb.send(`/api/turbine/perfis/${id}`, { method: 'DELETE', body: { autorizacao }, headers: hdr() })
    } catch (err) {
      throw new Error(err?.response?.message || 'Não foi possível excluir.')
    }
  },
  async sairPerfil() {
    lembrar(null)
  },

  // ---- Tags (só CEOs alteram; o servidor confere)
  async listTags() {
    return pb.collection('tags').getFullList({ sort: 'ordem,created' })
  },
  async saveTag(dados, id) {
    try {
      return await pb.send(`/api/turbine/tags${id ? '/' + id : ''}`, { method: id ? 'PATCH' : 'POST', body: dados, headers: hdr() })
    } catch (err) {
      throw erro(err, 'Não foi possível salvar a tag.')
    }
  },
  async deleteTag(id) {
    try {
      await pb.send(`/api/turbine/tags/${id}`, { method: 'DELETE', headers: hdr() })
    } catch (err) {
      throw erro(err, 'Não foi possível excluir a tag.')
    }
  },

  // ---- Dados
  async listUsuarios() {
    return this.listPerfis()
  },
  async listClientes() {
    return (await pb.collection('clientes').getFullList({ sort: 'empresa' })).map(toCliente)
  },
  async createCliente(data) {
    return this.saveCliente(data)
  },
  async saveCliente(data, id) {
    const { id: _i, created, updated, collectionId, collectionName, ...body } = data
    if ('inicio' in body) body.inicio = meioDia(body.inicio)
    try {
      const r = id ? await pb.collection('clientes').update(id, body) : await pb.collection('clientes').create(body)
      return toCliente(r)
    } catch (err) {
      const campo = Object.keys(err?.response?.data || {})[0]
      throw new Error(campo === 'email' ? 'E-mail inválido.' : campo === 'link_drive' ? 'Link do Drive inválido.' : 'Não foi possível salvar o cliente.')
    }
  },

  // ---- Financeiro (só sócios; o servidor confere)
  async listFin(col) {
    try {
      return (await pb.send(`/api/turbine/fin/${col}`, { headers: hdr() })).map(toFin)
    } catch (err) {
      throw erro(err, 'Não foi possível carregar o financeiro.')
    }
  },
  async saveFin(col, data, id) {
    const fd = new FormData()
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined || v === null) continue
      if (k === 'arquivo_novo') {
        if (v) fd.append(col === 'cobrancas' ? 'comprovante' : 'arquivo', v)
      } else if (['vencimento', 'pago_em', 'data'].includes(k)) fd.append(k, meioDia(v))
      else fd.append(k, v)
    }
    try {
      const r = await pb.send(`/api/turbine/fin/${col}${id ? '/' + id : ''}`, { method: id ? 'PATCH' : 'POST', body: fd, headers: hdr() })
      return toFin(r)
    } catch (err) {
      throw erro(err, 'Não foi possível salvar.')
    }
  },
  async deleteFin(col, id) {
    try {
      await pb.send(`/api/turbine/fin/${col}/${id}`, { method: 'DELETE', headers: hdr() })
    } catch (err) {
      throw erro(err, 'Não foi possível excluir.')
    }
  },
  // abre o comprovante numa aba nova (o arquivo só sai com a sessão de sócio)
  async abrirArquivoFin(col, registro) {
    const aba = window.open('', '_blank')
    const res = await fetch(pb.buildURL(`/api/turbine/fin/${col}/${registro.id}/arquivo`), {
      headers: { Authorization: pb.authStore.token, ...hdr() },
    })
    if (!res.ok) {
      aba?.close()
      throw new Error('Não foi possível abrir o arquivo.')
    }
    const url = URL.createObjectURL(await res.blob())
    if (aba) aba.location.href = url
    else window.location.href = url
  },
  async listConteudos() {
    return (await pb.collection('conteudos').getFullList({ sort: 'data_publicacao' })).map(toConteudo)
  },
  async saveConteudo(data, id) {
    const body = { ...data }
    if (body.data_publicacao) body.data_publicacao = body.data_publicacao + ' 12:00:00.000Z'
    if (body.arte === undefined || body.arte === '') delete body.arte
    const rec = id ? await pb.collection('conteudos').update(id, body) : await pb.collection('conteudos').create(body)
    return toConteudo(rec)
  },
  async deleteConteudo(id) {
    await pb.collection('conteudos').delete(id)
  },
  arteUrl(conteudo) {
    return conteudo.arte ? pb.files.getURL({ id: conteudo.id, collectionId: conteudo.collectionId }, conteudo.arte, { thumb: '600x0' }) : ''
  },
  async listComentarios(conteudoId) {
    return pb.collection('comentarios').getFullList({ filter: pb.filter('conteudo = {:id}', { id: conteudoId }), sort: 'created' })
  },
  async addComentario(conteudoId, texto) {
    return pb.collection('comentarios').create({ conteudo: conteudoId, autor: perfilAtual?.id, texto })
  },
  async contarComentarios() {
    const out = {}
    const all = await pb.collection('comentarios').getFullList({ fields: 'conteudo' })
    all.forEach((c) => (out[c.conteudo] = (out[c.conteudo] || 0) + 1))
    return out
  },
  async listAtividades(limite = 30) {
    return (await pb.collection('atividades').getList(1, limite, { sort: '-created' })).items
  },
  async logAtividade({ acao, descricao, conteudo }) {
    await pb.collection('atividades').create({ autor: perfilAtual?.id, acao, descricao, conteudo })
  },
  subscribe(fn) {
    const cols = ['conteudos', 'comentarios', 'atividades', 'clientes', 'perfis', 'tags']
    cols.forEach((c) => pb.collection(c).subscribe('*', fn))
    return () => cols.forEach((c) => pb.collection(c).unsubscribe('*'))
  },
}
