// Faz a capa (miniatura JPEG leve) de uma imagem ou vídeo no próprio aparelho.
// Devolve null quando o navegador não sabe abrir o arquivo — nunca atrapalha o envio.
import { api } from './api'
import { tipoArquivo } from './arquivos'
import { midiasDoPost } from './midias'

const LADO = 640

const prazo = (p, ms) => Promise.race([p, new Promise((_, falha) => setTimeout(() => falha(new Error('demorou')), ms))])
const evento = (el, nome) =>
  new Promise((ok, falha) => {
    el.addEventListener(nome, ok, { once: true })
    el.addEventListener('error', () => falha(new Error('não abriu')), { once: true })
  })

function desenhar(fonte, w, h) {
  if (!w || !h) return null
  const k = Math.min(1, LADO / Math.max(w, h))
  const tela = document.createElement('canvas')
  tela.width = Math.max(1, Math.round(w * k))
  tela.height = Math.max(1, Math.round(h * k))
  const g = tela.getContext('2d', { willReadFrequently: true })
  g.fillStyle = '#fff' // PNG transparente não vira fundo preto
  g.fillRect(0, 0, tela.width, tela.height)
  g.drawImage(fonte, 0, 0, tela.width, tela.height)
  return tela
}

// quadro quase todo preto (vídeo que começa escurecido)
function escuro(tela) {
  const p = tela.getContext('2d').getImageData(0, 0, tela.width, tela.height).data
  let soma = 0
  let n = 0
  for (let i = 0; i < p.length; i += 4 * 97) {
    soma += p[i] + p[i + 1] + p[i + 2]
    n += 3
  }
  return soma / n < 16
}

async function telaDoVideo(url) {
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  try {
    const carregou = evento(v, 'loadeddata')
    v.src = url
    v.load()
    await prazo(carregou, 12000)
    let tela = null
    const fim = Number.isFinite(v.duration) ? v.duration : 1
    for (const t of [0.1, 1, 3]) {
      if (t >= fim && tela) break
      const foi = evento(v, 'seeked')
      v.currentTime = Math.min(t, fim / 2)
      await prazo(foi, 6000)
      tela = desenhar(v, v.videoWidth, v.videoHeight)
      if (!tela || !escuro(tela)) break
    }
    return tela
  } finally {
    // solta a memória do vídeo (celular)
    v.removeAttribute('src')
    v.load()
  }
}

async function telaDaImagem(url) {
  const img = new Image()
  const carregou = evento(img, 'load')
  img.src = url
  await prazo(carregou, 20000)
  return desenhar(img, img.naturalWidth, img.naturalHeight)
}

// arquivo: File (antes de enviar) ou endereço de um arquivo já enviado
export async function gerarCapa(arquivo, tipo = tipoArquivo(arquivo)) {
  if (tipo !== 'imagem' && tipo !== 'video') return null
  const url = typeof arquivo === 'string' ? arquivo : URL.createObjectURL(arquivo)
  try {
    const tela = await (tipo === 'video' ? telaDoVideo(url) : telaDaImagem(url))
    return tela && (await new Promise((ok) => tela.toBlob(ok, 'image/jpeg', 0.8)))
  } catch {
    return null
  } finally {
    if (typeof arquivo !== 'string') URL.revokeObjectURL(url)
  }
}

// Arquivos de antes desta função: quem abre a ficha faz as capas que faltam, uma de cada vez, sem travar nada
const jaTentou = new Set()
export async function completarCapas(c, continua) {
  let feitas = 0
  for (const m of midiasDoPost(c)) {
    if (!continua()) break
    if (m.capa || m.removido || m.tipo === 'outro' || jaTentou.has(m.url)) continue
    jaTentou.add(m.url)
    const capa = await gerarCapa(m.url, m.tipo)
    if (!capa) continue
    await (m.anexo ? api.enviarCapaAnexo(c.id, m.anexo.id, capa) : api.enviarCapa(c, m.campo, capa)).then(() => feitas++, () => {})
  }
  return feitas
}
