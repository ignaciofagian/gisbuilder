import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions } from 'vite';
import { webMapImportPlugin } from './server/webmap-import.ts';
import { defineConfig } from 'vitest/config';

const viewerSrc = fileURLToPath(new URL('../../packages/viewer/src', import.meta.url));

/**
 * The builder compiles the viewer from source: its settings pages, registries
 * and shadcn components are reused, and `preview.html` runs the real viewer as
 * the live preview (same origin, so the two can talk with `postMessage`).
 *
 * Aliases: `@/` is the viewer's source tree (the viewer's own files import
 * each other through it), `~/` is the builder's.
 */
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), webMapImportPlugin()],
  resolve: {
    alias: {
      '@': viewerSrc,
      '~': fileURLToPath(new URL('./src', import.meta.url)),
    },
    conditions: ['source', ...defaultClientConditions],
    dedupe: ['react', 'react-dom', 'zustand', 'zod'],
  },
  server: { port: 5180 },
  build: {
    rollupOptions: {
      input: {
        builder: fileURLToPath(new URL('./index.html', import.meta.url)),
        preview: fileURLToPath(new URL('./preview.html', import.meta.url)),
      },
    },
  },
  test: {
    name: 'builder',
    environment: 'node',
  },
});
