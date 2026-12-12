import type { MapCorner } from '@ignaciofagian/gisbuilder-config';
import type { CSSProperties } from 'react';

/** Inline style made of CSS custom properties (`--name: value`). */
export function cssVariables(variables: Record<`--${string}`, string | undefined>): CSSProperties {
  const style: Record<string, string> = {};
  for (const [name, value] of Object.entries(variables)) {
    if (value !== undefined) style[name] = value;
  }
  return style as CSSProperties;
}

/** Exposes the configured panel width as `--panel-width`, for classes such as `sm:w-(--panel-width)`. */
export function panelWidthStyle(width: number): CSSProperties {
  return cssVariables({ '--panel-width': `${width}px` });
}

/**
 * Space (in pixels) to reserve in MapLibre's corner containers, where the
 * `map-control` widgets live, so theme chrome floating over the map never
 * covers them. Read by `src/styles/index.css`.
 */
export type MapInsets = Partial<Record<MapCorner, number>>;

export function mapInsetVariable(corner: MapCorner): `--${string}` {
  return `--map-inset-${corner}`;
}

/** Style to set on any ancestor of the map (e.g. `MapArea`). */
export function mapInsetStyle(insets: MapInsets): CSSProperties {
  const variables: Record<`--${string}`, string> = {};
  for (const [corner, value] of Object.entries(insets) as [MapCorner, number | undefined][]) {
    if (value !== undefined && value > 0) variables[mapInsetVariable(corner)] = `${Math.round(value)}px`;
  }
  return cssVariables(variables);
}
