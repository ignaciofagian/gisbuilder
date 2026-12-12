import { parseAppConfig, type AppConfig } from '@ignaciofagian/gisbuilder-config';
import { ConfigLoadError, loadAppConfig } from '@/app/load-config';

/** An app config: a URL to fetch, or the config itself (as written in app.json). */
export type ConfigSource = string | URL | Record<string, unknown>;

/**
 * Turns a config source into a loader. URLs resolve against the page, and any
 * origin is accepted: the page author chose it, unlike a `?config=` link.
 */
export function configLoader(source: ConfigSource): (signal: AbortSignal) => Promise<AppConfig> {
  if (typeof source === 'string' || source instanceof URL) {
    const url = new URL(source, document.baseURI).href;
    return (signal) => loadAppConfig(url, signal);
  }
  return async () => {
    const result = parseAppConfig(source);
    if (!result.success) throw new ConfigLoadError('The app config is not valid.', result.issues);
    return result.data;
  };
}

/**
 * The config of a `<gisbuilder-app>` element: the JSON in a
 * `<script type="application/json">` child, else its `src` attribute, else
 * `./app.json` next to the page.
 */
export function elementConfigSource(element: HTMLElement): ConfigSource {
  const inline = element.querySelector(':scope > script[type="application/json"]');
  if (inline?.textContent?.trim()) {
    try {
      return JSON.parse(inline.textContent) as Record<string, unknown>;
    } catch {
      return { invalidJson: true };
    }
  }
  return element.getAttribute('src') ?? './app.json';
}
