// Teste de integração do Turbine Hub contra a API no Cloudflare (local: `npm run dev`).
// Precisa de um banco VAZIO (apague .wrangler/state antes) e DEV_LOGIN=1.
// Uso: BASE=http://127.0.0.1:8788 EMAIL=agencia@teste.local node tests/integracao.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:8788'
const EMAIL = process.env.EMAIL || 'agencia@teste.local'

const ok = (cond, msg) => {
  if (!cond) throw new Error('FALHOU: ' + msg)
  console.log('✓', msg)
}

// "Navegador" com cookies próprios
class Cliente {
  cookies = {}
  async req(caminho, { metodo = 'GET', corpo, form } = {}) {
    const headers = { cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ') }
    let body
    if (form) body = form
    else if (corpo !== undefined) {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(corpo)
    }
    const r = await fetch(BASE + caminho, { method: metodo, headers, body, redirect: 'manual' })
    for (const c of r.headers.getSetCookie()) {
      const [par] = c.split(';')
      const [k, ...v] = par.split('=')
      const valor = v.join('=')
      if (/max-age=0/i.test(c) || !valor) delete this.cookies[k.trim()]
      else this.cookies[k.trim()] = valor
    }
    const tipo = r.headers.get('content-type') || ''
    const dados = tipo.includes('json') ? await r.json() : await r.arrayBuffer()
    return { status: r.status, dados }
  }
  // atalhos: devolvem os dados ou lançam o status
  async ok(caminho, op) {
    const r = await this.req(caminho, op)
    if (r.status >= 300) {
      const e = new Error(`${r.status} ${caminho}: ${r.dados?.message}`)
      e.status = r.status
      throw e
    }
    return r.dados
  }
  async status(caminho, op) {
    return (await this.req(caminho, op)).status
  }
}

const novaConta = async () => {
  const c = new Cliente()
  await c.ok('/api/auth/dev', { metodo: 'POST', corpo: { email: EMAIL } })
  return c
}

// --- Conta Google
const anon = new Cliente()
ok((await anon.status('/api/perfis')) === 401, 'sem a conta Google não vê perfis')
ok((await anon.status('/api/auth/dev', { metodo: 'POST', corpo: { email: 'intruso@gmail.com' } })) === 403, 'e-mail fora da lista não entra')
const forjado = new Cliente()
forjado.cookies.th_conta = 'eyJ0IjoiY29udGEiLCJlbWFpbCI6ImFnZW5jaWFAdGVzdGUubG9jYWwiLCJleHAiOjk5OTk5OTk5OTk5OTl9.assinaturafalsa'
ok((await forjado.status('/api/perfis')) === 401, 'cookie de conta forjado é recusado')
const conta = await novaConta()
ok((await conta.ok('/api/conta')).email === EMAIL, 'conta da agência autenticada')
ok((await conta.ok('/api/perfis')).length === 0, 'banco começa sem perfis')

// --- Tags padrão
const tags0 = await conta.ok('/api/tags')
const tagTodos = tags0.find((t) => t.base)
const tagDesign = tags0.find((t) => t.nome === 'Design')
ok(tagTodos && tagDesign && tagTodos.permissoes.join() === 'conteudos,agenda', 'tags padrão criadas sozinhas (@todos libera Conteúdos e Agenda)')

// --- Perfis e CEO
ok((await conta.status('/api/perfis', { metodo: 'POST', corpo: { nome: 'X', codigo: '12' } })) === 400, 'código curto é recusado')
const bia = await conta.ok('/api/perfis', { metodo: 'POST', corpo: { nome: 'Bia', cor: '#ff6b1a', codigo: '987654' } })
ok(bia.ceo === true && bia.codigo_hash === undefined, 'primeiro perfil vira CEO e o código não volta')
ok((await conta.status('/api/perfis', { metodo: 'POST', corpo: { nome: 'Ana', codigo: '1234' } })) === 403, 'sem autorização de CEO não cria perfil')
ok(
  (await conta.status('/api/perfis', { metodo: 'POST', corpo: { nome: 'Ana', codigo: '1234', autorizacao: { perfil: bia.id, codigo: '0000' } } })) === 403,
  'autorização com código errado é recusada',
)
const ana = await conta.ok('/api/perfis', {
  metodo: 'POST',
  corpo: { nome: 'Ana', cor: '#0ea5e9', codigo: '1234', tags: [tagDesign.id, tagTodos.id, 'naoexiste'], autorizacao: { perfil: bia.id, codigo: '987654' } },
})
ok(ana.ceo === false && ana.tags.join() === tagDesign.id, 'CEO autoriza perfil com tag (inválidas e @todos ignoradas)')
ok(ana.permissoes.join() === 'conteudos,clientes,agenda', 'permissões = @todos + tags do perfil')
ok((await conta.ok('/api/perfis')).every((p) => p.codigo_hash === undefined), 'lista de perfis não expõe códigos')

// sessões: cada pessoa num "navegador"
const sAna = await novaConta()
ok((await sAna.status('/api/tudo')) === 403, 'sem entrar no perfil não vê os dados')
ok((await sAna.status('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: ana.id, codigo: '0000' } })) === 400, 'código errado é recusado')
const entrou = await sAna.ok('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: ana.id, codigo: '1234' } })
ok(entrou.id === ana.id && sAna.cookies.th_perfil, 'entrar no perfil cria a sessão (cookie)')
ok((await sAna.ok('/api/perfis/eu')).id === ana.id, 'sessão do perfil reconhecida')
const sBia = await novaConta()
await sBia.ok('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: bia.id, codigo: '987654' } })

// bloqueio por tentativas
const chute = await novaConta()
const cobaia = await conta.ok('/api/perfis', { metodo: 'POST', corpo: { nome: 'Teste', codigo: '1111', autorizacao: { perfil: bia.id, codigo: '987654' } } })
for (let i = 0; i < 5; i++) await chute.req('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: cobaia.id, codigo: '0000' } })
ok((await chute.status('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: cobaia.id, codigo: '1111' } })) === 429, '5 códigos errados bloqueiam o perfil por 5 minutos')
await sBia.ok(`/api/perfis/${cobaia.id}`, { metodo: 'DELETE' })

ok((await conta.status(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '9999', nome: 'X' } })) === 400, 'editar perfil exige o código atual')
ok((await conta.status(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '1234', ceo: true } })) === 403, 'ninguém se dá CEO sozinho')
ok((await conta.status(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '1234', tags: [] } })) === 403, 'ninguém mexe nas próprias tags')
ok((await sAna.status('/api/tags', { metodo: 'POST', corpo: { nome: 'Hack' } })) === 403, 'quem não é CEO não cria tag')
const editado = await conta.ok(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '1234', nome: 'Ana Paula', codigo_novo: '5555' } })
ok(editado.nome === 'Ana Paula', 'perfil editado pela própria pessoa')
ok((await sBia.ok(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { codigo_novo: '4321' } })).id === ana.id, 'CEO redefine código esquecido')
ok((await sAna.status('/api/tudo')) === 403, 'código redefinido: quem estava dentro precisa entrar de novo')
await sAna.ok('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: ana.id, codigo: '4321' } })
ok((await conta.status(`/api/perfis/${bia.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '987654', ceo: false } })) === 400, 'não dá para ficar sem CEO')
ok((await sAna.status(`/api/perfis/${bia.id}`, { metodo: 'DELETE' })) === 403, 'quem não é CEO não exclui perfis')

const caio = await sBia.ok('/api/perfis', { metodo: 'POST', corpo: { nome: 'Caio', codigo: '1111', ceo: true } })
const duda = await sBia.ok('/api/perfis', { metodo: 'POST', corpo: { nome: 'Duda', codigo: '2222', ceo: true } })
ok(caio.ceo && duda.ceo, 'CEO dá a tag de CEO (3 vagas preenchidas)')
ok((await sBia.status(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { ceo: true } })) === 400, 'quarta vaga de CEO é recusada')
await sBia.ok(`/api/perfis/${duda.id}`, { metodo: 'PATCH', corpo: { ceo: false } })
ok((await conta.ok('/api/perfis')).find((p) => p.id === duda.id).ceo === false, 'CEO tira a tag de CEO e libera a vaga')

// --- Segurança do código: vale o mesmo bloqueio em todas as rotas, e trocar o código derruba as sessões
const eliCorpo = { nome: 'Eli', codigo: '1357', autorizacao: { perfil: bia.id, codigo: '987654' } }
const eli = await conta.ok('/api/perfis', { metodo: 'POST', corpo: eliCorpo })
const chutes = await Promise.all(Array.from({ length: 20 }, (_, i) => conta.status(`/api/perfis/${eli.id}`, { metodo: 'PATCH', corpo: { codigo_atual: String(i).padStart(4, '0') } })))
ok(chutes.filter((s) => s === 400).length <= 5 && chutes.includes(429), 'editar perfil: no máximo 5 códigos errados, mesmo enviados ao mesmo tempo')
ok((await conta.status(`/api/perfis/${eli.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '1357' } })) === 429, 'perfil bloqueado não aceita nem o código certo por outra rota')
await sBia.ok(`/api/perfis/${eli.id}`, { metodo: 'PATCH', corpo: { codigo_novo: '2468' } })
const [eli1, eli2] = [await novaConta(), await novaConta()]
for (const s of [eli1, eli2]) await s.ok('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: eli.id, codigo: '2468' } })
ok(true, 'CEO redefinir o código libera o perfil bloqueado')
await eli1.ok(`/api/perfis/${eli.id}`, { metodo: 'PATCH', corpo: { codigo_atual: '2468', codigo_novo: '8642' } })
ok((await eli1.status('/api/tudo')) === 200 && (await eli2.status('/api/tudo')) === 403, 'trocar o código tira os outros aparelhos e mantém o de quem trocou')
for (let i = 0; i < 5; i++) await conta.req('/api/perfis', { metodo: 'POST', corpo: { nome: 'Z', codigo: '1111', autorizacao: { perfil: caio.id, codigo: '0000' } } })
ok((await conta.status('/api/perfis', { metodo: 'POST', corpo: { nome: 'Z', codigo: '1111', autorizacao: { perfil: caio.id, codigo: '1111' } } })) === 429, 'autorização de CEO também bloqueia depois de 5 erros')
await sBia.ok(`/api/perfis/${eli.id}`, { metodo: 'DELETE' })

// --- Conteúdos, clientes e áreas
const cli = await sAna.ok('/api/clientes', { metodo: 'POST', corpo: { empresa: 'Mercado Teste', cor: '#ff6b1a' } })
ok(cli.id && cli.status === 'Ativo', 'cliente cadastrado')
ok((await sAna.status('/api/clientes', { metodo: 'POST', corpo: { empresa: 'X', link_drive: 'javascript:alert(1)' } })) === 400, 'link inválido é recusado')
const ficha = await sAna.ok(`/api/clientes/${cli.id}`, {
  metodo: 'PATCH',
  corpo: { responsavel: bia.id, segmento: 'Supermercado', whatsapp: '(84) 99999-0000', inicio: '2026-01-10', link_drive: 'https://drive.google.com/drive/folders/abc' },
})
ok(ficha.whatsapp && ficha.inicio === '2026-01-10' && ficha.empresa === 'Mercado Teste', 'ficha do cliente atualizada')

const fd = new FormData()
fd.append('titulo', 'Ofertas de fim de semana')
fd.append('cliente', cli.id)
fd.append('formato', 'Carrossel')
fd.append('status', 'ideia')
fd.append('responsavel', bia.id)
fd.append('data_publicacao', '2026-12-05')
fd.append('arte', new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], { type: 'image/png' }), 'arte.png')
const post = await sAna.ok('/api/conteudos', { metodo: 'POST', form: fd })
ok(post.id && post.arte && post.data_publicacao === '2026-12-05', 'conteúdo criado com arte')
const arte = await sAna.req(`/api/conteudos/${post.id}/arte`)
ok(arte.status === 200 && new Uint8Array(arte.dados)[1] === 0x50, 'arte baixada pela API')
ok((await anon.status(`/api/conteudos/${post.id}/arte`)) === 401, 'arte não abre sem login')
ok((await sAna.status(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { status: 'postado' } })) === 403, 'quem não é quem posta não marca como postado')
const movido = await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { status: 'postado', link_post: 'https://instagram.com/p/abc' } })
ok(movido.status === 'postado' && movido.arte === post.arte && movido.titulo === post.titulo, 'conteúdo movido para Postado sem perder dados')
await sAna.ok('/api/atividades', { metodo: 'POST', corpo: { acao: 'postou', descricao: post.titulo, conteudo: post.id } })
await sBia.ok(`/api/conteudos/${post.id}/comentarios`, { metodo: 'POST', corpo: { texto: 'Ficou ótimo!' } })
const tudoAna = await sAna.ok('/api/tudo')
ok(tudoAna.atividades[0]?.autor === ana.id && tudoAna.comentarios[post.id] === 1, 'feed e comentários registram o perfil da sessão')
ok(tudoAna.clientes[0].whatsapp !== undefined, 'com a tag de Clientes vê a ficha completa')

