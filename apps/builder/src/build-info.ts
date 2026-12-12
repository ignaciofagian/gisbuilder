import { CURRENT_SCHEMA_VERSION } from '@ignaciofagian/gisbuilder-config';

declare const __BUILDER_VERSION__: string;
declare const __VIEWER_VERSION__: string;
declare const __BUILD_COMMIT__: string;

/** Versions baked in at build time (see `define` in vite.config.ts). */
export const BUILD_INFO = {
  builderVersion: __BUILDER_VERSION__,
  viewerVersion: __VIEWER_VERSION__,
  /** Version of the app.json format this builder writes. */
  schemaVersion: CURRENT_SCHEMA_VERSION,
  /** Short git commit of the build; empty when it was built outside a checkout. */
  commit: __BUILD_COMMIT__,
} as const;
