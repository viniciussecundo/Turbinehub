// Modo demo: guarda tudo no navegador (localStorage). Mesma interface do pbStore.
import { hojeISO } from './constants'

const KEY = 'turbine-hub-demo-v2'
const listeners = new Set()
const uid = () => Math.random().toString(36).slice(2, 10)
const agora = () => new Date().toISOString()

const somaDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function seed() {
  // perfis de exemplo — no modo demo o código de todos é 1234
  const usuarios = [
    { id: 'u1', nome: 'Gestão', cor: '#ff6b1a', papeis: ['admin', 'financeiro'], codigo: '1234' },
    { id: 'u2', nome: 'Social Media', cor: '#0ea5e9', papeis: ['criacao'], codigo: '1234' },
    { id: 'u3', nome: 'Design e Vídeo', cor: '#a855f7', papeis: ['criacao'], codigo: '1234' },
    { id: 'u4', nome: 'Tráfego', cor: '#22c55e', papeis: ['trafego'], codigo: '1234' },
  ]
  const clientes = [
    { id: 'c1', empresa: 'Mercado Padrão', cor: '#ff6b1a' },
    { id: 'c2', empresa: 'Super Pac', cor: '#0ea5e9' },
    { id: 'c3', empresa: 'Farmácia Super Pac', cor: '#22c55e' },
  ]
  const c = (o) => ({ id: uid(), legenda: '', link_drive: '', link_canva: '', link_post: '', arte: '', created: agora(), updated: agora(), ...o })
  const conteudos = [
    c({ titulo: 'Ofertas de fim de semana', cliente: 'c1', formato: 'Carrossel', status: 'criacao', responsavel: 'u3', data_publicacao: somaDias(2) }),
    c({ titulo: 'Encarte quinzenal', cliente: 'c1', formato: 'Encarte', status: 'revisao', responsavel: 'u3', data_publicacao: somaDias(1) }),
    c({ titulo: 'Reels bastidores do açougue', cliente: 'c1', formato: 'Reels', status: 'ideia', responsavel: 'u2', data_publicacao: somaDias(6) }),
    c({ titulo: 'Dia do cliente – story', cliente: 'c2', formato: 'Story', status: 'agendado', responsavel: 'u2', data_publicacao: hojeISO() }),
    c({ titulo: 'Inauguração da farmácia', cliente: 'c3', formato: 'Feed', status: 'postado', responsavel: 'u2', data_publicacao: somaDias(-2), link_post: 'https://instagram.com' }),
    c({ titulo: 'Dicas de saúde no verão', cliente: 'c3', formato: 'Carrossel', status: 'ideia', responsavel: 'u2', data_publicacao: somaDias(9) }),
    c({ titulo: 'Hortifruti fresquinho', cliente: 'c2', formato: 'Feed', status: 'criacao', responsavel: 'u3', data_publicacao: somaDias(3) }),
  ]
  const atividades = [
    { id: uid(), autor: 'u2', acao: 'postou', descricao: 'Inauguração da farmácia', conteudo: conteudos[4].id, created: new Date(Date.now() - 2 * 3600e3).toISOString() },
    { id: uid(), autor: 'u3', acao: 'moveu para Revisão interna', descricao: 'Encarte quinzenal', conteudo: conteudos[1].id, created: new Date(Date.now() - 50 * 60e3).toISOString() },
  ]
  const comentarios = [
    { id: uid(), conteudo: conteudos[1].id, autor: 'u1', texto: 'Conferir os preços do hortifruti antes de liberar.', created: new Date(Date.now() - 30 * 60e3).toISOString() },
  ]
  return { usuarios, clientes, conteudos, atividades, comentarios, conta: null, sessao: null }
}

let db = (() => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return seed()
})()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {}
  listeners.forEach((fn) => fn())
}

const me = () => db.sessao

