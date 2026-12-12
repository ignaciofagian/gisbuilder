import { describe, expect, it } from 'vitest';
import { createBlankApp } from './templates';
import {
  addWidget,
  moveWidget,
  moveWidgetToGroup,
  removeWidget,
  uniqueWidgetId,
  widgetsInGroup,
} from './widget-ops';

const ids = (doc: ReturnType<typeof createBlankApp>, group: Parameters<typeof widgetsInGroup>[1]) =>
  widgetsInGroup(doc, group).map((widget) => widget.id);

describe('widget operations', () => {
  it('adds a widget at the end of its group with a unique id', () => {
    const doc = createBlankApp();
    const { document, id } = addWidget(doc, { type: 'legend', placements: ['panel'] });
    expect(id).toBe('legend-2');
    expect(ids(document, 'panel')).toEqual(['layer-list', 'legend', 'basemap-gallery', 'legend-2']);
    expect(document.widgets?.at(-1)?.placement).toEqual({ type: 'panel', order: 3, openOnStart: false });
    expect(doc.widgets).toHaveLength(6); // the original document is untouched
  });

  it('uses the default group of the definition', () => {
    const { document, id } = addWidget(createBlankApp(), { type: 'locate', placements: ['map-control'] });
    expect(ids(document, 'map-control:top-right')).toEqual([id]);
  });

  it('reorders within a group', () => {
    const doc = moveWidget(createBlankApp(), 'basemap-gallery', -1);
    expect(ids(doc, 'panel')).toEqual(['layer-list', 'basemap-gallery', 'legend']);
    expect(moveWidget(doc, 'layer-list', -1)).toBe(doc);
  });

  it('moves a widget to another corner and removes widgets', () => {
    let doc = moveWidgetToGroup(createBlankApp(), 'home', 'map-control:bottom-right');
    expect(ids(doc, 'map-control:top-left')).toEqual(['zoom']);
    expect(ids(doc, 'map-control:bottom-right')).toEqual(['home']);
    doc = removeWidget(doc, 'home');
    expect(ids(doc, 'map-control:bottom-right')).toEqual([]);
  });

  it('builds unique ids', () => {
    expect(uniqueWidgetId(createBlankApp(), 'search')).toBe('search');
    expect(uniqueWidgetId(createBlankApp(), 'zoom')).toBe('zoom-2');
  });

  it('removes a widget from the dashboard grid, and the cells left empty', () => {
    const doc = {
      ...createBlankApp(),
      layout: {
        theme: 'dashboard' as const,
        dashboard: {
          type: 'row' as const,
          children: [
            { type: 'map' as const },
            {
              type: 'column' as const,
              children: [
                { type: 'widgets' as const, widgetIds: ['legend'] },
                { type: 'widgets' as const, widgetIds: ['layer-list', 'basemap-gallery'] },
              ],
            },
          ],
        },
      },
    };
    const next = removeWidget(removeWidget(doc, 'legend'), 'layer-list');
    expect(next.layout?.dashboard).toEqual({
      type: 'row',
      children: [
        { type: 'map' },
        { type: 'column', children: [{ type: 'widgets', widgetIds: ['basemap-gallery'] }] },
      ],
    });
  });
});
