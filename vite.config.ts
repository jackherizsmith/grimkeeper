import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Emptying dist mid-watch removes index.html while wrangler dev is reloading, which crashes it.
const isWatch = process.argv.includes('--watch')

export default defineConfig({ plugins: [react()], build: { outDir: 'dist', emptyOutDir: !isWatch } })
