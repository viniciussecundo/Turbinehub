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
for (const nome of ['clientes', 'conteudos', 'comentarios', 'atividades', 'perfis', 'cobrancas', 'recibos']) {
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

// Primeiro perfil precisa ser de sócio; depois disso, só sócio autoriza novos perfis
ok((await falha(() => conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Ana', papeis: ['design'], codigo: '1234' } }))) === 400, 'primeiro perfil precisa ser sócio')
const bia = await conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Bia', cor: '#ff6b1a', papeis: ['socio'], codigo: '987654' } })
ok(bia.id && bia.codigo === undefined, 'perfil de sócio criado e o código não volta na resposta')
ok((await falha(() => conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Ana', papeis: ['design'], codigo: '1234' } }))) === 403, 'sem autorização de sócio não cria perfil')
ok((await falha(() => conta.send('/api/turbine/perfis', { method: 'POST', body: { nome: 'Ana', codigo: '1234', autorizacao: { perfil: bia.id, codigo: '0000' } } }))) === 403, 'autorização com código errado é recusada')
const ana = await conta.send('/api/turbine/perfis', {
  method: 'POST',
  body: { nome: 'Ana', cor: '#0ea5e9', papeis: ['design', 'admin'], codigo: '1234', autorizacao: { perfil: bia.id, codigo: '987654' } },
})
ok(ana.id && ana.papeis.join() === 'design', 'sócio autoriza novo perfil (funções inválidas são ignoradas)')

const lista = await conta.collection('perfis').getFullList()
ok(lista.length === 2 && lista.every((p) => p.codigo === undefined), 'lista de perfis não expõe códigos')

ok((await falha(() => conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: ana.id, codigo: '0000' } }))) === 400, 'código errado é recusado')
const entrou = await conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: ana.id, codigo: '1234' } })
ok(entrou.id === ana.id && entrou.codigo === undefined && entrou.token, 'entrar no perfil devolve a sessão (token)')
const tokAna = entrou.token
const eu = await conta.send('/api/turbine/perfis/eu', { headers: { 'X-Perfil': tokAna } })
ok(eu.id === ana.id, 'sessão do perfil é reconhecida pelo servidor')
ok((await falha(() => conta.send('/api/turbine/perfis/eu', { headers: { 'X-Perfil': tokAna + 'x' } }))) === 403, 'sessão adulterada é recusada (sem derrubar a conta Google)')

ok(await falha(() => conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'PATCH', body: { codigo_atual: '9999', nome: 'X' } })), 'editar perfil exige o código atual')
ok((await falha(() => conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'PATCH', body: { codigo_atual: '1234', papeis: ['socio'] } }))) === 403, 'ninguém se promove a sócio sozinho')
const editado = await conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'PATCH', body: { codigo_atual: '1234', nome: 'Ana Paula', codigo_novo: '5555' } })
ok(editado.nome === 'Ana Paula', 'perfil editado')
await conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: ana.id, codigo: '5555' } })
ok(true, 'novo código funciona')
const tokBia = (await conta.send('/api/turbine/perfis/entrar', { method: 'POST', body: { perfil: bia.id, codigo: '987654' } })).token
const resetado = await conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'PATCH', headers: { 'X-Perfil': tokBia }, body: { codigo_novo: '4321' } })
ok(resetado.id === ana.id, 'sócio redefine código esquecido de outro perfil')
ok((await falha(() => conta.send(`/api/turbine/perfis/${bia.id}`, { method: 'PATCH', body: { codigo_atual: '987654', papeis: ['design'] } }))) === 400, 'não dá para ficar sem nenhum sócio')
ok((await falha(() => conta.send(`/api/turbine/perfis/${bia.id}`, { method: 'DELETE', headers: { 'X-Perfil': tokAna } }))) === 403, 'quem não é sócio não exclui perfis')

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


