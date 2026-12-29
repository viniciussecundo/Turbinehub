// Modo demo: guarda tudo no navegador (localStorage). Mesma interface do pbStore.
import { lerDinheiro } from './dinheiro'
import { podePedirAjuste } from './fluxo'
import { hojeISO } from './constants'
import { diaHub } from './gamificacao'

const KEY = 'turbine-hub-demo-v5'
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
    { id: 'u1', nome: 'Sócio 1', cor: '#ff6b1a', ceo: true, tags: ['t5'], codigo: '1234' },
    { id: 'u2', nome: 'Sócio 2', cor: '#0ea5e9', ceo: true, tags: ['t3'], codigo: '1234' },
    { id: 'u3', nome: 'Design', cor: '#a855f7', ceo: false, tags: ['t2'], codigo: '1234' },
    { id: 'u4', nome: 'Sócio 3', cor: '#22c55e', ceo: true, tags: ['t4'], codigo: '1234' },
  ]
  const tags = [
    { id: 't1', nome: 'todos', cor: '#64748b', permissoes: ['conteudos', 'agenda'], base: true, ordem: 0 },
    { id: 't2', nome: 'Design', cor: '#a855f7', permissoes: ['conteudos', 'clientes'], base: false, ordem: 1 },
    { id: 't3', nome: 'Social media', cor: '#0ea5e9', permissoes: ['conteudos', 'clientes'], base: false, ordem: 2 },
    { id: 't4', nome: 'Tráfego pago', cor: '#22c55e', permissoes: ['conteudos', 'clientes'], base: false, ordem: 3 },
    { id: 't5', nome: 'Atendimento', cor: '#eab308', permissoes: ['conteudos', 'clientes'], base: false, ordem: 4 },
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
  const ctr = (o) => ({ id: uid(), servico: '', dia: 10, inicio: '', renovacao: '', reajuste: '', situacao: 'ativo', forma: 'Pix', arquivo: '', obs: '', ...o })
  const contratos = [
    ctr({ cliente: 'c1', servico: 'Social media + Tráfego pago', valor: 1800, dia: 5, inicio: somaDias(-200), renovacao: somaDias(25), reajuste: 'IPCA a cada 12 meses' }),
    ctr({ cliente: 'c2', servico: 'Tráfego pago', valor: 1200, dia: 10, inicio: somaDias(-90), renovacao: somaDias(270) }),
  ]
  const sv = (o) => ({ situacao: 'ativo', arquivo: '', obs: '', ...o })
  const servicos = [
    sv({ id: 'plano-essencial', nome: 'Plano Essencial', tipo: 'plano', valor: 897, descricao: 'Planejamento mensal\n5 conteúdos FEED/mês\nTráfego pago (Meta)' }),
    sv({ id: 'plano-crescimento', nome: 'Plano Crescimento', tipo: 'plano', valor: 1497, descricao: 'Google Meu Negócio\n1 visita mensal para captação\n12 conteúdos FEED/mês\n3 vídeos/mês\nTráfego pago (Meta)' }),
    sv({ id: 'plano-turbo', nome: 'Plano Turbo', tipo: 'plano', valor: 1997, descricao: 'Google Meu Negócio\n2 visitas mensais\n16 conteúdos FEED/mês\n6 vídeos/mês\nTráfego avançado (Meta)' }),
    sv({ id: 'encarte', nome: 'Pacote de encartes varejo (por cliente)', tipo: 'avulso', valor: 400, descricao: 'Pacote de encartes de ofertas' }),
    sv({ id: 'encarte-personalizado', nome: 'Encarte formulado personalizado', tipo: 'avulso', valor: 70, descricao: 'A partir de R$ 70,00 por encarte' }),
    sv({ id: 'marca', nome: 'Formulação de marca', tipo: 'avulso', valor: 5000, descricao: 'Logo principal\nVariações da logo\nPaleta de cores\nTipografia' }),
    sv({ id: 'arte-extra', nome: 'Arte extra (feed/story)', tipo: 'avulso', valor: 60, descricao: '' }),
  ]
  const fx = (o) => ({ id: uid(), situacao: 'ativo', arquivo: '', obs: '', ...o })
  const fixas = [
    fx({ descricao: 'Canva Pro', categoria: 'Ferramentas e assinaturas', valor: 34.9, dia: 3 }),
    fx({ descricao: 'DAS do MEI', categoria: 'Impostos', valor: 80, dia: 20 }),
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
  const eventos = [
    { id: uid(), titulo: 'Reunião de pauta – Mercado Padrão', tipo: 'reuniao', data: somaDias(1), hora: '10:00', cliente: 'c1', responsavel: 'u1', descricao: 'Fechar o calendário do mês', link: '' },
    { id: uid(), titulo: 'Entrega do encarte quinzenal', tipo: 'entrega', data: somaDias(3), hora: '', cliente: 'c1', responsavel: 'u3', descricao: '', link: '' },
    { id: uid(), titulo: 'Gravação de Reels no Super Pac', tipo: 'gravacao', data: somaDias(5), hora: '14:30', cliente: 'c2', responsavel: 'u2', descricao: '', link: '' },
  ]
  return { usuarios, tags, clientes, conteudos, atividades, comentarios, cobrancas, recibos, contratos, fixas, servicos, finConfig: {}, eventos, conta: null, sessao: null }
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
const AREAS = ['conteudos', 'clientes', 'financeiro', 'agenda']
const MAX_CEOS = 3
const ceo = (p) => Boolean(p?.ceo)
const permissoes = (p) => {
  if (ceo(p)) return AREAS.slice()
  const ativas = db.tags.filter((t) => t.base || p.tags?.includes(t.id))
  return AREAS.filter((a) => ativas.some((t) => t.permissoes.includes(a)))
}
const publico = ({ codigo, ...p }) => ({ ...p, permissoes: permissoes(p) })
const atual = () => db.usuarios.find((u) => u.id === me())
function autorizado(aut) {
  if (ceo(atual())) return true
  const p = aut && db.usuarios.find((u) => u.id === aut.perfil)
  return Boolean(p && ceo(p) && p.codigo === String(aut.codigo || ''))
}
function exigirArea(area) {
  if (!permissoes(atual() || {}).includes(area)) throw new Error('Suas tags não liberam esta área. Fale com um CEO.')
}
function exigirCEO() {
  if (!ceo(atual())) throw new Error('Somente CEOs gerenciam tags e equipe.')
}
const tagsValidas = (l) => [...new Set((l || []).filter((id) => db.tags.some((t) => t.id === id && !t.base)))]
function definirCEO(p, quer) {
  const total = db.usuarios.filter(ceo).length
  if (quer && !ceo(p) && total >= MAX_CEOS) throw new Error(`As ${MAX_CEOS} vagas de CEO já estão ocupadas.`)
  if (!quer && ceo(p) && total <= 1) throw new Error('Precisa existir pelo menos um CEO.')
  p.ceo = Boolean(quer)
}
const nomeTag = (n) => {
  const nome = String(n || '').trim().replace(/^@/, '')
  if (!nome) throw new Error('Dê um nome para a tag.')
  if (['ceo', 'todos'].includes(nome.toLowerCase())) throw new Error('Esse nome é reservado.')
  return nome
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
    return db.usuarios.map(publico)
  },
  async getPerfil() {
    const p = db.usuarios.find((u) => u.id === me())
    return p ? publico(p) : null
  },
  async entrarPerfil(id, codigo) {
    const p = db.usuarios.find((u) => u.id === id)
    if (!p || p.codigo !== String(codigo)) throw new Error('Código incorreto.')
    db.sessao = id
    persist()
    return this.getPerfil()
  },
  // ☀️ mesma regra do servidor: o dia vira às 6h de Brasília
  async registrarPresenca() {
    const p = atual()
    if (!p) throw new Error('Entre no perfil.')
    const hoje = diaHub()
    if (p.login_dia === hoje) return { novo: false, dia: hoje, seq: p.login_seq, recorde: p.login_recorde }
    const ontem = new Date(Date.parse(hoje + 'T12:00:00Z') - 86400e3).toISOString().slice(0, 10)
    p.login_seq = p.login_dia === ontem ? (p.login_seq || 0) + 1 : 1
    p.login_recorde = Math.max(p.login_seq, p.login_recorde || 0)
    p.login_dia = hoje
    persist()
    return { novo: true, dia: hoje, seq: p.login_seq, recorde: p.login_recorde }
  },
  async criarPerfil({ nome, cor, codigo, tags, ceo: querCEO, autorizacao }) {
    if (!nome?.trim()) throw new Error('Informe o nome do perfil.')
    if (!/^[0-9]{4,8}$/.test(codigo || '')) throw new Error('O código deve ter de 4 a 8 números.')
    const primeiro = !db.usuarios.some(ceo)
    if (!primeiro && !autorizado(autorizacao)) throw new Error('Para criar um perfil, um CEO precisa autorizar com o código dele.')
    const p = { id: uid(), nome: nome.trim(), cor, tags: tagsValidas(tags), ceo: false, codigo }
    if (primeiro) p.ceo = true
    else if (querCEO) definirCEO(p, true)
    db.usuarios.push(p)
    persist()
    return publico(p)
  },
  async editarPerfil(id, { codigo_atual, codigo_novo, autorizacao, tags, ceo: querCEO, ...dados }) {
    const i = db.usuarios.findIndex((u) => u.id === id)
    if (i < 0) throw new Error('Perfil não encontrado.')
    const r = { ...db.usuarios[i] }
    const donoOk = r.codigo === String(codigo_atual || '')
    const ok = autorizado(autorizacao) || (donoOk && ceo(r))
    if (!donoOk && !ok) throw new Error('Código atual incorreto.')
    if (codigo_novo && !/^[0-9]{4,8}$/.test(codigo_novo)) throw new Error('O código deve ter de 4 a 8 números.')
    if (Array.isArray(tags)) {
      const novas = tagsValidas(tags)
      const mudou = novas.length !== r.tags.length || novas.some((x) => !r.tags.includes(x))
      if (mudou && !ok) throw new Error('Só um CEO pode dar ou tirar tags.')
      r.tags = novas
    }
    if (querCEO !== undefined && Boolean(querCEO) !== ceo(r)) {
      if (!ok) throw new Error('Só um CEO pode dar ou tirar a tag de CEO.')
      definirCEO(r, querCEO)
    }
    if (dados.nome !== undefined) r.nome = String(dados.nome).trim() || r.nome
    if (dados.cor !== undefined) r.cor = dados.cor
    if (codigo_novo) r.codigo = codigo_novo
    db.usuarios[i] = r
    persist()
    return publico(r)
  },
  async excluirPerfil(id, autorizacao) {
    if (!autorizado(autorizacao)) throw new Error('Só um CEO pode excluir perfis.')
    const r = db.usuarios.find((u) => u.id === id)
    if (ceo(r) && db.usuarios.filter(ceo).length <= 1) throw new Error('Precisa existir pelo menos um CEO.')
    const pendentes = db.conteudos.filter(
      (c) => (c.trafego?.perfil === id && c.trafego.status !== 'encerrado') || (c.status !== 'postado' && (c.envolvidos || []).some((e) => e.perfil === id && !e.feito)),
    )
    if (pendentes.length) {
      const nomes = pendentes.slice(0, 3).map((c) => `“${c.titulo}”`).join(', ')
      throw new Error(`${r.nome} ainda tem trabalho em aberto em ${nomes}${pendentes.length > 3 ? ` e mais ${pendentes.length - 3}` : ''}. Passe para outra pessoa ou conclua antes de excluir.`)
    }
    db.usuarios = db.usuarios.filter((u) => u.id !== id)
    if (db.sessao === id) db.sessao = null
    persist()
  },
  fotoUrl(p) {
    return p?.foto || ''
  },
  async salvarFoto(id, arquivo, auth = {}) {
    const r = db.usuarios.find((u) => u.id === id)
    if (!r) throw new Error('Perfil não encontrado.')
    const ok = me() === id || r.codigo === String(auth.codigo_atual || '') || autorizado(auth.autorizacao)
    if (!ok) throw new Error('Só a própria pessoa (com o código) ou um CEO troca a foto.')
    if (arquivo && arquivo.size > 3 * 1024 * 1024) throw new Error('Arquivo maior que 3 MB.')
    r.foto = arquivo ? await paraDataURL(arquivo) : ''
    persist()
    return publico(r)
  },
  async atualizarPerfil() {
    return this.getPerfil()
  },
  async listTags() {
    return [...db.tags].sort((a, b) => a.ordem - b.ordem)
  },
  async saveTag(dados, id) {
    exigirCEO()
    const perms = (dados.permissoes || []).filter((x) => AREAS.includes(x))
    if (id) {
      const t = db.tags.find((x) => x.id === id)
      if (dados.nome !== undefined && !t.base) t.nome = nomeTag(dados.nome)
      if (dados.cor !== undefined) t.cor = dados.cor
      if (Array.isArray(dados.permissoes)) t.permissoes = perms
      persist()
      return t
    }
    const t = { id: uid(), nome: nomeTag(dados.nome), cor: dados.cor || '#64748b', permissoes: perms, base: false, ordem: db.tags.length }
    db.tags.push(t)
    persist()
    return t
  },
  async deleteTag(id) {
    exigirCEO()
    if (db.tags.find((t) => t.id === id)?.base) throw new Error('A tag @todos não pode ser excluída.')
    if (['social', 'trafego'].includes(id)) throw new Error('Esta tag define um papel do fluxo e não pode ser excluída. Se quiser, mude o nome ou a cor.')
    db.tags = db.tags.filter((t) => t.id !== id)
    db.usuarios.forEach((u) => (u.tags = u.tags.filter((t) => t !== id)))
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
  async carregarTudo() {
    const perfil = await this.getPerfil()
    const perms = perfil?.permissoes || []
    const tem = (a) => perms.includes(a)
    const comentarios = {}
    db.comentarios.forEach((c) => (comentarios[c.conteudo] = (comentarios[c.conteudo] || 0) + 1))
    return {
      perfil,
      usuarios: await this.listPerfis(),
      tags: await this.listTags(),
      clientes: tem('clientes') ? await this.listClientes() : tem('conteudos') || tem('agenda') || tem('financeiro') ? (await this.listClientes()).map(({ id, empresa, cor, status }) => ({ id, empresa, cor, status })) : [],
      conteudos: tem('conteudos') ? db.conteudos : [],
      limpeza: db.limpeza || '',
      atividades: tem('conteudos') ? await this.listAtividades(100) : [],
      comentarios: tem('conteudos') ? comentarios : {},
      campanhas: tem('conteudos') ? [...(db.campanhas || [])].sort((a, b) => b.created.localeCompare(a.created)) : [],
      eventos: tem('agenda') ? [...(db.eventos || [])].filter((e) => e.escopo !== 'pessoal' || e.dono === me() || e.autor === me()).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)) : [],
    }
  },
  async saveEvento(dados, id) {
    exigirArea('agenda')
    if (!id && (!dados.titulo?.trim() || !dados.data)) throw new Error('Preencha o título e a data.')
    db.eventos ||= []
    if (id) {
      const i = db.eventos.findIndex((e) => e.id === id)
      db.eventos[i] = { ...db.eventos[i], ...dados }
      persist()
      return db.eventos[i]
    }
    const rec = { escopo: 'equipe', dono: '', feito: false, conteudo: '', ...dados, id: uid(), autor: me() }
    db.eventos.push(rec)
    persist()
    return rec
  },
  async deleteEvento(id) {
    exigirArea('agenda')
    db.eventos = db.eventos.filter((e) => e.id !== id)
    persist()
  },
  async baixarBackup() {
    exigirCEO()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }))
    a.download = 'turbine-hub-demo-backup.json'
    a.click()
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
    exigirArea('financeiro')
    const campo = { cobrancas: 'vencimento', recibos: 'data' }[col]
    const lista = [...(db[col] || [])]
    return campo ? lista.sort((a, b) => b[campo].localeCompare(a[campo])) : lista
  },
  async gerarMes(mes) {
    exigirArea('financeiro')
    for (const col of ['cobrancas', 'recibos', 'contratos', 'fixas', 'servicos']) db[col] ||= []
    const [y, m] = mes.split('-').map(Number)
    const ultimo = new Date(y, m, 0).getDate()
    const dataDo = (dia) => `${mes}-${String(Math.min(Number(dia) || 1, ultimo)).padStart(2, '0')}`
    const fimMes = `${mes}-${String(ultimo).padStart(2, '0')}`
    let cobrancas = 0
    let despesas = 0
    const puladas = []
    const comecam = []
    const usadas = new Set()
    for (const k of db.contratos) {
      if (k.situacao !== 'ativo' || (k.inicio && k.inicio > fimMes) || !db.clientes.some((c) => c.id === k.cliente)) continue
      if (db.cobrancas.some((c) => c.contrato === k.id && (c.competencia || c.vencimento).startsWith(mes))) continue
      if (k.inicio && dataDo(k.dia) < k.inicio) {
        comecam.push({ cliente: k.cliente, valor: k.valor })
        continue
      }
      const solta = db.cobrancas.find((c) => !c.contrato && !usadas.has(c.id) && c.status !== 'cancelado' && c.cliente === k.cliente && c.vencimento.startsWith(mes) && Math.abs(c.valor - k.valor) < 0.01)
      if (solta) {
        usadas.add(solta.id)
        puladas.push({ cliente: k.cliente, valor: k.valor })
        continue
      }
      db.cobrancas.push({ id: uid(), cliente: k.cliente, descricao: k.servico || 'Mensalidade', valor: k.valor, vencimento: dataDo(k.dia), status: 'aberto', pago_em: '', forma: k.forma || '', comprovante: '', obs: '', contrato: k.id, competencia: mes })
      cobrancas++
    }
    for (const x of db.fixas) {
      if (x.situacao !== 'ativo' || db.recibos.some((r) => r.fixa === x.id && (r.competencia || r.data).startsWith(mes))) continue
      db.recibos.push({ id: uid(), descricao: x.descricao, categoria: x.categoria, valor: x.valor, data: dataDo(x.dia), arquivo: '', obs: '', fixa: x.id, competencia: mes })
      despesas++
    }
    persist()
    return { cobrancas, despesas, puladas, comecam }
  },
  async getFinConfig() {
    exigirArea('financeiro')
    return { ...(db.finConfig || {}) }
  },
  async saveFinConfig(dados) {
    exigirArea('financeiro')
    db.finConfig = { ...(db.finConfig || {}), ...dados }
    persist()
    return db.finConfig
  },
  async getEstrategia() {
    exigirArea('financeiro')
    if (!ceo(atual())) throw new Error('Somente CEOs veem a estratégia de distribuição.')
    return {
      pct_socios: 40, pct_reserva: 30, pct_reinvest: 30, pct_impostos: 0, dia_retirada: 10, reserva_guardada: 0, apos_meta: 'socios', revisado_em: '', limites: {},
      ...(db.estrategia || {}),
      movimentos: [...(db.movimentos || [])].sort((a, b) => b.data.localeCompare(a.data)),
      objetivos: [...(db.objetivos || [])].sort((a, b) => Boolean(a.feito_em) - Boolean(b.feito_em) || a.ordem - b.ordem),
    }
  },
  async saveEstrategia(dados) {
    const { movimentos, objetivos, ...atualEst } = await this.getEstrategia()
    const final = { ...atualEst, ...dados }
    if (final.pct_socios + final.pct_reserva + final.pct_reinvest + (final.pct_impostos || 0) !== 100) {
      throw new Error('As porcentagens (sócios, reserva, reinvestimento e impostos) precisam somar 100%.')
    }
    db.estrategia = final
    persist()
    return { ...final, movimentos, objetivos }
  },
  async addMovimento(dados) {
    await this.getEstrategia()
    if (!(Number(dados.valor) > 0)) throw new Error('Informe um valor maior que zero.')
    const m = { id: uid(), descricao: '', mes: '', ...dados, valor: Number(dados.valor), autor: atual().id }
    ;(db.movimentos ||= []).push(m)
    persist()
    return m
  },
  async delMovimento(id) {
    await this.getEstrategia()
    db.movimentos = (db.movimentos || []).filter((m) => m.id !== id)
    persist()
  },
  async guardarMes({ mes, ...v }) {
    await this.getEstrategia()
    db.movimentos = (db.movimentos || []).filter((m) => m.mes !== mes)
    for (const pote of ['reserva', 'reinvest', 'impostos']) {
      const valor = Math.round(Number(v[pote] || 0) * 100) / 100
      if (valor > 0) db.movimentos.push({ id: uid(), pote, sentido: 'entrada', valor, descricao: `Divisão de ${mes}`, data: `${mes}-01`, mes, autor: atual().id })
    }
    persist()
  },
  async saveObjetivo(dados, id) {
    await this.getEstrategia()
    db.objetivos ||= []
    if (id) {
      const o = db.objetivos.find((x) => x.id === id)
      Object.assign(o, dados)
      persist()
      return o
    }
    const o = { id: uid(), prazo: '', feito_em: '', ordem: db.objetivos.length, ...dados, valor: Number(dados.valor) }
    db.objetivos.push(o)
    persist()
    return o
  },
  async delObjetivo(id) {
    await this.getEstrategia()
    db.objetivos = (db.objetivos || []).filter((o) => o.id !== id)
    persist()
  },
  async concluirObjetivo(id, dados = {}) {
    await this.getEstrategia()
    const o = (db.objetivos || []).find((x) => x.id === id)
    const hoje = dados.data || new Date().toISOString().slice(0, 10)
    o.feito_em = hoje
    const valor = dados.valor === undefined ? o.valor : Number(dados.valor)
    if (valor > 0) (db.movimentos ||= []).push({ id: uid(), pote: 'reinvest', sentido: 'saida', valor, descricao: `Objetivo: ${o.nome}`, data: hoje, mes: '', autor: atual().id })
    persist()
    return o
  },
  async importarFin({ cobrancas = [], recibos = [] }) {
    exigirArea('financeiro')
    const k = (...p) => p.map((x) => String(x ?? '').trim().toLowerCase()).join('|')
    // igual ao servidor: linhas iguais na planilha são lançamentos diferentes (vez = 0, 1, 2…)
    const contar = (l) => l.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())
    const jaCob = contar((db.cobrancas || []).map((x) => k(x.cliente, x.vencimento, x.valor, x.descricao)))
    const jaRec = contar((db.recibos || []).map((x) => k(x.data, x.valor, x.descricao)))
    let repetidos = 0
    let nCob = 0
    let nRec = 0
    for (const { vez = 0, ...x } of cobrancas) {
      if (vez < (jaCob.get(k(x.cliente, x.vencimento, x.valor, x.descricao)) || 0)) { repetidos++; continue }
      ;(db.cobrancas ||= []).push({ id: uid(), status: 'pago', forma: 'Pix', pago_em: x.vencimento, comprovante: '', obs: 'Importado', contrato: '', ...x })
      nCob++
    }
    for (const { vez = 0, ...x } of recibos) {
      if (vez < (jaRec.get(k(x.data, x.valor, x.descricao)) || 0)) { repetidos++; continue }
      ;(db.recibos ||= []).push({ id: uid(), categoria: 'Outros', arquivo: '', obs: 'Importado', fixa: '', ...x })
      nRec++
    }
    persist()
    return { cobrancas: nCob, recibos: nRec, repetidos }
  },
  async saveFin(col, data, id) {
    exigirArea('financeiro')
    const campoArq = col === 'cobrancas' ? 'comprovante' : 'arquivo'
    db[col] ||= []
    const { arquivo_novo, remover_arquivo, ...dados } = data
    if (dados.valor !== undefined) dados.valor = Number(dados.valor) || 0
    if (dados.dia !== undefined) dados.dia = Number(dados.dia) || 1
    if (col === 'contratos' && dados.itens !== undefined) {
      dados.itens = typeof dados.itens === 'string' ? JSON.parse(dados.itens || '[]') : dados.itens
      dados.itens = dados.itens.map((i) => ({ ...i, qtd: Number(i.qtd) || 1, valor: Number(i.valor) || 0 }))
      if (dados.itens.length) dados.valor = Math.round(dados.itens.reduce((t, i) => t + i.qtd * i.valor, 0) * 100) / 100
    }
    if (arquivo_novo) dados[campoArq] = await paraDataURL(arquivo_novo)
    else if (remover_arquivo === 'true') dados[campoArq] = ''
    if (id) {
      const i = db[col].findIndex((x) => x.id === id)
      db[col][i] = { ...db[col][i], ...dados }
      persist()
      return db[col][i]
    }
    const padrao = col === 'cobrancas' ? { status: 'aberto' } : col === 'contratos' || col === 'fixas' ? { situacao: 'ativo' } : {}
    const rec = { id: uid(), [campoArq]: '', ...padrao, ...dados }
    if (rec.contrato) rec.competencia = rec.vencimento.slice(0, 7)
    db[col].push(rec)
    persist()
    return rec
  },
  async deleteFin(col, id) {
    exigirArea('financeiro')
    db[col] = db[col].filter((x) => x.id !== id)
    persist()
  },
  async abrirArquivoFin(col, registro) {
    exigirArea('financeiro')
    const url = registro.comprovante || registro.arquivo
    const w = window.open()
    if (w) w.document.write(`<iframe src="${url}" style="border:0;width:100%;height:100%"></iframe>`)
  },
  async listConteudos() {
    return db.conteudos
  },
  async saveConteudo(data, id) {
    // arquivos: File -> dataURL (só no demo; vídeos grandes podem não caber no navegador)
    const dados = { ...data }
    for (const k of ['arte', 'bruto', 'resultado']) {
      if (dados[k] instanceof File) dados[k] = await paraDataURL(dados[k])
      else if (dados[`remover_${k}`] === 'true') dados[k] = dados[`capa_${k}`] = ''
      else delete dados[k]
      delete dados[`remover_${k}`]
    }
    // aceite: igual ao servidor (mantém o anterior; quem marca a si mesmo já aceita)
    if (dados.envolvidos) {
      const antes = id ? db.conteudos.find((c) => c.id === id)?.envolvidos || [] : []
      dados.envolvidos = dados.envolvidos.filter((e) => e.perfil).map((e) => {
        const a = antes.find((x) => x.id && x.id === e.id)
        e = { ...e, id: e.id || uid() }
        const feito = Boolean(a?.feito)
        return { ...e, paralelo: Boolean(e.paralelo), feito, aceito: a?.aceito || antes.find((x) => x.perfil === e.perfil && x.aceito)?.aceito || (e.perfil === me() ? agora() : ''), entregue: feito ? a.entregue || '' : '', nota: feito ? a?.nota || '' : '', ajuste: a?.ajuste || '' }
      })
    }
    if (id) {
      const i = db.conteudos.findIndex((c) => c.id === id)
      db.conteudos[i] = { ...db.conteudos[i], ...dados, updated: agora() }
      persist()
      return db.conteudos[i]
    }
    const rec = { id: uid(), legenda: '', link_drive: '', link_canva: '', link_post: '', link_bruto: '', link_resultado: '', envolvidos: [], arte: '', bruto: '', resultado: '', ...dados, created: agora(), updated: agora() }
    db.conteudos.push(rec)
    persist()
    return rec
  },
  async aceitarDemanda(id) {
    const c = db.conteudos.find((x) => x.id === id)
    const minhas = (c?.envolvidos || []).filter((e) => e.perfil === me())
    if (!minhas.length) throw new Error('Você não está nesta demanda.')
    for (const e of minhas) e.aceito ||= agora()
    persist()
    return c
  },
  // fluxo de produção (mesmas regras do servidor)
  async entregarEtapa(id, { etapa, perfil, nota = '' } = {}) {
    const c = db.conteudos.find((x) => x.id === id)
    const lista = c?.envolvidos || []
    const i = etapa ? lista.findIndex((e) => e.id === etapa) : lista.findIndex((e) => e.perfil === (perfil || me()) && !e.feito)
    if (i < 0) throw new Error('Etapa não encontrada nesta demanda.')
    if (lista[i].perfil !== me() && c.responsavel !== me()) throw new Error('Só a própria pessoa ou quem posta entrega esta etapa.')
    const e = lista[i]
    if (!e.feito) Object.assign(e, { feito: true, entregue: agora(), nota: String(nota).trim(), ajuste: '', aceito: e.aceito || agora() })
    c.status = statusAposFluxo(c.status, lista)
    c.updated = agora()
    persist()
    // mesma regra do servidor: etapas que correm juntas formam um grupo
    const gs = []
    lista.forEach((x, k) => (k > 0 && x.paralelo ? gs[gs.length - 1].push(k) : gs.push([k])))
    const grupo = gs.find((g) => g.includes(i))
    const aguardando = [...new Set(grupo.filter((k) => !lista[k].feito).map((k) => lista[k].perfil))]
    const prox = gs.map((g) => g.filter((k) => !lista[k].feito)).find((g) => g.length) || []
    const proximos = aguardando.length ? [] : [...new Set(prox.map((k) => lista[k].perfil))]
    return { conteudo: c, proximo: proximos[0] || '', proximos, aguardando, pronto: lista.every((x) => x.feito) }
  },
  async devolverEtapa(id, etapa, motivo, perfil) {
    const c = db.conteudos.find((x) => x.id === id)
    const e = etapa ? c?.envolvidos?.find((x) => x.id === etapa) : c?.envolvidos?.findLast((x) => x.perfil === perfil && x.feito)
    if (!e) throw new Error('Essa pessoa não tem etapa nesta demanda.')
    const quem = db.usuarios.find((u) => u.id === me())
    if (!podePedirAjuste(c, { ...publico(quem), ceo: ceo(quem) })) throw new Error('Só quem posta, quem está no fluxo (antes de agendar) ou um CEO pede ajuste.')
    if (!String(motivo || '').trim()) throw new Error('Escreva o que precisa ajustar.')
    Object.assign(e, { feito: false, entregue: '', ajuste: String(motivo).trim() })
    if (c.trafego?.anuncio && c.trafego.status === 'aprovado') Object.assign(c.trafego, { status: 'producao', aprovado_em: '' })
    c.status = statusAposFluxo(c.status, c.envolvidos)
    c.updated = agora()
    persist()
    return c
  },
  async deleteConteudo(id) {
    db.conteudos = db.conteudos.filter((c) => c.id !== id)
    db.comentarios = db.comentarios.filter((c) => c.conteudo !== id)
    for (const e of db.eventos || []) if (e.conteudo === id) e.conteudo = ''
    persist()
  },
  arquivoUrl(conteudo, campo) {
    return conteudo?.[campo] || ''
  },
  async enviarArquivo(id, campo, arquivo) {
    const c = db.conteudos.find((x) => x.id === id)
    if (!c) throw new Error('Conteúdo não encontrado.')
    c[campo] = await paraDataURL(arquivo)
    c[`capa_${campo}`] = ''
    persist()
    return { ...c }
  },
  async addAnexo(id, campo, arquivo) {
    const c = db.conteudos.find((x) => x.id === id)
    if (!c) throw new Error('Conteúdo não encontrado.')
    const a = { id: uid(), conteudo: id, campo, nome: arquivo.name, tipo: arquivo.type, tamanho: arquivo.size, autor: me(), created: agora(), src: await paraDataURL(arquivo) }
    c.anexos = [...(c.anexos || []), a]
    persist()
    const { src, ...resto } = a
    return { ...resto, src }
  },
  async deleteAnexo(id, aid) {
    const c = db.conteudos.find((x) => x.id === id)
    if (c) c.anexos = (c.anexos || []).filter((a) => a.id !== aid)
    persist()
  },
  anexoUrl(_c, a) {
    return a?.src || ''
  },
  // capas: guardadas junto (a demonstração não tem servidor)
  capaUrl: (c, campo) => c?.[`capa_${campo}`] || '',
  capaAnexoUrl: (_c, a) => a?.capa || '',
  async enviarCapa(c, campo, capa) {
    const r = db.conteudos.find((x) => x.id === c.id)
    if (!r || r[campo] !== c[campo]) throw new Error('Este arquivo já foi trocado.')
    r[`capa_${campo}`] = await paraDataURL(capa)
    persist()
    return { capa: r[`capa_${campo}`] }
  },
  async enviarCapaAnexo(id, aid, capa) {
    const a = db.conteudos.find((x) => x.id === id)?.anexos?.find((x) => x.id === aid)
    if (!a) throw new Error('Arquivo não encontrado.')
    a.capa = await paraDataURL(capa)
    persist()
    return { ...a }
  },
  // 🚀 Tráfego (mesmas regras do servidor, sem a checagem de tags)
  async mandarTrafego(id, { perfil, canais = [], verba = '', recado = '' }) {
    const c = db.conteudos.find((x) => x.id === id)
    if (!c) throw new Error('Conteúdo não encontrado.')
    if (!['agendado', 'postado'].includes(c.status)) throw new Error('Mande para o tráfego depois de aprovar e agendar o post.')
    if (c.trafego && !['aguardando', 'ajuste'].includes(c.trafego.status)) throw new Error('O tráfego já aprovou este post.')
    const lista = canais.filter((x) => ['Meta Ads', 'Google Ads', 'Impulsionar'].includes(x))
    if (!perfil) throw new Error('Escolha quem cuida do tráfego.')
    if (!lista.length) throw new Error('Escolha pelo menos uma opção: Meta Ads, Google Ads ou Impulsionar.')
    const v = verba === '' || verba == null ? '' : lerDinheiro(verba)
    c.trafego = { status: 'aguardando', perfil, canais: lista, verba: v, recado: String(recado).trim(), pedido_por: me(), pedido_em: agora(), ajuste: '', aprovado_em: '', no_ar_em: '', encerrado_em: '', link: '', inicio: '', fim: '' }
    c.updated = agora()
    persist()
    return c
  },
  async tirarTrafego(id) {
    const c = db.conteudos.find((x) => x.id === id)
    if (c?.trafego?.anuncio) throw new Error('Esta peça foi pedida pelo tráfego: para desistir, exclua a demanda.')
    if (c?.trafego?.status === 'no_ar') throw new Error('O anúncio está no ar: peça para encerrar antes de tirar.')
    if (c) c.trafego = null
    persist()
    return c
  },
  async acaoTrafego(id, acao, dados = {}) {
    const c = db.conteudos.find((x) => x.id === id)
    const t = c?.trafego
    const passos = { aprovar: ['aguardando', 'producao'], ajuste: ['aguardando', 'aprovado'], no_ar: ['aprovado'], encerrar: ['aprovado', 'no_ar'], campanha: ['producao', 'aguardando', 'ajuste', 'aprovado', 'no_ar', 'encerrado'] }
    if (!t) throw new Error('Este post não foi mandado para o tráfego.')
    if (!passos[acao]?.includes(t.status)) throw new Error('Esta ação não vale para a etapa atual do tráfego.')
    if (t.anuncio && acao === 'ajuste') throw new Error('Peça o ajuste na etapa do fluxo de produção.')
    if (acao === 'aprovar' && t.status === 'producao' && !(c.envolvidos || []).every((e) => e.feito)) throw new Error('A peça ainda está em produção: aprove depois que todas as etapas forem entregues.')
    if (acao === 'campanha') t.campanha = dados.campanha || ''
    if (acao === 'aprovar') Object.assign(t, { status: 'aprovado', aprovado_em: agora(), ajuste: '' })
    if (acao === 'ajuste') {
      if (!String(dados.motivo || '').trim()) throw new Error('Escreva o que precisa ajustar.')
      Object.assign(t, { status: 'ajuste', ajuste: String(dados.motivo).trim(), aprovado_em: '' })
    }
    if (acao === 'no_ar') Object.assign(t, { status: 'no_ar', no_ar_em: agora(), link: dados.link || '', inicio: dados.inicio || '', fim: dados.fim || '' })
    if (acao === 'encerrar') Object.assign(t, { status: 'encerrado', encerrado_em: agora() })
    c.updated = agora()
    persist()
    return c
  },
  async pedirPeca({ titulo, cliente, formato = 'Feed', prazo, briefing = '', link_drive = '', objetivo = '', perfil, canais = [], campanha = '', tarefa = '' }) {
    if (!String(titulo || '').trim() || !cliente || !prazo) throw new Error('Preencha o título, o cliente e o prazo.')
    if (!perfil) throw new Error('Escolha quem vai fazer a peça.')
    const lista = canais.filter((x) => ['Meta Ads', 'Google Ads', 'Impulsionar'].includes(x))
    if (!lista.length) throw new Error('Escolha pelo menos uma opção: Meta Ads, Google Ads ou Impulsionar.')
    const t = agora()
    const c = {
      id: uid(), titulo: String(titulo).trim(), cliente, formato, status: 'ideia', responsavel: me(), data_publicacao: prazo, legenda: briefing, link_drive,
      arte: '', bruto: '', resultado: '', anexos: [], created: t, updated: t,
      envolvidos: [{ id: uid(), perfil, tarefa: String(tarefa).trim() || 'Peça para anúncio', feito: false, entrega: prazo, aceito: perfil === me() ? t : '', entregue: '', nota: '', ajuste: '', paralelo: false }],
      trafego: { status: 'producao', anuncio: true, perfil: me(), canais: lista, verba: '', recado: '', objetivo, campanha, pedido_por: me(), pedido_em: t, ajuste: '', aprovado_em: '', no_ar_em: '', encerrado_em: '', link: '', inicio: '', fim: '' },
    }
    db.conteudos.push(c)
    persist()
    return c
  },
  // 🗑️ limpeza automática: na demonstração só o 📌 funciona de verdade
  async guardarArquivos(id, guardar) {
    const c = db.conteudos.find((x) => x.id === id)
    if (!c) throw new Error('Conteúdo não encontrado.')
    c.guardar = guardar
    persist()
    return c
  },
  async getLimpeza() {
    exigirCEO()
    return { ligada: db.limpeza || '', bytes: 0, limite: 10e9, por_vez: 15, lista: [] }
  },
  async limparArquivos({ ligar }) {
    exigirCEO()
    db.limpeza = ligar ? hojeISO() : ''
    persist()
    return { limpos: 0, ligada: db.limpeza }
  },
  async duplicarConteudo(id, { cliente, arquivos }) {
    const o = db.conteudos.find((x) => x.id === id)
    if (!o) throw new Error('Conteúdo não encontrado.')
    if (!cliente) throw new Error('Escolha o cliente da cópia.')
    const t = agora()
    const hoje = hojeISO()
    const futura = (d) => (d && d >= hoje ? d : '')
    const semArquivos = Object.fromEntries(['arte', 'bruto', 'resultado'].flatMap((k) => [[k, ''], [`capa_${k}`, '']]))
    const c = {
      ...o, ...(arquivos ? {} : semArquivos), id: uid(), cliente, status: 'ideia', link_post: '', data_publicacao: futura(o.data_publicacao), created: t, updated: t,
      envolvidos: (o.envolvidos || []).map((e) => ({ ...e, id: uid(), feito: false, entrega: futura(e.entrega), aceito: e.perfil === me() ? t : '', entregue: '', nota: '', ajuste: '' })),
      anexos: arquivos ? (o.anexos || []).map((a) => ({ ...a, id: uid() })) : [],
      trafego: o.trafego?.anuncio
        ? { ...o.trafego, status: 'producao', verba: '', recado: '', campanha: '', pedido_por: me(), pedido_em: t, ajuste: '', aprovado_em: '', no_ar_em: '', encerrado_em: '', link: '', inicio: '', fim: '' }
        : null,
    }
    db.conteudos.push(c)
    persist()
    return c
  },
  async saveCampanha(dados, id) {
    db.campanhas ||= []
    if (!id && !String(dados.nome || '').trim()) throw new Error('Preencha o campo "Nome da campanha".')
    if (dados.inicio && dados.fim && dados.fim < dados.inicio) throw new Error('O fim da campanha vem antes do início.')
    const num = (x) => (x === undefined ? undefined : x === '' || x === null ? null : lerDinheiro(x))
    const limpo = { ...dados }
    for (const k of ['verba', 'verba_dia']) if (dados[k] !== undefined) limpo[k] = num(dados[k])
    if (id) {
      const k = db.campanhas.find((x) => x.id === id)
      Object.assign(k, limpo, { updated: agora() })
      persist()
      return k
    }
    const k = { status: 'planejando', canais: [], verba: null, verba_dia: null, cliente: '', objetivo: '', inicio: '', fim: '', notas: '', ...limpo, id: uid(), autor: me(), created: agora(), updated: agora() }
    db.campanhas.push(k)
    persist()
    return k
  },
  async deleteCampanha(id) {
    db.campanhas = (db.campanhas || []).filter((x) => x.id !== id)
    for (const c of db.conteudos) if (c.trafego?.campanha === id) c.trafego.campanha = ''
    persist()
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
    return db.atividades.filter((a) => !a.privada || a.autor === me() || (a.para || []).includes(me())).sort((a, b) => b.created.localeCompare(a.created)).slice(0, limite)
  },
  async logAtividade({ acao, descricao, conteudo, para = [], privada = false }) {
    db.atividades.push({ privada, id: uid(), autor: me(), acao, descricao, conteudo, para: [...new Set(para)].filter((id) => id !== me()), created: agora() })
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

function statusAposFluxo(status, lista) {
  const tudo = lista.length > 0 && lista.every((e) => e.feito)
  if (tudo && ['ideia', 'criacao'].includes(status)) return 'revisao'
  if (!tudo && lista.some((e) => e.feito) && status === 'ideia') return 'criacao'
  if (!tudo && ['revisao', 'agendado'].includes(status)) return 'criacao'
  return status
}
