import { defineConfig } from 'vite'
import compression from 'compression'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'compress-preview',
      configurePreviewServer(server) {
        server.middlewares.use(compression({ threshold: 0 }))
      },
    },
  ],
})