// perfil só com @todos: vê conteúdos, mas não a ficha dos clientes
const eva = await sBia.ok('/api/perfis', { metodo: 'POST', corpo: { nome: 'Eva', codigo: '3333' } })
const sEva = await novaConta()
await sEva.ok('/api/perfis/entrar', { metodo: 'POST', corpo: { perfil: eva.id, codigo: '3333' } })
const tudoEva = await sEva.ok('/api/tudo')
ok(tudoEva.conteudos.length === 1 && tudoEva.clientes[0].whatsapp === undefined, 'só com @todos: vê conteúdos, clientes só com nome e cor')
ok((await sEva.status(`/api/clientes/${cli.id}`, { metodo: 'PATCH', corpo: { cidade: 'X' } })) === 403, 'sem a tag de Clientes não edita ficha (bloqueio no servidor)')
await sBia.ok(`/api/tags/${tagTodos.id}`, { metodo: 'PATCH', corpo: { permissoes: [] } })
ok((await sEva.status('/api/conteudos', { metodo: 'POST', corpo: { titulo: 'x', cliente: cli.id } })) === 403, 'sem nenhuma área: não cria conteúdo')
ok((await sEva.ok('/api/tudo')).conteudos.length === 0, 'sem nenhuma área: não recebe conteúdos')
await sBia.ok(`/api/tags/${tagTodos.id}`, { metodo: 'PATCH', corpo: { permissoes: ['conteudos', 'agenda'] } })

// --- Agenda
const ev = await sEva.ok('/api/eventos', { metodo: 'POST', corpo: { titulo: 'Reunião de pauta', tipo: 'reuniao', data: '2026-12-10', hora: '10:00', cliente: cli.id, link: 'https://meet.google.com/abc' } })
ok(ev.id && ev.autor === eva.id, 'compromisso marcado na agenda (autor = perfil da sessão)')
ok((await sEva.status('/api/eventos', { metodo: 'POST', corpo: { titulo: 'x', data: '2026-12-10', hora: '25:99' } })) === 400, 'horário inválido é recusado')
ok((await sEva.status('/api/eventos', { metodo: 'POST', corpo: { titulo: 'x', data: '2026-12-10', tipo: 'festa' } })) === 400, 'tipo inválido é recusado')
const evEd = await sAna.ok(`/api/eventos/${ev.id}`, { metodo: 'PATCH', corpo: { hora: '15:30' } })
ok(evEd.hora === '15:30' && evEd.titulo === 'Reunião de pauta', 'compromisso editado sem perder dados')
ok((await sEva.ok('/api/tudo')).eventos.length === 1, 'agenda aparece para quem tem a área')
await sBia.ok(`/api/tags/${tagTodos.id}`, { metodo: 'PATCH', corpo: { permissoes: ['conteudos'] } })
ok((await sEva.ok('/api/tudo')).eventos.length === 0, 'sem a área Agenda não recebe compromissos')
ok((await sEva.status(`/api/eventos/${ev.id}`, { metodo: 'DELETE' })) === 403, 'sem a área Agenda não exclui compromisso')
await sBia.ok(`/api/tags/${tagTodos.id}`, { metodo: 'PATCH', corpo: { permissoes: ['conteudos', 'agenda'] } })
await sEva.ok(`/api/eventos/${ev.id}`, { metodo: 'DELETE' })
ok((await sEva.ok('/api/tudo')).eventos.length === 0, 'compromisso excluído')

// --- Financeiro
ok((await sAna.status('/api/fin/cobrancas')) === 403, 'financeiro sem a tag que libera: recusado')
ok((await anon.status('/api/fin/cobrancas')) === 401, 'financeiro sem login: recusado')
const tagFin = await sBia.ok('/api/tags', { metodo: 'POST', corpo: { nome: '@Financeiro', cor: '#ef4444', permissoes: ['financeiro', 'hackear'] } })
ok(tagFin.nome === 'Financeiro' && tagFin.permissoes.join() === 'financeiro', 'CEO cria tag (permissões inválidas ignoradas)')
ok((await sBia.status('/api/tags', { metodo: 'POST', corpo: { nome: 'CEO' } })) === 400, 'nome CEO é reservado')
await sBia.ok(`/api/perfis/${ana.id}`, { metodo: 'PATCH', corpo: { tags: [tagDesign.id, tagFin.id] } })
ok((await sAna.ok('/api/fin/cobrancas')).length === 0, 'com a tag Financeiro a Ana acessa na hora (mesma sessão)')

const cob = await sBia.ok('/api/fin/cobrancas', { metodo: 'POST', corpo: { cliente: cli.id, descricao: 'Mensalidade dezembro', valor: '1500,50', vencimento: '2026-12-10' } })
ok(cob.status === 'aberto' && cob.valor === 1500.5, 'cobrança criada em aberto (vírgula aceita no valor)')
ok((await sBia.status('/api/fin/cobrancas', { metodo: 'POST', corpo: { cliente: cli.id, valor: -5, vencimento: '2026-12-10' } })) === 400, 'valor negativo é recusado')
const pg = new FormData()
pg.append('status', 'pago')
pg.append('pago_em', '2026-12-09')
pg.append('forma', 'Pix')
pg.append('comprovante', new Blob(['%PDF-1.4 teste'], { type: 'application/pdf' }), 'comprovante.pdf')
const paga = await sBia.ok(`/api/fin/cobrancas/${cob.id}`, { metodo: 'PATCH', form: pg })
ok(paga.status === 'pago' && paga.comprovante && paga.valor === 1500.5, 'cobrança paga com comprovante, sem perder o valor')
const arq = await sBia.req(`/api/fin/cobrancas/${cob.id}/arquivo`)
ok(arq.status === 200 && new TextDecoder().decode(arq.dados).startsWith('%PDF'), 'comprovante baixado')
ok((await sEva.status(`/api/fin/cobrancas/${cob.id}/arquivo`)) === 403, 'sem a tag não baixa o comprovante')
const exe = new FormData()
exe.append('descricao', 'x')
exe.append('valor', '1')
exe.append('data', '2026-12-01')
exe.append('arquivo', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'virus.exe')
ok((await sBia.status('/api/fin/recibos', { metodo: 'POST', form: exe })) === 400, 'tipo de arquivo perigoso é recusado')
const rec = await sBia.ok('/api/fin/recibos', { metodo: 'POST', corpo: { descricao: 'Canva Pro', categoria: 'Ferramentas e assinaturas', valor: 34.9, data: '2026-12-01' } })
ok(rec.valor === 34.9, 'recibo/despesa registrado')
await sBia.ok(`/api/fin/recibos/${rec.id}`, { metodo: 'DELETE' })
ok((await sBia.ok('/api/fin/recibos')).length === 0, 'recibo excluído')

