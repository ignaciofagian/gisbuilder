import type { WidgetInstance } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { initialMapButtonId, mapCornerItems } from './map-corner-items';

const widget = (id: string, placement: WidgetInstance['placement']): ResolvedWidget =>
  ({
    status: 'error',
    instance: { id, type: id, enabled: true, placement, config: {} },
    title: id,
    error: '',
  }) as ResolvedWidget;

describe('mapCornerItems', () => {
  const widgets = [
    widget('home', { type: 'map-control', position: 'top-left', order: 3 }),
    widget('print', { type: 'map-button', position: 'top-left', order: 2, openOnStart: true }),
    widget('zoom', { type: 'map-control', position: 'top-left', order: 0 }),
    widget('measure', { type: 'map-button', position: 'top-left', order: 1, openOnStart: false }),
    widget('legend', { type: 'map-button', position: 'top-right', order: 0, openOnStart: true }),
  ];

  it('stacks controls by order and joins the buttons of a corner in one toolbar', () => {
    const items = mapCornerItems(widgets, 'top-left');
    expect(
      items.map((item) =>
        item.kind === 'control' ? item.widget.instance.id : item.widgets.map((w) => w.instance.id),
      ),
    ).toEqual(['zoom', ['measure', 'print'], 'home']);
    expect(mapCornerItems(widgets, 'bottom-left')).toEqual([]);
  });

  it('opens the first map button flagged to open on start', () => {
    expect(initialMapButtonId(widgets)).toBe('legend');
    expect(initialMapButtonId(widgets.slice(0, 4))).toBe('print');
  });
});
