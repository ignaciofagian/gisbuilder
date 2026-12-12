import { useSyncExternalStore } from 'react';

/**
 * What the server next to the builder offers. A builder served as plain
 * static files has no server: everything optional is then off and its
 * buttons stay hidden.
 */
export interface Capabilities {
  /** Importing ArcGIS web maps (needs the converter service, `GISBUILDER_WAB_IMPORT_URL`). */
  webMapImport: boolean;
}

const NONE: Capabilities = { webMapImport: false };
let current: Capabilities = NONE;
const listeners = new Set<() => void>();

void fetch('./api/capabilities')
  .then((response) => (response.ok ? (response.json() as Promise<Partial<Capabilities>>) : {}))
  .then((body) => {
    current = { ...NONE, ...body };
    listeners.forEach((listener) => listener());
  })
  .catch(() => undefined);

export function useCapabilities(): Capabilities {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
