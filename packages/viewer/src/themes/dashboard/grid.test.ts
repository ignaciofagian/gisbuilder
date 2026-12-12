import { describe, expect, it } from 'vitest';
import { dashboardWidgetIds, defaultDashboardGrid, resolveDashboardGrid } from './grid';

describe('dashboard grid', () => {
  it('puts every panel widget in a column beside the map by default', () => {
    expect(resolveDashboardGrid(undefined, ['legend', 'about'])).toEqual({
      type: 'row',
      children: [
        {
          type: 'column',
          size: 30,
          children: [
            { type: 'widgets', widgetIds: ['legend'] },
            { type: 'widgets', widgetIds: ['about'] },
          ],
        },
        { type: 'map', size: 70 },
      ],
    });
    expect(defaultDashboardGrid([])).toEqual({ type: 'map' });
  });

  it('drops missing widgets and collapses the rows they leave with one child', () => {
    const grid = resolveDashboardGrid(
      {
        type: 'row',
        children: [
          {
            type: 'column',
            size: 40,
            children: [
              { type: 'widgets', widgetIds: ['gone'] },
              { type: 'widgets', widgetIds: ['legend', 'gone-too'] },
            ],
          },
          { type: 'map', size: 60 },
        ],
      },
      ['legend'],
    );
    expect(grid).toEqual({
      type: 'row',
      children: [
        { type: 'widgets', size: 40, widgetIds: ['legend'] },
        { type: 'map', size: 60 },
      ],
    });
    expect(dashboardWidgetIds(grid)).toEqual(['legend']);
  });

  it('shows a widget placed twice only at its first place', () => {
    const grid = resolveDashboardGrid(
      {
        type: 'row',
        children: [
          { type: 'widgets', widgetIds: ['legend', 'legend'] },
          { type: 'map' },
          { type: 'widgets', widgetIds: ['legend', 'layers'] },
        ],
      },
      ['legend', 'layers'],
    );
    expect(dashboardWidgetIds(grid)).toEqual(['legend', 'layers']);
  });
});
