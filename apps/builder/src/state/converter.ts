import type { AppConfig } from '@ignaciofagian/gisbuilder-config';
import { getCapabilities } from '~/capabilities';
import type { MigrationIssue } from './app-import';
import { loadJsonp } from './jsonp';

/**
 * Runs the Web AppBuilder converter (the separate wab-to-gisbuilder product).
 * It runs in the browser, in a Web Worker loaded from `converter-worker.js`,
 * so the person's token never leaves their machine. When the browser cannot
 * reach a server (most often a response blocked by CORS), the import service
 * next to the builder is used instead, if there is one.
 *
 * The worker protocol is defined in wab-to-gisbuilder's `src/browser/protocol.ts`.
 */
export interface Conversion {
  config: AppConfig;
  issues: MigrationIssue[];
  /** Where it ran: in this browser, or in the import service. */
  via: 'browser' | 'service';
  /** Hosts read with JSONP because they block cross-origin requests (browser conversions only). */
  jsonpHosts: string[];
}

type WorkerResponse =
  | {
      type: 'result';
      id: string;
      config: AppConfig;
      report: { issues: MigrationIssue[] };
      jsonpHosts?: string[];
    }
  | { type: 'error'; id: string; message: string; network: boolean }
  | { type: 'jsonp'; requestId: string; url: string };

type ConvertResponse = Exclude<WorkerResponse, { type: 'jsonp' }>;

let worker: Worker | null = null;
const pending = new Map<string, (response: ConvertResponse) => void>();

function converterWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('converter-worker.js', document.baseURI), {
    type: 'module',
    name: 'converter',
  });
  worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    if (message.type === 'jsonp') {
      // A public resource blocked by CORS: load it in a sandboxed frame and hand the JSON back.
      const { requestId } = message;
      loadJsonp(message.url).then(
        (json) => worker?.postMessage({ type: 'jsonp-result', requestId, ok: true, json }),
        (error: unknown) =>
          worker?.postMessage({ type: 'jsonp-result', requestId, ok: false, message: String(error) }),
      );
      return;
    }
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });
  worker.addEventListener('error', (event) => {
    // The worker script itself failed (missing or broken bundle): fail every waiting conversion.
    const message = `The converter could not start${event.message ? `: ${event.message}` : '.'}`;
    for (const [id, settle] of pending) settle({ type: 'error', id, message, network: false });
    pending.clear();
    worker?.terminate();
    worker = null;
  });
  return worker;
}

function convertInBrowser(input: string, portalUrl?: string): Promise<ConvertResponse> {
  const id = crypto.randomUUID();
  return new Promise((settle) => {
    pending.set(id, settle);
    converterWorker().postMessage({
      type: 'convert',
      id,
      input,
      jsonp: true,
      ...(portalUrl ? { portalUrl } : {}),
    });
  });
}

async function convertWithService(input: string, portalUrl?: string): Promise<Conversion> {
  let response: Response;
  try {
    response = await fetch('./api/app/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input, ...(portalUrl ? { portalUrl } : {}) }),
    });
  } catch {
    throw new Error('The import service could not be reached.');
  }
  const body = (await response
    .json()
    .catch(() => ({ error: 'The import service sent an unexpected answer.' }))) as {
    config?: AppConfig;
    issues?: MigrationIssue[];
    error?: string;
  };
  if (!response.ok || body.error || !body.config)
    throw new Error(body.error ?? `Import failed (${response.status}).`);
  return { config: body.config, issues: body.issues ?? [], via: 'service', jsonpHosts: [] };
}

/** Converts an app or web map (item id or link): in the browser first, then through the service. */
export async function convert(input: string, portalUrl?: string): Promise<Conversion> {
  const { browserImport, serviceImport } = getCapabilities();
  if (browserImport) {
    const response = await convertInBrowser(input, portalUrl);
    if (response.type === 'result')
      return {
        config: response.config,
        issues: response.report.issues,
        via: 'browser',
        jsonpHosts: response.jsonpHosts ?? [],
      };
    if (!response.network || !serviceImport) {
      throw new Error(
        response.network
          ? `${response.message}. The server does not allow requests from this page (CORS); an import service is needed for it.`
          : response.message,
      );
    }
  }
  if (serviceImport) return convertWithService(input, portalUrl);
  throw new Error('Importing is not available: build wab-to-gisbuilder or set GISBUILDER_WAB_IMPORT_URL.');
}
