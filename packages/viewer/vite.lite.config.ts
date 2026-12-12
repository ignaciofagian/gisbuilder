import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

/**
 * GisBuilder Lite: the viewer as `gisbuilder.js` + `gisbuilder.css` for plain
 * HTML pages, served from a CDN or a folder of the site (see docs/lite.md).
 *
 * Not Vite's library mode, which would inline MapLibre's worker into the
 * script: an app build with a script entry keeps the worker, the widgets and
 * the icons as files loaded on demand, relative to `gisbuilder.js`.
 */
export default defineConfig({
  base: './',
  // Sample apps and app.json belong to the full viewer, not to the script.
  publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    conditions: ['source', ...defaultClientConditions],
  },
  build: {
    outDir: 'dist-lite',
    emptyOutDir: true,
    // One stylesheet for everything, linked by the script itself.
    cssCodeSplit: false,
    rollupOptions: {
      input: { gisbuilder: fileURLToPath(new URL('./src/lite/index.tsx', import.meta.url)) },
      preserveEntrySignatures: 'exports-only',
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.css'))
            ? 'gisbuilder.css'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
