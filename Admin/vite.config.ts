import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5175,
    // Local dev calls the Go API same-origin so the session cookie and CORS
    // work without touching the backend's CORS_ALLOWED_ORIGINS.
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8080',
      },
    },
  },
})
