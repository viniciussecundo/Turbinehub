// Lista o que tem dentro de um ZIP sem baixar o arquivo inteiro: o índice do ZIP fica no fim, então
// basta ler esse pedaço (do File no aparelho ou, no servidor, pedindo só a faixa de bytes).
const MAX_INDICE = 4 * 1024 * 1024

async function pedaco(fonte, faixa) {
  const r = await fetch(fonte, { headers: { range: faixa }, credentials: 'same-origin' })
  if (r.status !== 206) throw new Error('Não deu para ler o arquivo.')
  return { bytes: await r.arrayBuffer(), total: Number(r.headers.get('content-range')?.split('/')[1]) }
}

export async function listarZip(fonte) {
  const local = typeof fonte !== 'string'
  const cauda = 65557 // tamanho máximo do rodapé do ZIP
  const fim = local ? { bytes: await fonte.slice(-cauda).arrayBuffer(), total: fonte.size } : await pedaco(fonte, `bytes=-${cauda}`)
  const v = new DataView(fim.bytes)
  let p = v.byteLength - 22
  while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--
  if (p < 0) throw new Error('Este ZIP parece incompleto ou com defeito.')
  const tam = v.getUint32(p + 12, true)
  const ini = v.getUint32(p + 16, true)
  if (!tam) return []
  if (ini === 0xffffffff || tam > MAX_INDICE || ini + tam > fim.total) throw new Error('Este ZIP é grande demais para listar aqui.')
  const indice = local ? await fonte.slice(ini, ini + tam).arrayBuffer() : (await pedaco(fonte, `bytes=${ini}-${ini + tam - 1}`)).bytes
  const d = new DataView(indice)
  const itens = []
  for (let i = 0; i + 46 <= d.byteLength && d.getUint32(i, true) === 0x02014b50; ) {
    const n = d.getUint16(i + 28, true)
    const bytes = new Uint8Array(indice, i + 46, Math.min(n, d.byteLength - i - 46))
    let nome
    try {
      nome = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      nome = new TextDecoder('windows-1252').decode(bytes)
    }
    // pastas e o lixo que o Mac coloca não interessam
    if (!nome.endsWith('/') && !nome.startsWith('__MACOSX/') && !nome.endsWith('.DS_Store')) itens.push({ nome, tamanho: d.getUint32(i + 24, true) })
    i += 46 + n + d.getUint16(i + 30, true) + d.getUint16(i + 32, true)
  }
  return itens
}
