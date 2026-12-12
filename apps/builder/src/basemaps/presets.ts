import type { BasemapInput } from '@ignaciofagian/gisbuilder-config';

/**
 * Ready-made basemaps that need no account or API key. Each provider has its
 * own usage terms (fair use, attribution); `terms` says where to read them.
 */
export interface BasemapPreset {
  basemap: BasemapInput;
  provider: string;
  description: string;
  terms: string;
  /** Colors for the preview swatch of style basemaps, which have no single tile to show. */
  swatch?: [string, string];
}

const subdomains = (template: string, letters: string): string[] =>
  [...letters].map((letter) => template.replace('{s}', letter));

export const BASEMAP_PRESETS: readonly BasemapPreset[] = [
  {
    provider: 'OpenStreetMap',
    description: 'The classic OpenStreetMap look.',
    terms: 'https://operations.osmfoundation.org/policies/tiles/',
    basemap: {
      id: 'osm',
      title: 'OpenStreetMap',
      source: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      },
    },
  },
  {
    provider: 'OpenFreeMap',
    description: 'Detailed streets with sharp vector labels.',
    terms: 'https://openfreemap.org/',
    swatch: ['#f2efe9', '#a6c8e0'],
    basemap: {
      id: 'liberty',
      title: 'Streets',
      source: { type: 'style', url: 'https://tiles.openfreemap.org/styles/liberty' },
    },
  },
  {
    provider: 'OpenFreeMap',
    description: 'Soft grey, lets your layers stand out.',
    terms: 'https://openfreemap.org/',
    swatch: ['#fafaf8', '#d6dde3'],
    basemap: {
      id: 'positron',
      title: 'Light grey',
      source: { type: 'style', url: 'https://tiles.openfreemap.org/styles/positron' },
    },
  },
  {
    provider: 'OpenFreeMap',
    description: 'Bright, colorful general map.',
    terms: 'https://openfreemap.org/',
    swatch: ['#f8f4f0', '#9ccbe8'],
    basemap: {
      id: 'bright',
      title: 'Bright',
      source: { type: 'style', url: 'https://tiles.openfreemap.org/styles/bright' },
    },
  },
  {
    provider: 'OpenFreeMap',
    description: 'Dark blue background for bright data.',
    terms: 'https://openfreemap.org/',
    swatch: ['#2b3a4a', '#1a2430'],
    basemap: {
      id: 'dark',
      title: 'Dark',
      source: { type: 'style', url: 'https://tiles.openfreemap.org/styles/fiord' },
    },
  },
  {
    provider: 'OpenTopoMap',
    description: 'Contour lines and hill shading.',
    terms: 'https://opentopomap.org/about',
    basemap: {
      id: 'topo',
      title: 'Topographic',
      source: {
        type: 'raster',
        tiles: subdomains('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', 'abc'),
        attribution: 'Map data © OpenStreetMap contributors, SRTM | Style © OpenTopoMap (CC-BY-SA)',
        maxZoom: 17,
      },
    },
  },
  {
    provider: 'Esri',
    description: 'Satellite and aerial imagery. Esri’s terms of use apply.',
    terms: 'https://www.esri.com/en-us/legal/terms/full-master-agreement',
    basemap: {
      id: 'imagery',
      title: 'Imagery',
      source: {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: 'Esri, Maxar, Earthstar Geographics, and the GIS User Community',
        maxZoom: 19,
      },
    },
  },
];

/** A small preview tile of a raster basemap (zoom 2 over Europe and Africa). */
export function previewTile(basemap: BasemapInput): string | undefined {
  if (basemap.thumbnail) return basemap.thumbnail;
  if (basemap.source.type !== 'raster') return undefined;
  return basemap.source.tiles[0]?.replace('{z}', '2').replace('{x}', '2').replace('{y}', '1');
}