export const demoStore = {
  modo: 'demo',
  async getConta() {
    return db.conta
  },
  async loginGoogle() {
    db.conta = { email: 'agencia@turbine.demo' }
    persist()
    return db.conta
  },
  async logout() {
    db.conta = null
    db.sessao = null
    persist()
  },
  async listPerfis() {
    return db.usuarios.map(({ codigo, ...p }) => p)
  },
  async getPerfil() {
    const p = db.usuarios.find((u) => u.id === me())
    if (!p) return null
    const { codigo, ...pub } = p
    return pub
  },
  async entrarPerfil(id, codigo) {
    const p = db.usuarios.find((u) => u.id === id)
    if (!p || p.codigo !== String(codigo)) throw new Error('Código incorreto.')
    db.sessao = id
    persist()
    return this.getPerfil()
  },
  async criarPerfil({ nome, cor, papeis, codigo }) {
    if (!nome?.trim()) throw new Error('Informe o nome do perfil.')
    if (!/^[0-9]{4,8}$/.test(codigo || '')) throw new Error('O código deve ter de 4 a 8 números.')
    const p = { id: uid(), nome: nome.trim(), cor, papeis: papeis || [], codigo }
    db.usuarios.push(p)
    persist()
    const { codigo: _, ...pub } = p
    return pub
  },
  async editarPerfil(id, { codigo_atual, codigo_novo, ...dados }) {
    const i = db.usuarios.findIndex((u) => u.id === id)
    if (i < 0) throw new Error('Perfil não encontrado.')
    if (db.usuarios[i].codigo !== String(codigo_atual || '')) throw new Error('Código atual incorreto.')
    if (codigo_novo && !/^[0-9]{4,8}$/.test(codigo_novo)) throw new Error('O código deve ter de 4 a 8 números.')
    db.usuarios[i] = { ...db.usuarios[i], ...dados, ...(codigo_novo ? { codigo: codigo_novo } : {}) }
    persist()
    const { codigo, ...pub } = db.usuarios[i]
    return pub
  },
  async sairPerfil() {
    db.sessao = null
    persist()
  },
  async resetDemo() {
    db = seed()
    persist()
  },
  async listUsuarios() {
    return this.listPerfis()
  },
  async listClientes() {
    return [...db.clientes].sort((a, b) => a.empresa.localeCompare(b.empresa))
  },
  async createCliente(data) {
    const rec = { id: uid(), ...data }
    db.clientes.push(rec)
    persist()
    return rec
  },
  async listConteudos() {
    return db.conteudos
  },
  async saveConteudo(data, id) {
    // arte: File -> dataURL (só no demo)
    let arte = data.arte
    if (arte instanceof File) arte = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(arte) })
    if (id) {
      const i = db.conteudos.findIndex((c) => c.id === id)
      db.conteudos[i] = { ...db.conteudos[i], ...data, arte: arte === undefined ? db.conteudos[i].arte : arte, updated: agora() }
      persist()
      return db.conteudos[i]
    }
    const rec = { id: uid(), legenda: '', link_drive: '', link_canva: '', link_post: '', ...data, arte: arte ?? '', created: agora(), updated: agora() }
    db.conteudos.push(rec)
    persist()
    return rec
  },
  async deleteConteudo(id) {
    db.conteudos = db.conteudos.filter((c) => c.id !== id)
    db.comentarios = db.comentarios.filter((c) => c.conteudo !== id)
    persist()
  },
  arteUrl(conteudo) {
    return conteudo.arte || ''
  },
  async listComentarios(conteudoId) {
    return db.comentarios.filter((c) => c.conteudo === conteudoId).sort((a, b) => a.created.localeCompare(b.created))
  },
  async addComentario(conteudoId, texto) {
    const rec = { id: uid(), conteudo: conteudoId, autor: me(), texto, created: agora() }
    db.comentarios.push(rec)
    persist()
    return rec
  },
  async contarComentarios() {
    const out = {}
    db.comentarios.forEach((c) => (out[c.conteudo] = (out[c.conteudo] || 0) + 1))
    return out
  },
  async listAtividades(limite = 30) {
    return [...db.atividades].sort((a, b) => b.created.localeCompare(a.created)).slice(0, limite)
  },
  async logAtividade({ acao, descricao, conteudo }) {
    db.atividades.push({ id: uid(), autor: me(), acao, descricao, conteudo, created: agora() })
    persist()
  },
  subscribe(fn) {
    listeners.add(fn)
    const onStorage = (e) => {
      if (e.key === KEY) {
        db = JSON.parse(e.newValue)
        fn()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(fn)
      window.removeEventListener('storage', onStorage)
    }
  },
}
