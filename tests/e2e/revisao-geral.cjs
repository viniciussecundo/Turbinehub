// Problemas achados na revisão geral (2ª parte), vistos pela tela. Usa os dados do fluxo-completo (Bia CEO 987654).
const { chromium } = require('playwright')
const B = 'http://127.0.0.1:8788'
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m) }
;(async () => {
  const nav = await chromium.launch()
  const erros = []
  const ctx = await nav.newContext({ reducedMotion: 'reduce', viewport: { width: 1366, height: 900 } })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  const api = async (u, data, metodo = 'POST') => {
    const r = await p.request.fetch(B + '/api' + u, { method: metodo, ...(data ? { data } : {}) })
    if (r.status() >= 300) throw new Error(`${u}: ${r.status()} ${await r.text()}`)
    return r.status() === 204 ? null : r.json()
  }
  await api('/auth/dev', { email: 'agencia@teste.local' })
  const bia = (await api('/perfis', null, 'GET')).find((x) => x.nome.startsWith('Bia'))
  await api('/perfis/entrar', { perfil: bia.id, codigo: '987654' })
  const cli = (await api('/tudo', null, 'GET')).clientes[0]
  const dialogo = p.getByRole('dialog')
  const area = async (h) => {
    await p.locator('header, nav').getByRole('button', { name: h }).first().click()
    await p.waitForTimeout(500)
  }

  // "Marcar na agenda" abre o formulário uma vez só
  const post = await api('/conteudos', { titulo: 'Post da revisão', cliente: cli.id })
  await p.goto(B + '/#conteudos')
  const card = p.locator('[data-card]').filter({ hasText: 'Post da revisão' }).first()
  await card.click()
  await dialogo.getByRole('button', { name: /Marcar na agenda/ }).first().click()
  await dialogo.locator('input').first().waitFor()
  ok((await dialogo.locator('input').first().inputValue()).includes('Post da revisão'), '"Marcar na agenda" abre o formulário já ligado ao post')
  await p.keyboard.press('Escape')
  await dialogo.waitFor({ state: 'detached' })
  await area(/Clientes/)
  await area(/Agenda/)
  ok((await dialogo.count()) === 0, 'voltar para a Agenda não abre o formulário de novo')

  // outro colega cadastra um cliente enquanto eu digito
  await area(/Clientes/)
  await p.getByRole('button', { name: /Novo cliente/ }).first().click()
  await dialogo.locator('input').first().fill('Digitando…')
  const chegou = p.waitForResponse((r) => r.url().endsWith('/api/tudo') && r.ok(), { timeout: 20000 })
  await api('/clientes', { empresa: 'Cliente do colega' })
  await chegou
  await p.waitForTimeout(500)
  ok((await dialogo.locator('input').first().inputValue()) === 'Digitando…', 'o cadastro que estou digitando não se apaga quando a equipe cadastra outro')
  await p.keyboard.press('Escape')
  await dialogo.waitFor({ state: 'detached' })

  // a carga falha uma vez: a novidade aparece na checagem seguinte
  await area(/Conteúdos/)
  let falhou = 0
  await p.route('**/api/tudo', (r) => (falhou++ ? r.continue() : r.abort()))
  await api('/conteudos', { titulo: 'Chegou depois da queda', cliente: cli.id })
  await p.locator('[data-card]').filter({ hasText: 'Chegou depois da queda' }).first().waitFor({ timeout: 30000 })
  ok(falhou >= 2, 'internet caiu no meio da atualização: tenta de novo sozinho')
  await p.unroute('**/api/tudo')

  // arquivos: um falha, o resto fica para tentar de novo (sem duplicar o post nem o que já subiu)
  const arq = (name) => ({ name, mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') })
  await card.click()
  await dialogo.locator('input[type=file]').first().waitFor({ state: 'attached' })
  await dialogo.locator('input[type=file]').nth(2).setInputFiles([arq('um.png'), arq('dois.png')])
  let quebra = true
  await p.route('**/anexos?*', (r) => (quebra ? r.abort() : r.continue()))
  await dialogo.getByRole('button', { name: 'Salvar', exact: true }).click()
  await dialogo.getByText(/“dois.png” não subiu/).waitFor()
  const ler = async () => (await api('/tudo', null, 'GET')).conteudos.filter((x) => x.titulo === 'Post da revisão')
  let c = await ler()
  const primeira = c[0].arte
  ok(c.length === 1 && primeira.endsWith('-um.png') && c[0].anexos.length === 0, 'o que subiu fica salvo; o que falhou é avisado')
  quebra = false
  await dialogo.getByRole('button', { name: 'Salvar', exact: true }).click()
  await dialogo.waitFor({ state: 'detached' })
  c = await ler()
  ok(c.length === 1 && c[0].arte === primeira && c[0].anexos.length === 1 && c[0].anexos[0].nome === 'dois.png', 'Salvar de novo manda só o que faltava')

  // post novo com arquivo que falha: tentar de novo não cria outro post
  await p.getByRole('button', { name: /Novo conteúdo|Novo/ }).first().click()
  await dialogo.locator('input').first().fill('Novo com arquivo')
  await dialogo.locator('select').first().selectOption(cli.id).catch(() => dialogo.getByLabel(/Cliente/).first().selectOption(cli.id))
  await dialogo.locator('input[type=file]').nth(2).setInputFiles(arq('novo.png'))
  quebra = true
  await p.route('**/arquivo/arte?nome=*', (r) => (r.request().method() === 'POST' && quebra ? r.abort() : r.continue()))
  await dialogo.getByRole('button', { name: 'Salvar', exact: true }).click()
  await dialogo.getByText(/“novo.png” não subiu/).waitFor()
  quebra = false
  await dialogo.getByRole('button', { name: 'Salvar', exact: true }).click()
  await dialogo.waitFor({ state: 'detached' })
  const novos = (await api('/tudo', null, 'GET')).conteudos.filter((x) => x.titulo === 'Novo com arquivo')
  ok(novos.length === 1 && novos[0].arte.endsWith('-novo.png'), 'post novo com arquivo que falhou não é criado em dobro')

  // as tags que são papéis não têm botão de excluir
  await area(/Equipe/)
  await p.getByText('Social media', { exact: true }).first().click()
  await dialogo.getByText('Papel do fluxo: não dá para excluir.').waitFor()
  ok((await dialogo.getByRole('button', { name: 'Excluir' }).count()) === 0, 'tag Social media não mostra Excluir')

  ok(!erros.length, 'nenhum erro de JavaScript ' + erros.join(' | '))
  await nav.close()
})().catch((e) => {
  console.error('FALHOU:', e.message)
  process.exit(1)
})
