// Prévia de mídia: capa no card, tela cheia antes de salvar, ZIP por dentro, arquivo que não abre e post antigo sem capa.
// Usa os dados do fluxo-completo (Bia CEO 987654, "Mercado Teste").
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')
const B = 'http://127.0.0.1:8788'
const SAIDA = process.env.SAIDA || require('os').tmpdir()
const ARQ = process.env.ARQUIVOS_TESTE || path.join(__dirname, 'arquivos')
const ok = (c, m) => {
  if (!c) throw new Error('✗ ' + m)
  console.log('✓', m)
}
;(async () => {
  const nav = await chromium.launch()
  const erros = []
  const entrar = async (op) => {
    const ctx = await nav.newContext({ reducedMotion: 'reduce', ...op })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => erros.push(e.message))
    await p.request.post(B + '/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    await p.goto(B + '/')
    await p.getByRole('button', { name: /Bia/ }).first().click()
    await p.getByLabel('Código', { exact: true }).fill('987654')
    await p.getByRole('button', { name: 'Entrar', exact: true }).click()
    await p.getByRole('button', { name: 'Conteúdos', exact: true }).first().waitFor()
    return p
  }
  const p = await entrar({ viewport: { width: 1440, height: 900 } })
  const novo = async (titulo) => {
    await p.getByRole('button', { name: '+ Novo', exact: true }).click()
    await p.getByPlaceholder('Ex.: Ofertas de fim de semana').fill(titulo)
    await p.locator('form select').first().selectOption({ label: 'Mercado Teste' })
  }
  const salvar = async () => {
    await p.getByRole('dialog').getByRole('button', { name: /^(Salvar|Criar)/ }).last().click()
    await p.getByRole('dialog').waitFor({ state: 'detached' })
  }
  const card = (t) => p.locator('[data-card]', { hasText: t }).first()
  const visor = p.getByRole('dialog', { name: /^Prévia/ })
  const caixa = (n) => p.locator('form input[type=file]').nth(n)

  // 1) vídeo só no Resultado (antes o card ficava sem imagem) + ZIP
  await novo('Vídeo de oferta')
  await caixa(1).setInputFiles([
    { name: 'oferta.webm', mimeType: 'video/webm', buffer: fs.readFileSync(ARQ + '/video.webm') },
    { name: 'pacote.zip', mimeType: '', buffer: fs.readFileSync(ARQ + '/pacote.zip') },
  ])
  await p.getByRole('button', { name: 'Ver oferta.webm em tela cheia' }).click()
  await visor.waitFor()
  ok((await visor.innerText()).includes('ainda não enviado'), 'prévia em tela cheia antes de salvar')
  ok(await visor.locator('video').count(), 'com o vídeo tocando')
  await visor.getByRole('button', { name: 'Próximo' }).click()
  await visor.getByText('2 arquivos dentro').waitFor()
  ok((await visor.innerText()).includes('fotos/loja.jpg') && (await visor.innerText()).includes('promoção.txt'), 'lista o que tem no ZIP antes de enviar')
  await p.screenshot({ path: SAIDA + '/previa-zip.png' })
  await p.keyboard.press('Escape')
  await visor.waitFor({ state: 'detached' })
  await p.waitForTimeout(300)
  ok((await p.getByPlaceholder('Ex.: Ofertas de fim de semana').inputValue()) === 'Vídeo de oferta', 'Esc fecha só a prévia, a ficha continua')
  await salvar()
  const capa = card('Vídeo de oferta').locator('img[src*="/capa/resultado"]')
  await capa.waitFor()
  await p.waitForFunction((e) => e.complete && e.naturalWidth > 0, await capa.elementHandle())
  const brilho = await capa.evaluate((i) => {
    const c = document.createElement('canvas')
    c.width = c.height = 20
    const g = c.getContext('2d')
    g.drawImage(i, 0, 0, 20, 20)
    return g.getImageData(0, 0, 20, 20).data.reduce((a, b) => a + b, 0) / 1600
  })
  ok(brilho > 90, `capa pula o começo preto do vídeo (${Math.round(brilho)})`)
  const txt = await card('Vídeo de oferta').innerText()
  ok(txt.includes('Vídeo') && txt.includes('Resultado') && txt.includes('+1'), 'card diz que é vídeo, de onde veio e quantos a mais')

  // 2) vídeo que o navegador não abre e só ZIP: quadro com o nome, nunca um buraco
  await novo('Vídeo estranho')
  await caixa(2).setInputFiles({ name: 'iphone.mov', mimeType: 'video/quicktime', buffer: Buffer.alloc(3000, 7) })
  await salvar()
  await card('Vídeo estranho').getByText('iphone.mov').waitFor()
  ok(true, 'vídeo que não abre mostra o nome do arquivo')
  await novo('Só pacote')
  await caixa(0).setInputFiles({ name: 'pacote.zip', mimeType: 'application/zip', buffer: fs.readFileSync(ARQ + '/pacote.zip') })
  await salvar()
  await card('Só pacote').getByText('pacote.zip').waitFor()
  await card('Só pacote').click()
  await p.getByRole('button', { name: 'Ver pacote.zip em tela cheia' }).click()
  await visor.getByText('2 arquivos dentro').waitFor()
  ok(true, 'ZIP já enviado: lista sem baixar tudo')
  await visor.getByRole('button', { name: 'Fechar prévia' }).click()
  await visor.waitFor({ state: 'detached' })
  await p.waitForTimeout(300)
  await p.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  await p.getByRole('dialog').waitFor({ state: 'detached' })

  // 3) post de antes das capas: abrir a ficha faz a capa que falta
  const tudo = async () => (await p.request.get(B + '/api/tudo')).json()
  const cli = (await tudo()).clientes[0].id
  const velho = await (await p.request.post(B + '/api/conteudos', { data: { titulo: 'Post antigo', cliente: cli } })).json()
  await p.request.post(`${B}/api/conteudos/${velho.id}/arquivo/arte?nome=v.webm`, { headers: { 'content-type': 'video/webm' }, data: fs.readFileSync(ARQ + '/video.webm') })
  await p.reload()
  await card('Post antigo').click()
  let feita = ''
  for (let i = 0; i < 30 && !feita; i++) {
    await p.waitForTimeout(500)
    feita = (await tudo()).conteudos.find((c) => c.id === velho.id).capa_arte
  }
  ok(feita, 'post antigo ganha capa quando alguém abre a ficha')
  await p.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  await card('Post antigo').locator('img[src*="/capa/arte"]').waitFor({ timeout: 4000 })
  ok(true, 'e o card mostra na hora')
  await p.screenshot({ path: SAIDA + '/previa-quadro.png' })
  await p.evaluate(() => document.documentElement.classList.add('escuro'))
  await p.screenshot({ path: SAIDA + '/previa-quadro-escuro.png' })

  // 4) iPhone: abre a prévia, desliza e o "voltar" fecha só ela
  const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13']
  const c = await entrar(iphone)
  await c.getByRole('button', { name: /^Ideia/ }).first().click()
  await c.locator('[data-card]', { hasText: 'Vídeo de oferta' }).first().click()
  await c.getByRole('tab', { name: 'Arquivos' }).click()
  await c.screenshot({ path: SAIDA + '/previa-ficha-cel.png' })
  await c.getByRole('button', { name: 'Ver oferta.webm em tela cheia' }).click()
  const vc = c.getByRole('dialog', { name: /^Prévia/ })
  await vc.waitFor()
  await c.waitForTimeout(500)
  ok(await c.evaluate(() => document.documentElement.scrollWidth === innerWidth), 'nada alarga a tela no celular')
  await c.screenshot({ path: SAIDA + '/previa-visor-cel.png' })
  await c.goBack()
  await vc.waitFor({ state: 'detached' })
  await c.waitForTimeout(300)
  ok(await c.getByRole('tab', { name: 'Arquivos' }).isVisible(), 'o voltar do celular fecha só a prévia')

  ok(!erros.length, 'nenhum erro de JavaScript ' + erros.join(' | '))
  await nav.close()
})().catch((e) => {
  console.error('FALHOU:', e.message)
  process.exit(1)
})
