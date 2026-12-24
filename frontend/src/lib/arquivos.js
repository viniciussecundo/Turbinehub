// Ajuda a decidir como mostrar a prévia de um arquivo (pela chave/URL, pelo nome ou pelo File)
const VIDEO = /\.(mp4|mov|m4v|webm)(\?|$)/i
const IMAGEM = /\.(jpe?g|png|webp|gif|heic|heif)(\?|$)/i // HEIC (foto de iPhone) só abre em alguns navegadores; onde não abre, entra o quadro com o nome

export function tipoArquivo(ref) {
  if (!ref) return ''
  if (typeof ref !== 'string') return ref.type?.startsWith('video/') ? 'video' : ref.type?.startsWith('image/') ? 'imagem' : tipoArquivo(ref.name)
  if (ref.startsWith('data:video')) return 'video'
  if (ref.startsWith('data:image')) return 'imagem'
  const nome = ref.split('/').pop()
  return VIDEO.test(nome) ? 'video' : IMAGEM.test(nome) ? 'imagem' : 'outro'
}

export function nomeArquivo(ref) {
  if (!ref) return ''
  if (typeof ref !== 'string') return ref.name
  if (ref.startsWith('data:')) return 'arquivo'
  return decodeURIComponent(ref.split('/').pop().split('?')[0]).replace(/^\d+-/, '')
}

export const ehZip = (nome) => /\.zip$/i.test(nome || '')
export const iconeArquivo = (nome = '') =>
  /\.(zip|rar)$/i.test(nome) ? '🗜️' : /\.pdf$/i.test(nome) ? '📕' : /\.(mp3|m4a|wav|aac|ogg)$/i.test(nome) ? '🎵' : VIDEO.test(nome) ? '🎬' : IMAGEM.test(nome) ? '🖼️' : '📄'

export const tamanho = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
export const MAX_MB = 95
export const CAMPOS_ARQUIVO = ['arte', 'bruto', 'resultado']
export const ACEITA = 'image/*,video/*,audio/*,.pdf,.zip,.rar' // igual nas três caixas (o servidor confere: MIME_CAIXA)
