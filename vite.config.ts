import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { handleGeminiProxy } from './api/gemini.ts'

function geminiLocalProxyPlugin(): Plugin {
  return {
    name: 'dailyfit-gemini-local-proxy',
    configureServer(server) {
      server.middlewares.use('/api/gemini', (req, res) => {
        void handleGeminiProxy(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), geminiLocalProxyPlugin()],
})
