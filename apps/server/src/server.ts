import { readFileSync } from 'node:fs';
import { access } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { parseAppConfig } from '@ignaciofagian/gisbuilder-config';
import { AppNotFoundError, AppStore, type AppMeta } from './app-store.ts';
import { isAuthorized, type Credentials } from './auth.ts';
import { exportSite } from './site-export.ts';
import { sendFile } from './static-files.ts';

/**
 * The self-hosted GisBuilder server.
 *
 *   /                      the builder (static files)
 *   /api/...               the app library, publishing and imports (see below)
 *   /apps/                 list of published apps
 *   /apps/<id>/            a published app: the viewer, with the app's app.json
 *   /healthz               liveness probe
 *
 * The builder and the API ask for a user name and password when credentials
 * are set. Published apps are public.
 *
 * API:
 *   GET    /api/capabilities
 *   GET    /api/apps                    list of apps
 *   POST   /api/apps                    { document } → create
 *   GET    /api/apps/<id>               { meta, document }
 *   PUT    /api/apps/<id>               { document } → save
 *   DELETE /api/apps/<id>
 *   POST   /api/apps/<id>/publish       publish the saved version
 *   DELETE /api/apps/<id>/publish       unpublish
 *   GET    /api/apps/<id>/export        a static site (zip) of the saved version
 *   POST   /api/app/import              { input, portalUrl? } → through the import service
 *
 * Requests that change something must carry the `X-GisBuilder: 1` header:
 * browsers never send it from other sites without asking first (CORS), which
 * stops cross-site requests riding on the saved password.
 */
export interface ServerOptions {
  /** Built builder (`apps/builder/dist`). */
  builderDir: string;
  /** Built viewer (`packages/viewer/dist`). */
  viewerDir: string;
  /** Where apps are stored. */
  dataDir: string;
  /** Asked for everywhere except published apps; without them anyone can edit. */
  credentials?: Credentials;
  /** Import service for apps the browser cannot read (`wab-to-gisbuilder-service`). */
  importUrl?: string;
  /** List published apps at /apps/. */
  listPublishedApps?: boolean;
  log?: (line: string) => void;
  now?: () => Date;
}

const MAX_BODY_BYTES = 25 * 1024 * 1024;
const SERVER_VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;
const ITEM_ID = /^[0-9a-f]{32}$/i;

class HttpError extends Error {
  readonly status: number;
  readonly details: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(text);
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  if (!/^application\/json\b/i.test(request.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'Send JSON.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new HttpError(400, 'The request is not valid JSON.');
  }
}

async function readDocument(request: IncomingMessage): Promise<unknown> {
  const body = (await readBody(request)) as { document?: unknown } | null;
  const document = body?.document;
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    throw new HttpError(400, 'The request has no app.');
  }
  return document;
}

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
}

