import type { LayoutTheme } from './types';

/** Catalog of layout themes available to app configs (`layout.theme`). */
export class LayoutThemeRegistry {
  private readonly themes = new Map<string, LayoutTheme>();

  register(theme: LayoutTheme): this {
    if (this.themes.has(theme.id)) throw new Error(`Layout theme "${theme.id}" is already registered`);
    this.themes.set(theme.id, theme);
    return this;
  }

  has(id: string): boolean {
    return this.themes.has(id);
  }

  get(id: string): LayoutTheme | undefined {
    return this.themes.get(id);
  }

  list(): LayoutTheme[] {
    return [...this.themes.values()];
  }
}
