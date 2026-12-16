import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dans Docker : http://backend:3333 (défini dans le compose)
// En local hors Docker : http://localhost:3333
const target = process.env.VITE_PROXY_TARGET ?? 'http://localhost:3333'

const proxy = {
  '/api': { target, changeOrigin: true }, // le flux SSE passe aussi par ici
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy,
    watch: { usePolling: true }, // nécessaire pour le hot reload dans Docker sous Windows/macOS
  },
  preview: {
    host: true,
    port: 4173,
    proxy,
    allowedHosts: true, // à restreindre à ton nom de domaine en prod
  },
})