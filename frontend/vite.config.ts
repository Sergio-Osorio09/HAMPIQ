import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// Proxy de /api al backend (FastAPI en :8000). Así el navegador solo habla con el
// origen de Vite (mismo-origen) y la cookie de sesión HttpOnly (SameSite=Lax) viaja
// sin problemas de CORS ni de "same-site" entre puertos/hosts. Se puede sobreescribir
// el destino con VITE_API_TARGET.
const API_TARGET = process.env.VITE_API_TARGET ?? 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // Permite servir la app a través de un túnel de Cloudflare (URLs
    // *.trycloudflare.com) sin el bloqueo de host de Vite. Solo afecta a hosts
    // remotos; localhost/127.0.0.1 siguen permitidos siempre. Para compartir:
    //   cloudflared tunnel --url http://localhost:5174
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
    },
  },
  preview: {
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
    },
  },
})
