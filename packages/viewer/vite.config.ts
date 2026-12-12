import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so a built viewer can be served from any sub-path.
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // Workspace packages resolve to their TypeScript sources; the defaults keep
    // browser builds of dependencies (e.g. but-unzip, used by shpjs) resolvable.
    conditions: ['source', ...defaultClientConditions],
  },
  build: {
    rollupOptions: {
      // The OAuth redirect page is a second, tiny entry point.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        oauthCallback: fileURLToPath(new URL('./oauth-callback.html', import.meta.url)),
      },
    },
  },
  test: {
    name: 'viewer',
    environment: 'jsdom',
  },
});
