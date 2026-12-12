import type { I18n } from './i18n';

/**
 * The i18n instance of the viewer currently on the page, for UI rendered in
 * its own React root outside the viewer tree (the sign-in prompt of the
 * singleton auth manager). Set by the map view while it is mounted.
 */
let activeI18n: I18n | null = null;

/** Registers the active viewer instance. Returns a cleanup that unregisters it (if still active). */
export function setActiveViewerI18n(i18n: I18n): () => void {
  activeI18n = i18n;
  return () => {
    if (activeI18n === i18n) activeI18n = null;
  };
}

/** The active viewer's i18n instance, or `null` when no viewer is mounted. */
export function activeViewerI18n(): I18n | null {
  return activeI18n;
}
