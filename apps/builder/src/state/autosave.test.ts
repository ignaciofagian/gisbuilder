import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryApp } from './library';

/** The builder's tests run in Node: the few browser globals these modules use. */
const storage = new Map<string, string>();
const page = Object.assign(new EventTarget(), { location: { hash: '' } });
vi.stubGlobal('window', page);
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
});

const saveApp = vi.fn<(id: string, document: AppConfigInput) => Promise<LibraryApp>>();
const loadApp = vi.fn<(id: string) => Promise<{ meta: LibraryApp; document: AppConfigInput }>>();
vi.mock('./library', () => ({ saveApp, loadApp }));
vi.mock('~/registries', () => ({ widgetRegistry: {} }));
vi.mock('./upgrade', () => ({ upgradeDocument: (document: unknown) => document }));

const { DRAFT_DELAY_MS, LIBRARY_DELAY_MS, startAutosave } = await import('./autosave');
const { loadDraft } = await import('./persistence');
const { useBuilder } = await import('./store');

const app = (title: string) => ({ app: { title } }) as AppConfigInput;
const meta = (updatedAt: string): LibraryApp => ({ id: 'a', title: 'A', createdAt: '1', updatedAt });
const state = () => useBuilder.getState();
const rename = (title: string) => state().update(() => app(title));
const settle = () => vi.advanceTimersByTimeAsync(0);

let stop = (): void => {};

beforeEach(() => {
  vi.useFakeTimers();
  storage.clear();
  saveApp.mockReset().mockResolvedValue(meta('2'));
  loadApp.mockReset();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe('autosave', () => {
  it('saves a change to the browser and to the library after a moment', async () => {
    state().open(app('One'), 'app.json', undefined, meta('1'));
    stop = startAutosave();
    rename('Two');
    expect(state().saveState).toBe('saving');

    await vi.advanceTimersByTimeAsync(DRAFT_DELAY_MS);
    expect(loadDraft()).toMatchObject({ document: app('Two'), unsaved: true });
    await vi.advanceTimersByTimeAsync(LIBRARY_DELAY_MS);
    expect(saveApp).toHaveBeenCalledExactlyOnceWith('a', app('Two'));
    expect(state().saveState).toBe('saved');
    expect(loadDraft()?.unsaved).toBeUndefined();
    expect(loadDraft()?.libraryApp?.updatedAt).toBe('2');
  });

  it('does not save an app that was only opened', async () => {
    state().open(app('One'), 'app.json', undefined, meta('1'));
    stop = startAutosave();
    await vi.advanceTimersByTimeAsync(LIBRARY_DELAY_MS * 2);
    expect(saveApp).not.toHaveBeenCalled();
  });

  it('saves a change still waiting when the editor closes', async () => {
    state().open(app('One'), 'app.json', undefined, meta('1'));
    stop = startAutosave();
    rename('Two');
    stop();
    expect(loadDraft()?.document).toEqual(app('Two'));
    expect(saveApp).toHaveBeenCalledExactlyOnceWith('a', app('Two'));
    await settle();
    expect(loadDraft()?.unsaved).toBeUndefined();
  });

  it('keeps the draft when the page closes', () => {
    state().open(app('One'));
    stop = startAutosave();
    rename('Two');
    page.dispatchEvent(new Event('pagehide'));
    expect(loadDraft()?.document).toEqual(app('Two'));
  });

  it('remembers that the server could not save the changes', async () => {
    saveApp.mockRejectedValue(new Error('Offline'));
    state().open(app('One'), 'app.json', undefined, meta('1'));
    stop = startAutosave();
    rename('Two');
    await vi.advanceTimersByTimeAsync(LIBRARY_DELAY_MS);
    expect(state().saveState).toBe('error');
    expect(loadDraft()).toMatchObject({ document: app('Two'), unsaved: true });
  });
});

describe('resuming a draft with unsaved changes', () => {
  const resume = (): void => {
    state().resume({
      fileName: 'app.json',
      document: app('Two'),
      savedAt: '1',
      libraryApp: meta('1'),
      unsaved: true,
    });
    stop = startAutosave();
  };

  it('saves them to the library', async () => {
    loadApp.mockResolvedValue({ meta: meta('1'), document: app('One') });
    resume();
    expect(state().saveState).toBe('saving');
    await settle();
    expect(saveApp).toHaveBeenCalledExactlyOnceWith('a', app('Two'));
    expect(state().saveState).toBe('saved');
  });

  it('does not overwrite a newer version on the server', async () => {
    loadApp.mockResolvedValue({ meta: meta('5'), document: app('Someone else') });
    resume();
    await settle();
    expect(saveApp).not.toHaveBeenCalled();
    expect(state().saveState).toBe('error');
  });

  it('is saved already when the server has the same version', async () => {
    loadApp.mockResolvedValue({ meta: meta('5'), document: app('Two') });
    resume();
    await settle();
    expect(saveApp).not.toHaveBeenCalled();
    expect(state().saveState).toBe('saved');
  });
});
