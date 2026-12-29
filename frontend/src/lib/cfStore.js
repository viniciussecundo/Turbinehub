// Modo real: conversa com a API no Cloudflare (/api, mesmo endereço do site).
// As sessões ficam em cookies seguros (httpOnly): conta Google + perfil.
// Mesma interface do demoStore.

let versaoConhecida = 0

async function req(caminho, { metodo = 'GET', corpo } = {}) {
  const op = { method: metodo, credentials: 'same-origin', headers: {} }
  if (corpo instanceof FormData) op.body = corpo
  else if (corpo instanceof Blob) {
    op.headers['content-type'] = corpo.type || 'application/octet-stream'
    op.body = corpo
  }
  else if (corpo !== undefined) {
    op.headers['content-type'] = 'application/json'
    op.body = JSON.stringify(corpo)
  }
  let r
  try {
    r = await fetch('/api' + caminho, op)
  } catch {
    throw new Error('Sem conexão. Confira a internet e tente de novo.')
  }
  if (r.status === 204) return null
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new Error(dados.message || 'Algo deu errado. Tente de novo.')
    e.status = r.status
    e.codigo = dados.codigo
    e.sessaoExpirada = dados.codigo === 'perfil'
    throw e
  }
  return dados
}

// Envia como multipart quando há arquivo
function corpoCom(dados, campoArquivo, arquivo) {
  if (!arquivo) return dados
  const fd = new FormData()
  for (const [k, v] of Object.entries(dados)) if (v !== undefined && v !== null) fd.append(k, v)
  fd.append(campoArquivo, arquivo)
  return fd
}

