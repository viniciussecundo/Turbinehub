const { chromium } = require('playwright')
const D = process.env.SAIDA || require('os').tmpdir()
;(async () => {
  const b = await chromium.launch(); const errs = []
  const abrir = async (nome, cod) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }); const d = await ctx.newPage()
    d.on('pageerror', (e) => errs.push(e.message))
    await d.request.post('http://127.0.0.1:8788/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    await d.goto('http://127.0.0.1:8788/')
    await d.getByRole('button', { name: new RegExp(nome) }).first().click()
    await d.getByLabel('Código').fill(cod)
    await d.getByRole('button', { name: 'Entrar', exact: true }).click()
    await d.getByRole('button', { name: 'Equipe' }).first().waitFor()
    return d
  }
  const bia = await abrir('Bia', '987654')
  const lara = await abrir('Lara', '2468')
  // notebook: o feed começa minimizado (as 5 etapas do Kanban cabem); dá para abrir e minimizar de novo
  await bia.getByRole('button', { name: 'Mostrar a atividade da equipe' }).click()
  await bia.getByRole('button', { name: 'Minimizar a atividade da equipe' }).click()
  await bia.getByRole('button', { name: 'Mostrar a atividade da equipe' }).waitFor()
  console.log('feed minimizado:', !(await bia.getByRole('heading', { name: 'Atividade da equipe' }).isVisible()))
  await lara.getByRole('button', { name: '+ Novo' }).click()
  await lara.getByPlaceholder('Ex.: Ofertas de fim de semana').fill('Promo de Natal')
  await lara.locator('form select').first().selectOption({ label: 'Mercado Teste' })
  await lara.locator('label:has-text("Quem posta") select').selectOption({ label: 'Lara' })
  await lara.getByRole('button', { name: 'Salvar' }).click()
  const t0 = Date.now()
  await bia.getByText(/para ver na atividade/).first().waitFor({ timeout: 25000 })
  console.log(`Bia recebeu o aviso em ${Math.round((Date.now() - t0) / 1000)} s, sem recarregar`)
  await bia.screenshot({ path: D + '/popup.png' })
  console.log('Lara NÃO recebe aviso do que ela mesma fez:', (await lara.getByText(/para ver na atividade/).count()) === 0)
  // tocar no aviso: reabre o feed e destaca a atividade; tocar nela abre o post
  await bia.getByText(/para ver na atividade/).first().click()
  const marcada = bia.locator('[data-atividade].ring-2')
  await marcada.first().waitFor()
  console.log('tocar no aviso vai para a atividade destacada:', (await marcada.first().innerText()).includes('Promo de Natal'))
  await bia.screenshot({ path: D + '/atividade-destaque.png' })
  // tocar na atividade NÃO abre o post: só faz o card brilhar no quadro
  await marcada.first().click()
  const brilhando = bia.locator('[data-card].brilho-card')
  await brilhando.waitFor()
  console.log('tocar na atividade faz o card brilhar:', (await brilhando.innerText()).includes('Promo de Natal'), '| modal aberto?', await bia.getByText('Editar conteúdo').isVisible())
  await bia.screenshot({ path: D + '/card-brilho.png' })
  // só o responsável arrasta: Bia tenta arrastar o post da Lara para "Criação"
  const card = bia.locator('[data-card]', { hasText: 'Promo de Natal' })
  const alvo = bia.getByText('Arraste um card para cá').first()
  const a1 = await card.boundingBox(); const a2 = await alvo.boundingBox()
  await bia.mouse.move(a1.x + 40, a1.y + 20); await bia.mouse.down()
  await bia.mouse.move(a2.x + 40, a2.y + 10, { steps: 12 }); await bia.mouse.up()
  await bia.waitForTimeout(800)
  const st = (await (await bia.request.get('http://127.0.0.1:8788/api/tudo')).json()).conteudos.find((x) => x.titulo === 'Promo de Natal').status
  console.log('quem não é responsável não consegue arrastar:', st === 'ideia')
  // o responsável arrasta normalmente: Bia move o post dela
  const meu = bia.locator('[data-card]', { hasText: 'Encarte da semana' })
  await meu.scrollIntoViewIfNeeded() // o card que brilhou pode ter rolado o quadro
  await bia.waitForTimeout(600)
  const b1 = await meu.boundingBox(); const b2 = await bia.getByText('Arraste um card para cá').first().boundingBox()
  await bia.mouse.move(b1.x + 40, b1.y + 20); await bia.mouse.down()
  await bia.mouse.move(b2.x + 40, b2.y + 10, { steps: 12 }); await bia.mouse.up()
  await bia.waitForTimeout(1200)
  const st2 = (await (await bia.request.get('http://127.0.0.1:8788/api/tudo')).json()).conteudos.find((x) => x.titulo === 'Encarte da semana').status
  console.log('o responsável arrasta o próprio post:', st2 !== 'ideia')
  await card.click()
  await bia.getByText('Editar conteúdo').waitFor()
  console.log('tocar no card abre o post:', await bia.locator('input[value="Promo de Natal"]').count() === 1)
  console.log('erros:', errs); await b.close()
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1) })
