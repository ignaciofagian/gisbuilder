import type { WidgetInstance } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import type { WidgetDefinition } from '@/core/widgets/types';
import { mapCornerLayout, type MapCornerItem } from './map-corner-items';

const WIDE = new Set(['search', 'coordinates']);

const widget = (id: string, placement: WidgetInstance['placement']): ResolvedWidget =>
  ({
    status: 'ok',
    instance: { id, type: id, enabled: true, placement, config: {} },
    definition: { type: id, mapControlSize: WIDE.has(id) ? 'wide' : 'compact' } as WidgetDefinition,
    config: {},
    title: id,
  }) as ResolvedWidget;

const ids = (items: MapCornerItem[]) =>
  items.map((item) =>
    item.kind === 'control' ? item.widget.instance.id : item.widgets.map((w) => w.instance.id),
  );

// A typical Web AppBuilder layout: zoom, home and locate down the
// edge; search beside the zoom, with measure and print in a row under it.
const widgets = [
  widget('home', { type: 'map-control', position: 'top-left', order: 4 }),
  widget('print', { type: 'map-button', position: 'top-left', order: 3, openOnStart: false }),
  widget('zoom', { type: 'map-control', position: 'top-left', order: 0 }),
  widget('search', { type: 'map-control', position: 'top-left', order: 1 }),
  widget('measure', { type: 'map-button', position: 'top-left', order: 2, openOnStart: false }),
  widget('locate', { type: 'map-control', position: 'top-left', order: 5 }),
  widget('legend', { type: 'map-button', position: 'top-right', order: 0, openOnStart: true }),
];

describe('mapCornerLayout', () => {
  it('keeps compact controls on the rail and puts wide ones and a button row beside it', () => {
    const layout = mapCornerLayout(widgets, 'top-left', 'horizontal');
    expect(ids(layout.rail)).toEqual(['zoom', 'home', 'locate']);
    expect(ids(layout.side)).toEqual(['search', ['measure', 'print']]);
  });

  it('stacks vertical buttons on the rail, where the first of them is in order', () => {
    const layout = mapCornerLayout(widgets, 'top-left', 'vertical');
    expect(ids(layout.rail)).toEqual(['zoom', ['measure', 'print'], 'home', 'locate']);
    expect(ids(layout.side)).toEqual(['search']);
  });

  it('places a widget that failed to resolve beside the rail', () => {
    const broken = {
      ...widget('zoom', { type: 'map-control', position: 'top-right', order: 0 }),
      status: 'error',
    };
    expect(ids(mapCornerLayout([broken as ResolvedWidget], 'top-right').side)).toEqual(['zoom']);
  });

  it('leaves empty corners empty', () => {
    expect(mapCornerLayout(widgets, 'bottom-left')).toEqual({ rail: [], side: [] });
  });
});
