// Teste de integração: roda contra um PocketBase real (usado no GitHub Actions).
// Uso: PB_URL=http://127.0.0.1:8090 ADMIN_EMAIL=... ADMIN_PASSWORD=... node tests/integration.mjs
import PocketBase from 'pocketbase'

const URL = process.env.PB_URL || 'http://127.0.0.1:8090'
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALHOU: ' + msg)
  console.log('✓', msg)
}

const admin = new PocketBase(URL)
admin.autoCancellation(false)
await admin.collection('_superusers').authWithPassword(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
ok(admin.authStore.isValid, 'superusuário autenticado')

// Coleções criadas pela migração
for (const nome of ['clientes', 'conteudos', 'comentarios', 'atividades']) {
  const c = await admin.collections.getOne(nome)
  ok(c.name === nome, `coleção "${nome}" existe`)
}
const users = await admin.collections.getOne('users')
ok(users.fields.some((f) => f.name === 'papeis'), 'campo "papeis" nos usuários')

// Dois membros da equipe
const mk = (email, name, papeis) =>
  admin.collection('users').create({ email, name, papeis, password: 'senha-teste-123', passwordConfirm: 'senha-teste-123', verified: true })
const u1 = await mk('social@teste.local', 'Social Media', ['criacao'])
const u2 = await mk('gestao@teste.local', 'Gestão', ['admin', 'financeiro'])

const a = new PocketBase(URL)
a.autoCancellation(false)
await a.collection('users').authWithPassword('social@teste.local', 'senha-teste-123')
const b = new PocketBase(URL)
b.autoCancellation(false)
await b.collection('users').authWithPassword('gestao@teste.local', 'senha-teste-123')
ok(a.authStore.isValid && b.authStore.isValid, 'membros fazem login')

// Fluxo do Kanban
const cli = await a.collection('clientes').create({ empresa: 'Mercado Teste', cor: '#ff6b1a' })
const post = await a.collection('conteudos').create({
  titulo: 'Ofertas de fim de semana', cliente: cli.id, formato: 'Carrossel', status: 'ideia',
  responsavel: u1.id, data_publicacao: '2026-12-05 12:00:00.000Z', link_drive: 'https://drive.google.com/x',
})
ok(post.status === 'ideia', 'conteúdo criado em Ideia')

const movido = await a.collection('conteudos').update(post.id, { status: 'postado', link_post: 'https://instagram.com/p/abc' })
ok(movido.status === 'postado', 'conteúdo movido para Postado')

await a.collection('atividades').create({ autor: u1.id, acao: 'postou', descricao: post.titulo, conteudo: post.id })
await b.collection('comentarios').create({ conteudo: post.id, autor: u2.id, texto: 'Ficou ótimo!' })

// O colega enxerga tudo
const lista = await b.collection('conteudos').getFullList()
ok(lista.length === 1 && lista[0].status === 'postado', 'colega vê o conteúdo atualizado')
const feed = await b.collection('atividades').getList(1, 10, { sort: '-created' })
ok(feed.items[0]?.acao === 'postou', 'feed de atividade registrado')
const equipe = await a.collection('users').getFullList()
ok(equipe.length === 2, 'membros veem a lista da equipe')

// Regras de segurança
let bloqueado = false
try {
  await a.collection('comentarios').create({ conteudo: post.id, autor: u2.id, texto: 'me passando por outro' })
} catch {
  bloqueado = true
}
ok(bloqueado, 'não é possível comentar em nome de outra pessoa')

const anon = new PocketBase(URL)
const anonLista = await anon.collection('conteudos').getList(1, 10).catch(() => ({ items: [] }))
ok(anonLista.items.length === 0, 'visitante sem login não vê conteúdos')

// O front-end é servido pelo PocketBase
const html = await fetch(URL + '/').then((r) => r.text())
ok(html.includes('Turbine Hub'), 'front-end servido em /')

console.log('\nTodos os testes passaram.')
