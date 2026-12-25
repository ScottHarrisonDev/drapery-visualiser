import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1400 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
