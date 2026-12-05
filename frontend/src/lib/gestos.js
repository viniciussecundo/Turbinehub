// Gestos de celular: "voltar" fecha a janela aberta e "puxar para atualizar".
import { useEffect, useRef, useState } from 'react'

// ---------------------------------------------------------------------------
// Voltar (gesto do iPhone / botão do Android) fecha a janela em vez de sair do app.
// Cada janela aberta ganha uma entrada no histórico do navegador. Fechar pelo ✕
// desfaz essa entrada; voltar pelo celular remove a entrada e fecha a janela.
// ---------------------------------------------------------------------------
let voltasPendentes = 0 // history.back() feitos por nós e ainda não concluídos
const esperando = []
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (voltasPendentes > 0 && --voltasPendentes === 0) esperando.splice(0).forEach((f) => f())
  })
}
const quandoLivre = (f) => (voltasPendentes ? esperando.push(f) : f())

export function useVoltar(aberto, fechar) {
  const ref = useRef(fechar)
  ref.current = fechar
  useEffect(() => {
    if (!aberto) return
    const id = Math.random().toString(36).slice(2)
    let ativo = true
    let empurrou = false
    let saiu = false
    const aoVoltar = () => {
      if (!saiu && history.state?.janela !== id) {
        saiu = true
        ref.current()
      }
    }
    // espera um instante: evita entrada dupla (StrictMode) e corrida com outra janela fechando
    const t = setTimeout(() =>
      quandoLivre(() => {
        if (!ativo) return
        history.pushState({ ...(history.state || {}), janela: id }, '')
        empurrou = true
        window.addEventListener('popstate', aoVoltar)
      }),
    )
    return () => {
      ativo = false
      clearTimeout(t)
      window.removeEventListener('popstate', aoVoltar)
      if (empurrou && !saiu && history.state?.janela === id) {
        voltasPendentes++
        history.back()
      }
    }
  }, [aberto])
}

// ---------------------------------------------------------------------------
// Puxar para atualizar: no topo de qualquer lista, puxar para baixo e soltar recarrega.
// Não age dentro de janelas, avisos e botões flutuantes (elementos .fixed).
// ---------------------------------------------------------------------------
export const PUXAR_LIMITE = 64

export function usePuxarAtualizar(aoSoltar, ativo) {
  const [dist, setDist] = useState(0)
  const [atualizando, setAtualizando] = useState(false)
  const ref = useRef(aoSoltar)
  ref.current = aoSoltar
  useEffect(() => {
    if (!ativo) return
    let y0 = null
    let x0 = 0
    let alvo = null
    let d = 0
    let ocupado = false
    const rolavel = (el) => {
      for (; el && el !== document.body; el = el.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el
      }
      return null
    }
    const inicio = (e) => {
      y0 = null
      if (ocupado || e.touches.length !== 1 || e.target.closest?.('.fixed, [data-sem-puxar]')) return
      alvo = rolavel(e.target)
      if (alvo && alvo.scrollTop > 0) return
      y0 = e.touches[0].clientY
      x0 = e.touches[0].clientX
      d = 0
    }
    const movendo = (e) => {
      if (y0 == null) return
      const dy = e.touches[0].clientY - y0
      const dx = Math.abs(e.touches[0].clientX - x0)
      if (dy <= 0 || dx > dy || (alvo && alvo.scrollTop > 0)) {
        if (dx > dy && dx > 12) y0 = null // gesto para o lado: não é puxar
        if (d) setDist((d = 0))
        return
      }
      const antes = d
      d = Math.min(dy * 0.5, 96)
      if (antes < PUXAR_LIMITE && d >= PUXAR_LIMITE) vibrar('leve') // "pode soltar"
      setDist(d)
    }
    const fim = async () => {
      if (y0 == null) return
      y0 = null
      if (d < PUXAR_LIMITE) return setDist((d = 0))
      ocupado = true
      setAtualizando(true)
      setDist(PUXAR_LIMITE)
      const minimo = new Promise((r) => setTimeout(r, 500)) // tempo para ver que atualizou
      try {
        await Promise.all([ref.current(), minimo])
      } finally {
        ocupado = false
        d = 0
        setAtualizando(false)
        setDist(0)
      }
    }
    document.addEventListener('touchstart', inicio, { passive: true })
    document.addEventListener('touchmove', movendo, { passive: true })
    document.addEventListener('touchend', fim)
    document.addEventListener('touchcancel', fim)
    return () => {
      document.removeEventListener('touchstart', inicio)
      document.removeEventListener('touchmove', movendo)
      document.removeEventListener('touchend', fim)
      document.removeEventListener('touchcancel', fim)
    }
  }, [ativo])
  return { dist, atualizando }
}

// ---------------------------------------------------------------------------
// Vibração leve (Android). O iPhone não deixa sites vibrarem: lá não faz nada.
// leve = toque de confirmação; firme = algo importante (entregou, conquista).
// ---------------------------------------------------------------------------
export const VIBRA = { leve: 8, medio: 15, firme: [12, 60, 18] }
export function vibrar(tipo = 'leve') {
  try {
    if (typeof navigator === 'undefined' || !navigator.vibrate) return
    navigator.vibrate(VIBRA[tipo] ?? tipo)
  } catch {
    // alguns navegadores bloqueiam sem toque do usuário: tudo bem
  }
}