// --- Clientes: ficha completa
const ficha = await conta.collection('clientes').update(cli.id, {
  responsavel: bia.id, segmento: 'Supermercado', cidade: 'Natal', contato_nome: 'Seu José', whatsapp: '(84) 99999-0000',
  instagram: '@mercadoteste', servicos: 'Social + Tráfego', inicio: '2026-01-10 12:00:00.000Z', link_drive: 'https://drive.google.com/drive/folders/abc',
})
ok(ficha.whatsapp && ficha.responsavel === bia.id, 'ficha do cliente salva (contato, responsável, Drive)')

// --- Financeiro: só sócios
const fin = (tok, path, opts = {}) => conta.send('/api/turbine/fin/' + path, { ...opts, headers: tok ? { 'X-Perfil': tok } : {} })
ok((await falha(() => fin(null, 'cobrancas'))) === 403, 'financeiro sem sessão de perfil: recusado')
ok((await falha(() => fin(tokAna, 'cobrancas'))) === 403, 'financeiro com perfil que não é sócio: recusado')
ok(await falha(() => conta.collection('cobrancas').getList(1, 1)), 'cobranças não são lidas pela API comum')
ok(await falha(() => conta.collection('recibos').getList(1, 1)), 'recibos não são lidos pela API comum')
ok(await falha(() => anon.send('/api/turbine/fin/cobrancas', { headers: { 'X-Perfil': tokBia } })), 'sessão de sócio sem a conta Google: recusado')

const cob = await fin(tokBia, 'cobrancas', { method: 'POST', body: { cliente: cli.id, descricao: 'Mensalidade dezembro', valor: 1500, vencimento: '2026-12-10 12:00:00.000Z' } })
ok(cob.id && cob.status === 'aberto' && cob.valor === 1500, 'sócio cria cobrança (começa em aberto)')
const fd = new FormData()
fd.append('status', 'pago')
fd.append('pago_em', '2026-12-09 12:00:00.000Z')
fd.append('forma', 'Pix')
fd.append('comprovante', new Blob([Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a])], { type: 'application/pdf' }), 'comprovante.pdf')
const paga = await fin(tokBia, `cobrancas/${cob.id}`, { method: 'PATCH', body: fd })
ok(paga.status === 'pago' && paga.comprovante, 'cobrança marcada como paga com comprovante anexado')
const arq = await fetch(`${URL}/api/turbine/fin/cobrancas/${cob.id}/arquivo`, { headers: { Authorization: conta.authStore.token, 'X-Perfil': tokBia } })
ok(arq.status === 200 && (await arq.text()).startsWith('%PDF'), 'sócio baixa o comprovante')
const arqAna = await fetch(`${URL}/api/turbine/fin/cobrancas/${cob.id}/arquivo`, { headers: { Authorization: conta.authStore.token, 'X-Perfil': tokAna } })
ok(arqAna.status === 403, 'quem não é sócio não baixa o comprovante')
const direto = await fetch(`${URL}/api/files/cobrancas/${cob.id}/${paga.comprovante}`)
ok(direto.status !== 200, 'link direto do arquivo não funciona (arquivo protegido)')

const rec = await fin(tokBia, 'recibos', { method: 'POST', body: { descricao: 'Canva Pro', categoria: 'Ferramentas e assinaturas', valor: 34.9, data: '2026-12-01 12:00:00.000Z' } })
ok(rec.id && rec.valor === 34.9, 'sócio registra recibo/despesa')
ok((await fin(tokBia, 'recibos')).length === 1 && (await fin(tokBia, 'cobrancas')).length === 1, 'sócio lista cobranças e recibos')
await fin(tokBia, `recibos/${rec.id}`, { method: 'DELETE' })
ok((await fin(tokBia, 'recibos')).length === 0, 'sócio exclui recibo')

// --- Excluir perfil (sócio)
await conta.send(`/api/turbine/perfis/${ana.id}`, { method: 'DELETE', headers: { 'X-Perfil': tokBia } })
ok((await conta.collection('perfis').getFullList()).length === 1, 'sócio exclui perfil')

// --- Front-end servido pelo PocketBase
const html = await fetch(URL + '/').then((r) => r.text())
ok(html.includes('Turbine Hub'), 'front-end servido em /')

console.log('\nTodos os testes passaram.')
