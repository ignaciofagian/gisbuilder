import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useViewerContext } from '@/core/context';

export interface MapToolHandle {
  /** Takes over map clicks (click-to-identify is suspended meanwhile). */
  activate: () => void;
  /** Gives map clicks back, if this widget holds them. */
  release: () => void;
}

/**
 * Coordinates a widget that captures map clicks (sketching, selecting) with
 * the rest of the viewer through `activeMapToolId`. `onRelease` runs when
 * another tool takes over, when the widget's panel closes (if
 * `releaseWhenPanelCloses`), and on unmount.
 */
export function useMapTool(
  widgetId: string,
  onRelease: () => void,
  releaseWhenPanelCloses: boolean,
): MapToolHandle {
  const { store } = useViewerContext();
  const active = useRef(false);
  const onReleaseRef = useRef(onRelease);
  useEffect(() => {
    onReleaseRef.current = onRelease;
  }, [onRelease]);

  const release = useCallback((): void => {
    if (!active.current) return;
    active.current = false;
    if (store.getState().activeMapToolId === widgetId) store.getState().setActiveMapTool(null);
    onReleaseRef.current();
  }, [store, widgetId]);

  const activate = useCallback((): void => {
    active.current = true;
    store.getState().setActiveMapTool(widgetId);
  }, [store, widgetId]);

  useEffect(
    () =>
      store.subscribe((state) => {
        if (!active.current) return;
        const replaced = state.activeMapToolId !== widgetId;
        const hidden = releaseWhenPanelCloses && !state.openPanelIds.includes(widgetId);
        if (replaced || hidden) release();
      }),
    [store, widgetId, releaseWhenPanelCloses, release],
  );

  useEffect(() => release, [release]);

  return useMemo(() => ({ activate, release }), [activate, release]);
}