// --- Contratos, despesas fixas, geração do mês e metas
ok((await sEva.status('/api/fin/contratos')) === 403, 'contratos: sem a tag do Financeiro, recusado')
ok((await sEva.status('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-01' } })) === 403, 'gerar mês: sem a tag, recusado')
ok((await sEva.status('/api/fin-config')) === 403, 'metas: sem a tag, recusado')
ok((await sBia.status('/api/fin/contratos', { metodo: 'POST', corpo: { cliente: cli.id, valor: 997, dia: 32 } })) === 400, 'contrato com dia 32 é recusado')
ok((await sBia.status('/api/fin/contratos', { metodo: 'POST', corpo: { cliente: 'naoexiste', valor: 997, dia: 15 } })) === 400, 'contrato de cliente inexistente é recusado')
const k1 = await sBia.ok('/api/fin/contratos', { metodo: 'POST', corpo: { cliente: cli.id, servico: 'Social media', valor: '997,00', dia: 31, inicio: '2026-06-01', renovacao: '2027-06-01', reajuste: 'IPCA' } })
ok(k1.situacao === 'ativo' && k1.valor === 997 && k1.dia === 31, 'contrato cadastrado (ativo por padrão)')
const k2 = await sBia.ok('/api/fin/contratos', { metodo: 'POST', corpo: { cliente: cli.id, servico: 'Tráfego', valor: 500, dia: 5, situacao: 'pausado' } })
const k3 = await sBia.ok('/api/fin/contratos', { metodo: 'POST', corpo: { cliente: cli.id, servico: 'Futuro', valor: 300, dia: 5, inicio: '2027-03-01' } })
const fx = await sBia.ok('/api/fin/fixas', { metodo: 'POST', corpo: { descricao: 'ChatGPT', categoria: 'Ferramentas e assinaturas', valor: 100, dia: 10 } })
ok(fx.situacao === 'ativo', 'despesa fixa cadastrada')
const g1 = await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-02' } })
ok(g1.cobrancas === 1 && g1.despesas === 1, 'gerar mês: só contrato ativo e já iniciado vira cobrança; fixa vira despesa')
const cobFev = (await sBia.ok('/api/fin/cobrancas')).filter((x) => x.vencimento.startsWith('2027-02'))
ok(cobFev.length === 1 && cobFev[0].vencimento === '2027-02-28' && cobFev[0].contrato === k1.id && cobFev[0].valor === 997, 'dia 31 vira o último dia de fevereiro')
const g2 = await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-02' } })
ok(g2.cobrancas === 0 && g2.despesas === 0, 'gerar de novo o mesmo mês não duplica')
// vencimento adiado para março: fevereiro não duplica e março ainda é gerado (conferido em g3)
await sBia.ok(`/api/fin/cobrancas/${cobFev[0].id}`, { metodo: 'PATCH', corpo: { vencimento: '2027-03-03' } })
ok((await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-02' } })).cobrancas === 0, 'adiar o vencimento para outro mês não duplica a mensalidade')
ok((await sBia.status('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-13' } })) === 400, 'mês inválido é recusado')
const g3 = await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-03' } })
ok(g3.cobrancas === 2, 'contrato com início futuro entra a partir do mês de início')
// abril: uma cobrança repetida (com contrato) e uma igual feita à mão (sem contrato)
await sBia.ok('/api/fin/cobrancas', { metodo: 'POST', corpo: { cliente: cli.id, descricao: 'Social media', valor: 997, vencimento: '2027-04-30', contrato: k1.id } })
await sBia.ok('/api/fin/cobrancas', { metodo: 'POST', corpo: { cliente: cli.id, descricao: 'Futuro', valor: '300,00', vencimento: '2027-04-05' } })
const g4 = await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2027-04' } })
ok(g4.cobrancas === 0 && g4.puladas.length === 1 && g4.puladas[0].valor === 300, 'gerar mês não cobra em dobro o que já foi repetido ou lançado à mão (e avisa)')
const dinheiro = []
for (const valor of ['34.90', '1.500', '1.500,00', '1500,5']) dinheiro.push((await sBia.ok('/api/fin/cobrancas', { metodo: 'POST', corpo: { cliente: cli.id, valor, vencimento: '2027-04-06' } })).valor)
ok(dinheiro.join() === '34.9,1500,1500,1500.5', 'valores com ponto e vírgula são lidos do jeito brasileiro')
ok((await sBia.status('/api/fin/cobrancas', { metodo: 'POST', corpo: { cliente: cli.id, valor: '1,500.00', vencimento: '2027-04-06' } })) === 400, 'valor em formato estranho é recusado')
for (const x of (await sBia.ok('/api/fin/cobrancas')).filter((x) => x.vencimento.startsWith('2027-04'))) await sBia.ok(`/api/fin/cobrancas/${x.id}`, { metodo: 'DELETE' })
await sBia.ok(`/api/fin/contratos/${k2.id}`, { metodo: 'PATCH', corpo: { situacao: 'encerrado' } })
ok((await sBia.ok('/api/fin/contratos')).find((x) => x.id === k2.id).situacao === 'encerrado', 'contrato encerrado')
const cfg = await sBia.ok('/api/fin-config', { metodo: 'PUT', corpo: { caixa_inicial: 1500.5, caixa_desde: '2026-12-01', meses_reserva: 3, meta_mensal: 8000, socios: 3, hackear: 'x' } })
ok(cfg.meta_mensal === 8000 && cfg.hackear === undefined, 'metas salvas (campos estranhos ignorados)')
ok((await sBia.ok('/api/fin-config')).caixa_inicial === 1500.5, 'metas lidas de volta')
ok((await sBia.status('/api/fin-config', { metodo: 'PUT', corpo: { meses_reserva: 99 } })) === 400, 'reserva acima de 24 meses é recusada')
// --- Estratégia de distribuição (só CEOs)
ok((await sEva.status('/api/estrategia')) === 403, 'estratégia: sem a tag do Financeiro, recusado')
ok((await sAna.status('/api/estrategia')) === 403, 'estratégia: com a tag do Financeiro mas sem ser CEO, recusado')
ok((await sAna.status('/api/estrategia', { metodo: 'PUT', corpo: { pct_socios: 100, pct_reserva: 0, pct_reinvest: 0 } })) === 403, 'estratégia: quem não é CEO não salva')
const est0 = await sBia.ok('/api/estrategia')
ok(est0.pct_socios === 40 && est0.pct_reserva === 30 && est0.pct_reinvest === 30 && est0.dia_retirada === 10, 'estratégia começa com 40/30/30 e retirada dia 10')
ok((await sBia.status('/api/estrategia', { metodo: 'PUT', corpo: { pct_socios: 50 } })) === 400, 'porcentagens que não somam 100% são recusadas')
ok((await sBia.status('/api/estrategia', { metodo: 'PUT', corpo: { dia_retirada: 32 } })) === 400, 'dia de retirada 32 é recusado')
ok((await sBia.status('/api/estrategia', { metodo: 'PUT', corpo: { apos_meta: 'bolso' } })) === 400, 'destino inválido depois da meta é recusado')
const est1 = await sBia.ok('/api/estrategia', { metodo: 'PUT', corpo: { pct_socios: 50, pct_reserva: 20, pct_reinvest: 30, revisado_em: '2026-12-08', reserva_guardada: '1.000,50'.replace('.', ''), hackear: 1 } })
ok(est1.pct_socios === 50 && est1.reserva_guardada === 1000.5 && est1.hackear === undefined, 'estratégia salva (campos estranhos ignorados)')
ok((await sBia.ok('/api/estrategia')).revisado_em === '2026-12-08', 'estratégia lida de volta')
ok((await sBia.ok('/api/fin-config')).pct_socios === undefined, 'metas do Financeiro não expõem a estratégia')
ok((await sAna.ok('/api/fin-config')).reserva_guardada === undefined, 'quem não é CEO não vê a estratégia pelas metas')
ok((await sBia.status('/api/estrategia', { metodo: 'PUT', corpo: { pct_socios: 40, pct_reserva: 30, pct_reinvest: 30, pct_impostos: 10 } })) === 400, 'com o pote de impostos as 4 porcentagens precisam somar 100%')
const est2 = await sBia.ok('/api/estrategia', { metodo: 'PUT', corpo: { pct_socios: 40, pct_reserva: 20, pct_reinvest: 30, pct_impostos: 10, limites: { 'Ferramentas e assinaturas': '250,5', Outros: '' } } })
ok(est2.pct_impostos === 10 && est2.limites['Ferramentas e assinaturas'] === 250.5 && est2.limites.Outros === undefined, 'pote de impostos e limites por categoria salvos')
ok((await sBia.status('/api/estrategia', { metodo: 'PUT', corpo: { limites: { Inventada: 10 } } })) === 400, 'limite de categoria inexistente é recusado')
ok((await sBia.status('/api/estrategia', { metodo: 'PUT', corpo: { limites: { 'Pró-labore': 10 } } })) === 400, 'retirada dos sócios não tem limite de gasto')
// potes
ok((await sAna.status('/api/potes/movimentos', { metodo: 'POST', corpo: { pote: 'reserva', sentido: 'entrada', valor: 10, data: '2026-12-01' } })) === 403, 'potes: quem não é CEO não mexe')
ok((await sBia.status('/api/potes/movimentos', { metodo: 'POST', corpo: { pote: 'bolso', sentido: 'entrada', valor: 10, data: '2026-12-01' } })) === 400, 'pote inexistente é recusado')
ok((await sBia.status('/api/potes/movimentos', { metodo: 'POST', corpo: { pote: 'reserva', sentido: 'entrada', valor: 0, data: '2026-12-01' } })) === 400, 'movimento sem valor é recusado')
const mv = await sBia.ok('/api/potes/movimentos', { metodo: 'POST', corpo: { pote: 'reinvest', sentido: 'entrada', valor: '500,00', descricao: 'Sobra extra', data: '2026-12-05' } })
ok(mv.valor === 500 && mv.pote === 'reinvest', 'entrada no pote de reinvestimento')
await sBia.ok('/api/potes/guardar-mes', { metodo: 'POST', corpo: { mes: '2026-11', reserva: 1017, reinvest: 1017.4, impostos: 0 } })
await sBia.ok('/api/potes/guardar-mes', { metodo: 'POST', corpo: { mes: '2026-11', reserva: 900, reinvest: 1000 } })
let movs = (await sBia.ok('/api/estrategia')).movimentos
ok(movs.filter((m) => m.mes === '2026-11').length === 2 && movs.find((m) => m.mes === '2026-11' && m.pote === 'reserva').valor === 900, 'guardar o mesmo mês de novo substitui (não duplica)')
ok((await sBia.status('/api/potes/guardar-mes', { metodo: 'POST', corpo: { mes: '2026-13' } })) === 400, 'guardar mês inválido é recusado')
await sBia.ok('/api/potes/guardar-mes', { metodo: 'POST', corpo: { mes: '2026-11' } })
ok((await sBia.ok('/api/estrategia')).movimentos.filter((m) => m.mes === '2026-11').length === 0, 'guardar com tudo zero desfaz o mês')
// objetivos
ok((await sAna.status('/api/objetivos', { metodo: 'POST', corpo: { nome: 'X', valor: 10 } })) === 403, 'objetivos: quem não é CEO não cria')
ok((await sBia.status('/api/objetivos', { metodo: 'POST', corpo: { nome: 'Sem valor' } })) === 400, 'objetivo sem valor é recusado')
const ob1 = await sBia.ok('/api/objetivos', { metodo: 'POST', corpo: { nome: 'Câmera nova', valor: '3.000,00'.replace('.', ''), prazo: '2027-06-30' } })
const ob2 = await sBia.ok('/api/objetivos', { metodo: 'POST', corpo: { nome: 'Curso', valor: 400 } })
ok(ob1.valor === 3000 && ob2.ordem === ob1.ordem + 1, 'objetivos criados na ordem')
await sBia.ok(`/api/objetivos/${ob2.id}`, { metodo: 'PATCH', corpo: { ordem: 0 } })
await sBia.ok(`/api/objetivos/${ob1.id}`, { metodo: 'PATCH', corpo: { ordem: 1 } })
ok((await sBia.ok('/api/estrategia')).objetivos[0].id === ob2.id, 'objetivo passado para a frente')
const feito = await sBia.ok(`/api/objetivos/${ob2.id}/concluir`, { metodo: 'POST', corpo: { valor: 380, data: '2026-12-08' } })
ok(feito.feito_em === '2026-12-08', '"Comprei" conclui o objetivo')
const e3 = await sBia.ok('/api/estrategia')
ok(e3.movimentos.some((m) => m.pote === 'reinvest' && m.sentido === 'saida' && m.valor === 380), '"Comprei" tira o valor do pote de reinvestimento')
ok(e3.objetivos[e3.objetivos.length - 1].id === ob2.id, 'concluídos vão para o fim da lista')
ok((await sBia.status(`/api/objetivos/${ob2.id}/concluir`, { metodo: 'POST', corpo: {} })) === 400, 'não conclui duas vezes')
await sBia.ok(`/api/potes/movimentos/${mv.id}`, { metodo: 'DELETE' })
await sBia.ok(`/api/objetivos/${ob1.id}`, { metodo: 'DELETE' })
const e4 = await sBia.ok('/api/estrategia')
ok(!e4.movimentos.some((m) => m.id === mv.id) && !e4.objetivos.some((o) => o.id === ob1.id), 'movimento e objetivo excluídos')
await sBia.ok('/api/estrategia', { metodo: 'PUT', corpo: { pct_socios: 40, pct_reserva: 30, pct_reinvest: 30, pct_impostos: 0 } })
// --- Importar lançamentos (planilha / Mobills)
ok((await sEva.status('/api/fin-importar', { metodo: 'POST', corpo: { recibos: [{ descricao: 'x', valor: 1, data: '2026-12-01' }] } })) === 403, 'importar: sem a tag do Financeiro, recusado')
ok((await sBia.status('/api/fin-importar', { metodo: 'POST', corpo: {} })) === 400, 'importar vazio é recusado')
ok((await sBia.status('/api/fin-importar', { metodo: 'POST', corpo: { cobrancas: [{ cliente: 'naoexiste', valor: 10, vencimento: '2026-11-15' }] } })) === 400, 'importar recebimento de cliente inexistente é recusado')
ok((await sBia.status('/api/fin-importar', { metodo: 'POST', corpo: { recibos: [{ descricao: 'x', valor: 1, data: '2026-12-01', categoria: 'Inventada' }] } })) === 400, 'importar com categoria inválida é recusado')
const lote = {
  cobrancas: [{ cliente: cli.id, descricao: 'Mercado padrao Sepetiba', valor: 997, vencimento: '2026-11-16' }],
  recibos: [
    { descricao: 'Uber Yury', valor: 40, data: '2026-11-20', categoria: 'Transporte' },
    { descricao: 'TARIFA BANCARIA PJ', valor: 34.5, data: '2026-11-16', categoria: 'Tarifas bancárias' },
  ],
}
const imp1 = await sAna.ok('/api/fin-importar', { metodo: 'POST', corpo: lote })
ok(imp1.cobrancas === 1 && imp1.recibos === 2 && imp1.repetidos === 0, 'importa recebimentos e despesas (quem tem a tag do Financeiro)')
const cobImp = (await sBia.ok('/api/fin/cobrancas')).find((x) => x.descricao === 'Mercado padrao Sepetiba')
ok(cobImp.status === 'pago' && cobImp.pago_em === '2026-11-16' && cobImp.obs === 'Importado', 'recebimento importado entra como pago na data')
ok((await sBia.ok('/api/fin/recibos')).some((x) => x.categoria === 'Transporte'), 'categorias novas (Transporte, Tarifas bancárias…) aceitas')
const imp2 = await sBia.ok('/api/fin-importar', { metodo: 'POST', corpo: lote })
ok(imp2.cobrancas === 0 && imp2.recibos === 0 && imp2.repetidos === 3, 'importar a mesma planilha de novo não duplica')
for (const x of await sBia.ok('/api/fin/cobrancas')) if (x.obs === 'Importado') await sBia.ok(`/api/fin/cobrancas/${x.id}`, { metodo: 'DELETE' })
for (const x of await sBia.ok('/api/fin/recibos')) if (x.obs === 'Importado') await sBia.ok(`/api/fin/recibos/${x.id}`, { metodo: 'DELETE' })
const bkj = (await sBia.req('/api/backup')).dados
ok(bkj.contratos.length === 3 && bkj.fixas.length === 1 && bkj.fin_config.length >= 1 && Array.isArray(bkj.movimentos_pote) && Array.isArray(bkj.objetivos), 'backup inclui contratos, despesas fixas, metas, potes e objetivos')
for (const x of await sBia.ok('/api/fin/cobrancas')) if (x.contrato) await sBia.ok(`/api/fin/cobrancas/${x.id}`, { metodo: 'DELETE' })
for (const x of await sBia.ok('/api/fin/recibos')) await sBia.ok(`/api/fin/recibos/${x.id}`, { metodo: 'DELETE' })
for (const k of [k1, k2, k3]) await sBia.ok(`/api/fin/contratos/${k.id}`, { metodo: 'DELETE' })
await sBia.ok(`/api/fin/fixas/${fx.id}`, { metodo: 'DELETE' })
ok((await sBia.ok('/api/fin/contratos')).length === 0, 'contratos excluídos')

