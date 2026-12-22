// Topo de Conteúdos: contador igual ao prazo do card, filtro por prazo, avisos sem tapar botões, etapa urgente no celular
const { chromium, devices } = require('playwright')
const B = 'http://127.0.0.1:8788'
const D = process.env.SAIDA || require('os').tmpdir()
const dia = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv') }
const confere = (ok, texto) => { if (!ok) throw new Error(texto); console.log('✓', texto) }
;(async () => {
  const b = await chromium.launch(); const errs = []
  const abrir = async (op) => {
    const ctx = await b.newContext({ ...op, reducedMotion: 'reduce' }); const p = await ctx.newPage()
    p.on('pageerror', (e) => errs.push(e.message))
    await p.request.post(B + '/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    await p.goto(B + '/')
    await p.getByRole('button', { name: /Bia/ }).first().click()
    await p.getByLabel('Código').fill('987654')
    await p.getByRole('button', { name: 'Entrar', exact: true }).click()
    await p.locator('[data-card]').first().waitFor()
    return p
  }
  // etapa atrasada com publicação só daqui a 5 dias (antes o topo dizia "0 atrasados"); outra etapa para hoje
  const prep = await abrir({})
  const { clientes, perfil } = await (await prep.request.get(B + '/api/tudo')).json()
  const criar = async (titulo, entrega) => {
    const r = await prep.request.post(B + '/api/conteudos', { data: { titulo, cliente: clientes[0].id, formato: 'Feed', status: 'criacao', responsavel: perfil.id, data_publicacao: dia(5), envolvidos: [{ perfil: perfil.id, tarefa: 'Arte', entrega }] } })
    if (!r.ok()) throw new Error(await r.text())
  }
  await criar('Arte que atrasou', dia(-1))
  await criar('Arte de hoje', dia(0))
  await prep.context().close()

  const p = await abrir({ viewport: { width: 1366, height: 768 } })
  const atrasado = p.getByRole('button', { name: '1 atrasado', exact: true })
  await atrasado.waitFor()
  confere(true, 'contador do topo conta a etapa atrasada (igual ao card)')
  await p.getByText('Suas entregas').waitFor()
  confere(await p.getByRole('button', { name: '+ Novo' }).evaluate((n) => { const r = n.getBoundingClientRect(); return [r.left + 5, r.right - 5].every((x) => n.contains(document.elementFromPoint(x, r.top + r.height / 2))) }), 'aviso não tapa o "+ Novo"')
  confere(await p.locator('main section').last().evaluate((s) => s.getBoundingClientRect().right <= innerWidth), 'as 5 etapas cabem num notebook de 1366 px')
  await p.screenshot({ path: D + '/topo-notebook.png' })
  await atrasado.click()
  confere((await p.locator('[data-card]').count()) === 1 && (await p.getByText('Arte que atrasou').count()) > 0, 'tocar em "atrasado" mostra só os atrasados')
  await atrasado.click()
  confere((await p.locator('[data-card]').count()) > 1, 'tocar de novo volta para todos')
  // com uma janela aberta o aviso não fica em cima do Salvar
  await p.getByRole('button', { name: '+ Novo' }).click()
  await p.getByRole('dialog').waitFor()
  confere(await p.getByRole('button', { name: /Salvar|Criar/ }).last().evaluate((n) => { n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(); return n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }), 'aviso não tapa o Salvar da ficha')

  const m = await abrir(devices['iPhone 13'])
  confere(/Criação/.test(await m.locator('.sticky button[aria-pressed="true"]').innerText()), 'celular abre na etapa com atraso')
  confere(/1\s*atrasado/.test(await m.locator('.sticky button[aria-pressed="true"]').innerText()), 'etapa mostra quantos estão atrasados')
  await m.getByText('Suas entregas').waitFor()
  const fab = await m.getByRole('button', { name: 'Novo post' }).boundingBox()
  const av = await m.locator('.pilha-avisos').boundingBox()
  confere(av.x + av.width <= fab.x && av.x >= 0, 'aviso fica ao lado do "+"')
  const txt = await m.getByText(/^Mover para/).first().evaluate((n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right })
  confere(txt < fab.x, '"Mover para" nunca fica atrás do "+"')
  confere(await m.evaluate(() => document.documentElement.scrollWidth === innerWidth), 'nada alarga a página no celular')
  await m.screenshot({ path: D + '/topo-celular.png' })
  confere(!errs.length, 'sem erros de página')
  await b.close()
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1) })
