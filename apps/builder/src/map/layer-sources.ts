import type { LayerInput, LayerSourceInput, LayerSourceType } from '@ignaciofagian/gisbuilder-config';
import { trimTrailingSlash } from '@/lib/url';

/**
 * Turns a URL into ready-to-add layers by asking the service what it is
 * (ArcGIS REST, WMS, XYZ tiles, GeoJSON, MapLibre styles). Kept in house: a
 * few well-known endpoints, no client libraries.
 */
export const SOURCE_LABELS: Record<LayerSourceType, string> = {
  'arcgis-feature': 'ArcGIS feature layer',
  'arcgis-map-image': 'ArcGIS map service',
  'raster-tiles': 'Tile layer (XYZ)',
  wms: 'WMS layer',
  geojson: 'GeoJSON',
  'vector-style': 'Vector tiles style',
};

/** What a URL turned out to be: one or more layers to add, or WMS layers to choose from. */
export type ProbeResult =
  | { kind: 'layers'; serviceTitle: string; layers: LayerInput[] }
  | {
      kind: 'wms';
      serviceTitle: string;
      url: string;
      version: '1.1.1' | '1.3.0';
      options: { name: string; title: string }[];
    };

type Geometry = 'point' | 'line' | 'polygon';

const PALETTE = ['#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777'];
let paletteIndex = 0;
const nextColor = (): string => PALETTE[paletteIndex++ % PALETTE.length]!;

/** A simple, readable default style for vector data; edit it later in app.json or with a style editor. */
export function defaultStyle(geometry: Geometry, color = nextColor()): LayerInput['style'] {
  switch (geometry) {
    case 'point':
      return [
        {
          id: 'points',
          type: 'circle',
          paint: {
            'circle-color': color,
            'circle-radius': 5,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 1.5,
          },
        },
      ];
    case 'line':
      return [{ id: 'lines', type: 'line', paint: { 'line-color': color, 'line-width': 2 } }];
    case 'polygon':
      return [
        { id: 'fill', type: 'fill', paint: { 'fill-color': color, 'fill-opacity': 0.3 } },
        { id: 'outline', type: 'line', paint: { 'line-color': color, 'line-width': 1.5 } },
      ];
  }
}

const esriGeometry = (type: unknown): Geometry =>
  type === 'esriGeometryPolygon' || type === 'esriGeometryEnvelope'
    ? 'polygon'
    : type === 'esriGeometryPolyline'
      ? 'line'
      : 'point';

const geoJsonGeometry = (type: unknown): Geometry =>
  typeof type === 'string' && type.includes('Polygon')
    ? 'polygon'
    : typeof type === 'string' && type.includes('LineString')
      ? 'line'
      : 'point';

function lastSegment(url: URL): string {
  const parts = url.pathname.split('/').filter(Boolean);
  const name =
    parts.findLast((part) => !/^(rest|services|MapServer|FeatureServer|VectorTileServer|\d+)$/i.test(part)) ??
    url.hostname;
  return decodeURIComponent(name.replace(/\.[a-z]+$/i, '')).replace(/[_-]+/g, ' ');
}

const layer = (title: string, source: LayerSourceInput, extra: Partial<LayerInput> = {}): LayerInput => ({
  id: title,
  title,
  source,
  ...extra,
});

async function getJson(url: string): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(
      'The service could not be reached. Check the link, or the service may not allow requests from web pages (CORS).',
    );
  }
  if (!response.ok) throw new Error(`The service answered with an error (${response.status}).`);
  const json = (await response.json().catch(() => {
    throw new Error('The link does not return JSON.');
  })) as Record<string, unknown>;
  const error = json.error as { message?: string } | undefined;
  if (error) throw new Error(error.message ?? 'The service returned an error.');
  return json;
}

const withJsonFormat = (url: URL): string => {
  const copy = new URL(url);
  copy.searchParams.set('f', 'json');
  return copy.href;
};

const stripQuery = (url: URL): string => `${url.origin}${trimTrailingSlash(url.pathname)}`;

async function probeArcGisLayer(url: URL): Promise<ProbeResult> {
  const info = await getJson(withJsonFormat(url));
  const title = String(info.name ?? lastSegment(url));
  if (info.type === 'Raster Layer' || !info.geometryType) {
    throw new Error('This ArcGIS layer has no features to draw. Add its map service (…/MapServer) instead.');
  }
  return {
    kind: 'layers',
    serviceTitle: title,
    layers: [
      layer(
        title,
        { type: 'arcgis-feature', url: stripQuery(url) },
        { style: defaultStyle(esriGeometry(info.geometryType)) },
      ),
    ],
  };
}

async function probeFeatureServer(url: URL): Promise<ProbeResult> {
  const info = await getJson(withJsonFormat(url));
  const base = stripQuery(url);
  const sublayers = (info.layers as { id: number; name: string; geometryType?: string }[] | undefined) ?? [];
  if (sublayers.length === 0) throw new Error('This feature service has no layers.');
  return {
    kind: 'layers',
    serviceTitle: String((info.documentInfo as { Title?: string } | undefined)?.Title || lastSegment(url)),
    // Top-most first, like the service lists them.
    layers: sublayers.map((sublayer) =>
      layer(
        sublayer.name,
        { type: 'arcgis-feature', url: `${base}/${sublayer.id}` },
        { style: defaultStyle(esriGeometry(sublayer.geometryType)) },
      ),
    ),
  };
}

async function probeMapServer(url: URL): Promise<ProbeResult> {
  const info = await getJson(withJsonFormat(url));
  const title = String(
    (info.documentInfo as { Title?: string } | undefined)?.Title || info.mapName || lastSegment(url),
  );
  const name = title === 'Layers' ? lastSegment(url) : title;
  return {
    kind: 'layers',
    serviceTitle: name,
    layers: [layer(name, { type: 'arcgis-map-image', url: stripQuery(url) })],
  };
}

