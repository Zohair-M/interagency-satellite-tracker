import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'url'

// Resolve __dirname under ESM environment
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  resolve: {
    alias: {
      // Points Vite directly to the absolute path of the pure-JS ESM module on disk
      'satellite.js': path.resolve(__dirname, 'node_modules/satellite.js/dist/index.js')
    }
  }
})