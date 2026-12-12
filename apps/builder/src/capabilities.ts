import { useSyncExternalStore } from 'react';

/**
 * What the server next to the builder offers. A builder served as plain
 * static files has no server: everything optional is then off and its
 * buttons stay hidden.
 */
export interface Capabilities {
  /** Importing ArcGIS web maps and Web AppBuilder apps is available (in the browser or through the service). */
  webMapImport: boolean;
  /** The converter runs in the browser (`converter-worker.js` is served next to the builder). */
  browserImport: boolean;
  /** The import service (`GISBUILDER_WAB_IMPORT_URL`) is configured, for servers that block the browser. */
  serviceImport: boolean;
  /** Apps are saved on the server, published under /apps/ and exported as sites (the self-hosted server). */
  appLibrary: boolean;
  /** Version of the self-hosted server, when there is one. */
  serverVersion?: string;
}

const NONE: Capabilities = {
  webMapImport: false,
  browserImport: false,
  serviceImport: false,
  appLibrary: false,
};
let current: Capabilities = NONE;
const listeners = new Set<() => void>();

void fetch('./api/capabilities')
  .then((response) => (response.ok ? (response.json() as Promise<Partial<Capabilities>>) : {}))
  .then((body) => {
    current = { ...NONE, ...body };
    listeners.forEach((listener) => listener());
  })
  .catch(() => undefined);

/** The capabilities known so far, outside React. */
export function getCapabilities(): Capabilities {
  return current;
}

export function useCapabilities(): Capabilities {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
