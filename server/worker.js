// Entrada do Cloudflare Worker: /api/* vai para a API; o resto é o site (frontend/dist).
// Uma vez por dia (Cron Trigger do wrangler.jsonc) roda a limpeza automática de arquivos.
import app from './app.js'
import { limpezaDiaria } from './limpeza.js'

export default {
  fetch: app.fetch,
  async scheduled(evento, env) {
    const n = await limpezaDiaria(env, evento.scheduledTime)
    console.log(`limpeza automática: ${n} post(s)`)
  },
}
