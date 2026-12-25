import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self-contained index.html: open it from disk, or publish it as an artifact.
export default defineConfig({ plugins: [react(), viteSingleFile()], build: { chunkSizeWarningLimit: 3000 } })
