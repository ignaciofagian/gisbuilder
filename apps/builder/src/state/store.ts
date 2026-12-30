import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import type { PreviewInteraction } from '@ignaciofagian/gisbuilder-config/preview';
import { create } from 'zustand';
import type { MigrationReport } from './app-import';
import type { LibraryApp } from './library';
import { commit, createHistory, redo, undo, type History } from './history';
import { loadDraft, type Draft } from './persistence';
import { upgradeDocument } from './upgrade';
import { widgetRegistry } from '~/registries';

export type Device = 'desktop' | 'tablet' | 'phone';
export type SaveState = 'saved' | 'saving' | 'error';

export interface BuilderState {
  /** The app being edited, with its undo history. `null` until an app is opened. */
  history: History<AppConfigInput> | null;
  /** File name used when saving (`app.json` by default). */
  fileName: string;
  device: Device;
  landscape: boolean;
  /** `edit`: clicking a widget in the preview opens its settings. `interact`: try the app. */
  interaction: PreviewInteraction;
  /** Widget under the pointer in the widget lists, outlined in the preview. */
  hoveredWidgetId: string | null;
  /** Report of the Web AppBuilder migration the app came from, while it is edited in this tab. */
  migrationReport: MigrationReport | null;
  /** The app in the server library being edited (self-hosted server only); saved there as you go. */
  libraryApp: LibraryApp | null;
  /** State of saving to the library. */
  saveState: SaveState;

  open: (
    document: AppConfigInput,
    fileName?: string,
    migrationReport?: MigrationReport,
    libraryApp?: LibraryApp,
  ) => void;
  /** Goes on with a browser draft. */
  resume: (draft: Draft) => void;
  setLibraryApp: (libraryApp: LibraryApp) => void;
  setSaveState: (saveState: SaveState) => void;
  close: () => void;
  /**
   * Applies an immutable change to the document. Changes sharing a `key` in
   * quick succession become a single undo step (e.g. typing in a field).
   */
  update: (change: (document: AppConfigInput) => AppConfigInput, key?: string) => void;
  undo: () => void;
  redo: () => void;
  setDevice: (device: Device) => void;
  toggleLandscape: () => void;
  setInteraction: (interaction: PreviewInteraction) => void;
  hoverWidget: (widgetId: string | null) => void;
}

/** Changes the server library never got are still to be saved when a draft is resumed. */
const resumedSaveState = (draft: Draft): SaveState =>
  draft.libraryApp && draft.unsaved ? 'saving' : 'saved';

/**
 * Opening the builder on an editor URL (a bookmark, a reload) resumes the
 * draft kept in the browser, if there is one.
 */
function initialDocument(): Pick<BuilderState, 'history' | 'fileName' | 'libraryApp' | 'saveState'> {
  const draft = window.location.hash.startsWith('#/edit') ? loadDraft() : null;
  return draft
    ? {
        history: createHistory(draft.document),
        fileName: draft.fileName,
        libraryApp: draft.libraryApp ?? null,
        saveState: resumedSaveState(draft),
      }
    : { history: null, fileName: 'app.json', libraryApp: null, saveState: 'saved' };
}

export const useBuilder = create<BuilderState>()((set, get) => ({
  ...initialDocument(),
  device: 'desktop',
  landscape: false,
  interaction: 'edit',
  hoveredWidgetId: null,
  migrationReport: null,

  open: (document, fileName = 'app.json', migrationReport, libraryApp) =>
    set({
      history: createHistory(upgradeDocument(document, widgetRegistry)),
      fileName,
      hoveredWidgetId: null,
      migrationReport: migrationReport ?? null,
      libraryApp: libraryApp ?? null,
      saveState: 'saved',
    }),
  resume: (draft) => {
    get().open(draft.document, draft.fileName, undefined, draft.libraryApp);
    set({ saveState: resumedSaveState(draft) });
  },
  setLibraryApp: (libraryApp) => set({ libraryApp }),
  setSaveState: (saveState) => set({ saveState }),
  close: () => set({ history: null, hoveredWidgetId: null, migrationReport: null, libraryApp: null }),
  update: (change, key) =>
    set((state) =>
      state.history ? { history: commit(state.history, change(state.history.present), key) } : state,
    ),
  undo: () => set((state) => (state.history ? { history: undo(state.history) } : state)),
  redo: () => set((state) => (state.history ? { history: redo(state.history) } : state)),
  setDevice: (device) => set({ device }),
  toggleLandscape: () => set((state) => ({ landscape: !state.landscape })),
  setInteraction: (interaction) => set({ interaction }),
  hoverWidget: (widgetId) => set({ hoveredWidgetId: widgetId }),
}));

/** The document being edited. Only call inside the editor (an app is open). */
export function useDocument(): AppConfigInput {
  const document = useBuilder((state) => state.history?.present);
  if (!document) throw new Error('useDocument requires an open app');
  return document;
}
