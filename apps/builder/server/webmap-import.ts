import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import { HttpImporter, ImportError, type Importer, type ImportRequest } from './importer.ts';

/**
 * The builder server's import endpoints:
 *
 *   GET  /api/capabilities     { webMapImport: boolean }, so the page can hide what is not available
 *   POST /api/webmap/import    { input, portalUrl? } → layers, groups, basemaps, view of a web map
 *   POST /api/app/import       { input, portalUrl? } → a whole Web AppBuilder app and its migration report
 *
 * The conversion itself is done by an `Importer` (the converter service set
 * in `GISBUILDER_WAB_IMPORT_URL`). The browser never talks to it directly and
 * never receives tokens.
 */
const ITEM_ID = /^[0-9a-f]{32}$/i;
const MAX_BODY = 16 * 1024;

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

async function importWebMap(importer: Importer, request: ImportRequest) {
  const { config, report } = await importer.import(request);
  return {
    webMap: config.map.webMap,
    title: config.map.webMap?.title ?? config.app.title,
    layers: config.layers,
    layerGroups: config.layerGroups,
    basemaps: config.map.basemaps,
    activeBasemapId: config.map.activeBasemapId,
    initialView: config.map.initialView,
    // Only what concerns the map; widget and app notes are for full app imports.
    notes: report.issues
      .filter((issue) => issue.level !== 'info' && issue.scope !== 'widget' && issue.scope !== 'app')
      .map((issue) => `${issue.subject}: ${issue.message}`),
  };
}

/** A whole Web AppBuilder app (or web map), with every issue of the migration report. */
async function importApp(importer: Importer, request: ImportRequest) {
  const { config, report } = await importer.import(request);
  return { config, issues: report.issues };
}

export type AppImportResponse = Awaited<ReturnType<typeof importApp>>;

export type WebMapImportResponse = Awaited<ReturnType<typeof importWebMap>>;

export function webMapImportPlugin(): Plugin {
  let importUrl: string | undefined;
  return {
    name: 'gisbuilder:webmap-import',
    configResolved(config) {
      importUrl = loadEnv(config.mode, config.root, 'GISBUILDER_').GISBUILDER_WAB_IMPORT_URL || undefined;
    },
    configureServer(server) {
      const importer: Importer | null = importUrl ? new HttpImporter(importUrl) : null;

      server.middlewares.use('/api/capabilities', (_request, response) =>
        send(response, 200, { webMapImport: importer !== null }),
      );

      const route = (
        path: string,
        handle: (importer: Importer, request: ImportRequest) => Promise<unknown>,
      ) =>
        server.middlewares.use(path, (request, response) => {
          if (request.method !== 'POST') return send(response, 405, { error: 'Use POST.' });
          if (!importer)
            return send(response, 404, {
              error: 'Importing is not configured (GISBUILDER_WAB_IMPORT_URL).',
            });
          void (async () => {
            try {
              const body = parseRequest(await readJson(request));
              send(response, 200, await handle(importer, body));
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              send(response, error instanceof ImportError ? 400 : 502, { error: message });
            }
          })();
        });

      route('/api/webmap/import', importWebMap);
      route('/api/app/import', importApp);
    },
  };
}