// --- Tabela de preços (planos e avulsos) e itens do contrato
ok((await sEva.status('/api/fin/servicos')) === 403, 'tabela de preços: sem a tag, recusado')
const svs = await sBia.ok('/api/fin/servicos')
ok(svs.slice(0, 3).map((x) => x.valor).join() === '897,1497,1997' && svs.length === 13, 'planos Essencial/Crescimento/Turbo e 10 avulsos já vêm cadastrados')
ok(svs.find((x) => x.id === 'marca').valor === 5000 && svs.find((x) => x.id === 'encarte').valor === 400 && svs.find((x) => x.id === 'encarte-personalizado').valor === 70, 'avulsos com os preços atuais (marca, encartes)')
const enc = await sBia.ok('/api/fin/servicos/encarte', { metodo: 'PATCH', corpo: { valor: '150,00' } })
ok(enc.valor === 150, 'preço do encarte editado')
const kIt = await sBia.ok('/api/fin/contratos', {
  metodo: 'POST',
  corpo: { cliente: cli.id, servico: 'Plano Crescimento + 4× Encarte', valor: 1, dia: 10, itens: JSON.stringify([{ servico: 'plano-crescimento', nome: 'Plano Crescimento', qtd: 1, valor: 1497 }, { servico: 'encarte', nome: 'Encarte', qtd: 4, valor: '150,00' }]) },
})
ok(kIt.valor === 2097 && kIt.itens.length === 2 && kIt.itens[1].qtd === 4, 'valor do contrato = soma dos itens (o servidor recalcula)')
const kIt2 = await sBia.ok(`/api/fin/contratos/${kIt.id}`, { metodo: 'PATCH', corpo: { itens: [{ nome: 'Plano Turbo', qtd: 1, valor: 1997 }] } })
ok(kIt2.valor === 1997 && (await sBia.ok('/api/fin/contratos'))[0].itens[0].nome === 'Plano Turbo', 'editar os itens atualiza o valor')
ok((await sBia.status(`/api/fin/contratos/${kIt.id}`, { metodo: 'PATCH', corpo: { itens: [{ nome: '', valor: 5 }] } })) === 400, 'item sem nome é recusado')
ok((await sBia.status(`/api/fin/contratos/${kIt.id}`, { metodo: 'PATCH', corpo: { itens: 'xx' } })) === 400, 'itens inválidos são recusados')
await sBia.ok(`/api/fin/contratos/${kIt.id}`, { metodo: 'DELETE' })

await sBia.ok(`/api/tags/${tagFin.id}`, { metodo: 'PATCH', corpo: { permissoes: [] } })
ok((await sAna.status('/api/fin/cobrancas')) === 403, 'CEO edita a tag e o acesso é retirado na hora')
ok((await sBia.status(`/api/tags/${tagTodos.id}`, { metodo: 'DELETE' })) === 400, '@todos não pode ser excluída')
await sBia.ok(`/api/tags/${tagFin.id}`, { metodo: 'DELETE' })
ok((await conta.ok('/api/perfis')).find((p) => p.id === ana.id).tags.join() === tagDesign.id, 'excluir tag tira ela de quem tinha')

// --- Versão (atualização automática das telas) e backup
const v1 = (await sAna.ok('/api/versao')).versao
await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { legenda: 'nova' } })
ok((await sAna.ok('/api/versao')).versao > v1, 'versão muda a cada alteração (as telas se atualizam)')
ok((await sAna.status('/api/backup')) === 403, 'backup só para CEO')
const bk = await sBia.req('/api/backup')
ok(bk.status === 200 && bk.dados.clientes.length === 1 && bk.dados.perfis.length > 0 && Array.isArray(bk.dados.eventos) && Array.isArray(bk.dados.anexos), 'CEO baixa o backup completo (com a agenda e a lista de arquivos extras)')

