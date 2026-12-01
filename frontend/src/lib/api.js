// Escolhe o "motor" de dados: API no Cloudflare (padrão) ou modo demo (VITE_DEMO=1 / build:demo).
import { demoStore } from './demoStore'
import { cfStore } from './cfStore'

export const api = import.meta.env.VITE_DEMO || import.meta.env.MODE === 'demo' ? demoStore : cfStore
