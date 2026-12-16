/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Adresse de l'API vers laquelle le proxy relaie les requêtes.
// Dans Docker : http://backend:3333 (défini dans le compose) ; hors Docker : http://localhost:3333.
// Lue uniquement ici (côté Node), jamais dans le code du navigateur.
const PROXY_TARGET = process.env.VITE_PROXY_TARGET ?? 'http://localhost:3333'

// Front et API gardent la même origine (/api relayé) : pas de CORS, le cookie de session suit.
// `xfwd: true` ajoute X-Forwarded-For : l'API voit la vraie IP de l'apprenant (émargement, limiteur).
const PROXY_RULES = {
  '/api': { target: PROXY_TARGET, changeOrigin: true, xfwd: true },
  // Flux SSE de Transmit (signatures en direct).
  '/__transmit': { target: PROXY_TARGET, changeOrigin: true, xfwd: true },
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: PROXY_RULES,
    watch: { usePolling: true }, // nécessaire pour le rechargement à chaud dans Docker sous Windows/macOS
  },
  preview: {
    host: true,
    port: 4173,
    proxy: PROXY_RULES,
    allowedHosts: true, // à restreindre au nom de domaine en prod (ESIGN-18)
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
