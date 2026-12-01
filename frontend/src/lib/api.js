// Escolhe o "motor" de dados: PocketBase se VITE_PB_URL existir, senão modo demo.
import { demoStore } from './demoStore'
import { pbStore } from './pbStore'

export const api = import.meta.env.VITE_PB_URL && !import.meta.env.VITE_DEMO ? pbStore : demoStore
