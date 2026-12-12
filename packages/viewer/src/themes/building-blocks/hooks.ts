import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

/** Tailwind's `sm` breakpoint: below it, themes switch to their narrow (mobile) presentation. */
export const NARROW_QUERY = '(max-width: 639px)';

/** Subscribes to a CSS media query. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** True on narrow screens, where panels become bottom sheets. */
export function useIsNarrow(): boolean {
  return useMediaQuery(NARROW_QUERY);
}

/**
 * Every id that has been in `openIds` at least once. Panels use it to mount a
 * widget on its first opening and keep it mounted (with its state) afterwards.
 */
export function useEverOpened(openIds: readonly string[]): ReadonlySet<string> {
  const [everOpened, setEverOpened] = useState<ReadonlySet<string>>(() => new Set(openIds));
  const missing = openIds.filter((id) => !everOpened.has(id));
  if (missing.length > 0) {
    // Derived state update during render, as recommended by React for this pattern.
    const next = new Set([...everOpened, ...missing]);
    setEverOpened(next);
    return next;
  }
  return everOpened;
}

export interface ElementSize {
  width: number;
  height: number;
}

/** Size of an element in pixels, kept up to date with a ResizeObserver (0×0 until measured). */
export function useElementSize(ref: RefObject<HTMLElement | null>): ElementSize {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = (): void =>
      setSize((current) =>
        current.width === element.offsetWidth && current.height === element.offsetHeight
          ? current
          : { width: element.offsetWidth, height: element.offsetHeight },
      );
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** Height of an element in pixels, kept up to date with a ResizeObserver. */
export function useElementHeight(ref: RefObject<HTMLElement | null>): number {
  return useElementSize(ref).height;
}

/**
 * Focus management for panels that open and close without a modal: when the
 * panel opens (or shows another widget) focus moves into it, and when it
 * closes focus returns to where it was (usually the launcher button). The
 * initial state is left alone so panels opened on start do not steal focus.
 */
export function usePanelFocus(containerRef: RefObject<HTMLElement | null>, openKey: string | null): void {
  const previousKey = useRef(openKey);
  const returnTarget = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (previousKey.current === openKey) return;
    previousKey.current = openKey;
    const container = containerRef.current;
    const focused = document.activeElement;

    if (openKey !== null) {
      if (!container) return;
      if (focused instanceof HTMLElement && !container.contains(focused)) returnTarget.current = focused;
      container.focus({ preventScroll: true });
      return;
    }

    const target = returnTarget.current;
    returnTarget.current = null;
    const focusWasInPanel =
      focused === null || focused === document.body || (container?.contains(focused) ?? false);
    if (target?.isConnected && focusWasInPanel) target.focus({ preventScroll: true });
  }, [containerRef, openKey]);
}