export const cfStore = {
  modo: 'cloudflare',

  // ---- Etapa 1: conta Google da agência
  async getConta() {
    try {
      return await req('/conta')
    } catch {
      return null
    }
  },
  async loginGoogle() {
    window.location.href = '/api/auth/google'
    return new Promise(() => {}) // a página vai para o Google
  },
  async logout() {
    await req('/auth/sair', { metodo: 'POST' }).catch(() => {})
  },

  // ---- Etapa 2: perfis
  listPerfis: () => req('/perfis'),
  async getPerfil() {
    try {
      return await req('/perfis/eu')
    } catch {
      return null
    }
  },
  atualizarPerfil() {
    return this.getPerfil()
  },
  entrarPerfil: (id, codigo) => req('/perfis/entrar', { metodo: 'POST', corpo: { perfil: id, codigo } }),
  // ☀️ 1ª vez no dia (vira às 6h) conta +1 na sequência; responde { novo, seq, recorde }
  registrarPresenca: () => req('/presenca', { metodo: 'POST' }),
  criarPerfil: (dados) => req('/perfis', { metodo: 'POST', corpo: dados }),
  editarPerfil: (id, dados) => req(`/perfis/${id}`, { metodo: 'PATCH', corpo: dados }),
  excluirPerfil: (id, autorizacao) => req(`/perfis/${id}`, { metodo: 'DELETE', corpo: { autorizacao } }),
  async sairPerfil() {
    await req('/perfis/sair', { metodo: 'POST' }).catch(() => {})
  },

  // ---- Foto do perfil
  fotoUrl(p) {
    return p?.foto ? `/api/perfis/${p.id}/foto?v=${encodeURIComponent(p.foto.split('/').pop())}` : ''
  },
  // auth: { codigo_atual } ou { autorizacao: { perfil, codigo } } (dentro do Hub, a sessão basta)
  salvarFoto(id, arquivo, auth = {}) {
    const fd = new FormData()
    if (arquivo) fd.append('foto', arquivo)
    else fd.append('remover', 'true')
    if (auth.codigo_atual) fd.append('codigo_atual', auth.codigo_atual)
    if (auth.autorizacao?.perfil) {
      fd.append('autorizacao_perfil', auth.autorizacao.perfil)
      fd.append('autorizacao_codigo', auth.autorizacao.codigo || '')
    }
    return req(`/perfis/${id}/foto`, { metodo: 'POST', corpo: fd })
  },

  // ---- Tags (só CEOs alteram; o servidor confere)
  listTags: () => req('/tags'),
  saveTag: (dados, id) => req(`/tags${id ? '/' + id : ''}`, { metodo: id ? 'PATCH' : 'POST', corpo: dados }),
  deleteTag: (id) => req(`/tags/${id}`, { metodo: 'DELETE' }),

  // ---- Tudo para montar a tela (1 requisição)
  async carregarTudo() {
    const t = await req('/tudo')
    versaoConhecida = t.versao
    return t
  },

  // ---- Clientes
  createCliente(data) {
    return this.saveCliente(data)
  },
  saveCliente(data, id) {
    const { id: _i, created, updated, ...corpo } = data
    return req(`/clientes${id ? '/' + id : ''}`, { metodo: id ? 'PATCH' : 'POST', corpo })
  },

  // ---- Conteúdos
  saveConteudo(data, id) {
    const { id: _i, created, updated, arte, bruto, resultado, ...corpo } = data
    return req(`/conteudos${id ? '/' + id : ''}`, { metodo: id ? 'PATCH' : 'POST', corpo })
  },
  // arquivo principal da caixa (arte/bruto/resultado): vai puro, sem formulário, direto para o armazenamento
  enviarArquivo: (id, campo, arquivo) => req(`/conteudos/${id}/arquivo/${campo}?nome=${encodeURIComponent(arquivo.name)}`, { metodo: 'POST', corpo: arquivo }),
  arquivoUrl(c, campo) {
    return c?.[campo] ? `/api/conteudos/${c.id}/arquivo/${campo}?v=${encodeURIComponent(c[campo].split('/').pop())}` : ''
  },
  // 🗑️ limpeza automática: 📌 guardar (todos); espaço e confirmação (CEO)
  guardarArquivos: (id, guardar) => req(`/conteudos/${id}/guardar`, { metodo: 'POST', corpo: { guardar } }),
  getLimpeza: () => req('/limpeza'),
  limparArquivos: (dados) => req('/limpeza', { metodo: 'POST', corpo: dados }),
  // cópia da demanda para outro cliente (um por vez)
  duplicarConteudo: (id, dados) => req(`/conteudos/${id}/duplicar`, { metodo: 'POST', corpo: dados }),
  deleteConteudo: (id) => req(`/conteudos/${id}`, { metodo: 'DELETE' }),
  // arquivos extras de cada caixa (sobem um por vez)
  addAnexo: (id, campo, arquivo) => req(`/conteudos/${id}/anexos?campo=${campo}&nome=${encodeURIComponent(arquivo.name)}`, { metodo: 'POST', corpo: arquivo }),
  deleteAnexo: (id, aid) => req(`/conteudos/${id}/anexos/${aid}`, { metodo: 'DELETE' }),
  anexoUrl: (c, a) => `/api/conteudos/${c.id}/anexos/${a.id}`,
  // capa (miniatura) de cada arquivo: feita no aparelho (lib/capa.js)
  capaUrl(c, campo) {
    const k = c?.[`capa_${campo}`]
    return k ? `/api/conteudos/${c.id}/capa/${campo}?v=${encodeURIComponent(k.split('/').pop())}` : ''
  },
  capaAnexoUrl: (c, a) => (a.capa ? `/api/conteudos/${c.id}/anexos/${a.id}/capa?v=${encodeURIComponent(a.capa)}` : ''),
  enviarCapa: (c, campo, capa) => req(`/conteudos/${c.id}/capa/${campo}?de=${encodeURIComponent(c[campo].split('/').pop())}`, { metodo: 'POST', corpo: capa }),
  enviarCapaAnexo: (id, aid, capa) => req(`/conteudos/${id}/anexos/${aid}/capa`, { metodo: 'POST', corpo: capa }),
  // 🚀 Tráfego (ramal opcional)
  mandarTrafego: (id, dados) => req(`/conteudos/${id}/trafego`, { metodo: 'POST', corpo: dados }),
  tirarTrafego: (id) => req(`/conteudos/${id}/trafego`, { metodo: 'DELETE' }),
  acaoTrafego: (id, acao, dados = {}) => req(`/conteudos/${id}/trafego/${acao}`, { metodo: 'POST', corpo: dados }),
  pedirPeca: (dados) => req('/anuncios', { metodo: 'POST', corpo: dados }),
  saveCampanha: (dados, id) => req(id ? `/campanhas/${id}` : '/campanhas', { metodo: id ? 'PATCH' : 'POST', corpo: dados }),
  deleteCampanha: (id) => req(`/campanhas/${id}`, { metodo: 'DELETE' }),
  listComentarios: (conteudoId) => req(`/conteudos/${conteudoId}/comentarios`),
  addComentario: (conteudoId, texto) => req(`/conteudos/${conteudoId}/comentarios`, { metodo: 'POST', corpo: { texto } }),
  async logAtividade({ acao, descricao, conteudo, para = [], privada = false }) {
    await req('/atividades', { metodo: 'POST', corpo: { acao, descricao, conteudo: conteudo || '', para, privada } }).catch(() => {})
  },

  // aceitar a requisição de uma demanda
  aceitarDemanda: (id) => req(`/conteudos/${id}/aceitar`, { metodo: 'POST' }),
  // fluxo de produção: entregar a etapa (passa o bastão) e pedir ajuste (devolve para a pessoa)
  entregarEtapa: (id, { etapa, perfil, nota } = {}) => req(`/conteudos/${id}/entregar`, { metodo: 'POST', corpo: { etapa, perfil, nota } }),
  devolverEtapa: (id, etapa, motivo, perfil) => req(`/conteudos/${id}/devolver`, { metodo: 'POST', corpo: { etapa, motivo, perfil } }),

  // ---- Agenda
  saveEvento: (dados, id) => req(`/eventos${id ? '/' + id : ''}`, { metodo: id ? 'PATCH' : 'POST', corpo: dados }),
  deleteEvento: (id) => req(`/eventos/${id}`, { metodo: 'DELETE' }),

  // ---- Financeiro
  listFin: (col) => req(`/fin/${col}`),
  saveFin(col, data, id) {
    const { arquivo_novo, ...dados } = data
    const corpo = corpoCom(dados, col === 'cobrancas' ? 'comprovante' : 'arquivo', arquivo_novo || null)
    return req(`/fin/${col}${id ? '/' + id : ''}`, { metodo: id ? 'PATCH' : 'POST', corpo })
  },
  deleteFin: (col, id) => req(`/fin/${col}/${id}`, { metodo: 'DELETE' }),
  async abrirArquivoFin(col, registro) {
    window.open(`/api/fin/${col}/${registro.id}/arquivo`, '_blank', 'noopener')
  },
  // gera as cobranças (contratos ativos) e despesas (fixas ativas) do mês, sem duplicar
  gerarMes: (mes) => req('/fin-gerar', { metodo: 'POST', corpo: { mes } }),
  importarFin: (dados) => req('/fin-importar', { metodo: 'POST', corpo: dados }),
  getFinConfig: () => req('/fin-config'),
  saveFinConfig: (dados) => req('/fin-config', { metodo: 'PUT', corpo: dados }),
  getEstrategia: () => req('/estrategia'),
  saveEstrategia: (dados) => req('/estrategia', { metodo: 'PUT', corpo: dados }),
  addMovimento: (dados) => req('/potes/movimentos', { metodo: 'POST', corpo: dados }),
  delMovimento: (id) => req(`/potes/movimentos/${id}`, { metodo: 'DELETE' }),
  guardarMes: (dados) => req('/potes/guardar-mes', { metodo: 'POST', corpo: dados }),
  saveObjetivo: (dados, id) => (id ? req(`/objetivos/${id}`, { metodo: 'PATCH', corpo: dados }) : req('/objetivos', { metodo: 'POST', corpo: dados })),
  delObjetivo: (id) => req(`/objetivos/${id}`, { metodo: 'DELETE' }),
  concluirObjetivo: (id, dados) => req(`/objetivos/${id}/concluir`, { metodo: 'POST', corpo: dados }),

  // ---- Backup (só CEO)
  async baixarBackup() {
    window.location.href = '/api/backup'
  },

  // ---- Atualização automática: confere a "versão" a cada 10 s (só com a aba aberta)
  subscribe(fn) {
    let parado = false
    let ocupado = false
    const conferir = async () => {
      if (parado || ocupado || document.visibilityState !== 'visible') return
      ocupado = true
      try {
        const { versao } = await req('/versao')
        // quem marca a versão como vista é o carregarTudo(), depois que a carga deu certo: se a internet cair no
        // meio, a próxima checagem tenta de novo (antes a novidade ficava perdida até alguém mexer em algo)
        if (!parado && versao !== versaoConhecida) await fn()
      } catch {
      } finally {
        ocupado = false
      }
    }
    const t = setInterval(conferir, 10000)
    const aoVoltar = () => document.visibilityState === 'visible' && conferir()
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      parado = true
      clearInterval(t)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  },
}
