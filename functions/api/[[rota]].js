// Cloudflare Pages Functions: toda chamada /api/* cai aqui e vai para a API (server/app.js)
import { handle } from 'hono/cloudflare-pages'
import app from '../../server/app.js'

export const onRequest = handle(app)
