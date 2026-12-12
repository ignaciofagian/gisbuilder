import type { AddDataFileFormat } from '@ignaciofagian/gisbuilder-config';

interface FileFormatInfo {
  label: string;
  extensions: readonly string[];
}

export const FILE_FORMATS: Record<AddDataFileFormat, FileFormatInfo> = {
  geojson: { label: 'GeoJSON', extensions: ['.geojson', '.json'] },
  shapefile: { label: 'Shapefile (.zip)', extensions: ['.zip'] },
  kml: { label: 'KML', extensions: ['.kml'] },
  gpx: { label: 'GPX', extensions: ['.gpx'] },
  csv: { label: 'CSV', extensions: ['.csv', '.txt'] },
};

/** Value for the `accept` attribute of a file input. */
export function acceptAttribute(formats: readonly AddDataFileFormat[]): string {
  return formats.flatMap((format) => FILE_FORMATS[format].extensions).join(',');
}

/** Finds the format of a file from its name, among the allowed formats. */
export function detectFileFormat(
  fileName: string,
  allowed: readonly AddDataFileFormat[],
): AddDataFileFormat | null {
  const lower = fileName.toLowerCase();
  return (
    allowed.find((format) =>
      FILE_FORMATS[format].extensions.some((extension) => lower.endsWith(extension)),
    ) ?? null
  );
}

/** File name without its extension, used as the default layer title. */
export function baseName(fileName: string): string {
  const name = fileName.split(/[\\/]/).pop() ?? fileName;
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

const ARCGIS_LAYER_URL = /\/(FeatureServer|MapServer)\/\d+\/?$/i;

/** Whether a URL points to a single ArcGIS feature/map service layer (e.g. `.../FeatureServer/0`). */
export function isArcGisLayerUrl(url: string): boolean {
  try {
    return ARCGIS_LAYER_URL.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** Last meaningful path segment of a URL, used as the default layer title. */
export function titleFromUrl(url: string): string {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    const last = segments.at(-1) ?? new URL(url).hostname;
    return decodeURIComponent(baseName(last));
  } catch {
    return url;
  }
}
