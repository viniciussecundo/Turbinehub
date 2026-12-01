import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { PAPEIS } from '../lib/constants'
import { Avatar, inputCls } from './ui'

export function Login({ onEntrar }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [usuarios, setUsuarios] = useState([])
  const demo = api.modo === 'demo'

  useEffect(() => {
    if (demo) api.listUsuarios().then(setUsuarios)
  }, [demo])

  async function entrar(e) {
    e.preventDefault()
    try {
      onEntrar(await api.login(email, senha))
    } catch {
      setErro('E-mail ou senha incorretos.')
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-ink-950 p-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-center text-3xl font-black tracking-tight text-white">
          TURBINE <span className="text-turbo-500">HUB</span>
        </h1>
        <p className="mb-8 text-center text-sm text-slate-400">Organização interna da Turbine Tech</p>
        <div className="rounded-2xl bg-white p-6 shadow-2xl">
          {demo ? (
            <>
              <p className="mb-1 text-sm font-semibold">Modo demonstração</p>
              <p className="mb-4 text-xs text-slate-500">Escolha um perfil para testar. Os dados ficam só neste navegador.</p>
              <div className="space-y-2">
                {usuarios.map((u) => (
                  <button key={u.id} onClick={async () => onEntrar(await api.loginDemo(u.id))} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-turbo-400 hover:bg-turbo-50">
                    <Avatar usuario={u} size="md" />
                    <span>
                      <span className="block text-sm font-medium">{u.nome}</span>
                      <span className="block text-xs text-slate-500">{u.papeis.map((p) => PAPEIS[p]).join(' · ')}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <form onSubmit={entrar} className="space-y-3">
              <input className={inputCls} type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className={inputCls} type="password" placeholder="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} />
              {erro && <p className="text-sm text-red-600">{erro}</p>}
              <button className="w-full rounded-lg bg-turbo-500 py-2.5 text-sm font-semibold text-white hover:bg-turbo-600">Entrar</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
