import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PreviewBridge, PreviewBridgeContext } from '~/preview/bridge';
import { PreviewPane } from '~/preview/PreviewPane';
import {
  DEFAULT_SECTION,
  navigate,
  openWidgetSettings,
  useRoute,
  type Section,
  type Selection,
} from '~/router';
import { saveApp } from '~/state/library';
import { loadDraft, saveDraft } from '~/state/persistence';
import { useBuilder } from '~/state/store';
import { validateDocument } from '~/state/validation';
import { widgetRegistry } from '~/registries';
import { IssuesContext } from './issues';
import { NavRail } from './NavRail';
import { TabContent } from './TabContent';
import { TopBar } from './TopBar';
import { useApplyBuilderColorMode } from './color-mode';
import { WelcomeScreen } from './WelcomeScreen';
import { InspectorContent } from './InspectorContent';

/**
 * Root of the builder. The URL decides the page: the start page, or the editor
 * on a section (with a widget's settings open). Without an open app, editor
 * URLs go back to the start page.
 */
export function BuilderApp() {
  const route = useRoute();
  const isOpen = useBuilder((state) => state.history !== null);
  useApplyBuilderColorMode();

  useEffect(() => {
    if (route.page === 'not-found') {
      navigate(isOpen ? { page: 'editor', section: DEFAULT_SECTION } : { page: 'start' }, { replace: true });
    }
    if (route.page === 'editor' && !isOpen) {
      // An editor URL without an open app resumes the browser draft, or falls back to the start page.
      const draft = loadDraft();
      if (draft) useBuilder.getState().open(draft.document, draft.fileName, undefined, draft.libraryApp);
      else navigate({ page: 'start' }, { replace: true });
    }
  }, [route, isOpen]);

  return (
    <TooltipProvider delayDuration={300}>
      {route.page === 'editor' && isOpen ? (
        <Editor section={route.section} selection={route.selection} />
      ) : (
        <WelcomeScreen />
      )}
      <Toaster position="bottom-center" />
    </TooltipProvider>
  );
}

function Editor({ section, selection }: { section: Section; selection?: Selection }) {
  const [bridge] = useState(() => new PreviewBridge());
  const document = useBuilder((state) => state.history!.present);
  const fileName = useBuilder((state) => state.fileName);
  const libraryId = useBuilder((state) => state.libraryApp?.id);
  // Validating the whole app takes a while on large apps: it runs after the edit has painted.
  const validated = useDeferredValue(document);
  const issues = useMemo(() => validateDocument(validated, widgetRegistry), [validated]);

  // Every change is kept as a browser draft, so a reload never loses work.
  useEffect(() => {
    const timer = setTimeout(() => saveDraft(fileName, document, useBuilder.getState().libraryApp), 400);
    return () => clearTimeout(timer);
  }, [document, fileName]);

  // Apps from the server library are saved there as you go.
  useLibraryAutosave(libraryId, document);

  // Clicking a widget in the preview opens its settings, like WAB's on-screen placeholders.
  useEffect(() => bridge.onWidgetClicked(openWidgetSettings), [bridge]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const key = event.key.toLowerCase();
      if (!(event.ctrlKey || event.metaKey) || (key !== 'z' && key !== 'y')) return;
      event.preventDefault();
      const { undo, redo } = useBuilder.getState();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <PreviewBridgeContext.Provider value={bridge}>
      <IssuesContext.Provider value={issues}>
        <div className="flex h-full flex-col">
          <TopBar />
          <div className="flex min-h-0 flex-1">
            <NavRail section={section} />
            <aside className="flex w-[320px] shrink-0 flex-col overflow-hidden border-r bg-background">
              <TabContent section={section} selection={selection} />
            </aside>
            <PreviewPane selectedWidgetId={selection?.kind === 'widget' ? selection.id : undefined} />
            {selection && <InspectorContent selection={selection} />}
          </div>
        </div>
      </IssuesContext.Provider>
    </PreviewBridgeContext.Provider>
  );
}

/** Saves the document to the server library a moment after each change. */
function useLibraryAutosave(libraryId: string | undefined, document: AppConfigInput): void {
  const first = useRef(true);
  useEffect(() => {
    first.current = true;
  }, [libraryId]);
  useEffect(() => {
    if (!libraryId) return;
    // Opening an app is not a change: nothing to save yet.
    if (first.current) {
      first.current = false;
      return;
    }
    const { setSaveState, setLibraryApp } = useBuilder.getState();
    setSaveState('saving');
    let cancelled = false;
    const timer = setTimeout(() => {
      saveApp(libraryId, document).then(
        (meta) => {
          if (cancelled) return;
          setLibraryApp(meta);
          setSaveState('saved');
        },
        () => !cancelled && setSaveState('error'),
      );
    }, 800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [libraryId, document]);
}
