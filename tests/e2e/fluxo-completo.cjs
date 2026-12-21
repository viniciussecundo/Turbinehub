const { chromium } = require('playwright')
const zlib = require('zlib')
const SHOTS = process.env.SAIDA || require('os').tmpdir()
const B = 'http://127.0.0.1:8788'
// PNG 2x2 laranja válido
function png() {
  const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } let x = 0xffffffff; for (const b of buf) x = t[(x ^ b) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0 }
  const chunk = (tipo, dados) => { const l = Buffer.alloc(4); l.writeUInt32BE(dados.length); const td = Buffer.concat([Buffer.from(tipo), dados]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4); ihdr[8] = 8; ihdr[9] = 2
  const raw = Buffer.from([0, 255, 107, 26, 255, 107, 26, 0, 255, 107, 26, 255, 107, 26])
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
;(async () => {
  const browser = await chromium.launch()
  const errs = []
  const abrir = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errs.push(e.message))
    await p.request.post(B + '/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    return p
  }
  const nav = async (p) => (await p.locator('header nav button').allInnerTexts()).join(', ')
  const entrar = async (p, nome, codigo) => {
    await p.getByRole('button', { name: new RegExp(nome) }).first().click()
    await p.getByLabel('Código', { exact: true }).fill(codigo)
    await p.getByRole('button', { name: 'Entrar', exact: true }).click()
    await p.getByRole('button', { name: 'Equipe', exact: true }).waitFor()
  }

  // tela de login mostra o erro do Google
  const l = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await l.goto(B + '/?erro=acesso')
  await l.getByText('Este e-mail não tem acesso').waitFor()
  console.log('login: mensagem de e-mail sem acesso OK')

  // 1) primeiro perfil = CEO
  const a = await abrir()
  await a.goto(B + '/')
  await a.getByText('Crie o primeiro perfil').waitFor()
  await a.getByText('Adicionar perfil').click()
  await a.getByPlaceholder('Ex.: Vinicius').fill('Bia')
  const pw = a.locator('input[type=password]')
  await pw.nth(0).fill('987654'); await pw.nth(1).fill('987654')
  await a.getByRole('button', { name: 'Salvar' }).click()
  await entrar(a, 'Bia', '987654')
  console.log('CEO vê:', await nav(a))

  // 2) cliente + conteúdo com arte
  await a.getByRole('button', { name: 'Clientes', exact: true }).click()
  await a.getByRole('button', { name: '+ Novo cliente' }).click()
  await a.getByPlaceholder('Ex.: Mercado Padrão').fill('Mercado Teste')
  await a.getByPlaceholder('https://drive.google.com/drive/folders/…').fill('https://drive.google.com/drive/folders/abc')
  await a.getByRole('button', { name: 'Salvar' }).click()
  await a.getByText('Cliente cadastrado').waitFor()
  await a.getByRole('button', { name: 'Conteúdos', exact: true }).click()
  await a.getByRole('button', { name: '+ Novo' }).click()
  await a.getByPlaceholder('Ex.: Ofertas de fim de semana').fill('Encarte da semana')
  await a.locator('form select').first().selectOption({ label: 'Mercado Teste' })
  await a.locator('label:has-text("Quem posta") select').selectOption({ label: 'Bia' })
  await a.locator('input[type=file]').nth(2).setInputFiles({ name: 'arte.png', mimeType: 'image/png', buffer: png() })
  await a.getByRole('button', { name: /Salvar|Criar/ }).last().click()
  await a.getByText('Encarte da semana').first().waitFor()
  await a.waitForTimeout(800)
  const larg = await a.locator('img[src*="/api/conteudos/"]').first().evaluate((i) => i.naturalWidth).catch(() => 0)
  console.log('conteúdo criado; arte carregada do R2 (largura px):', larg)

  // 3) financeiro com comprovante
  await a.getByRole('button', { name: 'Financeiro', exact: true }).click()
  await a.getByText('Comece cadastrando os contratos').waitFor()
  await a.getByRole('button', { name: /^Recebimentos/ }).click()
  await a.getByRole('button', { name: '+ Nova cobrança' }).click()
  await a.locator('form select').first().selectOption({ label: 'Mercado Teste' })
  await a.getByPlaceholder('1500,00').fill('1.800,00')
  await a.locator('input[type=file]').setInputFiles({ name: 'comp.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%t\n') })
  await a.getByRole('button', { name: 'Salvar' }).click()
  await a.getByText('R$ 1.800,00').first().waitFor()
  await a.getByRole('button', { name: 'Recebido' }).click()
  await a.getByText('Pago', { exact: true }).first().waitFor()
  console.log('financeiro: cobrança com comprovante criada e marcada como paga')

  // 3b) contrato com renovação, despesa fixa, gerar mês e quadro para print
  await a.getByRole('button', { name: /^Contratos/ }).click()
  await a.getByRole('button', { name: '+ Novo contrato' }).first().click()
  await a.locator('form select').first().selectOption({ label: 'Mercado Teste' })
  await a.getByLabel('Adicionar plano ou serviço').selectOption('plano-crescimento')
  await a.getByLabel('Adicionar plano ou serviço').selectOption('encarte')
  await a.getByLabel('Valor unitário').nth(1).fill('150')
  await a.getByLabel('Quantidade').nth(1).fill('2')
  await a.getByText('R$ 1.797,00/mês').waitFor()
  await a.getByPlaceholder('Plano Crescimento + Encarte').fill('Social media + tráfego')
  await a.locator('form input[type=number]').last().fill('15')
  // começa no dia 1º: contrato que começa depois do dia do pagamento só cobra no mês seguinte
  const inicio = a.locator('form input[type=date]').nth(0)
  await inicio.fill((await inicio.inputValue()).slice(0, 8) + '01')
  const ren = new Date(Date.now() + 20 * 86400e3)
  await a.locator('form input[type=date]').nth(1).fill(ren.toISOString().slice(0, 10))
  await a.getByText(/Renova em 2\d dia/).first().waitFor()
  await a.getByRole('button', { name: 'Salvar' }).click()
  await a.getByText('Social media + tráfego').waitFor()
  await a.getByRole('button', { name: '+ Despesa fixa' }).click()
  await a.getByPlaceholder(/ChatGPT Plus/).fill('ChatGPT Plus')
  await a.getByPlaceholder('100,00').fill('100')
  await a.getByRole('button', { name: 'Salvar' }).click()
  await a.getByText('ChatGPT Plus').waitFor()
  await a.getByRole('button', { name: '⚡ Gerar mês' }).click()
  await a.getByText(/1 cobrança\(s\) e 1 despesa/).waitFor()
  await a.getByRole('button', { name: 'Visão geral' }).click()
  await a.getByText('Renovações de contrato (próximos 60 dias)').waitFor()
  await a.getByRole('button', { name: '📸 Quadro' }).click()
  await a.getByText('Projeção anual').waitFor()
  await a.keyboard.press('Escape')
  console.log('financeiro: contrato, despesa fixa, gerar mês, visão geral e quadro')

  // 4) tag "Arte"
  await a.getByRole('button', { name: 'Equipe', exact: true }).click()
  await a.getByRole('button', { name: '+ Nova tag' }).click()
  await a.getByPlaceholder('Ex.: Financeiro, Freela, Estagiário').fill('Arte')
  await a.getByText('Fichas, contatos e pastas do Drive').click()
  await a.getByRole('button', { name: 'Salvar' }).click()
  await a.getByText('Tag criada').waitFor()

  // 5) Lara em outro navegador (perfil criado com autorização do CEO)
  const b = await abrir()
  await b.goto(B + '/')
  await b.getByText('Adicionar perfil').click()
  await b.getByPlaceholder('Ex.: Vinicius').fill('Lara')
  const pw2 = b.locator('input[type=password]')
  await pw2.nth(0).fill('2468'); await pw2.nth(1).fill('2468')
  await b.locator('select').selectOption({ label: 'Bia' })
  await b.getByPlaceholder('Código do CEO').fill('987654')
  await b.getByRole('button', { name: 'Salvar' }).dblclick() // toque duplo não pode criar dois perfis
  await b.getByText('Quem está usando?').waitFor()
  if ((await b.getByRole('button', { name: /Lara/ }).count()) !== 1) throw new Error('toque duplo no Salvar criou o perfil duas vezes')
  await entrar(b, 'Lara', '2468')
  console.log('Lara (só @todos) vê:', await nav(b))
  const imgLara = await b.locator('img[src*="/api/conteudos/"]').count()
  console.log('Lara vê o conteúdo da Bia com a arte?', imgLara > 0)

  // CEO dá a tag para Lara -> Lara atualiza sozinha (checagem a cada 15 s)
  await a.getByRole('button', { name: 'Equipe', exact: true }).click()
  await a.getByRole('button', { name: /Lara/ }).click()
  await a.locator('form').getByRole('button', { name: 'Arte' }).click()
  // a Lara também é a social media: só quem tem essa tag (ou CEO) é "Quem posta", agenda e posta
  await a.locator('form').getByRole('button', { name: 'Social media' }).click()
  await a.getByRole('button', { name: 'Salvar' }).click()
  await a.getByText('Perfil de Lara atualizado').waitFor()
  const t0 = Date.now()
  await b.getByRole('button', { name: 'Clientes', exact: true }).waitFor({ timeout: 25000 })
  console.log(`Lara ganhou "Clientes" sozinha em ${Math.round((Date.now() - t0) / 1000)} s:`, await nav(b))
  await a.screenshot({ path: SHOTS + '/cf-equipe.png' })
  await b.getByRole('button', { name: 'Conteúdos', exact: true }).click()
  await b.waitForTimeout(500)
  await b.screenshot({ path: SHOTS + '/cf-kanban.png' })
  console.log('erros JS:', errs)
  await browser.close()
})().catch((e) => { console.error('E2E FALHOU:', e.message); process.exit(1) })
