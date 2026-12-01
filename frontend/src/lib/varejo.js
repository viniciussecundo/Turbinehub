// Datas comemorativas do varejo brasileiro, calculadas para qualquer ano.
// "antecedencia" = quantos dias antes a Agenda avisa para começar a planejar a campanha.

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const somaDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

// Domingo de Páscoa (algoritmo de Meeus/Butcher)
function pascoa(ano) {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(ano, mes - 1, dia)
}

// n-ésimo dia da semana do mês (diaSemana: 0 = domingo)
function enesimo(ano, mes, diaSemana, n) {
  const primeiro = new Date(ano, mes, 1)
  const desloc = (diaSemana - primeiro.getDay() + 7) % 7
  return new Date(ano, mes, 1 + desloc + (n - 1) * 7)
}

export function datasVarejo(ano) {
  const p = pascoa(ano)
  const blackFriday = somaDias(enesimo(ano, 10, 4, 4), 1) // sexta após a 4ª quinta de novembro
  const lista = [
    { nome: 'Ano Novo', data: new Date(ano, 0, 1), antecedencia: 0 },
    { nome: 'Volta às aulas', data: new Date(ano, 1, 1), antecedencia: 30, dica: 'Material escolar, uniformes, lancheiras' },
    { nome: 'Carnaval', data: somaDias(p, -47), antecedencia: 21 },
    { nome: 'Dia da Mulher', data: new Date(ano, 2, 8), antecedencia: 14 },
    { nome: 'Dia do Consumidor', data: new Date(ano, 2, 15), antecedencia: 21, dica: 'Ótima data para ofertas e cupons' },
    { nome: 'Páscoa', data: p, antecedencia: 30, dica: 'Ovos, chocolates e cestas: encartes começam cedo' },
    { nome: 'Dia das Mães', data: enesimo(ano, 4, 0, 2), antecedencia: 30, dica: '2ª maior data do varejo' },
    { nome: 'Dia dos Namorados', data: new Date(ano, 5, 12), antecedencia: 21 },
    { nome: 'São João', data: new Date(ano, 5, 24), antecedencia: 30, dica: 'Festas juninas: forte no Nordeste' },
    { nome: 'Dia dos Pais', data: enesimo(ano, 7, 0, 2), antecedencia: 30 },
    { nome: 'Dia do Cliente', data: new Date(ano, 8, 15), antecedencia: 21 },
    { nome: 'Dia das Crianças', data: new Date(ano, 9, 12), antecedencia: 30 },
    { nome: 'Black Friday', data: blackFriday, antecedencia: 45, dica: 'Maior data de ofertas: planeje verba de tráfego antes' },
    { nome: 'Cyber Monday', data: somaDias(blackFriday, 3), antecedencia: 0 },
    { nome: 'Natal', data: new Date(ano, 11, 25), antecedencia: 45, dica: 'Maior data do varejo' },
    { nome: 'Réveillon', data: new Date(ano, 11, 31), antecedencia: 21 },
  ]
  return lista.map((x) => ({ ...x, data: iso(x.data), planejar: x.antecedencia ? iso(somaDias(x.data, -x.antecedencia)) : '' }))
}
