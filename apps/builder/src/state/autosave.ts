import { loadApp, saveApp, type LibraryApp } from './library';
import { saveDraft } from './persistence';
import { useBuilder } from './store';

/** Wait after a change before keeping it as the browser draft. */
export const DRAFT_DELAY_MS = 400;
/** Wait after a change before saving it to the server library. */
export const LIBRARY_DELAY_MS = 800;

/** Runs a task after a wait; scheduling again restarts it, and `flush` runs a waiting task at once. */
function delayed(task: () => void, waitMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = (): void => {
    timer = undefined;
    task();
  };
  return {
    schedule(): void {
      clearTimeout(timer);
      timer = setTimeout(run, waitMs);
    },
    flush(): void {
      if (timer === undefined) return;
      clearTimeout(timer);
      run();
    },
  };
}

/** Keeps the open app in the browser, noting whether the server library has it too. */
function keepDraft(): void {
  const { history, fileName, libraryApp, saveState } = useBuilder.getState();
  if (history) saveDraft(fileName, history.present, libraryApp, libraryApp !== null && saveState !== 'saved');
}

/** Records that the server library has the open app as it is on screen. */
export function markSaved(meta: LibraryApp): void {
  useBuilder.setState({ libraryApp: meta, saveState: 'saved' });
  keepDraft();
}

function markFailed(): void {
  useBuilder.getState().setSaveState('error');
  keepDraft();
}

async function saveToLibrary(): Promise<void> {
  const { history, libraryApp } = useBuilder.getState();
  if (!history || !libraryApp) return;
  const document = history.present;
  /** Whether what was sent is still what is on screen: a newer change has its own save. */
  const isCurrent = (): boolean => {
    const state = useBuilder.getState();
    return state.libraryApp?.id === libraryApp.id && state.history?.present === document;
  };
  try {
    const meta = await saveApp(libraryApp.id, document);
    if (isCurrent()) markSaved(meta);
    else if (useBuilder.getState().libraryApp?.id === meta.id) useBuilder.getState().setLibraryApp(meta);
  } catch {
    if (isCurrent()) markFailed();
  }
}

/**
 * Saves a resumed draft with changes the server library never got, unless the
 * app was changed there since: then it stays as not saved, for the user to decide.
 */
async function saveResumedDraft(): Promise<void> {
  const { history, libraryApp } = useBuilder.getState();
  if (!history || !libraryApp) return;
  const document = history.present;
  const isCurrent = (): boolean => useBuilder.getState().history?.present === document;
  try {
    const stored = await loadApp(libraryApp.id);
    if (!isCurrent()) return;
    if (JSON.stringify(stored.document) === JSON.stringify(document)) markSaved(stored.meta);
    else if (stored.meta.updatedAt === libraryApp.updatedAt) await saveToLibrary();
    else markFailed();
  } catch {
    if (isCurrent()) markFailed();
  }
}

/**
 * Saves the open app as it changes: always as a browser draft, so a reload
 * never loses work, and in the server library when it belongs to it. Returns
 * a function that stops it, saving at once any change still waiting.
 */
export function startAutosave(): () => void {
  const draft = delayed(keepDraft, DRAFT_DELAY_MS);
  const library = delayed(() => void saveToLibrary(), LIBRARY_DELAY_MS);

  draft.schedule();
  if (useBuilder.getState().saveState !== 'saved') void saveResumedDraft();

  const unsubscribe = useBuilder.subscribe((state, previous) => {
    if (!state.history || state.history.present === previous.history?.present) return;
    draft.schedule();
    if (!state.libraryApp) return;
    state.setSaveState('saving');
    library.schedule();
  });
  // A request may not survive the page closing: the draft does, and is saved when it is resumed.
  window.addEventListener('pagehide', draft.flush);

  return () => {
    unsubscribe();
    window.removeEventListener('pagehide', draft.flush);
    draft.flush();
    library.flush();
  };
}
