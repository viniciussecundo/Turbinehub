// 📄 PDF para o cliente: planejamento (o que vai sair) ou publicados (o que já saiu).
// Só entra o que o cliente pode ver: nada de equipe, prazos internos, comentários, verba ou material bruto.
import { gerarCapa } from './capa'
import { nomeMes, somaMes } from './constants'
import { midiasDoPost } from './midias'
import { ehAnuncio } from './trafego'

export const TIPOS_PDF = {
  planejamento: { nome: 'Planejamento', titulo: 'Planejamento de conteúdo', vazio: 'Nenhum post com data neste período.' },
  publicados: { nome: 'Publicados', titulo: 'Conteúdos publicados', vazio: 'Nenhum post publicado neste período.' },
}

const SITUACAO = { postado: ['Publicado', '#047857'], agendado: ['Programado', '#0369a1'], ideia: ['Planejado', '#475569'] }
const situacao = (c) => SITUACAO[c.status] || ['Em produção', '#b45309']

export const postsDoPdf = (conteudos, { cliente, tipo, de, ate }) =>
  conteudos
    .filter((c) => c.cliente === cliente && !ehAnuncio(c) && c.data_publicacao && c.data_publicacao >= de && c.data_publicacao <= ate && (tipo !== 'publicados' || c.status === 'postado'))
    .sort((a, b) => a.data_publicacao.localeCompare(b.data_publicacao))

