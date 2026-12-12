import { describe, expect, it, vi } from 'vitest';

// The router listens to `hashchange` on import; a minimal window is enough in node.
vi.stubGlobal('window', { addEventListener: () => {}, location: { hash: '' }, history: {} });
const { parseRoute, routeHref } = await import('./router');

describe('builder routes', () => {
  it('parses the start page and editor sections', () => {
    expect(parseRoute('')).toEqual({ page: 'start' });
    expect(parseRoute('#/')).toEqual({ page: 'start' });
    expect(parseRoute('#/edit')).toEqual({ page: 'editor', section: 'map' });
    expect(parseRoute('#/edit/app-info')).toEqual({ page: 'editor', section: 'app-info' });
  });

  it('parses inspector selections', () => {
    expect(parseRoute('#/edit/widgets/layer-list')).toEqual({
      page: 'editor',
      section: 'widgets',
      selection: { kind: 'widget', id: 'layer-list' },
    });
    expect(parseRoute('#/edit/map/group/roads')).toEqual({
      page: 'editor',
      section: 'map',
      selection: { kind: 'group', id: 'roads' },
    });
    expect(parseRoute('#/edit/theme/zoom')).toEqual({ page: 'not-found', path: '/edit/theme/zoom' });
    expect(parseRoute('#/edit/map/widget/zoom')).toEqual({
      page: 'not-found',
      path: '/edit/map/widget/zoom',
    });
  });

  it('reports unknown paths', () => {
    expect(parseRoute('#/nope')).toEqual({ page: 'not-found', path: '/nope' });
    expect(parseRoute('#/edit/layers')).toEqual({ page: 'not-found', path: '/edit/layers' });
  });

  it('builds hrefs that parse back to the same route', () => {
    const routes = [
      { page: 'start' },
      { page: 'editor', section: 'basemaps' },
      { page: 'editor', section: 'widgets', selection: { kind: 'widget', id: 'a.b-c_1' } },
      { page: 'editor', section: 'map', selection: { kind: 'layer', id: 'parcels 2024' } },
      { page: 'editor', section: 'basemaps', selection: { kind: 'basemap', id: 'osm' } },
    ] as const;
    routes.forEach((route) => expect(parseRoute(routeHref(route))).toEqual(route));
  });
});
