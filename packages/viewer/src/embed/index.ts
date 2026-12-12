import { PREVIEW_MODE } from '@ignaciofagian/gisbuilder-config/preview';

export { EmbeddedViewer, type EmbeddedViewerProps } from './EmbeddedViewer';

/** Whether the page was opened as the builder's live preview (`?mode=builder`). */
export function isPreviewMode(search: string = window.location.search): boolean {
  return new URLSearchParams(search).get('mode') === PREVIEW_MODE;
}
