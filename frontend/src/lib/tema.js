// Modo noturno: segue o celular/computador até a pessoa escolher; a escolha fica salva
import { useCallback, useState } from 'react'

export function useTema() {
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains('escuro'))
  const alternar = useCallback(() => {
    setEscuro((v) => {
      const novo = !v
      document.documentElement.classList.toggle('escuro', novo)
      try {
        localStorage.setItem('turbine-tema', novo ? 'escuro' : 'claro')
      } catch {}
      return novo
    })
  }, [])
  return [escuro, alternar]
}
