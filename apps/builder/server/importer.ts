import type { AppConfig } from '@ignaciofagian/gisbuilder-config';

/**
 * How the builder imports ArcGIS web maps and Web AppBuilder apps. The
 * converter is a separate product (`wab-to-gisbuilder`): the builder only
 * talks to it over HTTP, so it never depends on it. Run `wab2gisbuilder serve`
 * and point `GISBUILDER_WAB_IMPORT_URL` at it.
 */
export interface ImportRequest {
  /** Item id, item page link, Web AppBuilder app link or config.json link. Never a local path. */
  input: string;
  /** ArcGIS token for private items. Sent to the converter only, never back to the browser. */
  token?: string;
  options?: { portalUrl?: string };
}

export interface ImportIssue {
  level: 'info' | 'warning' | 'unsupported';
  scope: string;
  subject: string;
  message: string;
}

/** What the converter returns: what `migrate()` returns today. */
export interface ImportResult {
  config: AppConfig;
  report: { issues: ImportIssue[] };
}

export interface Importer {
  import(request: ImportRequest): Promise<ImportResult>;
}

/** Thrown for problems the person can fix (bad input, item not found): shown as is. */
export class ImportError extends Error {
  override name = 'ImportError';
}

/** The converter service: `POST <url>` with an `ImportRequest`, answering an `ImportResult`. */
export class HttpImporter implements Importer {
  private readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  async import(request: ImportRequest): Promise<ImportResult> {
    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      throw new ImportError('The import service could not be reached.');
    }
    const body = (await response.json().catch(() => null)) as
      (Partial<ImportResult> & { error?: string; issues?: unknown[] }) | null;
    if (!response.ok) {
      const detail =
        body?.error ??
        (body?.issues ? `${body.issues.length} validation problems` : `HTTP ${response.status}`);
      throw new ImportError(`The import service refused it: ${detail}`);
    }
    if (!body?.config || !body.report) throw new ImportError('The import service sent an unexpected answer.');
    return body as ImportResult;
  }
}
