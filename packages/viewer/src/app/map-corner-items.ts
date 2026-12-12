import type { MapCorner } from '@ignaciofagian/gisbuilder-config';
import type { ResolvedWidget } from '@/core/widgets/resolve';

/**
 * What a map corner shows, top to bottom (or bottom to top in the bottom
 * corners, as MapLibre stacks them): `map-control` widgets one by one, and the
 * `map-button` widgets of the corner together, as one toolbar placed where the
 * first of them is in `order`.
 */
export type MapCornerItem =
  { kind: 'control'; widget: ResolvedWidget } | { kind: 'buttons'; widgets: ResolvedWidget[] };

function cornerOrder(widget: ResolvedWidget): number {
  const { placement } = widget.instance;
  return placement.type === 'map-control' || placement.type === 'map-button' ? placement.order : 0;
}

export function mapCornerItems(widgets: readonly ResolvedWidget[], corner: MapCorner): MapCornerItem[] {
  const inCorner = widgets
    .filter(({ instance: { placement } }) => {
      return (
        (placement.type === 'map-control' || placement.type === 'map-button') && placement.position === corner
      );
    })
    .sort((a, b) => cornerOrder(a) - cornerOrder(b));

  const items: MapCornerItem[] = [];
  let toolbar: ResolvedWidget[] | null = null;
  for (const widget of inCorner) {
    if (widget.instance.placement.type === 'map-control') {
      items.push({ kind: 'control', widget });
    } else if (toolbar) {
      toolbar.push(widget);
    } else {
      toolbar = [widget];
      items.push({ kind: 'buttons', widgets: toolbar });
    }
  }
  return items;
}

/** The `map-button` widget open when the app starts: the first one flagged `openOnStart`. */
export function initialMapButtonId(widgets: readonly ResolvedWidget[]): string | null {
  const candidates = widgets
    .filter(({ instance: { placement } }) => placement.type === 'map-button' && placement.openOnStart)
    .sort((a, b) => cornerOrder(a) - cornerOrder(b));
  return candidates[0]?.instance.id ?? null;
}