const dataDe = (iso) => new Date(`${iso}T12:00:00`)
const br = (iso) => iso.split('-').reverse().join('/')
export function nomePeriodo(de, ate) {
  const fim = dataDe(ate)
  const ultimo = new Date(fim.getFullYear(), fim.getMonth() + 1, 0).getDate()
  if (de.slice(0, 7) === ate.slice(0, 7) && de.endsWith('-01') && fim.getDate() === ultimo) return nomeMes(de.slice(0, 7))
  return de === ate ? br(de) : `${br(de)} a ${br(ate)}`
}
export const nomeArquivoPdf = (tipo, empresa, de, ate) =>
  `${TIPOS_PDF[tipo].nome} - ${empresa} - ${nomePeriodo(de, ate)}`.replace(/[/\\:*?"<>|]+/g, '-').slice(0, 110) + '.pdf'

// --- imagens ---------------------------------------------------------------
const lerBlob = (blob) =>
  new Promise((ok, falha) => {
    const r = new FileReader()
    r.onload = () => ok(r.result)
    r.onerror = falha
    r.readAsDataURL(blob)
  })

// a miniatura do post: arte final ou resultado (o bruto é interno). null = o post vai sem imagem
async function imagemDo(c) {
  for (const m of midiasDoPost(c).filter((x) => x.campo !== 'bruto' && x.tipo !== 'outro')) {
    try {
      let blob = m.capa ? await fetch(m.capa).then((r) => (r.ok ? r.blob() : null)) : null
      if (!blob?.type.startsWith('image/jpeg')) blob = m.url ? await gerarCapa(m.url, m.tipo) : null
      if (!blob) continue
      const dados = await lerBlob(blob)
      const img = new Image()
      img.src = dados
      await img.decode()
      return { dados, w: img.naturalWidth, h: img.naturalHeight, video: m.tipo === 'video' }
    } catch {
      // arquivo que não abre: tenta o próximo
    }
  }
  return null
}

// --- texto com emoji -------------------------------------------------------
// A fonte do PDF só tem letras comuns; emoji e símbolos viram uma imagenzinha no meio do texto.
const COMUM = /^[\x20-\x7e\xa0-\xff–—‘’“”•…€™]+$/
const letras = (s) => (Intl.Segmenter ? [...new Intl.Segmenter('pt', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : [...s])
const simbolos = new Map()
function simbolo(g, cor) {
  const chave = g + cor
  if (!simbolos.has(chave)) {
    const tela = document.createElement('canvas')
    let x = tela.getContext('2d')
    const fonte = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
    x.font = fonte
    const larg = Math.ceil(x.measureText(g).width)
    if (!larg) simbolos.set(chave, null)
    else {
      tela.width = larg
      tela.height = 84
      x = tela.getContext('2d')
      x.font = fonte
      x.fillStyle = cor
      x.fillText(g, 0, 64)
      simbolos.set(chave, { dados: tela.toDataURL('image/png'), em: larg / 64, id: `s${simbolos.size}` })
    }
  }
  return simbolos.get(chave)
}

const MM = 0.3528 // 1 ponto em mm

function criarTexto(doc) {
  // sem o "kerning": a biblioteca mede com ele, mas não desenha com ele (o emoji colava na palavra)
  const medir = (t) => (doc.getStringUnitWidth(t, { doKerning: false }) * doc.getFontSize()) / doc.internal.scaleFactor
  const usar = ({ tam = 10, cor = '#334155', negrito = false }) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal')
    doc.setFontSize(tam)
    doc.setTextColor(cor)
  }
  const partes = (palavra, est) => {
    const out = []
    for (const g of letras(palavra)) {
      if (COMUM.test(g)) {
        if (typeof out.at(-1)?.t === 'string') out.at(-1).t += g
        else out.push({ t: g })
      } else {
        const s = simbolo(g, est.cor || '#334155')
        if (s) out.push({ s, w: s.em * (est.tam || 10) * MM })
      }
    }
    for (const p of out) if (p.t) p.w = medir(p.t)
    return out
  }
  const largura = (ps) => ps.reduce((n, p) => n + p.w, 0)
  // devolve linhas prontas para desenhar
  function quebrar(texto, larg, est) {
    usar(est)
    const espaco = medir(' ')
    const linhas = []
    // letras "enfeitadas" do Instagram (𝗻𝗲𝗴𝗿𝗶𝘁𝗼) viram letras normais
    const limpo = String(texto || '').replace(/[\u{1d400}-\u{1d7ff}]/gu, (g) => g.normalize('NFKC')).normalize('NFC')
    for (const paragrafo of limpo.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().split('\n')) {
      let linha = []
      let w = 0
      for (const palavra of paragrafo.split(/[ \t]+/).filter(Boolean)) {
        // palavra maior que a linha (link comprido): corta em pedaços
        const pedacos = largura(partes(palavra, est)) <= larg ? [palavra] : palavra.match(/.{1,20}/gu)
        pedacos.forEach((p, i) => {
          const ps = partes(p, est)
          const l = largura(ps)
          const antes = linha.length && i === 0 ? espaco : 0
          if (linha.length && w + antes + l > larg) {
            linhas.push(linha)
            linha = ps
            w = l
          } else {
            if (antes) linha.push({ t: ' ', w: espaco })
            linha.push(...ps)
            w += antes + l
          }
        })
      }
      linhas.push(linha)
    }
    return linhas
  }
  function linha(ps, x, y, est) {
    usar(est)
    const em = (est.tam || 10) * MM
    // junta as palavras vizinhas: a frase sai inteira (espaçamento certo e dá para copiar o texto)
    const juntas = []
    for (const p of ps) {
      if (p.t && juntas.at(-1)?.t) juntas.push({ t: juntas.pop().t + p.t })
      else juntas.push(p)
    }
    for (const p of juntas) {
      if (p.t) {
        p.w = medir(p.t)
        doc.text(p.t, x, y)
      }
      else doc.addImage(p.s.dados, 'PNG', x, y - em, p.w, em * (84 / 64), p.s.id, 'FAST')
      x += p.w
    }
    return x
  }
  // uma linha só, cortada com reticências
  function curto(texto, larg, x, y, est) {
    const ls = quebrar(String(texto || '').replace(/\s+/g, ' '), larg, est)
    if (ls.length === 1) return linha(ls[0], x, y, est)
    const fim = medir('…')
    let ps = partes(String(texto).replace(/\s+/g, ' ').slice(0, 200), est)
    while (ps.length && largura(ps) + fim > larg) {
      const u = ps.at(-1)
      if (u.t?.length > 1) ps = [...ps.slice(0, -1), { t: u.t.slice(0, -1), w: medir(u.t.slice(0, -1)) }]
      else ps = ps.slice(0, -1)
    }
    return linha([...ps, { t: '…', w: fim }], x, y, est)
  }
  return { medir, usar, quebrar, linha, curto }
}

// mistura a cor com branco (fundo claro do calendário)
function clara(hex, k = 0.85) {
  const n = parseInt((/^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#0ea5e9').slice(1), 16)
  return '#' + [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - k) + 255 * k).toString(16).padStart(2, '0')).join('')
}

// --- documento -------------------------------------------------------------
export async function gerarPdf({ tipo, cliente, posts, de, ate, recado = '', legendas = true, artes = true, onProgresso = () => {} }) {
  const { jsPDF } = await import('jspdf')
  const imagens = {}
  if (artes) {
    for (let i = 0; i < posts.length; i++) {
      onProgresso(`Preparando artes ${i + 1} de ${posts.length}…`)
      imagens[posts[i].id] = await imagemDo(posts[i])
    }
  }
  onProgresso('Montando o PDF…')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const titulo = TIPOS_PDF[tipo].titulo
  doc.setProperties({ title: `${titulo} - ${cliente.empresa}`, author: 'Turbine Tech' })
  doc.setLanguage?.('pt-BR')
  const T = criarTexto(doc)
  const W = 210
  const M = 14
  const L = W - 2 * M
  const FIM = 280
  const cor = /^#[0-9a-f]{6}$/i.test(cliente.cor || '') ? cliente.cor : '#0ea5e9'
  let y = 0
  const novaPagina = () => {
    doc.addPage()
    y = 18
  }
  const cabe = (h) => y + h > FIM && novaPagina()

  // Capa: faixa escura com a marca
  doc.setFillColor('#0b1020')
  doc.rect(0, 0, W, 54, 'F')
  doc.setFillColor('#ff6b1a')
  doc.rect(0, 54, W, 1.4, 'F')
  T.usar({ tam: 11, cor: '#ffffff', negrito: true })
  doc.text('TURBINE', M, 15)
  const lt = T.medir('TURBINE ')
  doc.setTextColor('#ff6b1a')
  doc.text('TECH', M + lt, 15)
  T.curto(cliente.empresa, L, M, 31, { tam: 24, cor: '#ffffff', negrito: true })
  T.curto(`${titulo} · ${nomePeriodo(de, ate)}`, L, M, 42, { tam: 13, cor: '#cbd5e1' })
  y = 66

  const porFormato = {}
  for (const c of posts) porFormato[c.formato || 'Outro'] = (porFormato[c.formato || 'Outro'] || 0) + 1
  T.usar({ tam: 12, cor: '#0f172a', negrito: true })
  const tot = `${posts.length} ${tipo === 'publicados' ? (posts.length === 1 ? 'post publicado' : 'posts publicados') : posts.length === 1 ? 'post' : 'posts'}`
  doc.text(tot, M, y)
  const xt = M + T.medir(tot) + 4
  T.curto(Object.entries(porFormato).sort((a, b) => b[1] - a[1]).map(([f, n]) => `${n} ${f}`).join('  ·  '), W - M - xt, xt, y, { tam: 10.5, cor: '#475569' })
  y += 7

  if (recado.trim()) {
    const est = { tam: 10.5, cor: '#334155' }
    const ls = T.quebrar(recado, L - 8, est)
    for (const [i, l] of ls.entries()) {
      cabe(6)
      doc.setFillColor('#fff4ed')
      doc.rect(M, y - (i ? 1 : 2), L, 5.2 + (i ? 0 : 1) + (i === ls.length - 1 ? 2 : 0), 'F')
      T.linha(l, M + 4, y + 3, est)
      y += 5
    }
    y += 6
  }

  // Calendário do mês (só quando o período passa de uma semana)
  const dias = Math.round((dataDe(ate) - dataDe(de)) / 864e5) + 1
  if (dias > 7) {
    const porDia = {}
    for (const c of posts) (porDia[c.data_publicacao] ||= []).push(c)
    const meses = [...new Set(posts.map((c) => c.data_publicacao.slice(0, 7)))].slice(0, 6)
    for (const mes of meses) {
      const inicio = dataDe(`${mes}-01`)
      const vazios = (inicio.getDay() + 6) % 7
      const n = Math.round((dataDe(`${somaMes(mes, 1)}-01`) - inicio) / 864e5)
      const semanas = Math.ceil((vazios + n) / 7)
      const cw = L / 7
      const ch = 24
      cabe(12 + semanas * ch)
      T.usar({ tam: 12, cor: '#0f172a', negrito: true })
      doc.text(nomeMes(mes), M, y + 3)
      y += 8
      T.usar({ tam: 8, cor: '#475569', negrito: true })
      ;['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].forEach((d, i) => doc.text(d, M + i * cw + 1.5, y + 1))
      y += 3
      doc.setDrawColor('#cbd5e1')
      doc.setLineWidth(0.2)
      for (let d = 1; d <= n; d++) {
        const k = vazios + d - 1
        const x = M + (k % 7) * cw
        const cy = y + Math.floor(k / 7) * ch
        const itens = porDia[`${mes}-${String(d).padStart(2, '0')}`] || []
        doc.rect(x, cy, cw, ch)
        T.usar({ tam: 8, cor: itens.length ? '#0f172a' : '#64748b', negrito: Boolean(itens.length) })
        doc.text(String(d), x + 1.5, cy + 3.6)
        const cabem = itens.length > 2 ? 1 : 2
        itens.slice(0, cabem).forEach((c, i) => {
          const iy = cy + 5 + i * 9.2
          const estC = { tam: 7, cor: '#0f172a', negrito: true }
          // sozinho no dia: o título ganha até 3 linhas
          const ls = itens.length === 1 ? T.quebrar(c.titulo, cw - 4.5, estC) : []
          const ah = 8.6 + (Math.min(Math.max(ls.length, 1), 3) - 1) * 3
          doc.setFillColor(clara(cor))
          doc.rect(x + 0.8, iy, cw - 1.6, ah, 'F')
          doc.setFillColor(cor)
          doc.rect(x + 0.8, iy, 0.9, ah, 'F')
          T.curto(c.formato || 'Outro', cw - 4, x + 2.4, iy + 3.2, { tam: 6.5, cor: '#334155' })
          if (ls.length > 1) ls.slice(0, 3).forEach((l, n) => T.linha(n === 2 && ls.length > 3 ? [...l, { t: '…' }] : l, x + 2.4, iy + 6.8 + n * 3, estC))
          else T.curto(c.titulo, cw - 4, x + 2.4, iy + 6.8, estC)
        })
        if (itens.length > cabem) {
          T.usar({ tam: 7, cor: '#334155', negrito: true })
          doc.text(`+ ${itens.length - cabem} posts`, x + 1.6, cy + 18)
        }
      }
      y += semanas * ch + 10
    }
  }

  // Post a post
  const alturaArte = 44
  const larguraArte = 36
  let primeiro = true
  for (const c of posts) {
    const img = imagens[c.id]
    const xTexto = M + 20
    const lTexto = L - 20 - (img ? larguraArte + 5 : 0)
    const estT = { tam: 12, cor: '#0f172a', negrito: true }
    const estL = { tam: 9.5, cor: '#334155' }
    const tit = T.quebrar(c.titulo, lTexto, estT)
    const leg = legendas && c.legenda?.trim() ? T.quebrar(c.legenda, lTexto, estL) : []
    const bloco = Math.max(img ? alturaArte : 0, tit.length * 5.2 + 7 + Math.min(leg.length, 4) * 4.4) + 6
    if (primeiro) {
      cabe(bloco + 10)
      T.usar({ tam: 14, cor: '#0f172a', negrito: true })
      doc.text('Post a post', M, y + 2)
      y += 9
      primeiro = false
    } else cabe(bloco)
    doc.setDrawColor('#e2e8f0')
    doc.setLineWidth(0.3)
    doc.line(M, y, W - M, y)
    y += 6
    const topo = y
    const pagina = doc.getNumberOfPages()

    // data grande, como na folhinha
    const d = dataDe(c.data_publicacao)
    T.usar({ tam: 20, cor: '#0f172a', negrito: true })
    doc.text(String(d.getDate()).padStart(2, '0'), M, topo + 4.5)
    T.usar({ tam: 8.5, cor: '#475569' })
    doc.text(d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), M, topo + 9)
    doc.text(d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), M, topo + 13)

    if (img) {
      const k = Math.min(larguraArte / img.w, alturaArte / img.h)
      const w = img.w * k
      const h = img.h * k
      const x = W - M - w
      doc.addImage(img.dados, 'JPEG', x, topo - 1, w, h, `arte-${c.id}`, 'FAST')
      if (img.video) {
        doc.setFillColor('#0b1020')
        doc.roundedRect(x + 1.5, topo + h - 7, 11, 4.6, 1, 1, 'F')
        T.usar({ tam: 7.5, cor: '#ffffff', negrito: true })
        doc.text('Vídeo', x + 3.2, topo + h - 3.8)
      }
    }
    y = topo + 3
    for (const l of tit) {
      T.linha(l, xTexto, y, estT)
      y += 5.2
    }
    const [nome, corS] = situacao(c)
    T.usar({ tam: 9, cor: '#475569' })
    const f = `${c.formato || 'Outro'}  ·  `
    doc.text(f, xTexto, y)
    const xs = xTexto + T.medir(f)
    T.usar({ tam: 9, cor: corS, negrito: true })
    doc.text(nome, xs, y)
    if (c.status === 'postado' && /^https?:\/\//.test(c.link_post || '')) {
      const xl = xs + T.medir(nome) + 5
      T.usar({ tam: 9, cor: '#0369a1', negrito: true })
      doc.textWithLink('Ver publicação', xl, y, { url: c.link_post })
      doc.setDrawColor('#0369a1')
      doc.line(xl, y + 0.7, xl + T.medir('Ver publicação'), y + 0.7)
    }
    y += 6
    for (const l of leg) {
      cabe(4.4)
      T.linha(l, xTexto, y, estL)
      y += 4.4
    }
    if (img && doc.getNumberOfPages() === pagina) y = Math.max(y, topo + alturaArte)
    y += 2
  }

  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    T.curto(`Turbine Tech  ·  ${cliente.empresa}`, 140, M, 290, { tam: 8, cor: '#64748b' })
    T.usar({ tam: 8, cor: '#64748b' })
    doc.text(`${p} de ${total}`, W - M, 290, { align: 'right' })
  }
  return { blob: doc.output('blob'), paginas: total }
}
