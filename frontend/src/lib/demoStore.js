// Modo demo: guarda tudo no navegador (localStorage). Mesma interface do pbStore.
import { hojeISO } from './constants'

const KEY = 'turbine-hub-demo-v3'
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
    { id: 'u1', nome: 'Sócio 1', cor: '#ff6b1a', papeis: ['socio', 'atendimento'], codigo: '1234' },
    { id: 'u2', nome: 'Sócio 2', cor: '#0ea5e9', papeis: ['socio', 'social'], codigo: '1234' },
    { id: 'u3', nome: 'Design', cor: '#a855f7', papeis: ['design'], codigo: '1234' },
    { id: 'u4', nome: 'Sócio 3', cor: '#22c55e', papeis: ['socio', 'trafego'], codigo: '1234' },
  ]
  const cli = (o) => ({ status: 'Ativo', segmento: '', cidade: '', contato_nome: '', whatsapp: '', email: '', instagram: '', servicos: '', inicio: '', link_drive: '', observacoes: '', responsavel: '', ...o })
  const clientes = [
    cli({ id: 'c1', empresa: 'Mercado Padrão', cor: '#ff6b1a', segmento: 'Supermercado', cidade: 'Natal/RN', contato_nome: 'Seu José', whatsapp: '84999990000', instagram: '@mercadopadrao', servicos: 'Social media + Tráfego', responsavel: 'u2', inicio: somaDias(-200), link_drive: 'https://drive.google.com/drive/folders/exemplo' }),
    cli({ id: 'c2', empresa: 'Super Pac', cor: '#0ea5e9', segmento: 'Atacarejo', cidade: 'Parnamirim/RN', contato_nome: 'Carla', whatsapp: '84988887777', instagram: '@superpac', servicos: 'Tráfego pago', responsavel: 'u4', inicio: somaDias(-90) }),
    cli({ id: 'c3', empresa: 'Farmácia Super Pac', cor: '#22c55e', segmento: 'Farmácia', cidade: 'Natal/RN', servicos: 'Identidade visual + Social', responsavel: 'u3', status: 'Pausado' }),
  ]
  const mes = (dd, n = 0) => {
    const d = new Date()
    d.setMonth(d.getMonth() + n, dd)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const cob = (o) => ({ id: uid(), descricao: 'Mensalidade', status: 'aberto', pago_em: '', forma: '', comprovante: '', obs: '', ...o })
  const cobrancas = [
    cob({ cliente: 'c1', valor: 1800, vencimento: mes(5), status: 'pago', pago_em: mes(5), forma: 'Pix' }),
    cob({ cliente: 'c2', valor: 1200, vencimento: mes(10) }),
    cob({ cliente: 'c3', valor: 900, vencimento: mes(1) }),
    cob({ cliente: 'c1', valor: 1800, vencimento: mes(5, -1), status: 'pago', pago_em: mes(4, -1), forma: 'Pix' }),
    cob({ cliente: 'c2', valor: 1200, vencimento: mes(10, -1), status: 'pago', pago_em: mes(12, -1), forma: 'Boleto' }),
  ]
  const rec = (o) => ({ id: uid(), arquivo: '', obs: '', ...o })
  const recibos = [
    rec({ descricao: 'Canva Pro', categoria: 'Ferramentas e assinaturas', valor: 34.9, data: mes(3) }),
    rec({ descricao: 'DAS Simples Nacional', categoria: 'Impostos', valor: 310.5, data: mes(20) }),
    rec({ descricao: 'Adobe Creative Cloud', categoria: 'Ferramentas e assinaturas', valor: 124, data: mes(8, -1) }),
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
  return { usuarios, clientes, conteudos, atividades, comentarios, cobrancas, recibos, conta: null, sessao: null }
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
const socio = (p) => p?.papeis?.includes('socio')
const publico = ({ codigo, ...p }) => p
const PAPEIS_OK = ['socio', 'design', 'social', 'trafego', 'atendimento']
function autorizado(aut) {
  if (socio(db.usuarios.find((u) => u.id === me()))) return true
  const p = aut && db.usuarios.find((u) => u.id === aut.perfil)
  return Boolean(p && socio(p) && p.codigo === String(aut.codigo || ''))
}
function exigirSocio() {
  if (!socio(db.usuarios.find((u) => u.id === me()))) throw new Error('Somente sócios acessam o Financeiro.')
}
const paraDataURL = (f) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f) })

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
  async criarPerfil({ nome, cor, papeis, codigo, autorizacao }) {
    if (!nome?.trim()) throw new Error('Informe o nome do perfil.')
    if (!/^[0-9]{4,8}$/.test(codigo || '')) throw new Error('O código deve ter de 4 a 8 números.')
    const lista = (papeis || []).filter((x) => PAPEIS_OK.includes(x))
    const haSocio = db.usuarios.some(socio)
    if (haSocio && !autorizado(autorizacao)) throw new Error('Para criar um perfil, um sócio precisa autorizar com o código dele.')
    if (!haSocio && !lista.includes('socio')) throw new Error('O primeiro perfil precisa ser de um sócio.')
    const p = { id: uid(), nome: nome.trim(), cor, papeis: lista, codigo }
    db.usuarios.push(p)
    persist()
    return publico(p)
  },
  async editarPerfil(id, { codigo_atual, codigo_novo, autorizacao, papeis, ...dados }) {
    const i = db.usuarios.findIndex((u) => u.id === id)
    if (i < 0) throw new Error('Perfil não encontrado.')
    const r = db.usuarios[i]
    const donoOk = r.codigo === String(codigo_atual || '')
    const ok = autorizado(autorizacao) || (donoOk && socio(r))
    if (!donoOk && !ok) throw new Error('Código atual incorreto.')
    if (codigo_novo && !/^[0-9]{4,8}$/.test(codigo_novo)) throw new Error('O código deve ter de 4 a 8 números.')
    let novos = r.papeis
    if (Array.isArray(papeis)) {
      const lista = papeis.filter((x) => PAPEIS_OK.includes(x))
      const mudou = lista.length !== r.papeis.length || lista.some((x) => !r.papeis.includes(x))
      if (mudou) {
        if (!ok) throw new Error('Só um sócio pode mudar as funções de um perfil.')
        if (socio(r) && !lista.includes('socio') && db.usuarios.filter(socio).length <= 1) throw new Error('Precisa existir pelo menos um sócio.')
        novos = lista
      }
    }
    db.usuarios[i] = { ...r, ...dados, papeis: novos, ...(codigo_novo ? { codigo: codigo_novo } : {}) }
    persist()
    return publico(db.usuarios[i])
  },
  async excluirPerfil(id, autorizacao) {
    if (!autorizado(autorizacao)) throw new Error('Só um sócio pode excluir perfis.')
    const r = db.usuarios.find((u) => u.id === id)
    if (socio(r) && db.usuarios.filter(socio).length <= 1) throw new Error('Precisa existir pelo menos um sócio.')
    db.usuarios = db.usuarios.filter((u) => u.id !== id)
    if (db.sessao === id) db.sessao = null
    persist()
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
    return this.saveCliente(data)
  },
  async saveCliente(data, id) {
    if (!data.empresa?.trim() && !id) throw new Error('Informe o nome do cliente.')
    if (id) {
      const i = db.clientes.findIndex((c) => c.id === id)
      db.clientes[i] = { ...db.clientes[i], ...data, id }
      persist()
      return db.clientes[i]
    }
    const rec = { status: 'Ativo', ...data, id: uid() }
    db.clientes.push(rec)
    persist()
    return rec
  },

  // ---- Financeiro (só sócios)
  async listFin(col) {
    exigirSocio()
    const campo = col === 'cobrancas' ? 'vencimento' : 'data'
    return [...(db[col] || [])].sort((a, b) => b[campo].localeCompare(a[campo]))
  },
  async saveFin(col, data, id) {
    exigirSocio()
    const campoArq = col === 'cobrancas' ? 'comprovante' : 'arquivo'
    const { arquivo_novo, remover_arquivo, ...dados } = data
    if (dados.valor !== undefined) dados.valor = Number(dados.valor) || 0
    if (arquivo_novo) dados[campoArq] = await paraDataURL(arquivo_novo)
    else if (remover_arquivo === 'true') dados[campoArq] = ''
    if (id) {
      const i = db[col].findIndex((x) => x.id === id)
      db[col][i] = { ...db[col][i], ...dados }
      persist()
      return db[col][i]
    }
    const rec = { id: uid(), [campoArq]: '', ...(col === 'cobrancas' ? { status: 'aberto' } : {}), ...dados }
    db[col].push(rec)
    persist()
    return rec
  },
  async deleteFin(col, id) {
    exigirSocio()
    db[col] = db[col].filter((x) => x.id !== id)
    persist()
  },
  async abrirArquivoFin(col, registro) {
    exigirSocio()
    const url = registro.comprovante || registro.arquivo
    const w = window.open()
    if (w) w.document.write(`<iframe src="${url}" style="border:0;width:100%;height:100%"></iframe>`)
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