function probeVectorTileServer(url: URL): ProbeResult {
  const base = stripQuery(url).replace(/\/resources\/styles(\/root\.json)?$/i, '');
  const title = lastSegment(url);
  return {
    kind: 'layers',
    serviceTitle: title,
    layers: [layer(title, { type: 'vector-style', styleUrl: `${base}/resources/styles/root.json` })],
  };
}

async function probeWms(url: URL): Promise<ProbeResult> {
  const capabilities = new URL(url);
  ['request', 'service', 'version'].forEach((key) => {
    for (const existing of [...capabilities.searchParams.keys()])
      if (existing.toLowerCase() === key) capabilities.searchParams.delete(existing);
  });
  capabilities.searchParams.set('service', 'WMS');
  capabilities.searchParams.set('request', 'GetCapabilities');
  let text: string;
  try {
    text = await (await fetch(capabilities.href)).text();
  } catch {
    throw new Error(
      'The WMS service could not be reached, or it does not allow requests from web pages (CORS).',
    );
  }
  const xml = new DOMParser().parseFromString(text, 'text/xml');
  const root = xml.documentElement;
  if (!root || !/WMS_Capabilities|WMT_MS_Capabilities/.test(root.nodeName))
    throw new Error('This link is not a WMS service.');
  const version = root.getAttribute('version') === '1.1.1' ? '1.1.1' : '1.3.0';
  const child = (element: Element, name: string): Element | undefined =>
    [...element.children].find((candidate) => candidate.localName === name);
  const options = [...xml.getElementsByTagNameNS('*', 'Layer')]
    .map((element) => ({
      name: child(element, 'Name')?.textContent?.trim() ?? '',
      title: child(element, 'Title')?.textContent?.trim() ?? '',
    }))
    .filter((option) => option.name !== '')
    .map((option) => ({ ...option, title: option.title || option.name }));
  if (options.length === 0) throw new Error('This WMS service has no layers that can be drawn.');
  const service = xml.getElementsByTagNameNS('*', 'Service')[0];
  const serviceTitle = (service && child(service, 'Title')?.textContent?.trim()) || lastSegment(url);
  return { kind: 'wms', serviceTitle, url: `${url.origin}${url.pathname}`, version, options };
}

async function probeJson(url: URL): Promise<ProbeResult> {
  const json = await getJson(url.href);
  const title = lastSegment(url);
  if (json.version === 8 && Array.isArray(json.layers)) {
    return {
      kind: 'layers',
      serviceTitle: String(json.name ?? title),
      layers: [layer(String(json.name ?? title), { type: 'vector-style', styleUrl: url.href })],
    };
  }
  if (json.type === 'FeatureCollection' || json.type === 'Feature') {
    const features = (json.type === 'Feature' ? [json] : (json.features ?? [])) as {
      geometry?: { type?: string };
    }[];
    const geometry = geoJsonGeometry(features.find((feature) => feature.geometry)?.geometry?.type);
    return {
      kind: 'layers',
      serviceTitle: title,
      layers: [layer(title, { type: 'geojson', data: url.href }, { style: defaultStyle(geometry) })],
    };
  }
  if (Array.isArray(json.tiles)) {
    return {
      kind: 'layers',
      serviceTitle: String(json.name ?? title),
      layers: [layer(String(json.name ?? title), { type: 'raster-tiles', tiles: json.tiles as string[] })],
    };
  }
  throw new Error('This JSON is not GeoJSON, a MapLibre style or a TileJSON.');
}

/** Works out what a URL is and the layers to add for it. */
export async function probeUrl(input: string): Promise<ProbeResult> {
  const text = input.trim();
  if (/\{z\}/i.test(text) && /\{(x|y)\}/i.test(text)) {
    const title = lastSegment(new URL(text.replace(/[{}]/g, '')));
    return {
      kind: 'layers',
      serviceTitle: title,
      layers: [layer(title, { type: 'raster-tiles', tiles: [text] })],
    };
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error('Paste a full link, starting with https://');
  }
  const path = trimTrailingSlash(url.pathname);
  if (/\/(FeatureServer|MapServer)\/\d+$/i.test(path)) return probeArcGisLayer(url);
  if (/\/FeatureServer$/i.test(path)) return probeFeatureServer(url);
  if (/\/MapServer$/i.test(path)) return probeMapServer(url);
  if (/\/VectorTileServer(\/.*)?$/i.test(path)) return probeVectorTileServer(url);
  if (/wms/i.test(url.search) || /wms/i.test(path)) return probeWms(url);
  return probeJson(url);
}

export function wmsLayer(result: Extract<ProbeResult, { kind: 'wms' }>, names: string[]): LayerInput {
  const titles = result.options.filter((option) => names.includes(option.name)).map((option) => option.title);
  const title = titles.length === 1 ? titles[0]! : result.serviceTitle;
  return layer(title, { type: 'wms', url: result.url, layers: names, version: result.version });
}

/** Short description of a layer's source for lists: kind and host. */
export function describeSource(source: LayerSourceInput): string {
  const url =
    'url' in source
      ? source.url
      : 'styleUrl' in source
        ? source.styleUrl
        : 'tiles' in source
          ? source.tiles[0]
          : typeof source.data === 'string'
            ? source.data
            : undefined;
  let host = '';
  try {
    if (url) host = new URL(url.replace(/[{}]/g, '')).hostname;
  } catch {
    host = '';
  }
  return host ? `${SOURCE_LABELS[source.type]} · ${host}` : SOURCE_LABELS[source.type];
}