function appsIndex(apps: AppMeta[]): string {
  const items = apps
    .map(
      (app) =>
        `<li><a href="./${app.id}/">${escapeHtml(app.title)}</a><span>${escapeHtml(
          new Date(app.publishedAt!).toLocaleDateString('en', { dateStyle: 'medium' }),
        )}</span></li>`,
    )
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Apps</title>
<style>
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
  body { margin: 0 auto; max-width: 40rem; padding: 3rem 1.5rem; }
  h1 { font-size: 1.5rem; }
  ul { list-style: none; padding: 0; }
  li { display: flex; justify-content: space-between; gap: 1rem; padding: .75rem 0; border-bottom: 1px solid color-mix(in srgb, currentColor 15%, transparent); }
  span { opacity: .65; font-size: .875rem; }
</style>
</head>
<body>
<h1>Apps</h1>
${items ? `<ul>${items}</ul>` : '<p>No apps have been published yet.</p>'}
</body>
</html>
`;
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

export function createGisBuilderServer(options: ServerOptions): Server {
  const store = new AppStore(options.dataDir, options.now);
  const log = options.log ?? (() => undefined);
  const listPublished = options.listPublishedApps ?? true;

  const importApp = async (request: IncomingMessage): Promise<unknown> => {
    if (!options.importUrl) throw new HttpError(404, 'No import service is configured.');
    const { input, portalUrl } = ((await readBody(request)) ?? {}) as {
      input?: unknown;
      portalUrl?: unknown;
    };
    if (typeof input !== 'string' || !(ITEM_ID.test(input.trim()) || /^https?:\/\//i.test(input.trim()))) {
      throw new HttpError(400, 'Enter a 32-character item id or a link that starts with https://.');
    }
    if (portalUrl !== undefined && (typeof portalUrl !== 'string' || !/^https?:\/\//i.test(portalUrl))) {
      throw new HttpError(400, 'The portal must be a link that starts with https://.');
    }
    let response: Response;
    try {
      response = await fetch(options.importUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ input: input.trim(), ...(portalUrl ? { options: { portalUrl } } : {}) }),
        signal: AbortSignal.timeout(150_000),
      });
    } catch {
      throw new HttpError(502, 'The import service could not be reached.');
    }
    const body = (await response.json().catch(() => null)) as {
      config?: unknown;
      report?: { issues?: unknown[] };
      error?: string;
    } | null;
    if (!response.ok || !body?.config) {
      throw new HttpError(
        response.ok ? 502 : 400,
        body?.error ?? `The import service answered ${response.status}.`,
      );
    }
    return { config: body.config, issues: body.report?.issues ?? [] };
  };

  const handleApi = async (
    request: IncomingMessage,
    response: ServerResponse,
    path: string,
  ): Promise<void> => {
    const method = request.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD' && request.headers['x-gisbuilder'] !== '1') {
      throw new HttpError(403, 'Missing the X-GisBuilder header.');
    }
    const parts = path.split('/').filter(Boolean).slice(1); // after "api"

    if (parts[0] === 'capabilities' && parts.length === 1) {
      const browserImport = await exists(join(options.builderDir, 'converter-worker.js'));
      const serviceImport = Boolean(options.importUrl);
      return sendJson(response, 200, {
        webMapImport: browserImport || serviceImport,
        browserImport,
        serviceImport,
        appLibrary: true,
        serverVersion: SERVER_VERSION,
      });
    }
    if (parts[0] === 'app' && parts[1] === 'import' && parts.length === 2 && method === 'POST') {
      return sendJson(response, 200, await importApp(request));
    }
    if (parts[0] !== 'apps') throw new HttpError(404, 'Not found.');

    const [, id, action] = parts;
    if (id === undefined) {
      if (method === 'GET') return sendJson(response, 200, { apps: await store.list() });
      if (method === 'POST')
        return sendJson(response, 201, { meta: await store.create(await readDocument(request)) });
      throw new HttpError(405, 'Method not allowed.');
    }
    if (action === undefined && parts.length === 2) {
      if (method === 'GET') {
        const [meta, document] = await Promise.all([store.meta(id), store.draft(id)]);
        return sendJson(response, 200, { meta, document });
      }
      if (method === 'PUT')
        return sendJson(response, 200, { meta: await store.save(id, await readDocument(request)) });
      if (method === 'DELETE') {
        await store.remove(id);
        log(`deleted app ${id}`);
        return sendJson(response, 200, { ok: true });
      }
      throw new HttpError(405, 'Method not allowed.');
    }
    if (action === 'publish' && parts.length === 3) {
      if (method === 'POST') {
        const meta = await store.publish(id, (document) => {
          const parsed = parseAppConfig(document);
          if (!parsed.success) throw new HttpError(422, 'The app has problems to fix first.', parsed.issues);
        });
        log(`published app ${id}`);
        return sendJson(response, 200, { meta });
      }
      if (method === 'DELETE') {
        const meta = await store.unpublish(id);
        log(`unpublished app ${id}`);
        return sendJson(response, 200, { meta });
      }
      throw new HttpError(405, 'Method not allowed.');
    }
    if (action === 'export' && parts.length === 3 && method === 'GET') {
      const [meta, document] = await Promise.all([store.meta(id), store.draft(id)]);
      const zip = await exportSite(options.viewerDir, document, meta.id);
      response.statusCode = 200;
      response.setHeader('Content-Type', 'application/zip');
      response.setHeader('Content-Disposition', `attachment; filename="${meta.id}.zip"`);
      response.setHeader('Content-Length', zip.byteLength);
      response.setHeader('Cache-Control', 'no-store');
      response.end(zip);
      return;
    }
    throw new HttpError(404, 'Not found.');
  };

  /** /apps/ and /apps/<id>/...: published apps, served with the shared viewer build. */
  const handlePublished = async (
    request: IncomingMessage,
    response: ServerResponse,
    path: string,
  ): Promise<boolean> => {
    const method = request.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
    if (path === '/apps' || path === '/apps/') {
      if (!listPublished) return false;
      const apps = (await store.list()).filter((app) => app.publishedAt);
      response.statusCode = 200;
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.setHeader('Cache-Control', 'no-cache');
      response.end(appsIndex(apps));
      return true;
    }
    const match = /^\/apps\/([^/]+)(\/.*)?$/.exec(path);
    if (!match) return false;
    const [, id = '', rest] = match;
    const document = await store.published(id);
    if (document === undefined) return false;
    if (rest === undefined) {
      response.statusCode = 301;
      response.setHeader('Location', `${id}/`);
      response.end();
      return true;
    }
    if (rest === '/app.json') {
      sendJson(response, 200, document);
      return true;
    }
    if (rest.startsWith('/apps/')) return false; // the viewer's sample apps
    return sendFile(response, options.viewerDir, rest === '/' ? '/index.html' : rest, method);
  };

  return createServer((request, response) => {
    const started = Date.now();
    const url = new URL(request.url ?? '/', 'http://localhost');
    const path = url.pathname;
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.on('finish', () => {
      if (path !== '/healthz')
        log(`${request.method} ${path} ${response.statusCode} ${Date.now() - started}ms`);
    });

    void (async () => {
      try {
        if (path === '/healthz') return sendJson(response, 200, { ok: true });
        if (path === '/apps' || path.startsWith('/apps/')) {
          if (await handlePublished(request, response, path)) return;
          throw new HttpError(404, 'Not found.');
        }
        if (options.credentials && !isAuthorized(request, options.credentials)) {
          response.statusCode = 401;
          response.setHeader('WWW-Authenticate', 'Basic realm="GisBuilder", charset="UTF-8"');
          response.end('Sign in to use the builder.');
          return;
        }
        if (path === '/api' || path.startsWith('/api/')) return await handleApi(request, response, path);
        const method = request.method ?? 'GET';
        if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
        if (await sendFile(response, options.builderDir, path === '/' ? '/index.html' : path, method)) return;
        throw new HttpError(404, 'Not found.');
      } catch (error) {
        if (response.headersSent) {
          response.destroy();
          return;
        }
        if (error instanceof HttpError) {
          return sendJson(response, error.status, {
            error: error.message,
            ...(error.details ? { issues: error.details } : {}),
          });
        }
        if (error instanceof AppNotFoundError) return sendJson(response, 404, { error: error.message });
        log(`error on ${request.method} ${path}: ${error instanceof Error ? error.stack : String(error)}`);
        sendJson(response, 500, { error: 'Something went wrong on the server.' });
      }
    })();
  });
}
