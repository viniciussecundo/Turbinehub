// Leitor ÚNICO de valores em reais (site e servidor usam o mesmo).
// "1.500" e "1.500,00" = 1500 · "34.90" e "34,90" = 34,9 · vazio = 0 · texto inválido = NaN (quem chama recusa)
export function lerDinheiro(v) {
  if (typeof v === 'number') return Math.round(v * 100) / 100
  let s = String(v ?? '').replace(/R\$|\s/g, '')
  if (!s) return 0
  if (s.includes(',')) {
    // vírgula = centavos; os pontos antes dela só podem ser de milhar
    if (!/^-?(\d+|\d{1,3}(\.\d{3})+)?,\d*$/.test(s)) return NaN
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '') // 1.500 = mil e quinhentos
  return Math.round(Number(s) * 100) / 100
}
