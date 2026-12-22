const { chromium } = require('playwright')
const D = process.env.SAIDA || require('os').tmpdir()
const B = 'http://127.0.0.1:8788'
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
;(async () => {
  const b = await chromium.launch(); const errs = []
  const abrir = async (nome, cod) => {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' }); const d = await ctx.newPage()
    d.on('pageerror', (e) => errs.push(e.message))
    await d.request.post(B + '/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    return d
  }
  const entrar = async (d, nome, cod) => {
    await d.goto(B + '/')
    await d.getByRole('button', { name: new RegExp(nome) }).first().click()
    await d.getByLabel('Código').fill(cod)
    await d.getByRole('button', { name: 'Entrar', exact: true }).click()
    await d.getByRole('button', { name: 'Equipe', exact: true }).first().waitFor()
  }
  // demandas da Lara com prazos diferentes (criadas pela API)
  const bia = await abrir()
  const perfis = await (await bia.request.get(B + '/api/perfis')).json()
  const idB = perfis.find((p) => p.nome === 'Bia').id, idL = perfis.find((p) => p.nome === 'Lara').id
  await bia.request.post(B + '/api/perfis/entrar', { data: { perfil: idB, codigo: '987654' } })
  const cli = (await (await bia.request.get(B + '/api/tudo')).json()).clientes[0].id
  for (const [t, n] of [['Encarte atrasado', -2], ['Story de hoje', 0], ['Reels de amanhã', 1], ['Carrossel em 3 dias', 3], ['Post do mês que vem', 30]])
    await bia.request.post(B + '/api/conteudos', { data: { titulo: t, cliente: cli, status: 'criacao', data_publicacao: dia(n), responsavel: idL } })
  await bia.goto(B + '/')
  await bia.getByRole('button', { name: 'Equipe', exact: true }).first().waitFor()
  const lara = await abrir()
  await entrar(lara, 'Lara', '2468')
  await lara.getByText('Suas entregas').waitFor({ timeout: 8000 })
  console.log('lembrete ao entrar:', (await lara.getByText(/Você tem/).first().innerText()))
  await lara.screenshot({ path: D + '/urgencia.png' })
  await lara.getByRole('button', { name: /para ver as suas demandas/ }).click()
  // Bia marca a Lara numa demanda nova
  await bia.getByRole('button', { name: '+ Novo' }).click()
  await bia.getByPlaceholder('Ex.: Ofertas de fim de semana').fill('Vídeo promo de Natal')
  await bia.locator('form select').first().selectOption({ label: 'Mercado Teste' })
  await bia.getByRole('button', { name: '+ Adicionar etapa' }).click()
  await bia.locator('select').filter({ hasText: 'Escolha a pessoa' }).last().selectOption({ label: 'Lara' })
  await bia.getByPlaceholder(/O que fazer?/).last().fill('Editar o vídeo')
  await bia.getByRole('button', { name: 'Salvar' }).click()
  const t0 = Date.now()
  await lara.getByText('📣 Para você').locator('visible=true').first().waitFor({ timeout: 25000 })
  console.log(`Lara recebeu o aviso laranja "Para você" em ${Math.round((Date.now() - t0) / 1000)} s:`, await lara.getByText(/marcou Lara em/).locator('visible=true').first().innerText())
  await lara.screenshot({ path: D + '/marcada.png' })
  await lara.getByRole('button', { name: 'Mostrar a atividade da equipe' }).click() // notebook: o feed começa minimizado
  await lara.locator('aside').getByRole('button', { name: /Só comigo/ }).dispatchEvent('click') // o aviso flutuante pode cobrir o botão
  await lara.waitForTimeout(300)
  await lara.locator('aside').screenshot({ path: D + '/feed-so-comigo.png' })
  console.log('Bia (quem marcou) não recebe aviso "Para você":', (await bia.getByText('📣 Para você').count()) === 0)
  // Requisição: Lara vê o pedido no topo e aceita (tipo aceitar uma missão)
  const painel = lara.getByRole('region', { name: 'Requisições para você' })
  await painel.waitFor({ timeout: 15000 })
  console.log('requisição começa numa linha só:', (await painel.getByRole('button', { name: '✅ Aceitar' }).count()) === 0)
  await painel.getByRole('button', { name: /requisi/ }).click()
  console.log('Lara vê a requisição:', (await painel.innerText()).includes('Vídeo promo de Natal'))
  await lara.screenshot({ path: D + '/requisicao.png' })
  console.log('Bia vê ⏳ no card antes do aceite:', (await bia.locator('[data-card]').filter({ hasText: 'Vídeo promo de Natal' }).getByText('⏳').count()) > 0)
  await painel.getByRole('button', { name: '✅ Aceitar' }).click()
  await painel.waitFor({ state: 'detached', timeout: 10000 })
  console.log('requisição some depois de aceita: true')
  await bia.getByText('aceitou a demanda').locator('visible=true').first().waitFor({ timeout: 25000 })
  console.log('Bia é avisada do aceite: true')
  await bia.locator('[data-card]').filter({ hasText: 'Vídeo promo de Natal' }).first().click()
  await bia.getByText(/✅ Aceitou/).waitFor()
  console.log('ficha mostra quando aceitou:', await bia.getByText(/✅ Aceitou/).first().innerText())
  await bia.screenshot({ path: D + '/aceite-ficha.png' })
  console.log('erros:', errs); await b.close()
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1) })
