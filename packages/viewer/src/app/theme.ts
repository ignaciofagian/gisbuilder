import type { Theme, ThemeColors } from '@ignaciofagian/gisbuilder-config';

const TOKEN_VARIABLES: Record<keyof ThemeColors, string> = {
  primary: '--primary',
  primaryForeground: '--primary-foreground',
  header: '--header',
  headerForeground: '--header-foreground',
  background: '--background',
  foreground: '--foreground',
  accent: '--accent',
  accentForeground: '--accent-foreground',
};

/**
 * Applies the app theme as CSS custom properties on the root element.
 * Returns a cleanup function that restores the defaults.
 */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const updateMode = (): void => {
    root.classList.toggle('dark', theme.mode === 'dark' || (theme.mode === 'system' && media.matches));
  };
  updateMode();
  if (theme.mode === 'system') media.addEventListener('change', updateMode);

  const applied: string[] = [];
  for (const [token, value] of Object.entries(theme.colors) as [keyof ThemeColors, string | undefined][]) {
    if (!value) continue;
    root.style.setProperty(TOKEN_VARIABLES[token], value);
    applied.push(TOKEN_VARIABLES[token]);
  }
  if (theme.radius !== undefined) {
    root.style.setProperty('--radius', `${theme.radius}rem`);
    applied.push('--radius');
  }

  return () => {
    media.removeEventListener('change', updateMode);
    applied.forEach((variable) => root.style.removeProperty(variable));
    root.classList.remove('dark');
  };
}
