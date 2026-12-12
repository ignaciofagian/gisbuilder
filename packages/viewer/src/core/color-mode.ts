import { useSyncExternalStore } from 'react';

export type ColorMode = 'light' | 'dark' | 'system';

export const COLOR_MODES: readonly ColorMode[] = ['light', 'dark', 'system'];

const DARK_QUERY = '(prefers-color-scheme: dark)';

function isColorMode(value: unknown): value is ColorMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

/**
 * A color mode chosen by the person using the app, kept in the browser under
 * `storageKey`. It overrides the mode set in the configuration until changed.
 */
export interface ColorModeChoice {
  get(): ColorMode | null;
  set(mode: ColorMode): void;
  subscribe(listener: () => void): () => void;
}

const choices = new Map<string, ColorModeChoice>();

export function colorModeChoice(storageKey: string): ColorModeChoice {
  const existing = choices.get(storageKey);
  if (existing) return existing;

  const read = (): ColorMode | null => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      return isColorMode(stored) ? stored : null;
    } catch {
      return null;
    }
  };
  let current = read();
  const listeners = new Set<() => void>();
  const choice: ColorModeChoice = {
    get: () => current,
    set: (mode) => {
      current = mode;
      try {
        window.localStorage.setItem(storageKey, mode);
      } catch {
        // Private mode or storage disabled: the choice lasts until the page is closed.
      }
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  choices.set(storageKey, choice);
  return choice;
}

/** The chosen mode, or `null` when the person has not chosen one. */
export function useColorModeChoice(choice: ColorModeChoice): ColorMode | null {
  return useSyncExternalStore(choice.subscribe, choice.get, () => null);
}

/**
 * Adds the `dark` class to `root` when `mode` resolves to dark, following the
 * operating system while it is `system`. Returns a cleanup function.
 */
export function applyColorMode(mode: ColorMode, root: HTMLElement = document.documentElement): () => void {
  const media = window.matchMedia(DARK_QUERY);
  const update = (): void => {
    root.classList.toggle('dark', mode === 'dark' || (mode === 'system' && media.matches));
  };
  update();
  if (mode === 'system') media.addEventListener('change', update);
  return () => {
    media.removeEventListener('change', update);
    root.classList.remove('dark');
  };
}
