import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  clean: true,
  shims: false,
  platform: 'node',
  banner: { js: '#!/usr/bin/env node' },
  // No noExternal needed — @modular9/mcp has no private workspace deps
  // SDK and Zod are public npm packages, resolved at runtime
})
