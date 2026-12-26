import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  const serverDir = fileURLToPath(new URL('../server/', import.meta.url))
  const { PORT = '3001' } = loadEnv(mode, serverDir, 'PORT')

  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      cors: false,
      fs: {
        deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/*.sqlite*', '**/*.db*'],
      },
      proxy: {
        '/api': { target: `http://127.0.0.1:${PORT}` },
      },
    },
  }
})
