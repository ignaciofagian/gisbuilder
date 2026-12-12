import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { serializeApp } from '~/state/persistence';

let lastUrl: string | null = null;

/**
 * Opens the app as end users will see it: the regular viewer loading the
 * current document through a same-origin blob URL (`?config=`).
 */
export function openLaunchWindow(document: AppConfigInput): void {
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(new Blob([serializeApp(document)], { type: 'application/json' }));
  window.open(`./preview.html?config=${encodeURIComponent(lastUrl)}`, '_blank', 'noopener');
}
