import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';

/**
 * The app library of the self-hosted server (`apps/server`): apps saved on
 * the server, published at `/apps/<id>/` and exported as static sites. Only
 * available when the capabilities say `appLibrary`.
 */
export interface LibraryApp {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** Set while the app is published. */
  publishedAt?: string;
}

/** Thrown when publishing is refused because the app has problems; `issues` lists them. */
export class LibraryError extends Error {
  override name = 'LibraryError';
  readonly issues: string[];
  constructor(message: string, issues: string[] = []) {
    super(message);
    this.issues = issues;
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`./api/apps${path}`, {
      ...init,
      // The server refuses changes without this header (it stops cross-site requests).
      headers: { 'X-GisBuilder': '1', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch {
    throw new LibraryError('The server could not be reached.');
  }
  const body = (await response.json().catch(() => null)) as
    (T & { error?: string; issues?: string[] }) | null;
  if (!response.ok || !body) {
    throw new LibraryError(body?.error ?? `The server answered ${response.status}.`, body?.issues ?? []);
  }
  return body;
}

/** Saves still on their way to the server. */
const pendingSaves = new Set<Promise<unknown>>();

/** Waits for the saves under way, so what is read next includes the last changes. */
export async function savesSettled(): Promise<void> {
  await Promise.allSettled([...pendingSaves]);
}

export async function listApps(): Promise<LibraryApp[]> {
  await savesSettled();
  return (await call<{ apps: LibraryApp[] }>('')).apps;
}

export async function createApp(document: AppConfigInput): Promise<LibraryApp> {
  return (await call<{ meta: LibraryApp }>('', { method: 'POST', body: JSON.stringify({ document }) })).meta;
}

export async function loadApp(id: string): Promise<{ meta: LibraryApp; document: AppConfigInput }> {
  await savesSettled();
  return call(`/${encodeURIComponent(id)}`);
}

export async function saveApp(id: string, document: AppConfigInput): Promise<LibraryApp> {
  const request = call<{ meta: LibraryApp }>(`/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ document }),
  });
  pendingSaves.add(request);
  try {
    return (await request).meta;
  } finally {
    pendingSaves.delete(request);
  }
}

export async function deleteApp(id: string): Promise<void> {
  await call(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function publishApp(id: string): Promise<LibraryApp> {
  return (await call<{ meta: LibraryApp }>(`/${encodeURIComponent(id)}/publish`, { method: 'POST' })).meta;
}

export async function unpublishApp(id: string): Promise<LibraryApp> {
  return (await call<{ meta: LibraryApp }>(`/${encodeURIComponent(id)}/publish`, { method: 'DELETE' })).meta;
}

/** Download link of the app as a static site (viewer and app.json, zipped). */
export function exportUrl(id: string): string {
  return new URL(`api/apps/${encodeURIComponent(id)}/export`, document.baseURI).href;
}

/** Public address of a published app on this server. */
export function publishedUrl(id: string): string {
  return new URL(`apps/${encodeURIComponent(id)}/`, document.baseURI).href;
}
