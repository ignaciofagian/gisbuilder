import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { assertReadableVersion } from './upgrade';
import type { LibraryApp } from './library';

const DRAFT_KEY = 'gisbuilder-builder:draft';

interface Draft {
  fileName: string;
  document: AppConfigInput;
  savedAt: string;
  /** The app in the server library this draft belongs to, if any. */
  libraryApp?: LibraryApp;
}

/** The last edited app, kept in the browser so a reload never loses work. */
export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(fileName: string, document: AppConfigInput, libraryApp?: LibraryApp | null): void {
  try {
    const draft: Draft = {
      fileName,
      document,
      savedAt: new Date().toISOString(),
      ...(libraryApp ? { libraryApp } : {}),
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage full or disabled: the draft is a convenience, never an error for the user.
  }
}

export function clearDraft(): void {
  localStorage.removeItem(DRAFT_KEY);
}

/** Pretty JSON with the `$schema` reference first, ready to commit or deploy. */
export function serializeApp(document: AppConfigInput): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

export function downloadApp(document: AppConfigInput, fileName: string): void {
  const url = URL.createObjectURL(new Blob([serializeApp(document)], { type: 'application/json' }));
  const link = Object.assign(window.document.createElement('a'), { href: url, download: fileName });
  link.click();
  URL.revokeObjectURL(url);
}

export async function readAppFile(file: File): Promise<AppConfigInput> {
  const text = await file.text();
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    throw new Error(`${file.name} is not valid JSON.`);
  }
  assertReadableVersion(document);
  return document as AppConfigInput;
}
