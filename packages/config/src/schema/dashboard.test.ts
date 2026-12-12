import { describe, expect, it } from 'vitest';
import { parseAppConfig } from '../parse.ts';

function dashboardConfig(dashboard: unknown, widgetIds: string[] = ['legend', 'about']) {
  return {
    schemaVersion: 1,
    app: { title: 'Dashboard' },
    layout: { theme: 'dashboard', dashboard },
    map: {
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://t/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
      initialView: { center: [0, 0], zoom: 2 },
    },
    widgets: widgetIds.map((id) => ({ id, type: id, placement: { type: 'panel' } })),
  };
}

describe('dashboard grid', () => {
  it('accepts rows and columns of widget cards around the map', () => {
    const result = parseAppConfig(
      dashboardConfig({
        type: 'row',
        children: [
          { type: 'column', size: 30, children: [{ type: 'widgets', widgetIds: ['legend', 'about'] }] },
          { type: 'map', size: 70 },
        ],
      }),
    );
    expect(result.success).toBe(true);
  });

  it('requires exactly one map cell', () => {
    const result = parseAppConfig(
      dashboardConfig({ type: 'row', children: [{ type: 'widgets', widgetIds: ['legend'] }] }),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join('\n')).toMatch(/exactly one map cell/);
  });

  it('reports widgets that do not exist', () => {
    const result = parseAppConfig(
      dashboardConfig({
        type: 'row',
        children: [{ type: 'map' }, { type: 'widgets', widgetIds: ['missing'] }],
      }),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join('\n')).toMatch(/Unknown widget "missing"/);
  });

  it('reports a widget placed twice', () => {
    const result = parseAppConfig(
      dashboardConfig({
        type: 'row',
        children: [
          { type: 'widgets', widgetIds: ['legend'] },
          { type: 'map' },
          { type: 'widgets', widgetIds: ['legend'] },
        ],
      }),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join('\n')).toMatch(/"legend" is placed more than once/);
  });
});
