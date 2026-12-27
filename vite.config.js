import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/paypilot/',
  server: {
    allowedHosts: ['e4c68445-c1a5-423b-aef6-0c86f0cba839--5173.northcentralus.adcproxy.io'],
    proxy: {
      '/api': 'http://127.0.0.1:4173',
    },
  },
})
