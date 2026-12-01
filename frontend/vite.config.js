import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:demo` gera um único index.html com dados de exemplo (sem servidor)
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist' },
  // em desenvolvimento, /api vai para a API local do Cloudflare (`npm run dev` na raiz)
  server: { proxy: { '/api': 'http://127.0.0.1:8788' } },
}))
