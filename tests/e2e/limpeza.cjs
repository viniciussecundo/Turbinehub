// Limpeza automática: aviso de 7 dias, 📌, confirmação do CEO e o "foi removido em". Usa os dados do fluxo-completo.
// O tempo anda no navegador (clock) e no servidor (?hoje=, só com DEV_LOGIN).
const { chromium, devices } = require('playwright')
const B = 'http://127.0.0.1:8788'
const SAIDA = process.env.SAIDA || require('os').tmpdir()
const ARQ = process.env.ARQUIVOS_TESTE || require('path').join(__dirname, 'arquivos')
const fs = require('fs')
const ok = (c, m) => {
  if (!c) throw new Error('✗ ' + m)
  console.log('✓', m)
}
const DIA = 86400e3
const iso = (n) => new Date(Date.now() - 3 * 3600e3 + n * DIA).toISOString().slice(0, 10)
;(async () => {
  const nav = await chromium.launch()
  const erros = []
  const entrar = async (dias, op = {}) => {
    const p = await (await nav.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 }, ...op })).newPage()
    p.on('pageerror', (e) => erros.push(e.message))
    await p.clock.setFixedTime(Date.now() + dias * DIA)
    await p.route(/\/api\/(limpeza|conteudos\/[^/]+\/guardar)$/, (r) => r.continue({ url: `${r.request().url()}?hoje=${iso(dias)}` }))
    await p.request.post(B + '/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    await p.goto(B + '/')
    await p.getByRole('button', { name: /Bia/ }).first().click()
    await p.getByLabel('Código', { exact: true }).fill('987654')
    await p.getByRole('button', { name: 'Entrar', exact: true }).click()
    await p.getByRole('button', { name: 'Conteúdos' }).filter({ visible: true }).first().waitFor()
    return p
  }
  const p = await entrar(61)
  const post = (await (await p.request.get(B + '/api/tudo')).json()).conteudos.find((c) => c.titulo === 'Encarte da semana')
  const video = await p.request.post(`${B}/api/conteudos/${post.id}/anexos?campo=bruto&nome=video.webm`, { data: fs.readFileSync(ARQ + '/video.webm'), headers: { 'content-type': 'video/webm' } })
  ok(video.ok(), 'post com arte e vídeo')
  const outro = await (await p.request.post(B + '/api/conteudos', { data: { titulo: 'Post para guardar', cliente: post.cliente } })).json()
  await p.request.post(`${B}/api/conteudos/${outro.id}/arquivo/arte?nome=logo.png`, { data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), headers: { 'content-type': 'image/png' } })
  for (const id of [post.id, outro.id]) ok((await p.request.patch(`${B}/api/conteudos/${id}`, { data: { status: 'postado', data_publicacao: iso(0) } })).ok(), 'postado')

  // CEO confere a lista, guarda um e limpa o outro
  await p.goto(B + '/#equipe')
  await p.reload()
  const espaco = p.getByRole('region', { name: 'Espaço dos arquivos' })
  await espaco.getByRole('button', { name: 'Conferir e ligar' }).click()
  const j = p.getByRole('dialog', { name: 'Ligar a limpeza automática' })
  await j.getByText('Post para guardar').waitFor()
  await p.screenshot({ path: SAIDA + '/limpeza-ceo.png' })
  await j.getByRole('button', { name: 'Guardar para sempre: Post para guardar' }).click()
  await j.getByText('Post para guardar').waitFor({ state: 'detached' })
  ok(true, '📌 tira o post da lista na hora')
  await j.getByRole('button', { name: /Apagar arquivos de 1 post/ }).click()
  await j.waitFor({ state: 'detached' })
  await espaco.getByText('Limpeza ligada').waitFor()
  const depois = (await (await p.request.get(B + '/api/tudo')).json()).conteudos
  const limpo = depois.find((c) => c.id === post.id)
  ok(!limpo.arte && limpo.capa_arte && limpo.anexos[0].removido_em && limpo.anexos[0].capa, 'arquivos saíram e as capas (feitas antes) ficaram')
  ok(depois.find((c) => c.id === outro.id).arte, 'o guardado continua com o arquivo')
  await p.screenshot({ path: SAIDA + '/limpeza-equipe.png' })

  // histórico na ficha e no card
  await p.goto(B + '/#conteudos')
  await p.reload()
  const card = p.locator('[data-card]', { hasText: 'Encarte da semana' }).first()
  await card.getByText('Só a capa').waitFor()
  await card.click()
  await p.getByText(/foi removido em/).first().waitFor()
  ok((await p.getByText(/foi removido em/).count()) === 2, 'a ficha diz quais arquivos saíram e quando')
  await p.getByText(/foi removido em/).first().scrollIntoViewIfNeeded()
  await p.screenshot({ path: SAIDA + '/limpeza-ficha.png' })

  // aviso de 7 dias no celular: quem solta o 📌 ganha 7 dias
  const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13']
  const c = await entrar(61, iphone)
  ok((await c.getByLabel('Arquivos que serão removidos').count()) === 0, 'sem nada para sair, sem aviso')
  await c.evaluate((id) => fetch(`/api/conteudos/${id}/guardar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"guardar":false}' }), outro.id)
  await c.reload()
  const linha = c.getByRole('region', { name: 'Arquivos que serão removidos' })
  await linha.waitFor()
  await c.screenshot({ path: SAIDA + '/limpeza-cel.png' })
  await linha.getByRole('button', { name: 'Ver' }).click()
  const av = c.getByRole('dialog', { name: 'Arquivos que serão removidos' })
  await av.getByRole('link', { name: /logo\.png/ }).waitFor()
  ok(await c.evaluate(() => document.documentElement.scrollWidth === innerWidth), 'nada alarga a tela no celular')
  await c.waitForTimeout(400)
  await c.screenshot({ path: SAIDA + '/limpeza-aviso-cel.png' })
  await av.getByRole('button', { name: /Guardar para sempre/ }).click()
  await av.getByText('Nada para remover').waitFor()
  ok(true, 'baixar e guardar direto do aviso')
  ok(!erros.length, 'nenhum erro de JavaScript ' + erros.join(' | '))
  await nav.close()
})().catch((e) => {
  console.error('FALHOU:', e.message)
  process.exit(1)
})
