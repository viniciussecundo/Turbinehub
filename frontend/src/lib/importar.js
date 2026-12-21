// Regras do 📥 Importar (sem dependências, para dar para testar fora do navegador)

export const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

// Nome igual ganha; senão, um nome dentro do outro (o mais comprido, que é o mais específico)
export function acharCliente(clientes, txt) {
  const t = norm(txt)
  if (!t) return null
  const igual = clientes.find((c) => norm(c.empresa) === t)
  if (igual) return igual
  return (
    clientes
      .filter((c) => {
        const e = norm(c.empresa)
        return e.length >= 3 && t.length >= 3 && (t.includes(e) || e.includes(t))
      })
      .sort((a, b) => norm(b.empresa).length - norm(a.empresa).length)[0] || null
  )
}

// A coluna "cliente" da planilha manda; a descrição só vale quando ela está vazia
// (se o nome não existe no Hub, fica sem cliente e a tela oferece cadastrar)
export const clienteDaLinha = (clientes, l) => acharCliente(clientes, norm(l.sugerido) ? l.sugerido : l.descricao)

// Quais linhas parecem já lançadas. Cada lançamento do Hub "gasta" uma linha só: duas despesas iguais na
// planilha com uma no Hub = uma repetida e uma nova. Primeiro as idênticas (com descrição), depois as parecidas.
export function repetidas(linhas, existentes, exata, parecida) {
  const out = new Set()
  const sobram = [...existentes]
  for (const chave of [exata, parecida]) {
    for (const l of linhas) {
      if (out.has(l.i)) continue
      const k = sobram.findIndex((x) => chave(x) === chave(l))
      if (k < 0) continue
      sobram.splice(k, 1)
      out.add(l.i)
    }
  }
  return out
}

// Numera as linhas iguais (0, 1, 2…): o servidor só recusa a que o Hub já tem
export function numerarIguais(linhas, chave) {
  const n = new Map()
  return new Map(
    linhas.map((l) => {
      const k = chave(l)
      const vez = n.get(k) || 0
      n.set(k, vez + 1)
      return [l.i, vez]
    }),
  )
}
