import { CURRENT_SCHEMA_VERSION, type AppConfigInput } from '@ignaciofagian/gisbuilder-config';

/** A ready-to-edit app: OpenStreetMap basemap and the everyday widgets, like a new WAB app. */
export function createBlankApp(title = 'My map app'): AppConfigInput {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    app: { title },
    theme: { mode: 'light', colors: {} },
    layout: { theme: 'foldable' },
    map: {
      initialView: { center: [0, 20], zoom: 2 },
      basemaps: [
        {
          id: 'osm',
          title: 'OpenStreetMap',
          source: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19,
          },
        },
      ],
      activeBasemapId: 'osm',
    },
    layers: [],
    widgets: [
      { id: 'zoom', type: 'zoom', placement: { type: 'map-control', position: 'top-left', order: 0 } },
      { id: 'home', type: 'home', placement: { type: 'map-control', position: 'top-left', order: 1 } },
      {
        id: 'scale-bar',
        type: 'scale-bar',
        placement: { type: 'map-control', position: 'bottom-left', order: 0 },
      },
      { id: 'layer-list', type: 'layer-list', placement: { type: 'panel', order: 0 } },
      { id: 'legend', type: 'legend', placement: { type: 'panel', order: 1 } },
      { id: 'basemap-gallery', type: 'basemap-gallery', placement: { type: 'panel', order: 2 } },
    ],
  };
}
