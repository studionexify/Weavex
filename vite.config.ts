import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self-contained page each: Weavex is dist/index.html, and with --mode stitcher Nexify Stitcher is dist/stitcher/stitcher.html.
export default defineConfig(({ mode }) => ({
  plugins: [react(), viteSingleFile()],
  build: { chunkSizeWarningLimit: 3000, ...(mode === 'stitcher' && { outDir: 'dist/stitcher', rollupOptions: { input: 'stitcher.html' } }) },
}))
