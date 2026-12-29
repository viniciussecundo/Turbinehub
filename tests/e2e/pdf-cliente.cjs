// PDF para o cliente: planejamento e publicados. Usa os dados do fluxo-completo (Bia CEO 987654, Lara, "Mercado Teste").
const { chromium, devices } = require('playwright')
const fs = require('fs')
const zlib = require('zlib')
const B = 'http://127.0.0.1:8788'
const SAIDA = process.env.SAIDA || require('os').tmpdir()
const ARQ = process.env.ARQUIVOS_TESTE || require('path').join(__dirname, 'arquivos')
const ok = (c, m) => {
  if (!c) throw new Error('✗ ' + m)
  console.log('✓', m)
}
// texto que está dentro do PDF (abre os blocos comprimidos)
function textoPdf(buf) {
  const cru = buf.toString('latin1')
  let t = ''
  for (const m of cru.matchAll(/stream\r?\n/g)) {
    const i = m.index + m[0].length
    try {
      t += zlib.inflateSync(buf.subarray(i, cru.indexOf('endstream', i)), { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString('latin1')
    } catch {}
  }
  return [...t.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')).join(' ') + cru
}
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
;(async () => {
  const nav = await chromium.launch()
  const erros = []
  const entrar = async (op) => {
    const p = await (await nav.newContext({ reducedMotion: 'reduce', acceptDownloads: true, ...op })).newPage()
    p.on('pageerror', (e) => erros.push(e.message))
    await p.request.post(B + '/api/auth/dev', { data: { email: 'agencia@teste.local' } })
    await p.goto(B + '/')
    await p.getByRole('button', { name: /Bia/ }).first().click()
    await p.getByLabel('Código', { exact: true }).fill('987654')
    await p.getByRole('button', { name: 'Entrar', exact: true }).click()
    await p.getByRole('button', { name: 'Conteúdos' }).filter({ visible: true }).first().waitFor()
    return p
  }
  const p = await entrar({ viewport: { width: 1440, height: 900 } })
  const api = async (metodo, url, data, headers) => {
    const r = await p.request.fetch(B + '/api' + url, { method: metodo, data, headers })
    if (!r.ok()) throw new Error(`${metodo} ${url}: ${r.status()} ${await r.text()}`)
    return r.json()
  }
  const { conteudos, usuarios } = await api('GET', '/tudo')
  const cliente = conteudos.find((c) => c.titulo === 'Encarte da semana').cliente
  const lara = usuarios.find((u) => u.nome === 'Lara')
  const h = new Date()
  const dia = (n) => iso(new Date(h.getFullYear(), h.getMonth() + 1, n)) // mês que vem
  const longa = '🔥 OFERTÃO de verdade! Picanha por R$ 49,90 o quilo 🥩\n\nCorre que é só até domingo → aproveite 😍👨‍👩‍👧\n𝗦𝗼́ 𝗻𝗼 𝗠𝗲𝗿𝗰𝗮𝗱𝗼 “𝗧𝗲𝘀𝘁𝗲” — pertinho de você.\n\n#oferta #mercado'
  const lista = [
    ['Hortifruti fresquinho 🥬', 'Reels', 3, longa, 'agendado', 'video.webm'],
    ['Carrossel: 5 receitas rápidas para a semana inteira com ingredientes do mercado', 'Carrossel', 8, Array(12).fill(longa).join('\n\n'), 'criacao', 'arte'],
    ['Segundo do dia', 'Story', 8, '', 'ideia'],
    ['Terceiro do dia', 'Feed', 8, '', 'ideia'],
    ['Só o bruto', 'Feed', 15, 'Legenda simples', 'ideia', 'bruto'],
    ['Já saiu', 'Feed', 20, 'Post publicado', 'postado'],
    ['Não mostrar', 'Feed', 22, '', 'ideia'],
  ]
  const png = await p.evaluate(() => {
    const t = document.createElement('canvas')
    t.width = 540
    t.height = 675
    const x = t.getContext('2d')
    x.fillStyle = '#16a34a'
    x.fillRect(0, 0, 540, 675)
    x.fillStyle = '#fff'
    x.font = 'bold 90px sans-serif'
    x.fillText('OFERTA', 80, 350)
    return t.toDataURL('image/png').split(',')[1]
  })
  for (const [titulo, formato, d, legenda, status, arq] of lista) {
    const c = await api('POST', '/conteudos', { titulo, formato, cliente, legenda, status, data_publicacao: dia(d), link_post: status === 'postado' ? 'https://instagram.com/p/teste' : '', envolvidos: [{ perfil: lara.id, tarefa: 'Tarefa secreta', entrega: dia(1) }] })
    if (arq === 'video.webm') await api('POST', `/conteudos/${c.id}/arquivo/resultado?nome=v.webm`, fs.readFileSync(ARQ + '/video.webm'), { 'content-type': 'video/webm' })
    else if (arq) await api('POST', `/conteudos/${c.id}/arquivo/${arq}?nome=a.png`, Buffer.from(png, 'base64'), { 'content-type': 'image/png' })
  }

  // planejamento pelo card do cliente
  await p.goto(B + '/#clientes')
  await p.reload()
  await p.getByRole('button', { name: 'PDF para Mercado Teste' }).click()
  const j = p.getByRole('dialog', { name: 'PDF para o cliente' })
  await j.getByRole('button', { name: 'Próximo mês' }).click()
  await j.getByText('Posts no PDF: 7 de 7').waitFor()
  await j.getByRole('checkbox', { name: /Não mostrar/ }).uncheck()
  await j.getByLabel('Recado para o cliente').fill('Neste mês o foco é o hortifruti 🥕 e as ofertas de fim de semana.')
  await j.getByRole('button', { name: 'Gerar PDF' }).click()
  await j.getByRole('link', { name: 'Baixar' }).waitFor()
  await p.screenshot({ path: SAIDA + '/pdf-janela.png' })
  const baixar = async (pg, jan) => {
    const [dl] = await Promise.all([pg.waitForEvent('download'), jan.getByRole('link', { name: 'Baixar' }).click()])
    const f = `${SAIDA}/pdf-${dl.suggestedFilename().startsWith('Pub') ? 'publicados' : 'planejamento'}.pdf`
    await dl.saveAs(f)
    return [dl.suggestedFilename(), fs.readFileSync(f)]
  }
  const [nome, buf] = await baixar(p, j)
  ok(/^Planejamento - Mercado Teste - .+ \d{4}\.pdf$/.test(nome), 'nome do arquivo: ' + nome)
  const t = textoPdf(buf)
  ok(buf.subarray(0, 5).toString() === '%PDF-' && buf.length < 3e6, `é um PDF de verdade (${Math.round(buf.length / 1024)} KB)`)
  ok(t.includes('Hortifruti fresquinho') && t.includes('Programado') && t.includes('Em produção') && t.includes('Post a post'), 'posts e situação no PDF')
  ok(!t.includes('Não mostrar'), 'post desmarcado fica de fora')
  ok(!t.includes('secreta') && !t.includes('Lara'), 'nada de equipe nem tarefas internas')
  ok((buf.toString('latin1').match(/DCTDecode/g) || []).length === 2, 'arte e resultado entram; o bruto não')
  await j.getByRole('checkbox', { name: /Mostrar as legendas/ }).uncheck()
  ok(await j.getByRole('button', { name: 'Gerar PDF' }).isVisible(), 'mudou uma opção: pede para gerar de novo')

  // publicados
  await j.getByRole('button', { name: /O que foi publicado/ }).click()
  await j.getByRole('button', { name: 'Próximo mês' }).click()
  await j.getByText('Posts no PDF: 1 de 1').waitFor()
  await j.getByRole('button', { name: 'Gerar PDF' }).click()
  await j.getByRole('link', { name: 'Baixar' }).waitFor()
  const [n2, b2] = await baixar(p, j)
  const t2 = textoPdf(b2)
  ok(n2.startsWith('Publicados') && t2.includes('Já saiu') && !t2.includes('Hortifruti') && t2.includes('https://instagram.com/p/teste'), 'relatório só com publicados e com o link do post')

  // celular: compartilhar
  const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13']
  const c = await entrar(iphone)
  await c.evaluate(() => {
    navigator.canShare = (d) => Boolean(d.files)
    navigator.share = async (d) => { window.compartilhou = [d.files[0].name, d.files[0].type, d.text] }
  })
  await c.getByRole('button', { name: 'PDF para o cliente' }).click()
  const jc = c.getByRole('dialog', { name: 'PDF para o cliente' })
  await jc.getByRole('button', { name: 'Gerar PDF' }).click()
  await jc.getByText('Escolha o cliente.').waitFor()
  await jc.getByRole('combobox').selectOption({ label: 'Mercado Teste' })
  await jc.getByRole('button', { name: 'Próximo mês' }).click()
  await c.waitForTimeout(300)
  ok(await c.evaluate(() => document.documentElement.scrollWidth === innerWidth), 'nada alarga a tela no celular')
  await c.screenshot({ path: SAIDA + '/pdf-cel.png' })
  await jc.getByRole('button', { name: 'Gerar PDF' }).click()
  await jc.getByRole('button', { name: 'Enviar para o cliente' }).click()
  await c.waitForFunction(() => window.compartilhou)
  const [cn, ct, ctx] = await c.evaluate(() => window.compartilhou)
  ok(cn.endsWith('.pdf') && ct === 'application/pdf' && ctx.includes('Mercado Teste'), 'abre o compartilhar do celular com o PDF e o texto')
  await jc.getByRole('button', { name: 'Enviar para o cliente' }).scrollIntoViewIfNeeded()
  await c.screenshot({ path: SAIDA + '/pdf-cel-pronto.png' })
  ok(!erros.length, 'nenhum erro de JavaScript ' + erros.join(' | '))
  await nav.close()
})().catch((e) => {
  console.error('FALHOU:', e.message)
  process.exit(1)
})