// --- Demanda com várias pessoas e arquivos (bruto, resultado, arte em vídeo)
const dem = new FormData()
dem.append('titulo', 'Vídeo última promo do ano')
dem.append('cliente', cli.id)
dem.append('envolvidos', JSON.stringify([
  { perfil: eva.id, tarefa: 'Enviar roteiro para o cliente gravar', feito: false },
  { perfil: ana.id, tarefa: 'Editar o vídeo', feito: false },
  { perfil: 'naoexiste', tarefa: 'x' },
]))
dem.append('link_bruto', 'https://drive.google.com/drive/folders/bruto')
dem.append('bruto', new Blob([new Uint8Array(3000).fill(7)], { type: 'video/mp4' }), 'bruto.mp4')
dem.append('arte', new Blob([new Uint8Array(5000).fill(9)], { type: 'video/mp4' }), 'final.mp4')
const d1 = await sAna.ok('/api/conteudos', { metodo: 'POST', form: dem })
ok(d1.envolvidos.length === 2 && d1.envolvidos[0].tarefa.startsWith('Enviar'), 'demanda com 2 etapas, cada uma com sua tarefa (pessoa inexistente ignorada)')
const comEntrega = await sAna.ok(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', corpo: { envolvidos: [{ ...d1.envolvidos[0], entrega: '2026-12-03' }, d1.envolvidos[1]] } })
ok(comEntrega.envolvidos[0].entrega === '2026-12-03' && comEntrega.envolvidos[1].entrega === '', 'cada pessoa tem sua data de entrega (separada da publicação)')
ok((await sAna.status(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', corpo: { envolvidos: [{ perfil: eva.id, entrega: '03/12/2026' }] } })) === 400, 'data de entrega inválida é recusada')
// Aceite da demanda (tipo aceitar uma missão)
ok(d1.envolvidos[1].aceito && !d1.envolvidos[0].aceito, 'quem cria e se coloca na demanda já fica aceito; os outros aguardam aceite')
const aceiteForjado = await sAna.ok(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', corpo: { envolvidos: [{ ...comEntrega.envolvidos[0], aceito: '2020-01-01T00:00:00Z' }, comEntrega.envolvidos[1]] } })
ok(!aceiteForjado.envolvidos[0].aceito && aceiteForjado.envolvidos[1].aceito === d1.envolvidos[1].aceito, 'ninguém marca o aceite pelos outros (o servidor ignora)')
ok((await sBia.status(`/api/conteudos/${d1.id}/aceitar`, { metodo: 'POST' })) === 403, 'quem não está na demanda não aceita')
const aceita = await sEva.ok(`/api/conteudos/${d1.id}/aceitar`, { metodo: 'POST' })
ok(aceita.envolvidos[0].aceito && aceita.envolvidos[0].entrega === '2026-12-03', 'pessoa marcada aceita a demanda (sem perder a data de entrega)')
const reaceita = await sEva.ok(`/api/conteudos/${d1.id}/aceitar`, { metodo: 'POST' })
ok(reaceita.envolvidos[0].aceito === aceita.envolvidos[0].aceito, 'aceitar de novo mantém o horário do primeiro aceite')
const posEdicao = await sAna.ok(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', corpo: { envolvidos: aceita.envolvidos.map((e) => ({ ...e, aceito: '' })) } })
ok(posEdicao.envolvidos[0].aceito === aceita.envolvidos[0].aceito, 'editar a demanda não apaga o aceite de ninguém')
ok(d1.bruto.startsWith('brutos/') && d1.arte.startsWith('artes/') && d1.link_bruto, 'material bruto e arte final em vídeo enviados')
const parcial = await fetch(BASE + `/api/conteudos/${d1.id}/arquivo/arte`, { headers: { cookie: Object.entries(sAna.cookies).map(([k, v]) => `${k}=${v}`).join('; '), range: 'bytes=0-99' } })
ok(parcial.status === 206 && parcial.headers.get('content-range') === 'bytes 0-99/5000' && (await parcial.arrayBuffer()).byteLength === 100, 'vídeo carrega em partes (prévia no iPhone)')
const feitoForjado = await sEva.ok(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', corpo: { envolvidos: d1.envolvidos.map((e) => ({ ...e, feito: true })) } })
ok(feitoForjado.envolvidos.every((e) => !e.feito), 'salvar a ficha não marca a etapa de ninguém como entregue')
const marcado = (await sEva.ok(`/api/conteudos/${d1.id}/entregar`, { metodo: 'POST', corpo: { etapa: d1.envolvidos[0].id } })).conteudo
ok(marcado.envolvidos[0].feito === true && marcado.arte === d1.arte, 'tarefa marcada como feita sem perder os arquivos')
const res = new FormData()
res.append('resultado', new Blob([new Uint8Array(100)], { type: 'image/png' }), 'editado.png')
res.append('remover_bruto', 'true')
const d2 = await sAna.ok(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', form: res })
ok(d2.resultado.startsWith('resultados/') && d2.bruto === '' && d2.envolvidos.length === 2, 'resultado enviado e bruto removido (envolvidos mantidos)')
ok((await sAna.status(`/api/conteudos/${d1.id}/arquivo/bruto`)) === 404, 'arquivo removido some de verdade')
ok((await sAna.status(`/api/conteudos/${d1.id}/arquivo/senha`)) === 404, 'campo de arquivo inválido é recusado')
const exe2 = new FormData()
exe2.append('bruto', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'v.exe')
ok((await sAna.status(`/api/conteudos/${d1.id}`, { metodo: 'PATCH', form: exe2 })) === 400, 'material bruto não aceita executável')
ok((await sAna.ok('/api/tudo')).conteudos.find((x) => x.id === d1.id).envolvidos.length === 2, 'lista de conteúdos traz quem participa')
// --- Várias mídias por caixa (arquivos extras sobem um por vez)
const anexo = (campo, blob, nome) => { const f = new FormData(); f.append('campo', campo); f.append('arquivo', blob, nome); return f }
const ax1 = await sAna.ok(`/api/conteudos/${d1.id}/anexos`, { metodo: 'POST', form: anexo('resultado', new Blob([new Uint8Array(4000).fill(3)], { type: 'video/mp4' }), 'versao2.mp4') })
const ax2 = await sEva.ok(`/api/conteudos/${d1.id}/anexos`, { metodo: 'POST', form: anexo('resultado', new Blob([new Uint8Array(50)], { type: 'image/jpeg' }), 'capa.jpg') })
ok(ax1.id && ax1.campo === 'resultado' && ax1.nome === 'versao2.mp4' && !('chave' in ax1) && ax2.autor === eva.id, 'sobe vários arquivos na mesma caixa (cada um no seu envio, sem expor o caminho interno)')
ok((await sAna.status(`/api/conteudos/${d1.id}/anexos`, { metodo: 'POST', form: anexo('senha', new Blob(['x'], { type: 'image/png' }), 'a.png') })) === 400, 'caixa de arquivo inválida é recusada')
ok((await sAna.status(`/api/conteudos/${d1.id}/anexos`, { metodo: 'POST', form: anexo('resultado', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'v.exe') })) === 400, 'arquivo extra também não aceita executável')
ok((await sAna.status(`/api/conteudos/naoexiste/anexos`, { metodo: 'POST', form: anexo('resultado', new Blob(['x'], { type: 'image/png' }), 'a.png') })) === 404, 'arquivo extra só em demanda que existe')
const lAx = (await sAna.ok('/api/tudo')).conteudos.find((x) => x.id === d1.id).anexos
ok(lAx.length === 2 && lAx.every((a) => !('chave' in a)), 'a lista de conteúdos traz os arquivos extras de cada demanda')
const pAx = await fetch(BASE + `/api/conteudos/${d1.id}/anexos/${ax1.id}`, { headers: { cookie: Object.entries(sAna.cookies).map(([k, v]) => `${k}=${v}`).join('; '), range: 'bytes=0-9' } })
ok(pAx.status === 206 && pAx.headers.get('content-range') === 'bytes 0-9/4000', 'arquivo extra abre (vídeo em partes, para o iPhone)')
ok((await anon.status(`/api/conteudos/${d1.id}/anexos/${ax1.id}`)) === 401, 'arquivo extra não abre sem login')
ok((await sAna.status(`/api/conteudos/outro/anexos/${ax1.id}`)) === 404, 'arquivo extra só abre pela própria demanda')
ok((await sAna.status(`/api/conteudos/${d1.id}/anexos/${ax2.id}`, { metodo: 'DELETE' })) === 204 && (await sAna.status(`/api/conteudos/${d1.id}/anexos/${ax2.id}`)) === 404, 'tirar um arquivo extra apaga de verdade')
await sAna.ok(`/api/conteudos/${d1.id}`, { metodo: 'DELETE' })
ok((await sAna.status(`/api/conteudos/${d1.id}/anexos/${ax1.id}`)) === 404, 'excluir a demanda leva junto os arquivos extras')

// --- Fluxo de produção: etapas em ordem, entregar passa o bastão, pedir ajuste devolve
const fp = await sAna.ok('/api/conteudos', {
  metodo: 'POST',
  corpo: {
    titulo: 'Reels do açougue', cliente: cli.id, formato: 'Reels', responsavel: bia.id,
    envolvidos: [
      { id: 'etapa1', perfil: ana.id, tarefa: 'Roteiro' },
      { id: 'etapa2', perfil: eva.id, tarefa: 'Captação' },
      { id: 'etapa3', perfil: ana.id, tarefa: 'Edição' },
    ],
  },
})
ok(fp.envolvidos.length === 3 && fp.envolvidos[2].perfil === ana.id && fp.envolvidos.map((e) => e.id).join() === 'etapa1,etapa2,etapa3', 'a mesma pessoa pode ter mais de uma etapa (cada etapa com seu id, em ordem)')
ok((await sAna.status(`/api/conteudos/${fp.id}`, { metodo: 'PATCH', corpo: { status: 'agendado' } })) === 403, 'só quem posta muda a etapa do quadro')
ok((await sEva.status(`/api/conteudos/${fp.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'etapa1' } })) === 403, 'ninguém entrega a etapa de outra pessoa')
const ent1 = await sAna.ok(`/api/conteudos/${fp.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'etapa1', nota: 'Roteiro no Drive' } })
ok(ent1.proximo === eva.id && !ent1.pronto && ent1.conteudo.status === 'criacao', 'entregar passa o bastão para a próxima pessoa e o card vai para Criação')
ok(ent1.conteudo.envolvidos[0].feito && ent1.conteudo.envolvidos[0].entregue && ent1.conteudo.envolvidos[0].nota === 'Roteiro no Drive', 'a entrega guarda o horário e o recado')
const reEd = await sAna.ok(`/api/conteudos/${fp.id}`, { metodo: 'PATCH', corpo: { envolvidos: ent1.conteudo.envolvidos.map((e) => ({ ...e, entregue: '2020-01-01', nota: 'forjado' })) } })
ok(reEd.envolvidos[0].entregue === ent1.conteudo.envolvidos[0].entregue && reEd.envolvidos[0].nota === 'Roteiro no Drive', 'editar a ficha não forja horário nem recado de entrega')
const fichaVelha = await sAna.ok(`/api/conteudos/${fp.id}`, { metodo: 'PATCH', corpo: { titulo: 'Reels do açougue', envolvidos: fp.envolvidos } })
ok(fichaVelha.envolvidos[0].feito && fichaVelha.envolvidos[0].nota === 'Roteiro no Drive', 'salvar uma ficha aberta antes da entrega não apaga a entrega')
await sEva.ok(`/api/conteudos/${fp.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'etapa2' } })
const ent3 = await sBia.ok(`/api/conteudos/${fp.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'etapa3' } })
ok(ent3.pronto && ent3.proximo === '' && ent3.conteudo.status === 'revisao', 'quem posta pode entregar por alguém; tudo entregue → Revisão interna')
ok((await sAna.status(`/api/conteudos/${fp.id}/devolver`, { metodo: 'POST', corpo: { etapa: 'etapa2' } })) === 400, 'pedir ajuste exige o motivo')
const dev = await sBia.ok(`/api/conteudos/${fp.id}/devolver`, { metodo: 'POST', corpo: { etapa: 'etapa2', motivo: 'Faltou o close da picanha' } })
ok(!dev.envolvidos[1].feito && dev.envolvidos[1].ajuste === 'Faltou o close da picanha' && dev.status === 'criacao', 'pedir ajuste devolve a etapa para a pessoa e o card volta para Criação')
const ent2b = await sEva.ok(`/api/conteudos/${fp.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'etapa2' } })
await sBia.ok(`/api/conteudos/${fp.id}`, { metodo: 'PATCH', corpo: { status: 'agendado' } })
ok((await sEva.status(`/api/conteudos/${fp.id}/devolver`, { metodo: 'POST', corpo: { etapa: 'etapa2', motivo: 'x' } })) === 403, 'depois de agendado, só quem posta (ou CEO) pede ajuste')
await sBia.ok(`/api/conteudos/${fp.id}`, { metodo: 'PATCH', corpo: { status: 'revisao' } })
ok(ent2b.pronto && ent2b.conteudo.envolvidos[1].ajuste === '' && ent2b.conteudo.status === 'revisao', 'entregar o ajuste limpa o pedido e volta para Revisão')
ok((await sBia.ok(`/api/conteudos/${fp.id}`, { metodo: 'PATCH', corpo: { status: 'postado' } })).status === 'postado', 'quem posta marca como postado')
await sAna.ok(`/api/conteudos/${fp.id}`, { metodo: 'DELETE' })

// --- Papéis: só a social media (ou CEO) é "Quem posta", agenda e posta
const semPapel = await sAna.ok('/api/conteudos', { metodo: 'POST', corpo: { titulo: 'Story da padaria', cliente: cli.id } })
ok((await sAna.status(`/api/conteudos/${semPapel.id}`, { metodo: 'PATCH', corpo: { responsavel: ana.id } })) === 400, 'quem posta precisa ter a tag Social media (ou ser CEO)')
ok((await sAna.status(`/api/conteudos/${semPapel.id}`, { metodo: 'PATCH', corpo: { status: 'agendado' } })) === 403, 'sem a tag Social media ninguém agenda (nem em post sem quem posta)')
ok((await sAna.status('/api/conteudos', { metodo: 'POST', corpo: { titulo: 'x', cliente: cli.id, status: 'postado' } })) === 403, 'não dá para criar já como postado sem ser social media')
await sBia.ok(`/api/perfis/${eva.id}`, { metodo: 'PATCH', corpo: { tags: ['social'] } })
const comPapel = await sEva.ok(`/api/conteudos/${semPapel.id}`, { metodo: 'PATCH', corpo: { responsavel: eva.id, status: 'agendado' } })
ok(comPapel.responsavel === eva.id && comPapel.status === 'agendado', 'com a tag Social media a pessoa vira quem posta e agenda')
ok((await sBia.ok(`/api/conteudos/${semPapel.id}`, { metodo: 'PATCH', corpo: { status: 'postado' } })).status === 'postado', 'CEO também pode postar no lugar da social media')
await sBia.ok(`/api/perfis/${eva.id}`, { metodo: 'PATCH', corpo: { tags: [] } })
await sBia.ok(`/api/conteudos/${semPapel.id}`, { metodo: 'DELETE' })

// --- 🚀 Tráfego (ramal opcional)
const tp = await sBia.ok('/api/conteudos', { metodo: 'POST', corpo: { titulo: 'Reels oferta do fim de semana', cliente: cli.id, responsavel: bia.id, status: 'revisao' } })
ok(tp.trafego === null, 'post novo não vai para o tráfego sozinho')
const pedido = { perfil: eva.id, canais: ['Meta Ads', 'Hack'], verba: '150,50', recado: 'Público 5 km da loja' }
ok((await sBia.status(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: pedido })) === 400, 'só manda para o tráfego depois de agendar')
await sBia.ok(`/api/conteudos/${tp.id}`, { metodo: 'PATCH', corpo: { status: 'agendado' } })
ok((await sAna.status(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: pedido })) === 403, 'quem não é a social media do post não manda para o tráfego')
ok((await sBia.status(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: { ...pedido, perfil: ana.id } })) === 400, 'só manda para quem tem a tag Tráfego pago')
await sBia.ok(`/api/perfis/${eva.id}`, { metodo: 'PATCH', corpo: { tags: ['trafego'] } })
ok((await sBia.status(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: { ...pedido, canais: ['Hack'] } })) === 400, 'precisa escolher Meta Ads, Google Ads ou Impulsionar')
const t1 = await sBia.ok(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: pedido })
ok(t1.trafego.status === 'aguardando' && t1.trafego.perfil === eva.id && t1.trafego.canais.join() === 'Meta Ads' && t1.trafego.verba === 150.5 && t1.trafego.pedido_por === bia.id, 'social media manda para o tráfego (opções inválidas ignoradas, verba com vírgula)')
ok((await sAna.status(`/api/conteudos/${tp.id}/trafego/aprovar`, { metodo: 'POST' })) === 403, 'só quem cuida do tráfego aprova')
ok((await sEva.status(`/api/conteudos/${tp.id}/trafego/no_ar`, { metodo: 'POST' })) === 400, 'não pula etapa (no ar só depois de aprovar)')
ok((await sEva.status(`/api/conteudos/${tp.id}/trafego/ajuste`, { metodo: 'POST', corpo: {} })) === 400, 'pedir ajuste do tráfego exige o motivo')
const tAj = await sEva.ok(`/api/conteudos/${tp.id}/trafego/ajuste`, { metodo: 'POST', corpo: { motivo: 'Legenda sem o preço' } })
ok(tAj.trafego.status === 'ajuste' && tAj.trafego.ajuste === 'Legenda sem o preço', 'tráfego pede ajuste e o post volta para a social media')
const tRe = await sBia.ok(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: pedido })
ok(tRe.trafego.status === 'aguardando' && tRe.trafego.ajuste === '', 'social media reenvia depois do ajuste')
const tAp = await sEva.ok(`/api/conteudos/${tp.id}/trafego/aprovar`, { metodo: 'POST' })
ok(tAp.trafego.status === 'aprovado' && tAp.trafego.aprovado_em, 'tráfego aprova o conteúdo para anúncio')
ok((await sBia.status(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: pedido })) === 400, 'depois de aprovado, o pedido não é sobrescrito')
const forja = await sEva.ok(`/api/conteudos/${tp.id}`, { metodo: 'PATCH', corpo: { legenda: 'ok', trafego: { status: 'encerrado' } } })
ok(forja.trafego.status === 'aprovado', 'ninguém muda o tráfego pela edição da ficha')
ok((await sEva.status(`/api/conteudos/${tp.id}/trafego/no_ar`, { metodo: 'POST', corpo: { inicio: '2026-12-10', fim: '2026-12-05' } })) === 400, 'fim da campanha antes do início é recusado')
const tAr = await sEva.ok(`/api/conteudos/${tp.id}/trafego/no_ar`, { metodo: 'POST', corpo: { link: 'https://business.facebook.com/adsmanager/123', inicio: '2026-12-10', fim: '2026-12-17' } })
ok(tAr.trafego.status === 'no_ar' && tAr.trafego.fim === '2026-12-17' && tAr.trafego.link.includes('adsmanager'), 'anúncio no ar com link e datas')
ok((await sBia.status(`/api/conteudos/${tp.id}/trafego`, { metodo: 'DELETE' })) === 400, 'não tira do tráfego com o anúncio no ar')
ok((await sAna.ok('/api/tudo')).conteudos.find((x) => x.id === tp.id).trafego.status === 'no_ar', 'toda a equipe vê a etapa do tráfego')
const tFim = await sEva.ok(`/api/conteudos/${tp.id}/trafego/encerrar`, { metodo: 'POST' })
ok(tFim.trafego.status === 'encerrado' && tFim.trafego.encerrado_em, 'tráfego encerra o anúncio')
ok((await sBia.ok(`/api/conteudos/${tp.id}/trafego`, { metodo: 'DELETE' })).trafego === null, 'social media tira o post do tráfego')
ok((await sEva.status(`/api/conteudos/${tp.id}/trafego/hackear`, { metodo: 'POST' })) === 404, 'ação de tráfego inexistente é recusada')
// --- 🎯 Campanhas e 🎨 peças pedidas pelo tráfego
ok((await sAna.status('/api/campanhas', { metodo: 'POST', corpo: { nome: 'Natal' } })) === 403, 'campanha: sem a tag Tráfego pago, recusado')
ok((await sEva.status('/api/campanhas', { metodo: 'POST', corpo: {} })) === 400, 'campanha sem nome é recusada')
ok((await sEva.status('/api/campanhas', { metodo: 'POST', corpo: { nome: 'X', inicio: '2026-12-20', fim: '2026-12-10' } })) === 400, 'campanha com fim antes do início é recusada')
const camp = await sEva.ok('/api/campanhas', { metodo: 'POST', corpo: { nome: 'Natal Mercado', cliente: cli.id, objetivo: 'Vendas', canais: ['Meta Ads', 'Hack'], verba: '300,00', inicio: '2026-12-15', fim: '2026-12-24' } })
ok(camp.status === 'planejando' && camp.canais.join() === 'Meta Ads' && camp.verba === 300 && camp.autor === eva.id, 'tráfego cria campanha (planejando, opções inválidas ignoradas)')
const campNoAr = await sEva.ok(`/api/campanhas/${camp.id}`, { metodo: 'PATCH', corpo: { status: 'no_ar' } })
ok(campNoAr.status === 'no_ar' && campNoAr.nome === 'Natal Mercado', 'campanha muda de situação sem perder os dados')
const campPausa = await sEva.ok(`/api/campanhas/${camp.id}`, { metodo: 'PATCH', corpo: { status: 'pausada', verba_dia: '12,50' } })
ok(campPausa.status === 'pausada' && campPausa.verba_dia === 12.5 && campPausa.verba === 300, 'campanha pausada com verba por dia (a verba total continua)')
ok((await sEva.status(`/api/campanhas/${camp.id}`, { metodo: 'PATCH', corpo: { verba_dia: 'abc' } })) === 400, 'verba por dia inválida é recusada')
ok((await sEva.status(`/api/campanhas/${camp.id}`, { metodo: 'PATCH', corpo: { status: 'parada' } })) === 400, 'situação fora da lista é recusada')
const campSemDia = await sEva.ok(`/api/campanhas/${camp.id}`, { metodo: 'PATCH', corpo: { verba_dia: '' } })
ok(campSemDia.verba_dia === null && campSemDia.status === 'pausada', 'verba por dia pode ficar vazia')
ok((await sAna.ok('/api/tudo')).campanhas.some((x) => x.id === camp.id), 'toda a equipe vê as campanhas')
await sBia.ok(`/api/conteudos/${tp.id}/trafego`, { metodo: 'POST', corpo: pedido })
const lig = await sEva.ok(`/api/conteudos/${tp.id}/trafego/campanha`, { metodo: 'POST', corpo: { campanha: camp.id } })
ok(lig.trafego.campanha === camp.id, 'post do tráfego entra na campanha')
ok((await sEva.status(`/api/conteudos/${tp.id}/trafego/campanha`, { metodo: 'POST', corpo: { campanha: 'naoexiste' } })) === 400, 'campanha inexistente é recusada')
const pecaBase = { titulo: 'Arte oferta de Natal', cliente: cli.id, formato: 'Feed', prazo: '2026-12-14', perfil: ana.id, canais: ['Meta Ads'], objetivo: 'Vendas', briefing: 'Panetone R$ 19,90', campanha: camp.id, tarefa: 'Arte' }
ok((await sAna.status('/api/anuncios', { metodo: 'POST', corpo: pecaBase })) === 403, 'pedir peça: sem a tag Tráfego pago, recusado')
ok((await sEva.status('/api/anuncios', { metodo: 'POST', corpo: { ...pecaBase, prazo: '' } })) === 400, 'pedir peça sem prazo é recusado')
ok((await sEva.status('/api/anuncios', { metodo: 'POST', corpo: { ...pecaBase, canais: [] } })) === 400, 'pedir peça sem canal é recusado')
const peca = await sEva.ok('/api/anuncios', { metodo: 'POST', corpo: pecaBase })
ok(peca.trafego.status === 'producao' && peca.trafego.anuncio && peca.trafego.campanha === camp.id && peca.responsavel === eva.id, 'tráfego pede peça: vira demanda em produção, ligada à campanha')
ok(peca.envolvidos.length === 1 && peca.envolvidos[0].perfil === ana.id && peca.envolvidos[0].entrega === '2026-12-14' && peca.envolvidos[0].tarefa === 'Arte', 'a peça cai para quem vai fazer, com o prazo')
ok((await sEva.status(`/api/conteudos/${peca.id}/trafego/aprovar`, { metodo: 'POST' })) === 400, 'não aprova a peça antes da entrega')
await sAna.ok(`/api/conteudos/${peca.id}/aceitar`, { metodo: 'POST' })
const pEnt = await sAna.ok(`/api/conteudos/${peca.id}/entregar`, { metodo: 'POST', corpo: { etapa: peca.envolvidos[0].id } })
ok(pEnt.pronto && pEnt.conteudo.status === 'revisao', 'quem fez entrega a peça e ela volta para o tráfego aprovar')
ok((await sEva.status(`/api/conteudos/${peca.id}/trafego/ajuste`, { metodo: 'POST', corpo: { motivo: 'x' } })) === 400, 'ajuste da peça é pedido na etapa do fluxo')
ok((await sEva.status(`/api/conteudos/${peca.id}/trafego`, { metodo: 'DELETE' })) === 400, 'peça pedida pelo tráfego não sai do tráfego (exclui a demanda)')
const pAp = await sEva.ok(`/api/conteudos/${peca.id}/trafego/aprovar`, { metodo: 'POST' })
ok(pAp.trafego.status === 'aprovado' && pAp.status === 'revisao', 'tráfego aprova a peça: vai para Aprovado sem passar por Agendado')
ok((await sAna.status(`/api/conteudos/${peca.id}/devolver`, { metodo: 'POST', corpo: { etapa: peca.envolvidos[0].id, motivo: 'x' } })) === 403, 'peça aprovada: quem fez não reabre sozinho')
const pDev = await sEva.ok(`/api/conteudos/${peca.id}/devolver`, { metodo: 'POST', corpo: { etapa: peca.envolvidos[0].id, motivo: 'Trocar o preço' } })
ok(pDev.trafego.status === 'producao' && !pDev.trafego.aprovado_em && !pDev.envolvidos[0].feito, 'ajuste em peça aprovada: ela volta para produção e precisa ser aprovada de novo')
ok((await sEva.ok(`/api/campanhas/${camp.id}`, { metodo: 'PATCH', corpo: { verba: '1.500', verba_dia: '1.500,50' } })).verba === 1500, 'verba "1.500" é mil e quinhentos')
await sEva.ok(`/api/campanhas/${camp.id}`, { metodo: 'DELETE' })
const semCamp = (await sEva.ok('/api/tudo')).conteudos.filter((x) => [tp.id, peca.id].includes(x.id))
ok(semCamp.every((x) => x.trafego && x.trafego.campanha === ''), 'excluir a campanha solta as peças (elas continuam no tráfego)')
await sBia.ok(`/api/conteudos/${peca.id}`, { metodo: 'DELETE' })
await sBia.ok(`/api/perfis/${eva.id}`, { metodo: 'PATCH', corpo: { tags: [] } })
await sBia.ok(`/api/conteudos/${tp.id}`, { metodo: 'DELETE' })
// etapas que correm juntas: o bastão só segue quando todas terminam
const par = await sBia.ok('/api/conteudos', {
  metodo: 'POST',
  corpo: {
    titulo: 'Carrossel de ofertas', cliente: cli.id, responsavel: bia.id,
    envolvidos: [
      { id: 'para1', perfil: ana.id, tarefa: 'Arte', paralelo: true },
      { id: 'para2', perfil: eva.id, tarefa: 'Vídeo', paralelo: true },
      { id: 'para3', perfil: ana.id, tarefa: 'Legenda' },
    ],
  },
})
ok(par.envolvidos[0].paralelo === false && par.envolvidos[1].paralelo === true, 'a 1ª etapa nunca é paralela; as outras podem correr junto com a anterior')
const pv1 = await sEva.ok(`/api/conteudos/${par.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'para2' } })
ok(pv1.proximos.length === 0 && pv1.aguardando.join() === ana.id, 'quem termina antes espera a parte que corre junto (bastão não segue)')
const pv2 = await sAna.ok(`/api/conteudos/${par.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'para1' } })
ok(pv2.proximos.join() === ana.id && !pv2.pronto, 'quando as duas terminam, o bastão vai para a próxima etapa')
await sBia.ok(`/api/conteudos/${par.id}`, { metodo: 'DELETE' })

// --- Agenda particular x equipe
const priv = await sAna.ok('/api/eventos', { metodo: 'POST', corpo: { titulo: 'Ligar pro contador', tipo: 'tarefa', data: '2026-12-11', escopo: 'pessoal' } })
ok(priv.escopo === 'pessoal' && priv.dono === ana.id, 'tarefa particular fica com a própria pessoa')
ok(!(await sEva.ok('/api/tudo')).eventos.some((e) => e.id === priv.id), 'tarefa particular NÃO aparece para outra pessoa')
ok((await sEva.status(`/api/eventos/${priv.id}`, { metodo: 'PATCH', corpo: { titulo: 'x' } })) === 404, 'outra pessoa não edita a tarefa particular')
ok((await sEva.status(`/api/eventos/${priv.id}`, { metodo: 'DELETE' })) === 404, 'outra pessoa não exclui a tarefa particular')
const enviada = await sAna.ok('/api/eventos', { metodo: 'POST', corpo: { titulo: 'Gravar stories do açougue', tipo: 'tarefa', data: '2026-12-12', escopo: 'pessoal', dono: eva.id, conteudo: post.id } })
ok(enviada.dono === eva.id && enviada.autor === ana.id && enviada.conteudo === post.id, 'tarefa enviada para outra pessoa, vinculada a um conteúdo')
ok((await sEva.ok('/api/tudo')).eventos.some((e) => e.id === enviada.id), 'quem recebeu vê a tarefa na agenda dela')
ok((await sAna.ok('/api/tudo')).eventos.some((e) => e.id === enviada.id), 'quem enviou também acompanha')
ok(!(await sBia.ok('/api/tudo')).eventos.some((e) => e.id === enviada.id), 'terceiros não veem a tarefa enviada')
await sAna.ok('/api/atividades', { metodo: 'POST', corpo: { acao: 'mandou uma tarefa', descricao: 'Assunto reservado', para: [eva.id], privada: true } })
await sAna.ok('/api/atividades', { metodo: 'POST', corpo: { acao: 'enviou uma tarefa para Eva (dia 12/12):', descricao: 'Assunto de tela antiga', para: [eva.id] } })
const veReservado = async (s) => (await s.ok('/api/tudo')).atividades.filter((a) => a.descricao.startsWith('Assunto ')).length
ok((await veReservado(sEva)) === 2 && (await veReservado(sAna)) === 2 && (await veReservado(sBia)) === 0, 'o título da tarefa particular só aparece no feed de quem enviou e de quem recebeu (nem o CEO vê)')
ok((await sEva.ok(`/api/eventos/${enviada.id}`, { metodo: 'PATCH', corpo: { feito: true } })).feito === 1, 'quem recebeu marca como concluída')
ok((await sAna.status('/api/eventos', { metodo: 'POST', corpo: { titulo: 'x', data: '2026-12-12', conteudo: 'naoexiste' } })) === 400, 'vínculo com conteúdo inexistente é recusado')
const reuniao = await sAna.ok('/api/eventos', { metodo: 'POST', corpo: { titulo: 'Reunião geral', tipo: 'reuniao', data: '2026-12-13', escopo: 'equipe' } })
ok((await sBia.ok('/api/tudo')).eventos.some((e) => e.id === reuniao.id) && (await sEva.ok('/api/tudo')).eventos.some((e) => e.id === reuniao.id), 'evento da equipe aparece para todos')
for (const ev of [priv, enviada, reuniao]) await sAna.ok(`/api/eventos/${ev.id}`, { metodo: 'DELETE' })

// --- Atividade "para quem" (marcados/mencionados)
const mk = await sBia.ok('/api/atividades', { metodo: 'POST', corpo: { acao: 'marcou Ana em', descricao: 'X', conteudo: '', para: [ana.id, bia.id, 'naoexiste', ana.id] } })
ok(mk.para.join() === ana.id, 'atividade guarda para quem é (sem o próprio autor, sem repetidos/inexistentes)')
ok((await sAna.ok('/api/tudo')).atividades.find((a) => a.id === mk.id).para.includes(ana.id), 'a pessoa marcada vê que a atividade é para ela')

// --- Foto do perfil
const png = () => new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 9, 9, 9])], { type: 'image/png' })
const fotoForm = (extra = {}) => {
  const f = new FormData()
  f.append('foto', png(), 'eu.png')
  for (const [k, v] of Object.entries(extra)) f.append(k, v)
  return f
}
const comFoto = await sAna.ok(`/api/perfis/${ana.id}/foto`, { metodo: 'POST', form: fotoForm() })
ok(comFoto.foto && comFoto.foto.startsWith('perfis/'), 'a própria pessoa troca a foto pela sessão')
ok((await conta.ok('/api/perfis')).find((p) => p.id === ana.id).foto === comFoto.foto, 'lista de perfis mostra a foto')
const img = await conta.req(`/api/perfis/${ana.id}/foto`)
ok(img.status === 200 && new Uint8Array(img.dados)[1] === 0x50, 'foto abre na tela de perfis (só com a conta Google)')
ok((await anon.status(`/api/perfis/${ana.id}/foto`)) === 401, 'foto não abre sem login')
ok((await sEva.status(`/api/perfis/${ana.id}/foto`, { metodo: 'POST', form: fotoForm() })) === 403, 'outra pessoa (não CEO) não troca a foto de ninguém')
ok((await conta.status(`/api/perfis/${ana.id}/foto`, { metodo: 'POST', form: fotoForm({ codigo_atual: '0000' }) })) === 403, 'código errado não troca a foto')
const txt = new FormData()
txt.append('foto', new Blob(['oi'], { type: 'text/plain' }), 'x.txt')
ok((await sAna.status(`/api/perfis/${ana.id}/foto`, { metodo: 'POST', form: txt })) === 400, 'só aceita imagem')
const viaCEO = await sBia.ok(`/api/perfis/${ana.id}/foto`, { metodo: 'POST', form: fotoForm() })
ok(viaCEO.foto && viaCEO.foto !== comFoto.foto, 'CEO troca a foto de outra pessoa')
const rm = new FormData()
rm.append('remover', 'true')
rm.append('codigo_atual', '4321')
ok((await conta.ok(`/api/perfis/${ana.id}/foto`, { metodo: 'POST', form: rm })).foto === '', 'remove a foto com o código da pessoa (tela de perfis)')

// --- Sequência de dias entrando no Hub (dia vira às 6h de Brasília)
const p1 = await sAna.ok('/api/presenca', { metodo: 'POST' })
ok(p1.novo === true && p1.seq === 1 && p1.recorde === 1, '1ª entrada do dia conta 1 na sequência (e dispara o confete)')
const p2 = await sAna.ok('/api/presenca', { metodo: 'POST' })
ok(p2.novo === false && p2.seq === 1, 'entrar de novo no mesmo dia não conta 2×')
const vistoPorBia = (await sBia.ok('/api/tudo')).usuarios.find((u) => u.id === ana.id)
ok(vistoPorBia.login_seq === 1 && vistoPorBia.login_dia === p1.dia, 'todos veem a sequência de cada um (ranking)')
ok(!('codigo_hash' in vistoPorBia), 'ranking não expõe o código')
ok((await conta.status('/api/presenca', { metodo: 'POST' })) === 403, 'presença exige perfil logado')

// --- Revisão geral (2ª parte)
// contrato que começa depois do dia do pagamento não nasce vencido
{
  const k = await sBia.ok('/api/fin/contratos', { metodo: 'POST', corpo: { cliente: cli.id, servico: 'Meio do mês', valor: 777, dia: 5, inicio: '2028-05-20' } })
  const maio = await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2028-05' } })
  ok(maio.comecam.length === 1 && maio.comecam[0].valor === 777, 'contrato que começa depois do dia do pagamento: não cobra no mês (e avisa)')
  await sBia.ok('/api/fin-gerar', { metodo: 'POST', corpo: { mes: '2028-06' } })
  const dele = (await sBia.ok('/api/fin/cobrancas')).filter((x) => x.contrato === k.id)
  ok(dele.length === 1 && dele[0].vencimento === '2028-06-05', 'a 1ª cobrança dele sai no mês seguinte')
}
// planilha com duas despesas iguais no mesmo dia
{
  const uber = (vez) => ({ descricao: 'Uber igual', valor: 25, data: '2028-07-01', categoria: 'Transporte', vez })
  const conta = async () => (await sBia.ok('/api/fin/recibos')).filter((x) => x.descricao === 'Uber igual').length
  const a = await sBia.ok('/api/fin-importar', { metodo: 'POST', corpo: { recibos: [uber(0), uber(1)] } })
  ok(a.recibos === 2 && a.repetidos === 0 && (await conta()) === 2, 'importar: duas despesas iguais no mesmo dia entram as duas')
  const b = await sBia.ok('/api/fin-importar', { metodo: 'POST', corpo: { recibos: [uber(), uber()] } })
  ok(b.recibos === 0 && b.repetidos === 2, 'importar a mesma planilha de novo continua sem duplicar')
  const c3 = await sBia.ok('/api/fin-importar', { metodo: 'POST', corpo: { recibos: [uber(2)] } })
  ok(c3.recibos === 1 && (await conta()) === 3, 'a 3ª igual é nova: entra')
}
// regras da tela de importar e dos potes
{
  const { clienteDaLinha, repetidas, numerarIguais } = await import('../frontend/src/lib/importar.js')
  const cs = [{ id: 'a', empresa: 'Super Pac' }, { id: 'b', empresa: 'Mercado Padrão' }, { id: 'c', empresa: 'Mercado Padrão Sepetiba' }]
  ok(clienteDaLinha(cs, { sugerido: 'Super Pac', descricao: 'Pix Mercado Padrão' }).id === 'a', 'importar: a coluna cliente manda sobre a descrição')
  ok(clienteDaLinha(cs, { sugerido: 'Loja Nova', descricao: 'Pix Super Pac' }) === null, 'importar: cliente que falta não vira outro cliente')
  ok(clienteDaLinha(cs, { sugerido: '', descricao: 'PIX MERCADO PADRAO SEPETIBA' }).id === 'c', 'importar: sem a coluna, vale a descrição (nome mais específico)')
  ok(clienteDaLinha(cs, { sugerido: 'mercado padrao' }).id === 'b', 'importar: nome igual ganha do parecido')
  const L = [{ i: 0, d: 'almoço', v: 50 }, { i: 1, d: 'uber', v: 50 }, { i: 2, d: 'uber', v: 50 }]
  const r = repetidas(L, [{ d: 'uber', v: 50 }], (x) => x.d + x.v, (x) => x.v)
  ok(r.size === 1 && r.has(1), 'importar: um lançamento do Hub marca uma linha só como repetida')
  ok([...numerarIguais(L, (x) => x.d + x.v).values()].join() === '0,0,1', 'importar: linhas iguais são numeradas')
}
// papéis do fluxo, vínculo da agenda e exclusão de perfil
for (const t of ['social', 'trafego']) ok((await sBia.status(`/api/tags/${t}`, { metodo: 'DELETE' })) === 400, `a tag ${t} (papel do fluxo) não pode ser excluída`)
{
  const saiu = await sBia.ok('/api/perfis', { metodo: 'POST', corpo: { nome: 'Saiu', cor: '#0ea5e9', codigo: '7531', autorizacao: { perfil: bia.id, codigo: '987654' } } })
  const post = await sBia.ok('/api/conteudos', { metodo: 'POST', corpo: { titulo: 'Post de quem saiu', cliente: cli.id, envolvidos: [{ id: 'etapa1', perfil: saiu.id, tarefa: 'Arte' }, { id: 'etapa2', perfil: ana.id, tarefa: 'Legenda' }] } })
  const ev = await sBia.ok('/api/eventos', { metodo: 'POST', corpo: { titulo: 'Gravação', data: '2028-08-01', conteudo: post.id } })
  const recusa = await sBia.req(`/api/perfis/${saiu.id}`, { metodo: 'DELETE' })
  ok(recusa.status === 400 && recusa.dados.message.includes('Post de quem saiu'), 'não exclui perfil com etapa em aberto (e diz qual post)')
  await sBia.ok(`/api/conteudos/${post.id}/entregar`, { metodo: 'POST', corpo: { etapa: 'etapa1' } })
  ok((await sBia.status(`/api/perfis/${saiu.id}`, { metodo: 'DELETE' })) === 204, 'com tudo entregue, exclui')
  const etapas = (await sBia.ok('/api/tudo')).conteudos.find((x) => x.id === post.id).envolvidos
  const salvo = await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { envolvidos: etapas.map((e) => ({ ...e, tarefa: e.tarefa + '!' })) } })
  ok(salvo.envolvidos.length === 2 && salvo.envolvidos[0].feito && !salvo.envolvidos[1].feito, 'a etapa entregue por quem saiu continua no histórico')

  // arquivo puro (sem formulário), direto para o R2
  const puro = async (caminho, bytes, tipo) => {
    const r = await fetch(BASE + caminho, { method: 'POST', body: bytes, headers: { 'content-type': tipo, cookie: Object.entries(sBia.cookies).map(([k, v]) => `${k}=${v}`).join('; ') } })
    return { status: r.status, dados: await r.json() }
  }
  const p1a = await puro(`/api/conteudos/${post.id}/arquivo/arte?nome=${encodeURIComponent('capa nova.png')}`, new Uint8Array(300).fill(7), 'image/png')
  ok(p1a.status === 200 && p1a.dados.arte.endsWith('-capa_nova.png') && p1a.dados.titulo === 'Post de quem saiu', 'arquivo principal sobe puro')
  const lido = await sBia.req(`/api/conteudos/${post.id}/arquivo/arte`)
  ok(lido.dados.byteLength === 300 && new Uint8Array(lido.dados)[299] === 7, 'e volta igual')
  const grande = new Uint8Array(90 * 1024 * 1024)
  grande[grande.length - 1] = 9
  const pv = await puro(`/api/conteudos/${post.id}/anexos?campo=resultado&nome=video.mp4`, grande, 'video/mp4')
  ok(pv.status === 200 && pv.dados.tamanho === grande.length && pv.dados.nome === 'video.mp4' && !('chave' in pv.dados), 'vídeo de 90 MB sobe como arquivo extra')
  ok((await puro(`/api/conteudos/${post.id}/arquivo/arte?nome=v.exe`, new Uint8Array(9), 'application/x-msdownload')).status === 400, 'arquivo puro também confere o tipo')
  ok((await puro(`/api/conteudos/${post.id}/arquivo/constructor?nome=a.png`, new Uint8Array(9), 'image/png')).status === 400, 'e a caixa')
  ok((await puro(`/api/conteudos/naoexiste/arquivo/arte?nome=a.png`, new Uint8Array(9), 'image/png')).status === 404, 'e se a demanda existe')
  const anonimo = await fetch(BASE + `/api/conteudos/${post.id}/arquivo/arte?nome=a.png`, { method: 'POST', body: new Uint8Array(9), headers: { 'content-type': 'image/png' } })
  ok(anonimo.status === 401, 'sem login não sobe arquivo')
  const outroCampo = await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { legenda: 'oi' } })
  ok(outroCampo.arte === p1a.dados.arte, 'salvar outro campo não mexe no arquivo')

  // ZIP e RAR entram nas três caixas, mesmo quando o navegador não diz o tipo
  for (const campo of ['bruto', 'resultado', 'arte']) {
    const z = await puro(`/api/conteudos/${post.id}/anexos?campo=${campo}&nome=fotos.zip`, new Uint8Array(40), campo === 'arte' ? 'application/x-zip-compressed' : 'application/octet-stream')
    ok(z.status === 200 && z.dados.tipo === 'application/zip', `ZIP entra em ${campo}`)
  }
  ok((await puro(`/api/conteudos/${post.id}/anexos?campo=arte&nome=artes.RAR`, new Uint8Array(40), 'application/octet-stream')).dados.tipo === 'application/vnd.rar', 'RAR sem tipo é reconhecido pela extensão')
  ok((await puro(`/api/conteudos/${post.id}/anexos?campo=arte&nome=virus.exe`, new Uint8Array(40), 'application/octet-stream')).status === 400, 'outro arquivo sem tipo continua recusado')
  ok((await puro(`/api/conteudos/${post.id}/anexos?campo=arte&nome=pagina.zip`, new Uint8Array(40), 'text/html')).status === 400, 'extensão .zip não disfarça outro tipo')

  // capas (miniaturas)
  const versaoArte = p1a.dados.arte.split('/').pop()
  const cap = await puro(`/api/conteudos/${post.id}/capa/arte?de=${versaoArte}`, new Uint8Array(120).fill(5), 'image/jpeg')
  ok(cap.status === 200 && cap.dados.capa.startsWith('capas/'), 'capa do arquivo principal guardada')
  ok((await sBia.req(`/api/conteudos/${post.id}/capa/arte`)).dados.byteLength === 120, 'e abre')
  ok((await anon.status(`/api/conteudos/${post.id}/capa/arte`)) === 401, 'capa não abre sem login')
  ok((await puro(`/api/conteudos/${post.id}/capa/arte?de=outro.png`, new Uint8Array(9), 'image/jpeg')).status === 409, 'capa de um arquivo que já foi trocado é recusada')
  ok((await puro(`/api/conteudos/${post.id}/capa/arte?de=${versaoArte}`, new Uint8Array(9), 'image/png')).status === 400, 'capa só em JPEG')
  ok((await puro(`/api/conteudos/${post.id}/capa/arte?de=${versaoArte}`, new Uint8Array(600 * 1024), 'image/jpeg')).status === 400, 'capa pesada é recusada')
  ok((await puro(`/api/conteudos/${post.id}/capa/titulo?de=x`, new Uint8Array(9), 'image/jpeg')).status === 400, 'capa só das caixas de arquivo')
  const capX = await puro(`/api/conteudos/${post.id}/anexos/${pv.dados.id}/capa`, new Uint8Array(80), 'image/jpeg')
  ok(capX.status === 200 && capX.dados.capa && !capX.dados.capa.includes('/') && !('chave' in capX.dados), 'capa de arquivo extra guardada')
  const comCapas = (await sBia.ok('/api/tudo')).conteudos.find((x) => x.id === post.id)
  ok(comCapas.capa_arte === cap.dados.capa && comCapas.anexos.find((a) => a.id === pv.dados.id).capa === capX.dados.capa, 'capas chegam na carga da tela')
  ok((await sBia.req(`/api/conteudos/${post.id}/anexos/${pv.dados.id}/capa`)).dados.byteLength === 80, 'capa do extra abre')
  const trocada = await puro(`/api/conteudos/${post.id}/arquivo/arte?nome=nova.png`, new Uint8Array(30), 'image/png')
  ok(trocada.dados.capa_arte === '' && (await sBia.status(`/api/conteudos/${post.id}/capa/arte`)) === 404, 'trocar o arquivo descarta a capa antiga')
  await puro(`/api/conteudos/${post.id}/capa/arte?de=${trocada.dados.arte.split('/').pop()}`, new Uint8Array(30), 'image/jpeg')
  const semArte = await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { remover_arte: 'true' } })
  ok(semArte.arte === '' && semArte.capa_arte === '' && (await sBia.status(`/api/conteudos/${post.id}/capa/arte`)) === 404, 'remover o arquivo também')

  // duplicar para outro cliente
  {
    const outro = await sBia.ok('/api/clientes', { metodo: 'POST', corpo: { empresa: 'Cliente da cópia' } })
    const bia = (await sBia.ok('/api/tudo')).perfil
    await puro(`/api/conteudos/${post.id}/arquivo/arte?nome=final.png`, new Uint8Array(70).fill(4), 'image/png')
    const o0 = await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'PATCH', corpo: { data_publicacao: '2099-05-10', legenda: 'Oferta!', link_post: 'https://instagram.com/p/x', envolvidos: [{ perfil: bia.id, tarefa: 'Arte', entrega: '2099-05-08' }, { perfil: bia.id, tarefa: 'Legenda', entrega: '2020-01-01' }] } })
    await sBia.ok(`/api/conteudos/${post.id}/entregar`, { metodo: 'POST', corpo: { etapa: o0.envolvidos[0].id } })
    await puro(`/api/conteudos/${post.id}/capa/arte?de=${o0.arte.split('/').pop()}`, new Uint8Array(30), 'image/jpeg')
    const orig = (await sBia.ok('/api/tudo')).conteudos.find((x) => x.id === post.id)
    const dup = (corpo, id = post.id) => ({ url: `/api/conteudos/${id}/duplicar`, op: { metodo: 'POST', corpo } })
    const faz = async (d) => sBia.ok(d.url, d.op)
    const cp = await faz(dup({ cliente: outro.id, arquivos: true }))
    ok(cp.id !== orig.id && cp.cliente === outro.id && cp.titulo === orig.titulo && cp.legenda === 'Oferta!' && cp.formato === orig.formato && cp.data_publicacao === '2099-05-10', 'cópia igual, só muda o cliente')
    ok(cp.status === 'ideia' && !cp.link_post && cp.envolvidos.length === 2 && cp.envolvidos.every((e) => !e.feito && !e.entregue) && !cp.envolvidos.some((e) => orig.envolvidos.some((x) => x.id === e.id)), 'cópia começa do zero (etapas por fazer, sem link do post)')
    ok(cp.envolvidos[0].entrega === '2099-05-08' && cp.envolvidos[1].entrega === '', 'prazo que já passou fica em branco na cópia')
    ok(cp.arte && cp.arte !== orig.arte && cp.capa_arte && cp.anexos.length === orig.anexos.length && cp.anexos.length > 0 && !('chave' in cp.anexos[0]), 'arquivos, extras e capa vão junto')
    const naTela = (await sBia.ok('/api/tudo')).conteudos.find((x) => x.id === cp.id)
    ok(naTela.anexos.length === orig.anexos.length && naTela.arte === cp.arte, 'cópia aparece na carga da tela')
    const grandeCp = cp.anexos.find((a) => a.nome === 'video.mp4')
    ok((await sBia.req(`/api/conteudos/${cp.id}/anexos/${grandeCp.id}`)).dados.byteLength === grande.length, 'vídeo de 90 MB copiado inteiro')
    const sem = await faz(dup({ cliente: outro.id }))
    ok(!sem.arte && !sem.capa_arte && sem.anexos.length === 0, 'dá para duplicar sem os arquivos')
    ok((await sBia.ok('/api/tudo')).conteudos.find((x) => x.id === post.id).envolvidos[0].feito, 'a original não muda')
    ok((await sBia.status(`/api/conteudos/${post.id}/duplicar`, { metodo: 'POST', corpo: { cliente: 'nada' } })) === 400, 'cliente que não existe é recusado')
    ok((await sBia.status('/api/conteudos/nada/duplicar', { metodo: 'POST', corpo: { cliente: outro.id } })) === 404, 'demanda que não existe também')
    ok((await anon.status(`/api/conteudos/${post.id}/duplicar`, { metodo: 'POST', corpo: { cliente: outro.id } })) === 401, 'sem login não duplica')
    await sBia.ok(`/api/conteudos/${sem.id}`, { metodo: 'DELETE' })
    ok((await sBia.req(`/api/conteudos/${cp.id}/arquivo/arte`)).dados.byteLength === 70, 'apagar uma cópia não mexe na outra')
    // peça de anúncio
    const pc = await sBia.ok('/api/anuncios', { metodo: 'POST', corpo: { titulo: 'Peça X', cliente: outro.id, prazo: '2099-06-01', perfil: bia.id, canais: ['Meta Ads'] } })
    const pc2 = await faz(dup({ cliente: post.cliente }, pc.id))
    ok(pc2.trafego.anuncio && pc2.trafego.status === 'producao' && pc2.trafego.canais[0] === 'Meta Ads' && pc2.responsavel === bia.id && pc2.cliente === post.cliente, 'peça de anúncio duplicada continua peça de anúncio')
    for (const x of [cp, pc, pc2]) await sBia.ok(`/api/conteudos/${x.id}`, { metodo: 'DELETE' })
  }

  // limpeza automática de arquivos (60 dias depois da publicação)
  {
    const mais = (n) => new Date(Date.now() - 3 * 3600e3 + n * 86400e3).toISOString().slice(0, 10)
    const madrugada = (n) => fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=17+6+*+*+*&time=${Date.now() + n * 86400e3}`).then((r) => r.text())
    const cli = post.cliente
    const novoPost = async (titulo, dados = {}) => {
      const x = await sBia.ok('/api/conteudos', { metodo: 'POST', corpo: { titulo, cliente: cli } })
      await puro(`/api/conteudos/${x.id}/arquivo/arte?nome=arte.png`, new Uint8Array(80).fill(5), 'image/png')
      const a = await puro(`/api/conteudos/${x.id}/anexos?campo=bruto&nome=bruto.zip`, new Uint8Array([0x50, 0x4b, 3, 4, ...new Uint8Array(60)]), 'application/zip')
      ok(a.status < 300, `${titulo}: arquivos enviados`)
      return sBia.ok(`/api/conteudos/${x.id}`, { metodo: 'PATCH', corpo: { status: 'postado', ...dados } })
    }
    const ver = async (id) => (await sBia.ok('/api/tudo')).conteudos.find((x) => x.id === id)
    const temArte = async (id) => (await sBia.status(`/api/conteudos/${id}/arquivo/arte`)) === 200
    const velho = await novoPost('Velho', { data_publicacao: '2020-01-10' })
    const fixo = await novoPost('Fixado')
    const rascunho = await novoPost('Rascunho', { status: 'criacao', data_publicacao: '2020-01-10' })
    const noAr = await novoPost('Com anúncio')
    const bia = (await sBia.ok('/api/tudo')).perfil
    await sBia.ok(`/api/conteudos/${noAr.id}/trafego`, { metodo: 'POST', corpo: { perfil: bia.id, canais: ['Meta Ads'] } })
    await puro(`/api/conteudos/${velho.id}/capa/arte?de=${(await ver(velho.id)).arte.split('/').pop()}`, new Uint8Array(30), 'image/jpeg')
    ok((await sBia.ok(`/api/conteudos/${fixo.id}/guardar`, { metodo: 'POST', corpo: { guardar: true } })).guardar === true, '📌 guardar para sempre')

    const info = await sBia.ok('/api/limpeza')
    ok(info.ligada === '' && info.bytes > 0 && info.limite === 10e9 && info.lista.length === 0, 'limpeza começa desligada; publicar atrasado não encurta o prazo')
    await madrugada(400)
    ok(await temArte(velho.id), 'desligada: a rotina da madrugada não apaga nada')
    const l61 = (await sBia.ok(`/api/limpeza?hoje=${mais(61)}`)).lista
    ok(l61.some((x) => x.id === velho.id && x.arquivos === 2 && x.bytes === 144), 'depois de 60 dias entra na lista, com o tamanho')
    ok(![fixo, rascunho, noAr].some((p) => l61.some((x) => x.id === p.id)), 'fixado, não publicado e com anúncio ficam fora da lista')
    ok(!(await sBia.ok(`/api/limpeza?hoje=${mais(59)}`)).lista.some((x) => x.id === velho.id), 'com 59 dias ainda não')
    ok((await sAna.status('/api/limpeza')) === 403 && (await sAna.status('/api/limpeza', { metodo: 'POST', corpo: { ligar: true } })) === 403, 'só CEO vê o espaço e liga a limpeza')
    ok((await anon.status(`/api/conteudos/${velho.id}/guardar`, { metodo: 'POST', corpo: { guardar: true } })) === 401, 'sem login não fixa')

    const r = await sBia.ok(`/api/limpeza?hoje=${mais(61)}`, { metodo: 'POST', corpo: { ligar: true, ids: [velho.id, fixo.id, rascunho.id, noAr.id] } })
    ok(r.limpos === 1 && r.ligada === mais(61), 'CEO confirma: limpa só o que pode e liga a rotina')
    const v = await ver(velho.id)
    ok(!(await temArte(velho.id)) && (await sBia.status(`/api/conteudos/${velho.id}/anexos/${v.anexos[0].id}`)) === 404, 'os arquivos saíram')
    ok(v.arte === '' && v.removidos.arte.nome === 'arte.png' && v.removidos.arte.tamanho === 80 && v.removidos.arte.em === mais(61) && v.anexos[0].removido_em === mais(61) && v.anexos[0].nome === 'bruto.zip', 'o histórico diz qual arquivo saiu e quando')
    ok((await sBia.status(`/api/conteudos/${velho.id}/capa/arte`)) === 200, 'a capa continua')
    ok((await temArte(fixo.id)) && (await temArte(rascunho.id)) && (await temArte(noAr.id)), 'os outros não foram tocados')

    // soltar o 📌 dá 7 dias; a rotina respeita
    await sBia.ok(`/api/conteudos/${fixo.id}/guardar?hoje=${mais(100)}`, { metodo: 'POST', corpo: { guardar: false } })
    await madrugada(105)
    ok(await temArte(fixo.id), 'solto do 📌: ainda fica 7 dias')
    await madrugada(107)
    ok(!(await temArte(fixo.id)), 'e a rotina da madrugada limpa sozinha depois')
    await madrugada(400)
    ok((await temArte(rascunho.id)) && (await temArte(noAr.id)), 'não publicado e anúncio em andamento nunca saem')

    // arquivo novo no lugar do que saiu
    await puro(`/api/conteudos/${velho.id}/arquivo/arte?nome=nova.png`, new Uint8Array(90).fill(6), 'image/png')
    const nv = await ver(velho.id)
    ok(nv.arte && !nv.removidos.arte && !nv.capa_arte, 'arquivo novo substitui o aviso de removido')
    await sBia.ok('/api/limpeza', { metodo: 'POST', corpo: { ligar: false } })
    await madrugada(900)
    ok((await temArte(velho.id)) && (await sBia.ok('/api/tudo')).limpeza === '', 'pausada, a rotina para')
    for (const x of [velho, fixo, rascunho, noAr]) await sBia.ok(`/api/conteudos/${x.id}`, { metodo: 'DELETE' })
  }

  await sBia.ok(`/api/conteudos/${post.id}`, { metodo: 'DELETE' })
  const solto = (await sBia.ok('/api/tudo')).eventos.find((x) => x.id === ev.id)
  ok(solto && solto.conteudo === '', 'excluir o post solta o compromisso da agenda')
  ok((await sBia.status(`/api/eventos/${ev.id}`, { metodo: 'PATCH', corpo: { titulo: 'Gravação 2', conteudo: solto.conteudo } })) === 200, 'e o compromisso continua salvando')
}

// --- Sair
await sAna.ok('/api/perfis/sair', { metodo: 'POST' })
ok((await sAna.status('/api/tudo')) === 403, 'trocar perfil encerra a sessão do perfil')
await sAna.ok('/api/auth/sair', { metodo: 'POST' })
ok((await sAna.status('/api/perfis')) === 401, 'sair da conta encerra tudo')

// --- Site
const html = await fetch(BASE + '/').then((r) => r.text())
ok(html.includes('Turbine Hub'), 'site servido em /')

console.log('\nTodos os testes passaram.')
