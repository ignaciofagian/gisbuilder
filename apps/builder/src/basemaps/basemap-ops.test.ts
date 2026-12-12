import { describe, expect, it } from 'vitest';
import { createBlankApp } from '~/state/templates';
import { addBasemap, basemapFromUrl, placeBasemap, removeBasemap, setDefaultBasemap } from './basemap-ops';

describe('basemap operations', () => {
  it('adds basemaps with unique ids and reorders them', () => {
    const [withTopo, topoId] = addBasemap(
      createBlankApp(),
      basemapFromUrl('https://tiles.example.com/{z}/{x}/{y}.png', 'OSM'),
    );
    expect(topoId).toBe('osm-2');
    const [withStyle] = addBasemap(withTopo, basemapFromUrl('https://example.com/style.json', 'Streets'));
    expect(withStyle.map.basemaps!.map((basemap) => basemap.id)).toEqual(['osm', 'osm-2', 'streets']);
    expect(withStyle.map.basemaps![2]!.source.type).toBe('style');
    const moved = placeBasemap(withStyle, 'streets', 'osm');
    expect(moved.map.basemaps!.map((basemap) => basemap.id)).toEqual(['streets', 'osm', 'osm-2']);
  });

  it('keeps a default and never removes the last basemap', () => {
    const [document] = addBasemap(
      createBlankApp(),
      basemapFromUrl('https://example.com/style.json', 'Streets'),
    );
    const removed = removeBasemap(setDefaultBasemap(document, 'osm'), 'osm');
    expect(removed.map.activeBasemapId).toBe('streets');
    expect(removeBasemap(removed, 'streets')).toBe(removed);
  });
});
