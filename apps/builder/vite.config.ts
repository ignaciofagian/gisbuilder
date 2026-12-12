import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions } from 'vite';
import { webMapImportPlugin } from './server/webmap-import.ts';
import { defineConfig } from 'vitest/config';

const viewerSrc = fileURLToPath(new URL('../../packages/viewer/src', import.meta.url));

function packageVersion(path: string): string {
  const json = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as { version?: string };
  return json.version ?? '0.0.0';
}

/** Short commit of the build, when it is made from a git checkout (not in every Docker build). */
function buildCommit(): string {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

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
  // Shown in the welcome screen footer (src/build-info.ts).
  define: {
    __BUILDER_VERSION__: JSON.stringify(packageVersion('./package.json')),
    __VIEWER_VERSION__: JSON.stringify(packageVersion('../../packages/viewer/package.json')),
    __BUILD_COMMIT__: JSON.stringify(buildCommit()),
  },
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
