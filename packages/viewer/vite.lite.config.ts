import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

// Published npm name; the workspace package keeps its own scope.
const LITE_PACKAGE_NAME = '@ifagian/gisbuilder-viewer';
const REPOSITORY = 'https://github.com/ignaciofagian/gisbuilder';

/**
 * Makes `dist-lite` a publishable npm package: a manifest with the lite
 * package name and the viewer's version, the package README and the license.
 * CDNs such as jsDelivr and unpkg then serve the files straight from the npm
 * registry.
 */
function npmPackage(): Plugin {
  return {
    name: 'gisbuilder-lite-npm-package',
    apply: 'build',
    generateBundle() {
      const viewer = JSON.parse(read('./package.json')) as {
        name: string;
        version: string;
        license: string;
      };
      const manifest = {
        name: LITE_PACKAGE_NAME,
        version: viewer.version,
        description: 'Web map viewer for plain HTML pages, built on MapLibre GL.',
        license: viewer.license,
        repository: { type: 'git', url: `git+${REPOSITORY}.git`, directory: 'packages/viewer' },
        homepage: `${REPOSITORY}/blob/main/packages/viewer/docs/lite.md`,
        bugs: { url: `${REPOSITORY}/issues` },
        type: 'module',
        main: './gisbuilder.js',
        exports: { '.': './gisbuilder.js', './gisbuilder.css': './gisbuilder.css' },
        jsdelivr: './gisbuilder.js',
        unpkg: './gisbuilder.js',
        sideEffects: true,
        keywords: ['map', 'maplibre', 'gis', 'arcgis', 'web-map', 'viewer'],
      };
      const files = {
        'package.json': `${JSON.stringify(manifest, null, 2)}\n`,
        'README.md': read('./lite-package/README.md').replaceAll('__VERSION__', viewer.version),
        LICENSE: read('../../LICENSE'),
      };
      for (const [fileName, source] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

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
  plugins: [react(), tailwindcss(), npmPackage()],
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
