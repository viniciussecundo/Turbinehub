// Teste de integração: roda contra um PocketBase real (usado no GitHub Actions).
// Uso: PB_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... TURBINE_EMAILS=... node tests/integration.mjs
import PocketBase from 'pocketbase'

const URL = process.env.PB_URL || 'http://127.0.0.1:8090'
const EMAIL_AGENCIA = (process.env.TURBINE_EMAILS || '').split(',')[0].trim().toLowerCase()
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALHOU: ' + msg)
  console.log('✓', msg)
}
const falha = async (fn) => {
  try {
    await fn()
    return false
  } catch (e) {
    return e?.status || true
  }
}
const cliente = () => {
  const c = new PocketBase(URL)
  c.autoCancellation(false)
  return c
}

const admin = cliente()
await admin.collection('_superusers').authWithPassword(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
ok(admin.authStore.isValid, 'superusuário autenticado')

// --- Estrutura
for (const nome of ['clientes', 'conteudos', 'comentarios', 'atividades', 'perfis']) {
  ok((await admin.collections.getOne(nome)).name === nome, `coleção "${nome}" existe`)
}
const users = await admin.collections.getOne('users')
ok(users.passwordAuth?.enabled === false, 'conta da agência não aceita login por senha')
ok(users.oauth2?.enabled === true && users.oauth2.providers?.some((p) => p.name === 'google'), 'login com Google configurado pelas variáveis de ambiente')
ok(users.createRule === null, 'nenhum e-mail novo consegue criar conta')
const contaRec = await admin.collection('users').getFirstListItem(admin.filter('email = {:e}', { e: EMAIL_AGENCIA }))
ok(contaRec.email === EMAIL_AGENCIA, `conta autorizada criada: ${EMAIL_AGENCIA}`)

// --- Sem a conta Google, nada aparece
const anon = cliente()
const anonPerfis = await anon.collection('perfis').getList(1, 10).catch(() => ({ items: [] }))
ok(anonPerfis.items.length === 0, 'visitante sem login não vê perfis')
ok(await falha(() => anon.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'x', codigo: '1234' } })), 'visitante não cria perfil')

// --- Conta da agência (simula o login Google)
const conta = await admin.collection('users').impersonate(contaRec.id, 3600)
conta.autoCancellation(false)
ok(conta.authStore.isValid, 'conta Google da agência autenticada')

ok(await falha(() => conta.collection('perfis').create({ nome: 'Burlando', codigo: '1234' })), 'perfil não pode ser criado direto pela API comum')
ok(await falha(() => conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Ana', codigo: '12' } })), 'código curto é recusado')

const ana = await conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Ana', cor: '#0ea5e9', papeis: ['criacao'], codigo: '1234' } })
const bia = await conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Bia', cor: '#ff6b1a', papeis: ['admin'], codigo: '987654' } })
ok(ana.id && ana.codigo === undefined, 'perfil criado e o código não volta na resposta')

const lista = await conta.collection('perfis').getFullList()
ok(lista.length === 2 && lista.every((p) => p.codigo === undefined), 'lista de perfis não expõe códigos')

ok((await falha(() => conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: ana.id, codigo: '0000' } }))) === 400, 'código errado é recusado')
const entrou = await conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: ana.id, codigo: '1234' } })
ok(entrou.id === ana.id && entrou.codigo === undefined, 'entrar no perfil com o código certo')

ok(await falha(() => conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'PATCH', body: { codigo_atual: '9999', nome: 'X' } })), 'editar perfil exige o código atual')
const editado = await conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'PATCH', body: { codigo_atual: '1234', nome: 'Ana Paula', codigo_novo: '5555' } })
ok(editado.nome === 'Ana Paula', 'perfil editado')
await conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: ana.id, codigo: '5555' } })
ok(true, 'novo código funciona')

// --- Fluxo do Kanban com perfis
const cli = await conta.collection('clientes').create({ empresa: 'Mercado Teste', cor: '#ff6b1a' })
const post = await conta.collection('conteudos').create({
  titulo: 'Ofertas de fim de semana', cliente: cli.id, formato: 'Carrossel', status: 'ideia',
  responsavel: ana.id, data_publicacao: '2026-12-05 12:00:00.000Z', link_drive: 'https://drive.google.com/x',
})
ok(post.responsavel === ana.id, 'conteúdo criado com responsável = perfil')
const movido = await conta.collection('conteudos').update(post.id, { status: 'postado', link_post: 'https://instagram.com/p/abc' })
ok(movido.status === 'postado', 'conteúdo movido para Postado')
await conta.collection('atividades').create({ autor: ana.id, acao: 'postou', descricao: post.titulo, conteudo: post.id })
await conta.collection('comentarios').create({ conteudo: post.id, autor: bia.id, texto: 'Ficou ótimo!' })
const feed = await conta.collection('atividades').getList(1, 10, { sort: '-created' })
ok(feed.items[0]?.acao === 'postou' && feed.items[0]?.autor === ana.id, 'feed registra o perfil que agiu')
ok((await conta.collection('comentarios').getFullList()).length === 1, 'comentário salvo com o perfil')

const anonConteudos = await anon.collection('conteudos').getList(1, 10).catch(() => ({ items: [] }))
ok(anonConteudos.items.length === 0, 'visitante sem login não vê conteúdos')

// --- Front-end servido pelo PocketBase
const html = await fetch(URL + '/').then((r) => r.text())
ok(html.includes('Turbine Hub'), 'front-end servido em /')

console.log('\nTodos os testes passaram.')
