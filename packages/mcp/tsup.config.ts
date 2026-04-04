import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts', 'src/server.ts'],
  format: ['esm'],
  clean: true,
  shims: false,
  banner: { js: '#!/usr/bin/env node' },
  noExternal: ['@logic-md/core'],
  // SDK and Zod are NOT in noExternal — they are public npm packages
})
