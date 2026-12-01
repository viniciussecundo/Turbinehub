// Modo real: conversa com o PocketBase (VITE_PB_URL). Mesma interface do demoStore.
import PocketBase from 'pocketbase'

const pb = new PocketBase(import.meta.env.VITE_PB_URL)
pb.autoCancellation(false)

const toUser = (r) => r && { id: r.id, nome: r.name || r.email, email: r.email, papeis: r.papeis || [] }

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

export const pbStore = {
  modo: 'pocketbase',
  async getSession() {
    if (!pb.authStore.isValid) return null
    try {
      await pb.collection('users').authRefresh()
    } catch {
      pb.authStore.clear()
      return null
    }
    return toUser(pb.authStore.record)
  },
  async login(email, senha) {
    const { record } = await pb.collection('users').authWithPassword(email, senha)
    return toUser(record)
  },
  async logout() {
    pb.authStore.clear()
  },
  async listUsuarios() {
    return (await pb.collection('users').getFullList({ sort: 'name' })).map(toUser)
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
    return pb.collection('comentarios').create({ conteudo: conteudoId, autor: pb.authStore.record.id, texto })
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
    await pb.collection('atividades').create({ autor: pb.authStore.record.id, acao, descricao, conteudo })
  },
  subscribe(fn) {
    const cols = ['conteudos', 'comentarios', 'atividades', 'clientes']
    cols.forEach((c) => pb.collection(c).subscribe('*', fn))
    return () => cols.forEach((c) => pb.collection(c).unsubscribe('*'))
  },
}
