// Modo real: conversa com o PocketBase (VITE_PB_URL). Mesma interface do demoStore.
// Acesso em 2 etapas: 1) conta Google da agência  2) perfil da pessoa + código interno.
import PocketBase from 'pocketbase'

const pb = new PocketBase(import.meta.env.VITE_PB_URL)
pb.autoCancellation(false)

const PERFIL_KEY = 'turbine-hub-perfil'
let perfilAtual = null

const toPerfil = (r) => r && { id: r.id, nome: r.nome, cor: r.cor, papeis: r.papeis || [] }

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

const lembrar = (p) => {
  perfilAtual = p
  try {
    p ? localStorage.setItem(PERFIL_KEY, JSON.stringify(p)) : localStorage.removeItem(PERFIL_KEY)
  } catch {}
}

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
      if (!salvo) return null
      const atual = toPerfil(await pb.collection('perfis').getOne(salvo.id))
      lembrar(atual)
      return atual
    } catch {
      lembrar(null)
      return null
    }
  },
  async entrarPerfil(id, codigo) {
    try {
      const r = await pb.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: id, codigo } })
      const p = toPerfil(r)
      lembrar(p)
      return p
    } catch (err) {
      throw new Error(err?.response?.message || 'Código incorreto.')
    }
  },
  async criarPerfil(dados) {
    try {
      return toPerfil(await pb.send('/api/turbine/perfis', { method: 'POST', body: dados }))
    } catch (err) {
      throw new Error(err?.response?.message || 'Não foi possível criar o perfil.')
    }
  },
  async editarPerfil(id, dados) {
    try {
      const p = toPerfil(await pb.send(`/api/turbine/perfis/${id}`, { method: 'PATCH', body: dados }))
      if (perfilAtual?.id === id) lembrar(p)
      return p
    } catch (err) {
      throw new Error(err?.response?.message || 'Não foi possível salvar.')
    }
  },
  async sairPerfil() {
    lembrar(null)
  },

  // ---- Dados
  async listUsuarios() {
    return this.listPerfis()
  },
  async listClientes() {
    return pb.collection('clientes').getFullList({ sort: 'empresa' })
  },
  async createCliente(data) {
    return pb.collection('clientes').create(data)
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
    const cols = ['conteudos', 'comentarios', 'atividades', 'clientes', 'perfis']
    cols.forEach((c) => pb.collection(c).subscribe('*', fn))
    return () => cols.forEach((c) => pb.collection(c).unsubscribe('*'))
  },
}
