import { parseAppConfig, type AppConfig } from '@ignaciofagian/gisbuilder-config';

export const DEFAULT_CONFIG_PATH = './app.json';

export class ConfigLoadError extends Error {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[] = []) {
    super(message);
    this.name = 'ConfigLoadError';
    this.issues = issues;
  }
}

/**
 * Resolves the config URL from the `?config=` query parameter. Only
 * same-origin URLs are accepted so a crafted link cannot load a foreign config.
 */
export function resolveConfigUrl(location: Pick<Location, 'href' | 'origin' | 'search'>): string {
  const requested = new URLSearchParams(location.search).get('config') ?? DEFAULT_CONFIG_PATH;
  const url = new URL(requested, location.href);
  if (url.origin !== location.origin) {
    throw new ConfigLoadError(`Config URLs must be on this origin (${location.origin}); got ${url.origin}.`);
  }
  return url.href;
}

export async function loadAppConfig(url: string, signal?: AbortSignal): Promise<AppConfig> {
  let response: Response;
  try {
    response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ConfigLoadError(`Could not reach ${url}.`);
  }
  if (!response.ok) throw new ConfigLoadError(`Could not load ${url} (HTTP ${response.status}).`);

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ConfigLoadError(`${url} is not valid JSON.`);
  }

  const result = parseAppConfig(json);
  if (!result.success) throw new ConfigLoadError(`${url} is not a valid app config.`, result.issues);
  return result.data;
}
