// Ficha aberta há tempo: salvar não pode desfazer o que outra pessoa fez nesse meio-tempo.
// Usa os dados do fluxo-completo (Bia CEO 987654, Lara 2468).
const { chromium } = require('playwright')
const B = 'http://127.0.0.1:8788'
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m) }
;(async () => {
  const nav = await chromium.launch()
  const erros = []
  const entrar = async (nome, codigo) => {
    const ctx = await nav.newContext({ reducedMotion: 'reduce', viewport: { width: 1366, height: 900 } })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => erros.push(e.message))
    p.api = async (u, data, metodo = 'POST') => {
      const r = await p.request.fetch(B + '/api' + u, { method: metodo, ...(data ? { data } : {}) })
      if (r.status() >= 300) throw new Error(`${u}: ${r.status()} ${await r.text()}`)
      return r.json()
    }
    await p.api('/auth/dev', { email: 'agencia@teste.local' })
    const eu = (await p.api('/perfis', null, 'GET')).find((x) => x.nome.startsWith(nome))
    await p.api('/perfis/entrar', { perfil: eu.id, codigo })
    p.eu = eu
    return p
  }
  const bia = await entrar('Bia', '987654')
  const lara = await entrar('Lara', '2468')
  const ler = async (id) => (await bia.api('/tudo', null, 'GET')).conteudos.find((x) => x.id === id)
  const cli = (await bia.api('/tudo', null, 'GET')).clientes[0]
  const post = await bia.api('/conteudos', { titulo: 'Ficha aberta', cliente: cli.id, status: 'criacao', responsavel: bia.eu.id, envolvidos: [{ perfil: lara.eu.id, tarefa: 'Arte' }] })

  await bia.goto(B + '/#conteudos')
  await bia.locator('[data-card]').filter({ hasText: 'Ficha aberta' }).first().click()
  const ficha = bia.getByRole('dialog')
  await ficha.waitFor()
  await lara.api(`/conteudos/${post.id}/entregar`, { etapa: post.envolvidos[0].id, nota: 'No Drive' })
  await ficha.locator('input').first().fill('Ficha aberta (título novo)')
  await ficha.getByRole('button', { name: 'Salvar', exact: true }).click()
  await ficha.waitFor({ state: 'detached' })
  let c = await ler(post.id)
  ok(c.titulo === 'Ficha aberta (título novo)', 'a mudança feita na ficha é salva')
  ok(c.envolvidos[0].feito && c.envolvidos[0].nota === 'No Drive' && c.status === 'revisao', 'a entrega feita com a ficha aberta continua lá')

  // pedir ajuste pela ficha e depois salvar: a própria ação não é desfeita
  await bia.locator('[data-card]').filter({ hasText: 'título novo' }).first().click()
  await ficha.waitFor()
  await ficha.getByRole('button', { name: /Pedir ajuste/ }).first().click()
  await ficha.locator('textarea[maxlength="500"]').first().fill('Trocar o preço')
  await ficha.getByRole('button', { name: /Devolver para ajuste/ }).click()
  await ficha.getByText('Ajuste pedido:').waitFor()
  await ficha.getByRole('button', { name: 'Salvar', exact: true }).click()
  await ficha.waitFor({ state: 'detached' })
  c = await ler(post.id)
  ok(!c.envolvidos[0].feito && c.envolvidos[0].ajuste === 'Trocar o preço' && c.status === 'criacao', 'pedir ajuste e salvar a ficha mantém o ajuste')

  // depois de agendado, quem fez a etapa não vê "Pedir ajuste"
  await lara.api(`/conteudos/${post.id}/entregar`, { etapa: post.envolvidos[0].id })
  await bia.api(`/conteudos/${post.id}`, { status: 'agendado' }, 'PATCH')
  await lara.goto(B + '/#conteudos')
  await lara.locator('[data-card]').filter({ hasText: 'título novo' }).first().click()
  await lara.getByRole('dialog').getByText('Aprovado e agendado').first().waitFor()
  ok((await lara.getByRole('dialog').getByRole('button', { name: /Pedir ajuste/ }).count()) === 0, 'post agendado: só quem posta (ou CEO) vê "Pedir ajuste"')
  await bia.api(`/conteudos/${post.id}`, null, 'DELETE').catch(() => {})
  console.log('erros:', erros)
  if (erros.length) throw new Error('erro de JavaScript na tela')
  await nav.close()
})().catch((e) => { console.log('FALHOU', e.message); process.exit(1) })
