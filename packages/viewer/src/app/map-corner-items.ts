import type { MapButtonDirection, MapCorner } from '@ignaciofagian/gisbuilder-config';
import type { ResolvedWidget } from '@/core/widgets/resolve';

/**
 * One entry of a map corner: a `map-control` widget, or the `map-button`
 * widgets of the corner together, as one toolbar.
 */
export type MapCornerItem =
  { kind: 'control'; widget: ResolvedWidget } | { kind: 'buttons'; widgets: ResolvedWidget[] };

/**
 * What a map corner shows, in two lanes, as Web AppBuilder lays out its
 * on-screen widgets:
 *
 * - the `rail`, against the map edge: compact controls (zoom, home, locate...)
 *   in a column;
 * - the `side`, next to the rail: wide controls (search, coordinates...) and,
 *   when buttons are horizontal, the button toolbar as a row.
 *
 * With vertical buttons the toolbar joins the rail instead, as a column of
 * the same width as the zoom buttons. Within each lane, items follow `order`;
 * the toolbar sits where its first button is.
 */
export interface MapCornerLayout {
  rail: MapCornerItem[];
  side: MapCornerItem[];
}

function cornerOrder(widget: ResolvedWidget): number {
  const { placement } = widget.instance;
  return placement.type === 'map-control' || placement.type === 'map-button' ? placement.order : 0;
}

/** Wide controls go beside the rail. A widget that failed to resolve shows an error card, which is wide too. */
function isWide(widget: ResolvedWidget): boolean {
  return widget.status === 'error' || widget.definition.mapControlSize === 'wide';
}

export function mapCornerLayout(
  widgets: readonly ResolvedWidget[],
  corner: MapCorner,
  direction: MapButtonDirection = 'horizontal',
): MapCornerLayout {
  const inCorner = widgets
    .filter(({ instance: { placement } }) => {
      return (
        (placement.type === 'map-control' || placement.type === 'map-button') && placement.position === corner
      );
    })
    .sort((a, b) => cornerOrder(a) - cornerOrder(b));

  const layout: MapCornerLayout = { rail: [], side: [] };
  let toolbar: ResolvedWidget[] | null = null;
  for (const widget of inCorner) {
    if (widget.instance.placement.type === 'map-control') {
      layout[isWide(widget) ? 'side' : 'rail'].push({ kind: 'control', widget });
    } else if (toolbar) {
      toolbar.push(widget);
    } else {
      toolbar = [widget];
      layout[direction === 'horizontal' ? 'side' : 'rail'].push({ kind: 'buttons', widgets: toolbar });
    }
  }
  return layout;
}

export function isEmptyLayout(layout: MapCornerLayout): boolean {
  return layout.rail.length === 0 && layout.side.length === 0;
}
