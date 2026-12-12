import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { HttpImporter, ImportError, type Importer, type ImportRequest } from './importer.ts';

/**
 * How the builder imports ArcGIS web maps and Web AppBuilder apps.
 *
 * 1. In the browser (preferred): the converter's Web Worker bundle
 *    (`dist/worker/converter-worker.js` of the wab-to-gisbuilder repo) is
 *    served next to the builder as `converter-worker.js` and copied into the
 *    build. Set its path in `GISBUILDER_WAB_CONVERTER`; by default the sibling
 *    `wab-to-gisbuilder` checkout is used when it has been built.
 * 2. Through the import service (fallback): wab-to-gisbuilder-service, set in
 *    `GISBUILDER_WAB_IMPORT_URL`, for servers that block the browser (CORS).
 *
 * Endpoints of the dev server:
 *
 *   GET  /api/capabilities     { webMapImport, browserImport, serviceImport }
 *   GET  /converter-worker.js  the converter worker, when available
 *   POST /api/app/import       { input, portalUrl? } → { config, issues }, through the import service
 *
 * A static build gets `api/capabilities` as a file, so it works without a server.
 */
const ITEM_ID = /^[0-9a-f]{32}$/i;
const MAX_BODY = 16 * 1024;
const WORKER_FILE = 'converter-worker.js';
const DEFAULT_CONVERTER = '../../../wab-to-gisbuilder/dist/worker/converter-worker.js';

async function readJson(request: IncomingMessage): Promise<unknown> {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > MAX_BODY) throw new ImportError('Request too large.');
  }
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new ImportError('The request is not JSON.');
  }
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(body));
}

/** Only item ids and http(s) links: the converter would read anything else as a local path. */
function parseRequest(body: unknown): ImportRequest {
  const { input, portalUrl } = (body ?? {}) as { input?: unknown; portalUrl?: unknown };
  if (typeof input !== 'string' || input.trim() === '')
    throw new ImportError('Enter a web map item id or link.');
  const trimmed = input.trim();
  if (!ITEM_ID.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    throw new ImportError('Enter a 32-character item id or a link that starts with https://.');
  }
  if (portalUrl !== undefined && (typeof portalUrl !== 'string' || !/^https?:\/\//i.test(portalUrl))) {
    throw new ImportError('The portal must be a link that starts with https://.');
  }
  return {
    input: trimmed,
    ...(typeof portalUrl === 'string' ? { options: { portalUrl: portalUrl.replace(/\/+$/, '') } } : {}),
  };
}

export function webMapImportPlugin(): Plugin {
  let importUrl: string | undefined;
  let workerPath: string | undefined;
  let isBuild = false;

  const capabilities = (service: boolean) => {
    const browserImport = workerPath !== undefined;
    return { webMapImport: browserImport || service, browserImport, serviceImport: service };
  };

  return {
    name: 'gisbuilder:webmap-import',
    configResolved(config) {
      isBuild = config.command === 'build';
      const env = loadEnv(config.mode, config.root, 'GISBUILDER_');
      importUrl = env.GISBUILDER_WAB_IMPORT_URL || undefined;
      const candidate = resolve(config.root, env.GISBUILDER_WAB_CONVERTER || DEFAULT_CONVERTER);
      workerPath = existsSync(candidate) ? candidate : undefined;
      if (env.GISBUILDER_WAB_CONVERTER && !workerPath) {
        config.logger.warn(
          `GISBUILDER_WAB_CONVERTER: ${candidate} not found; build wab-to-gisbuilder first.`,
        );
      }
    },
    generateBundle() {
      if (!isBuild) return;
      // A static builder has no import service, but it can convert in the browser.
      this.emitFile({
        type: 'asset',
        fileName: 'api/capabilities',
        source: JSON.stringify(capabilities(false)),
      });
      if (workerPath)
        this.emitFile({ type: 'asset', fileName: WORKER_FILE, source: readFileSync(workerPath) });
    },
    configureServer(server) {
      const importer: Importer | null = importUrl ? new HttpImporter(importUrl) : null;

      server.middlewares.use('/api/capabilities', (_request, response) =>
        send(response, 200, capabilities(importer !== null)),
      );

      server.middlewares.use(`/${WORKER_FILE}`, (_request, response, next) => {
        if (!workerPath) return next();
        response.setHeader('Content-Type', 'text/javascript');
        response.setHeader('Cache-Control', 'no-cache');
        // Read on every request, so a rebuilt converter is picked up without restarting.
        response.end(readFileSync(workerPath));
      });

      server.middlewares.use('/api/app/import', (request, response) => {
        if (request.method !== 'POST') return send(response, 405, { error: 'Use POST.' });
        if (!importer)
          return send(response, 404, {
            error: 'The import service is not configured (GISBUILDER_WAB_IMPORT_URL).',
          });
        void (async () => {
          try {
            const { config, report } = await importer.import(parseRequest(await readJson(request)));
            send(response, 200, { config, issues: report.issues });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            send(response, error instanceof ImportError ? 400 : 502, { error: message });
          }
        })();
      });
    },
  };
}
